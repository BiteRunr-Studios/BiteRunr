import { expect, test, type Page } from "@playwright/test";
import type { GuestDraft, GuestOrder } from "../src/contract";

const code = "ABCD2345";
const invite = {
  code,
  orderName: "Friday lunch",
  runner: "Sam",
  locations: ["Benny’s Deli", "Lucky Coffee"],
};
const receipt: GuestOrder = {
  orderName: invite.orderName,
  runner: invite.runner,
  name: "Alex",
  phase: "due",
  editable: false,
  locations: [
    {
      id: "0",
      name: invite.locations[0],
      items: [{ text: "Turkey club", price: 1000 }],
    },
    {
      id: "1",
      name: invite.locations[1],
      items: [{ text: "Iced coffee", price: 200 }],
    },
  ],
  amount: 1250,
  fee: 140,
  canPay: true,
  paidInPerson: false,
};

// Exercise the production Convex browser client without contacting a deployment.
async function simulate(
  page: Page,
  initial?: GuestOrder,
  beforeResume?: () => Promise<void>,
) {
  let order = initial;
  let token = initial ? "a".repeat(64) : "";
  let emit = () => {};
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.routeWebSocket(/.*/, (socket) => {
    let version = { querySet: 0, ts: "AAAAAAAAAAA=", identity: 0 };
    let tick = 0;
    const queries = new Map<number, () => unknown>();
    const send = (msg: object) => socket.send(JSON.stringify(msg));
    function transition(querySet = version.querySet, requestId?: number) {
      const ts = Buffer.from([++tick, 0, 0, 0, 0, 0, 0, 0]).toString("base64");
      if (requestId !== undefined)
        send({
          type: "MutationResponse",
          success: true,
          requestId,
          ts,
          result: null,
          logLines: [],
        });
      const endVersion = { ...version, ts, querySet };
      send({
        type: "Transition",
        startVersion: version,
        endVersion,
        modifications: Array.from(queries, ([queryId, read]) => ({
          type: "QueryUpdated",
          queryId,
          value: read() ?? null,
          journal: null,
          logLines: [],
        })),
      });
      version = endVersion;
    }
    emit = () => transition();
    socket.onMessage(async (data) => {
      const message = JSON.parse(data.toString());
      const args = message.args?.[0];
      if (message.type === "ModifyQuerySet") {
        for (const mod of message.modifications) {
          if (mod.type === "Remove") queries.delete(mod.queryId);
          else
            queries.set(mod.queryId, () =>
              mod.udfPath === "guests:preview"
                ? mod.args[0].code === code
                  ? invite
                  : null
                : mod.args[0].token === token
                  ? order
                  : null,
            );
        }
        transition(message.newVersion);
      } else if (message.type === "Mutation") {
        if (message.udfPath === "guests:join") {
          token = args.token;
          order = {
            ...receipt,
            name: args.name,
            phase: "ordering",
            amount: 0,
            fee: 0,
            canPay: false,
            editable: true,
            locations: receipt.locations.map((l) => ({ ...l, items: [] })),
          };
        } else if (
          message.udfPath === "guests:submit" &&
          order &&
          args.token === token
        ) {
          const draft: GuestDraft = args.locations;
          order = {
            ...order,
            phase: "waiting",
            locations: draft.map((s, i) => ({
              ...receipt.locations[i],
              items: s.items.map((text) => ({ text, price: null })),
            })),
          };
        }
        transition(version.querySet, message.requestId);
      } else if (message.type === "Action") {
        const checkout =
          message.udfPath === "guestCheckout:start" &&
          args.expectedTotal === 1390 &&
          args.token === token;
        if (
          message.udfPath === "guestCheckout:resume" &&
          args.token === token &&
          order
        ) {
          await beforeResume?.();
          order = {
            ...order,
            phase: args.cancel ? "due" : "paid",
            canPay: args.cancel,
          };
        }
        send({
          type: "ActionResponse",
          requestId: message.requestId,
          success: true,
          result: checkout ? "https://checkout.stripe.com/test" : null,
          logLines: [],
        });
        transition();
      }
    });
  });
  return {
    errors,
    update(value: GuestOrder) {
      order = value;
      emit();
    },
  };
}

async function capture(page: Page, stage: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath(`${stage}.png`),
    fullPage: true,
    animations: "disabled",
  });
}

