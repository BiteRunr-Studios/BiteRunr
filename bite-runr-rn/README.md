<p align="center">
  <img
    src="./assets/readme/hero.svg"
    alt="BiteRunr. Coordinate group food runs. Order together, pick up once, split the bill in seconds."
    width="100%"
  />
</p>

<p align="center">
  <a href="#quick-start">Quick start</a>
  ·
  <a href="#features">Features</a>
  ·
  <a href="#tech-stack">Tech stack</a>
  ·
  <a href="#architecture-notes">Architecture</a>
  ·
  <a href="#scripts">Scripts</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Expo-53-1A1410?style=for-the-badge&amp;logo=expo&amp;logoColor=white" alt="Expo 53" />
  <img src="https://img.shields.io/badge/React%20Native-0.81-61DAFB?style=for-the-badge&amp;logo=react&amp;logoColor=1A1410" alt="React Native 0.81" />
  <img src="https://img.shields.io/badge/Convex-realtime-6E5BFF?style=for-the-badge" alt="Convex realtime backend" />
  <img src="https://img.shields.io/badge/Stripe-Connect-635BFF?style=for-the-badge&amp;logo=stripe&amp;logoColor=white" alt="Stripe Connect" />
</p>

BiteRunr is an Expo/React Native app for coordinating group food runs. A runner creates an order, invites friends, collects everyone's items, picks up from one or more locations, scans the receipt, and settles the split through Stripe Connect.

This Bun workspace uses Vite+ to run projects by package name. The Expo app lives in `apps/mobile/` with its native projects. [The Svelte guest app](apps/web/README.md) shares its Convex backend in `convex/`. Run the commands below from this folder. The existing `apps/admin/` and `apps/landing/` sites retain their independent deployment settings.

> GitHub strips README `<style>`, `<link>`, and script tags. The custom visual design for this README lives in standalone SVG panels under `assets/readme/`, then gets embedded here with normal `<img>` tags.

## Quick Start

### Prerequisites

- Node.js 18 or newer
- Bun matching `packageManager`
- Xcode/iOS Simulator for iOS development
- Android Studio/Android Emulator for Android development
- Convex access for the target deployment
- Stripe keys for payment flows

### Install

```bash
bun install
```

Create local environment files:

```bash
cp .env.example .env.local
```

Fill in at least the public mobile app values:

```bash
CONVEX_DEPLOYMENT=
EXPO_PUBLIC_CONVEX_URL=
EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=
EXPO_PUBLIC_CONVEX_SITE_URL=

EXPO_IOS_BUNDLE_IDENTIFIER=com.company.example
EXPO_ANDROID_PACKAGE=com.company.example
EXPO_IOS_APPLE_TEAM_ID=
EXPO_USES_APPLE_SIGN_IN=false
EXPO_EAS_PROJECT_ID=
EXPO_OWNER=
```

Keep server settings such as `STRIPE_SECRET_KEY`, webhook signing secrets, `AUTH_RESEND_KEY`, OAuth credentials, and `SITE_URL` in Convex. Only the publishable Stripe key belongs in Expo. Pair the development deployment with the BiteRunr sandbox. Preview and production builds use the production deployment and live keys.

### Stripe event destinations

Use the corresponding deployment's `.convex.site` origin for each destination. Each endpoint has its own signing secret in that deployment.

