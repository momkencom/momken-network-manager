import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "./auth/auth.module";
import { JwtAuthGuard } from "./auth/jwt-auth.guard";
import { RolesGuard } from "./auth/roles.guard";
import { AppController } from "./app.controller";
import { databaseOptions } from "./database/database.options";
import { EdgeModule } from "./edge/edge.module";
import { TenantModule } from "./tenant/tenant.module";
import { DevicesModule } from "./devices/devices.module";
import { TelemetryModule } from "./telemetry/telemetry.module";

@Module({
  imports: [TypeOrmModule.forRootAsync({ useFactory: databaseOptions }), AuthModule, TenantModule, EdgeModule, DevicesModule, TelemetryModule],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard }
  ]
})
export class AppModule {}
