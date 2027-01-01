import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { readFileSync } from "node:fs";
import { connect, type MqttClient } from "mqtt";
import { TelemetryService, type TelemetryEnvelope } from "./telemetry.service";

const DEVICE_TOPIC = /^mnm\\/connectors\\/([0-9a-fA-F-]{36})\\/telemetry\\/device$/;
const HEARTBEAT_TOPIC = /^mnm\\/connectors\\/([0-9a-fA-F-]{36})\\/telemetry\\/heartbeat$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
const MAX_CLOCK_SKEW_MS = 5 * 60_000;

@Injectable()
export class TelemetryIngestionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelemetryIngestionService.name);
  private client?: MqttClient;
  constructor(private readonly telemetry: TelemetryService) {}

  onModuleInit(): void {
    const url = process.env.MQTT_INGESTION_URL;
    if (!url) { this.logger.warn("MQTT ingestion is disabled; MQTT_INGESTION_URL is not configured"); return; }
    const caFile = process.env.MQTT_INGESTION_CA_FILE;
    const certFile = process.env.MQTT_INGESTION_CERT_FILE;
    const keyFile = process.env.MQTT_INGESTION_KEY_FILE;
    if (!caFile || !certFile || !keyFile) throw new Error("MQTT ingestion requires CA, client certificate, and private key files");
    this.client = connect(url, {
      clientId: process.env.MQTT_INGESTION_CLIENT_ID ?? "mnm-api-telemetry-ingestion",
      ca: readFileSync(caFile), cert: readFileSync(certFile), key: readFileSync(keyFile),
      rejectUnauthorized: true, protocolVersion: 4, clean: true, reconnectPeriod: 5000,
      connectTimeout: 10000
    });
    this.client.on("connect", () => this.client?.subscribe("mnm/connectors/+/telemetry/#", { qos: 1 }, error => {
      if (error) this.logger.error("MQTT telemetry subscription failed", error.message);
      else this.logger.log("Subscribed to connector heartbeat and device telemetry");
    }));
    this.client.on("message", (topic, payload) => { void this.handleMessage(topic, payload); });
    this.client.on("error", error => this.logger.error("MQTT ingestion connection error", error.message));
  }

  async onModuleDestroy(): Promise<void> {
    const client = this.client;
    if (!client) return;
    await new Promise<void>((resolve, reject) => {
      client.end(false, {}, (error?: Error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  private async handleMessage(topic: string, payload: Buffer): Promise<void> {
    if (payload.length === 0 || payload.length > 64 * 1024) {
      this.logger.warn("Rejected MQTT message with invalid payload size");
      return;
    }
    try {
      const heartbeatMatch = HEARTBEAT_TOPIC.exec(topic);
      if (heartbeatMatch) {
        const value = JSON.parse(payload.toString("utf8")) as {
          connectorId?: string; status?: string; observedAt?: string;
        };
        const observedAt = Date.parse(value?.observedAt ?? "");
        if (!value || !UUID.test(value.connectorId ?? "") || value.connectorId !== heartbeatMatch[1] ||
            value.status !== "online" || !Number.isFinite(observedAt) ||
            observedAt > Date.now() + MAX_CLOCK_SKEW_MS || observedAt < Date.now() - MAX_CLOCK_SKEW_MS) {
          throw new Error("Invalid connector heartbeat");
        }
        await this.telemetry.markConnectorHeartbeat(heartbeatMatch[1], new Date(observedAt));
        return;
      }

      const match = DEVICE_TOPIC.exec(topic);
      if (!match) {
        this.logger.warn("Rejected telemetry message with invalid topic");
        return;
      }
      const value = JSON.parse(payload.toString("utf8")) as TelemetryEnvelope;
      const observedAt = Date.parse(value?.observedAt);
      if (!value || value.schemaVersion !== "1.0" || !UUID.test(value.connectorId) ||
          !UUID.test(value.deviceId) || value.connectorId !== match[1] ||
          !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
          !Number.isFinite(observedAt) || observedAt > Date.now() + MAX_CLOCK_SKEW_MS ||
          !Array.isArray(value.metrics) || value.metrics.length < 1 || value.metrics.length > 128) {
        throw new Error("Invalid telemetry envelope");
      }
      for (const metric of value.metrics) {
        if (!metric || !/^[a-z][a-z0-9_.]{0,63}$/.test(metric.name) ||
            (metric.kind !== "gauge" && metric.kind !== "counter") ||
            !Number.isFinite(metric.value) || typeof metric.unit !== "string" ||
            metric.unit.trim().length < 1 || metric.unit.length > 24 ||
            (metric.labels !== undefined && (!metric.labels || typeof metric.labels !== "object" || Array.isArray(metric.labels) ||
              Object.entries(metric.labels).length > 16 ||
              Object.entries(metric.labels).some(([key, label]) => !/^[a-z][a-z0-9_]{0,31}$/.test(key) || typeof label !== "string" || label.length < 1 || label.length > 128)))) {
          throw new Error("Invalid telemetry metric");
        }
      }
      await this.telemetry.ingest(match[1], value);
    } catch (error) {
      this.logger.warn("Rejected MQTT message: " + (error instanceof Error ? error.message : "invalid payload"));
    }
  }
}
