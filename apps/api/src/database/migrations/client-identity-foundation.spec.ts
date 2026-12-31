import { DataSource } from "typeorm";
import { AddClientIdentityFoundation1767225600000 } from "./1767225600000-AddClientIdentityFoundation";

describe("AddClientIdentityFoundation migration", () => {
  let db: DataSource;

  beforeEach(async () => {
    db = new DataSource({ type: "better-sqlite3", database: ":memory:", entities: [], synchronize: false });
    await db.initialize();
    await db.query("CREATE TABLE tenants (id varchar(36) PRIMARY KEY, name varchar(120), slug varchar(50), status varchar(20), created_at datetime)");
    await db.query("CREATE TABLE users (id varchar(36) PRIMARY KEY, email varchar(254), password_hash varchar(255), status varchar(20), created_at datetime)");
    await db.query("CREATE TABLE memberships (id varchar(36) PRIMARY KEY, tenant_id varchar(36), user_id varchar(36), role varchar(20), is_active boolean)");
    await db.query("INSERT INTO tenants VALUES ('client-a','Acme','acme','active','2026-01-01 00:00:00')");
    await db.query("INSERT INTO users VALUES ('user-a','a@example.com','hash','active','2026-01-01 00:00:00')");
  });

  afterEach(async () => { if (db.isInitialized) await db.destroy(); });

  it("copies client identity and backfills the one unambiguous user relation without changing IDs", async () => {
    await db.query("INSERT INTO memberships VALUES ('membership-a','client-a','user-a','admin',1)");
    await new AddClientIdentityFoundation1767225600000().up(db.createQueryRunner());

    expect(await db.query("SELECT id, name, slug FROM clients")).toEqual([
      { id: "client-a", name: "Acme", slug: "acme" }
    ]);
    expect(await db.query("SELECT id, client_id FROM users")).toEqual([
      { id: "user-a", client_id: "client-a" }
    ]);
    expect(await db.query("SELECT id FROM memberships")).toEqual([{ id: "membership-a" }]);
  });

  it("aborts before schema changes when a user has multiple memberships", async () => {
    await db.query("INSERT INTO memberships VALUES ('membership-a','client-a','user-a','admin',1)");
    await db.query("INSERT INTO tenants VALUES ('client-b','Other','other','active','2026-01-01 00:00:00')");
    await db.query("INSERT INTO memberships VALUES ('membership-b','client-b','user-a','viewer',1)");

    await expect(new AddClientIdentityFoundation1767225600000().up(db.createQueryRunner()))
      .rejects.toThrow(/migration aborted.*exactly one membership/i);
    const tables = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='clients'");
    expect(tables).toHaveLength(0);
    const columns = await db.query("PRAGMA table_info(users)");
    expect(columns.some((column: { name: string }) => column.name === "client_id")).toBe(false);
  });

  it("aborts for unassigned users rather than guessing a client", async () => {
    await expect(new AddClientIdentityFoundation1767225600000().up(db.createQueryRunner()))
      .rejects.toThrow(/user-a:0/);
    expect(await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='clients'")).toHaveLength(0);
  });
});
