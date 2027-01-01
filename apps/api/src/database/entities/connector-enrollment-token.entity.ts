import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

const DATE_COLUMN_TYPE: "timestamp" | "datetime" = process.env.DB_TYPE === "postgres" || process.env.DB_TYPE === "mysql" || process.env.DB_TYPE === "mariadb" || (process.env.NODE_ENV === "production" && !process.env.DB_TYPE) ? "timestamp" : "datetime";

@Entity({ name: "connector_enrollment_tokens" })
@Index("ix_connector_enrollment_tokens_connector", ["connectorId"])
@Index("ix_connector_enrollment_tokens_user", ["userId"])
export class ConnectorEnrollmentToken {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36 }) userId!: string;
  @Column({ name: "connector_id", type: "varchar", length: 36 }) connectorId!: string;
  @Column({ name: "token_hash", type: "varchar", length: 64, unique: true }) tokenHash!: string;
  @Column({ name: "expires_at", type: DATE_COLUMN_TYPE }) expiresAt!: Date;
  @Column({ name: "consumed_at", type: DATE_COLUMN_TYPE, nullable: true }) consumedAt!: Date | null;
  @Column({ name: "certificate_token_hash", type: "varchar", length: 64, nullable: true, unique: true }) certificateTokenHash!: string | null;
  @Column({ name: "certificate_token_expires_at", type: DATE_COLUMN_TYPE, nullable: true }) certificateTokenExpiresAt!: Date | null;
  @Column({ name: "certificate_token_consumed_at", type: DATE_COLUMN_TYPE, nullable: true }) certificateTokenConsumedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: DATE_COLUMN_TYPE }) createdAt!: Date;
}