test("join, submit, change, reopen, receive a live bill and settle in person", async ({
  page,
}) => {
  const app = await simulate(page);
  await page.goto("/");
  await page.getByLabel("Invite code or link").fill(code);
  await page.getByRole("button", { name: "Find the order" }).click();
  await expect(
    page.getByRole("heading", { name: invite.orderName }),
  ).toBeVisible();
  await capture(page, "invite");
  await page.getByLabel("Your first name").fill("Alex");
  await page.getByRole("button", { name: "Join the order" }).click();
  await page.getByLabel("Item 1 from Benny’s Deli").fill("Turkey club");
  await page.getByLabel("Item 1 from Lucky Coffee").fill("Iced coffee");
  await capture(page, "editor");
  await page.getByText("Send 2 items to Sam").click();
  await page.getByRole("button", { name: "Change my order" }).click();
  await expect(page.getByLabel("Item 1 from Lucky Coffee")).toHaveValue(
    "Iced coffee",
  );
  await page.getByLabel("Item 1 from Lucky Coffee").fill("Iced latte");
  await page.getByText("Send 2 items to Sam").click();
  await expect(page.getByText("Iced latte")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Iced latte")).toBeVisible();
  app.update({ ...receipt, canPay: false, fee: 0 });
  await expect(page.getByText(/Pay Sam directly/)).toBeVisible();
  await expect(page.getByRole("button", { name: /by card/ })).toHaveCount(0);
  app.update({
    ...receipt,
    phase: "paid",
    canPay: false,
    paidInPerson: true,
    fee: 0,
  });
  await expect(page.getByText("All square, Alex")).toBeVisible();
  await capture(page, "done");
  expect(app.errors).toEqual([]);
});

test("a private link survives refresh and hosted checkout without leaking in the URL", async ({
  page,
}) => {
  const app = await simulate(page, receipt);
  await page.route("https://checkout.stripe.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<a href="http://127.0.0.1:4287/return">Return to receipt</a>',
    }),
  );
  await page.goto(`/bill#${"a".repeat(64)}`);
  await expect(page.getByText("Here’s your share")).toBeVisible();
  await expect(page).toHaveURL(/\/bill$/);
  await page.reload();
  await expect(page.getByText("Here’s your share")).toBeVisible();
  await capture(page, "bill");
  await page.getByRole("button", { name: "Pay $13.90 by card" }).click();
  await page.getByText("Return to receipt").click();
  await expect(
    page.getByText("Test payment confirmed. No money moved."),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("checkout")),
  ).toBeNull();
  expect(app.errors).toEqual([]);
});

test("an old checkout return cannot clear a newer recovery link", async ({
  page,
}) => {
  const newer = "b".repeat(64);
  await simulate(page, receipt, () =>
    page.evaluate((key) => sessionStorage.setItem("checkout", key), newer),
  );
  await page.goto("/");
  await page.evaluate(() => sessionStorage.setItem("checkout", "a".repeat(64)));
  await page.goto("/return");
  await expect(
    page.getByText("Test payment confirmed. No money moved."),
  ).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("checkout"))).toBe(
    newer,
  );
});

test("an unresolved card payment cannot send a guest back to checkout", async ({
  page,
}) => {
  await simulate(page, { ...receipt, phase: "pending", canPay: false });
  await page.goto(`/bill#${"a".repeat(64)}`);
  await expect(
    page.getByText(/check with Sam before paying again/),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /checkout/ })).toHaveCount(0);
});

test("bad links disclose nothing and offer recovery", async ({ page }) => {
  await simulate(page, receipt);
  await page.goto(`/bill#${"b".repeat(64)}`);
  await expect(page.getByText("We can’t open this order")).toBeVisible();
  await expect(page.getByText("Turkey club")).toHaveCount(0);
  await page.getByText("Enter a different code").click();
  await expect(page.getByLabel("Invite code or link")).toBeVisible();
});

test("checkout cancellation returns to an unpaid bill, with no false success", async ({
  page,
}) => {
  const app = await simulate(page, receipt);
  await page.route("https://checkout.stripe.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<a href="http://127.0.0.1:4287/return?cancel=1">Cancel</a>',
    }),
  );
  await page.goto(`/bill#${"a".repeat(64)}`);
  await page.getByRole("button", { name: "Pay $13.90 by card" }).click();
  await page.getByText("Cancel").click();
  await expect(page.getByText("Here’s your share")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Pay $13.90 by card" }),
  ).toBeEnabled();
  expect(app.errors).toEqual([]);
});

test("a pause preserves the guest draft and prevents sending", async ({
  page,
}) => {
  const app = await simulate(page);
  await page.goto(`/join/${code}`);
  await page.getByLabel("Your first name").fill("Alex");
  await page.getByRole("button", { name: "Join the order" }).click();
  const field = page.getByLabel("Item 1 from Lucky Coffee");
  await field.fill("Large tea");
  app.update({
    ...receipt,
    phase: "paused",
    locations: [],
    editable: false,
    canPay: false,
    amount: 0,
  });
  await expect(page.getByText("Send 1 item to Sam")).toBeDisabled();
  await expect(field).toHaveValue("Large tea");
  app.update({
    ...receipt,
    phase: "ordering",
    editable: true,
    canPay: false,
    amount: 0,
  });
  await expect(page.getByText("Send 1 item to Sam")).toBeEnabled();
  await expect(field).toHaveValue("Large tea");
  expect(app.errors).toEqual([]);
});
