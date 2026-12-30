import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { EdgeConnector, NetworkDevice, TelemetrySample } from "../database/entities";
import { TelemetryController } from "./telemetry.controller";
import { TelemetryIngestionService } from "./telemetry-ingestion.service";
import { TelemetryService } from "./telemetry.service";

@Module({
  imports: [TypeOrmModule.forFeature([EdgeConnector, NetworkDevice, TelemetrySample])],
  controllers: [TelemetryController],
  providers: [TelemetryService, TelemetryIngestionService],
  exports: [TelemetryService]
})
export class TelemetryModule {}
