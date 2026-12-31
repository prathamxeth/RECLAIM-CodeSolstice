import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

function flattenKeys(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test("en.json and hi.json have identical translation key parity", () => {
  const root = path.resolve(import.meta.dirname, "../../messages");
  const en = JSON.parse(fs.readFileSync(path.join(root, "en.json"), "utf8"));
  const hi = JSON.parse(fs.readFileSync(path.join(root, "hi.json"), "utf8"));
  assert.deepEqual(flattenKeys(en), flattenKeys(hi));
});
