# System Patterns — CantaYollotl

## Navigation & Layout
- **Expo Router v5** (`expo-router/entry`) with root `Stack` (`app/_layout.tsx` wrapped in `I18nProvider`), 3-tab bottom navigator (`Train` -> `app/(tabs)/index.tsx`, `Progress` -> `app/(tabs)/progress.tsx`, `Profile` -> `app/(tabs)/profile.tsx`), `(onboarding)` stack (`range-finder`), modal/push screens (`/auth`, `/paywall`), and exercise session screens (`/session/pitch-single-note-04`, `/session/[exerciseId]`).

## Audio, Pitch Engine & Interruption Rules
- **DSP Boundary:** `modules/pitch-engine/cpp/yin_core.cpp` declares the YIN pitch detection, RMS gating, and median-smoothing interface (strictly untouched); `modules/pitch-engine/yin.ts` provides a safe JS wrapper without crashing when the native JSI/TurboModule is absent.
- **Session Engine State:** Active pitch sessions track running state via a Reanimated shared value (`isRunningSv`) inside `lib/pitchEngine.ts` so UI/canvas animations and interruption handlers share a single source of truth.
- **Interruptions:** On iOS `AVAudioSession` interruption, Android audio-focus loss, or `AppState` leaving `'active'`, the session immediately stops `PitchEngine` & audio cues, sets `isRunningSv.value = false`, and renders a manual **Resume** prompt (never resumes silently).
- **Audio Route Latency:** `lib/audioRoute.ts` exposes `AudioRouteInfo { hasHighLatency, routeName, routeType }` and subscription hooks. Whenever `hasHighLatency` is true (e.g., Bluetooth HFP/SCO), keep the warning banner visible and disable auto-locking in `range-finder`.
- **Playback-Only Reference Cues:** `lib/toneSynth.ts` synthesizes warm 16-bit PCM WAV reference notes and metronome clicks purely in memory; `lib/audioCue.ts` plays them via `expo-audio` + `expo-haptics` without ever recording or persisting microphone audio.

## Offline-First Persistence & Progress Analytics (`lib/offlineQueue.ts`, `lib/supabase.ts`)
- Sessions (`public.sessions`) and throat check-ins (`public.safety_checkins`) attempt direct insert when signed in and online; on failure or offline/guest state, payloads are persisted in `expo-secure-store` queues (`offline_sessions`, `offline_checkins`) and mirrored to a bounded local history cache for instant offline Progress & Vocal Safety rendering.
- `flushOfflineQueue()` strips local metadata (`queued_at`) before inserting, retains only items that fail to flush (no data loss on partial network failures), and runs on app mount, `AppState` -> `'active'`, and explicit sync actions.
- `lib/progressStats.ts` computes daily streaks, 7-day activity buckets, exercise mastery levels, and score trends; `lib/vocalSafety.ts` assesses recent 48-hour check-ins for hydration or vocal-rest guidance.

## Billing & Security Architecture
- Client reads RevenueCat entitlements (`PRO_ENTITLEMENT_ID = 'pro'`) via `lib/purchases.ts` and falls back to `profiles.subscription_tier === 'pro'` read from Supabase.
- Client **never** updates `profiles.subscription_tier`; only `supabase/functions/revenuecat-webhook/index.ts` (authenticated with `REVENUECAT_WEBHOOK_SECRET` and service role key) updates subscription tier and expiration, reinforced by a PostgreSQL `BEFORE UPDATE` trigger in `supabase/migrations/20261229000000_initial_schema.sql`.
- PostgreSQL RLS policies use `(select auth.uid())` for optimal query planning and strictly isolate rows per user across `profiles`, `vocal_ranges`, `sessions`, and `safety_checkins`.
- `public.delete_user_account()` is a `SECURITY DEFINER` RPC scoped to `auth.uid()` that deletes the authenticated user's data and auth record.
