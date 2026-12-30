import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity({ name: "tenants" })
export class Tenant {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ type: "varchar", length: 120 }) name!: string;
  @Column({ type: "varchar", length: 50, unique: true }) slug!: string;
  @Column({ type: "varchar", length: 20, default: "active" }) status!: "active" | "suspended";
  @CreateDateColumn({ name: "created_at", type: "timestamp" }) createdAt!: Date;
}
