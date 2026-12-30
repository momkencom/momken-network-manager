# Device inventory

The tenant-scoped inventory is exposed through `GET /api/devices` and `POST /api/devices`. An optional `siteId` query filters the authenticated tenant's records. Creation is limited to admins and operators.

Vendor identifiers: `mikrotik`, `ubiquiti`, `tp_link`, `totolink`, `generic_snmp`. Management protocol identifiers describe an intended integration path; actual support depends on exact model, firmware and controller.

New devices start with `status=unknown` and null `lastSeenAt`. Inventory creation never fabricates monitoring data. This API does not accept or store SNMP communities, passwords or device credentials. Live telemetry, metric history, alerting and online/offline state require a separately authenticated connector telemetry pipeline and are not claimed complete by this slice.
