import { describe, expect, it } from "vitest";
import {
  buildAuthInviteHref,
  buildInviteUrl,
  classifyInviteError,
  friendlyInviteError,
  normalizeInviteCode,
  safeDisplayName,
} from "./code";

describe("invite code helpers", () => {
  it("normalizes valid 8-char alphanumeric codes", () => {
    expect(normalizeInviteCode("jrkbykfw")).toBe("JRKBYKFW");
    expect(normalizeInviteCode("  ab12cd34  ")).toBe("AB12CD34");
  });

  it("rejects malformed, short, long, or empty codes", () => {
    expect(normalizeInviteCode("")).toBeNull();
    expect(normalizeInviteCode(null)).toBeNull();
    expect(normalizeInviteCode("SHORT")).toBeNull();
    expect(normalizeInviteCode("TOOLONGCODE")).toBeNull();
    expect(normalizeInviteCode("ABCD-123")).toBeNull();
    expect(normalizeInviteCode("A".repeat(100))).toBeNull();
  });

  it("builds invite URLs cleanly", () => {
    expect(buildInviteUrl("https://luvia-mocha.vercel.app/", "jrkbykfw")).toBe(
      "https://luvia-mocha.vercel.app/couple?code=JRKBYKFW",
    );
  });

  it("preserves invite codes on auth switch hrefs", () => {
    expect(buildAuthInviteHref("/login", "JRKBYKFW")).toBe("/login?code=JRKBYKFW");
    expect(buildAuthInviteHref("/signup", null)).toBe("/signup");
  });

  it("builds safe display names within 1..24 chars", () => {
    expect(safeDisplayName("  Aria  ", "a@example.com")).toBe("Aria");
    expect(safeDisplayName("", "partner@example.com")).toBe("partner");
    expect(safeDisplayName("X".repeat(40), "a@example.com").length).toBe(24);
    expect(safeDisplayName("", "")).toBe("Player");
  });

  it("classifies RPC errors and maps friendly messages", () => {
    expect(classifyInviteError(new Error("already_in_couple"))).toBe("already_in_couple");
    expect(classifyInviteError(new Error("already_member"))).toBe("already_member");
    expect(classifyInviteError(new Error("invite_expired"))).toBe("expired");
    expect(classifyInviteError(new Error("invite_accepted"))).toBe("accepted");
    expect(classifyInviteError(new Error("invite_declined"))).toBe("declined");
    expect(classifyInviteError(new Error("couple_full"))).toBe("full");
    expect(classifyInviteError(new Error("invalid_code"))).toBe("invalid");
    expect(classifyInviteError(new Error("not authenticated"))).toBe("not_authenticated");
    expect(friendlyInviteError(new Error("invite_expired"))).toMatch(/expired/i);
    expect(friendlyInviteError(new Error("already_in_couple"))).toMatch(/another shared world/i);
  });
});
