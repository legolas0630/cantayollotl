# Progress — CantaYollotl

## Completed
- [x] Initialized and maintained structured `memory-bank/` documentation suite
- [x] Fixed `package.json`, `app.json`, `tsconfig.json`, and Expo SDK 53 dependencies (`expo-doctor` 18/18 checks passed)
- [x] Hardened root app with `components/ErrorBoundary.tsx` in `app/_layout.tsx`
- [x] Rebuilt `components/PitchRibbon.tsx` on `@shopify/react-native-skia` (60 FPS piano roll + target corridor)
- [x] Added `lib/music.ts`, `lib/pitchEngine.ts`, `lib/toneSynth.ts`, `lib/audioCue.ts`, upgraded `lib/audioRoute.ts`, safeguarded `modules/pitch-engine/yin.ts`, and documented native bridge in `modules/pitch-engine/README.md` (with `yin_core.cpp` untouched)
- [x] Built Skia `components/YollotlBrand.tsx` (`YollotlEmblem`, `WixaricaDivider`) and live `components/TuningMeter.tsx`
- [x] Fixed `app/(onboarding)/range-finder.tsx` (clean UTF-8, 800ms lock + haptic + reference note + tuning meter + Bluetooth auto-lock guard + active range deactivation)
- [x] Built `components/PitchSessionView.tsx` powering `/session/pitch-single-note-04`, `/session/[exerciseId]`, and `/routine/[routineId]`
- [x] Built full Vocal Studio suite: Free-Sing Tuner & Piano (`app/tuner.tsx`), Guided Routines (`lib/routines.ts`, `app/routine/[routineId].tsx`), Skia Breathwork Pacer (`lib/breathwork.ts`, `app/breathwork.tsx`), Interval Ear Trainer (`lib/earTraining.ts`, `app/ear-training.tsx`), Long-Tone Sustain (`lib/sustainAnalytics.ts`, `app/sustain.tsx`), Vocal Metronome (`lib/metronome.ts`, `app/metronome.tsx`), Song Key & Range Fit Checker (`lib/songKeyChecker.ts`, `app/song-checker.tsx`), Vocal Range History (`lib/rangeAnalytics.ts`, `app/range-history.tsx`), Daily Practice Goals (`lib/dailyGoal.ts`), Daily Vocal Hydration (`lib/hydration.ts`), and Privacy-Safe Vocal Report Sharing (`lib/journalExport.ts`)
- [x] Built `lib/offlineQueue.ts`, `lib/progressStats.ts`, `lib/vocalSafety.ts`, and local history caching in `lib/supabase.ts`
- [x] Built 3-tab bilingual EN/ES app (`Train`, `Progress`, `Profile`) + `app/diagnostics.tsx` QA panel + bilingual `app/auth.tsx` + RevenueCat-wired `app/paywall.tsx`
- [x] Polished bilingual Vercel landing page (`index.html`) + `vercel.json` security headers + `.github/workflows/ci.yml`
- [x] Added PostgreSQL migration `supabase/migrations/20261229000000_initial_schema.sql` (RLS, indexes, billing-authority trigger, `delete_user_account()` RPC)
- [x] Added automated unit tests (`core`, `practice`, `progress`, `routines`, `songChecker`, `studio`) — **21/21 passing** alongside `npm run prebuild:check` (**18/18 expo-doctor**)

## Remaining (External / Native Release Prerequisites)
- [ ] Supply production C++ implementation for `modules/pitch-engine/cpp/yin_core.cpp` and native iOS/Android PCM microphone bridge (replacing practice-sim fallback)
- [ ] Apply `supabase/migrations/20261229000000_initial_schema.sql` to live Supabase instance and deploy `revenuecat-webhook` Edge Function with `REVENUECAT_WEBHOOK_SECRET`
- [ ] Configure `EXPO_PUBLIC_*` environment variables in EAS Secrets and run `eas build --profile development --platform all`
- [ ] Run end-to-end 5-step device acceptance test on physical iOS and Android devices
