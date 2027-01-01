import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConflictException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { EdgeService } from "./edge.service";

function createTestPki(): { csr: string; rootCaBase64: string } {
  const directory = mkdtempSync(join(tmpdir(), "mnm-edge-pki-"));
  try {
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", join(directory, "root.key"), "-out", join(directory, "root.crt"),
      "-days", "2", "-subj", "/CN=MNM Edge Test Root",
      "-addext", "basicConstraints=critical,CA:TRUE",
      "-addext", "keyUsage=critical,keyCertSign,cRLSign"], { stdio: "pipe" });
    execFileSync("openssl", ["req", "-newkey", "rsa:2048", "-nodes",
      "-keyout", join(directory, "connector.key"), "-out", join(directory, "request.csr"),
      "-subj", "/CN=test"], { stdio: "pipe" });
    const root = readFileSync(join(directory, "root.crt"), "utf8");
    return { csr: readFileSync(join(directory, "request.csr"), "utf8"), rootCaBase64: Buffer.from(root).toString("base64") };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("EdgeService user-owned enrollment lifecycle", () => {
  const userId = "user-1";
  const connectorId = "connector-1";
  const rawToken = "a".repeat(48);
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const user = { userId, email: "a@example.com", role: "client_admin" as const };
  let service: EdgeService;
  let sites: any;
  let connectors: any;
  let tokens: any;
  let audit: any;
  let dataSource: any;

  beforeEach(() => {
    sites = { findOneBy: jest.fn(), find: jest.fn(), create: jest.fn(x => x), save: jest.fn(async x => x) };
    connectors = { findOneBy: jest.fn(), find: jest.fn(), create: jest.fn(x => x), save: jest.fn(async x => x), createQueryBuilder: jest.fn(() => ({ update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 0 }) }) }) }) })) };
    tokens = {
      findOneBy: jest.fn(), create: jest.fn(x => x), save: jest.fn(async x => x),
      createQueryBuilder: jest.fn(() => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 1 }) }) }) })
      }))
    };
    audit = { create: jest.fn(x => x), save: jest.fn(async x => x) };
    dataSource = { transaction: jest.fn() };
    service = new EdgeService(dataSource, sites, connectors, tokens, audit);
  });

  it("creates a site owned by the authenticated user", async () => {
    sites.findOneBy.mockResolvedValue(null);
    const site = await service.createSite(user, { name: "Branch A", slug: "BRANCH-A" });
    expect(site.slug).toBe("branch-a");
    expect(site.userId).toBe(userId);
    expect(site.tenantId).toBeNull();
    expect(sites.findOneBy).toHaveBeenCalledWith({ userId, slug: "branch-a" });
    expect(audit.save).toHaveBeenCalledWith(expect.objectContaining({
      action: "site.created", userId, tenantId: null
    }));
  });

  it("updates site details only within the authenticated account", async () => {
    const site = { id: "site-a", userId, name: "Old", slug: "old", location: null, status: "active" };
    sites.findOneBy.mockImplementation(async (where: any) => {
      if (where.id === "site-a" && where.userId === userId) return site;
      return null;
    });
    const updated = await service.updateSite(user, "site-a", { name: " Branch B ", slug: "BRANCH-B", location: " Sana'a " });
    expect(updated.name).toBe("Branch B");
    expect(updated.slug).toBe("branch-b");
    expect(updated.location).toBe("Sana'a");
    expect(audit.save).toHaveBeenCalledWith(expect.objectContaining({ action: "site.updated", userId }));
  });

  it("rejects edits to another user's site", async () => {
    sites.findOneBy.mockResolvedValue(null);
    await expect(service.updateSite(user, "foreign-site", { name: "Hijack" })).rejects.toBeInstanceOf(NotFoundException);
    expect(sites.save).not.toHaveBeenCalled();
  });

  it("rejects a site slug already used by another site in the same account", async () => {
    const site = { id: "site-a", userId, name: "A", slug: "a", location: null, status: "active" };
    sites.findOneBy.mockImplementation(async (where: any) => where.id === "site-a" ? site : { id: "site-b" });
    await expect(service.updateSite(user, "site-a", { slug: "site-b" })).rejects.toBeInstanceOf(ConflictException);
    expect(sites.save).not.toHaveBeenCalled();
  });

  it("reconciles expired certificates and stale heartbeats before listing connectors", async () => {
    connectors.find.mockResolvedValue([]);
    await service.listConnectors(user);
    expect(connectors.createQueryBuilder).toHaveBeenCalledTimes(2);
    expect(connectors.find).toHaveBeenCalledWith(expect.objectContaining({ where: { userId } }));
  });

  it("lists only connectors owned by the authenticated user", async () => {
    connectors.find.mockResolvedValue([]);
    await service.listConnectors(user);
    expect(connectors.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId }, order: { createdAt: "DESC" }
    }));
    expect(connectors.find.mock.calls[0][0].select).not.toContain("privateKey");
  });

  it("does not allow a connector to reference another user's site", async () => {
    sites.findOneBy.mockResolvedValue(null);
    await expect(service.createConnector(user, {
      name: "Edge A", siteId: "foreign-site", kind: "linux_go"
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(sites.findOneBy).toHaveBeenCalledWith({ id: "foreign-site", userId, status: "active" });
  });

  it("revokes an issued certificate through Vault and records completion", async () => {
    const previous = {
      address: process.env.MNM_VAULT_ADDR, token: process.env.MNM_VAULT_TOKEN,
      mount: process.env.MNM_VAULT_PKI_MOUNT
    };
    process.env.MNM_VAULT_ADDR = "https://vault.example.test";
    process.env.MNM_VAULT_TOKEN = "test-only-token";
    process.env.MNM_VAULT_PKI_MOUNT = "pki";
    const connector = {
      id: connectorId, userId, status: "active", certificateSerialNumber: "01ABCD",
      certificateRevocationStatus: null
    };
    connectors.findOneBy.mockResolvedValue(connector);
    const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true } as Response);
    try {
      const result = await service.revokeConnector(user, connectorId);
      expect(fetchSpy).toHaveBeenCalledWith("https://vault.example.test/v1/pki/revoke", expect.objectContaining({
        method: "POST", body: JSON.stringify({ serial_number: "01:ab:cd" })
      }));
      expect(result).toEqual({ id: connectorId, status: "revoked", certificateRevocationStatus: "revoked" });
    } finally {
      fetchSpy.mockRestore();
      if (previous.address) process.env.MNM_VAULT_ADDR = previous.address; else delete process.env.MNM_VAULT_ADDR;
      if (previous.token) process.env.MNM_VAULT_TOKEN = previous.token; else delete process.env.MNM_VAULT_TOKEN;
      if (previous.mount) process.env.MNM_VAULT_PKI_MOUNT = previous.mount; else delete process.env.MNM_VAULT_PKI_MOUNT;
    }
  });

  it("keeps Vault revocation pending when the authority is unavailable", async () => {
    const previous = { address: process.env.MNM_VAULT_ADDR, token: process.env.MNM_VAULT_TOKEN };
    process.env.MNM_VAULT_ADDR = "https://vault.example.test";
    process.env.MNM_VAULT_TOKEN = "test-only-token";
    const connector = {
      id: connectorId, userId, status: "active", certificateSerialNumber: "01ABCD",
      certificateRevocationStatus: null
    };
    connectors.findOneBy.mockResolvedValue(connector);
    const fetchSpy = jest.spyOn(global, "fetch").mockRejectedValue(new Error("Vault unavailable"));
    try {
      const result = await service.revokeConnector(user, connectorId);
      expect(result.certificateRevocationStatus).toBe("pending");
      expect(connector.status).toBe("revoked");
      fetchSpy.mockResolvedValueOnce({ ok: true } as Response);
      const retried = await service.revokeConnector(user, connectorId);
      expect(retried.certificateRevocationStatus).toBe("revoked");
    } finally {
      fetchSpy.mockRestore();
      if (previous.address) process.env.MNM_VAULT_ADDR = previous.address; else delete process.env.MNM_VAULT_ADDR;
      if (previous.token) process.env.MNM_VAULT_TOKEN = previous.token; else delete process.env.MNM_VAULT_TOKEN;
    }
  });

  it("rejects invalid and expired bootstrap tokens", async () => {
    tokens.findOneBy.mockResolvedValue(null);
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", tokenHash, connectorId, userId, consumedAt: null, expiresAt: new Date(0)
    });
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects already consumed tokens", async () => {
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", tokenHash, connectorId, userId, consumedAt: new Date(),
      expiresAt: new Date(Date.now() + 60000)
    });
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("atomically consumes a valid token and derives connector ownership from the token record", async () => {
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", tokenHash, connectorId, userId, consumedAt: null,
      expiresAt: new Date(Date.now() + 60000)
    });
    const connector = {
      id: connectorId, userId, tenantId: null, status: "pending_enrollment",
      agentVersion: null, enrolledAt: null
    };
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 1 }) }) }) })
      }),
      getRepository: (entity: any) => entity.name === "EdgeConnector"
        ? { findOneBy: async (where: any) => {
            expect(where).toEqual({ id: connectorId, userId });
            return connector;
          }, save: async (value: any) => value }
        : { create: (value: any) => value, save: async (value: any) => value }
    }));
    const result = await service.enroll({ bootstrapToken: rawToken, agentVersion: "1.2.3" });
    expect(result.status).toBe("awaiting_certificate");
    expect(result.nextStep).toBe("certificate_enrollment_required");
    expect(result.message).toContain("not yet trusted");
    expect(connector.agentVersion).toBe("1.2.3");
  });

  it("returns a short-lived certificate challenge after bootstrap enrollment", async () => {
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", tokenHash, connectorId, userId, consumedAt: null,
      expiresAt: new Date(Date.now() + 60000), certificateTokenHash: null,
      certificateTokenExpiresAt: null, certificateTokenConsumedAt: null
    });
    const connector = {
      id: connectorId, userId, tenantId: null, status: "pending_enrollment",
      agentVersion: null, enrolledAt: null
    };
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 1 }) }) }) })
      }),
      getRepository: (entity: any) => entity.name === "EdgeConnector"
        ? { findOneBy: async () => connector, save: async (value: any) => value }
        : { create: (value: any) => value, save: async (value: any) => value }
    }));
    const result = await service.enroll({ bootstrapToken: rawToken, agentVersion: "1.2.3" });
    expect(result.certificateToken).toEqual(expect.any(String));
    expect(result.certificateToken).toHaveLength(43);
    expect(result.certificateTokenExpiresInSeconds).toBe(600);
  });

  it("atomically claims the certificate challenge before contacting Vault", async () => {
    const previous = {
      address: process.env.MNM_VAULT_ADDR,
      token: process.env.MNM_VAULT_TOKEN,
      broker: process.env.MNM_MQTT_BROKER_URL,
      rootCa: process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64
    };
    process.env.MNM_VAULT_ADDR = "https://vault.example.test";
    process.env.MNM_VAULT_TOKEN = "test-only-token";
    process.env.MNM_MQTT_BROKER_URL = "mqtts://broker.example.test:8883";
    const testPki = createTestPki();
    process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = testPki.rootCaBase64;
    const challenge = {
      id: "token-1", userId, connectorId, certificateTokenHash: createHash("sha256").update("b".repeat(48)).digest("hex"),
      certificateTokenConsumedAt: null, certificateTokenExpiresAt: new Date(Date.now() + 60000)
    };
    tokens.findOneBy.mockResolvedValue(challenge);
    connectors.findOneBy.mockResolvedValue({ id: connectorId, userId, status: "awaiting_certificate" });
    const order: string[] = [];
    dataSource.transaction.mockImplementation(async (callback: any) => {
      order.push("claim");
      return callback({
        createQueryBuilder: () => ({
          update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 1 }) }) }) })
        })
      });
    });
    const fetchSpy = jest.spyOn(global, "fetch").mockImplementation(async () => {
      order.push("vault");
      throw new Error("Vault unavailable");
    });
    try {
      await expect(service.issueConnectorCertificate({
        certificateToken: "b".repeat(48),
        csr: testPki.csr
      })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(order).toEqual(["claim", "vault"]);
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
      if (previous.address) process.env.MNM_VAULT_ADDR = previous.address; else delete process.env.MNM_VAULT_ADDR;
      if (previous.token) process.env.MNM_VAULT_TOKEN = previous.token; else delete process.env.MNM_VAULT_TOKEN;
      if (previous.broker) process.env.MNM_MQTT_BROKER_URL = previous.broker; else delete process.env.MNM_MQTT_BROKER_URL;
      if (previous.rootCa) process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = previous.rootCa; else delete process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64;
    }
  });

  it("allows only one concurrent certificate request to reach Vault", async () => {
    const previous = {
      address: process.env.MNM_VAULT_ADDR,
      token: process.env.MNM_VAULT_TOKEN,
      broker: process.env.MNM_MQTT_BROKER_URL,
      rootCa: process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64
    };
    process.env.MNM_VAULT_ADDR = "https://vault.example.test";
    process.env.MNM_VAULT_TOKEN = "test-only-token";
    process.env.MNM_MQTT_BROKER_URL = "mqtts://broker.example.test:8883";
    const testPki = createTestPki();
    process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = testPki.rootCaBase64;
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", userId, connectorId,
      certificateTokenHash: createHash("sha256").update("b".repeat(48)).digest("hex"),
      certificateTokenConsumedAt: null,
      certificateTokenExpiresAt: new Date(Date.now() + 60000)
    });
    connectors.findOneBy.mockResolvedValue({ id: connectorId, userId, status: "awaiting_certificate" });
    let claims = 0;
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: ++claims === 1 ? 1 : 0 }) }) }) })
      })
    }));
    const fetchSpy = jest.spyOn(global, "fetch").mockRejectedValue(new Error("Vault unavailable"));
    try {
      const results = await Promise.allSettled([
        service.issueConnectorCertificate({ certificateToken: "b".repeat(48), csr: testPki.csr }),
        service.issueConnectorCertificate({ certificateToken: "b".repeat(48), csr: testPki.csr })
      ]);
      expect(claims).toBe(2);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(results.filter(result => result.status === "rejected")).toHaveLength(2);
      expect(results.some(result => result.status === "rejected" && result.reason instanceof UnauthorizedException)).toBe(true);
    } finally {
      fetchSpy.mockRestore();
      if (previous.address) process.env.MNM_VAULT_ADDR = previous.address; else delete process.env.MNM_VAULT_ADDR;
      if (previous.token) process.env.MNM_VAULT_TOKEN = previous.token; else delete process.env.MNM_VAULT_TOKEN;
      if (previous.broker) process.env.MNM_MQTT_BROKER_URL = previous.broker; else delete process.env.MNM_MQTT_BROKER_URL;
      if (previous.rootCa) process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = previous.rootCa; else delete process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64;
    }
  });

  it("rejects a replayed certificate challenge before calling Vault", async () => {
    const previous = {
      address: process.env.MNM_VAULT_ADDR,
      token: process.env.MNM_VAULT_TOKEN,
      broker: process.env.MNM_MQTT_BROKER_URL,
      rootCa: process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64
    };
    process.env.MNM_VAULT_ADDR = "https://vault.example.test";
    process.env.MNM_VAULT_TOKEN = "test-only-token";
    process.env.MNM_MQTT_BROKER_URL = "mqtts://broker.example.test:8883";
    const testPki = createTestPki();
    process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = testPki.rootCaBase64;
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", userId, connectorId, certificateTokenConsumedAt: null,
      certificateTokenExpiresAt: new Date(Date.now() + 60000)
    });
    connectors.findOneBy.mockResolvedValue({ id: connectorId, userId, status: "awaiting_certificate" });
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 0 }) }) }) })
      })
    }));
    const fetchSpy = jest.spyOn(global, "fetch");
    try {
      await expect(service.issueConnectorCertificate({
        certificateToken: "b".repeat(48),
        csr: testPki.csr
      })).rejects.toBeInstanceOf(UnauthorizedException);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      if (previous.address) process.env.MNM_VAULT_ADDR = previous.address; else delete process.env.MNM_VAULT_ADDR;
      if (previous.token) process.env.MNM_VAULT_TOKEN = previous.token; else delete process.env.MNM_VAULT_TOKEN;
      if (previous.broker) process.env.MNM_MQTT_BROKER_URL = previous.broker; else delete process.env.MNM_MQTT_BROKER_URL;
      if (previous.rootCa) process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = previous.rootCa; else delete process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64;
    }
  });

  it("reissues a certificate challenge only for an owned connector awaiting its first certificate", async () => {
    connectors.findOneBy.mockResolvedValue({ id: connectorId, userId, status: "awaiting_certificate" });
    const token = {
      id: "token-1", connectorId, userId, consumedAt: new Date(),
      certificateTokenHash: null as string | null,
      certificateTokenExpiresAt: null as Date | null,
      certificateTokenConsumedAt: new Date(Date.now() - 31_000)
    };
    tokens.findOneBy.mockResolvedValue(token);
    const result = await service.reissueCertificateChallenge(user, connectorId);
    expect(result.connectorId).toBe(connectorId);
    expect(result.certificateToken).toHaveLength(43);
    expect(result.certificateTokenExpiresInSeconds).toBe(600);
    expect(token.certificateTokenHash).toEqual(expect.any(String));
    expect(token.certificateTokenConsumedAt).toBeNull();
    expect(tokens.save).toHaveBeenCalledWith(token);
  });

  it("rejects an invalid certificate enrollment token before contacting the CA", async () => {
    tokens.findOneBy.mockResolvedValue(null);
    await expect(service.issueConnectorCertificate({
      certificateToken: "b".repeat(48),
      csr: testPki.csr
    })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("fails closed when Vault PKI or the MQTT broker is not configured", async () => {
    const previous = {
      address: process.env.MNM_VAULT_ADDR,
      token: process.env.MNM_VAULT_TOKEN,
      broker: process.env.MNM_MQTT_BROKER_URL,
      rootCa: process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64
    };
    delete process.env.MNM_VAULT_ADDR;
    delete process.env.MNM_VAULT_TOKEN;
    delete process.env.MNM_MQTT_BROKER_URL;
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", tokenHash, connectorId, userId, consumedAt: new Date(),
      certificateTokenConsumedAt: null,
      certificateTokenExpiresAt: new Date(Date.now() + 60000)
    });
    connectors.findOneBy.mockResolvedValue({ id: connectorId, userId, status: "awaiting_certificate" });
    try {
      await expect(service.issueConnectorCertificate({
        certificateToken: "c".repeat(48),
        csr: testPki.csr
      })).rejects.toBeInstanceOf(ServiceUnavailableException);
    } finally {
      if (previous.address) process.env.MNM_VAULT_ADDR = previous.address; else delete process.env.MNM_VAULT_ADDR;
      if (previous.token) process.env.MNM_VAULT_TOKEN = previous.token; else delete process.env.MNM_VAULT_TOKEN;
      if (previous.broker) process.env.MNM_MQTT_BROKER_URL = previous.broker; else delete process.env.MNM_MQTT_BROKER_URL;
      if (previous.rootCa) process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64 = previous.rootCa; else delete process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64;
    }
  });

  it("rejects a concurrent replay when the atomic token claim affects no row", async () => {
    tokens.findOneBy.mockResolvedValue({
      id: "token-1", tokenHash, connectorId, userId, consumedAt: null,
      expiresAt: new Date(Date.now() + 60000)
    });
    dataSource.transaction.mockImplementation(async (callback: any) => callback({
      createQueryBuilder: () => ({
        update: () => ({ set: () => ({ where: () => ({ execute: async () => ({ affected: 0 }) }) }) })
      })
    }));
    await expect(service.enroll({ bootstrapToken: rawToken })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
