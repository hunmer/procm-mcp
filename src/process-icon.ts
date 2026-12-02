import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { LRUCache } from "lru-cache";

type CacheEntry = { png: Buffer | null };

// Cache extracted PNG icons by normalized executable path. Failed lookups are
// cached as `{ png: null }` so missing/unreadable binaries don't re-spawn OS
// extractors on every render or refresh.
const iconCache = new LRUCache<string, CacheEntry>({
  max: 512,
  ttl: 30 * 60 * 1000,
});

const BATCH_WINDOW_MS = 25;
const BATCH_MAX_SIZE = 64;
const EXTRACT_TIMEOUT_MS = 15_000;

interface PendingItem {
  key: string;
  filePath: string;
  resolvers: Array<(buf: Buffer | null) => void>;
}

const pending = new Map<string, PendingItem>();
let flushTimer: NodeJS.Timeout | null = null;
let flushing = false;

function normalizeCacheKey(filePath: string): string {
  return process.platform === "win32" ? filePath.toLowerCase() : filePath;
}

// PowerShell script encoded as UTF-16LE base64 so it never trips over shell
// quoting or newlines. Paths are passed via UTF-8 stdin JSON — never interpolated
// into the script string.
const WINDOWS_PS_SCRIPT = [
  "$ProgressPreference = 'SilentlyContinue'",
  "[Console]::InputEncoding = [System.Text.Encoding]::UTF8",
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  "Add-Type -AssemblyName System.Drawing",
  "$raw = [Console]::In.ReadToEnd()",
  "$paths = $raw | ConvertFrom-Json",
  "if ($paths -is [string]) { $paths = @($paths) }",
  "$out = @{}",
  "foreach ($p in $paths) {",
  "  try {",
  "    if ([System.IO.File]::Exists($p)) {",
  "      $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($p)",
  "      if ($null -ne $icon) {",
  "        $bmp = $icon.ToBitmap()",
  "        $ms = New-Object System.IO.MemoryStream",
  "        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)",
  "        $out[$p] = [Convert]::ToBase64String($ms.ToArray())",
  "        $ms.Dispose()",
  "        $bmp.Dispose()",
  "        $icon.Dispose()",
  "      }",
  "    }",
  "  } catch {}",
  "}",
  "$out | ConvertTo-Json -Compress",
].join("\n");

const WINDOWS_PS_ENCODED = Buffer.from(WINDOWS_PS_SCRIPT, "utf16le").toString(
  "base64",
);

const MACOS_JXA_SCRIPT = [
  "ObjC.import('AppKit');",
  "ObjC.import('Foundation');",
  "function run() {",
  "  const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;",
  "  const raw = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding)) || '[]';",
  "  const paths = JSON.parse(raw);",
  "  const ws = $.NSWorkspace.sharedWorkspace;",
  "  const out = {};",
  "  for (const p of paths) {",
  "    try {",
  "      const img = ws.iconForFile(p);",
  "      if (!img) continue;",
  "      img.setSize($.NSMakeSize(32, 32));",
  "      const tiff = img.TIFFRepresentation;",
  "      if (!tiff) continue;",
  "      const rep = $.NSBitmapImageRep.imageRepWithData(tiff);",
  "      if (!rep) continue;",
  "      const png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));",
  "      if (!png) continue;",
  "      out[p] = ObjC.unwrap(png.base64EncodedStringWithOptions(0));",
  "    } catch (_) {}",
  "  }",
  "  return JSON.stringify(out);",
  "}",
].join("\n");

function runBatchExtractor(
  command: string,
  args: string[],
  paths: string[],
): Promise<Map<string, Buffer>> {
  return new Promise((resolve) => {
    const result = new Map<string, Buffer>();
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    let child;
    try {
      child = spawn(command, args, { windowsHide: true });
    } catch {
      resolve(result);
      return;
    }

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish();
    }, EXTRACT_TIMEOUT_MS);

    let stdout = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("error", finish);
    child.on("close", () => {
      try {
        const parsed = JSON.parse(stdout.trim() || "{}") as Record<
          string,
          unknown
        >;
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && v.length > 0) {
            result.set(normalizeCacheKey(k), Buffer.from(v, "base64"));
          }
        }
      } catch {
        // malformed output -> treat batch as unresolvable
      }
      finish();
    });

    try {
      child.stdin?.end(JSON.stringify(paths));
    } catch {
      finish();
    }
  });
}

function extractIconsBatch(paths: string[]): Promise<Map<string, Buffer>> {
  if (paths.length === 0) return Promise.resolve(new Map());
  if (process.platform === "win32") {
    return runBatchExtractor(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", WINDOWS_PS_ENCODED],
      paths,
    );
  }
  if (process.platform === "darwin") {
    return runBatchExtractor(
      "osascript",
      ["-l", "JavaScript", "-e", MACOS_JXA_SCRIPT],
      paths,
    );
  }
  return Promise.resolve(new Map());
}

function scheduleFlush(delayMs = BATCH_WINDOW_MS): void {
  if (flushing || flushTimer || pending.size === 0) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushBatch();
  }, delayMs);
}

async function flushBatch(): Promise<void> {
  if (flushing || pending.size === 0) return;
  flushing = true;

  const batch: PendingItem[] = [];
  for (const [key, item] of pending) {
    batch.push(item);
    pending.delete(key);
    if (batch.length >= BATCH_MAX_SIZE) break;
  }

  try {
    const extracted = await extractIconsBatch(batch.map((b) => b.filePath));
    for (const item of batch) {
      const png = extracted.get(item.key) ?? null;
      iconCache.set(item.key, { png });
      for (const resolve of item.resolvers) resolve(png);
    }
  } catch {
    for (const item of batch) {
      iconCache.set(item.key, { png: null });
      for (const resolve of item.resolvers) resolve(null);
    }
  } finally {
    flushing = false;
    if (pending.size > 0) scheduleFlush(10);
  }
}

// Extract and cache a PNG icon for an executable path. Concurrent requests
// arriving within a short window are coalesced into a single OS extractor call.
export async function getProcessIcon(exePath: string): Promise<Buffer | null> {
  const trimmed = exePath.trim();
  if (!trimmed || trimmed.includes("\0") || !path.isAbsolute(trimmed)) {
    return null;
  }
  if (process.platform !== "win32" && process.platform !== "darwin") {
    return null;
  }

  const key = normalizeCacheKey(trimmed);
  const cached = iconCache.get(key);
  if (cached !== undefined) return cached.png;

  // Verify the path points to an existing regular file before queueing.
  try {
    const stat = await fs.stat(trimmed);
    if (!stat.isFile()) {
      iconCache.set(key, { png: null });
      return null;
    }
  } catch {
    iconCache.set(key, { png: null });
    return null;
  }

  return new Promise<Buffer | null>((resolve) => {
    const existing = pending.get(key);
    if (existing) {
      existing.resolvers.push(resolve);
    } else {
      pending.set(key, { key, filePath: trimmed, resolvers: [resolve] });
    }
    scheduleFlush();
  });
}
