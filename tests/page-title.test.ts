import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Files that run on the Mac reach Node through "require", as inside Obsidian.
(globalThis as any).require = createRequire(import.meta.url);
const { fetchTitle } = await import("../src/desktop/page-title");

const LOCAL = { isAllowed: (a: string) => a === "127.0.0.1", anyPort: true };
let server: Server, site: string;
const seen: IncomingMessage[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push(req);
    const html = (body: string | Buffer, type = "text/html; charset=utf-8") => res.writeHead(200, { "content-type": type, "set-cookie": "a=b" }).end(body);
    const to = (location: string) => res.writeHead(302, { location, "set-cookie": "a=b" }).end();
    if (req.url === "/kites") return html("<head><title>Kites &amp; wind 🪁</title>");
    if (req.url === "/old") return to("/kites");
    if (req.url === "/loop") return to("/loop");
    if (req.url === "/inside") return to("http://10.0.0.1/admin");
    if (req.url === "/blocked") return to("http://bank.example/kites");
    if (req.url === "/secret") return to("/kites?token=abcdef123456");
    if (req.url === "/file") return to("file:///etc/hosts");
    if (req.url === "/latin") return html(Buffer.from("<title>Caf\xe9</title>", "latin1"), "text/html; charset=iso-8859-1");
    if (req.url === "/picture") return html("<title>no</title>", "image/png");
    if (req.url === "/huge") return html(`${" ".repeat(400_000)}<title>too far</title>`);
    if (req.url === "/slow") return void res.writeHead(200, { "content-type": "text/html" }).write("<head>");
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("fetchTitle", () => {
  it.each([["/kites", "Kites & wind 🪁"], ["/old", "Kites & wind 🪁"], ["/latin", "Café"]])("%s -> %s", async (path, title) =>
    expect(await fetchTitle(site + path, [], LOCAL)).toBe(title));

  it.each(["/loop", "/inside", "/secret", "/file", "/picture", "/huge", "/missing"])("gives nothing for %s", async (path) =>
    expect(await fetchTitle(site + path, [], LOCAL)).toBe(""));

  it("stops at a blocked site, also after a redirect", async () => {
    expect(await fetchTitle(`${site}/blocked`, ["bank.example"], LOCAL)).toBe("");
    const before = seen.length;
    expect(await fetchTitle(`${site}/kites`, ["127.0.0.1"], LOCAL)).toBe("");
    expect(seen).toHaveLength(before);
  });

  it("never contacts this Mac or the local network", async () => {
    const before = seen.length;
    const port = site.split(":").pop();
    for (const host of ["127.0.0.1", "localhost", "0x7f.1", "[::1]", "[::ffff:127.0.0.1]"]) {
      expect(await fetchTitle(`http://${host}:${port}/kites`, [])).toBe("");
      expect(await fetchTitle(`http://${host}:${port}/kites`, [], { isAllowed: () => false, anyPort: true })).toBe("");
    }
    expect(seen).toHaveLength(before);
  });

  it("sends nothing that identifies anyone, and no cookies", async () => {
    seen.length = 0;
    await fetchTitle(`${site}/old`, [], LOCAL);
    expect(seen).toHaveLength(2);
    for (const { headers } of seen) {
      expect(Object.keys(headers).sort()).toEqual(["accept", "accept-encoding", "accept-language", "connection", "host", "user-agent"]);
      expect(headers["user-agent"]).toBe("Mozilla/5.0 (compatible)");
    }
  });

  it("gives up on a page that never finishes", async () => {
    const start = Date.now();
    expect(await fetchTitle(`${site}/slow`, [], LOCAL)).toBe("");
    expect(Date.now() - start).toBeLessThan(6000);
  }, 8000);
});
