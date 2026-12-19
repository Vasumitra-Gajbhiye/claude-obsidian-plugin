import { describe, expect, it } from "vitest";
import { isInside, looksSecret } from "../src/core/privacy";

describe("isInside", () => {
  it.each([
    ["Private/Keys.md", true],
    ["private/keys.md", true],
    ["/Private//Keys.md", true],
    ["./Private/Keys.md", true],
    ["Private", true],
    ["Private /Keys.md", true],
    ["Privateer/Ships.md", false],
    ["Notes/Private/Keys.md", false],
  ])("%s -> %s", (path, expected) => expect(isInside(path, ["Private"])).toBe(expected));

  it("ignores empty folder names instead of blocking everything", () => {
    expect(isInside("Notes/a.md", ["", " "])).toBe(false);
  });
});

describe("looksSecret", () => {
  it.each([
    "hostel wifi password is tiger123",
    "Password: hunter2",
    "ATM PIN 4821",
    "pin: 4821",
    "sk-" + "abc123def456ghi789",
    "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2",
    "q8Zt3LmX0vRk7YpB2nWc5HsD",
    "4111 1111 1111 1111",
    "8372-1029\n5521-9930\n1284-7756",
    "https://example.com/file?access_token=abcdefgh12345",
  ])("holds back %j", (t) => expect(looksSecret(t)).toBe(true));

  it.each([
    "change my password on the college portal",
    "pin the poster on the board at 4",
    "app idea: a password manager for families",
    "call the bank on 98765 43210",
    "https://example.com/posts/1234567890123456789?s=20",
    "https://example.com/a/UssfeKck6J1gvVEuhhvEUrAbCd12",
    "packing: charger, kurta, laptop",
    "read chapters 2024 2025 2026",
    "done is better than perfect",
  ])("lets through %j", (t) => expect(looksSecret(t)).toBe(false));

  // Spoken ones, as a speech model writes them.
  it.each([
    "my wifi password is tiger one two three",
    "My wifi password is Tiger 1 2 3.",
    "the password for the hostel wifi is tiger lily",
    "so um the password of my laptop is blue mango",
    "the OTP is five five one two",
    "my ATM pin is four eight two one",
    "OTP for the bank is 5 5 1 2",
    "pin number double four two one",
    "passcode one two three four",
    "password tiger one two three",
    "card number four one one one one one one one one one one one one one one one",
  ])("holds back spoken %j", (t) => expect(looksSecret(t)).toBe(true));

  it.each([
    "remind me to change my wifi password tomorrow",
    "the password for the college portal is too weak so change it",
    "the password for the router is written on the back",
    "I keep forgetting my password, set up a password manager",
    "ask dad for the wifi password at five",
    "app idea, show a one time code on the lock screen",
    "pin one poster near the gate and two in the hall",
    "read chapters one two three and four",
    "enter the pin code for Zanzibarra on the form",
  ])("lets through spoken %j", (t) => expect(looksSecret(t)).toBe(false));
});
