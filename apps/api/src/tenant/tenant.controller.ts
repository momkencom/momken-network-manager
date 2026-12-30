import { Controller, Get } from "@nestjs/common";
import { AuthenticatedUser, CurrentUser, Roles } from "../auth/auth.decorators";

@Controller("tenant")
export class TenantController {
  @Get("context")
  context(@CurrentUser() user: AuthenticatedUser) {
    return { tenantId: user.tenantId, userId: user.userId, email: user.email, role: user.role };
  }
  @Get("admin-check")
  @Roles("admin")
  adminCheck(@CurrentUser() user: AuthenticatedUser) {
    return { tenantId: user.tenantId, access: "admin" };
  }
}
