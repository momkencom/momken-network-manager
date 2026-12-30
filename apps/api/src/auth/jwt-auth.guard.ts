import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { InjectRepository } from "@nestjs/typeorm";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { Repository } from "typeorm";
import { Membership } from "../database/entities";
import { IS_PUBLIC_KEY, AuthenticatedUser } from "./auth.decorators";

interface AccessTokenPayload { sub: string; tenantId: string; email: string; }
type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    @InjectRepository(Membership) private readonly memberships: Repository<Membership>
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(), context.getClass()
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(authorization.slice(7));
      if (!payload.sub || !payload.tenantId || !payload.email) throw new UnauthorizedException();
      const membership = await this.memberships.findOne({
        where: { userId: payload.sub, tenantId: payload.tenantId, isActive: true },
        relations: { user: true, tenant: true }
      });
      if (!membership || membership.user.status !== "active" || membership.tenant.status !== "active") {
        throw new UnauthorizedException();
      }
      request.user = {
        userId: membership.userId, tenantId: membership.tenantId,
        email: membership.user.email, role: membership.role
      };
      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
  }
}
