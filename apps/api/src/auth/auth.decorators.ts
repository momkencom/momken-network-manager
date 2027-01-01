import { SetMetadata, createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { UserRole } from "../database/entities";

export const IS_PUBLIC_KEY = "mnm:is-public";
export const ROLES_KEY = "mnm:roles";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: UserRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest().user
);
