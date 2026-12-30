# Project Brief — CantaYollotl

## Identity
- **English Name:** `CantaYollotl - Vocal Trainer`
- **Spanish Name:** `CantaYollotl - Entrenador de Voz`
- **Repository:** `https://github.com/legolas0630/cantayollotl` (default branch `main`)
- **Platforms:** Cross-platform mobile app (iOS & Android via Expo / React Native + EAS Build) and public bilingual marketing/waitlist landing page hosted on Vercel (`index.html`).

## Core Mission
Provide a privacy-first, culturally grounded vocal training app with real-time on-device pitch feedback, personalized vocal range calibration, vocal health check-ins, offline resilience, and transparent freemium billing.

## Visual Identity
- **Background:** `#070b16` (Obsidian)
- **Surfaces:** `#0f172a` / `#0b1220` with `#1e293b` borders
- **Accents:** `#4ade80` (Neon Mint), `#38bdf8` (Electric Sky), `#f59e0b` / `#fbbf24` (Marigold), `#fb7185` (Coral)
- **Theme:** Mesoamerican / Nahuatl / Wixarica geometric motifs, yollotl heart-microphone emblem, and Lotería-inspired promotional & exercise cards.

## Hard Boundaries (Non-Negotiable)
1. **Audio DSP:** Do not alter pitch math, RMS gating, or median-smoothing invariants in `modules/pitch-engine/cpp/yin_core.cpp`.
2. **Privacy:** Never record, persist to disk, or upload raw microphone audio.
3. **Billing Authority:** Never trust client-side `profiles.subscription_tier` writes; RevenueCat webhooks in `supabase/functions/revenuecat-webhook/index.ts` are the server-side source of truth.
4. **Account Deletion:** Keep `public.delete_user_account()` RPC wired in `app/(tabs)/profile.tsx`.

## Acceptance Criteria (from `AGENTS.md`)
1. Sign in via Email, Apple (iOS), or Google (`app/auth.tsx`).
2. Complete 3-step `/(onboarding)/range-finder` with 800ms stability lock; verify active row in `public.vocal_ranges`.
3. Launch `/session/pitch-single-note-04`; confirm 4-beat count-in, 60 FPS `PitchRibbon`, zero count-in frames scored.
4. Toggle airplane mode, finish a session + throat check-in, confirm `SecureStore` queue buffering, reconnect, and verify flush into `public.sessions` and `public.safety_checkins`.
5. Verify paywall gating on exercise 5+ and **Restore Purchases**.
