import { TelemetryService, type TelemetryEnvelope } from "./telemetry.service";

describe("TelemetryService user ownership", () => {
  const ownerId = "user-a";
  let connectors: any;
  let devices: any;
  let samples: any;
  let service: TelemetryService;

  beforeEach(() => {
    connectors = {
      findOneBy: jest.fn(),
      save: jest.fn(async value => value),
      createQueryBuilder: jest.fn(() => ({
        update: () => ({
          set: () => ({
            where: () => ({ execute: async () => ({ affected: 1 }) })
          })
        })
      }))
    };
    devices = { findOneBy: jest.fn(), save: jest.fn(async value => value) };
    samples = {
      create: jest.fn(value => value),
      createQueryBuilder: jest.fn(() => ({
        insert: () => ({
          into: () => ({
            values: (rows: any[]) => ({
              orIgnore: () => ({ execute: async () => ({ identifiers: rows.map(row => ({ id: row.id })) }) })
            })
          })
        })
      })),
      find: jest.fn()
    };
    service = new TelemetryService(connectors, devices, samples);
  });

  const envelope: TelemetryEnvelope = {
    schemaVersion: "1.0",
    connectorId: "connector-a",
    deviceId: "device-a",
    sequence: 1,
    observedAt: "2026-12-31T10:00:00.000Z",
    metrics: [{ name: "cpu.load", kind: "gauge", value: 0.4, unit: "ratio" }]
  };

  it("derives sample ownership from the persisted connector and device relationship", async () => {
    const connector = { id: "connector-a", userId: ownerId, siteId: "site-a", status: "active", certificateExpiresAt: new Date(Date.now() + 60_000), lastHeartbeatAt: new Date() };
    const device = { id: "device-a", userId: ownerId, siteId: "site-a", connectorId: "connector-a" };
    connectors.findOneBy.mockResolvedValue(connector);
    devices.findOneBy.mockResolvedValue(device);

    await service.ingest("connector-a", envelope);

    expect(devices.findOneBy).toHaveBeenCalledWith({
      id: "device-a", userId: ownerId, siteId: "site-a", connectorId: "connector-a"
    });
    expect(samples.create).toHaveBeenCalledWith(expect.objectContaining({
      userId: ownerId, tenantId: null, connectorId: "connector-a", deviceId: "device-a"
    }));
    expect(devices.save).toHaveBeenCalledWith(expect.objectContaining({ status: "online" }));
  });

  it("rejects device telemetry when the connector heartbeat is stale", async () => {
    connectors.findOneBy.mockResolvedValue({
      id: "connector-a", userId: ownerId, siteId: "site-a", status: "active",
      certificateExpiresAt: new Date(Date.now() + 60_000),
      lastHeartbeatAt: new Date(Date.now() - 120_000)
    });
    await expect(service.ingest("connector-a", envelope)).rejects.toThrow(/heartbeat is stale/);
    expect(devices.findOneBy).not.toHaveBeenCalled();
  });

  it("rejects connectors without a persisted owner", async () => {
    connectors.findOneBy.mockResolvedValue({ id: "connector-a", userId: null, siteId: "site-a", status: "active" });
    await expect(service.ingest("connector-a", envelope)).rejects.toThrow(/owning user/);
    expect(devices.findOneBy).not.toHaveBeenCalled();
  });

  it("rejects a device belonging to a different user or connector", async () => {
    connectors.findOneBy.mockResolvedValue({
      id: "connector-a", userId: ownerId, siteId: "site-a", status: "active", certificateExpiresAt: new Date(Date.now() + 60_000), lastHeartbeatAt: new Date()
    });
    devices.findOneBy.mockResolvedValue(null);
    await expect(service.ingest("connector-a", envelope)).rejects.toThrow(/not assigned/);
    expect(samples.create).not.toHaveBeenCalled();
  });

  it("marks a certificate-issued connector active only after a fresh authenticated heartbeat", async () => {
    const connector = {
      id: "connector-a", userId: ownerId, status: "certificate_issued",
      certificateIssuedAt: new Date(Date.now() - 60_000), certificateExpiresAt: new Date(Date.now() + 60_000), lastHeartbeatAt: null
    };
    connectors.findOneBy.mockResolvedValue(connector);
    const heartbeatAt = new Date();
    await service.markConnectorHeartbeat("connector-a", heartbeatAt);
    expect(connectors.findOneBy).toHaveBeenCalledWith({ id: "connector-a" });
    expect(connectors.createQueryBuilder).toHaveBeenCalled();
    expect(connectors.save).not.toHaveBeenCalled();
  });

  it("never reactivates a revoked connector from a heartbeat", async () => {
    connectors.findOneBy.mockResolvedValue({
      id: "connector-a", userId: ownerId, status: "revoked",
      certificateIssuedAt: new Date(), lastHeartbeatAt: null
    });
    await expect(service.markConnectorHeartbeat("connector-a", new Date())).rejects.toThrow(/not eligible/);
    expect(connectors.save).not.toHaveBeenCalled();
  });

  it("allows an offline connector to recover with a fresh heartbeat", async () => {
    connectors.findOneBy.mockResolvedValue({ id: "connector-a", userId: ownerId, status: "offline", certificateIssuedAt: new Date(Date.now() - 60_000), certificateExpiresAt: new Date(Date.now() + 60_000), lastHeartbeatAt: new Date(Date.now() - 120_000) });
    await service.markConnectorHeartbeat("connector-a", new Date());
    expect(connectors.createQueryBuilder).toHaveBeenCalled();
  });

  it("rejects heartbeats after certificate expiry", async () => {
    connectors.findOneBy.mockResolvedValue({ id: "connector-a", userId: ownerId, status: "active", certificateIssuedAt: new Date(Date.now() - 120_000), certificateExpiresAt: new Date(Date.now() - 1000), lastHeartbeatAt: null });
    await expect(service.markConnectorHeartbeat("connector-a", new Date())).rejects.toThrow(/not eligible/);
    expect(connectors.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("rejects replayed or out-of-order connector heartbeats", async () => {
    const previous = new Date(Date.now() - 1000);
    connectors.findOneBy.mockResolvedValue({
      id: "connector-a", userId: ownerId, status: "active",
      certificateIssuedAt: new Date(Date.now() - 60_000), certificateExpiresAt: new Date(Date.now() + 60_000), lastHeartbeatAt: previous
    });
    await expect(service.markConnectorHeartbeat("connector-a", previous)).rejects.toThrow(/stale/);
    expect(connectors.save).not.toHaveBeenCalled();
  });

  it("scopes telemetry history by the authenticated user", async () => {
    samples.find.mockResolvedValue([]);
    await service.history({ userId: ownerId, email: "a@example.com", role: "viewer" }, "device-a", 25);
    expect(samples.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: ownerId, deviceId: "device-a" }, take: 25
    }));
  });

  it("rejects an MQTT topic identity mismatch", async () => {
    await expect(service.ingest("connector-b", envelope)).rejects.toThrow(/identity mismatch/);
    expect(connectors.findOneBy).not.toHaveBeenCalled();
  });
});
