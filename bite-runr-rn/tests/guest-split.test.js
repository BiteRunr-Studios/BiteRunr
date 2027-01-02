import { beforeEach, expect, mock, test } from "bun:test";

mock.module("../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserIdWithSync: async (ctx) => ctx.userId,
}));
const { splitBillWithFriends } = await import("../convex/orders");
const { getOrderPaymentStatus } = await import("../convex/payments");

let ctx;
let tables;
beforeEach(() => {
  tables = {
    users: [
      { _id: "alex", firstName: "Alex", lastName: "", email: "a@x.test" },
      { _id: "sam", firstName: "Sam", lastName: "", email: "s@x.test" },
    ],
    friends: [{ _id: "link", userId: "alex", friendId: "sam" }],
    orders: [],
    orderUsers: [],
    orderLocations: [],
    orderItems: [],
    stripePayments: [],
  };
  let writes = 0;
  const db = {
    async insert(table, fields) {
      const _id = `${table}-${++writes}`;
      tables[table].push({ ...fields, _id });
      return _id;
    },
    async get(id) {
      return (
        Object.values(tables)
          .flat()
          .find((row) => row._id === id) ?? null
      );
    },
    query(table) {
      let rows = tables[table];
      const query = {
        withIndex(_name, where) {
          const range = {
            eq(field, value) {
              rows = rows.filter((row) => row[field] === value);
              return range;
            },
          };
          where(range);
          return query;
        },
        order: () => query,
        collect: async () => rows,
        first: async () => rows[0] ?? null,
      };
      return query;
    },
  };
  ctx = { db, userId: "alex", writes: () => writes };
});

const split = (args) =>
  splitBillWithFriends._handler(ctx, {
    total: 1001n,
    name: "Supper",
    friendIds: [],
    ...args,
  });

test("guests and friends share one exact split, and only guests are flagged", async () => {
  const orderId = await split({
    friendIds: ["sam"],
    guestNames: ["  Jo ", "Zoë"],
  });
  expect(tables.users.slice(2).map(({ _id, ...fields }) => fields)).toEqual([
    { email: "", firstName: "Jo", lastName: "", isGuest: true },
    { email: "", firstName: "Zoë", lastName: "", isGuest: true },
  ]);
  const { members } = await getOrderPaymentStatus._handler(ctx, { orderId });
  expect(
    members.map((m) => [
      m.firstName,
      m.isGuest,
      m.amountOwed,
      m.settlementStatus,
    ]),
  ).toEqual([
    ["Alex", false, 251n, "confirmed"],
    ["Sam", false, 250n, "unpaid"],
    ["Jo", true, 250n, "unpaid"],
    ["Zoë", true, 250n, "unpaid"],
  ]);
});

test("a bill can be split with guests only, including a friend's first name", async () => {
  await split({ guestNames: ["Sam"] });
  expect(tables.orderUsers.map((row) => row.amountOwed)).toEqual([501n, 500n]);
});

test("a full-length name is accepted after trimming", async () => {
  await split({ guestNames: [` ${"a".repeat(40)} `] });
  expect(tables.users[2].firstName).toHaveLength(40);
});

test("invalid guests, nonfriends and oversized groups fail before any write", async () => {
  for (const [args, message] of [
    [{ guestNames: ["  "] }, "Invalid guest name"],
    [{ guestNames: ["a".repeat(41)] }, "Invalid guest name"],
    [{ guestNames: ["Jo\u0000"] }, "Invalid guest name"],
    [{ guestNames: ["Jo\n"] }, "Invalid guest name"],
    [{ guestNames: ["Jo\u0085Z"] }, "Invalid guest name"],
    [{ guestNames: ["Jo", " jo "] }, "Duplicate guest name"],
    [{ guestNames: ["Jo"], friendIds: ["other"] }, "current friends"],
    [{ guestNames: ["Jo"], friendIds: ["alex"] }, "Duplicate participant"],
    [{ guestNames: Array.from({ length: 50 }, (_, i) => `G${i}`) }, "bill"],
    [{ guestNames: [] }, "Invalid bill"],
  ])
    await expect(split(args)).rejects.toThrow(message);
  ctx.userId = null;
  await expect(split({ guestNames: ["Jo"] })).rejects.toThrow(
    "Not authenticated",
  );
  expect(ctx.writes()).toBe(0);
});
