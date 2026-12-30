import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateEdgeConnectivity1767142800000 implements MigrationInterface {
  name = "CreateEdgeConnectivity1767142800000";

  async up(queryRunner: QueryRunner): Promise<void> {
    const dateType = queryRunner.connection.options.type === "better-sqlite3" ? "datetime" : "timestamp";
    await queryRunner.createTable(new Table({ name: "sites", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "tenant_id", type: "varchar", length: "36" },
      { name: "name", type: "varchar", length: "120" },
      { name: "slug", type: "varchar", length: "60" },
      { name: "location", type: "varchar", length: "240", isNullable: true },
      { name: "status", type: "varchar", length: "20", default: "'active'" },
      { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ]}));
    await queryRunner.createForeignKey("sites", new TableForeignKey({
      columnNames: ["tenant_id"], referencedTableName: "tenants", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createIndex("sites", new TableIndex({
      name: "uq_sites_tenant_slug", columnNames: ["tenant_id", "slug"], isUnique: true
    }));
    await queryRunner.createIndex("sites", new TableIndex({
      name: "ix_sites_tenant_status", columnNames: ["tenant_id", "status"]
    }));

    await queryRunner.createTable(new Table({ name: "edge_connectors", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "tenant_id", type: "varchar", length: "36" },
      { name: "site_id", type: "varchar", length: "36" },
      { name: "name", type: "varchar", length: "120" },
      { name: "kind", type: "varchar", length: "32" },
      { name: "status", type: "varchar", length: "32", default: "'pending_enrollment'" },
      { name: "agent_version", type: "varchar", length: "40", isNullable: true },
      { name: "last_heartbeat_at", type: dateType, isNullable: true },
      { name: "enrolled_at", type: dateType, isNullable: true },
      { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ]}));
    await queryRunner.createForeignKey("edge_connectors", new TableForeignKey({
      columnNames: ["tenant_id"], referencedTableName: "tenants", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createForeignKey("edge_connectors", new TableForeignKey({
      columnNames: ["site_id"], referencedTableName: "sites", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createIndex("edge_connectors", new TableIndex({
      name: "ix_edge_connectors_tenant_site", columnNames: ["tenant_id", "site_id"]
    }));

    await queryRunner.createTable(new Table({ name: "connector_enrollment_tokens", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "tenant_id", type: "varchar", length: "36" },
      { name: "connector_id", type: "varchar", length: "36" },
      { name: "token_hash", type: "varchar", length: "64", isUnique: true },
      { name: "expires_at", type: dateType },
      { name: "consumed_at", type: dateType, isNullable: true },
      { name: "created_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ]}));
    await queryRunner.createForeignKey("connector_enrollment_tokens", new TableForeignKey({
      columnNames: ["tenant_id"], referencedTableName: "tenants", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createForeignKey("connector_enrollment_tokens", new TableForeignKey({
      columnNames: ["connector_id"], referencedTableName: "edge_connectors", referencedColumnNames: ["id"], onDelete: "CASCADE"
    }));
    await queryRunner.createIndex("connector_enrollment_tokens", new TableIndex({
      name: "ix_connector_enrollment_tokens_connector", columnNames: ["connector_id"]
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("connector_enrollment_tokens", true);
    await queryRunner.dropTable("edge_connectors", true);
    await queryRunner.dropTable("sites", true);
  }
}
