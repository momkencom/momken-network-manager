import { Controller, Get, Param, ParseIntPipe, Query } from "@nestjs/common";
import { CurrentUser, type AuthenticatedUser } from "../auth/auth.decorators";
import { TelemetryService } from "./telemetry.service";

@Controller("devices/:deviceId/telemetry")
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Get()
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Param("deviceId") deviceId: string,
    @Query("limit", new ParseIntPipe({ optional: true })) limit?: number
  ) {
    return this.telemetry.history(user, deviceId, limit ?? 100);
  }
}
