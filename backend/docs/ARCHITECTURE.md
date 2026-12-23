# Backend architecture (plain Node.js + JavaScript)

## Request flow

```
src/server.js
    → mongoose connect
    → orchestrators/background.orchestrator.js  (S3 probe + Bull queue + filesService.setFileQueue)
    → app.listen

HTTP
    → src/app.js (Express, CORS, JSON)
    → routes/*.routes.js     (validators + validate.middleware)
    → controllers/*.controller.js  (req/res only)
    → services/*.service.js  (business logic, DB, S3)
    → models/                (Mongoose schemas)

Background
    → workers/file.worker.js (Bull consumer → files.service.applyProcessingSuccess)
```

## Folder map

| Path | Role |
|------|------|
| `src/server.js` | Entry: DB, background bootstrap, HTTP server |
| `src/app.js` | Express app, mounts routes, error middleware |
| `src/config/index.js` | Environment variables → one exported config object |
| `src/models/` | `Tenant.js`, `User.js`, `File.js`, `index.js` barrel |
| `src/routes/` | `auth.routes.js`, `files.routes.js`, `index.js` — URL + validation only |
| `src/controllers/` | `auth.controller.js`, `files.controller.js` — call services, send JSON |
| `src/services/` | `auth.service.js`, `files.service.js`, `s3.service.js` — domain + integrations |
| `src/middleware/` | `auth.middleware.js` (JWT), `validate.middleware.js` (express-validator) |
| `src/workers/` | `file.worker.js` — Bull queue setup + job handler |
| `src/orchestrators/` | `background.orchestrator.js` — startup wiring (S3 + queue) |
| `src/utils/` | `asyncHandler.js` — async route error propagation |

## Layer rules (easy to remember)

1. **Routes** — define paths and validation; no business logic.
2. **Controllers** — parse `req`, call **one** service function, set status/body.
3. **Services** — rules, Mongoose, S3, queues.
4. **Orchestrators** — glue that is not a single HTTP request (startup jobs).

## API contract

Unchanged. See [API.md](./API.md).
