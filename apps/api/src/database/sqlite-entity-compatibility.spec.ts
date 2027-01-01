describe("SQLite entity metadata compatibility", () => {
  it("initializes all runtime entities with the default development database", async () => {
    const previousDbType = process.env.DB_TYPE;
    const previousSqlitePath = process.env.SQLITE_PATH;
    process.env.DB_TYPE = "sqlite";
    process.env.SQLITE_PATH = ":memory:";
    jest.resetModules();

    let dataSource: import("typeorm").DataSource | undefined;
    try {
      const [{ DataSource }, { databaseOptions }] = await Promise.all([
        import("typeorm"),
        import("./database.options")
      ]);
      dataSource = new DataSource(databaseOptions() as import("typeorm").DataSourceOptions);
      await dataSource.initialize();
      expect(dataSource.isInitialized).toBe(true);
    } finally {
      if (dataSource?.isInitialized) await dataSource.destroy();
      if (previousDbType === undefined) delete process.env.DB_TYPE;
      else process.env.DB_TYPE = previousDbType;
      if (previousSqlitePath === undefined) delete process.env.SQLITE_PATH;
      else process.env.SQLITE_PATH = previousSqlitePath;
    }
  });
});
