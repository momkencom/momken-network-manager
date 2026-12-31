import { ConflictException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { DataSource } from "typeorm";
import { AuditEvent, User } from "../database/entities";
import { AuthService } from "./auth.service";
import { PasswordService } from "./password.service";

describe("AuthService user-owned accounts", () => {
  let dataSource: DataSource;
  let auth: AuthService;
  let passwords: PasswordService;
  let jwt: JwtService;

  beforeEach(async () => {
    dataSource = new DataSource({
      type: "better-sqlite3",
      database: ":memory:",
      entities: [User, AuditEvent],
      synchronize: true
    });
    await dataSource.initialize();
    passwords = new PasswordService();
    jwt = new JwtService({ secret: "test-secret-that-is-longer-than-thirty-two-characters" });
    auth = new AuthService(dataSource, passwords, jwt);
  });

  afterEach(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  it("authenticates by normalized email and issues only sub and role identity claims", async () => {
    const passwordHash = await passwords.hash("a-strong-password-123");
    const user = await dataSource.getRepository(User).save({
      id: "customer-1", email: "admin@example.com", passwordHash,
      role: "client_admin", status: "active"
    });

    const result = await auth.login({
      email: "  ADMIN@EXAMPLE.COM ",
      password: "a-strong-password-123"
    }, "127.0.0.1");

    expect(result.user).toEqual({ id: user.id, email: user.email, role: "client_admin" });
    const payload = await jwt.verifyAsync(result.accessToken);
    expect(payload).toMatchObject({ sub: user.id, role: "client_admin" });
    expect(payload).not.toHaveProperty("tenantId");
    expect(payload).not.toHaveProperty("clientId");
    expect(Object.keys(payload).filter(key => ["sub", "role", "tenantId", "clientId", "email"].includes(key)).sort())
      .toEqual(["role", "sub"]);
    expect(await dataSource.getRepository(AuditEvent).countBy({ action: "auth.login", userId: user.id }))
      .toBe(1);
  });

  it("rejects an incorrect password", async () => {
    await dataSource.getRepository(User).save({
      id: "customer-1", email: "admin@example.com",
      passwordHash: await passwords.hash("a-strong-password-123"),
      role: "client_admin", status: "active"
    });
    await expect(auth.login({ email: "admin@example.com", password: "wrong-password" }, null))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects disabled accounts", async () => {
    await dataSource.getRepository(User).save({
      id: "customer-1", email: "admin@example.com",
      passwordHash: await passwords.hash("a-strong-password-123"),
      role: "client_admin", status: "disabled"
    });
    await expect(auth.login({ email: "admin@example.com", password: "a-strong-password-123" }, null))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("allows Global Admin to provision a separate customer account and audits the actor", async () => {
    const actor = { userId: "global-1", email: "root@example.com", role: "global_admin" as const };
    const created = await auth.createCustomerUser({
      email: " NEW@EXAMPLE.COM ",
      password: "a-new-strong-password-123"
    }, actor, "127.0.0.1");

    expect(created).toMatchObject({
      email: "new@example.com", role: "client_admin", status: "active"
    });
    const stored = await dataSource.getRepository(User).findOneByOrFail({ id: created.id });
    expect(await passwords.verify(stored.passwordHash, "a-new-strong-password-123")).toBe(true);
    expect(await dataSource.getRepository(AuditEvent).findOneByOrFail({ action: "user.customer_account_created" }))
      .toMatchObject({ userId: created.id, actorUserId: actor.userId, tenantId: null });
  });

  it("rejects duplicate customer account email addresses", async () => {
    const actor = { userId: "global-1", email: "root@example.com", role: "global_admin" as const };
    const input = { email: "customer@example.com", password: "a-new-strong-password-123" };
    await auth.createCustomerUser(input, actor, null);
    await expect(auth.createCustomerUser(input, actor, null)).rejects.toBeInstanceOf(ConflictException);
    expect(await dataSource.getRepository(User).count()).toBe(1);
  });

  it("lists customer accounts without exposing Global Admin accounts", async () => {
    const users = dataSource.getRepository(User);
    await users.save([
      { id: "global-1", email: "root@example.com", passwordHash: "hash", role: "global_admin", status: "active" },
      { id: "customer-1", email: "customer@example.com", passwordHash: "hash", role: "client_admin", status: "active" }
    ]);
    await expect(auth.listCustomerUsers()).resolves.toEqual([
      expect.objectContaining({ id: "customer-1", email: "customer@example.com", role: "client_admin" })
    ]);
  });

  it("allows Global Admin to disable a customer and records the actor", async () => {
    await dataSource.getRepository(User).save({
      id: "customer-1", email: "customer@example.com", passwordHash: "hash",
      role: "client_admin", status: "active"
    });
    const actor = { userId: "global-1", email: "root@example.com", role: "global_admin" as const };
    await expect(auth.updateCustomerUserStatus("customer-1", "disabled", actor, "127.0.0.1"))
      .resolves.toMatchObject({ id: "customer-1", status: "disabled" });
    await expect(dataSource.getRepository(AuditEvent).findOneByOrFail({
      action: "user.customer_account_disabled"
    })).resolves.toMatchObject({ userId: "customer-1", actorUserId: "global-1" });
  });

  it("changes the authenticated user's password and writes an audit event", async () => {
    await dataSource.getRepository(User).save({
      id: "customer-1", email: "customer@example.com",
      passwordHash: await passwords.hash("old-password-123"),
      role: "client_admin", status: "active"
    });
    await expect(auth.changePassword("customer-1", {
      currentPassword: "old-password-123", newPassword: "new-password-456"
    }, "127.0.0.1")).resolves.toEqual({ updated: true });
    const user = await dataSource.getRepository(User).findOneByOrFail({ id: "customer-1" });
    expect(await passwords.verify(user.passwordHash, "new-password-456")).toBe(true);
    expect(await dataSource.getRepository(AuditEvent).findOneByOrFail({ action: "user.password_changed" }))
      .toMatchObject({ userId: "customer-1", actorUserId: "customer-1" });
  });

  it("rejects a password change when the current password is wrong", async () => {
    await dataSource.getRepository(User).save({
      id: "customer-1", email: "customer@example.com",
      passwordHash: await passwords.hash("old-password-123"),
      role: "client_admin", status: "active"
    });
    await expect(auth.changePassword("customer-1", {
      currentPassword: "wrong-password", newPassword: "new-password-456"
    }, null)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("returns the authenticated user's current role from the database", async () => {
    await dataSource.getRepository(User).save({
      id: "customer-1", email: "admin@example.com",
      passwordHash: await passwords.hash("a-strong-password-123"),
      role: "operator", status: "active"
    });
    await expect(auth.me("customer-1")).resolves.toMatchObject({
      id: "customer-1", role: "operator", status: "active"
    });
  });
});
