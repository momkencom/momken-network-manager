import { DataSource } from "typeorm";
import { randomUUID } from "node:crypto";
import {
  AuditEvent, ConnectorEnrollmentToken, EdgeConnector, NetworkDevice, Site, TelemetrySample, User
} from "../database/entities";
import { EdgeService } from "../edge/edge.service";
import { DevicesService } from "../devices/devices.service";
import { TelemetryService } from "../telemetry/telemetry.service";

describe("User-owned resources integration (SQLite)", () => {
  let dataSource: DataSource;
  let edge: EdgeService;
  let devices: DevicesService;
  let telemetry: TelemetryService;
  const accountA = { userId: "account-a", email: "a@example.com", role: "client_admin" as const };
  const accountB = { userId: "account-b", email: "b@example.com", role: "client_admin" as const };

  beforeAll(async () => {
    dataSource = new DataSource({
      type: "better-sqlite3",
      database: ":memory:",
      entities: [User, AuditEvent, Site, EdgeConnector, ConnectorEnrollmentToken, NetworkDevice, TelemetrySample],
      synchronize: true,
      dropSchema: true
    });
    await dataSource.initialize();
    const repo = <T extends object>(entity: new () => T) => dataSource.getRepository(entity);
    edge = new EdgeService(dataSource, repo(Site), repo(EdgeConnector), repo(ConnectorEnrollmentToken), repo(AuditEvent));
    devices = new DevicesService(repo(NetworkDevice), repo(Site), repo(EdgeConnector), repo(AuditEvent));
    telemetry = new TelemetryService(repo(EdgeConnector), repo(NetworkDevice), repo(TelemetrySample));
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  it("isolates site and connector listings, even when another account knows resource IDs", async () => {
    const siteA = await edge.createSite(accountA, { name: "A branch", slug: "branch" });
    const siteB = await edge.createSite(accountB, { name: "B branch", slug: "branch" });
    const connectorA = await edge.createConnector(accountA, { name: "A edge", siteId: siteA.id, kind: "linux_go" });
    const connectorB = await edge.createConnector(accountB, { name: "B edge", siteId: siteB.id, kind: "linux_go" });

    expect((await edge.listSites(accountA)).map(site => site.id)).toEqual([siteA.id]);
    expect((await edge.listSites(accountB)).map(site => site.id)).toEqual([siteB.id]);
    expect((await edge.listConnectors(accountA)).map(connector => connector.id)).toEqual([connectorA.connector.id]);
    expect((await edge.listConnectors(accountB)).map(connector => connector.id)).toEqual([connectorB.connector.id]);
    await expect(edge.createConnector(accountA, {
      name: "Foreign site attempt", siteId: siteB.id, kind: "linux_go"
    })).rejects.toMatchObject({ status: 404 });
    await expect(edge.revokeConnector(accountA, connectorB.connector.id))
      .rejects.toMatchObject({ status: 404 });
  });

  it("prevents cross-account device creation and inventory reads", async () => {
    const siteA = await edge.createSite(accountA, { name: "A site", slug: "device-a" });
    const siteB = await edge.createSite(accountB, { name: "B site", slug: "device-b" });
    const deviceA = await devices.create(accountA, {
      name: "A router", siteId: siteA.id, vendor: "mikrotik", managementProtocol: "manual"
    });
    const deviceB = await devices.create(accountB, {
      name: "B router", siteId: siteB.id, vendor: "ubiquiti", managementProtocol: "manual"
    });

    expect((await devices.list(accountA)).map(device => device.id)).toEqual([deviceA.id]);
    expect((await devices.list(accountB)).map(device => device.id)).toEqual([deviceB.id]);
    await expect(devices.create(accountA, {
      name: "Attempted foreign device", siteId: siteB.id,
      vendor: "mikrotik", managementProtocol: "manual"
    })).rejects.toMatchObject({ status: 404 });
  });

  it("does not permit cross-account connector assignment to a device", async () => {
    const siteA = await edge.createSite(accountA, { name: "A site", slug: "connector-a" });
    const siteB = await edge.createSite(accountB, { name: "B site", slug: "connector-b" });
    const connectorB = await edge.createConnector(accountB, {
      name: "B edge", siteId: siteB.id, kind: "linux_go"
    });
    await expect(devices.create(accountA, {
      name: "Foreign connector device", siteId: siteA.id, connectorId: connectorB.connector.id,
      vendor: "mikrotik", managementProtocol: "manual"
    })).rejects.toMatchObject({ status: 404 });
  });

  it("keeps telemetry history account-scoped and derives ingestion ownership from persisted relations", async () => {
    const siteA = await edge.createSite(accountA, { name: "A telemetry", slug: "telemetry-a" });
    const siteB = await edge.createSite(accountB, { name: "B telemetry", slug: "telemetry-b" });
    const createdA = await edge.createConnector(accountA, { name: "A edge", siteId: siteA.id, kind: "linux_go" });
    const createdB = await edge.createConnector(accountB, { name: "B edge", siteId: siteB.id, kind: "linux_go" });
    const connectors = dataSource.getRepository(EdgeConnector);
    await connectors.update({ id: createdA.connector.id }, { status: "active" });
    await connectors.update({ id: createdB.connector.id }, { status: "active" });
    const deviceA = await devices.create(accountA, {
      name: "A device", siteId: siteA.id, connectorId: createdA.connector.id,
      vendor: "mikrotik", managementProtocol: "manual"
    });
    const deviceB = await devices.create(accountB, {
      name: "B device", siteId: siteB.id, connectorId: createdB.connector.id,
      vendor: "ubiquiti", managementProtocol: "manual"
    });
    const observedAt = new Date().toISOString();
    await telemetry.ingest(createdA.connector.id, {
      schemaVersion: "1.0", connectorId: createdA.connector.id, deviceId: deviceA.id,
      sequence: 1, observedAt, metrics: [{ name: "cpu.load", kind: "gauge", value: 0.5, unit: "ratio" }]
    });
    await telemetry.ingest(createdB.connector.id, {
      schemaVersion: "1.0", connectorId: createdB.connector.id, deviceId: deviceB.id,
      sequence: 1, observedAt, metrics: [{ name: "cpu.load", kind: "gauge", value: 0.7, unit: "ratio" }]
    });

    expect(await telemetry.history(accountA, deviceA.id)).toHaveLength(1);
    expect(await telemetry.history(accountA, deviceB.id)).toHaveLength(0);
    expect(await telemetry.history(accountB, deviceA.id)).toHaveLength(0);
    expect(await telemetry.history(accountB, deviceB.id)).toHaveLength(1);
    await expect(telemetry.ingest(createdA.connector.id, {
      schemaVersion: "1.0", connectorId: createdA.connector.id, deviceId: deviceB.id,
      sequence: 2, observedAt, metrics: [{ name: "cpu.load", kind: "gauge", value: 0.9, unit: "ratio" }]
    })).rejects.toThrow(/not assigned/);
  });

  it("binds enrollment tokens to their persisted owner and connector", async () => {
    const siteB = await edge.createSite(accountB, { name: "B enrollment", slug: "enroll-b" });
    const createdB = await edge.createConnector(accountB, { name: "B edge", siteId: siteB.id, kind: "linux_go" });
    const token = await dataSource.getRepository(ConnectorEnrollmentToken).findOneByOrFail({
      connectorId: createdB.connector.id
    });
    expect(token.userId).toBe(accountB.userId);
    expect(token.connectorId).toBe(createdB.connector.id);
    expect(token.tokenHash).not.toBe(createdB.bootstrapToken);
    const connector = await dataSource.getRepository(EdgeConnector).findOneByOrFail({ id: token.connectorId });
    expect(connector.userId).toBe(token.userId);
  });

  it("persists audit events against the resource owner, not a caller-supplied tenant", async () => {
    const site = await edge.createSite(accountA, { name: "Audited", slug: "audited" });
    const event = await dataSource.getRepository(AuditEvent).findOneByOrFail({
      userId: accountA.userId, action: "site.created"
    });
    expect(site.userId).toBe(accountA.userId);
    expect(event.userId).toBe(accountA.userId);
    expect(event.actorUserId).toBe(accountA.userId);
    expect(event.tenantId).toBeNull();
  });
});
