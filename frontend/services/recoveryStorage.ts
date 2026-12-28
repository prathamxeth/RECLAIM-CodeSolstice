import * as SecureStore from "expo-secure-store";

export type ActionStatus = "pending" | "completed" | "blocked";

export interface RecoveryAction {
  id: string;
  title: string;
  status: ActionStatus;
}

export interface RecoverySource {
  title: string;
  publisher: string;
  guidance?: string;
  url: string;
}

export interface RecoverySituation {
  id: string;
  title: string;
  subtitle?: string;
  status: "active" | "resolved";
  actions: RecoveryAction[];
  sources?: RecoverySource[];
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
    title: "Laptop crashed",
    subtitle: "Assignment due tonight",
    status: "active",
    isDevExample: true,
    updatedAt: new Date().toISOString(),
    actions: [
      { id: "a1", title: "Check cloud storage", status: "completed" },
      { id: "a2", title: "Search shared chats", status: "pending" },
      { id: "a3", title: "Email my professor", status: "pending" },
    ],
  };
}
