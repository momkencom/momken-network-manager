import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";

const DATE_COLUMN_TYPE: "timestamp" | "datetime" =
  process.env.DB_TYPE === "postgres" ||
  process.env.DB_TYPE === "mysql" ||
  process.env.DB_TYPE === "mariadb" ||
  (process.env.NODE_ENV === "production" && !process.env.DB_TYPE)
    ? "timestamp"
    : "datetime";

export const DEVICE_VENDORS = ["mikrotik", "ubiquiti", "tp_link", "totolink", "generic_snmp"] as const;
export type DeviceVendor = typeof DEVICE_VENDORS[number];
export const MANAGEMENT_PROTOCOLS = ["routeros_api", "snmp_v2c", "snmp_v3", "controller", "manual"] as const;
export type ManagementProtocol = typeof MANAGEMENT_PROTOCOLS[number];
export type DeviceStatus = "unknown" | "online" | "offline" | "degraded";

@Entity({ name: "network_devices" })
@Index("ix_network_devices_tenant_site", ["tenantId", "siteId"])
@Index("ix_network_devices_user_site", ["userId", "siteId"])
@Index("ix_network_devices_tenant_status", ["tenantId", "status"])
@Index("ix_network_devices_user_status", ["userId", "status"])
export class NetworkDevice {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ name: "tenant_id", type: "varchar", length: 36, nullable: true }) tenantId!: string | null;
  @Column({ name: "user_id", type: "varchar", length: 36 }) userId!: string;
  @Column({ name: "site_id", type: "varchar", length: 36 }) siteId!: string;
  @Column({ name: "connector_id", type: "varchar", length: 36, nullable: true }) connectorId!: string | null;
  @Column({ type: "varchar", length: 120 }) name!: string;
  @Column({ type: "varchar", length: 32 }) vendor!: DeviceVendor;
  @Column({ type: "varchar", length: 120, nullable: true }) model!: string | null;
  @Column({ name: "firmware_version", type: "varchar", length: 80, nullable: true }) firmwareVersion!: string | null;
  @Column({ name: "management_protocol", type: "varchar", length: 32 }) managementProtocol!: ManagementProtocol;
  @Column({ name: "management_address", type: "varchar", length: 255, nullable: true }) managementAddress!: string | null;
  @Column({ type: "varchar", length: 20, default: "unknown" }) status!: DeviceStatus;
  @Column({ name: "last_seen_at", type: DATE_COLUMN_TYPE, nullable: true }) lastSeenAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: DATE_COLUMN_TYPE }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: DATE_COLUMN_TYPE }) updatedAt!: Date;
}
