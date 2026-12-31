import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { CurrentUser, Public, Roles, type AuthenticatedUser } from "../auth/auth.decorators";
import { CreateConnectorDto, CreateSiteDto, EnrollConnectorDto } from "./edge.dto";
import { EdgeService } from "./edge.service";

@Controller()
export class EdgeController {
  constructor(private readonly edge: EdgeService) {}

  @Post("sites")
  @Roles("client_admin", "operator")
  createSite(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateSiteDto) {
    return this.edge.createSite(user, input);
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

  @Post("edge/connectors/:id/revoke")
  @Roles("client_admin")
  revoke(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.edge.revokeConnector(user, id);
  }
}
