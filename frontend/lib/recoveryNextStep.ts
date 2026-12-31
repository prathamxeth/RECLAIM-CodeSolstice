export interface RecoveryActionCandidate {
  id: string;
  title: string;
  completed: boolean;
  blocked?: boolean;
  explanation?: string;
}

export function selectNextAction<T extends RecoveryActionCandidate>(
  actions: T[]
): T | null {
  return actions.find((a) => !a.completed && !a.blocked) ?? null;
}

export function buildNextStepSpeechText(
  action: RecoveryActionCandidate | null
): string {
  if (!action) return "";
  return action.explanation
    ? `${action.title}. ${action.explanation}`
    : action.title;
}
