import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { AuditEvent, ConnectorEnrollmentToken, EdgeConnector, Membership, NetworkDevice, Site, Tenant, User } from "./entities";

export function databaseOptions(): TypeOrmModuleOptions {
  const common = {
    entities: [Tenant, User, Membership, AuditEvent, Site, EdgeConnector, ConnectorEnrollmentToken, NetworkDevice],
    autoLoadEntities: true,
    synchronize: false,
    migrationsRun: false,
    logging: process.env.NODE_ENV !== "production"
  };
  const type = process.env.DB_TYPE ?? "postgres";
  const url = process.env.DATABASE_URL;
  switch (type) {
    case "postgres": return { ...common, type: "postgres", url } as TypeOrmModuleOptions;
    case "mysql": return { ...common, type: "mysql", url } as TypeOrmModuleOptions;
    case "mariadb": return { ...common, type: "mariadb", url } as TypeOrmModuleOptions;
    case "sqlite": return {
      ...common, type: "better-sqlite3",
      database: process.env.SQLITE_PATH ?? "./data/mnm.sqlite"
    } as TypeOrmModuleOptions;
    default: throw new Error(`Unsupported DB_TYPE: ${type}`);
  }
}
