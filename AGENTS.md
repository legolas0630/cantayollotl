# AGENTS.md — CantaYollotl Handoff Spec

## Project Summary
**CantaYollotl** (`CantaYollotl - Vocal Trainer` / `CantaYollotl - Entrenador de Voz`) is a cross-platform Expo / React Native singing trainer with real-time on-device C++ YIN pitch detection, React Native Skia 60 FPS piano roll (`PitchRibbon`), Supabase PostgreSQL + Edge Functions, and RevenueCat billing.

## Visual Identity
- **Background:** `#070b16` (Obsidian)
- **Accents:** `#4ade80` (Neon Mint), `#38bdf8` (Electric Sky), warm marigold/coral accents
- **Theme:** Mesoamerican / Nahuatl / Wixarica geometric motifs, yollotl heart-microphone icon, and Lotería-inspired promotional cards.

## Repository & Landing Page Handoff
- **GitHub Repo:** `https://github.com/legolas0630/cantayollotl` (default branch `main`)
- **Landing Page (Vercel):** Host the public bilingual marketing/waitlist landing page on Vercel (`CantaYollotl - Vocal Trainer` / `CantaYollotl - Entrenador de Voz`), embedding the approved Mesoamerican/Wixarica banner and Lotería card assets.
- **Domain & Assets:** Keep `EXPO_PUBLIC_*` keys only in client/Vercel env vars; never commit `SUPABASE_SERVICE_ROLE_KEY` or `REVENUECAT_WEBHOOK_SECRET`.

## Hard Boundaries (Do Not Break)
- **Audio DSP:** Do not alter pitch math, RMS gating, or median-smoothing invariants in `modules/pitch-engine/cpp/yin_core.cpp`.
- **Privacy:** Never record, persist to disk, or upload raw microphone audio.
- **Billing Authority:** Never trust client-side `profiles.subscription_tier` updates; webhooks live in `supabase/functions/revenuecat-webhook/index.ts`.
- **Account Deletion:** Keep `public.delete_user_account()` RPC wired in `app/(tabs)/profile.tsx`.

## Environment Variables
- Client (`EXPO_PUBLIC_*`): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_RC_IOS_API_KEY`, `EXPO_PUBLIC_RC_ANDROID_API_KEY`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.
- Edge Function secret: `REVENUECAT_WEBHOOK_SECRET` (never expose in client bundles).

## Audio Interruption & Route Rules
- On iOS `AVAudioSession` interruptions (phone calls, Siri, alarms) or Android audio-focus loss, stop/pause `PitchEngine`, clear `isRunningSv.value = false`, and show a manual **Resume** prompt rather than resuming silently.
- When `AudioRouteInfo.hasHighLatency` is true (Bluetooth HFP/SCO), keep the warning banner visible and avoid auto-locking range calibration.

## Verification Commands
- `npm run prebuild:check` (`tsc --noEmit`, `check:json`, `expo-doctor`)
- `eas build --profile development --platform all`

## Acceptance Test
1. Sign in via Email, Apple (iOS), or Google (`app/auth.tsx`).
2. Complete 3-step `/(onboarding)/range-finder` with 800ms stability lock; verify active row in `public.vocal_ranges`.
3. Launch `/session/pitch-single-note-04`; confirm 4-beat count-in, 60 FPS `PitchRibbon`, zero count-in frames scored.
4. Toggle airplane mode, finish a session + throat check-in, confirm `SecureStore` queue buffering, reconnect, and verify flush into `public.sessions` and `public.safety_checkins`.
5. Verify paywall gating on exercise 5+ and **Restore Purchases**.
