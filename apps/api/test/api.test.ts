import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("care pathways API", () => {
  it("returns 404 for an unknown route", async () => {
    const res = await exports.default.fetch("http://example.com/nope");
    expect(res.status).toBe(404);
  });

  it("rejects a pathway without steps", async () => {
    const res = await exports.default.fetch("http://example.com/pathways", {
      method: "POST",
      body: JSON.stringify({ id: "x", title: "Test", condition: "Test" }),
    });
    expect(res.status).toBe(400);
  });

  it("requires an editor when recording an edit", async () => {
    const res = await exports.default.fetch("http://example.com/pathways/x/edits", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});