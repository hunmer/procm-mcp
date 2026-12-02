// Regression suite for startup reconciliation guards (nested procm instances).
//
// A procm-mcp instance sharing another live backend's durable store used to
// kill its own host during reconcileStaleProcesses: the inner instance saw the
// outer backend's "running" record for the host process, judged it an orphan
// and tree-killed it — taking the host and itself down seconds after boot.
// Apps like `dsh web` (which embed an stdio procm-mcp whose default data dir
// can resolve to the outer backend's store) hit this constantly.
//
// Phase 1: the inner backend must leave its own host alone.
// Phase 2: a predecessor that died hard must still get its orphans killed —
//          the guards may not turn reconciliation into a no-op.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  assert,
  assertEqual,
  failures,
  http,
  projectRoot,
  randomPort,
  runTest,
  sleep,
  startBackend,
  stopBackend,
  summarize,
} from "./_helpers.mjs";

// signal-0 liveness probe; EPERM implies the process exists.
function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code !== "ESRCH";
  }
}

async function getRecord(port, id) {
  const { data } = await http(port, "GET", "/api/processes");
  return (data.processes ?? []).find((p) => p.id === id);
}

await runTest("inner backend sharing the store must not kill its host", async () => {
  const dataPath = mkdtempSync(join(tmpdir(), "procm-mcp-reconcile-"));
  const traceFile = join(dataPath, "host-trace.log");
  const outerPort = randomPort();
  const innerPort = randomPort();
  const successorPort = randomPort();
  const outer = await startBackend({ port: outerPort, env: { PROCM_MCP_DIR: dataPath } });
  let successor = null;
  try {
    // Launch the host (which boots an inner backend on the SAME data dir).
    // "node" (not an absolute path) — validateScript rejects paths with spaces.
    const { status, data } = await http(outerPort, "POST", "/api/processes", {
      script: "node",
      args: [join(projectRoot, "tests", "fixtures", "inner-procm-host.mjs"), dataPath, String(innerPort), traceFile],
      cwd: projectRoot,
      name: "inner-host",
    });
    assert(status === 201, `host started via outer API (status ${status}: ${JSON.stringify(data)})`);
    const hostId = data.id;
    await sleep(500);
    const hostPid = (await getRecord(outerPort, hostId))?.pid;
    assert(Number.isFinite(hostPid), `host record exposes a pid (got ${JSON.stringify(hostPid)})`);

    // Wait for the inner backend (shared store) to come up — its startup
    // reconcile is the code path under test.
    const deadline = Date.now() + 10000;
    let innerReady = false;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(`http://127.0.0.1:${innerPort}/api/processes`);
        if (r.ok) {
          innerReady = true;
          break;
        }
      } catch {
        /* not ready yet */
      }
      await sleep(150);
    }
    assert(innerReady, "inner backend (shared data dir) became ready");

    // Pre-fix, the inner reconcile killed the host within moments of readiness.
    await sleep(2000);
    assert(isPidAlive(hostPid), "host process is still alive after the inner backend's reconcile");
    assertEqual((await getRecord(outerPort, hostId))?.status, "running", 'host record still "running"');

    // ---- Phase 2a: a SIBLING backend on the same store must also leave the
    // host alone. The sibling is no ancestor of the host, so only the
    // live-owner guard protects the record here (pre-fix it was killed).
    const siblingPort = randomPort();
    const sibling = await startBackend({ port: siblingPort, env: { PROCM_MCP_DIR: dataPath } });
    try {
      await sleep(1000);
      assert(isPidAlive(hostPid), "host process survived a sibling backend's startup on the shared store");
      assertEqual(
        (await getRecord(siblingPort, hostId))?.status,
        "running",
        'host record still "running" as seen by the sibling backend',
      );
    } finally {
      stopBackend(sibling);
    }

    // ---- Phase 2b: hard-kill the outer backend, then start a successor on
    // the same store. Its reconcile must clean the leftover "running" record:
    // the owner is dead, so the record is marked exited and the pid ends up
    // gone — already dead with the owner's tree on Windows (libuv kills the
    // job on parent death), or actively reaped by the successor on Unix.
    outer.kill("SIGKILL");
    await new Promise((res) => outer.on("exit", res));
    await sleep(300);

    successor = await startBackend({ port: successorPort, env: { PROCM_MCP_DIR: dataPath } });
    const settledBy = Date.now() + 8000;
    let settled = false;
    while (Date.now() < settledBy) {
      if (!isPidAlive(hostPid) && (await getRecord(successorPort, hostId))?.status === "exited") {
        settled = true;
        break;
      }
      await sleep(250);
    }
    assert(settled, 'successor backend reaped the dead owner\'s host tree and marked the record "exited"');
  } finally {
    if (failures > 0 && existsSync(traceFile)) {
      console.error("--- host trace ---\n" + readFileSync(traceFile, "utf8"));
    }
    stopBackend(outer);
    if (successor) stopBackend(successor);
    rmSync(dataPath, { recursive: true, force: true });
  }
});

summarize();
