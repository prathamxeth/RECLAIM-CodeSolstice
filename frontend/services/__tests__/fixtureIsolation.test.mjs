import assert from "node:assert/strict";
import test from "node:test";
import { isCanonicalUuid } from "../../lib/uuidGuard.ts";

test("isCanonicalUuid accepts PostgreSQL UUIDs and rejects fixture/synthetic IDs", () => {
  assert.equal(isCanonicalUuid("692c0b14-382e-4274-a7b9-7dc0bf2efcc8"), true);
  assert.equal(isCanonicalUuid("dev-laptop-crash-fixture"), false);
  assert.equal(isCanonicalUuid("1"), false);
  assert.equal(isCanonicalUuid(""), false);
  assert.equal(isCanonicalUuid(null), false);
});
