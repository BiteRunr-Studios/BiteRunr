# BiteRunr mobile review

The redesign puts splitting an existing bill first. People who need to collect orders before pickup can still run a group order. The work covers the Expo app and its Convex functions. The mobile changes are local. The configured development deployment has the updated Convex functions.

## What people can do

- **Split without signing in.** Enter the total and adjust the number of people. The result updates immediately. Sharing opens the phone’s share sheet only when requested. For 2 to 50 people, each share gets at least one cent. The payer takes the first spare cent, followed by friends in selection order.
- **Track a shared bill.** Signed-in payers can select existing friends, preview each share and save the balances. This creates a completed bill and charges nobody. Home shows outstanding balances and History shows the signed-in person’s share.
- **Order together.** A restaurant name starts an order. Invites, extra stops and notes are optional. Join accepts a QR code or a typed code on one screen. The order itself contains the item editor. Back saves changes and Done tells the runner the list is ready.
- **Price and settle.** Scan a receipt, choose a photo or enter prices. All three use the same editable review. Saving advances to the next stop or settlement. The server allocates cents across stops so the shares add up to the bill. Buyers see the cash amount and the full card price with fees. Runners confirm cash payments.
- **Find things again.** Home holds active orders and balances. History opens old bills and repeat orders. Profile holds friends, payment settings, help and optional order alerts on supported devices.

The Corner Deli design keeps the original orange (`#FF6A1F`) on cream paper. Fraunces headings, DM Sans controls and monospaced receipt labels separate totals from supporting details. The running sandwich appears on the welcome screen and Home. On a quick split the sandwich divides into one piece per person. Groups over ten use cut marks so the diagram stays legible. The same torn paper, checkerboard and dashed dividers carry through pickup, settlement and completed bills. The separate About page, profile stats, startup permission prompt, duplicate price forms and extra item entry screen are gone. Old item links still open the order.

## Performance evidence

- Home makes three primary order queries, down from twelve in the original screen. It no longer imposes a 1.5-second wait. The splash minimum fell from 900 ms to 250 ms and still waits for fonts and session readiness.
- History requests 24 memberships per page, fetches the associated orders and filters for completed bills. The handler test verifies it skips profile and item lookups.
- Local handler tests verify zero writes for unchanged item lists, in-place edits, fewer reads on multi-stop orders and no duplicate start notifications on unchanged updates. Voice input mounts on demand.
- Active order and balance queries still scan a user’s memberships or created orders. Squad lookup still scans squads. Measure these with large accounts before deciding on new indexes or stored totals.

These results cover code paths and local fixtures. Production latency, frame rate and cold launch time have not been benchmarked.

## iPhone 18 Pro verification

The regular iOS development build opened against the configured Convex service. Checked welcome, sign-in choices, empty email form validation and a guest split of $10.00 three ways. It showed one share of $3.34 and two of $3.33.

An isolated simulator session used in-memory accounts and orders. It covered order creation, item entry, pickup, manual pricing, cash confirmation, completed bills, History, Profile, an expired invite and camera fallback. A $20.75 order showed $8.25 in the payer’s History and $12.50 owed by the other person. The buyer screen showed $12.50 cash and $13.50 by card. Saving a separate $25.50 equal split showed $12.75 owed on Home.

The Corner Deli pass included a new iOS simulator build with updated launcher and splash assets. Checked the new welcome screen, email sign-in, keyboard-open and keyboard-closed splits, tab navigation, Profile, Edit profile, Friends, History, buyer fees, order creation, item entry, manual pricing and cash confirmation. A full-width amount field fixed an iOS clipping issue that could hide the first digit. Verified the $10.00 total and the three exact shares together, with Share visible above the keyboard.

The earlier simulator pass exposed a clipped History heading and an amount that rendered as a dot. Both fixes were verified. Home and Profile also opened without a startup permission prompt after the final notification change. The isolated server was stopped and the regular app was left on the welcome screen. No real accounts, orders, messages or charges were created during testing.

## iPhone Duo verification

The iOS tab layout uses Apple’s native tab bar. Verified right-edge placement on the cover display, tab switching and selected tint after unfolding. On the signed-in test account, the missing `orders:history` query was reproduced and the empty History screen verified after syncing development. Populated History was tested separately with sample data.

## Release checks

1. **Deploy the corresponding Convex functions to production before distributing the app.** These include `orders.history`, `orders.splitBillWithFriends`, order details with pricing state, completed item IDs and updated receipt settlement logic. No schema migration is required. Production was unchanged.
2. **Check card retries before live use.** The UI guards repeated submissions, but the existing server retry flow expires pending records before reconciling their Stripe PaymentIntents. A late webhook can leave room for a duplicate charge after reopening the app. Reconcile pending intents and test cancellation, restart and delayed webhooks in Stripe test mode.
3. **Check authentication and hardware.** Exercise real email verification, OAuth and returning to an invite. Leaving verification early can leave the sign-up flag set. Test camera capture, receipt recognition, voice, push delivery, Stripe onboarding and payouts, larger text, screen readers, smaller devices and Android.
4. **Apply the Expo scene configuration on rebuild.** The iOS config plugin registers the window scene required to launch the simulator build. Regenerate existing native projects with the updated config before rebuilding.

## Local checks

`bun test tests` passed 35 tests with 280 assertions. Mobile and Convex TypeScript, lint, formatting of changed source files and whitespace checks passed. The repository-wide TypeScript check still reports TS5097 and TS2339 in the separate landing site at `landing/src/main.tsx` lines 5 and 7.
