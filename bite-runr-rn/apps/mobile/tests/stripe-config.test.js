import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { build } from "../eas.json";

const dev = build.development.env;
const prod = build.production.env;
const local = new URL("../../../.env.local", import.meta.url);

test("development uses the sandbox and production uses live Stripe", () => {
  expect(dev.EXPO_PUBLIC_CONVEX_URL).not.toBe(prod.EXPO_PUBLIC_CONVEX_URL);
  expect(dev.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith("pk_test_")).toBe(
    true,
  );
  expect(prod.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith("pk_live_")).toBe(
    true,
  );
});

for (const [name, env] of [
  ["preview", build.preview.env],
  [
    "local Expo",
    existsSync(local) ? parseEnv(readFileSync(local, "utf8")) : {},
  ],
]) {
  const profile = [dev, prod].find(
    (candidate) =>
      candidate.EXPO_PUBLIC_CONVEX_URL === env.EXPO_PUBLIC_CONVEX_URL,
  );
  if (!profile) continue;
  test(`${name} uses the publishable key paired with its Convex deployment`, () => {
    expect(
      env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ===
        profile.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    ).toBe(true);
  });
}
