import "reflect-metadata";
import { config } from "dotenv";
import { DataSource } from "typeorm";
import { randomUUID } from "node:crypto";
import { databaseOptions } from "./database.options";
import { User } from "./entities";
import { PasswordService } from "../auth/password.service";

config({ path: process.env.ENV_FILE ?? "../../.env" });

async function seedGlobalAdmin(): Promise<void> {
  const emailInput = process.env.MNM_GLOBAL_ADMIN_EMAIL;
  const password = process.env.MNM_GLOBAL_ADMIN_PASSWORD;
  if (!emailInput || !password || password.length < 16) {
    throw new Error("Set MNM_GLOBAL_ADMIN_EMAIL and MNM_GLOBAL_ADMIN_PASSWORD (minimum 16 characters)");
  }
  const email = emailInput.trim().toLowerCase();
  const dataSource = new DataSource(databaseOptions() as any);
  try {
    await dataSource.initialize();
    const users = dataSource.getRepository(User);
    const existing = await users.findOneBy({ email });
    if (existing) {
      if (existing.role !== "global_admin") {
        throw new Error("The configured email already belongs to a non-Global Admin account; refusing privilege escalation");
      }
      process.stdout.write("Global Admin account already exists; no changes made.\n");
      return;
    }
    const passwordHash = await new PasswordService().hash(password);
    const admin = await users.save(users.create({
      id: randomUUID(),
      email,
      passwordHash,
      role: "global_admin",
      status: "active"
    }));
    process.stdout.write(`Created Global Admin account: ${admin.email} (${admin.id})\n`);
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}

void seedGlobalAdmin().catch(error => {
  process.stderr.write(`Global Admin bootstrap failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
