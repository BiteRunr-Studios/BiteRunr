import { expect, mock, test } from "bun:test";

// Run the Convex handlers locally without a deployment or external services.
mock.module("../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserIdWithSync: async (ctx) => ctx.userId,
}));
const orders = await import("../convex/orders");
const { getOrderSummary, listForOrderUser, replaceForUserLocation } =
  await import("../convex/orderItems");
const { joinOrder, validateInvite } = await import("../convex/orderInvites");
const { getOrderPaymentStatus, getMySettlementStatus } =
  await import("../convex/payments");
const { confirmReceiptMatches, recalculateAmountsOwed } =
  await import("../convex/receiptScanning");

function fixture(count = 1) {
  const tables = {
    users: [{ _id: "alex" }, { _id: "sam" }],
    orders: [],
    orderUsers: [],
    orderLocations: [],
    orderItems: [],
    orderInvites: [],
    friends: [],
    connectedAccounts: [],
    stripePayments: [
      {
        _id: "old",
        orderUserId: "alex1",
        _creationTime: 1,
        status: "expired",
        amount: 500,
      },
      {
        _id: "new",
        orderUserId: "alex1",
        _creationTime: 2,
        status: "pending",
        amount: 600,
      },
    ],
  };
  for (let i = 1; i <= count; i++) {
    const orderId = `run${i}`;
    tables.orders.push({
      _id: orderId,
      _creationTime: i,
      creatorId: "sam",
      status: "completed",
      name: orderId,
    });
    tables.orderLocations.push({
      _id: `stop${i}`,
      orderId,
      name: "Cafe",
      receiptTotalInCents: 1100n,
    });
    for (const userId of ["alex", "sam"]) {
      const orderUserId = userId + i;
      tables.orderUsers.push({
        _id: orderUserId,
        userId,
        orderId,
        _creationTime: i,
        settlementStatus: "unpaid",
        amountOwed: 0n,
      });
      tables.orderItems.push({
        _id: `item${orderUserId}`,
        orderUserId,
        orderLocationId: `stop${i}`,
        priceInCents: userId === "alex" ? 400n : 600n,
        sortOrder: 0,
      });
    }
  }
  const docs = new Map(
    Object.values(tables)
      .flat()
      .map((row) => [row._id, row]),
  );
  const reads = [];
  const writes = [];
  const db = {
    async insert(table, fields) {
      const id = `new-${writes.length}`;
      const doc = { ...fields, _id: id };
      writes.push(id);
      docs.set(id, doc);
      tables[table].push(doc);
      return id;
    },
    async delete(id) {
      writes.push(id);
      docs.delete(id);
      tables.orderItems = tables.orderItems.filter((row) => row._id !== id);
    },
    async get(id) {
      reads.push(id);
      return docs.get(id) ?? null;
    },
    async patch(id, fields) {
      writes.push(id);
      Object.assign(docs.get(id), fields);
    },
    query(table) {
      let rows = tables[table];
      return {
        withIndex(_index, where) {
          where({
            eq(field, value) {
              rows = rows.filter((row) => row[field] === value);
              return this;
            },
          });
          return this;
        },
        order(direction) {
          const sign = direction === "desc" ? -1 : 1;
          rows = [...rows].sort(
            (a, b) => sign * (a._creationTime - b._creationTime),
          );
          return this;
        },
        async paginate({ numItems }) {
          reads.push(table);
          return {
            page: rows.slice(0, numItems),
            isDone: rows.length <= numItems,
            continueCursor: String(numItems),
          };
        },
        async collect() {
          reads.push(table);
          return rows;
        },
        async first() {
          reads.push(table);
          return rows[0] ?? null;
        },
      };
    },
  };
  return { db, userId: "alex", reads, writes, docs };
}

