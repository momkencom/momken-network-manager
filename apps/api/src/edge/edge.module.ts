import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditEvent, ConnectorEnrollmentToken, EdgeConnector, Site } from "../database/entities";
import { EdgeController } from "./edge.controller";
import { EdgeService } from "./edge.service";
import { CertificateAuthorityService } from "./certificate-authority.service";

@Module({
  imports: [TypeOrmModule.forFeature([Site, EdgeConnector, ConnectorEnrollmentToken, AuditEvent])],
  controllers: [EdgeController],
  providers: [EdgeService, CertificateAuthorityService]
})
export class EdgeModule {}
