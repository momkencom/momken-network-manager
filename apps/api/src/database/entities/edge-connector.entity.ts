import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

const DATE_COLUMN_TYPE: "timestamp" | "datetime" = process.env.DB_TYPE === "postgres" || process.env.DB_TYPE === "mysql" || process.env.DB_TYPE === "mariadb" || (process.env.NODE_ENV === "production" && !process.env.DB_TYPE) ? "timestamp" : "datetime";

export type ConnectorKind = "linux_go" | "mikrotik_routeros";
export type ConnectorStatus = "pending_enrollment" | "awaiting_certificate" | "certificate_issued" | "active" | "offline" | "expired" | "revoked";

@Entity({ name: "edge_connectors" })
@Index("ix_edge_connectors_tenant_site", ["tenantId", "siteId"])
@Index("ix_edge_connectors_user_site", ["userId", "siteId"])
export class EdgeConnector {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36 }) userId!: string;
  @Column({ name: "site_id", type: "varchar", length: 36 }) siteId!: string;
  @Column({ type: "varchar", length: 120 }) name!: string;
  @Column({ type: "varchar", length: 32 }) kind!: ConnectorKind;
  @Column({ type: "varchar", length: 32, default: "pending_enrollment" }) status!: ConnectorStatus;
  @Column({ name: "agent_version", type: "varchar", length: 40, nullable: true }) agentVersion!: string | null;
  @Column({ name: "last_heartbeat_at", type: DATE_COLUMN_TYPE, nullable: true }) lastHeartbeatAt!: Date | null;
  @Column({ name: "enrolled_at", type: DATE_COLUMN_TYPE, nullable: true }) enrolledAt!: Date | null;
  @Column({ name: "certificate_serial_number", type: "varchar", length: 128, nullable: true }) certificateSerialNumber!: string | null;
  @Column({ name: "certificate_expires_at", type: DATE_COLUMN_TYPE, nullable: true }) certificateExpiresAt!: Date | null;
  @Column({ name: "certificate_issued_at", type: DATE_COLUMN_TYPE, nullable: true }) certificateIssuedAt!: Date | null;
  @Column({ name: "certificate_revocation_status", type: "varchar", length: 16, nullable: true }) certificateRevocationStatus!: "pending" | "revoked" | null;
  @CreateDateColumn({ name: "created_at", type: DATE_COLUMN_TYPE }) createdAt!: Date;
}
