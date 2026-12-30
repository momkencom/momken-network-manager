import {
  ConflictException, Injectable, NotFoundException, UnauthorizedException
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DataSource, Repository } from "typeorm";
import { AuditEvent, ConnectorEnrollmentToken, EdgeConnector, Site } from "../database/entities";
import type { AuthenticatedUser } from "../auth/auth.decorators";
import type { CreateConnectorDto, CreateSiteDto, EnrollConnectorDto } from "./edge.dto";
import { CertificateAuthorityService } from "./certificate-authority.service";

const hashToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

@Injectable()
export class EdgeService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Site) private readonly sites: Repository<Site>,
    @InjectRepository(EdgeConnector) private readonly connectors: Repository<EdgeConnector>,
    @InjectRepository(ConnectorEnrollmentToken) private readonly tokens: Repository<ConnectorEnrollmentToken>,
    @InjectRepository(AuditEvent) private readonly audit: Repository<AuditEvent>,
    private readonly certificateAuthority: CertificateAuthorityService
  ) {}

  async createSite(user: AuthenticatedUser, input: CreateSiteDto) {
    const slug = input.slug.trim().toLowerCase();
    const existing = await this.sites.findOneBy({ tenantId: user.tenantId, slug });
    if (existing) throw new ConflictException("Site slug already exists");
    const site = this.sites.create({
      id: randomUUID(), tenantId: user.tenantId, name: input.name.trim(), slug,
      location: input.location?.trim() || null, status: "active"
    });
    await this.sites.save(site);
    await this.writeAudit(user.tenantId, user.userId, "site.created");
    return site;
  }

  listSites(user: AuthenticatedUser) {
    return this.sites.find({ where: { tenantId: user.tenantId }, order: { createdAt: "DESC" } });
  }

  listConnectors(user: AuthenticatedUser, siteId?: string) {
    return this.connectors.find({
      where: { tenantId: user.tenantId, ...(siteId ? { siteId } : {}) },
      select: [
        "id", "tenantId", "siteId", "name", "kind", "status",
        "agentVersion", "lastHeartbeatAt", "enrolledAt", "createdAt"
      ],
      order: { createdAt: "DESC" }
    });
  }

  async createConnector(user: AuthenticatedUser, input: CreateConnectorDto) {
    const site = await this.sites.findOneBy({ id: input.siteId, tenantId: user.tenantId, status: "active" });
    if (!site) throw new NotFoundException("Active site not found");
    const connector = this.connectors.create({
      id: randomUUID(), tenantId: user.tenantId, siteId: site.id,
      name: input.name.trim(), kind: input.kind, status: "pending_enrollment",
      agentVersion: null, lastHeartbeatAt: null, enrolledAt: null,
      certificateSerialNumber: null, certificateExpiresAt: null, certificateIssuedAt: null
    });
    await this.connectors.save(connector);
    const rawToken = randomBytes(32).toString("base64url");
    const ttlSeconds = this.enrollmentTtlSeconds();
    const enrollment = this.tokens.create({
      id: randomUUID(), tenantId: user.tenantId, connectorId: connector.id,
      tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + ttlSeconds * 1000), consumedAt: null
    });
    await this.tokens.save(enrollment);
    await this.writeAudit(user.tenantId, user.userId, "connector.created");
    return {
      connector: { id: connector.id, siteId: connector.siteId, name: connector.name, kind: connector.kind, status: connector.status },
      bootstrapToken: rawToken,
      expiresInSeconds: ttlSeconds
    };
  }

  async enroll(input: EnrollConnectorDto) {
    const tokenHash = hashToken(input.bootstrapToken);
    const token = await this.tokens.findOneBy({ tokenHash });
    if (!token || token.consumedAt || token.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException("Invalid, expired, or already used enrollment token");
    }

    // Issue before consuming the one-time token: a temporary PKI outage leaves the
    // bootstrap credential usable for a retry. A losing concurrent request never
    // receives its certificate because the database claim below is atomic.
    const certificate = input.csr
      ? await this.certificateAuthority.issueConnectorCertificate(token.connectorId, input.csr)
      : null;

    const result = await this.dataSource.transaction(async manager => {
      const claim = await manager.createQueryBuilder()
        .update(ConnectorEnrollmentToken)
        .set({ consumedAt: new Date() })
        .where("id = :id AND consumed_at IS NULL AND expires_at > :now", { id: token.id, now: new Date() })
        .execute();
      if (claim.affected !== 1) throw new UnauthorizedException("Enrollment token has already been used");
      const connectors = manager.getRepository(EdgeConnector);
      const connector = await connectors.findOneBy({ id: token.connectorId, tenantId: token.tenantId });
      if (!connector || connector.status !== "pending_enrollment") {
        throw new ConflictException("Connector is not awaiting enrollment");
      }
      connector.status = certificate ? "active" : "awaiting_certificate";
      connector.agentVersion = input.agentVersion?.trim() || null;
      connector.enrolledAt = new Date();
      if (certificate) {
        connector.certificateSerialNumber = certificate.serialNumber;
        connector.certificateExpiresAt = new Date(certificate.expiration * 1000);
        connector.certificateIssuedAt = new Date();
      }
      await connectors.save(connector);
      await manager.getRepository(AuditEvent).save(manager.getRepository(AuditEvent).create({
        id: randomUUID(), tenantId: token.tenantId, actorUserId: null,
        action: certificate ? "connector.certificate_issued" : "connector.enrollment_token_redeemed",
        ipAddress: null
      }));
      return connector;
    });

    if (!certificate) {
      return {
        connectorId: result.id,
        status: result.status,
        nextStep: "certificate_enrollment_required",
        message: "Bootstrap accepted. This connector is not yet trusted for MQTT access."
      };
    }
    return {
      connectorId: result.id,
      status: result.status,
      certificate: certificate.certificate,
      issuingCa: certificate.issuingCa,
      caChain: certificate.caChain,
      serialNumber: certificate.serialNumber,
      expiresAt: new Date(certificate.expiration * 1000).toISOString(),
      mqttAccess: "not_enabled_until_broker_mtls_and_acl_are_configured"
    };
  }

  async revokeConnector(user: AuthenticatedUser, connectorId: string) {
    const connector = await this.connectors.findOneBy({ id: connectorId, tenantId: user.tenantId });
    if (!connector) throw new NotFoundException("Connector not found");
    connector.status = "revoked";
    await this.connectors.save(connector);
    await this.tokens.createQueryBuilder().update().set({ consumedAt: new Date() })
      .where("connector_id = :connectorId AND consumed_at IS NULL", { connectorId }).execute();
    await this.writeAudit(user.tenantId, user.userId, "connector.revoked");
    return { id: connector.id, status: connector.status };
  }

  private enrollmentTtlSeconds(): number {
    const configured = Number(process.env.CONNECTOR_ENROLLMENT_TTL_SECONDS ?? 900);
    return Number.isInteger(configured) && configured >= 60 && configured <= 3600 ? configured : 900;
  }

  private async writeAudit(tenantId: string, actorUserId: string, action: string) {
    await this.audit.save(this.audit.create({
      id: randomUUID(), tenantId, actorUserId, action, ipAddress: null
    }));
  }
}
