import { ConflictException, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { EdgeService } from "./edge.service";

describe("EdgeService enrollment lifecycle", () => {
  const tenantId = "tenant-1";
  const connectorId = "connector-1";
  const rawToken = "a".repeat(48);
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  let service: EdgeService;
  let sites: any;
  let connectors: any;
  let tokens: any;
  let audit: any;
  let dataSource: any;

  beforeEach(() => {
    sites = { findOneBy: jest.fn(), find: jest.fn(), create: jest.fn(x => x), save: jest.fn(async x => x) };
    connectors = { find: jest.fn(), findOneBy: jest.fn(), create: jest.fn(x => x), save: jest.fn(async x => x) };
    tokens = { findOneBy: jest.fn(), create: jest.fn(x => x), save: jest.fn(async x => x), createQueryBuilder: jest.fn() };
    audit = { create: jest.fn(x => x), save: jest.fn(async x => x) };
    dataSource = { transaction: jest.fn() };
    service = new EdgeService(dataSource, sites, connectors, tokens, audit, {
      issueConnectorCertificate: jest.fn()
    } as any);
  });

  it("lists only safe connector fields within the authenticated tenant and optional site", async () => {
    connectors.find.mockResolvedValue([{ id: connectorId, tenantId, siteId: "site-1", name: "Edge A", kind: "linux_go", status: "active" }]);
    const result = await service.listConnectors(
      { tenantId, userId: "user-1", email: "a@example.com", role: "viewer" },
      "site-1"
    );
    expect(connectors.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId, siteId: "site-1" },
      order: { createdAt: "DESC" },
      select: expect.arrayContaining(["id", "tenantId", "siteId", "name", "kind", "status"])
    }));
    const selectedFields = connectors.find.mock.calls[0][0].select;
    expect(selectedFields).not.toContain("certificateSerialNumber");
    expect(selectedFields).not.toContain("certificateExpiresAt");
    expect(result).toEqual([{ id: connectorId, tenantId, siteId: "site-1", name: "Edge A", kind: "linux_go", status: "active" }]);
  });

  it("creates a tenant-scoped site and audits it", async () => {
    sites.findOneBy.mockResolvedValue(null);
    const site = await service.createSite(
      { tenantId, userId: "user-1", email: "a@example.com", role: "admin" },
      { name: "Branch A", slug: "BRANCH-A" }
    );
    expect(site.slug).toBe("branch-a");
    expect(site.tenantId).toBe(tenantId);
    expect(audit.save).toHaveBeenCalledWith(expect.objectContaining({ action: "site.created" }));
  });

  it("does not allow a connector to reference another tenant's site", async () => {
    sites.findOneBy.mockResolvedValue(null);
    await expect(service.createConnector(
      { tenantId, userId: "user-1", email: "a@example.com", role: "admin" },
      { name: "Edge A", siteId: "foreign-site", kind: "linux_go" }
    )).rejects.toBeInstanceOf(NotFoundException);
  });

  it("rejects invalid and expired bootstrap tokens", async () => {
    tokens.findOneBy.mockResolvedValue(null);
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
    tokens.findOneBy.mockResolvedValue({ id: "token-1", tokenHash, connectorId, tenantId, consumedAt: null, expiresAt: new Date(0) });
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects already consumed tokens", async () => {
    tokens.findOneBy.mockResolvedValue({ id: "token-1", tokenHash, connectorId, tenantId, consumedAt: new Date(), expiresAt: new Date(Date.now() + 60000) });
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("atomically consumes a valid token and deliberately stops before trusting MQTT", async () => {
    tokens.findOneBy.mockResolvedValue({ id: "token-1", tokenHash, connectorId, tenantId, consumedAt: null, expiresAt: new Date(Date.now() + 60000) });
    const connector = { id: connectorId, tenantId, status: "pending_enrollment", agentVersion: null, enrolledAt: null };
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 1 }) }) }) })
      }),
      getRepository: (entity: any) => entity.name === "EdgeConnector"
        ? { findOneBy: async () => connector, save: async (value: any) => value }
        : { create: (value: any) => value, save: async (value: any) => value }
    }));
    const result = await service.enroll({ bootstrapToken: rawToken, agentVersion: "1.2.3" });
    expect(result.status).toBe("awaiting_certificate");
    expect(result.nextStep).toBe("certificate_enrollment_required");
    expect(result.message).toContain("not yet trusted");
    expect(connector.agentVersion).toBe("1.2.3");
  });

  it("rejects a concurrent replay when the atomic token claim affects no row", async () => {
    tokens.findOneBy.mockResolvedValue({ id: "token-1", tokenHash, connectorId, tenantId, consumedAt: null, expiresAt: new Date(Date.now() + 60000) });
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 0 }) }) }) })
      })
    }));
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
