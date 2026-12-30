import { DataSource } from "typeorm";
import { CreateIdentityAndAudit1767139200000 } from "./1767139200000-CreateIdentityAndAudit";
import { CreateEdgeConnectivity1767142800000 } from "./1767142800000-CreateEdgeConnectivity";

async function verifyEdgeTables(dataSource: DataSource) {
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
    const expected = ["sites", "edge_connectors", "connector_enrollment_tokens"];
    if (dataSource.options.type === "better-sqlite3") {
      const rows = await dataSource.query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('sites','edge_connectors','connector_enrollment_tokens') ORDER BY name"
      );
      expect(rows.map((row: { name: string }) => row.name)).toEqual(expected.sort());
    } else {
      const rows = await dataSource.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)",
        [expected]
      );
      expect(rows.map((row: { table_name: string }) => row.table_name).sort()).toEqual(expected.sort());
    }
  } finally {
    await dataSource.destroy();
  }
}

describe("edge connectivity schema migration", () => {
  it("creates site and connector lifecycle tables on SQLite", async () => {
    await verifyEdgeTables(new DataSource({
      type: "better-sqlite3", database: ":memory:", entities: [],
      migrations: [CreateIdentityAndAudit1767139200000, CreateEdgeConnectivity1767142800000],
      migrationsTableName: "mnm_migrations", synchronize: false
    }));
  });

  it("creates site and connector lifecycle tables on PostgreSQL", async () => {
    const url = process.env.DATABASE_URL;
    if (!url) return;
    await verifyEdgeTables(new DataSource({
      type: "postgres", url, entities: [],
      migrations: [CreateIdentityAndAudit1767139200000, CreateEdgeConnectivity1767142800000],
      migrationsTableName: "mnm_migrations", synchronize: false
    }));
  }, 30000);
});
