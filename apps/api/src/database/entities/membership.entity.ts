import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from "typeorm";
import { Tenant } from "./tenant.entity";
import { User } from "./user.entity";

export type MembershipRole = "admin" | "operator" | "viewer";

@Entity({ name: "memberships" })
@Unique("uq_memberships_tenant_user", ["tenantId", "userId"])
export class Membership {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36 }) tenantId!: string;
  @Column({ name: "user_id", type: "varchar", length: 36 }) userId!: string;
  @Column({ type: "varchar", length: 20, default: "viewer" }) role!: MembershipRole;
  @Column({ name: "is_active", type: "boolean", default: true }) isActive!: boolean;
  @ManyToOne(() => Tenant, { onDelete: "CASCADE" })
  @JoinColumn({ name: "tenant_id" }) tenant!: Tenant;
  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" }) user!: User;
}
