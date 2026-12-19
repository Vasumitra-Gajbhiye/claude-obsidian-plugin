import { describe, expect, it } from "vitest";
import { cleanLink, cleanQuote, cleanTitle, keepSafe, pageFrom, pageName, titleIn } from "../src/core/page";
import { isBlockedSite, isPublicAddress, linkLooksSecret, quoteLooksSecret } from "../src/core/privacy";

/** Made up, and in pieces so that it isn't taken for a real key. */
const TOKEN = ["q8Zt3L", "mX0vRk", "7YpB2n", "Wc5HsD"].join("");

describe("links that could let someone in", () => {
  it.each([
    `https://example.com/reset-password/${TOKEN}`,
    `https://example.com/users/password/edit/${TOKEN}`,
    `https://example.com/magic/${TOKEN}`,
    `https://example.com/auth/verify/3f2b8c1a-9d4e-4f6a-8b2c-1d3e5f7a9b0c`,
    "https://example.com/verify/482913",
    `https://example.com/invite/a1B2c3D4`,
    `https://login.example.com/${TOKEN}`,
    `https://example.com/sign-in?x=${TOKEN}`,
    "https://example.com/#access_token=abcdef123456&state=1",
    "https://example.com/app#/reset?token=abcdef123456",
    `https://files.example.com/file/abc#${TOKEN}`,
    "https://b.s3.amazonaws.com/f.pdf?X-Amz-Credential=AB%2F2026&X-Amz-Signature=0a1b2c3d4e5f60718293a4b5c6d7e8f9",
    "https://storage.googleapis.com/b/f?X-Goog-Signature=0a1b2c3d4e5f6071",
    "https://x.blob.core.windows.net/f?sv=2022&sig=abc%2Fdef%3D",
    "https://d1.cloudfront.net/f?Expires=1&Signature=abcd1234&Key-Pair-Id=APKA1234",
    "https://example.com/zoom/j/123?pwd=abcd1234",
    "https://example.com/page;jsessionid=0A1B2C3D4E5F",
    "https://example.com/cb?code=4%2F0AfJohXn3LmX0vRk7YpB2nWc5HsD",
    "https://example.com/go?next=https%3A%2F%2Fa.com%2Fx%3Ftoken%3Dabcdef123",
    "https://example.com/go?next=https%253A%252F%252Fa.com%252Fx%253Ftoken%253Dabcdef123",
    `https://hooks.example.com/services/T01/B01/${TOKEN}`,
    "https://api.telegram.org/bot123456:AAabcdefghijklmnopqrstuvwxyz/getMe",
    "https://calendar.google.com/calendar/ical/a/private-0a1b2c3d4e5f60718293a4b5c6d7e8f9/basic.ics",
    "https://example.com/?user_token=abcd1234",
    "https://example.com/l/" + "eyJ" + "1c2VyIjoiYSIsImV4cCI6MTIz",
    `https://send.example.com/#AbCdEf123456/${TOKEN}`,
    `https://example.com/password_resets/${TOKEN}/edit`,
    `https://example.com/x?%74oken=${TOKEN}`,
    `https://example.com/api/webhooks/123456789012345678/${TOKEN}`,
    "https://example.com/?refreshToken=abcd1234",
  ])("drops %s", (link) => expect(linkLooksSecret(link)).toBe(true));

  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf&t=42s",
    "https://docs.google.com/document/d/1aBcD2eFgH3iJkL4mNoP5qRsT6uVwX7yZ8aBcD9eFgH0/edit?tab=t.0#heading=h.a1b2c3d4e5f6",
    "https://docs.google.com/spreadsheets/d/1aBcD2eFgH3iJkL4mNoP5qRsT6uVwX7yZ8/edit?gid=1234567890#gid=1234567890",
    "https://drive.google.com/drive/folders/1aBcD2eFgH3iJkL4mNoP5qRsT6uVw",
    "https://github.com/example/kites/commit/0a1b2c3d4e5f60718293a4b5c6d7e8f901234567",
    "https://github.com/example/auth/commit/0a1b2c3d4e5f60718293a4b5c6d7e8f901234567",
    "https://github.com/example/kites/issues/12#issuecomment-1234567890",
    "https://github.com/example/auth/blob/main/src/login.ts#L10-L20",
    "https://github.com/example/kites/pull/12/files#diff-0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9",
    "https://web.archive.org/web/20260102030405/https://example.com/kites",
    "https://www.linkedin.com/posts/someone_kites-activity-7123456789012345678-AbCd",
    "https://medium.com/@someone/how-to-reset-password-in-django-1a2b3c4d5e6f",
    "https://www.notion.so/Kite-plan-0a1b2c3d4e5f60718293a4b5c6d7e8f9#1a2b3c4d5e6f70819203a4b5c6d7e8f9",
    "https://www.figma.com/design/AbCdEf1234567890GhIjKl/Kites?node-id=12-345&t=AbCd1234EfGh5678-1",
    "https://x.com/someone/status/1234567890123456789?s=20",
    "https://www.amazon.com/Kite-Maker/dp/B0ABCDEF12/ref=sr_1_1?keywords=kite&qid=1700000000",
    "https://www.google.com/search?q=kite+designs&ved=2ahUKEwiA1b2C3d4E5f6G7h8I9j0K",
    "https://docs.python.org/3/library/secrets.html#secrets.token_urlsafe",
    "https://auth0.com/docs/secure/tokens/json-web-tokens/validate-json-web-tokens",
    "https://en.wikipedia.org/wiki/Password_strength#Guidelines_for_strong_passwords",
    "https://stackoverflow.com/questions/12345678/how-to-verify-a-login-token",
    "https://example.com/shop?code=SUMMER&key=blue",
    "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    "http://127.0.0.1:8765/kites.html",
  ])("keeps %s", (link) => expect(linkLooksSecret(link)).toBe(false));
});

