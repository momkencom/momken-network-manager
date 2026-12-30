import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateIdentityAndAudit1767139200000 implements MigrationInterface {
  name = "CreateIdentityAndAudit1767139200000";

  async up(queryRunner: QueryRunner): Promise<void> {
    const dateType = queryRunner.connection.options.type === "postgres" ? "timestamp" : "datetime";
    await queryRunner.createTable(new Table({ name: "tenants", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "name", type: "varchar", length: "120" },
      { name: "slug", type: "varchar", length: "50", isUnique: true },
      { name: "status", type: "varchar", length: "20", default: "'active'" },
      { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ]}));
    await queryRunner.createTable(new Table({ name: "users", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "email", type: "varchar", length: "254", isUnique: true },
      { name: "password_hash", type: "varchar", length: "255" },
      { name: "status", type: "varchar", length: "20", default: "'active'" },
      { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ]}));
    await queryRunner.createTable(new Table({ name: "memberships",
      columns: [
        { name: "id", type: "varchar", length: "36", isPrimary: true },
        { name: "tenant_id", type: "varchar", length: "36" },
        { name: "user_id", type: "varchar", length: "36" },
        { name: "role", type: "varchar", length: "20", default: "'viewer'" },
        { name: "is_active", type: "boolean", default: true }
      ],
      uniques: [{ name: "uq_memberships_tenant_user", columnNames: ["tenant_id", "user_id"] }]
    }));
    await queryRunner.createForeignKey("memberships", new TableForeignKey({
      columnNames: ["tenant_id"], referencedTableName: "tenants", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createForeignKey("memberships", new TableForeignKey({
      columnNames: ["user_id"], referencedTableName: "users", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createTable(new Table({ name: "audit_events", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "tenant_id", type: "varchar", length: "36" },
      { name: "actor_user_id", type: "varchar", length: "36", isNullable: true },
      { name: "action", type: "varchar", length: "80" },
      { name: "ip_address", type: "varchar", length: "64", isNullable: true },
      { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ]}));
    await queryRunner.createForeignKey("audit_events", new TableForeignKey({
      columnNames: ["tenant_id"], referencedTableName: "tenants", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createIndex("audit_events", new TableIndex({
      name: "ix_audit_events_tenant_created", columnNames: ["tenant_id", "created_at"]
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("audit_events", true);
    await queryRunner.dropTable("memberships", true);
    await queryRunner.dropTable("users", true);
    await queryRunner.dropTable("tenants", true);
  }
}
