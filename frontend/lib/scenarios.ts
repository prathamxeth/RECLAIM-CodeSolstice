import type { ScenarioShortcut } from "@/types/recovery";

export const SCENARIO_SHORTCUTS: ScenarioShortcut[] = [
  {
    id: "laptop-crash",
    label: "Laptop crash",
    prompt: "My laptop crashed and my assignment or work deadline is approaching.",
    accent: "yellow",
  },
  {
    id: "job-loss",
    label: "Job loss",
    prompt: "I lost my job today. I feel overwhelmed and need a clear next step.",
    accent: "pink",
  },
  {
    id: "lost-phone",
    label: "Lost phone",
    prompt: "I lost my phone and need to secure my accounts and contacts.",
    accent: "cyan",
  },
  {
    id: "missed-transport",
    label: "Missed transport",
    prompt: "I missed my transport and need to handle the immediate delay.",
    accent: "yellow",
  },
  {
    id: "something-else",
    label: "Something else",
    prompt: "",
    accent: "cyan",
  },
];
