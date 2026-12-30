import dataSource from "./data-source";

async function runMigrations(): Promise<void> {
  try {
    await dataSource.initialize();
    const applied = await dataSource.runMigrations();
    for (const migration of applied) process.stdout.write(`Applied migration: ${migration.name}\n`);
    if (applied.length === 0) process.stdout.write("Database schema is already up to date.\n");
  } catch (error) {
    process.stderr.write(`Migration failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}

void runMigrations();
