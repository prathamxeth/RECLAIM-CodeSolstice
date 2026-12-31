import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getFollowUpErrorMessage } from "../../lib/followUpErrors.ts";

test("proxy route exports maxDuration = 60 for long-running AI/cold-start requests", () => {
  const routePath = path.resolve(
    process.cwd(),
    "app/api/proxy/[...path]/route.ts"
  );
  const source = fs.readFileSync(routePath, "utf8");
  assert.equal(/export const maxDuration = 60;/.test(source), true);
});

test("getFollowUpErrorMessage preserves 401 and separates transient/request errors from network/502", () => {
  assert.equal(
    getFollowUpErrorMessage(401, "en"),
    "Your session has expired. Please sign in again."
  );
  assert.equal(
    getFollowUpErrorMessage(401, "hi"),
    "आपका सत्र समाप्त हो गया है। कृपया पुनः साइन इन करें।"
  );

  for (const status of [408, 503, 504]) {
    assert.match(getFollowUpErrorMessage(status, "en"), /timed out|temporarily unavailable/i);
    assert.match(getFollowUpErrorMessage(status, "hi"), /पुनः प्रयास/);
  }

  for (const status of [404, 409, 422]) {
    assert.match(getFollowUpErrorMessage(status, "en"), /current recovery state/i);
    assert.match(getFollowUpErrorMessage(status, "hi"), /रिकवरी स्थिति/);
  }

  for (const status of [502, 500, 0, undefined]) {
    assert.equal(
      getFollowUpErrorMessage(status, "en"),
      "Could not reach the follow-up service. Your question is preserved."
    );
    assert.equal(
      getFollowUpErrorMessage(status, "hi"),
      "फ़ॉलो-अप सेवा से संपर्क नहीं हो सका। आपका प्रश्न सुरक्षित है।"
    );
  }
});
