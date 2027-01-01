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
        (connector.status !== "certificate_issued" && connector.status !== "active") ||
        !connector.certificateIssuedAt) {
      throw new Error("Connector is not eligible to report an authenticated heartbeat");
    }
    const observedTime = observedAt.getTime();
    if (!Number.isFinite(observedTime) || observedTime > Date.now() + 5 * 60_000 ||
        observedTime < Date.now() - 5 * 60_000 ||
        (connector.lastHeartbeatAt && observedTime <= connector.lastHeartbeatAt.getTime())) {
      throw new Error("Connector heartbeat timestamp is stale, invalid, or out of order");
    }
    connector.lastHeartbeatAt = observedAt;
    connector.status = "active";
    await this.connectors.save(connector);
  }

  history(user: AuthenticatedUser, deviceId: string, limit = 100) {
    return this.samples.find({
      where: { userId: user.userId, deviceId },
      order: { observedAt: "DESC", receivedAt: "DESC" },
      take: Math.min(Math.max(limit, 1), 500)
    });
  }
}
