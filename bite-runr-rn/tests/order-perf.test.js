import { expect, mock, test } from "bun:test";

mock.module("../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserIdWithSync: async (ctx) => ctx.userId,
}));

const orders = await import("../convex/orders");
const orderItems = await import("../convex/orderItems");
const orderUsers = await import("../convex/orderUsers");

function createMockCtx(initialTables = {}, userId = "alex") {
  const tables = {
    users: [],
    orders: [],
    orderUsers: [],
    orderLocations: [],
    orderItems: [],
    connectedAccounts: [],
    ...initialTables,
  };

  const docs = new Map();
  for (const [tableName, rows] of Object.entries(tables)) {
    for (const row of rows) {
      docs.set(row._id, row);
    }
    tables[tableName] = rows;
  }

  const getReads = [];
  const queryReads = [];
  const writes = [];
  const scheduled = [];
  let nextId = 1;

  const db = {
    async insert(table, fields) {
      const id = `${table}-${nextId++}`;
      const doc = { _id: id, _creationTime: nextId, ...fields };
      writes.push({ op: "insert", table, id });
      docs.set(id, doc);
      tables[table].push(doc);
      return id;
    },
    async patch(id, fields) {
      writes.push({ op: "patch", id, fields });
      const doc = docs.get(id);
      if (!doc) throw new Error(`Missing doc ${id}`);
      Object.assign(doc, fields);
    },
    async delete(id) {
      writes.push({ op: "delete", id });
      docs.delete(id);
      for (const tableName of Object.keys(tables)) {
        tables[tableName] = tables[tableName].filter((row) => row._id !== id);
      }
    },
    async get(id) {
      getReads.push(id);
      return docs.get(id) ?? null;
    },
    query(table) {
      let rows = tables[table];
      let indexName = null;
      return {
        withIndex(index, where) {
          indexName = index;
          where({
            eq(field, value) {
              rows = rows.filter((row) => row[field] === value);
              return this;
            },
          });
          return this;
        },
        async collect() {
          queryReads.push({ table, index: indexName, op: "collect" });
          return [...rows];
        },
        async first() {
          queryReads.push({ table, index: indexName, op: "first" });
          return rows[0] ?? null;
        },
      };
    },
  };

  const scheduler = {
    async runAfter(delayMs, fn, payload) {
      scheduled.push({ delayMs, fn, payload });
    },
  };

  return {
    db,
    scheduler,
    userId,
    tables,
    docs,
    getReads,
    queryReads,
    writes,
    scheduled,
  };
}

test("getSettlementSummary skips reading settled, zero-balance, and created orders via db.get", async () => {
  const users = [
    { _id: "alex", firstName: "Alex", lastName: "A" },
    { _id: "sam", firstName: "Sam", lastName: "S" },
    { _id: "pat", firstName: "Pat", lastName: "P" },
  ];
  const orderRows = [];
  const orderUserRows = [];

  // 40 settled or zero-balance historical runs where Alex was a participant.
  for (let i = 1; i <= 40; i++) {
    const orderId = `settled-${i}`;
    orderRows.push({
      _id: orderId,
      _creationTime: i,
      creatorId: "sam",
      name: orderId,
      status: "completed",
      paused: true,
    });
    orderUserRows.push({
      _id: `ou-settled-${i}`,
      orderId,
      userId: "alex",
      status: "done",
      settlementStatus: i % 2 === 0 ? "confirmed" : "unpaid",
      amountOwed: i % 2 === 0 ? 1250n : 0n,
    });
  }

  // 1 active unpaid run Alex owes Sam $7.50 on, plus 1 cancelled unpaid run.
  orderRows.push(
    {
      _id: "owe-active",
      _creationTime: 50,
      creatorId: "sam",
      name: "Tacos",
      status: "completed",
      paused: true,
    },
    {
      _id: "owe-cancelled",
      _creationTime: 51,
      creatorId: "sam",
      name: "Cancelled",
      status: "cancelled",
      paused: false,
    },
  );
  orderUserRows.push(
    {
      _id: "ou-owe-active",
      orderId: "owe-active",
      userId: "alex",
      status: "done",
      settlementStatus: "claimed",
      amountOwed: 750n,
    },
    {
      _id: "ou-owe-cancelled",
      orderId: "owe-cancelled",
      userId: "alex",
      status: "done",
      settlementStatus: "unpaid",
      amountOwed: 999n,
    },
  );

  // 2 runs Alex created (1 active with Pat owing $12.34 & Sam confirmed, 1 cancelled).
  orderRows.push(
    {
      _id: "created-active",
      _creationTime: 60,
      creatorId: "alex",
      name: "Coffee",
      status: "active",
      paused: true,
    },
    {
      _id: "created-cancelled",
      _creationTime: 61,
      creatorId: "alex",
      name: "Old",
      status: "cancelled",
      paused: false,
    },
  );
  orderUserRows.push(
    {
      _id: "ou-created-alex",
      orderId: "created-active",
      userId: "alex",
      status: "done",
      settlementStatus: "unpaid",
      amountOwed: 500n, // runner's own share must not count in iOwe or owedToMe
    },
    {
      _id: "ou-created-pat",
      orderId: "created-active",
      userId: "pat",
      status: "done",
      settlementStatus: "unpaid",
      amountOwed: 1234n,
    },
    {
      _id: "ou-created-sam",
      orderId: "created-active",
      userId: "sam",
      status: "done",
      settlementStatus: "confirmed",
      amountOwed: 800n,
    },
    {
      _id: "ou-cancelled-pat",
      orderId: "created-cancelled",
      userId: "pat",
      status: "done",
      settlementStatus: "unpaid",
      amountOwed: 4000n,
    },
  );

  const ctx = createMockCtx({
    users,
    orders: orderRows,
    orderUsers: orderUserRows,
  });

  const summary = await orders.getSettlementSummary._handler(ctx, {});
  expect(summary).toEqual({ owedToMe: 1234, iOwe: 750 });
  // Only the 2 non-created unpaid/claimed candidate orders should be fetched via db.get.
  expect(ctx.getReads.sort()).toEqual(["owe-active", "owe-cancelled"]);
});

