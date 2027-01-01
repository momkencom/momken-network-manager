import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { CurrentUser, Roles, type AuthenticatedUser } from "../auth/auth.decorators";
import { CreateDeviceDto, UpdateDeviceDto } from "./devices.dto";
import { DevicesService } from "./devices.service";
@Controller("devices")
export class DevicesController {
 constructor(private readonly devices:DevicesService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser,@Query("siteId") siteId?:string){return this.devices.list(user,siteId);}
 @Post() @Roles("client_admin","operator") create(@CurrentUser() user:AuthenticatedUser,@Body() input:CreateDeviceDto){return this.devices.create(user,input);}
 @Patch(":id") @Roles("client_admin","operator") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() input:UpdateDeviceDto){return this.devices.update(user,id,input);}
}
