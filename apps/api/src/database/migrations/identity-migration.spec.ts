import { DataSource } from "typeorm";
import { CreateIdentityAndAudit1767139200000 } from "./1767139200000-CreateIdentityAndAudit";

describe("identity schema migration", () => {
  it("creates the tenant, user, membership and audit tables on SQLite", async () => {
    const dataSource = new DataSource({
      type: "better-sqlite3",
      database: ":memory:",
      entities: [],
      migrations: [CreateIdentityAndAudit1767139200000],
      synchronize: false
    });
    await dataSource.initialize();
    try {
      await dataSource.runMigrations();
      const rows = await dataSource.query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('tenants','users','memberships','audit_events') ORDER BY name"
      );
      expect(rows.map((row: { name: string }) => row.name)).toEqual([
        "audit_events", "memberships", "tenants", "users"
      ]);
    } finally {
      await dataSource.destroy();
    }
  });
});
