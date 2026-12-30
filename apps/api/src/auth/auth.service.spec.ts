import { ConflictException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { DataSource } from "typeorm";
import { AuditEvent, Membership, Tenant, User } from "../database/entities";
import { AuthService } from "./auth.service";
import { PasswordService } from "./password.service";

const databaseUrl = process.env.DATABASE_URL ?? "";
const authSuite = databaseUrl ? describe : describe.skip;

authSuite("AuthService PostgreSQL integration", () => {
  let dataSource: DataSource;
  let auth: AuthService;
  let passwords: PasswordService;
  let jwt: JwtService;

  beforeEach(async () => {
    const adminDataSource = new DataSource({ type: "postgres", url: databaseUrl });
    await adminDataSource.initialize();
    try {
      await adminDataSource.query("DROP SCHEMA IF EXISTS mnm_auth_test CASCADE");
      await adminDataSource.query("CREATE SCHEMA mnm_auth_test");
    } finally {
      await adminDataSource.destroy();
    }

    dataSource = new DataSource({
      type: "postgres",
      url: databaseUrl,
      schema: "mnm_auth_test",
      entities: [Tenant, User, Membership, AuditEvent],
      synchronize: true,
      dropSchema: true
    });
    await dataSource.initialize();
    passwords = new PasswordService();
    jwt = new JwtService({ secret: "test-secret-that-is-longer-than-thirty-two-characters" });
    auth = new AuthService(dataSource, passwords, jwt);
  });

  afterEach(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  it("registers a tenant, creates its first admin and issues a verifiable access token", async () => {
    const result = await auth.register({
      organizationName: "Sanaa Wireless",
      tenantSlug: "sanaa-wireless",
      email: " ADMIN@EXAMPLE.COM ",
      password: "a-strong-password-123"
    }, "127.0.0.1");

    expect(result.user).toMatchObject({ email: "admin@example.com", role: "admin" });
    expect(result.tenant.slug).toBe("sanaa-wireless");
    const payload = await jwt.verifyAsync(result.accessToken);
    expect(payload).toMatchObject({ sub: result.user.id, tenantId: result.tenant.id });

    const storedUser = await dataSource.getRepository(User).findOneByOrFail({ id: result.user.id });
    expect(storedUser.passwordHash).not.toBe("a-strong-password-123");
    expect(await passwords.verify(storedUser.passwordHash, "a-strong-password-123")).toBe(true);
    expect(await dataSource.getRepository(AuditEvent).countBy({ action: "tenant.registered" })).toBe(1);
  });

  it("logs in using a normalized email and the matching tenant slug", async () => {
    await auth.register({
      organizationName: "Sanaa Wireless",
      tenantSlug: "sanaa-wireless",
      email: "admin@example.com",
      password: "a-strong-password-123"
    }, null);
    const result = await auth.login({
      tenantSlug: "sanaa-wireless",
      email: "  ADMIN@EXAMPLE.COM ",
      password: "a-strong-password-123"
    }, null);
    expect(result.user).toMatchObject({ email: "admin@example.com", role: "admin" });
    expect(await dataSource.getRepository(AuditEvent).countBy({ action: "auth.login" })).toBe(1);
  });

  it("rejects login against a different tenant", async () => {
    await auth.register({
      organizationName: "Sanaa Wireless",
      tenantSlug: "sanaa-wireless",
      email: "admin@example.com",
      password: "a-strong-password-123"
    }, null);
    await expect(auth.login({
      tenantSlug: "other-wisp",
      email: "admin@example.com",
      password: "a-strong-password-123"
    }, null)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects duplicate tenant slugs without creating a second tenant", async () => {
    const input = {
      organizationName: "Sanaa Wireless",
      tenantSlug: "sanaa-wireless",
      email: "admin@example.com",
      password: "a-strong-password-123"
    };
    await auth.register(input, null);
    await expect(auth.register({ ...input, email: "other@example.com" }, null))
      .rejects.toBeInstanceOf(ConflictException);
    expect(await dataSource.getRepository(Tenant).count()).toBe(1);
  });
});
