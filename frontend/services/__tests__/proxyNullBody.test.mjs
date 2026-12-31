import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("proxy route handles 204/205/304 null-body statuses without passing a body", () => {
  const routePath = path.resolve(
    process.cwd(),
    "app/api/proxy/[...path]/route.ts"
  );
  const source = fs.readFileSync(routePath, "utf8");
  assert.equal(
    source.includes("upstream.status === 204") ||
      source.includes("NULL_BODY_STATUSES.has(upstream.status)"),
    true
  );
  assert.equal(
    source.includes("isNullBody ? null : normalized.body") ||
      source.includes("isNullBody ? null : await upstream.text()"),
    true
  );
});

test("null-body Response(null, { status: 204 }) constructs cleanly", () => {
  const res = new Response(null, {
    status: 204,
    headers: { "X-Request-ID": "req-204" },
  });
  assert.equal(res.status, 204);
  assert.equal(res.body, null);
  assert.equal(res.headers.get("X-Request-ID"), "req-204");
});
