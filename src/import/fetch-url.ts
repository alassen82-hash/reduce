// Safe server-side page fetch for recipe import (plan §4.8, AC-19).
// Every connection's resolved IP is checked inside the socket `lookup`, so a
// host name can't pass the check and then connect to an internal address
// (DNS rebinding). Redirects are followed by hand and checked again.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import dns from "node:dns";
import zlib from "node:zlib";
import type { Readable } from "node:stream";

export type FetchError =
  | "invalid-url"
  | "blocked"
  | "too-many-redirects"
  | "timeout"
  | "too-large"
  | "not-html"
  | "http-error"
  | "network";

export type FetchResult = { ok: true; html: string; finalUrl: string } | { ok: false; error: FetchError };

export type ResolvedAddress = { address: string; family: number };

export type FetchOptions = {
  /** DNS resolver (tests map fake hosts). Defaults to the OS resolver. */
  resolve?: (hostname: string) => Promise<ResolvedAddress[]>;
  /** Address policy (tests allow the local test server). */
  isBlocked?: (ip: string) => boolean;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
};

const DEFAULTS = { timeoutMs: 10_000, maxBytes: 5 * 1024 * 1024, maxRedirects: 3 };

// ---------- address policy ----------

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const V4_BLOCKS: [string, number][] = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT, also the Tailscale range
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

function v4Blocked(ip: string): boolean {
  const n = ipv4ToInt(ip);
  return V4_BLOCKS.some(([range, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(range) & mask);
  });
}

/** Expands an IPv6 address to 8 16-bit groups. */
function ipv6Groups(ip: string): number[] | null {
  let addr = ip.toLowerCase().split("%")[0]!;
  // embedded IPv4 (::ffff:1.2.3.4)
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = ipv4ToInt(v4[1]!);
    addr = addr.slice(0, -v4[1]!.length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, tail] = addr.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : null;
  const groups = t === null ? h : [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  if (groups.length !== 8) return null;
  return groups.map((g) => parseInt(g, 16));
}

export function isBlockedAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return v4Blocked(ip);
  if (kind !== 6) return true;
  const g = ipv6Groups(ip);
  if (!g) return true;
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible: check the IPv4 part
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    if (g[5] === 0 && g[6] === 0 && (g[7] === 0 || g[7] === 1)) return true; // :: and ::1
    const v4 = `${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`;
    return v4Blocked(v4);
  }
  if ((g[0]! & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0]! & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0]! & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  if (g[0] === 0x0064 && g[1] === 0xff9b) return true; // NAT64 (can reach IPv4 internals)
  return false;
}

// ---------- fetch ----------

class BlockedError extends Error {}
class TooLargeError extends Error {}

const defaultResolve = (hostname: string) =>
  dns.promises.lookup(hostname, { all: true, verbatim: true }) as Promise<ResolvedAddress[]>;

type Response = { status: number; headers: http.IncomingHttpHeaders; body: Readable; req: http.ClientRequest };

function request(url: URL, opts: Required<Pick<FetchOptions, "resolve" | "isBlocked">>, signal: AbortSignal): Promise<Response> {
  const lookup: net.LookupFunction = (hostname, options, cb) => {
    opts.resolve(hostname).then(
      (addrs) => {
        if (!addrs.length) return cb(Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" }), "", 0);
        if (addrs.some((a) => opts.isBlocked(a.address))) return cb(new BlockedError("blocked"), "", 0);
        if ((options as { all?: boolean }).all) {
          (cb as unknown as (e: null, a: ResolvedAddress[]) => void)(null, addrs);
        } else {
          cb(null, addrs[0]!.address, addrs[0]!.family);
        }
      },
      (err) => cb(err, "", 0),
    );
  };
  const mod = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = mod.request(
      url,
      {
        method: "GET",
        lookup,
        signal,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; Madplan/1.0; recipe import)",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-language": "da,en;q=0.5",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      (res) => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: res, req }),
    );
    req.on("error", reject);
    req.end();
  });
}

function decompress(res: Response): Readable {
  switch ((res.headers["content-encoding"] ?? "").toLowerCase().trim()) {
    case "gzip":
    case "x-gzip":
      return res.body.pipe(zlib.createGunzip());
    case "deflate":
      return res.body.pipe(zlib.createInflate());
    case "br":
      return res.body.pipe(zlib.createBrotliDecompress());
    default:
      return res.body;
  }
}

async function readCapped(stream: Readable, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    total += (chunk as Buffer).length;
    if (total > maxBytes) {
      stream.destroy();
      throw new TooLargeError();
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

function decode(buf: Buffer, contentType: string): string {
  const charset = contentType.match(/charset\s*=\s*"?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}

function checkUrl(raw: string, isBlocked: (ip: string) => boolean): URL | FetchError {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "invalid-url";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "invalid-url";
  if (url.username || url.password) return "invalid-url";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // IP literals never go through `lookup`, so check them here
  if (net.isIP(host) && isBlocked(host)) return "blocked";
  return url;
}

export async function fetchPage(rawUrl: string, options: FetchOptions = {}): Promise<FetchResult> {
  const opts = {
    resolve: options.resolve ?? defaultResolve,
    isBlocked: options.isBlocked ?? isBlockedAddress,
    timeoutMs: options.timeoutMs ?? DEFAULTS.timeoutMs,
    maxBytes: options.maxBytes ?? DEFAULTS.maxBytes,
    maxRedirects: options.maxRedirects ?? DEFAULTS.maxRedirects,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    let current = rawUrl.trim();
    for (let hop = 0; ; hop++) {
      const url = checkUrl(current, opts.isBlocked);
      if (typeof url === "string") return { ok: false, error: url };
      let res: Response;
      try {
        res = await request(url, opts, controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return { ok: false, error: "timeout" };
        if (err instanceof BlockedError) return { ok: false, error: "blocked" };
        return { ok: false, error: "network" };
      }
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        res.body.resume();
        if (hop >= opts.maxRedirects) return { ok: false, error: "too-many-redirects" };
        current = new URL(res.headers.location, url).toString();
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        res.body.resume();
        return { ok: false, error: "http-error" };
      }
      const contentType = String(res.headers["content-type"] ?? "");
      if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        res.req.destroy();
        return { ok: false, error: "not-html" };
      }
      if (Number(res.headers["content-length"] ?? 0) > opts.maxBytes) {
        res.req.destroy();
        return { ok: false, error: "too-large" };
      }
      try {
        const buf = await readCapped(decompress(res), opts.maxBytes);
        return { ok: true, html: decode(buf, contentType), finalUrl: url.toString() };
      } catch (err) {
        res.req.destroy();
        if (err instanceof TooLargeError) return { ok: false, error: "too-large" };
        if (controller.signal.aborted) return { ok: false, error: "timeout" };
        return { ok: false, error: "network" };
      }
    }
  } finally {
    clearTimeout(timer);
  }
}