test("recent runs load details for only the three displayed runs and read shared profiles once", async () => {
  const ctx = fixture(50);
  const recent = await orders.getPastOrders._handler(ctx, { limit: 3 });
  expect(recent.map((run) => run.id)).toEqual(["run50", "run49", "run48"]);
  for (const table of ["orderItems", "orderLocations"])
    expect(ctx.reads.filter((id) => id === table)).toHaveLength(3);
  expect(ctx.reads.filter((id) => id === "sam")).toHaveLength(1);
});
test("order details count items once per stop and stay private to participants", async () => {
  const ctx = fixture();
  const result = await orders.get._handler(ctx, { orderId: "run1" });
  expect(result.count).toBe(2);
  expect(result.orderUsers.map((member) => member.itemCount)).toEqual([1, 1]);
  expect(ctx.reads.filter((id) => id === "orderItems")).toHaveLength(1);
  ctx.userId = "outsider";
  expect(await orders.get._handler(ctx, { orderId: "run1" })).toBeNull();
});
test("receipt recalculation preserves proportional tax and skips unchanged balances", async () => {
  const ctx = fixture();
  await recalculateAmountsOwed._handler(ctx, { orderId: "run1" });
  expect(ctx.docs.get("alex1").amountOwed).toBe(440n);
  expect(ctx.docs.get("sam1").amountOwed).toBe(660n);
  await recalculateAmountsOwed._handler(ctx, { orderId: "run1" });
  expect(ctx.writes).toHaveLength(2);
});
test("a receipt draft from another stop fails before any write", async () => {
  const ctx = fixture(2);
  ctx.userId = "sam";
  await expect(
    confirmReceiptMatches._handler(ctx, {
      orderId: "run1",
      orderLocationId: "stop1",
      matches: [{ orderItemId: "itemalex2", priceInCents: 888 }],
    }),
  ).rejects.toThrow("pickup list changed");
  expect(ctx.writes).toHaveLength(0);
});

test("receipt shares round once across all stops and preserve int64 cents", async () => {
  const ctx = fixture(2);
  ctx.docs.get("stop2").orderId = "run1";
  for (const user of ["alex", "sam"]) {
    ctx.docs.get(`item${user}2`).orderUserId = `${user}1`;
    for (const stop of [1, 2]) {
      ctx.docs.get(`item${user}${stop}`).priceInCents = 100n;
      ctx.docs.get(`stop${stop}`).receiptTotalInCents = 201n;
    }
  }
  await recalculateAmountsOwed._handler(ctx, { orderId: "run1" });
  expect(ctx.docs.get("alex1").amountOwed).toBe(201n);
  expect(ctx.docs.get("sam1").amountOwed).toBe(201n);
  const large = fixture();
  large.docs.get("itemalex1").priceInCents = 9007199254740993n;
  large.docs.get("stop1").receiptTotalInCents = undefined;
  await recalculateAmountsOwed._handler(large, { orderId: "run1" });
  expect(large.docs.get("alex1").amountOwed).toBe(9007199254740993n);
});

test("mobile quotes use current card fees and completed receipts retain their original price", async () => {
  const ctx = fixture();
  const member = ctx.docs.get("alex1");
  member.amountOwed = 2400n;
  const read = () => getMySettlementStatus._handler(ctx, { orderId: "run1" });
  ctx.docs.get("new").status = "expired";
  expect(await read()).toMatchObject({ serviceFee: 186, totalWithFee: 2586 });
  member.settlementStatus = "settled_in_person";
  expect(await read()).toMatchObject({ serviceFee: 0, totalWithFee: 2400 });
  member.settlementStatus = "confirmed";
  Object.assign(ctx.docs.get("new"), {
    status: "completed",
    amount: 2520,
    platformFee: 120,
  });
  expect(await read()).toMatchObject({ serviceFee: 120, totalWithFee: 2520 });
});

