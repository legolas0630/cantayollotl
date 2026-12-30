# Tech Context — CantaYollotl

## Stack
- **Framework:** Expo SDK 53 (`expo ~53.0.0`), React 19 (`19.0.0`), React Native `0.79.x`, New Architecture enabled (`newArchEnabled: true`)
- **Routing:** `expo-router ~5.0.0` (entry: `expo-router/entry`)
- **Graphics & Animation:** `react-native-reanimated ~3.17.0`, `react-native-gesture-handler`, `@shopify/react-native-skia` (with graceful fallback when native Skia view is unavailable in non-native environments)
- **Backend:** `@supabase/supabase-js` + `expo-secure-store` auth & offline queue storage; Deno Edge Function (`supabase/functions/revenuecat-webhook/index.ts`); SQL migrations in `supabase/migrations/`
- **Monetization:** `react-native-purchases` (RevenueCat SDK)
- **Auth Providers:** Supabase Email/Password, `expo-apple-authentication` (iOS), `@react-native-google-signin/google-signin`
- **TypeScript:** `~5.7.0` with `strict: true` and `noUncheckedIndexedAccess: true`
- **Landing Page:** Static bilingual HTML (`index.html`) deployed via Vercel

## Environment Variables
- **Client (`EXPO_PUBLIC_*`):**
  - `EXPO_PUBLIC_SUPABASE_URL`
  - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
  - `EXPO_PUBLIC_RC_IOS_API_KEY`
  - `EXPO_PUBLIC_RC_ANDROID_API_KEY`
  - `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
  - `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
- **Server-only (Supabase Secrets, never in client):**
  - `REVENUECAT_WEBHOOK_SECRET`
  - `SUPABASE_SERVICE_ROLE_KEY`

## Verification Commands
- `npm run prebuild:check` — runs `tsc --noEmit`, `npm run check:json`, and `npx expo-doctor`
- `npm test` — runs Node built-in test suite covering pitch math, exercise transposition, offline queue persistence/flush, and i18n
- `eas build --profile development --platform all` — native dev client builds (iOS + Android)
