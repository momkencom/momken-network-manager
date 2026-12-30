import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { InjectDataSource } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";
import { AuditEvent, Membership, Tenant, User } from "../database/entities";
import { LoginDto, RegisterDto } from "./auth.dto";
import { normalizeEmail } from "./auth.helpers";
import { PasswordService } from "./password.service";

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService
  ) {}

  async register(input: RegisterDto, ipAddress: string | null) {
    const email = normalizeEmail(input.email);
    const passwordHash = await this.passwords.hash(input.password);
    const created = await this.dataSource.transaction(async (manager) => {
      const tenants = manager.getRepository(Tenant);
      const users = manager.getRepository(User);
      const memberships = manager.getRepository(Membership);
      if (await tenants.findOneBy({ slug: input.tenantSlug })) {
        throw new ConflictException("Tenant slug is already registered");
      }
      if (await users.findOneBy({ email })) {
        throw new ConflictException("Email is already registered");
      }
      const tenant = await tenants.save(tenants.create({
        id: randomUUID(), name: input.organizationName.trim(), slug: input.tenantSlug, status: "active"
      }));
      const user = await users.save(users.create({
        id: randomUUID(), email, passwordHash, status: "active"
      }));
      const membership = await memberships.save(memberships.create({
        id: randomUUID(), tenantId: tenant.id, userId: user.id, role: "admin", isActive: true
      }));
      await manager.getRepository(AuditEvent).save({
        id: randomUUID(), tenantId: tenant.id, actorUserId: user.id,
        action: "tenant.registered", ipAddress
      });
      return { tenant, user, membership };
    });
    return this.issueAccessToken(created.user, created.tenant, created.membership.role);
  }

  async login(input: LoginDto, ipAddress: string | null) {
    const email = normalizeEmail(input.email);
    const user = await this.dataSource.getRepository(User).findOneBy({ email });
    if (!user || user.status !== "active" || !(await this.passwords.verify(user.passwordHash, input.password))) {
      throw new UnauthorizedException("Invalid tenant, email or password");
    }
    const membership = await this.dataSource.getRepository(Membership).findOne({
      where: { userId: user.id, isActive: true, tenant: { slug: input.tenantSlug } },
      relations: { tenant: true }
    });
    if (!membership || membership.tenant.status !== "active") {
      throw new UnauthorizedException("Invalid tenant, email or password");
    }
    await this.dataSource.getRepository(AuditEvent).save({
      id: randomUUID(), tenantId: membership.tenantId, actorUserId: user.id,
      action: "auth.login", ipAddress
    });
    return this.issueAccessToken(user, membership.tenant, membership.role);
  }

  private async issueAccessToken(user: User, tenant: Tenant, role: Membership["role"]) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, tenantId: tenant.id, email: user.email });
    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: Number(process.env.JWT_ACCESS_TOKEN_TTL ?? 900),
      user: { id: user.id, email: user.email, role },
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug }
    };
  }
}