test("completed runs expose the latest payment to the member and runner only", async () => {
  const ctx = fixture();
  const args = { orderId: "run1" };
  const latest = { status: "pending", amount: 600 };
  expect(
    (await getMySettlementStatus._handler(ctx, args)).stripePayment,
  ).toEqual(latest);
  expect(await getOrderPaymentStatus._handler(ctx, args)).toBeNull();
  ctx.userId = "sam";
  const ledger = await getOrderPaymentStatus._handler(ctx, args);
  expect(ledger.orderStatus).toBe("completed");
  expect(ledger.members[0].stripePayment).toEqual(latest);
  ctx.userId = "outsider";
  expect(await getMySettlementStatus._handler(ctx, args)).toBeNull();
  expect(await getOrderPaymentStatus._handler(ctx, args)).toBeNull();
});

test("saving edits preserves other stops and members, then pickup locks the list", async () => {
  const ctx = fixture();
  const order = ctx.docs.get("run1");
  order.status = "active";
  ctx.docs.get("alex1").status = "ordering";
  const cafe = { orderUserId: "alex1", orderLocationId: "stop1" };
  const deli = await ctx.db.insert("orderLocations", {
    orderId: "run1",
    name: "Deli",
  });
  await ctx.db.insert("orderLocations", { orderId: "run1", name: "Empty" });
  await replaceForUserLocation._handler(ctx, {
    ...cafe,
    orderLocationId: deli,
    text: "Wrap",
  });
  await replaceForUserLocation._handler(ctx, { ...cafe, text: "Tea\nTea" });
  expect(ctx.docs.get("alex1").status).toBe("ordering");
  expect(ctx.docs.get("itemsam1").priceInCents).toBe(600n);
  await replaceForUserLocation._handler(ctx, { ...cafe, text: "" });
  const mine = await listForOrderUser._handler(ctx, { orderUserId: "alex1" });
  expect(mine.map((line) => line.text)).toEqual(["Wrap"]);
  order.paused = true;
  await expect(
    replaceForUserLocation._handler(ctx, { ...cafe, text: "Latte" }),
  ).rejects.toThrow("already started");
  ctx.userId = "sam";
  const summary = await getOrderSummary._handler(ctx, { orderId: "run1" });
  expect(summary.locations.map((stop) => stop.name)).toEqual(["Cafe", "Deli"]);
  expect(summary.totalItems).toBe(2);
  expect(summary.locationSummaries[1].lines[0].text).toBe("Wrap");
});

test("returning through an invite does not add a second membership or consume another use", async () => {
  const ctx = fixture();
  ctx.docs.get("run1").status = "active";
  const inviteId = await ctx.db.insert("orderInvites", {
    code: "ABCD2345",
    orderId: "run1",
    isActive: true,
    usageCount: 1,
    expiresAt: Date.now() + 60_000,
  });
  const args = { code: " abcd2345 " };
  expect((await validateInvite._handler(ctx, args)).isAlreadyMember).toBe(true);
  expect(await joinOrder._handler(ctx, args)).toEqual({
    orderId: "run1",
    alreadyMember: true,
  });
  expect(ctx.writes).toEqual([inviteId]);
});

test("an equal split creates one completed bill and only the friend's balance", async () => {
  const ctx = fixture(0);
  await ctx.db.insert("friends", { userId: "alex", friendId: "sam" });
  const orderId = await orders.splitBillWithFriends._handler(ctx, {
    name: "  Supper  ",
    total: 1201n,
    friendIds: ["sam"],
  });
  const bill = await orders.getCompletedOrderDetails._handler(ctx, { orderId });
  expect(bill.order.name).toBe("Supper");
  expect(bill.order.equalSplit).toBe(true);
  expect(bill.stats.totalAmount).toBe(1201);
  expect(
    bill.participants.map((p) => [p.userId, p.amountOwed, p.settlementStatus]),
  ).toEqual([
    ["alex", 601, "confirmed"],
    ["sam", 600, "unpaid"],
  ]);
  expect(
    (await orders.getOutstandingDebts._handler(ctx, {}))[0].amountOwed,
  ).toBe(600);
  expect(await orders.getOutstandingPayments._handler(ctx, {})).toEqual([]);
  ctx.userId = "sam";
  expect(
    (await getMySettlementStatus._handler(ctx, { orderId })).amountOwed,
  ).toBe(600n);
  ctx.userId = "other";
  expect(
    await orders.getCompletedOrderDetails._handler(ctx, { orderId }),
  ).toBeNull();
});

