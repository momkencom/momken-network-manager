import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey, TableIndex } from "typeorm";

/**
 * Additive identity foundation. Legacy tenant/membership tables and tenant_id
 * columns remain intact so the running application is not switched prematurely.
 * The migration refuses ambiguous or orphaned users before making any change.
 */
export class AddClientIdentityFoundation1767225600000 implements MigrationInterface {
  name = "AddClientIdentityFoundation1767225600000";

  async up(q: QueryRunner): Promise<void> {
    const conflicts: Array<{ user_id: string; membership_count: number }> = await q.query(
      "SELECT u.id AS user_id, COUNT(m.id) AS membership_count " +
      "FROM users u LEFT JOIN memberships m ON m.user_id = u.id " +
      "GROUP BY u.id HAVING COUNT(m.id) <> 1 ORDER BY u.id"
    );
    if (conflicts.length) {
      const report = conflicts.map(x => `${x.user_id}:${x.membership_count}`).join(", ");
      throw new Error(
        "Client identity migration aborted; every legacy user must have exactly one membership. " +
        "Resolve these user_id:membership_count entries and retry: " + report
      );
    }

    const dateType = q.connection.options.type === "better-sqlite3" ? "datetime" : "timestamp";
    await q.createTable(new Table({
      name: "clients",
      columns: [
        { name: "id", type: "varchar", length: "36", isPrimary: true },
        { name: "name", type: "varchar", length: "120" },
        { name: "slug", type: "varchar", length: "50", isUnique: true },
        { name: "status", type: "varchar", length: "20", default: "'active'" },
        { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
      ]
    }));
    await q.query(
      "INSERT INTO clients (id, name, slug, status, created_at) " +
      "SELECT id, name, slug, status, created_at FROM tenants"
    );
    await q.addColumn("users", new TableColumn({
      name: "client_id", type: "varchar", length: "36", isNullable: true
    }));
    await q.query(
      "UPDATE users SET client_id = (" +
      "SELECT m.tenant_id FROM memberships m WHERE m.user_id = users.id)"
    );
    await q.createForeignKey("users", new TableForeignKey({
      name: "fk_users_client_id",
      columnNames: ["client_id"], referencedTableName: "clients",
      referencedColumnNames: ["id"], onDelete: "RESTRICT"
    }));
    await q.createIndex("users", new TableIndex({
      name: "ix_users_client_id", columnNames: ["client_id"]
    }));
  }

  async down(q: QueryRunner): Promise<void> {
    await q.dropIndex("users", "ix_users_client_id");
    await q.dropForeignKey("users", "fk_users_client_id");
    await q.dropColumn("users", "client_id");
    await q.dropTable("clients");
  }
}
