import { NotFoundException } from "@nestjs/common";
import { DevicesService } from "./devices.service";

describe("DevicesService user ownership", () => {
  const user = { userId: "user-a", email: "a@example.com", role: "client_admin" as const };
  let devices: any, sites: any, connectors: any, audit: any, service: DevicesService;

  beforeEach(() => {
    devices = { find: jest.fn(), findOneBy: jest.fn(), create: jest.fn(value => value), save: jest.fn(async value => value) };
    sites = { findOneBy: jest.fn() };
    connectors = { findOneBy: jest.fn() };
    audit = { create: jest.fn(value => value), save: jest.fn(async value => value) };
    service = new DevicesService(devices, sites, connectors, audit);
  });

  it("scopes inventory reads to the authenticated user and optional site", async () => {
    devices.find.mockResolvedValue([]);
    await service.list(user, "site-a");
    expect(devices.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user-a", siteId: "site-a" }, order: { createdAt: "DESC" }
    }));
  });

  it("does not select credential fields", async () => {
    devices.find.mockResolvedValue([]);
    await service.list(user);
    const fields = devices.find.mock.calls[0][0].select;
    expect(fields).not.toContain("snmpCommunity");
    expect(fields).not.toContain("password");
    expect(fields).toContain("userId");
    expect(fields).toContain("status");
  });

  it("rejects a site belonging to another user", async () => {
    sites.findOneBy.mockResolvedValue(null);
    await expect(service.create(user, {
      name: "Roof AP", siteId: "foreign-site", vendor: "mikrotik", managementProtocol: "manual"
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(sites.findOneBy).toHaveBeenCalledWith({ id: "foreign-site", userId: "user-a", status: "active" });
  });

  it("requires connector ownership and site to match", async () => {
    sites.findOneBy.mockResolvedValue({ id: "site-a" });
    connectors.findOneBy.mockResolvedValue(null);
    await expect(service.create(user, {
      name: "Roof AP", siteId: "site-a", connectorId: "foreign",
      vendor: "mikrotik", managementProtocol: "routeros_api"
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(connectors.findOneBy).toHaveBeenCalledWith({
      id: "foreign", userId: "user-a", siteId: "site-a", status: "active"
    });
  });

  it("updates only editable metadata on a device owned by the authenticated user", async () => {
    const device = { id: "device-a", userId: "user-a", name: "Old name", model: null, firmwareVersion: null, managementProtocol: "manual", managementAddress: null };
    devices.findOneBy.mockResolvedValue(device);
    const updated = await service.update(user, "device-a", { name: " New name ", model: " AX3000 " });
    expect(devices.findOneBy).toHaveBeenCalledWith({ id: "device-a", userId: "user-a" });
    expect(updated.name).toBe("New name");
    expect(updated.model).toBe("AX3000");
    expect(audit.save).toHaveBeenCalledWith(expect.objectContaining({ action: "device.updated", userId: "user-a" }));
  });

  it("does not update a device owned by another user", async () => {
    devices.findOneBy.mockResolvedValue(null);
    await expect(service.update(user, "foreign-device", { name: "Hijack" })).rejects.toBeInstanceOf(NotFoundException);
    expect(devices.save).not.toHaveBeenCalled();
  });

  it("creates devices with direct user ownership and no tenant", async () => {
    sites.findOneBy.mockResolvedValue({ id: "site-a" });
    const device = await service.create(user, {
      name: "Roof AP", siteId: "site-a", vendor: "ubiquiti", managementProtocol: "manual"
    });
    expect(device.status).toBe("unknown");
    expect(device.lastSeenAt).toBeNull();
    expect(device.userId).toBe("user-a");
    expect(device.tenantId).toBeNull();
    expect(audit.save).toHaveBeenCalledWith(expect.objectContaining({
      action: "device.created", userId: "user-a", tenantId: null
    }));
  });
});
