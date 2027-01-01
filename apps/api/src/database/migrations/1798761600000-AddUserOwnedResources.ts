import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey, TableIndex } from "typeorm";

/**
 * Introduces direct account ownership while retaining legacy tenant_id columns
 * for a safe application rollout. A tenant must map to exactly one user and a
 * user to exactly one tenant; ambiguous ownership aborts before any DDL.
 */
export class AddUserOwnedResources1798761600000 implements MigrationInterface {
  name = "AddUserOwnedResources1798761600000";

  private readonly ownedTables = [
    "sites",
    "edge_connectors",
    "connector_enrollment_tokens",
    "network_devices",
    "telemetry_samples",
    "audit_events"
  ];

  async up(queryRunner: QueryRunner): Promise<void> {
    const tenantConflicts: Array<{ tenant_id: string; user_count: number }> =
      await queryRunner.query(
        "SELECT t.id AS tenant_id, COUNT(DISTINCT m.user_id) AS user_count " +
        "FROM tenants t LEFT JOIN memberships m ON m.tenant_id = t.id " +
        "GROUP BY t.id HAVING COUNT(DISTINCT m.user_id) <> 1 ORDER BY t.id"
      );
    const userConflicts: Array<{ user_id: string; tenant_count: number }> =
      await queryRunner.query(
        "SELECT u.id AS user_id, COUNT(DISTINCT m.tenant_id) AS tenant_count " +
        "FROM users u LEFT JOIN memberships m ON m.user_id = u.id " +
        "GROUP BY u.id HAVING COUNT(DISTINCT m.tenant_id) <> 1 ORDER BY u.id"
      );

    if (tenantConflicts.length || userConflicts.length) {
      const tenants = tenantConflicts.map(x => `${x.tenant_id}:${x.user_count}`).join(", ");
      const users = userConflicts.map(x => `${x.user_id}:${x.tenant_count}`).join(", ");
      throw new Error(
        "User-owned resource migration aborted before schema changes. " +
        "Each tenant must map to exactly one user and each user to exactly one tenant. " +
        `tenant_id:user_count=[${tenants || "none"}]; user_id:tenant_count=[${users || "none"}]. ` +
        "Resolve ownership explicitly and retry; no source rows were modified."
      );
    }

    await queryRunner.addColumn("users", new TableColumn({
      name: "role",
      type: "varchar",
      length: "20",
      isNullable: false,
      default: "'viewer'"
    }));
    await queryRunner.query(
      "UPDATE users SET role = CASE " +
      "WHEN (SELECT m.role FROM memberships m WHERE m.user_id = users.id) = 'admin' THEN 'client_admin' " +
      "WHEN (SELECT m.role FROM memberships m WHERE m.user_id = users.id) = 'operator' THEN 'operator' " +
      "ELSE 'viewer' END"
    );

    const auditTable = await queryRunner.getTable("audit_events");
    const auditTenantColumn = auditTable?.findColumnByName("tenant_id");
    if (!auditTenantColumn) throw new Error("audit_events.tenant_id is required for the ownership migration");
    const nullableAuditTenantColumn = auditTenantColumn.clone();
    nullableAuditTenantColumn.isNullable = true;
    await queryRunner.changeColumn("audit_events", auditTenantColumn, nullableAuditTenantColumn);

    for (const table of this.ownedTables) {
      await queryRunner.addColumn(table, new TableColumn({
        name: "user_id",
        type: "varchar",
        length: "36",
        isNullable: true
      }));
      await queryRunner.query(
        `UPDATE "${table}" SET user_id = (` +
        "SELECT m.user_id FROM memberships m " +
        `WHERE m.tenant_id = "${table}".tenant_id)`
      );
      const missing: Array<{ id: string }> = await queryRunner.query(
        `SELECT id FROM "${table}" WHERE user_id IS NULL LIMIT 20`
      );
      if (missing.length) {
        throw new Error(
          `User ownership backfill failed for ${table}; rows without an owner: ` +
          missing.map(x => x.id).join(", ")
        );
      }
      const tableSchema = await queryRunner.getTable(table);
      const userColumn = tableSchema?.findColumnByName("user_id");
      if (!userColumn) throw new Error(`Ownership user_id column missing on ${table}`);
      const requiredUserColumn = userColumn.clone();
      requiredUserColumn.isNullable = false;
      await queryRunner.changeColumn(table, userColumn, requiredUserColumn);
      const refreshedTable = await queryRunner.getTable(table);
      const tenantColumn = refreshedTable?.findColumnByName("tenant_id");
      if (!tenantColumn) throw new Error(`Legacy tenant_id column missing on ${table}`);
      const optionalTenantColumn = tenantColumn.clone();
      optionalTenantColumn.isNullable = true;
      await queryRunner.changeColumn(table, tenantColumn, optionalTenantColumn);
      await queryRunner.createForeignKey(table, new TableForeignKey({
        name: `fk_${table}_user`,
        columnNames: ["user_id"],
        referencedTableName: "users",
        referencedColumnNames: ["id"],
        onDelete: "RESTRICT"
      }));
      await queryRunner.createIndex(table, new TableIndex({
        name: `ix_${table}_user_id`,
        columnNames: ["user_id"]
      }));
      if (table === "sites") {
        await queryRunner.createIndex(table, new TableIndex({
          name: "uq_sites_user_slug",
          columnNames: ["user_id", "slug"],
          isUnique: true
        }));
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.ownedTables) {
      const nullTenants: Array<{ count: number }> = await queryRunner.query(
        `SELECT COUNT(*) AS count FROM "${table}" WHERE tenant_id IS NULL`
      );
      if (Number(nullTenants[0]?.count ?? 0) > 0) {
        throw new Error(`Cannot roll back user ownership: ${table} contains rows without legacy tenant ownership`);
      }
    }
    const auditTable = await queryRunner.getTable("audit_events");
    const auditTenantColumn = auditTable?.findColumnByName("tenant_id");
    if (auditTenantColumn) {
      const requiredAuditTenantColumn = auditTenantColumn.clone();
      requiredAuditTenantColumn.isNullable = false;
      await queryRunner.changeColumn("audit_events", auditTenantColumn, requiredAuditTenantColumn);
    }
    for (const table of [...this.ownedTables].reverse()) {
      const schema = await queryRunner.getTable(table);
      const tenantColumn = schema?.findColumnByName("tenant_id");
      if (tenantColumn) {
        const requiredTenantColumn = tenantColumn.clone();
        requiredTenantColumn.isNullable = false;
        await queryRunner.changeColumn(table, tenantColumn, requiredTenantColumn);
      }
      if (table === "sites") await queryRunner.dropIndex(table, "uq_sites_user_slug");
      await queryRunner.dropIndex(table, `ix_${table}_user_id`);
      const foreignKey = (await queryRunner.getTable(table))?.foreignKeys.find(key => key.name === `fk_${table}_user`);
      if (foreignKey) await queryRunner.dropForeignKey(table, foreignKey);
      await queryRunner.dropColumn(table, "user_id");
    }
    await queryRunner.dropColumn("users", "role");
  }
}
