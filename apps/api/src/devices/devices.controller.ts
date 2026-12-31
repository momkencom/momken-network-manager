import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { CurrentUser, Roles, type AuthenticatedUser } from "../auth/auth.decorators";
import { CreateDeviceDto } from "./devices.dto";
import { DevicesService } from "./devices.service";
@Controller("devices")
export class DevicesController {
 constructor(private readonly devices:DevicesService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser,@Query("siteId") siteId?:string){return this.devices.list(user,siteId);}
 @Post() @Roles("client_admin","operator") create(@CurrentUser() user:AuthenticatedUser,@Body() input:CreateDeviceDto){return this.devices.create(user,input);}
}