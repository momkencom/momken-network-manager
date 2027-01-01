import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

const DATE_COLUMN_TYPE: "timestamp" | "datetime" = process.env.DB_TYPE === "postgres" || process.env.DB_TYPE === "mysql" || process.env.DB_TYPE === "mariadb" || (process.env.NODE_ENV === "production" && !process.env.DB_TYPE) ? "timestamp" : "datetime";

@Entity({ name: "telemetry_samples" })
@Index("uq_telemetry_stream_sequence_metric", ["connectorId", "deviceId", "sequence", "metricName"], { unique: true })
@Index("ix_telemetry_device_observed", ["tenantId", "deviceId", "observedAt"])
@Index("ix_telemetry_user_device_observed", ["userId", "deviceId", "observedAt"])
export class TelemetrySample {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36 }) userId!: string;
  @Column({ name: "connector_id", type: "varchar", length: 36 }) connectorId!: string;
  @Column({ name: "device_id", type: "varchar", length: 36 }) deviceId!: string;
  @Column({ type: "varchar", length: 36 }) sequence!: string;
  @Column({ name: "metric_name", type: "varchar", length: 64 }) metricName!: string;
  @Column({ name: "metric_kind", type: "varchar", length: 16 }) metricKind!: "gauge" | "counter";
  @Column({ type: "float" }) value!: number;
  @Column({ type: "varchar", length: 24 }) unit!: string;
  @Column({ name: "labels_json", type: "text", default: "{}" }) labelsJson!: string;
  @Column({ name: "observed_at", type: DATE_COLUMN_TYPE }) observedAt!: Date;
  @CreateDateColumn({ name: "received_at", type: DATE_COLUMN_TYPE }) receivedAt!: Date;
}
