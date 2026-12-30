import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateTelemetrySamples1767152600000 implements MigrationInterface {
  name = "CreateTelemetrySamples1767152600000";
  async up(q: QueryRunner): Promise<void> {
    const dateType = q.connection.options.type === "better-sqlite3" ? "datetime" : "timestamp";
    const numericType = q.connection.options.type === "better-sqlite3" ? "float" : "double precision";
    await q.createTable(new Table({ name: "telemetry_samples", columns: [
      { name: "id", type: "varchar", length: "36", isPrimary: true },
      { name: "tenant_id", type: "varchar", length: "36" },
      { name: "connector_id", type: "varchar", length: "36" },
      { name: "device_id", type: "varchar", length: "36" },
      { name: "sequence", type: "varchar", length: "36" },
      { name: "metric_name", type: "varchar", length: "64" },
      { name: "metric_kind", type: "varchar", length: "16" },
      { name: "value", type: numericType },
      { name: "unit", type: "varchar", length: "24" },
      { name: "labels_json", type: "text", default: "'{}'" },
      { name: "observed_at", type: dateType },
      { name: "received_at", type: dateType, default: "CURRENT_TIMESTAMP" }
    ] }));
    await q.createForeignKey("telemetry_samples", new TableForeignKey({ columnNames: ["tenant_id"], referencedTableName: "tenants", referencedColumnNames: ["id"], onDelete: "CASCADE" }));
    await q.createForeignKey("telemetry_samples", new TableForeignKey({ columnNames: ["connector_id"], referencedTableName: "edge_connectors", referencedColumnNames: ["id"], onDelete: "CASCADE" }));
    await q.createForeignKey("telemetry_samples", new TableForeignKey({ columnNames: ["device_id"], referencedTableName: "network_devices", referencedColumnNames: ["id"], onDelete: "CASCADE" }));
    await q.createIndex("telemetry_samples", new TableIndex({ name: "uq_telemetry_stream_sequence_metric", columnNames: ["connector_id", "device_id", "sequence", "metric_name"], isUnique: true }));
    await q.createIndex("telemetry_samples", new TableIndex({ name: "ix_telemetry_device_observed", columnNames: ["tenant_id", "device_id", "observed_at"] }));
  }
  async down(q: QueryRunner): Promise<void> { await q.dropTable("telemetry_samples", true); }
}
