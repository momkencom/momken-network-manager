import { NotFoundException } from "@nestjs/common";
import { DevicesService } from "./devices.service";
describe("DevicesService",()=>{
 const user={tenantId:"tenant-a",userId:"user-a",email:"a@example.com",role:"admin" as const};
 let devices:any,sites:any,connectors:any,audit:any,service:DevicesService;
 beforeEach(()=>{
  devices={find:jest.fn(),create:jest.fn(v=>v),save:jest.fn(async v=>v)};
  sites={findOneBy:jest.fn()};connectors={findOneBy:jest.fn()};
  audit={create:jest.fn(v=>v),save:jest.fn(async v=>v)};
  service=new DevicesService(devices,sites,connectors,audit);
 });
 it("scopes inventory reads to the authenticated tenant and optional site",async()=>{
  devices.find.mockResolvedValue([]);await service.list(user,"site-a");
  expect(devices.find).toHaveBeenCalledWith(expect.objectContaining({where:{tenantId:"tenant-a",siteId:"site-a"},order:{createdAt:"DESC"}}));
 });
 it("does not select credential fields",async()=>{
  devices.find.mockResolvedValue([]);await service.list(user);
  const fields=devices.find.mock.calls[0][0].select;
  expect(fields).not.toContain("snmpCommunity");expect(fields).not.toContain("password");
  expect(fields).toContain("status");expect(fields).toContain("lastSeenAt");
 });
 it("rejects a site belonging to another tenant",async()=>{
  sites.findOneBy.mockResolvedValue(null);
  await expect(service.create(user,{name:"Roof AP",siteId:"foreign-site",vendor:"mikrotik",managementProtocol:"manual"})).rejects.toBeInstanceOf(NotFoundException);
 });
 it("requires connector tenant, site and active status to match",async()=>{
  sites.findOneBy.mockResolvedValue({id:"site-a"});connectors.findOneBy.mockResolvedValue(null);
  await expect(service.create(user,{name:"Roof AP",siteId:"site-a",connectorId:"foreign",vendor:"mikrotik",managementProtocol:"routeros_api"})).rejects.toBeInstanceOf(NotFoundException);
  expect(connectors.findOneBy).toHaveBeenCalledWith({id:"foreign",tenantId:"tenant-a",siteId:"site-a",status:"active"});
 });
 it("starts devices unknown until real monitoring observations exist",async()=>{
  sites.findOneBy.mockResolvedValue({id:"site-a"});
  const d=await service.create(user,{name:"Roof AP",siteId:"site-a",vendor:"ubiquiti",managementProtocol:"manual"});
  expect(d.status).toBe("unknown");expect(d.lastSeenAt).toBeNull();expect(d.tenantId).toBe("tenant-a");
  expect(audit.save).toHaveBeenCalledWith(expect.objectContaining({action:"device.created"}));
 });
});