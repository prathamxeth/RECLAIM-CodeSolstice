export type ScenarioId =
  | "laptop-crash"
  | "job-loss"
  | "lost-phone"
  | "missed-transport"
  | "something-else";

export interface ScenarioShortcut {
  id: ScenarioId;
  label: string;
  prompt: string;
  accent: "cyan" | "yellow" | "pink";
}

export interface IntakeDraft {
  scenario: ScenarioId | null;
  situation: string;
  resources: string;
}
