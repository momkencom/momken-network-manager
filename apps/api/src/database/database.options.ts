import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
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
  // SQLite is the zero-configuration developer default. Production remains
  // PostgreSQL by default; DB_TYPE always allows an explicit provider choice.
  const type = process.env.DB_TYPE ?? (process.env.NODE_ENV === "production" ? "postgres" : "sqlite");
  const url = process.env.DATABASE_URL;
  switch (type) {
    case "postgres": return { ...common, type: "postgres", url } as TypeOrmModuleOptions;
    case "mysql": return { ...common, type: "mysql", url } as TypeOrmModuleOptions;
    case "mariadb": return { ...common, type: "mariadb", url } as TypeOrmModuleOptions;
    case "sqlite": {
      const configuredPath = process.env.SQLITE_PATH ?? "./data/mnm.sqlite";
      const database = configuredPath === ":memory:" ? configuredPath : resolve(configuredPath);
      if (database !== ":memory:") mkdirSync(dirname(database), { recursive: true });
      return { ...common, type: "better-sqlite3", database } as TypeOrmModuleOptions;
    }
    default: throw new Error(`Unsupported DB_TYPE: ${type}`);
  }
}