test("a food run with a stop named Equal split is not an equal split bill", async () => {
  const ctx = fixture();
  ctx.docs.get("stop1").name = "Equal split";
  const run = await orders.getCompletedOrderDetails._handler(ctx, {
    orderId: "run1",
  });
  expect(run.locations[0].name).toBe("Equal split");
  expect(run.order.equalSplit).toBe(false);
});

test("tracked bills reject nonfriends, the payer, duplicates and invalid totals before writing", async () => {
  const ctx = fixture(0);
  for (const friendIds of [["sam"], ["alex"], ["sam", "sam"], []]) {
    await expect(
      orders.splitBillWithFriends._handler(ctx, {
        total: 200n,
        name: "",
        friendIds,
      }),
    ).rejects.toThrow();
  }
  for (const total of [-1n, 0n, 1n, 10000000n]) {
    await expect(
      orders.splitBillWithFriends._handler(ctx, {
        total,
        name: "",
        friendIds: ["sam"],
      }),
    ).rejects.toThrow("Invalid bill");
  }
  ctx.userId = null;
  await expect(
    orders.splitBillWithFriends._handler(ctx, {
      total: 200n,
      name: "",
      friendIds: ["sam"],
    }),
  ).rejects.toThrow("Not authenticated");
  expect(ctx.writes).toHaveLength(0);
});

test("multi-stop receipts become payable together and never lose or add a cent", async () => {
  const ctx = fixture(2);
  ctx.userId = "sam";
  ctx.scheduler = { runAfter: async () => {} };
  Object.assign(ctx.docs.get("run1"), { status: "active", paused: true });
  ctx.docs.get("stop2").orderId = "run1";
  for (const user of ["alex", "sam"]) {
    ctx.docs.get(`item${user}2`).orderUserId = `${user}1`;
    for (const stop of [1, 2])
      ctx.docs.get(`item${user}${stop}`).priceInCents = undefined;
  }
  const save = (stop, total) =>
    confirmReceiptMatches._handler(ctx, {
      orderId: "run1",
      orderLocationId: `stop${stop}`,
      receiptTotalInCents: total,
      matches: ["alex", "sam"].map((user) => ({
        orderItemId: `item${user}${stop}`,
        priceInCents: 100,
      })),
    });
  await save(1, 201);
  expect(ctx.docs.get("alex1").amountOwed).toBe(0n);
  expect(ctx.docs.get("sam1").amountOwed).toBe(0n);
  await save(2, 200);
  expect(
    ctx.docs.get("alex1").amountOwed + ctx.docs.get("sam1").amountOwed,
  ).toBe(401n);
  ctx.docs.get("alex1").settlementStatus = "claimed";
  await expect(save(2, 300)).rejects.toThrow("after payment has started");
});

test("History fetches only the caller's page, without profiles or food lines", async () => {
  const ctx = fixture(80);
  ctx.docs.get("run79").status = "active";
  ctx.docs.get("alex80").amountOwed = 200n;
  const result = await orders.history._handler(ctx, {
    paginationOpts: { numItems: 3, cursor: null },
  });
  expect(result.page.map((row) => row.id)).toEqual(["run80", "run78"]);
  expect(result.page[0].unpaid).toBe(true);
  expect(result.isDone).toBe(false);
  expect(ctx.reads).toEqual(["orderUsers", "run80", "run79", "run78"]);
});
