import assert from "node:assert/strict";
import test from "node:test";
import { boundedText, isRecord, normalizeEmail } from "../src/lib/validation.ts";

test("normalizes email addresses without accepting headers or malformed input", () => {
  assert.equal(normalizeEmail("  PERSON@Example.com  "), "person@example.com");
  assert.equal(normalizeEmail("person@example.com\r\nBcc:someone@example.net"), null);
  assert.equal(normalizeEmail("name@localhost"), null);
  assert.equal(normalizeEmail("x".repeat(250) + "@example.com"), null);
  assert.equal(normalizeEmail(null), null);
});

test("bounded message input rejects empty, overlong and control-character content", () => {
  assert.equal(boundedText("  A useful message  ", 40), "A useful message");
  assert.equal(boundedText("\n", 40), null);
  assert.equal(boundedText("a".repeat(41), 40), null);
  assert.equal(boundedText("safe\u0000unsafe", 40), null);
});

test("form payload validation accepts only plain objects", () => {
  assert.equal(isRecord({ email: "adult@example.com" }), true);
  assert.equal(isRecord(["adult@example.com"]), false);
  assert.equal(isRecord(null), false);
});
