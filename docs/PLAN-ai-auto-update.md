# PLAN: Sentry AI Evergreen Engine (Auto-Update, Dynamic Model Discovery & Admin Governance)

## 1. Goal
Ensure the AI engine (`Sentry AI`) used across **PE Generator** is always up to date with Google's latest Gemini models, automatically falls back if any model version is deprecated, injects live institutional/pedagogical context from Firestore, and gives the Sole Administrator (`Wellington.norberto91@gmail.com`) real-time remote governance in `/admin`.

## 2. Selected Architecture (1a + 2a + 3a)
1. **Dynamic Model Discovery & Intelligent Fallback (`1a`)**:
   - Query `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}` to discover all available Gemini models supporting `generateContent`.
   - Rank models automatically by semantic generation (`3.x` > `2.5` > `2.0`) and stability, prioritizing the newest stable Flash/Pro model while maintaining a deduplicated fallback chain (`[preferredModel, discoveredLatest, 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-pro', 'gemini-2.0-flash']`).
   - Route all 9 AI operations in `src/features/ai-core/gemini.ts` through `generateWithEvergreenAI()`. If any model returns `404`, `deprecated`, or `unavailable`, automatically retry with the next model in the chain.
2. **Remote Governance in `/admin` via Firestore (`2a`)**:
   - Store global AI configuration in Firestore document `system_config/ai_settings` (readable by authenticated users, writable exclusively by `Wellington.norberto91@gmail.com`).
   - Create `src/components/Admin/AIGovernanceCard.tsx` in the Google Stitch visual standard and render it in `src/pages/AdminDashboard.tsx`.
   - Provide 1-click **"Sincronizar Catálogo Google & Testar Latência"** button, auto/manual model selector populated from the live Google API catalog, and live-editable **Diretriz Pedagógica Global (MSEP)**.
3. **Live Pedagogical Context Injection (`3a`)**:
   - Automatically enrich all AI calls with current date, academic year/semester, active institutional parameters from Firestore, and the Admin's global MSEP directive.

## 3. Files to Create / Modify
- `PE-Generator/firestore.rules`
- `PE-Generator/src/features/ai-core/gemini.ts`
- `PE-Generator/src/components/Admin/AIGovernanceCard.tsx`
- `PE-Generator/src/pages/AdminDashboard.tsx`
- `PE-Generator/src/components/layout/AppLayout.tsx`
