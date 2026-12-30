import { databaseOptions } from "./database.options";

describe("databaseOptions", () => {
  const originalEnv = {
    DB_TYPE: process.env.DB_TYPE,
    DATABASE_URL: process.env.DATABASE_URL,
    SQLITE_PATH: process.env.SQLITE_PATH,
    NODE_ENV: process.env.NODE_ENV
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it.each(["postgres", "mysql", "mariadb"])("selects the %s driver", (type) => {
    process.env.DB_TYPE = type;
    process.env.DATABASE_URL = "driver://test";
    expect(databaseOptions()).toMatchObject({ type, url: "driver://test", synchronize: false });
  });

  it("defaults to file-backed SQLite outside production", () => {
    delete process.env.DB_TYPE;
    process.env.NODE_ENV = "development";
    delete process.env.SQLITE_PATH;
    expect(databaseOptions()).toMatchObject({
      type: "better-sqlite3",
      database: expect.stringMatching(/[\\/]data[\\/]mnm\.sqlite$/),
      synchronize: false
    });
  });

  it("defaults to PostgreSQL in production", () => {
    delete process.env.DB_TYPE;
    process.env.NODE_ENV = "production";
    process.env.DATABASE_URL = "postgres://production";
    expect(databaseOptions()).toMatchObject({ type: "postgres", url: "postgres://production" });
  });

  it("supports in-memory SQLite for isolated tests", () => {
    process.env.DB_TYPE = "sqlite";
    process.env.SQLITE_PATH = ":memory:";
    expect(databaseOptions()).toMatchObject({ type: "better-sqlite3", database: ":memory:" });
  });

  it("rejects unknown database providers", () => {
    process.env.DB_TYPE = "oracle";
    expect(() => databaseOptions()).toThrow("Unsupported DB_TYPE: oracle");
  });
});
