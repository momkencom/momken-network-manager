# Development

## Requirements

- Node.js 22+
- pnpm 10+
- Go 1.24+
- Docker Compose

## Start infrastructure and configure the API

```sh
docker compose up -d
cp .env.example .env
pnpm install
pnpm --filter @mnm/api migration:run
```

Set a unique random `JWT_SECRET` with at least 32 characters in `.env`. The example value is for local development only.

## Run applications

```sh
pnpm dev:api
pnpm dev:web
```

Run the Go connector separately:

```sh
cd services/connector
go run ./cmd/connector
```

## Verify

```sh
pnpm typecheck
pnpm test
pnpm build
cd services/connector && go test -race ./... && go vet ./...
```

## API routes

- `GET /api/health` — public liveness check.
- `POST /api/auth/register` — create a tenant and its first admin.
- `POST /api/auth/login` — tenant-scoped login.
- `GET /api/tenant/context` — authenticated tenant identity and role.
- `GET /api/tenant/admin-check` — admin-only authorization example.

The local MQTT broker permits anonymous access. It is strictly for development and must not be exposed publicly or reused in production.
