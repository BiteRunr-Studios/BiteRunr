# BiteRunr guest web

One order per link. No sign-in, account management, history or public list of orders.

- A runner shares a QR or `/join/ABCD2345` link. The guest enters a first name, adds items by pickup stop and can edit until pickup. A random browser credential allows that browser to reopen its own order via the same link. Closing invitations stops new joins. Existing guests can still see their receipt.
- For an equal split the runner can add a guest by name. **Share bill** on the runner’s settlement page creates a private `/bill#…` link for just that guest. The same action can restore access for a guest who changed devices. Anyone with the link can view the share. Send it privately.
- The app removes the fragment from the address bar and retains receipt access in that tab. Ordering credentials live in browser storage per invite. The backend stores digests, expires access after seven days and keeps only the two newest shared bill links, so dismissing a second share sheet doesn't invalidate the last sent link. Removing the guest revokes access.
- Convex pushes the current share, fee and settlement status. The browser never chooses the recipient or declares payment successful.

## Workspace

Run from the repository root with Bun. Vite+ selects `@biterunr/web` and other sites by workspace name. Expo uses Metro at the root. Shared guest types live in `packages/guest`. The admin and landing sites keep their separate deployment entry points.

| Command                                      | Purpose                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `bun install --frozen-lockfile`              | Install the workspace                                                                          |
| `bun run dev:web`                            | Start the Svelte site                                                                          |
| `bun run check:web`                          | Run Svelte and TypeScript diagnostics                                                          |
| `bun run test`                               | Run the mobile, Convex handler and browser utility tests                                       |
| `bun run build:web`                          | Create the static site in `apps/web/dist`                                                      |
| `bun run test:web:e2e`                       | Exercise an existing build at phone and desktop widths with Playwright and simulated responses |
| `bun run dev:admin` or `bun run dev:landing` | Run one of the existing sites                                                                  |

Browser tests require Chromium (`bunx playwright install chromium --only-shell`). For isolated testing, build with `VITE_CONVEX_URL=https://local-test-123.convex.cloud bun run build:web` before the tests. Playwright intercepts the Convex socket and checkout requests locally. Rebuild with the real public URL before publishing.

## Configuration and rollout

Production runs at [join.biterunr.com](https://join.biterunr.com) on the `biterunr-guest` Cloudflare Worker. Run `cd apps/web && bun run cf:deploy` from the repository root to rebuild and publish the site. This command pins the public production Convex URL so a local development deployment cannot be published by accident. It does not deploy Convex or release the mobile app.

The preview and production EAS profiles use the same backend and guest origin. Changes to those profiles take effect in a new mobile build. Keep the deployment script, the connection policy in `public/_headers` and the EAS profiles aligned if you change the production backend.

1. Deploy the matching Convex functions and schema to the intended environment. The Svelte app reads `VITE_CONVEX_URL` from its environment or `apps/web/.env.local`, falling back to the mobile app’s public `EXPO_PUBLIC_CONVEX_URL` at the root. Use the same deployment for both clients.
2. Serve the built files on a dedicated HTTPS origin with SPA rewrites for `/join/*`, `/bill` and `/return` to `index.html`. Keep the site free of third-party tracking and URL logging. Confirm the guest flow against a development order before rollout.
3. Set the mobile app’s `EXPO_PUBLIC_GUEST_WEB_URL` to the site origin, with no path. Until configured, QR and sharing retain the native deep link and guest controls stay hidden. The in-app scanner accepts codes and links for the configured site. Localhost works on the same machine only.

## Payment boundary

Direct settlement is the default. The guest pays the runner independently and the runner records receipt on mobile. The only hosted adapter is an opt-in Stripe **sandbox** using the existing fee calculation. For isolated test orders only, set Convex `GUEST_CHECKOUT=stripe-test`, `GUEST_WEB_ORIGIN` to the exact origin without a trailing slash and use a matching test secret with a ready test connected account. Live Stripe keys disable this path. Test checkouts update test order balances. Never enable the sandbox on a deployment containing real orders.

The server reserves one attempt, reuses its provider session, validates status on return and schedules recovery for abandoned tabs. A redirect alone cannot confirm payment. No live payment provider has been selected for guests. Revisit the provider agreement, refund handling and the [payment review](../../STRIPE_REVIEW.md) before live rollout.
