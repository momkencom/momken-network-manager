import {
  ConflictException, Injectable, NotFoundException, UnauthorizedException
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DataSource, Repository } from "typeorm";
import { AuditEvent, ConnectorEnrollmentToken, EdgeConnector, Site } from "../database/entities";
import type { AuthenticatedUser } from "../auth/auth.decorators";
import type { CreateConnectorDto, CreateSiteDto, EnrollConnectorDto, UpdateSiteDto } from "./edge.dto";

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

  listConnectors(user: AuthenticatedUser) {
    return this.connectors.find({
      where: { userId: user.userId },
      select: ["id", "userId", "siteId", "name", "kind", "status", "agentVersion", "lastHeartbeatAt", "enrolledAt", "certificateSerialNumber", "certificateIssuedAt", "certificateExpiresAt", "createdAt"],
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
      await manager.getRepository(AuditEvent).save(manager.getRepository(AuditEvent).create({
        id: randomUUID(), tenantId: null, userId: token.userId, actorUserId: null,
        action: "connector.enrollment_token_redeemed", ipAddress: null
      }));
      return connector;
    });

    return {
      connectorId: result.id,
      status: result.status,
      nextStep: "certificate_enrollment_required",
      message: "Bootstrap accepted. This connector is not yet trusted for MQTT access."
    };
  }

  async revokeConnector(user: AuthenticatedUser, connectorId: string) {
    const connector = await this.connectors.findOneBy({ id: connectorId, userId: user.userId });
    if (!connector) throw new NotFoundException("Connector not found");
    connector.status = "revoked";
    await this.connectors.save(connector);
    await this.tokens.createQueryBuilder().update().set({ consumedAt: new Date() })
      .where("connector_id = :connectorId AND consumed_at IS NULL", { connectorId }).execute();
    await this.writeAudit(user.userId, "connector.revoked");
    return { id: connector.id, status: connector.status };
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
