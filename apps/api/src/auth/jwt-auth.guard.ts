import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { InjectRepository } from "@nestjs/typeorm";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { Repository } from "typeorm";
import { User } from "../database/entities";
import { IS_PUBLIC_KEY, AuthenticatedUser } from "./auth.decorators";

interface AccessTokenPayload { sub: string; role: "global_admin" | "client_admin" | "operator" | "viewer"; }
type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    @InjectRepository(User) private readonly users: Repository<User>
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(), context.getClass()
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) throw new UnauthorizedException();

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(authorization.slice(7));
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
    if (!payload.sub || !["global_admin", "client_admin", "operator", "viewer"].includes(payload.role)) {
      throw new UnauthorizedException("Invalid access token claims");
    }

    // The database is authoritative: role changes and disabled accounts take effect immediately.
    const user = await this.users.findOneBy({ id: payload.sub, status: "active" });
    if (!user) throw new UnauthorizedException("Account is disabled or no longer exists");
    request.user = { userId: user.id, email: user.email, role: user.role };
    return true;
  }
}
