import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { Repository } from "typeorm";
import { AuditEvent, EdgeConnector, NetworkDevice, Site } from "../database/entities";
import type { AuthenticatedUser } from "../auth/auth.decorators";
import type { CreateDeviceDto, UpdateDeviceDto } from "./devices.dto";
@Injectable()
export class DevicesService {
 constructor(
  @InjectRepository(NetworkDevice) private readonly devices:Repository<NetworkDevice>,
  @InjectRepository(Site) private readonly sites:Repository<Site>,
  @InjectRepository(EdgeConnector) private readonly connectors:Repository<EdgeConnector>,
  @InjectRepository(AuditEvent) private readonly audit:Repository<AuditEvent>
 ){}
 list(user:AuthenticatedUser,siteId?:string){
  return this.devices.find({where:{userId:user.userId,...(siteId?{siteId}:{})},
   select:["id","userId","siteId","connectorId","name","vendor","model","firmwareVersion","managementProtocol","managementAddress","status","lastSeenAt","createdAt","updatedAt"],
   order:{createdAt:"DESC"}});
 }
 async create(user:AuthenticatedUser,input:CreateDeviceDto){
  const site=await this.sites.findOneBy({id:input.siteId,userId:user.userId,status:"active"});
  if(!site)throw new NotFoundException("Active site not found");
  if(input.connectorId){
   const connector=await this.connectors.findOneBy({id:input.connectorId,userId:user.userId,siteId:site.id,status:"active"});
   if(!connector)throw new NotFoundException("Active connector not found in this site");
  }
  const device=this.devices.create({id:randomUUID(),tenantId:null,userId:user.userId,siteId:site.id,connectorId:input.connectorId??null,
   name:input.name.trim(),vendor:input.vendor,model:input.model?.trim()||null,firmwareVersion:input.firmwareVersion?.trim()||null,
   managementProtocol:input.managementProtocol,managementAddress:input.managementAddress?.trim()||null,status:"unknown",lastSeenAt:null});
  const saved=await this.devices.save(device);
  await this.audit.save(this.audit.create({id:randomUUID(),tenantId:null,userId:user.userId,actorUserId:user.userId,action:"device.created",ipAddress:null}));
  return saved;
 }
 async update(user:AuthenticatedUser,id:string,input:UpdateDeviceDto){
  const device=await this.devices.findOneBy({id,userId:user.userId});
  if(!device)throw new NotFoundException("Device not found");
  if(input.name!==undefined)device.name=input.name.trim();
  if(input.model!==undefined)device.model=input.model?.trim()||null;
  if(input.firmwareVersion!==undefined)device.firmwareVersion=input.firmwareVersion?.trim()||null;
  if(input.managementProtocol!==undefined)device.managementProtocol=input.managementProtocol;
  if(input.managementAddress!==undefined)device.managementAddress=input.managementAddress?.trim()||null;
  const saved=await this.devices.save(device);
  await this.audit.save(this.audit.create({id:randomUUID(),tenantId:null,userId:user.userId,actorUserId:user.userId,action:"device.updated",ipAddress:null}));
  return saved;
 }

}
