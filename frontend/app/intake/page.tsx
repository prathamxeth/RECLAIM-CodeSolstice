"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { RetroWindow } from "@/components/RetroWindow";
import { SCENARIO_SHORTCUTS } from "@/lib/scenarios";
import type { ScenarioId } from "@/types/recovery";

function IntakeForm() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("scenario") as ScenarioId | null;
  const matchedInitial = SCENARIO_SHORTCUTS.find((s) => s.id === initialParam);

  const [selectedScenario, setSelectedScenario] = useState<ScenarioId | null>(
    matchedInitial ? matchedInitial.id : null
  );
  const [situation, setSituation] = useState<string>(
    matchedInitial ? matchedInitial.prompt : ""
  );
  const [resources, setResources] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(false);

  function handleSelectScenario(id: ScenarioId, prompt: string) {
    setSelectedScenario(id);
    setSituation(prompt);
    setError(null);
    setSubmitted(false);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!situation.trim()) {
      setError("Please describe what happened before continuing.");
      setSubmitted(false);
      return;
    }
    setError(null);
    setSubmitted(true);
  }

  function handleReset() {
    setSelectedScenario(null);
    setSituation("");
    setResources("");
    setError(null);
    setSubmitted(false);
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase tracking-wider text-neutral-700">
          STEP 01 — CRISIS INTAKE
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">
          What happened?
        </h1>
        <p className="max-w-2xl text-sm text-neutral-800 sm:text-base">
          Choose a shortcut or describe your situation in your own words.
        </p>
      </div>

      <RetroWindow title="SITUATION INTAKE" accent="yellow">
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <fieldset className="space-y-2">
            <legend className="font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase tracking-wider">
              Scenario shortcuts
            </legend>
            <div className="flex flex-wrap gap-2">
              {SCENARIO_SHORTCUTS.map((item) => {
                const isSelected = selectedScenario === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectScenario(item.id, item.prompt)}
                    aria-pressed={isSelected}
                    className={`neo-btn px-3 py-2 text-xs font-bold sm:text-sm ${
                      isSelected
                        ? "bg-[#111111] text-[#F5F1E6]"
                        : "bg-[#FFFDF8] text-[#111111]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label
              htmlFor="situation-input"
              className="block font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase tracking-wider"
            >
              Describe your situation
            </label>
            <textarea
              id="situation-input"
              rows={4}
              value={situation}
              onChange={(e) => {
                setSituation(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Example: My laptop crashed and my assignment is due tonight."
              className="w-full border-2 border-[#111111] bg-[#FFFDF8] p-3 text-sm text-[#111111] placeholder:text-neutral-500 sm:text-base"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="resources-input"
              className="block font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase tracking-wider"
            >
              Available resources or support (optional)
            </label>
            <input
              id="resources-input"
              type="text"
              value={resources}
              onChange={(e) => setResources(e.target.value)}
              placeholder="Example: Phone, campus library, teammate's laptop"
              className="w-full border-2 border-[#111111] bg-[#FFFDF8] p-3 text-sm text-[#111111] placeholder:text-neutral-500 sm:text-base"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="border-2 border-[#111111] bg-[#F92685] p-3 text-sm font-bold text-[#FFFFFF]"
            >
              {error}
            </div>
          )}

          {submitted && (
            <div
              role="status"
              className="border-2 border-[#111111] bg-[#00CFE5] p-4 text-sm text-[#111111]"
            >
              <p className="font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase">
                Intake draft captured locally
              </p>
              <p className="mt-1">
                AI recovery plan generation will connect here in the next
                phase.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="neo-btn bg-[#FFDB00] px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-[#111111]"
            >
              Continue
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="neo-btn bg-[#FFFDF8] px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-[#111111]"
            >
              Clear
            </button>
          </div>
        </form>
      </RetroWindow>
    </div>
  );
}

export default function IntakePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="neo-box bg-[#FFFDF8] p-6 font-[family-name:var(--font-jetbrains-mono)] text-sm">
            Loading intake workspace...
          </div>
        }
      >
        <IntakeForm />
      </Suspense>
    </AppShell>
  );
}
