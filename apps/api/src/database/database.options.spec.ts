import { databaseOptions } from "./database.options";

describe("databaseOptions", () => {
  const originalType = process.env.DB_TYPE;
  const originalUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalType === undefined) delete process.env.DB_TYPE;
    else process.env.DB_TYPE = originalType;
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it.each(["postgres", "mysql", "mariadb"])("selects the %s driver", (type) => {
    process.env.DB_TYPE = type;
    process.env.DATABASE_URL = "driver://test";
    expect(databaseOptions()).toMatchObject({ type, url: "driver://test", synchronize: false });
  });

  it("selects the better-sqlite3 driver", () => {
    process.env.DB_TYPE = "sqlite";
    delete process.env.DATABASE_URL;
    expect(databaseOptions()).toMatchObject({ type: "better-sqlite3", database: "./data/mnm.sqlite" });
  });

  it("rejects unknown database providers", () => {
    process.env.DB_TYPE = "oracle";
    expect(() => databaseOptions()).toThrow("Unsupported DB_TYPE: oracle");
  });
});
