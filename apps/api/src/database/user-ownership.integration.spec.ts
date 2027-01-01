describe("User-owned resources integration (SQLite)", () => {
  let dataSource: import("typeorm").DataSource | undefined;
  let edge: import("../edge/edge.service").EdgeService;
  let devices: import("../devices/devices.service").DevicesService;
  let telemetry: import("../telemetry/telemetry.service").TelemetryService;
  let previousDbType: string | undefined;
  let previousSqlitePath: string | undefined;
  const accountA = { userId: "account-a", email: "a@example.com", role: "client_admin" as const };
  const accountB = { userId: "account-b", email: "b@example.com", role: "client_admin" as const };

  beforeAll(async () => {
    previousDbType = process.env.DB_TYPE;
    previousSqlitePath = process.env.SQLITE_PATH;
    process.env.DB_TYPE = "sqlite";
    process.env.SQLITE_PATH = ":memory:";
    jest.resetModules();

    const [
      { DataSource },
      { databaseOptions },
      entities,
      { EdgeService },
      { DevicesService },
      { TelemetryService }
    ] = await Promise.all([
      import("typeorm"),
      import("./database.options"),
      import("./entities"),
      import("../edge/edge.service"),
      import("../devices/devices.service"),
      import("../telemetry/telemetry.service")
    ]);

    dataSource = new DataSource({
      ...databaseOptions(),
      synchronize: true,
      dropSchema: true
    } as import("typeorm").DataSourceOptions);
    await dataSource.initialize();
    edge = new EdgeService(
      dataSource,
      dataSource.getRepository(entities.Site),
      dataSource.getRepository(entities.EdgeConnector),
      dataSource.getRepository(entities.ConnectorEnrollmentToken),
      dataSource.getRepository(entities.AuditEvent)
    );
    devices = new DevicesService(
      dataSource.getRepository(entities.NetworkDevice),
      dataSource.getRepository(entities.Site),
      dataSource.getRepository(entities.EdgeConnector),
      dataSource.getRepository(entities.AuditEvent)
    );
    telemetry = new TelemetryService(
      dataSource.getRepository(entities.EdgeConnector),
      dataSource.getRepository(entities.NetworkDevice),
      dataSource.getRepository(entities.TelemetrySample)
    );
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    if (previousDbType === undefined) delete process.env.DB_TYPE;
    else process.env.DB_TYPE = previousDbType;
    if (previousSqlitePath === undefined) delete process.env.SQLITE_PATH;
    else process.env.SQLITE_PATH = previousSqlitePath;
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
    const connectors = dataSource!.getRepository((await import("./entities")).EdgeConnector);
    const certificateIssuedAt = new Date();
    const certificateExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await connectors.update({ id: createdA.connector.id }, { status: "active", certificateIssuedAt, certificateExpiresAt, lastHeartbeatAt: new Date() });
    await connectors.update({ id: createdB.connector.id }, { status: "active", certificateIssuedAt, certificateExpiresAt, lastHeartbeatAt: new Date() });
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
    const { ConnectorEnrollmentToken, EdgeConnector } = await import("./entities");
    const siteB = await edge.createSite(accountB, { name: "B enrollment", slug: "enroll-b" });
    const createdB = await edge.createConnector(accountB, { name: "B edge", siteId: siteB.id, kind: "linux_go" });
    const token = await dataSource!.getRepository(ConnectorEnrollmentToken).findOneByOrFail({
      connectorId: createdB.connector.id
    });
    expect(token.userId).toBe(accountB.userId);
    expect(token.connectorId).toBe(createdB.connector.id);
    expect(token.tokenHash).not.toBe(createdB.bootstrapToken);
    const connector = await dataSource!.getRepository(EdgeConnector).findOneByOrFail({ id: token.connectorId });
    expect(connector.userId).toBe(token.userId);
  });

  it("persists audit events against the resource owner, not a caller-supplied tenant", async () => {
    const { AuditEvent } = await import("./entities");
    const site = await edge.createSite(accountA, { name: "Audited", slug: "audited" });
    const event = await dataSource!.getRepository(AuditEvent).findOneByOrFail({
      userId: accountA.userId, action: "site.created"
    });
    expect(site.userId).toBe(accountA.userId);
    expect(event.userId).toBe(accountA.userId);
    expect(event.actorUserId).toBe(accountA.userId);
    expect(event.tenantId).toBeNull();
  });
});