test("replaceForUserLocation diffs in place with zero writes on unchanged text and clears prices on edit", async () => {
  const ctx = createMockCtx({
    orders: [
      {
        _id: "run1",
        _creationTime: 1,
        creatorId: "sam",
        name: "Lunch",
        status: "active",
        paused: false,
      },
    ],
    orderLocations: [
      { _id: "stop1", _creationTime: 1, orderId: "run1", name: "Cafe" },
    ],
    orderUsers: [
      {
        _id: "ou1",
        _creationTime: 1,
        orderId: "run1",
        userId: "alex",
        status: "ordering",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
    ],
    orderItems: [
      {
        _id: "item1",
        orderLocationId: "stop1",
        orderUserId: "ou1",
        text: "Latte",
        sortOrder: 0,
      },
      {
        _id: "item2",
        orderLocationId: "stop1",
        orderUserId: "ou1",
        text: "Bagel",
        sortOrder: 1,
      },
    ],
  });

  const baseArgs = { orderUserId: "ou1", orderLocationId: "stop1" };

  // No-op edit (extra blank lines / whitespace only) should perform zero writes.
  const noop = await orderItems.replaceForUserLocation._handler(ctx, {
    ...baseArgs,
    text: "  Latte \n\n Bagel  ",
  });
  expect(noop).toEqual({ count: 2, text: "Latte\nBagel" });
  expect(ctx.writes).toHaveLength(0);

  // Appending 1 line should only insert the new row (preserving item1 & item2).
  await orderItems.replaceForUserLocation._handler(ctx, {
    ...baseArgs,
    text: "Latte\nBagel\nCookie",
  });
  expect(ctx.writes).toHaveLength(1);
  expect(ctx.writes[0].op).toBe("insert");
  expect(ctx.docs.get("item1").text).toBe("Latte");
  expect(ctx.docs.get("item2").text).toBe("Bagel");

  // Editing 1 line with an existing price clears priceInCents via a single patch.
  ctx.writes.length = 0;
  ctx.docs.get("item2").priceInCents = 450n;
  await orderItems.replaceForUserLocation._handler(ctx, {
    ...baseArgs,
    text: "Latte\nCroissant\nCookie",
  });
  expect(ctx.writes).toHaveLength(1);
  expect(ctx.writes[0]).toMatchObject({ op: "patch", id: "item2" });
  expect(ctx.docs.get("item2").text).toBe("Croissant");
  expect(ctx.docs.get("item2").priceInCents).toBeUndefined();

  // Shrinking to 1 item deletes only the 2 removed tail rows.
  ctx.writes.length = 0;
  await orderItems.replaceForUserLocation._handler(ctx, {
    ...baseArgs,
    text: "Latte",
  });
  expect(ctx.writes).toHaveLength(2);
  expect(ctx.writes.every((w) => w.op === "delete")).toBe(true);
});

test("listForOrderUser skips redundant membership/location queries while preserving access checks", async () => {
  const ctx = createMockCtx({
    orders: [
      {
        _id: "run1",
        _creationTime: 1,
        creatorId: "sam",
        name: "Multi-stop",
        status: "active",
        paused: false,
      },
    ],
    orderLocations: [
      { _id: "stop1", _creationTime: 1, orderId: "run1", name: "Coffee" },
      { _id: "stop2", _creationTime: 2, orderId: "run1", name: "Bakery" },
      { _id: "stop3", _creationTime: 3, orderId: "run1", name: "Deli" },
      { _id: "stop4", _creationTime: 4, orderId: "run1", name: "Tea" },
    ],
    orderUsers: [
      {
        _id: "ou-alex",
        _creationTime: 1,
        orderId: "run1",
        userId: "alex",
        status: "ordering",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
      {
        _id: "ou-sam",
        _creationTime: 2,
        orderId: "run1",
        userId: "sam",
        status: "ordering",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
    ],
    orderItems: [
      {
        _id: "item1",
        orderLocationId: "stop2",
        orderUserId: "ou-alex",
        text: "Muffin",
        sortOrder: 0,
      },
    ],
  });

  // Self-lookup with 1 item at stop2 skips orderUsers index query and reads only stop2.
  const selfItems = await orderItems.listForOrderUser._handler(ctx, {
    orderUserId: "ou-alex",
  });
  expect(selfItems).toEqual([
    {
      id: "item1",
      orderLocationId: "stop2",
      locationName: "Bakery",
      text: "Muffin",
      sortOrder: 0,
      priceInCents: null,
    },
  ]);
  expect(ctx.queryReads.filter((q) => q.table === "orderUsers")).toHaveLength(
    0,
  );
  expect(
    ctx.queryReads.filter((q) => q.table === "orderLocations"),
  ).toHaveLength(0);
  expect(ctx.getReads).toEqual(["ou-alex", "stop2"]);

  // Empty item list skips both orderUsers and orderLocations reads.
  ctx.getReads.length = 0;
  ctx.queryReads.length = 0;
  const emptyItems = await orderItems.listForOrderUser._handler(ctx, {
    orderUserId: "ou-sam",
  });
  expect(emptyItems).toEqual([]);
  expect(ctx.queryReads.filter((q) => q.table === "orderUsers")).toHaveLength(
    0,
  );
  expect(ctx.getReads).toEqual(["ou-sam"]);

  // Outsider cannot read Alex's items.
  ctx.userId = "outsider";
  expect(
    await orderItems.listForOrderUser._handler(ctx, { orderUserId: "ou-alex" }),
  ).toEqual([]);
});

test("multi-stop solo run queries orderItems once via by_orderUserId across get, getWithDetails, and getOrderSummary", async () => {
  const ctx = createMockCtx({
    users: [{ _id: "alex", firstName: "Alex", lastName: "Runner" }],
    orders: [
      {
        _id: "solo1",
        _creationTime: 10,
        creatorId: "alex",
        name: "Errands",
        status: "active",
        paused: false,
      },
    ],
    orderLocations: [
      {
        _id: "stop1",
        _creationTime: 1,
        orderId: "solo1",
        name: "Stop 1",
        receiptTotalInCents: 550n,
      },
      { _id: "stop2", _creationTime: 2, orderId: "solo1", name: "Stop 2" },
      { _id: "stop3", _creationTime: 3, orderId: "solo1", name: "Stop 3" },
      { _id: "stop4", _creationTime: 4, orderId: "solo1", name: "Stop 4" },
    ],
    orderUsers: [
      {
        _id: "ou-alex",
        _creationTime: 1,
        orderId: "solo1",
        userId: "alex",
        status: "ordering",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
    ],
    orderItems: [
      {
        _id: "i1",
        orderLocationId: "stop1",
        orderUserId: "ou-alex",
        text: "Coffee",
        sortOrder: 0,
        priceInCents: 500n,
      },
      {
        _id: "i2",
        orderLocationId: "stop3",
        orderUserId: "ou-alex",
        text: "Sandwich",
        sortOrder: 0,
      },
    ],
  });

  const detail = await orders.get._handler(ctx, { orderId: "solo1" });
  expect(detail.count).toBe(2);
  expect(detail.orderUsers[0].itemCount).toBe(2);
  expect(ctx.queryReads.filter((q) => q.table === "orderItems")).toEqual([
    { table: "orderItems", index: "by_orderUserId", op: "collect" },
  ]);

  ctx.queryReads.length = 0;
  const list = await orders.getWithDetails._handler(ctx, {});
  expect(list[0].itemsCount).toBe(2);
  expect(ctx.queryReads.filter((q) => q.table === "orderItems")).toEqual([
    { table: "orderItems", index: "by_orderUserId", op: "collect" },
  ]);

  ctx.queryReads.length = 0;
  const summary = await orderItems.getOrderSummary._handler(ctx, {
    orderId: "solo1",
  });
  expect(summary.totalItems).toBe(2);
  expect(summary.locationSummaries[0]).toMatchObject({
    locationName: "Stop 1",
    subtotalInCents: 500,
    taxInCents: 50,
    totalInCents: 550,
  });
  expect(ctx.queryReads.filter((q) => q.table === "orderItems")).toEqual([
    { table: "orderItems", index: "by_orderUserId", op: "collect" },
  ]);
});

test("setStatus skips no-op patches and avoids scanning peers when creator marks done", async () => {
  const ctx = createMockCtx(
    {
      orders: [
        {
          _id: "run1",
          _creationTime: 1,
          creatorId: "alex",
          name: "Lunch",
          status: "active",
          paused: false,
        },
      ],
      orderUsers: [
        {
          _id: "ou-alex",
          orderId: "run1",
          userId: "alex",
          status: "ordering",
          settlementStatus: "unpaid",
          amountOwed: 0n,
        },
        {
          _id: "ou-sam",
          orderId: "run1",
          userId: "sam",
          status: "ordering",
          settlementStatus: "unpaid",
          amountOwed: 0n,
        },
      ],
    },
    "alex",
  );

  // No-op status update does 0 writes.
  await orderUsers.setStatus._handler(ctx, {
    orderId: "run1",
    status: "ordering",
  });
  expect(ctx.writes).toHaveLength(0);

  // Creator marking done does 1 patch, 0 peer list scans, 0 notifications.
  await orderUsers.setStatus._handler(ctx, { orderId: "run1", status: "done" });
  expect(ctx.writes).toHaveLength(1);
  expect(
    ctx.queryReads.filter(
      (q) => q.table === "orderUsers" && q.index === "by_orderId",
    ),
  ).toHaveLength(0);
  expect(ctx.scheduled).toHaveLength(0);

  // Non-creator marking done when creator is already done notifies creator once.
  ctx.userId = "sam";
  ctx.writes.length = 0;
  await orderUsers.setStatus._handler(ctx, { orderId: "run1", status: "done" });
  expect(ctx.writes).toHaveLength(1);
  expect(ctx.scheduled).toHaveLength(1);
  expect(ctx.scheduled[0].payload.userId).toBe("alex");

  // Repeated "done" call is a no-op (0 writes, 0 duplicate notifications).
  ctx.writes.length = 0;
  await orderUsers.setStatus._handler(ctx, { orderId: "run1", status: "done" });
  expect(ctx.writes).toHaveLength(0);
  expect(ctx.scheduled).toHaveLength(1);
});

test("orders.create skips redundant user patch and orders.update skips no-op writes and duplicate start notifications", async () => {
  const ctx = createMockCtx({
    users: [
      {
        _id: "alex",
        firstName: "Alex",
        lastName: "A",
        hasCreatedOrder: true,
      },
      { _id: "sam", firstName: "Sam", lastName: "S" },
    ],
  });

  const orderId = await orders.create._handler(ctx, {
    name: "Coffee",
    locationNames: ["Cafe"],
    friendIds: ["sam"],
  });
  expect(ctx.writes.filter((w) => w.op === "patch" && w.id === "alex")).toEqual(
    [],
  );

  // Starting run with no items throws before patching order.
  ctx.writes.length = 0;
  await expect(
    orders.update._handler(ctx, { orderId, paused: true }),
  ).rejects.toThrow("Add at least one item");
  expect(ctx.writes).toHaveLength(0);

  // Add an item, start the run once, then repeat paused: true (no-op).
  const locId = ctx.tables.orderLocations[0]._id;
  const ouId = ctx.tables.orderUsers[0]._id;
  await ctx.db.insert("orderItems", {
    orderLocationId: locId,
    orderUserId: ouId,
    text: "Espresso",
    sortOrder: 0,
  });
  ctx.writes.length = 0;
  ctx.scheduled.length = 0;

  await orders.update._handler(ctx, { orderId, paused: true });
  expect(ctx.writes).toHaveLength(1);
  expect(ctx.scheduled).toHaveLength(1);

  ctx.writes.length = 0;
  await orders.update._handler(ctx, { orderId, paused: true });
  expect(ctx.writes).toHaveLength(0);
  expect(ctx.scheduled).toHaveLength(1);

  // getFrequentGroups short-circuits with < 2 orders without reading orderUsers by_orderId.
  ctx.queryReads.length = 0;
  expect(await orders.getFrequentGroups._handler(ctx, {})).toEqual({
    squads: [],
  });
  expect(
    ctx.queryReads.filter(
      (q) => q.table === "orderUsers" && q.index === "by_orderId",
    ),
  ).toHaveLength(0);
});
