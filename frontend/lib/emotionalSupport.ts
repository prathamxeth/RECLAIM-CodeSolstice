import type { SparkMood } from "@/lib/sparkMotion";

const MOOD_STORAGE_PREFIX = "reclaim_current_mood";
const MOOD_HISTORY_PREFIX = "reclaim_mood_history";

function scopedKey(prefix: string, scopeKey?: string | null): string {
  const clean = scopeKey?.trim();
  return clean ? `${prefix}:${clean}` : `${prefix}:draft`;
}

const SAFETY_KEYWORDS = [
  "suicide",
  "kill myself",
  "self-harm",
  "self harm",
  "end my life",
  "hurt myself",
];

export function hasImmediateSafetyConcern(text: string): boolean {
  const lower = text.toLowerCase();
  return SAFETY_KEYWORDS.some((kw) => lower.includes(kw));
}

export function getSupportiveAcknowledgment(
  mood: SparkMood | null,
  situationTitle: string
): string {
  if (hasImmediateSafetyConcern(situationTitle)) {
    return "You don't have to carry this alone. If you're in immediate danger or thinking of hurting yourself, please reach out to a trusted person or local emergency/crisis helpline (in India: Tele-MANAS 14416 or 112) right away.";
  }

  const lower = situationTitle.toLowerCase();
  if (lower.includes("phone") && mood === "anxious") {
    return "Losing access to your phone can feel overwhelming. Let's start with protecting your accounts.";
  }
  if (lower.includes("laptop") && mood === "frustrated") {
    return "That's frustrating, especially with a deadline approaching. Let's check what can still be recovered.";
  }
  if (lower.includes("train") && mood === "overwhelmed") {
    return "That's a stressful situation. Let's take it one decision at a time.";
  }

  switch (mood) {
    case "anxious":
      return "It makes sense to feel on edge right now. We'll focus on one clear step at a time.";
    case "overwhelmed":
      return "Everything doesn't have to be solved at once. Let's start with the single most urgent step.";
    case "frustrated":
      return "Setbacks like this are genuinely frustrating. Let's channel that into what's still in your control.";
    case "sad":
      return "It's okay to feel shaken by this. Take your time—each small action helps.";
    case "calm":
    case "hopeful":
      return "Having a steady footing helps. Here is a clear sequence to move forward.";
    default:
      return "Let's break this down into manageable steps, one decision at a time.";
  }
}

export function loadSavedMood(scopeKey?: string | null): SparkMood | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      (sessionStorage.getItem(scopedKey(MOOD_STORAGE_PREFIX, scopeKey)) as SparkMood | null) ??
      null
    );
  } catch {
    return null;
  }
}

export function saveMood(mood: SparkMood | null, scopeKey?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const moodKey = scopedKey(MOOD_STORAGE_PREFIX, scopeKey);
    const historyKey = scopedKey(MOOD_HISTORY_PREFIX, scopeKey);
    if (!mood) {
      sessionStorage.removeItem(moodKey);
      return;
    }
    sessionStorage.setItem(moodKey, mood);
    const raw = sessionStorage.getItem(historyKey);
    const history: SparkMood[] = raw ? JSON.parse(raw) : [];
    if (history[history.length - 1] !== mood) {
      history.push(mood);
      sessionStorage.setItem(historyKey, JSON.stringify(history));
    }
  } catch {
    // sessionStorage unavailable
  }
}

export function loadMoodHistory(scopeKey?: string | null): SparkMood[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(scopedKey(MOOD_HISTORY_PREFIX, scopeKey));
    return raw ? (JSON.parse(raw) as SparkMood[]) : [];
  } catch {
    return [];
  }
}

export function clearAllEmotionalState(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (
        key &&
        (key.startsWith(MOOD_STORAGE_PREFIX) || key.startsWith(MOOD_HISTORY_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // sessionStorage unavailable
  }
}

const ANALYSIS_MOOD_REASSURANCE: Record<
  SparkMood,
  { en: string; hi: string }
> = {
  neutral: {
    en: "Breaking your situation into manageable actions.",
    hi: "आपकी स्थिति को आसान कदमों में बांट रहे हैं।",
  },
  happy: {
    en: "Let's turn this into clear, practical next steps.",
    hi: "चलिए इसे स्पष्ट और व्यावहारिक कदमों में बदलते हैं।",
  },
  sad: {
    en: "It's okay to take a moment.",
    hi: "थोड़ा ठहरना भी ठीक है।",
  },
  anxious: {
    en: "We can take this one step at a time.",
    hi: "हम एक बार में एक कदम आगे बढ़ सकते हैं।",
  },
  frustrated: {
    en: "Let's focus on what you can do next.",
    hi: "चलिए देखते हैं कि अब आप क्या कर सकते हैं।",
  },
  overwhelmed: {
    en: "You don't have to figure everything out at once.",
    hi: "आपको सब कुछ एक साथ सुलझाने की ज़रूरत नहीं है।",
  },
  calm: {
    en: "Let's find a practical way forward.",
    hi: "चलिए आगे बढ़ने का सही तरीका खोजते हैं।",
  },
  hopeful: {
    en: "Let's find a practical way forward.",
    hi: "चलिए आगे बढ़ने का सही तरीका खोजते हैं।",
  },
  confused: {
    en: "Let's make the next step clearer.",
    hi: "चलिए आपके अगले कदम को समझते हैं।",
  },
  relieved: {
    en: "Let's organize your next steps cleanly.",
    hi: "चलिए आपके अगले कदमों को व्यवस्थित करते हैं।",
  },
  tired: {
    en: "We'll keep things simple.",
    hi: "हम इसे आसान रखेंगे।",
  },
  unsure: {
    en: "Let's make the next step clearer.",
    hi: "चलिए आपके अगले कदम को समझते हैं।",
  },
};

export function getAnalysisMoodReassurance(
  mood: SparkMood | null,
  locale: "en" | "hi"
): string {
  const entry = ANALYSIS_MOOD_REASSURANCE[mood ?? "neutral"] ?? ANALYSIS_MOOD_REASSURANCE.neutral;
  return locale === "hi" ? entry.hi : entry.en;
}
