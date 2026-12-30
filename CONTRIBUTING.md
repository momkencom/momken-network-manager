# Development

## Requirements

- Node.js 22+
- pnpm 10+
- Go 1.24+
- Docker Compose (for local PostgreSQL, Redis and MQTT)

## Start infrastructure

```sh
docker compose up -d
cp .env.example .env
```

The Compose MQTT broker allows anonymous access for local development only. Do not expose it to the internet or reuse this configuration in production.

## Install and run

```sh
pnpm install
pnpm dev:api
pnpm dev:web
```

Run the connector separately:

```sh
cd services/connector
go run ./cmd/connector
```

## Verification

```sh
pnpm typecheck
pnpm test
pnpm build
cd services/connector && go test -race ./... && go vet ./...
```

The API health endpoint is `GET /api/health`; the connector health endpoint is `GET /healthz`.
