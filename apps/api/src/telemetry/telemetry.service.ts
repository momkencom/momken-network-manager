import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { Repository } from "typeorm";
import { EdgeConnector, NetworkDevice, TelemetrySample } from "../database/entities";
import type { AuthenticatedUser } from "../auth/auth.decorators";

export interface TelemetryEnvelope {
  schemaVersion: "1.0";
  connectorId: string;
  deviceId: string;
  sequence: number;
  observedAt: string;
  metrics: Array<{ name: string; kind: "gauge" | "counter"; value: number; unit: string; labels?: Record<string, string> }>;
}

@Injectable()
export class TelemetryService {
  constructor(
    @InjectRepository(EdgeConnector) private readonly connectors: Repository<EdgeConnector>,
    @InjectRepository(NetworkDevice) private readonly devices: Repository<NetworkDevice>,
    @InjectRepository(TelemetrySample) private readonly samples: Repository<TelemetrySample>
  ) {}

  async ingest(topicConnectorId: string, envelope: TelemetryEnvelope): Promise<void> {
    if (topicConnectorId !== envelope.connectorId) throw new Error("MQTT topic connector identity mismatch");
    const connector = await this.connectors.findOneBy({ id: topicConnectorId, status: "active" });
    if (!connector || !connector.userId) throw new Error("Connector is not active or has no owning user");
    if (!connector.certificateExpiresAt || connector.certificateExpiresAt.getTime() <= Date.now()) {
      throw new Error("Connector certificate has expired or has no recorded expiry");
    }
    const heartbeatTimeoutMs = this.heartbeatTimeoutSeconds() * 1000;
    if (!connector.lastHeartbeatAt || Date.now() - connector.lastHeartbeatAt.getTime() > heartbeatTimeoutMs) {
      throw new Error("Connector heartbeat is stale; telemetry is rejected until the agent reconnects");
    }
    const device = await this.devices.findOneBy({
      id: envelope.deviceId, userId: connector.userId, siteId: connector.siteId, connectorId: connector.id
    });
    if (!device) throw new Error("Device is not assigned to this connector and account");

    const rows = envelope.metrics.map(metric => this.samples.create({
      id: randomUUID(), tenantId: null, userId: connector.userId, connectorId: connector.id,
      deviceId: device.id, sequence: String(envelope.sequence), metricName: metric.name,
      metricKind: metric.kind, value: metric.value, unit: metric.unit,
      labelsJson: JSON.stringify(metric.labels ?? {}), observedAt: new Date(envelope.observedAt)
    }));
    const result = await this.samples.createQueryBuilder().insert().into(TelemetrySample).values(rows).orIgnore().execute();
    if (result.identifiers.length > 0) {
      device.lastSeenAt = new Date(envelope.observedAt);
      device.status = "online";
      await this.devices.save(device);
    }
  }

  async markConnectorHeartbeat(connectorId: string, observedAt: Date): Promise<void> {
    const connector = await this.connectors.findOneBy({ id: connectorId });
    if (!connector || !connector.userId ||
        (connector.status !== "certificate_issued" && connector.status !== "active" && connector.status !== "offline") ||
        !connector.certificateIssuedAt || !connector.certificateExpiresAt || connector.certificateExpiresAt.getTime() <= Date.now()) {
      throw new Error("Connector is not eligible to report an authenticated heartbeat");
    }
    const observedTime = observedAt.getTime();
    if (!Number.isFinite(observedTime) || observedTime > Date.now() + 5 * 60_000 ||
        observedTime < Date.now() - 5 * 60_000 ||
        (connector.lastHeartbeatAt && observedTime <= connector.lastHeartbeatAt.getTime())) {
      throw new Error("Connector heartbeat timestamp is stale, invalid, or out of order");
    }
    const updated = await this.connectors.createQueryBuilder().update(EdgeConnector)
      .set({ lastHeartbeatAt: observedAt, status: "active" })
      .where("id = :connectorId AND user_id = :userId AND status IN (:...statuses) AND certificate_expires_at > :now AND (last_heartbeat_at IS NULL OR last_heartbeat_at < :observedAt)", {
        connectorId, userId: connector.userId, statuses: ["certificate_issued", "active", "offline"],
        now: new Date(), observedAt
      }).execute();
    if (updated.affected !== 1) throw new Error("Connector heartbeat was concurrently superseded or connector is no longer eligible");
  }

  private heartbeatTimeoutSeconds(): number {
    const configured = Number(process.env.CONNECTOR_HEARTBEAT_TIMEOUT_SECONDS ?? 90);
    return Number.isInteger(configured) && configured >= 30 && configured <= 3600 ? configured : 90;
  }

  history(user: AuthenticatedUser, deviceId: string, limit = 100) {
    return this.samples.find({
      where: { userId: user.userId, deviceId },
      order: { observedAt: "DESC", receivedAt: "DESC" },
      take: Math.min(Math.max(limit, 1), 500)
    });
  }
}
