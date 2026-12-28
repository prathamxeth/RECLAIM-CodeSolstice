import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { RetroWindow } from "@/components/RetroWindow";
import { SCENARIO_SHORTCUTS } from "@/lib/scenarios";

const STAGES = [
  {
    step: "1. INPUT",
    title: "Describe your situation.",
    description:
      "Share what happened and what resources or support you currently have available.",
    bg: "bg-[#F92685] text-[#FFFFFF]",
  },
  {
    step: "2. PROCESSING",
    title: "Receive your recovery plan.",
    description:
      "RECLAIM organizes practical concerns and possible next actions into a structured checklist.",
    bg: "bg-[#FFDB00] text-[#111111]",
  },
  {
    step: "3. OUTPUT",
    title: "Take one step at a time.",
    description:
      "Track the actions you try at your own pace, keeping decision-making in your hands.",
    bg: "bg-[#00CFE5] text-[#111111]",
  },
];

const ACCENT_BG = {
  cyan: "bg-[#00CFE5] text-[#111111]",
  yellow: "bg-[#FFDB00] text-[#111111]",
  pink: "bg-[#F92685] text-[#FFFFFF]",
};

export default function HomePage() {
  return (
    <AppShell>
      <div className="space-y-12">
        {/* Hero */}
        <section className="neo-box bg-[#00CFE5] p-6 sm:p-10">
          <div className="max-w-3xl space-y-5">
            <p className="inline-block border-2 border-[#111111] bg-[#FFFDF8] px-2.5 py-1 font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold uppercase tracking-wider">
              RECOVERY WORKSPACE — PWA
            </p>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              When things go wrong, find your next step.
            </h1>
            <p className="max-w-2xl text-base font-medium leading-relaxed sm:text-lg">
              RECLAIM turns overwhelming everyday setbacks into manageable,
              personalized actions—combining practical crisis steps with a calm,
              structured pace.
            </p>
            <div className="pt-2">
              <Link
                href="/intake"
                className="neo-btn inline-block bg-[#FFDB00] px-6 py-3 text-sm font-bold uppercase tracking-wider text-[#111111] sm:text-base"
              >
                Start recovery
              </Link>
            </div>
          </div>
        </section>

        {/* Scenario Entry Points */}
        <section aria-labelledby="scenarios-heading" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="scenarios-heading"
              className="text-xl font-bold tracking-tight sm:text-2xl"
            >
              Common setbacks
            </h2>
            <span className="font-[family-name:var(--font-jetbrains-mono)] text-xs uppercase text-neutral-700">
              Select a starting point
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SCENARIO_SHORTCUTS.map((scenario) => (
              <Link
                key={scenario.id}
                href={`/intake?scenario=${scenario.id}`}
                className={`neo-btn flex items-center justify-between px-4 py-4 font-bold ${ACCENT_BG[scenario.accent]}`}
              >
                <span>{scenario.label}</span>
                <span
                  className="font-[family-name:var(--font-jetbrains-mono)] text-sm"
                  aria-hidden="true"
                >
                  -&gt;
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Three-Stage Recovery Process */}
        <RetroWindow title="HOW RECLAIM WORKS" accent="cream">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {STAGES.map((stage) => (
              <div
                key={stage.step}
                className={`neo-box-sm flex flex-col justify-between p-5 ${stage.bg}`}
              >
                <div className="space-y-2">
                  <span className="inline-block border border-[#111111] bg-[#FFFDF8] px-2 py-0.5 font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold text-[#111111]">
                    {stage.step}
                  </span>
                  <h3 className="text-lg font-bold leading-snug">
                    {stage.title}
                  </h3>
                  <p className="text-sm leading-relaxed opacity-95">
                    {stage.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </RetroWindow>
      </div>
    </AppShell>
  );
}
