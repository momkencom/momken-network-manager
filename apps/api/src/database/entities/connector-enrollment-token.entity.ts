import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

@Entity({ name: "connector_enrollment_tokens" })
@Index("ix_connector_enrollment_tokens_connector", ["connectorId"])
@Index("ix_connector_enrollment_tokens_user", ["userId"])
export class ConnectorEnrollmentToken {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36, nullable: true }) userId!: string | null;
  @Column({ name: "connector_id", type: "varchar", length: 36 }) connectorId!: string;
  @Column({ name: "token_hash", type: "varchar", length: 64, unique: true }) tokenHash!: string;
  @Column({ name: "expires_at", type: "timestamp" }) expiresAt!: Date;
  @Column({ name: "consumed_at", type: "timestamp", nullable: true }) consumedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamp" }) createdAt!: Date;
}
