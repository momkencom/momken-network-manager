import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

const DATE_COLUMN_TYPE: "timestamp" | "datetime" = process.env.DB_TYPE === "postgres" || process.env.DB_TYPE === "mysql" || process.env.DB_TYPE === "mariadb" || (process.env.NODE_ENV === "production" && !process.env.DB_TYPE) ? "timestamp" : "datetime";

export type SiteStatus = "active" | "suspended";

@Entity({ name: "sites" })
@Index("ix_sites_tenant_status", ["tenantId", "status"])
@Index("ix_sites_user_status", ["userId", "status"])
@Index("uq_sites_user_slug", ["userId", "slug"], { unique: true })
export class Site {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36 }) userId!: string;
  @Column({ type: "varchar", length: 120 }) name!: string;
  @Column({ type: "varchar", length: 60 }) slug!: string;
  @Column({ type: "varchar", length: 240, nullable: true }) location!: string | null;
  @Column({ type: "varchar", length: 20, default: "active" }) status!: SiteStatus;
  @CreateDateColumn({ name: "created_at", type: DATE_COLUMN_TYPE }) createdAt!: Date;
}
