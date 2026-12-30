import { SetMetadata, createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { MembershipRole } from "../database/entities";

export const IS_PUBLIC_KEY = "mnm:is-public";
export const ROLES_KEY = "mnm:roles";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: MembershipRole[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthenticatedUser {
  userId: string;
  tenantId: string;
  email: string;
  role: MembershipRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest().user
);
