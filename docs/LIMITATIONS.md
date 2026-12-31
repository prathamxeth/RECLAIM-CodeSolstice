# Known Limitations & Safety Boundaries

1. **Not an Emergency Response Service:** RECLAIM is an informational recovery companion. For immediate physical danger, medical emergencies, or active crime, contact official emergency services (`112` in India, `911` in the US, or your local emergency number).
2. **No Recovery Guarantees:** AI-generated recovery plans and citations are advisory and require user judgment; RECLAIM cannot guarantee financial, data, or legal recovery.
3. **Third-Party API Quotas & Availability:** Live generation, search grounding, and voice synthesis depend on Google Gemini, Tavily, and Sarvam AI availability and free-tier rate limits.
4. **Cold Starts:** Staging Render services may experience cold-start latency after periods of inactivity.
5. **Browser-Dependent Voice Capabilities:** Real-time microphone waveform (`Web Audio API`) and interim speech recognition (`Web Speech API`) depend on browser support and microphone permissions; Sarvam STT serves as the transcription path.
6. **Search Evidence Availability:** Live web search results depend on public source availability; when unavailable, RECLAIM falls back to its curated knowledge base.
