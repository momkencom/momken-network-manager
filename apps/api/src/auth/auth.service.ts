import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { InjectDataSource } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";
import { AuditEvent, User } from "../database/entities";
import { ChangePasswordDto, CreateCustomerUserDto, LoginDto } from "./auth.dto";
import { AuthenticatedUser } from "./auth.decorators";
import { normalizeEmail } from "./auth.helpers";
import { PasswordService } from "./password.service";

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService
  ) {}

  async createCustomerUser(input: CreateCustomerUserDto, actor: AuthenticatedUser, ipAddress: string | null) {
    const email = normalizeEmail(input.email);
    const passwordHash = await this.passwords.hash(input.password);
    return this.dataSource.transaction(async manager => {
      const users = manager.getRepository(User);
      if (await users.findOneBy({ email })) throw new ConflictException("Email is already registered");
      const user = await users.save(users.create({
        id: randomUUID(), email, passwordHash, role: input.role ?? "client_admin", status: "active"
      }));
      await manager.getRepository(AuditEvent).save({
        id: randomUUID(), tenantId: null, userId: user.id, actorUserId: actor.userId,
        action: "user.customer_account_created", ipAddress
      });
      return { id: user.id, email: user.email, role: user.role, status: user.status, createdAt: user.createdAt };
    });
  }

  async listCustomerUsers() {
    const users = await this.dataSource.getRepository(User)
      .createQueryBuilder("user")
      .where("user.role <> :globalAdmin", { globalAdmin: "global_admin" })
      .orderBy("user.createdAt", "DESC")
      .getMany();
    return users.map(user => ({
      id: user.id, email: user.email, role: user.role,
      status: user.status, createdAt: user.createdAt
    }));
  }

  async updateCustomerUserStatus(
    userId: string,
    status: "active" | "disabled",
    actor: AuthenticatedUser,
    ipAddress: string | null
  ) {
    if (actor.userId === userId) throw new BadRequestException("You cannot change your own account status");
    return this.dataSource.transaction(async manager => {
      const users = manager.getRepository(User);
      const user = await users.findOneBy({ id: userId });
      if (!user || user.role === "global_admin") throw new NotFoundException("Customer account not found");
      user.status = status;
      await users.save(user);
      await manager.getRepository(AuditEvent).save({
        id: randomUUID(), tenantId: null, userId: user.id, actorUserId: actor.userId,
        action: status === "disabled" ? "user.customer_account_disabled" : "user.customer_account_enabled",
        ipAddress
      });
      return { id: user.id, email: user.email, role: user.role, status: user.status };
    });
  }

  async changePassword(userId: string, input: ChangePasswordDto, ipAddress: string | null) {
    const users = this.dataSource.getRepository(User);
    const user = await users.findOneBy({ id: userId, status: "active" });
    if (!user || !(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw new UnauthorizedException("Current password is incorrect");
    }
    user.passwordHash = await this.passwords.hash(input.newPassword);
    await this.dataSource.transaction(async manager => {
      await manager.getRepository(User).save(user);
      await manager.getRepository(AuditEvent).save({
        id: randomUUID(), tenantId: null, userId: user.id, actorUserId: user.id,
        action: "user.password_changed", ipAddress
      });
    });
    return { updated: true };
  }

  async login(input: LoginDto, ipAddress: string | null) {
    const email = normalizeEmail(input.email);
    const user = await this.dataSource.getRepository(User).findOneBy({ email });
    if (!user || user.status !== "active" || !(await this.passwords.verify(user.passwordHash, input.password))) {
      throw new UnauthorizedException("Invalid email or password");
    }
    await this.dataSource.getRepository(AuditEvent).save({
      id: randomUUID(), tenantId: null, userId: user.id, actorUserId: user.id,
      action: "auth.login", ipAddress
    });
    return this.issueAccessToken(user);
  }

  async me(userId: string) {
    const user = await this.dataSource.getRepository(User).findOneBy({ id: userId, status: "active" });
    if (!user) throw new UnauthorizedException("Account is not active");
    return { id: user.id, email: user.email, role: user.role, status: user.status, createdAt: user.createdAt };
  }

  private async issueAccessToken(user: User) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: Number(process.env.JWT_ACCESS_TOKEN_TTL ?? 900),
      user: { id: user.id, email: user.email, role: user.role }
    };
  }
}
