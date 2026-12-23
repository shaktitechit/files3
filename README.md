# File Management (MVP)

Multi-tenant file storage with **presigned uploads to MinIO (S3-compatible)**, **MongoDB metadata**, **Redis + Bull** workers, and a **Next.js** upload UI.

## Prerequisites

- Docker (for MongoDB, Redis, MinIO)
- Node.js 20+

## 1. Start infrastructure

From the repo root:

```powershell
docker compose up -d
```

This starts MongoDB (`27017`), Redis (`6379`), and MinIO (`9000` API, `9001` console). Default MinIO credentials: `minioadmin` / `minioadmin`.

## 2. API (Express + plain JavaScript)

The backend is **Node.js + JavaScript** (no TypeScript, no Nest). Start it with:

```powershell
cd backend
npm install
npm run dev
```

(`npm start` runs without `--watch`.)

API base: `http://localhost:3001/api`

**How the code is organized:** [backend/docs/ARCHITECTURE.md](backend/docs/ARCHITECTURE.md)

**Full request/response documentation:** [backend/docs/API.md](backend/docs/API.md)

- `POST /api/auth/register` — creates tenant + user, returns JWT
- `POST /api/auth/login`
- `POST /api/files/upload/initiate` — creates `File` row + presigned URL(s)
- `POST /api/files/upload/part-url` — multipart part presign
- `POST /api/files/upload/complete` — finalize multipart (if used) + enqueue processing
- `POST /api/files/upload/abort`
- `GET /api/files?resource_type=&resource_id=`
- `GET /api/files/:id` · `.../download-url` · `.../view-url`
- `DELETE /api/files/:id` · `POST .../restore` · `POST .../version`

Copy `backend/.env.example` to `backend/.env` and adjust if needed. On startup the API **creates the S3 bucket** and applies **bucket CORS** using `CORS_ORIGIN` so the browser can `PUT` directly to MinIO.

## 3. Web UI

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. Register once, then upload files scoped to `resource_type` + `resource_id` (valid Mongo ObjectId). The demo uses a fixed `resource_id` you can change.

## Architecture notes

- **Storage**: `src/services/s3Service.js` uses the AWS SDK against MinIO (S3-compatible); point `S3_*` env at AWS or R2 if needed.
- **Workers**: Bull queue `file-processing` in `src/workers/fileWorker.js` runs a stub that sets `status: ready` (replace with ClamAV, thumbnails, etc.).
- **Not in this MVP**: folders API, sharing links, quotas enforcement, full multipart UI (API supports multipart; the web demo uses single PUT under the configured threshold).
