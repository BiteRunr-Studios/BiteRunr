export function createCtx(initialTables = {}, userId = "alex") {
  const tables = {
    users: [],
    friends: [],
    friendRequests: [],
    squads: [],
    orders: [],
    orderUsers: [],
    orderLocations: [],
    orderItems: [],
    connectedAccounts: [],
    stripePayments: [],
    ...initialTables,
  };

  const docs = new Map();
  for (const rows of Object.values(tables)) {
    for (const row of rows) {
      docs.set(row._id, row);
    }
  }

  const writes = [];
  const scheduled = [];
  let nextId = 1;

  const db = {
    async insert(table, fields) {
      const id = `${table}-${nextId++}`;
      const doc = { _id: id, _creationTime: nextId, ...fields };
      writes.push({ op: "insert", table, id, fields });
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
      return docs.get(id) ?? null;
    },
    query(table) {
      let rows = tables[table];
      const q = {
        withIndex(_index, where) {
          const range = {
            eq(field, value) {
              rows = rows.filter((row) => row[field] === value);
              return range;
            },
          };
          where(range);
          return q;
        },
        withSearchIndex(_index, where) {
          const range = {
            search(field, text) {
              const needle = String(text).toLowerCase();
              rows = rows.filter((row) =>
                String(row[field] ?? "")
                  .toLowerCase()
                  .includes(needle),
              );
              return range;
            },
          };
          where(range);
          return q;
        },
        order(direction) {
          const sign = direction === "desc" ? -1 : 1;
          rows = [...rows].sort(
            (a, b) => sign * ((a._creationTime ?? 0) - (b._creationTime ?? 0)),
          );
          return q;
        },
        async collect() {
          return [...rows];
        },
        async take(limit) {
          return rows.slice(0, limit);
        },
        async first() {
          return rows[0] ?? null;
        },
        async unique() {
          if (rows.length > 1) throw new Error("unique() returned > 1 row");
          return rows[0] ?? null;
        },
      };
      return q;
    },
  };

  const scheduler = {
    async runAfter(delayMs, fn, payload) {
      scheduled.push({ delayMs, fn, payload });
    },
  };

  const storage = {
    async generateUploadUrl() {
      return "https://storage.local/upload";
    },
    async getUrl(id) {
      return `https://storage.local/${id}`;
    },
    async delete() {},
  };

  return { db, scheduler, storage, userId, tables, docs, writes, scheduled };
}
