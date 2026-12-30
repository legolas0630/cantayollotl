# Product Context — CantaYollotl

## Target Audience
Singers and vocal learners (English and Spanish speakers) who want real-time visual pitch guidance without uploading audio recordings, paired with vocal range safety bounds and throat health check-ins.

## Core User Flows
1. **Entry & Routing (`app/index.tsx`):**
   - Checks Supabase auth session.
   - Unauthenticated users go to `/auth` (with an offline guest option using safe presets).
   - Authenticated users with an active `public.vocal_ranges` row go to `/(tabs)`; otherwise they go to `/(onboarding)/range-finder`.
2. **Authentication (`app/auth.tsx`):**
   - Email/password sign-in & sign-up, Google native Sign-In, and Sign in with Apple (iOS).
   - Syncs `Purchases.logIn(userId)` on sign-in.
3. **Vocal Range Calibration (`app/(onboarding)/range-finder.tsx`):**
   - 3-step flow (Low -> Comfort Root -> High) with an 800ms stability lock per note.
   - Respects Bluetooth high-latency audio route warning by displaying a persistent banner and blocking auto-lock while high latency is active.
   - Deactivates previous active ranges and inserts a new active `public.vocal_ranges` row (or stores locally when offline/guest).
4. **Home & Exercise Catalog (`app/(tabs)/index.tsx`):**
   - Displays bilingual Mesoamerican/Lotería-styled exercise cards calibrated to the user's vocal range.
   - Exercises 1–4 are free; exercises 5+ require CantaYollotl Pro (routed to `/paywall`).
   - Supports launching `/session/pitch-single-note-04` directly and dynamic `/session/[exerciseId]` routes for the rest of the catalog.
5. **Real-Time Pitch Session (`app/session/pitch-single-note-04.tsx` & `/session/[exerciseId]`):**
   - 4-beat count-in (zero frames scored during count-in), followed by live singing phase with `PitchRibbon` piano roll, live note/cents feedback, and accuracy scoring.
   - Pauses cleanly on audio interruptions / app backgrounding with `isRunningSv.value = false` and requires manual **Resume**.
   - Shows persistent warning banner on high-latency Bluetooth routes.
   - Post-session score summary + structured Throat Check-in (comfortable / dry / strained + notes) buffered via `SecureStore` when offline and flushed to Supabase upon reconnect.
6. **Paywall (`app/paywall.tsx`) & Profile (`app/(tabs)/profile.tsx`):**
   - RevenueCat Offerings & `purchasePackage` flow + **Restore Purchases** on both Paywall and Profile.
   - Bilingual language switcher (`en` / `es`), active range summary + recalibration shortcut, streak metrics, sign-out, and destructive `delete_user_account()` confirmation flow.
