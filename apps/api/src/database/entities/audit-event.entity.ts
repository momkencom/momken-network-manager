import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity({ name: "audit_events" })
export class AuditEvent {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36, nullable: true }) userId!: string | null;
  @Column({ name: "actor_user_id", type: "varchar", length: 36, nullable: true }) actorUserId!: string | null;
  @Column({ type: "varchar", length: 80 }) action!: string;
  @Column({ name: "ip_address", type: "varchar", length: 64, nullable: true }) ipAddress!: string | null;
  @CreateDateColumn({ name: "created_at", type: "timestamp" }) createdAt!: Date;
}