| Stripe event source | Endpoint path                      | Convex variable                 | Events handled                                                                                                |
| ------------------- | ---------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Your account        | `/stripe-connect/webhook`          | `STRIPE_WEBHOOK_SECRET`         | `checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `transfer.created` |
| Connected accounts  | `/stripe-connect/accounts/webhook` | `STRIPE_CONNECT_WEBHOOK_SECRET` | `account.updated`, `payout.paid`, `payout.failed`                                                             |

### Run

Most app commands run `bun run sync-styles` first. That script converts CSS variables from `global.css` into `tokens.json` so navigation and JavaScript theme code stay in sync.

```bash
bun run dev      # Expo dev server
bun run ios      # Build and run on iOS simulator
bun run android  # Build and run on Android emulator
bun run phone    # Build and run on a physical iPhone; set IPHONE if needed
bun run dev:web  # Svelte guest app
bun run web      # Expo web target
```

Run Convex locally against one of the configured cloud deployments:

```bash
bun run convex:br      # production project
bun run convex:brtest  # test project
```

## Features

<p align="center">
  <img
    src="./assets/readme/features.svg"
    alt="BiteRunr features: group orders, multi-stop pickup, voice or manual entry, receipt scanning, Stripe Connect settlement, and secure sign in."
    width="100%"
  />
</p>

- Create group food orders and invite people with join codes or QR codes
- Split one run across multiple pickup locations
- Add order items manually or by voice
- Scan receipts and match receipt lines back to members
- Track per-member settlement status
- Support card payments to runners through Stripe Connect
- Manage friends, groups, account details, and payment setup
- Sign in with Better Auth email OTP and optional social providers

## Tech Stack

<p align="center">
  <img
    src="./assets/readme/stack.svg"
    alt="BiteRunr tech stack: Expo, React Native, Convex, Better Auth, Stripe, NativeWind, TypeScript, Biome, Resend, and EAS."
    width="100%"
  />
</p>

- [Expo](https://expo.dev) and React Native
- [Expo Router](https://docs.expo.dev/router/introduction/) for file-based routing
- [Convex](https://convex.dev) for backend functions, database, auth integration, and push notifications
- [Better Auth](https://www.better-auth.com/) with the Convex component and Expo SecureStore
- [Stripe React Native](https://github.com/stripe/stripe-react-native) and Stripe Connect
- NativeWind/Tailwind plus the newer BiteRunr design system in `components/br/`
- Biome for linting and Prettier for formatting

## Scripts

| Command                     | Description                                      |
| --------------------------- | ------------------------------------------------ |
| `bun run dev`               | Start Expo with a cleared Metro cache            |
| `bun run ios`               | Build and run the iOS app                        |
| `bun run android`           | Build and run the Android app                    |
| `bun run phone`             | Run on a physical iPhone                         |
| `bun run web`               | Start the Expo web target                        |
| `bun run prebuild`          | Regenerate native `ios/` and `android/` projects |
| `bun run convex:br`         | Start Convex dev for the production project      |
| `bun run convex:brtest`     | Start Convex dev for the test project            |
| `bun run lint`              | Run Biome lint                                   |
| `bun run lint:fix`          | Run Biome lint with autofixes                    |
| `bun run format`            | Check formatting with Prettier                   |
| `bun run format:write`      | Format files with Prettier                       |
| `bun run check`             | Run lint and formatting checks                   |
| `bun run eas:build`         | Build a production iOS `.ipa` locally            |
| `bun run eas:build:android` | Build a production Android `.aab` locally        |

Run `bun run typecheck` to check Convex and mobile types, and `bun run test` for the backend, mobile and guest web tests.

## Project Structure

```text
apps/
  mobile/               Expo app
    app/                Expo Router routes
      (auth)/           Sign-in, sign-up, and OTP screens
      (protected)/      Authenticated tabs, orders, account, and settlement flows
      join/[code].tsx   Invite-code join modal
    components/         React Native components
      br/               New BiteRunr design system components
      common/           Older shared UI primitives
    hooks/              React hooks
    lib/                App utilities, auth client, and theme
    assets/             App icons, splash images, and static assets
    tests/              Mobile tests
  web/                  Svelte single-order guest app
  admin/                Separate admin app
  landing/              Separate landing page app
convex/                 Convex backend functions, schema, auth, payments, receipts
packages/
  shared/               Money, bill splitting, and item matching for mobile and Convex
  guest/                Shared invite and receipt types
tests/                  Backend tests
```

## Architecture Notes

Mobile paths in this section are relative to `apps/mobile/`.

### Routing

`app/_layout.tsx` mounts the provider stack for Stripe, Convex Better Auth, app auth state, theming, safe areas, and the root stack. Protected screens live under `app/(protected)` and redirect unauthenticated users back to `app/(auth)`.

### Auth

Better Auth owns its own Convex component tables. The app also has a separate `users` table in `convex/schema.ts`, linked to the Better Auth user by email. Backend helpers in `convex/authHelper.ts` expose `getUserId`, `ensureUser`, and related utilities for this bridge.

### Money

Monetary values are stored as integer cents. For each positive card payment, `convex/fees.ts` rounds 4% of the food share to the nearest cent, adds CAD $0.90, then applies a $1 minimum. Cash settlements have no platform fee.

### Styling

Two styling systems coexist:

- NativeWind/Tailwind with HSL CSS variables from `global.css`
- The newer BiteRunr design system in `components/br/`, backed by `lib/br-theme.ts`

When changing CSS variables, regenerate `tokens.json`:

```bash
bun run sync-styles
```

## Native Projects

The `apps/mobile/ios/` and `apps/mobile/android/` directories are generated by Expo prebuild. Prefer changing native configuration through `apps/mobile/app.config.ts`, then run:

```bash
bun run prebuild
```
