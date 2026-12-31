import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyProxyFetchError,
  createUpstreamSignal,
  normalizeUpstreamErrorBody,
} from "../../lib/bffProxyUtils.ts";

test("normalizeUpstreamErrorBody converts Render HTML 502 into structured JSON", () => {
  const html = "<!DOCTYPE html><html><title>502</title></html>";
  const res = normalizeUpstreamErrorBody(502, "text/html; charset=utf-8", html);
  assert.equal(res.normalized, true);
  assert.equal(res.contentType, "application/json");
  const parsed = JSON.parse(res.body);
  assert.equal(parsed.detail.code, "upstream_bad_gateway");
});

test("normalizeUpstreamErrorBody preserves JSON 503 ai_service_unavailable", () => {
  const body = JSON.stringify({
    detail: { code: "ai_service_unavailable", message: "Service unavailable" },
  });
  const res = normalizeUpstreamErrorBody(503, "application/json", body);
  assert.equal(res.normalized, false);
  assert.equal(res.body, body);
});

test("classifyProxyFetchError distinguishes timeout, network failure, and client abort", () => {
  const timeoutErr = classifyProxyFetchError(new Error("aborted"), false, true);
  assert.equal(timeoutErr.status, 504);
  assert.equal(timeoutErr.code, "upstream_timeout");

  const netErr = classifyProxyFetchError(new TypeError("fetch failed"), false, false);
  assert.equal(netErr.status, 502);
  assert.equal(netErr.code, "upstream_unreachable");

  const abortErr = classifyProxyFetchError(new Error("aborted"), true, false);
  assert.equal(abortErr.status, 499);
  assert.equal(abortErr.code, "client_cancelled");
});

test("createUpstreamSignal propagates client abort and cleans up", () => {
  const client = new AbortController();
  const guard = createUpstreamSignal(client.signal, 5000);
  assert.equal(guard.signal.aborted, false);
  client.abort("user navigated away");
  assert.equal(guard.signal.aborted, true);
  assert.equal(guard.didTimeout(), false);
  guard.cleanup();
});
