import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, Public, Roles, type AuthenticatedUser } from "../auth/auth.decorators";
import { CreateConnectorDto, CreateSiteDto, EnrollConnectorDto, IssueConnectorCertificateDto, UpdateSiteDto } from "./edge.dto";
import { EdgeService } from "./edge.service";

@Controller()
export class EdgeController {
  constructor(private readonly edge: EdgeService) {}

  @Post("sites")
  @Roles("client_admin", "operator")
  createSite(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateSiteDto) {
    return this.edge.createSite(user, input);
  }

  @Patch("sites/:id")
  @Roles("client_admin", "operator")
  updateSite(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: UpdateSiteDto) {
    return this.edge.updateSite(user, id, input);
  }

  @Get("sites")
  listSites(@CurrentUser() user: AuthenticatedUser) {
    return this.edge.listSites(user);
  }

  @Get("edge/connectors")
  listConnectors(@CurrentUser() user: AuthenticatedUser) {
    return this.edge.listConnectors(user);
  }

  @Post("sites/connectors")
  @Roles("client_admin")
  createConnector(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateConnectorDto) {
    return this.edge.createConnector(user, input);
  }

  @Post("edge/enroll")
  @Public()
  enroll(@Body() input: EnrollConnectorDto) {
    return this.edge.enroll(input);
  }

  @Post("edge/certificates/enroll")
  @Public()
  issueCertificate(@Body() input: IssueConnectorCertificateDto) {
    return this.edge.issueConnectorCertificate(input);
  }

  @Post("edge/connectors/:id/certificate-challenge")
  @Roles("client_admin")
  reissueCertificateChallenge(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.edge.reissueCertificateChallenge(user, id);
  }

  @Post("edge/connectors/:id/revoke")
  @Roles("client_admin")
  revoke(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.edge.revokeConnector(user, id);
  }
}
