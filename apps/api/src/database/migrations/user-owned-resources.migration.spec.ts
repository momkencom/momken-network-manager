import { DataSource } from "typeorm";
import { AddUserOwnedResources1798761600000 } from "./1798761600000-AddUserOwnedResources";

describe("AddUserOwnedResources migration", () => {
  let db: DataSource;

  beforeEach(async () => {
    db = new DataSource({ type: "better-sqlite3", database: ":memory:", entities: [], synchronize: false });
    await db.initialize();
    await db.query("CREATE TABLE tenants (id varchar(36) PRIMARY KEY)");
    await db.query("CREATE TABLE users (id varchar(36) PRIMARY KEY, email varchar(254))");
    await db.query("CREATE TABLE memberships (id varchar(36) PRIMARY KEY, tenant_id varchar(36), user_id varchar(36), role varchar(20))");
    for (const table of ["sites", "edge_connectors", "connector_enrollment_tokens", "network_devices", "telemetry_samples", "audit_events"]) {
      await db.query(`CREATE TABLE "${table}" (id varchar(36) PRIMARY KEY, tenant_id varchar(36)${table === "sites" ? ", slug varchar(120)" : ""})`);
    }
    await db.query("INSERT INTO tenants VALUES ('tenant-a')");
    await db.query("INSERT INTO users VALUES ('user-a','a@example.com')");
    await db.query("INSERT INTO memberships VALUES ('membership-a','tenant-a','user-a','admin')");
    for (const table of ["sites", "edge_connectors", "connector_enrollment_tokens", "network_devices", "telemetry_samples", "audit_events"]) {
      await db.query(`INSERT INTO "${table}" (id, tenant_id) VALUES ('row-${table}', 'tenant-a')`);
    }
  });

  afterEach(async () => { if (db.isInitialized) await db.destroy(); });

  it("backfills direct ownership and maps the legacy admin role", async () => {
    const runner = db.createQueryRunner();
    try {
      await new AddUserOwnedResources1798761600000().up(runner);
      expect(await db.query("SELECT role FROM users WHERE id='user-a'")).toEqual([{ role: "client_admin" }]);
      for (const table of ["sites", "edge_connectors", "connector_enrollment_tokens", "network_devices", "telemetry_samples", "audit_events"]) {
        expect(await db.query(`SELECT user_id FROM "${table}"`)).toEqual([{ user_id: "user-a" }]);
      }
      expect(await db.query("SELECT tenant_id FROM sites")).toEqual([{ tenant_id: "tenant-a" }]);
      const siteColumns = await db.query("PRAGMA table_info(sites)");
      expect(siteColumns.find((column: { name: string }) => column.name === "user_id")?.notnull).toBe(1);
      expect(siteColumns.find((column: { name: string }) => column.name === "tenant_id")?.notnull).toBe(0);
      const siteForeignKeys = await db.query("PRAGMA foreign_key_list(sites)");
      expect(siteForeignKeys.some((key: { from: string; table: string }) => key.from === "user_id" && key.table === "users")).toBe(true);
    } finally {
      await runner.release();
    }
  });

  it("aborts before schema changes when a tenant has multiple users", async () => {
    await db.query("INSERT INTO users VALUES ('user-b','b@example.com')");
    await db.query("INSERT INTO memberships VALUES ('membership-b','tenant-a','user-b','viewer')");
    const runner = db.createQueryRunner();
    try {
      await expect(new AddUserOwnedResources1798761600000().up(runner))
        .rejects.toThrow(/tenant-a:2/);
      expect((await db.query("PRAGMA table_info(sites)")).some((c: { name: string }) => c.name === "user_id")).toBe(false);
      expect((await db.query("PRAGMA table_info(users)")).some((c: { name: string }) => c.name === "role")).toBe(false);
    } finally {
      await runner.release();
    }
  });

  it("aborts when a customer user has no legacy tenant membership", async () => {
    await db.query("DELETE FROM memberships");
    const runner = db.createQueryRunner();
    try {
      await expect(new AddUserOwnedResources1798761600000().up(runner))
        .rejects.toThrow(/user-a:0/);
      expect((await db.query("PRAGMA table_info(users)")).some((c: { name: string }) => c.name === "role")).toBe(false);
    } finally {
      await runner.release();
    }
  });

  it("aborts when a legacy tenant has no owning user", async () => {
    await db.query("INSERT INTO tenants VALUES ('tenant-orphan')");
    const runner = db.createQueryRunner();
    try {
      await expect(new AddUserOwnedResources1798761600000().up(runner))
        .rejects.toThrow(/tenant-orphan:0/);
      expect((await db.query("PRAGMA table_info(sites)")).some((c: { name: string }) => c.name === "user_id")).toBe(false);
    } finally {
      await runner.release();
    }
  });

  it("aborts when a user is attached to multiple tenants", async () => {
    await db.query("INSERT INTO tenants VALUES ('tenant-b')");
    await db.query("INSERT INTO memberships VALUES ('membership-b','tenant-b','user-a','viewer')");
    const runner = db.createQueryRunner();
    try {
      await expect(new AddUserOwnedResources1798761600000().up(runner))
        .rejects.toThrow(/user-a:2/);
    } finally {
      await runner.release();
    }
  });
});
