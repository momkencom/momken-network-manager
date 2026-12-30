import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditEvent, EdgeConnector, NetworkDevice, Site } from "../database/entities";
import { DevicesController } from "./devices.controller";
import { DevicesService } from "./devices.service";
@Module({imports:[TypeOrmModule.forFeature([NetworkDevice,Site,EdgeConnector,AuditEvent])],controllers:[DevicesController],providers:[DevicesService]})
export class DevicesModule {}