# Active Context — CantaYollotl

## Current Status (2026-12-29)
CantaYollotl is a full-featured bilingual (EN/ES) vocal training studio hardened with root crash recovery, verified Expo SDK 53 prebuild health, and 21 passing unit tests:
- `npm run prebuild:check`: **PASS** (`tsc --noEmit` 0 errors, `check:json` `json ok`, `expo-doctor` **18/18 checks passed**).
- `npm test`: **PASS** (**21/21** tests passing across `tests/core.test.ts`, `tests/practice.test.ts`, `tests/progress.test.ts`, `tests/routines.test.ts`, `tests/songChecker.test.ts`, and `tests/studio.test.ts`).

## Latest Additions (Sprint Pass 6)
1. **Song Key & Vocal Range Fit Checker (`lib/songKeyChecker.ts`, `app/song-checker.tsx`):**
   - Evaluates whether a song's lowest–highest note span fits inside the singer's calibrated vocal range (`comfortable` / `stretch` / `too-high` / `too-low` / `span-too-wide`), recommends the exact semitone transposition, plays the transposed span (`playIntervalSequence`), and ships with curated bilingual Mexican & classic vocal benchmarks (*Las Mañanitas*, *Cielito Lindo*, *La Llorona*, *Bésame Mucho*, *Amazing Grace*).
2. **Daily Vocal Hydration Tracker (`lib/hydration.ts`, `lib/supabase.ts`, `app/(tabs)/progress.tsx`):**
   - Persisted per-day water glass tracker (`0..8` glasses/day) with automatic daily rollover, paired directly beneath the Vocal Health Safety card on Progress.
3. **Production Crash Recovery (`components/ErrorBoundary.tsx`, `app/_layout.tsx`):**
   - Wraps the root Expo Router navigation tree in an Obsidian-styled React ErrorBoundary with clean reset recovery.

## Next Steps
- Commit and push all changes to `main`.
- Apply `supabase/migrations/20261229000000_initial_schema.sql` to live Supabase and deploy `revenuecat-webhook` with `REVENUECAT_WEBHOOK_SECRET`.
- Configure `EXPO_PUBLIC_*` in EAS Secrets, supply the production native C++ implementation in `modules/pitch-engine/cpp/yin_core.cpp` + native PCM bridge, and run `eas build --profile development --platform all`.
