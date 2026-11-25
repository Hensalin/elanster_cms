import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertPublicUrl } from "./netguard";

/* Some demo hosts (Cloudflare and similar) challenge Node's built-in fetch but answer a normal curl request.
   This is the same SSRF-safe fetch as netguard.ts, made with curl as a fallback. Redirects are still followed
   one hop at a time and every hop is checked before it is opened, so a public demo cannot redirect the server
   into a private network. */

type Opts = { maxBytes?: number; timeoutMs?: number; headers?: Record<string, string>; httpsOnly?: boolean };

const curlBin = () => (process.platform === "win32" ? "curl.exe" : "curl");

async function once(u: URL, opts: Opts, dir: string) {
  const max = opts.maxBytes ?? 5_000_000; const timeout = opts.timeoutMs ?? 9_000;
  const hPath = join(dir, "headers"); const bPath = join(dir, "body");
  await Promise.all([rm(hPath, { force: true }), rm(bPath, { force: true })]);

  const args = [
    "--silent", "--show-error", "--dump-header", hPath, "--output", bPath,
    "--max-time", String(Math.max(1, Math.ceil(timeout / 1000))), "--connect-timeout", "10",
    "--max-filesize", String(max), "--proto", "=http,https", "--proto-redir", "=http,https",
  ];
  const headers = opts.headers ?? {};
  const ua = headers["user-agent"] ?? headers["User-Agent"] ?? "ElansterCMS-CurlFetch/1.0";
  args.push("--user-agent", ua);
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() !== "user-agent") args.push("--header", `${k}: ${v}`);
  args.push("--url", u.toString());

  await new Promise<void>((resolve, reject) => {
    const child = spawn(curlBin(), args, { timeout, windowsHide: true });
    let err = "";
    child.stderr.on("data", (d: Buffer) => { err += d.toString(); if (err.length > 2_000) err = err.slice(-2_000); });
    child.on("error", reject);
    child.on("close", (code, signal) => code === 0 ? resolve() : reject(new Error(err.trim() || `curl stopped (${signal ?? code})`)));
  });

  const [rawHeaders, buf] = await Promise.all([readFile(hPath), readFile(bPath)]);
  if (buf.length > max) throw new Error("The file is too large");

  // Curl can write a proxy CONNECT reply before the real response; use the last HTTP status block only.
  let status = 0; let block: string[] = [];
  for (const line of rawHeaders.toString("latin1").split(/\r?\n/)) {
    const m = /^HTTP\/\S+\s+(\d{3})/.exec(line);
    if (m) { status = Number(m[1]); block = []; continue; }
    block.push(line);
  }
  const resHeaders = new Headers();
  for (const line of block) {
    const i = line.indexOf(":");
    if (i > 0) resHeaders.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
  }
  return { status, headers: resHeaders, buf };
}

/** Same shape as safeFetch(), but made with curl for hosts that challenge Node's fetch. */
export async function curlFetch(url: string | URL, opts: Opts = {}) {
  let u = new URL(url);
  const dir = await mkdtemp(join(tmpdir(), "elanster-fetch-"));
  try {
    for (let hop = 0; hop < 5; hop++) {
      await assertPublicUrl(u, opts.httpsOnly);
      const r = await once(u, opts, dir);
      const loc = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && loc) { u = new URL(loc, u); continue; }
      return { ok: r.status >= 200 && r.status < 300, status: r.status, headers: r.headers, url: u, buf: r.buf, text: () => r.buf.toString("utf8") };
    }
    throw new Error("Too many redirects");
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => { /* temp cleanup must not hide the real error */ });
  }
}
