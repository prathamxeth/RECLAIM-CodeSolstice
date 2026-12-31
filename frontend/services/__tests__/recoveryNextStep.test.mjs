import assert from "node:assert/strict";
import test from "node:test";
import {
  buildNextStepSpeechText,
  selectNextAction,
} from "../../lib/recoveryNextStep.ts";

test("selectNextAction skips completed and blocked actions", () => {
  const actions = [
    { id: "1", title: "Done", completed: true },
    { id: "2", title: "Blocked", completed: false, blocked: true },
    { id: "3", title: "Next", completed: false, explanation: "Do this now." },
  ];
  const next = selectNextAction(actions);
  assert.equal(next?.id, "3");
  assert.equal(buildNextStepSpeechText(next), "Next. Do this now.");
});

test("selectNextAction returns null when all actions are completed or blocked", () => {
  assert.equal(
    selectNextAction([{ id: "1", title: "Done", completed: true }]),
    null
  );
  assert.equal(selectNextAction([]), null);
  assert.equal(buildNextStepSpeechText(null), "");
});