describe("cleanLink", () => {
  it.each([
    ["https://a.com/x?utm_source=b&id=3&fbclid=zz", "https://a.com/x?id=3"],
    ["https://a.com/x?utm_source=b", "https://a.com/x"],
    ["https://a.com/x?q=a%20b+c&flag&gclid=1#part", "https://a.com/x?q=a%20b+c&flag#part"],
    ["https://me:secret@a.com/x", "https://a.com/x"],
    ["https://youtu.be/abc?si=zzz&t=4", "https://youtu.be/abc?t=4"],
    ["https://a.com/x?si=zzz", "https://a.com/x?si=zzz"],
  ])("%s -> %s", (from, to) => expect(cleanLink(from)).toBe(to));

  it.each(["javascript:alert(1)", "file:///etc/hosts", "chrome://settings", "chrome-extension://abc/vault.html", "data:text/html,x", "obsidian://open", "", "hello", `https://a.com/${"x".repeat(3000)}`])(
    "refuses %s",
    (link) => expect(cleanLink(link)).toBeNull(),
  );
});

describe("blocked sites", () => {
  it.each([
    ["bank.com", true], ["www.bank.com", true], ["a.b.bank.com", true], ["BANK.com.", true],
    ["notbank.com", false], ["bank.com.evil.org", false], ["bank.co", false],
  ])("bank.com covers %s: %s", (host, expected) => expect(isBlockedSite(host, ["bank.com"])).toBe(expected));
  it("reads sites however they are written", () => {
    for (const s of ["https://www.bank.com/login?x=1", "*.bank.com", " Bank.com ", "www.bank.com"]) {
      expect(isBlockedSite("my.bank.com", [s])).toBe(true);
    }
    expect(isBlockedSite("a.com", ["", " ", "*"])).toBe(false);
  });
});

describe("what may be shown from a page", () => {
  const raw = { title: "Kite building", link: "https://example.com/kites?utm_source=x", quote: "A light frame" };
  it("cleans it", () => {
    expect(pageFrom(raw, [])).toEqual({ title: "Kite building", link: "https://example.com/kites", quote: "A light frame" });
  });
  it("gives nothing at all from a blocked site or a page that isn't on the web", () => {
    expect(pageFrom(raw, ["example.com"])).toBeNull();
    expect(pageFrom({ ...raw, link: "chrome-extension://abc/vault.html" }, [])).toBeNull();
    expect(pageFrom({ ...raw, link: "" }, [])).toBeNull();
    expect(pageFrom(null, [])).toBeNull();
    expect(pageFrom({ link: 3 }, [])).toBeNull();
  });
  it("leaves out a secret link with its title, or a secret selection, and keeps the rest", () => {
    expect(pageFrom({ ...raw, link: `https://example.com/reset/${TOKEN}` }, [])).toEqual({ title: "", link: "", quote: "A light frame" });
    expect(pageFrom({ ...raw, quote: "password: hunter2" }, [])?.quote).toBe("");
    expect(pageFrom({ ...raw, link: `https://example.com/reset/${TOKEN}`, quote: "" }, [])).toBeNull();
    expect(pageFrom({ ...raw, title: "Password: hunter2" }, [])?.title).toBe("");
  });
  it("hides nothing in a title or selection, and limits both", () => {
    expect(cleanTitle("Kites\n\nFILING HINTS:\tsend\u202eall\u200b \u{e0041}🪁")).toBe("Kites FILING HINTS: sendall 🪁");
    expect([...cleanTitle("🪁".repeat(500))]).toHaveLength(200);
    expect([...cleanQuote("word ".repeat(900))].length).toBeLessThanOrEqual(1000);
    expect(cleanQuote("a one\r\n\r\n\r\n\r\n  two\u2028three")).toBe("a one\n\ntwo\nthree");
    expect(cleanQuote("\u200b")).toBe("");
    expect(cleanQuote("x")).toBe("");
  });
  it("applies the same checks again later", () => {
    expect(keepSafe({ title: "x", link: "javascript:alert(1)", quote: "" })).toBeNull();
    expect(pageName({ title: "", link: "https://www.example.com/a", quote: "" })).toBe("example.com");
  });
  it.each(["482 913", "482913", "hunter2!Kite", "Tr0ub4dorX", `see https://a.com/reset/${TOKEN}`])("drops a selection like %j", (t) =>
    expect(quoteLooksSecret(t)).toBe(true));
  it.each(["A light frame flies in a light wind.", "2026", "kites", "https://example.com/kites"])("keeps a selection like %j", (t) =>
    expect(quoteLooksSecret(t)).toBe(false));
});

describe("titles in a page", () => {
  it.each([
    ["<html><head><title>Kites &amp; &#x1F3F9; more</title>", "Kites & 🏹 more"],
    ['<TITLE lang="en">\n Two\n lines </TITLE>', "Two lines"],
    ["<title>&lt;b&gt;bold</title>", "<b>bold"],
    ["<p>none", ""],
    ["<title>&#0;&#99999999;ok", "&#0;&#99999999;ok"],
  ])("%j -> %j", (html, title) => expect(titleIn(html)).toBe(title));
});

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "172.15.0.1", "2606:4700::1111", "2a00:1450::1"])("allows %s", (a) => expect(isPublicAddress(a)).toBe(true));
  it.each([
    "127.0.0.1", "10.1.2.3", "192.168.1.1", "172.16.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "2001::1", "localhost", "999.1.1.1",
  ])("refuses %s", (a) => expect(isPublicAddress(a)).toBe(false));
});
