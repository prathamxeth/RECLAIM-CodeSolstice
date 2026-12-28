import * as SecureStore from "expo-secure-store";

export type ActionStatus = "pending" | "completed" | "blocked";

export interface RecoveryAction {
  id: string;
  title: string;
  status: ActionStatus;
}

export interface RecoverySituation {
  id: string;
  title: string;
  status: "active" | "resolved";
  actions: RecoveryAction[];
  emotionalCheckIn?: "overwhelmed" | "steady" | "relieved";
  updatedAt: string;
  isDevExample?: boolean;
}

const STORAGE_KEY = "reclaim_situations_v1";

export async function loadSituations(): Promise<RecoverySituation[]> {
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecoverySituation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveSituations(
  situations: RecoverySituation[]
): Promise<void> {
  try {
    await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(situations));
  } catch {
    // SecureStore may be unavailable in non-native test environments
  }
}

export function createDevExampleSituation(): RecoverySituation {
  return {
    id: `dev-example-${Date.now()}`,
    title: "Laptop crashed before submission",
    status: "active",
    isDevExample: true,
    updatedAt: new Date().toISOString(),
    actions: [
      { id: "a1", title: "Check cloud storage.", status: "pending" },
      { id: "a2", title: "Locate another device.", status: "pending" },
      { id: "a3", title: "Check email attachments.", status: "pending" },
      { id: "a4", title: "Inform your professor.", status: "pending" },
      { id: "a5", title: "Resume your assignment.", status: "pending" },
    ],
  };
}
