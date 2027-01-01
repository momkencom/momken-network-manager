import { TelemetryIngestionService } from "./telemetry-ingestion.service";

describe("TelemetryIngestionService connector heartbeats", () => {
  const connectorId = "123e4567-e89b-42d3-a456-426614174000";
  let telemetry: { markConnectorHeartbeat: jest.Mock; ingest: jest.Mock };
  let service: TelemetryIngestionService;

  beforeEach(() => {
    telemetry = { markConnectorHeartbeat: jest.fn(), ingest: jest.fn() };
    service = new TelemetryIngestionService(telemetry as any);
  });

  it("accepts a fresh heartbeat only when topic and payload connector IDs match", async () => {
    const observedAt = new Date().toISOString();
    const payload = Buffer.from(JSON.stringify({ connectorId, status: "online", observedAt }));
    await (service as any).handleMessage(
      `mnm/connectors/${connectorId}/telemetry/heartbeat`, payload
    );
    expect(telemetry.markConnectorHeartbeat).toHaveBeenCalledWith(connectorId, new Date(observedAt));
  });

  it("rejects heartbeat topic identity mismatches", async () => {
    const payload = Buffer.from(JSON.stringify({
      connectorId: "123e4567-e89b-42d3-a456-426614174001",
      status: "online", observedAt: new Date().toISOString()
    }));
    await (service as any).handleMessage(
      `mnm/connectors/${connectorId}/telemetry/heartbeat`, payload
    );
    expect(telemetry.markConnectorHeartbeat).not.toHaveBeenCalled();
  });

  it("rejects stale heartbeats", async () => {
    const payload = Buffer.from(JSON.stringify({
      connectorId, status: "online", observedAt: new Date(Date.now() - 10 * 60_000).toISOString()
    }));
    await (service as any).handleMessage(
      `mnm/connectors/${connectorId}/telemetry/heartbeat`, payload
    );
    expect(telemetry.markConnectorHeartbeat).not.toHaveBeenCalled();
  });

  it("does not treat a status message as a heartbeat", async () => {
    const payload = Buffer.from(JSON.stringify({
      connectorId, status: "offline", observedAt: new Date().toISOString()
    }));
    await (service as any).handleMessage(
      `mnm/connectors/${connectorId}/telemetry/heartbeat`, payload
    );
    expect(telemetry.markConnectorHeartbeat).not.toHaveBeenCalled();
  });
});
