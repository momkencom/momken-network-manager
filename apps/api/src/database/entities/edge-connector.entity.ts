import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

export type ConnectorKind = "linux_go" | "mikrotik_routeros";
export type ConnectorStatus = "pending_enrollment" | "awaiting_certificate" | "active" | "revoked";

@Entity({ name: "edge_connectors" })
@Index("ix_edge_connectors_tenant_site", ["tenantId", "siteId"])
@Index("ix_edge_connectors_user_site", ["userId", "siteId"])
export class EdgeConnector {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36, nullable: true }) userId!: string | null;
  @Column({ name: "site_id", type: "varchar", length: 36 }) siteId!: string;
  @Column({ type: "varchar", length: 120 }) name!: string;
  @Column({ type: "varchar", length: 32 }) kind!: ConnectorKind;
  @Column({ type: "varchar", length: 32, default: "pending_enrollment" }) status!: ConnectorStatus;
  @Column({ name: "agent_version", type: "varchar", length: 40, nullable: true }) agentVersion!: string | null;
  @Column({ name: "last_heartbeat_at", type: "timestamp", nullable: true }) lastHeartbeatAt!: Date | null;
  @Column({ name: "enrolled_at", type: "timestamp", nullable: true }) enrolledAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamp" }) createdAt!: Date;
}
