import dataSource from "./data-source";

async function revertMigration(): Promise<void> {
  try {
    await dataSource.initialize();
    await dataSource.undoLastMigration();
    process.stdout.write("Reverted the latest migration.\n");
  } catch (error) {
    process.stderr.write(`Migration rollback failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}

void revertMigration();
