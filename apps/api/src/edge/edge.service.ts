import {
  ConflictException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { validateConnectorCsr, validateIssuedConnectorCertificate, validateTrustRootPem } from "./certificate-validation";
import { DataSource, Repository } from "typeorm";
import { AuditEvent, ConnectorEnrollmentToken, EdgeConnector, Site } from "../database/entities";
import type { AuthenticatedUser } from "../auth/auth.decorators";
import type { CreateConnectorDto, CreateSiteDto, EnrollConnectorDto, IssueConnectorCertificateDto, UpdateSiteDto } from "./edge.dto";

const hashToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

@Injectable()
export class EdgeService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Site) private readonly sites: Repository<Site>,
    @InjectRepository(EdgeConnector) private readonly connectors: Repository<EdgeConnector>,
    @InjectRepository(ConnectorEnrollmentToken) private readonly tokens: Repository<ConnectorEnrollmentToken>,
    @InjectRepository(AuditEvent) private readonly audit: Repository<AuditEvent>
  ) {}

  async createSite(user: AuthenticatedUser, input: CreateSiteDto) {
    const slug = input.slug.trim().toLowerCase();
    const existing = await this.sites.findOneBy({ userId: user.userId, slug });
    if (existing) throw new ConflictException("Site slug already exists");
    const site = this.sites.create({
      id: randomUUID(), tenantId: null, userId: user.userId, name: input.name.trim(), slug,
      location: input.location?.trim() || null, status: "active"
    });
    await this.sites.save(site);
    await this.writeAudit(user.userId, "site.created");
    return site;
  }

  async updateSite(user: AuthenticatedUser, siteId: string, input: UpdateSiteDto) {
    const site = await this.sites.findOneBy({ id: siteId, userId: user.userId });
    if (!site) throw new NotFoundException("Site not found");
    if (input.slug !== undefined) {
      const slug = input.slug.trim().toLowerCase();
      const duplicate = await this.sites.findOneBy({ userId: user.userId, slug });
      if (duplicate && duplicate.id !== site.id) throw new ConflictException("Site slug already exists");
      site.slug = slug;
    }
    if (input.name !== undefined) site.name = input.name.trim();
    if (input.location !== undefined) site.location = input.location?.trim() || null;
    if (input.status !== undefined) site.status = input.status;
    const saved = await this.sites.save(site);
    await this.writeAudit(user.userId, "site.updated");
    return saved;
  }

  listSites(user: AuthenticatedUser) {
    return this.sites.find({ where: { userId: user.userId }, order: { createdAt: "DESC" } });
  }

  async listConnectors(user: AuthenticatedUser) {
    const now = new Date();
    const timeoutSeconds = this.heartbeatTimeoutSeconds();
    const staleBefore = new Date(now.getTime() - timeoutSeconds * 1000);
    await this.connectors.createQueryBuilder().update(EdgeConnector).set({ status: "expired" })
      .where("user_id = :userId AND status IN (:...statuses) AND certificate_expires_at IS NOT NULL AND certificate_expires_at <= :now",
        { userId: user.userId, statuses: ["certificate_issued", "active", "offline"], now }).execute();
    await this.connectors.createQueryBuilder().update(EdgeConnector).set({ status: "offline" })
      .where("user_id = :userId AND status IN (:...statuses) AND COALESCE(last_heartbeat_at, certificate_issued_at) < :staleBefore AND (certificate_expires_at IS NULL OR certificate_expires_at > :now)",
        { userId: user.userId, statuses: ["active", "certificate_issued"], staleBefore, now }).execute();
    return this.connectors.find({
      where: { userId: user.userId },
      select: ["id", "userId", "siteId", "name", "kind", "status", "agentVersion", "lastHeartbeatAt", "enrolledAt", "certificateSerialNumber", "certificateIssuedAt", "certificateExpiresAt", "certificateRevocationStatus", "createdAt"],
      order: { createdAt: "DESC" }
    });
  }

  async createConnector(user: AuthenticatedUser, input: CreateConnectorDto) {
    const site = await this.sites.findOneBy({ id: input.siteId, userId: user.userId, status: "active" });
    if (!site) throw new NotFoundException("Active site not found");
    const connector = this.connectors.create({
      id: randomUUID(), tenantId: null, userId: user.userId, siteId: site.id,
      name: input.name.trim(), kind: input.kind, status: "pending_enrollment",
      agentVersion: null, lastHeartbeatAt: null, enrolledAt: null
    });
    await this.connectors.save(connector);
    const rawToken = randomBytes(32).toString("base64url");
    const ttlSeconds = this.enrollmentTtlSeconds();
    const enrollment = this.tokens.create({
      id: randomUUID(), tenantId: null, userId: user.userId, connectorId: connector.id,
      tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + ttlSeconds * 1000), consumedAt: null
    });
    await this.tokens.save(enrollment);
    await this.writeAudit(user.userId, "connector.created");
    return {
      connector: { id: connector.id, siteId: connector.siteId, name: connector.name, kind: connector.kind, status: connector.status },
      bootstrapToken: rawToken,
      expiresInSeconds: ttlSeconds
    };
  }

  async enroll(input: EnrollConnectorDto) {
    const tokenHash = hashToken(input.bootstrapToken);
    const token = await this.tokens.findOneBy({ tokenHash });
    if (!token || !token.userId || token.consumedAt || token.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException("Invalid, expired, or already used enrollment token");
    }

    const certificateToken = randomBytes(32).toString("base64url");
    const certificateTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const result = await this.dataSource.transaction(async manager => {
      const claim = await manager.createQueryBuilder()
        .update(ConnectorEnrollmentToken)
        .set({ consumedAt: new Date() })
        .where("id = :id AND consumed_at IS NULL AND expires_at > :now", { id: token.id, now: new Date() })
        .execute();
      if (claim.affected !== 1) throw new UnauthorizedException("Enrollment token has already been used");
      const connectors = manager.getRepository(EdgeConnector);
      const connector = await connectors.findOneBy({ id: token.connectorId, userId: token.userId });
      if (!connector || connector.status !== "pending_enrollment") {
        throw new ConflictException("Connector is not awaiting enrollment");
      }
      connector.status = "awaiting_certificate";
      connector.agentVersion = input.agentVersion?.trim() || null;
      connector.enrolledAt = new Date();
      await connectors.save(connector);
      token.certificateTokenHash = hashToken(certificateToken);
      token.certificateTokenExpiresAt = certificateTokenExpiresAt;
      token.certificateTokenConsumedAt = null;
      await manager.getRepository(ConnectorEnrollmentToken).save(token);
      await manager.getRepository(AuditEvent).save(manager.getRepository(AuditEvent).create({
        id: randomUUID(), tenantId: null, userId: token.userId, actorUserId: null,
        action: "connector.enrollment_token_redeemed", ipAddress: null
      }));
      return connector;
    });

    return {
      connectorId: result.id,
      certificateToken,
      certificateTokenExpiresInSeconds: 600,
      status: result.status,
      nextStep: "certificate_enrollment_required",
      message: "Bootstrap accepted. This connector is not yet trusted for MQTT access."
    };
  }

  async issueConnectorCertificate(input: IssueConnectorCertificateDto) {
    const token = await this.tokens.findOneBy({ certificateTokenHash: hashToken(input.certificateToken) });
    if (!token || token.certificateTokenConsumedAt || !token.certificateTokenExpiresAt ||
        token.certificateTokenExpiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException("Invalid, expired, or already used certificate enrollment token");
    }

    const connector = await this.connectors.findOneBy({ id: token.connectorId, userId: token.userId });
    if (!connector || connector.status !== "awaiting_certificate") {
      throw new ConflictException("Connector is not awaiting a certificate");
    }

    let vaultAddress: URL | null = null;
    try { if (process.env.MNM_VAULT_ADDR) vaultAddress = new URL(process.env.MNM_VAULT_ADDR); } catch { /* invalid authority URL */ }
    const vaultToken = process.env.MNM_VAULT_TOKEN;
    const mount = process.env.MNM_VAULT_PKI_MOUNT ?? "pki";
    const role = process.env.MNM_VAULT_PKI_ROLE ?? "mnm-connectors";
    const brokerUrl = process.env.MNM_MQTT_BROKER_URL;
    let broker: URL | null = null;
    try { if (brokerUrl) broker = new URL(brokerUrl); } catch { /* invalid broker URL */ }
    if (!vaultAddress || vaultAddress.protocol !== "https:" || !vaultToken || !broker ||
        broker.protocol !== "mqtts:" || !broker.hostname || !broker.port ||
        !/^[a-zA-Z0-9_-]+$/.test(mount) || !/^[a-zA-Z0-9_-]+$/.test(role)) {
      throw new ServiceUnavailableException("Connector certificate authority is not configured");
    }

    const rootCaBase64 = process.env.MNM_VAULT_PKI_ROOT_CA_PEM_BASE64;
    if (!rootCaBase64) {
      throw new ServiceUnavailableException("Connector certificate trust root is not configured");
    }
    const rootCaPem = Buffer.from(rootCaBase64, "base64").toString("utf8");
    try {
      validateTrustRootPem(rootCaPem);
    } catch {
      throw new ServiceUnavailableException("Configured connector certificate trust root is invalid");
    }
    let csrPublicKeyDerBase64: string;
    try {
      csrPublicKeyDerBase64 = await validateConnectorCsr(input.csr);
    } catch {
      throw new UnauthorizedException("Invalid PKCS#10 certificate signing request");
    }

    // Claim the exact challenge before contacting the CA. This makes concurrent
    // submissions and replay attempts fail before a second certificate can be signed.
    const claim = await this.dataSource.transaction(async manager => manager.createQueryBuilder()
      .update(ConnectorEnrollmentToken)
      .set({ certificateTokenConsumedAt: new Date() })
      .where("id = :id AND certificate_token_hash = :tokenHash AND certificate_token_consumed_at IS NULL AND certificate_token_expires_at > :now",
        { id: token.id, tokenHash: hashToken(input.certificateToken), now: new Date() })
      .execute());
    if (claim.affected !== 1) {
      throw new UnauthorizedException("Certificate enrollment token has already been used");
    }

    let response: Response;
    try {
      response = await fetch(`${vaultAddress.origin}/v1/${mount}/sign/${role}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Vault-Token": vaultToken },
        body: JSON.stringify({
          csr: input.csr,
          common_name: connector.id,
          uri_sans: `spiffe://mnm/connectors/${connector.id}`,
          ttl: process.env.MNM_CONNECTOR_CERT_TTL ?? "8760h",
          format: "pem"
        }),
        signal: AbortSignal.timeout(10_000)
      });
    } catch {
      throw new ServiceUnavailableException("Certificate authority request failed");
    }
    if (!response.ok) {
      throw new ServiceUnavailableException("Certificate authority rejected the signing request");
    }

    const vaultResult = await response.json() as {
      data?: { certificate?: string; issuing_ca?: string; ca_chain?: string[] };
    };
    const certificatePem = vaultResult.data?.certificate;
    const issuingCa = vaultResult.data?.issuing_ca;
    const caChain = vaultResult.data?.ca_chain ?? [];
    if (!certificatePem || !issuingCa) {
      throw new ServiceUnavailableException("Certificate authority returned an incomplete certificate chain");
    }

    let issued;
    try {
      issued = await validateIssuedConnectorCertificate({
        csrPublicKeyDerBase64,
        certificatePem,
        issuingCaPem: issuingCa,
        caChainPem: caChain,
        rootCaPem,
        connectorId: connector.id
      });
    } catch {
      throw new ServiceUnavailableException("Certificate authority returned a certificate that failed identity, key, usage, or trust-chain validation");
    }

    await this.dataSource.transaction(async manager => {
      const repository = manager.getRepository(EdgeConnector);
      const current = await repository.findOneBy({ id: connector.id, userId: token.userId });
      if (!current || current.status !== "awaiting_certificate") {
        throw new ConflictException("Connector is no longer awaiting a certificate");
      }
      current.status = "certificate_issued";
      current.certificateSerialNumber = issued.serialNumber;
      current.certificateIssuedAt = new Date();
      current.certificateExpiresAt = new Date(issued.validTo);
      await repository.save(current);
      await manager.getRepository(AuditEvent).save(manager.getRepository(AuditEvent).create({
        id: randomUUID(), tenantId: null, userId: token.userId, actorUserId: null,
        action: "connector.certificate_issued", ipAddress: null
      }));
    });

    return {
      connectorId: connector.id,
      status: "certificate_issued",
      certificate: certificatePem,
      issuingCa,
      caChain,
      mqttBrokerUrl: broker.toString(),
      mqttServerCa: process.env.MNM_MQTT_SERVER_CA_PEM_BASE64 ? Buffer.from(process.env.MNM_MQTT_SERVER_CA_PEM_BASE64, "base64").toString("utf8") : "",
      agentVersion: connector.agentVersion
    };
  }

  async reissueCertificateChallenge(user: AuthenticatedUser, connectorId: string) {
    const connector = await this.connectors.findOneBy({ id: connectorId, userId: user.userId });
    if (!connector) throw new NotFoundException("Connector not found");
    if (connector.status !== "awaiting_certificate") {
      throw new ConflictException("Connector is not awaiting a certificate");
    }

    const token = await this.tokens.findOneBy({ connectorId, userId: user.userId });
    if (!token || !token.consumedAt) {
      throw new ConflictException("Connector enrollment has not been completed");
    }
    if (token.certificateTokenConsumedAt && Date.now() - token.certificateTokenConsumedAt.getTime() < 30_000) {
      throw new ConflictException("Certificate issuance may still be in progress; retry challenge recovery after 30 seconds");
    }

    const certificateToken = randomBytes(32).toString("base64url");
    token.certificateTokenHash = hashToken(certificateToken);
    token.certificateTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    token.certificateTokenConsumedAt = null;
    await this.tokens.save(token);
    await this.writeAudit(user.userId, "connector.certificate_challenge_reissued");
    return { connectorId, certificateToken, certificateTokenExpiresInSeconds: 600 };
  }

  async revokeConnector(user: AuthenticatedUser, connectorId: string) {
    const connector = await this.connectors.findOneBy({ id: connectorId, userId: user.userId });
    if (!connector) throw new NotFoundException("Connector not found");

    if (connector.status !== "revoked" || (connector.certificateSerialNumber && !connector.certificateRevocationStatus)) {
      const wasRevoked = connector.status === "revoked";
      connector.status = "revoked";
      connector.certificateRevocationStatus = connector.certificateSerialNumber ? "pending" : null;
      await this.connectors.save(connector);
      await this.writeAudit(user.userId, wasRevoked ? "connector.certificate_revocation_retried" : "connector.revoked");
    }

    // Repeated revoke requests also invalidate any outstanding enrollment challenges.
    await this.tokens.createQueryBuilder().update().set({ consumedAt: new Date(), certificateTokenConsumedAt: new Date() })
      .where("connector_id = :connectorId AND (consumed_at IS NULL OR certificate_token_consumed_at IS NULL)", { connectorId }).execute();

    if (connector.certificateSerialNumber && connector.certificateRevocationStatus === "pending") {
      const revoked = await this.revokeVaultCertificate(connector.certificateSerialNumber);
      if (revoked) {
        connector.certificateRevocationStatus = "revoked";
        await this.connectors.save(connector);
        await this.writeAudit(user.userId, "connector.certificate_revoked");
      }
    }
    return {
      id: connector.id,
      status: connector.status,
      certificateRevocationStatus: connector.certificateRevocationStatus ?? "not_required"
    };
  }

  private async revokeVaultCertificate(serialNumber: string): Promise<boolean> {
    let address: URL;
    try {
      address = new URL(process.env.MNM_VAULT_ADDR ?? "");
    } catch {
      return false;
    }
    const token = process.env.MNM_VAULT_TOKEN;
    const mount = process.env.MNM_VAULT_PKI_MOUNT ?? "pki";
    if (address.protocol !== "https:" || !token ||
        !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(mount) ||
        !/^[0-9a-fA-F]+$/.test(serialNumber)) return false;

    const normalized = serialNumber.length % 2 ? "0" + serialNumber : serialNumber;
    const vaultSerial = normalized.match(/.{2}/g)!.join(":").toLowerCase();
    try {
      const response = await fetch(`${address.origin}/v1/${mount}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Vault-Token": token },
        body: JSON.stringify({ serial_number: vaultSerial }),
        signal: AbortSignal.timeout(10_000)
      });
      if (response.ok) return true;
      if (response.status === 400) {
        const body = await response.json().catch(() => null) as { errors?: unknown };
        return Array.isArray(body?.errors) && body.errors.some(
          (message): message is string => typeof message === "string" && /already revoked/i.test(message)
        );
      }
      return false;
    } catch {
      return false;
    }
  }

  private heartbeatTimeoutSeconds(): number {
    const configured = Number(process.env.CONNECTOR_HEARTBEAT_TIMEOUT_SECONDS ?? 90);
    return Number.isInteger(configured) && configured >= 30 && configured <= 3600 ? configured : 90;
  }

  private enrollmentTtlSeconds(): number {
    const configured = Number(process.env.CONNECTOR_ENROLLMENT_TTL_SECONDS ?? 900);
    return Number.isInteger(configured) && configured >= 60 && configured <= 3600 ? configured : 900;
  }

  private async writeAudit(userId: string, action: string) {
    await this.audit.save(this.audit.create({
      id: randomUUID(), tenantId: null, userId, actorUserId: userId, action, ipAddress: null
    }));
  }
}
