import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

export type UserRole = "global_admin" | "client_admin" | "operator" | "viewer";

@Entity({ name: "users" })
export class User {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ type: "varchar", length: 254, unique: true }) email!: string;
  @Column({ name: "password_hash", type: "varchar", length: 255 }) passwordHash!: string;
  @Column({ type: "varchar", length: 20, default: "viewer" }) role!: UserRole;
  @Column({ type: "varchar", length: 20, default: "active" }) status!: "active" | "disabled";
  @CreateDateColumn({ name: "created_at", type: "timestamp" }) createdAt!: Date;
}
