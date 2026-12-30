import "reflect-metadata";
import { config } from "dotenv";
import { DataSource } from "typeorm";
import { databaseOptions } from "./database.options";

config({ path: process.env.ENV_FILE ?? "../../.env" });

export default new DataSource({
  ...databaseOptions(),
  migrations: [__dirname + "/migrations/[0-9]*.{ts,js}"],
  migrationsTableName: "mnm_migrations"
} as any);
