import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, hashOpaqueToken, sessionDurationSeconds, verifyPassword } from "../src/lib/auth";

test("password storage uses a salted one-way hash and verifies without plaintext storage", async () => {
  const password = "A-long-test-password-2086";
  const encoded = await hashPassword(password);
  assert.match(encoded, /^scrypt\$/);
  assert.notEqual(encoded, password);
  assert.equal(await verifyPassword(password, encoded), true);
  assert.equal(await verifyPassword("wrong-password", encoded), false);
});

test("opaque session token hashes are stable and session duration is bounded", () => {
  assert.equal(hashOpaqueToken("token"), hashOpaqueToken("token"));
  assert.notEqual(hashOpaqueToken("token"), "token");
  assert.ok(sessionDurationSeconds() >= 3600);
  assert.ok(sessionDurationSeconds() <= 86400);
});
