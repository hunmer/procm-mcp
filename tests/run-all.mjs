// Run every test script in sequence and report a combined result.
// Each script exits 0 on success / 1 on failure; we collect exit codes.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));

const scripts = [
  "spawn-target.mjs",
  "native-directory.mjs",
  "lifecycle.mjs",
  "reconcile-guard.mjs",
  "logs-grep.mjs",
  "http-api.mjs",
  "mcp-http.mjs",
  "noisy-custom-execution.mjs",
  "cli-roundtrip.mjs",
  "data-path.mjs",
  "room-sdk.mjs",
  "sdk-rest.mjs",
  "sdk-hook.mjs",
  "trace-logger.mjs",
  "trace-memory.mjs",
];

function run(file) {
  return new Promise((resolveResult) => {
    const dataDir = mkdtempSync(join(tmpdir(), "procm-mcp-test-"));
    const child = spawn("node", [resolve(__dirname, file)], {
      stdio: "inherit",
      env: { ...process.env, PROCM_MCP_DIR: dataDir },
    });
    child.on("exit", (code) => {
      rmSync(dataDir, { recursive: true, force: true });
      resolveResult({ file, code });
    });
  });
}

console.log(`Running ${scripts.length} test suite(s)...\n`);
let failed = 0;
for (const s of scripts) {
  console.log(`\n${"=".repeat(50)}\nSuite: ${s}\n${"=".repeat(50)}`);
  const { code } = await run(s);
  if (code !== 0) failed++;
  console.log(`→ ${s}: ${code === 0 ? "PASS" : "FAIL"}`);
}

console.log(`\n${"=".repeat(50)}`);
console.log(`Suites: ${scripts.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
