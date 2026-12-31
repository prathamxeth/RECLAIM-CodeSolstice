"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import {
  ConversationTurnList,
  type ConversationTurn,
} from "@/components/recovery/ConversationTurnList";
import { RecoveryFeedback } from "@/components/spark/RecoveryFeedback";

const SCENARIOS: Record<string, ConversationTurn[]> = {
  "Laptop crash": [
    { id: "1", role: "user", content: "My laptop crashed before submission." },
    {
      id: "2",
      role: "assistant",
      acknowledgment: "Got it. Let's take the next step from here.",
      content: "Check Google Drive from your phone to verify if your assignment auto-saved.",
      clarificationQuestion: "Did you save the assignment in Google Docs or locally?",
    },
  ],
  "Emotional + Exam": [
    { id: "1", role: "user", content: "My relationship ended and I cannot concentrate. I have an exam tomorrow." },
    {
      id: "2",
      role: "assistant",
      acknowledgment: "It's okay to take a moment.",
      content: "Let's keep tonight simple: pick one high-weight topic for 20 minutes, then rest.",
    },
  ],
  "Scholarship payment": [
    { id: "1", role: "user", content: "I submitted the scholarship form but the payment failed." },
    {
      id: "2",
      role: "assistant",
      acknowledgment: "Let's make the next step clearer.",
      content: "Check your bank statement for a pending debit before retrying.",
      clarificationQuestion: "Which portal or payment method failed, and do you have a transaction reference?",
    },
  ],
};

export default function ConversationPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const [selected, setSelected] = useState<string>("Laptop crash");
  const [resolved, setResolved] = useState(false);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 space-y-6">
      <header className="space-y-2">
        <p className="text-xs opacity-60">Dev-Only Conversational Preview (Simulated)</p>
        <h1 className="font-serif text-3xl">RECLAIM Conversational Recovery</h1>
      </header>

      <div className="flex flex-wrap gap-2">
        {Object.keys(SCENARIOS).map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setSelected(name);
              setResolved(false);
            }}
            className={`min-h-[44px] rounded-full border px-4 py-2 text-xs ${
              selected === name ? "border-[var(--primary)] font-semibold" : "opacity-70"
            }`}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setResolved(true)}
          className="min-h-[44px] rounded-full bg-[var(--primary)] px-4 py-2 text-xs text-white"
        >
          Confirm Resolution
        </button>
      </div>

      <ConversationTurnList turns={SCENARIOS[selected]} />

      {resolved && (
        <RecoveryFeedback
          initialMood="calm"
          onContinueRecovery={() => setResolved(false)}
          onSkip={() => setResolved(false)}
        />
      )}
    </main>
  );
}
