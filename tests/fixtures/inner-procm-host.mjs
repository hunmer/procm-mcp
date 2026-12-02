// A stand-in for host apps that embed procm-mcp (e.g. `dsh web`): a long-lived
// process that boots its own inner procm-mcp backend sharing the OUTER
// backend's data dir, then stays alive. Reproduces the layout that used to trip
// startup reconciliation — the inner instance saw its own host's "running"
// record in the shared store and killed the whole tree as "orphans".
//
// Usage: node inner-procm-host.mjs <data-path> <inner-port> [trace-file]
import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, "..", "..");
const buildIndex = resolve(projectRoot, "build", "index.js");

const [dataPath, port, traceFile] = process.argv.slice(2);
if (!dataPath || !port) {
  console.error("usage: node inner-procm-host.mjs <data-path> <inner-port> [trace-file]");
  process.exit(2);
}

const trace = (msg) => {
  if (!traceFile) return;
  try {
    appendFileSync(traceFile, `${Date.now()} host-pid=${process.pid} ${msg}\n`, "utf8");
  } catch {
    /* tracing is best-effort */
  }
};

const inner = spawn(
  process.execPath,
  [buildIndex, "--server", "--port", String(port), "--data-path", dataPath],
  { stdio: ["ignore", "inherit", "inherit"] },
);
trace(`start; inner pid=${inner.pid}; port=${port}; data=${dataPath}`);
inner.on("exit", (code, signal) => {
  trace(`inner exit code=${code} signal=${signal}`);
  process.exit(code ?? 0);
});
inner.on("error", (err) => trace(`inner spawn error: ${err.message}`));
process.on("exit", (code) => trace(`host exit code=${code}`));
process.stdout?.on?.("error", (err) => trace(`host stdout error: ${err.message}`));
process.on("uncaughtException", (err) => trace(`host uncaught: ${err.stack || err}`));

// Stay alive like a real host app; exits when the inner backend is killed.
setInterval(() => {}, 1 << 30);
