import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";
import { fetchPage, isBlockedAddress, type FetchOptions } from "@/import/fetch-url";

describe("isBlockedAddress (AC-19, SSRF)", () => {
  it.each([
    "127.0.0.1", "127.8.9.10", "10.0.0.1", "172.16.0.1", "172.31.255.255", "192.168.1.20",
    "169.254.169.254", "0.0.0.0", "100.64.0.1", "100.100.100.100", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:10.1.2.3", "ff02::1",
  ])("blocks %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(["8.8.8.8", "93.184.216.34", "172.32.0.1", "100.128.0.1", "2a00:1450:4001::200e", "::ffff:8.8.8.8"])(
    "allows %s",
    (ip) => expect(isBlockedAddress(ip)).toBe(false),
  );

  it("treats garbage as blocked", () => expect(isBlockedAddress("not-an-ip")).toBe(true));
});

describe("fetchPage", () => {
  let server: http.Server;
  let base: string;
  const big = "x".repeat(6 * 1024 * 1024);

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const u = new URL(req.url!, "http://x");
      switch (u.pathname) {
        case "/ok":
          res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
          res.end("<html><body>Kartofler – ½ kg</body></html>");
          return;
        case "/latin1":
          res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" });
          res.end(Buffer.from("<p>Rødløg</p>", "latin1"));
          return;
        case "/gzip":
          res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
          res.end(zlib.gzipSync("<p>pakket</p>"));
          return;
        case "/json":
          res.writeHead(200, { "content-type": "application/json" });
          res.end("{}");
          return;
        case "/big":
          res.writeHead(200, { "content-type": "text/html" }); // no content-length: streamed
          res.end(big);
          return;
        case "/big-declared":
          res.writeHead(200, { "content-type": "text/html", "content-length": String(big.length) });
          res.end(big);
          return;
        case "/slow":
          res.writeHead(200, { "content-type": "text/html" });
          res.write("<p>");
          return; // never ends
        case "/404":
          res.writeHead(404, { "content-type": "text/html" });
          res.end("nope");
          return;
        case "/redirect": {
          const n = Number(u.searchParams.get("n") ?? 0);
          res.writeHead(302, { location: n > 0 ? `/redirect?n=${n - 1}` : "/ok" });
          res.end();
          return;
        }
        case "/to-private":
          res.writeHead(301, { location: "http://intranet.test/admin" });
          res.end();
          return;
        case "/to-ftp":
          res.writeHead(301, { location: "ftp://example.test/x" });
          res.end();
          return;
        default:
          res.writeHead(500);
          res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://recipes.test:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  // "recipes.test" → the local test server; "intranet.test" → a private address.
  // Loopback is allowed only for the test server, so the real blocklist still applies otherwise.
  const opts = (extra: Partial<FetchOptions> = {}): FetchOptions => ({
    resolve: async (host) =>
      host === "recipes.test"
        ? [{ address: "127.0.0.1", family: 4 }]
        : host === "intranet.test"
          ? [{ address: "10.0.0.7", family: 4 }]
          : [{ address: "93.184.216.34", family: 4 }],
    isBlocked: (ip) => ip !== "127.0.0.1" && isBlockedAddress(ip),
    ...extra,
  });

  it("fetches an HTML page", async () => {
    const res = await fetchPage(`${base}/ok`, opts());
    expect(res).toEqual({ ok: true, html: "<html><body>Kartofler – ½ kg</body></html>", finalUrl: `${base}/ok` });
  });

  it("decodes the declared charset", async () => {
    const res = await fetchPage(`${base}/latin1`, opts());
    expect(res.ok && res.html).toBe("<p>Rødløg</p>");
  });

  it("decompresses gzip", async () => {
    const res = await fetchPage(`${base}/gzip`, opts());
    expect(res.ok && res.html).toBe("<p>pakket</p>");
  });

  it.each(["ftp://example.com/x", "file:///C:/Windows/win.ini", "javascript:alert(1)", "not a url", ""])(
    "rejects %j as invalid",
    async (url) => expect(await fetchPage(url, opts())).toEqual({ ok: false, error: "invalid-url" }),
  );

  it.each(["http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data", "http://10.0.0.1:8080/"])(
    "blocks the IP literal %s",
    async (url) => expect(await fetchPage(url)).toEqual({ ok: false, error: "blocked" }),
  );

  it("blocks a host name that resolves to a private address", async () => {
    expect(await fetchPage("http://intranet.test/", opts())).toEqual({ ok: false, error: "blocked" });
  });

  it("blocks localhost with the real resolver", async () => {
    expect(await fetchPage("http://localhost:3000/")).toEqual({ ok: false, error: "blocked" });
  });

  it("checks every redirect target again", async () => {
    expect(await fetchPage(`${base}/to-private`, opts())).toEqual({ ok: false, error: "blocked" });
    expect(await fetchPage(`${base}/to-ftp`, opts())).toEqual({ ok: false, error: "invalid-url" });
  });

  it("follows up to 3 redirects", async () => {
    const res = await fetchPage(`${base}/redirect?n=2`, opts()); // 3 hops: n=2 → n=1 → n=0 → /ok
    expect(res).toMatchObject({ ok: true, finalUrl: `${base}/ok` });
  });

  it("refuses more than 3 redirects", async () => {
    expect(await fetchPage(`${base}/redirect?n=3`, opts())).toEqual({ ok: false, error: "too-many-redirects" });
  });

  it("times out", async () => {
    expect(await fetchPage(`${base}/slow`, opts({ timeoutMs: 300 }))).toEqual({ ok: false, error: "timeout" });
  });

  it("caps the body at 5 MB, declared or streamed", async () => {
    expect(await fetchPage(`${base}/big-declared`, opts())).toEqual({ ok: false, error: "too-large" });
    expect(await fetchPage(`${base}/big`, opts())).toEqual({ ok: false, error: "too-large" });
  });

  it("requires HTML", async () => {
    expect(await fetchPage(`${base}/json`, opts())).toEqual({ ok: false, error: "not-html" });
  });

  it("reports HTTP errors", async () => {
    expect(await fetchPage(`${base}/404`, opts())).toEqual({ ok: false, error: "http-error" });
  });

  it("reports unreachable hosts as a network error", async () => {
    const res = await fetchPage("http://recipes.test:1/", opts());
    expect(res).toEqual({ ok: false, error: "network" });
  });
});
