import assert from "node:assert/strict";
import test from "node:test";
import { platforms } from "../src/lib/site.ts";

test("platform release manifest keeps unverified builds unavailable", () => {
  assert.deepEqual(platforms.map(({ id }) => id), ["android", "macos", "ios", "windows"]);
  for (const platform of platforms) {
    assert.equal(platform.downloadUrl, null);
    assert.equal(platform.releaseVersion, null);
    assert.equal(platform.minimumOperatingSystem, null);
    assert.deepEqual(platform.supportedArchitectures, []);
    assert.equal(platform.fileSizeBytes, null);
    assert.equal(platform.releaseNotesUrl, null);
    assert.equal(platform.integrityChecksumSha256, null);
    assert.equal(platform.lastUpdated, null);
  }
  assert.equal(platforms.find(({ id }) => id === "ios").state, "waitlist");
  assert.equal(platforms.find(({ id }) => id === "windows").state, "planned");
});
