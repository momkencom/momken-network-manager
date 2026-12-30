import { DataSource } from "typeorm";
import { CreateIdentityAndAudit1767139200000 } from "./1767139200000-CreateIdentityAndAudit";

async function verifyIdentityTables(dataSource: DataSource) {
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
    const names = ["tenants", "users", "memberships", "audit_events"];
    if (dataSource.options.type === "better-sqlite3") {
      const rows = await dataSource.query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('tenants','users','memberships','audit_events') ORDER BY name"
      );
      expect(rows.map((row: { name: string }) => row.name)).toEqual([
        "audit_events", "memberships", "tenants", "users"
      ]);
    } else {
      const rows = await dataSource.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)",
        [names]
      );
      expect(rows.map((row: { table_name: string }) => row.table_name).sort()).toEqual(names.sort());
    }
  } finally {
    await dataSource.destroy();
  }
}

describe("identity schema migration", () => {
  it("creates the identity tables on SQLite", async () => {
    await verifyIdentityTables(new DataSource({
      type: "better-sqlite3", database: ":memory:", entities: [],
      migrations: [CreateIdentityAndAudit1767139200000], migrationsTableName: "mnm_migrations",
      synchronize: false
    }));
  });

  it("creates the identity tables on PostgreSQL", async () => {
    const url = process.env.DATABASE_URL;
    if (!url) return;
    await verifyIdentityTables(new DataSource({
      type: "postgres", url, entities: [],
      migrations: [CreateIdentityAndAudit1767139200000], migrationsTableName: "mnm_migrations",
      synchronize: false
    }));
  }, 30000);
});
