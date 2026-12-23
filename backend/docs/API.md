# File Management API

Base URL (local default): `http://localhost:3001/api`

All routes are prefixed with `/api` (see `src/app.js`).

---

## Authentication

File endpoints accept **either** a JWT **or** a **per-user API key** (same tenant and files as the browser session for that user).

### Option A — JWT bearer token

Endpoints under **`/api/files/*`** may use:

```http
Authorization: Bearer <accessToken>
```

Obtain `accessToken` from `POST /api/auth/register` or `POST /api/auth/login`.

The JWT payload includes `sub` (user id) and `tenantId`. The server resolves the tenant from the token; do **not** send `tenant_id` in the body for trust boundaries.

### Option B — Per-user API key (server-to-server)

After signing in to the web app, open **Dashboard → API access** and **generate an API key** (or call `POST /api/auth/api-key` with a JWT). The plaintext key is shown **once** and looks like:

`fm_<24 hex chars>_<64 hex chars>`

Use it on file routes (and any route that uses the shared auth middleware) as:

```http
X-Api-Key: fm_0123456789abcdef01234567_<64 hex secret>
```

Do **not** send `Authorization: Bearer` when using the API key unless it is a JWT; prefer **`X-Api-Key` only** for backends.

**Managing keys (JWT required, not the API key):**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/auth/api-key` | `{ "active": true, "hint": "fm_a1b2c3d4…" }` |
| `POST` | `/api/auth/api-key` | Creates or rotates key; **`201`** `{ "apiKey": "<full key>", "hint": "…" }` |
| `DELETE` | `/api/auth/api-key` | Revokes the key |

Uploads and listings performed with the API key use **your** `tenantId`, so they appear alongside files from the same account in the dashboard.

### Auth error responses

| HTTP | Meaning |
|------|---------|
| `401 Unauthorized` | Missing/invalid/expired JWT |
| `403 Forbidden` | Valid JWT but file belongs to another tenant |

---

## Validation errors

Request bodies and query strings are validated (`class-validator`). Typical failure:

- **HTTP `400 Bad Request`** — validation failures return JSON like `{ "message": "Validation failed", "errors": [ ... ] }` from `express-validator`.

---

## Auth endpoints

### `POST /api/auth/register`

Creates a **tenant** and a **user**, returns a JWT.

**Request body (JSON)**

| Field | Type | Required | Rules |
|-------|------|----------|--------|
| `email` | string | yes | Valid email |
| `password` | string | yes | Min length **8** |
| `tenantName` | string | yes | Min length 1 |
| `name` | string | no | Display name |

**Example**

```json
{
  "email": "user@example.com",
  "password": "password123",
  "tenantName": "Acme Inc",
  "name": "Jane Doe"
}
```

**Success `201 Created`**

```json
{
  "accessToken": "<jwt>",
  "tokenType": "Bearer"
}
```

**Errors**

- **`409 Conflict`** — email already registered (`message` like `"Email already registered"`).

---

### `POST /api/auth/login`

**Request body (JSON)**

| Field | Type | Required |
|-------|------|----------|
| `email` | string | yes |
| `password` | string | yes |

**Example**

```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Success `200`**

```json
{
  "accessToken": "<jwt>",
  "tokenType": "Bearer"
}
```

**Errors**

- **`401 Unauthorized`** — invalid credentials.

---

## File endpoints

All of the following require **`Authorization: Bearer <token>`**.

---

### `POST /api/files/upload/initiate`

Creates a **file** row in `pending_upload` state and returns either a **single** presigned `PUT` URL or **multipart** upload metadata.

**Request body (JSON)**

| Field | Type | Required | Rules |
|-------|------|----------|--------|
| `originalName` | string | yes | Max 512 chars |
| `sizeBytes` | number | yes | Integer ≥ 1, must not exceed server max (env `MAX_FILE_BYTES`, default 5 GiB) |
| `mimeType` | string | yes | Max 256 chars (e.g. `application/pdf`) |
| `resourceType` | string | yes | Max 128 chars (e.g. `facility`) |
| `resourceId` | string | yes | **MongoDB ObjectId** (24 hex chars) |
| `folderId` | string | no | ObjectId, if using folders |

**Example**

```json
{
  "originalName": "report.pdf",
  "sizeBytes": 2481933,
  "mimeType": "application/pdf",
  "resourceType": "facility",
  "resourceId": "507f1f77bcf86cd799439011"
}
```

**Response — single-part upload** (`sizeBytes` ≤ multipart threshold, default **5 MiB**)

```json
{
  "fileId": "<mongoObjectId>",
  "objectKey": "tenant/<tenantId>/resource/<resourceType>/<resourceId>/original/<uuid>.pdf",
  "uploadMode": "single",
  "presignedUrl": "https://...",
  "headers": {
    "Content-Type": "application/pdf"
  }
}
```

**Client:** `PUT` the raw file bytes to `presignedUrl` with header `Content-Type` exactly as returned (must match what was signed).

**Response — multipart upload** (`sizeBytes` greater than threshold)

```json
{
  "fileId": "<mongoObjectId>",
  "objectKey": "tenant/.../original/<uuid>.pdf",
  "uploadMode": "multipart",
  "uploadId": "<s3MultipartUploadId>",
  "partSizeBytes": 5242880,
  "partCount": 12
}
```

**Client:** For each part `1..partCount`, call `POST /api/files/upload/part-url`, `PUT` each part to the returned URL, collect `ETag` per part, then call `POST /api/files/upload/complete` with `parts`.

**Errors**

- **`400`** — file too large, validation failure.

---

### `POST /api/files/upload/part-url`

Returns a presigned URL to upload **one part** of a multipart upload.

**Request body (JSON)**

| Field | Type | Required |
|-------|------|----------|
| `fileId` | string | yes — ObjectId |
| `partNumber` | number | yes — integer ≥ 1 |

**Example**

```json
{
  "fileId": "674a1b2c3d4e5f6789012345",
  "partNumber": 1
}
```

**Success `200`**

```json
{
  "url": "https://...",
  "partNumber": 1
}
```

**Errors**

- **`400`** — file is not a multipart upload.
- **`404`** — file not found.

---

### `POST /api/files/upload/complete`

Finalizes the upload: for multipart, completes the S3 multipart upload; then **HeadObject** to read size/etag; enqueues a **processing** job; sets status to **`processing`**.

**Request body (JSON)**

| Field | Type | Required | Notes |
|-------|------|----------|--------|
| `fileId` | string | yes | ObjectId |
| `etag` | string | no | Not required; server uses HeadObject |
| `checksumSha256` | string | no | Optional client-computed SHA-256 hex for storage |
| `parts` | array | **required for multipart** | For multipart only |

**Multipart `parts` items**

| Field | Type |
|-------|------|
| `partNumber` | number |
| `etag` | string (ETag from part upload response; quotes stripped server-side) |

**Single-part example**

```json
{
  "fileId": "674a1b2c3d4e5f6789012345"
}
```

**Multipart example**

```json
{
  "fileId": "674a1b2c3d4e5f6789012345",
  "parts": [
    { "partNumber": 1, "etag": "\"abc123\"" },
    { "partNumber": 2, "etag": "\"def456\"" }
  ]
}
```

**Success `200`**

```json
{
  "id": "674a1b2c3d4e5f6789012345",
  "status": "processing",
  "scanStatus": "pending",
  "previewStatus": "pending"
}
```

After the worker runs, `status` becomes **`ready`**, `scanStatus` **`passed`**, `previewStatus` **`ready`** (current stub implementation).

**Errors**

- **`400`** — upload already finalized; multipart but `parts` missing.
- **`404`** — file not found.

---

### `POST /api/files/upload/abort`

Cancels a **pending** upload: aborts multipart or deletes a single uploaded object, then **deletes** the file document.

**Request body (JSON)**

| Field | Type | Required |
|-------|------|----------|
| `fileId` | string | yes — ObjectId |

**Example**

```json
{ "fileId": "674a1b2c3d4e5f6789012345" }
```

**Success `200`**

```json
{ "ok": true }
```

**Errors**

- **`400`** — upload not in `pending_upload`.
- **`404`** — not found.

---

### `GET /api/files/scopes`

Lists **distinct resource scopes** for the tenant (grouped `resourceType` + `resourceId`). Each item includes a total **file count** and up to **three** most recent files (`previewFiles`) for gallery UIs.

**Query parameters:** none.

**Success `200`**

```json
{
  "items": [
    {
      "resourceType": "facility",
      "resourceId": "507f1f77bcf86cd799439011",
      "fileCount": 12,
      "previewFiles": [
        {
          "id": "...",
          "mimeType": "image/jpeg",
          "originalName": "photo.jpg",
          "extension": "jpg",
          "status": "ready"
        }
      ]
    }
  ]
}
```

---

### `GET /api/files/count`

Returns the number of **non-deleted** files for a single resource scope (same filter as list).

**Query parameters**

| Param | Type | Required |
|-------|------|----------|
| `resource_type` | string | yes |
| `resource_id` | string | yes — MongoDB ObjectId |

**Success `200`**

```json
{ "count": 42 }
```

---

### `GET /api/files/count-all`

Returns the number of **non-deleted** files for the **tenant** (all resource scopes combined).

**Query parameters:** none.

**Success `200`**

```json
{ "count": 128 }
```

---

### `GET /api/files`

Lists non-deleted files for a resource (cursor pagination).

**Query parameters**

| Param | Type | Required | Rules |
|-------|------|----------|--------|
| `resource_type` | string | yes | e.g. `facility` |
| `resource_id` | string | yes | ObjectId |
| `limit` | number | no | 1–100, default **20** |
| `cursor` | string | no | ObjectId — return items with `_id` **less than** cursor (older page when sorting by `_id` desc) |

**Example**

```http
GET /api/files?resource_type=facility&resource_id=507f1f77bcf86cd799439011&limit=20
Authorization: Bearer <token>
```

**Success `200`**

```json
{
  "items": [
    {
      "id": "...",
      "tenantId": "...",
      "bucket": "company-files",
      "objectKey": "tenant/...",
      "originalName": "report.pdf",
      "mimeType": "application/pdf",
      "extension": "pdf",
      "sizeBytes": 2481933,
      "checksumSha256": "",
      "category": "document",
      "visibility": "private",
      "status": "ready",
      "scanStatus": "passed",
      "previewStatus": "ready",
      "versionNo": 1,
      "logicalFileId": "...",
      "resourceType": "facility",
      "resourceId": "507f1f77bcf86cd799439011",
      "folderId": null,
      "createdAt": "2026-04-03T...",
      "updatedAt": "2026-04-03T...",
      "deletedAt": null
    }
  ],
  "nextCursor": "674a..." 
}
```

`nextCursor` is `null` when there is no next page.

---

### `GET /api/files/:id`

Returns one file metadata **if not soft-deleted**.

**Success `200`** — same object shape as one element of `items` above.

**Errors**

- **`404`** — not found or deleted.

---

### `GET /api/files/:id/download-url`

Returns a **short-lived presigned GET** URL intended for **attachment** download (`Content-Disposition: attachment` when filename is set).

**Success `200`**

```json
{
  "url": "https://...",
  "expiresInSeconds": 300
}
```

**Errors**

- **`400`** — `scanStatus === infected` (`File blocked`); or file `status` not in `ready` | `uploaded` | `processing`.
- **`404`** — not found or deleted.

---

### `GET /api/files/:id/view-url`

Same as download-url but **`inline`** disposition for browser viewing when applicable.

**Success `200`**

```json
{
  "url": "https://...",
  "expiresInSeconds": 300
}
```

**Errors** — same as download-url.

---

### `DELETE /api/files/:id`

Soft delete: sets `deletedAt`, `status` to **`deleted`**.

**Success `200`**

```json
{ "ok": true }
```

**Errors**

- **`404`** — not found or already deleted.

---

### `POST /api/files/:id/restore`

Restores a soft-deleted file: clears `deletedAt`, sets `status` to **`ready`**.

**Success `200`**

```json
{ "ok": true }
```

**Errors**

- **`404`** — not found or not deleted.

---

### `POST /api/files/:id/version`

Creates a **new file version**: new `fileId`, same `logicalFileId` lineage, incremented `versionNo`, `pending_upload`. Returns the same shape as **`upload/initiate`** (single or multipart) plus `versionNo`.

**Request body (JSON)**

| Field | Type | Required | Notes |
|-------|------|----------|--------|
| `sizeBytes` | number | no | Used to choose single vs multipart; if omitted, uses previous version’s size, or forces multipart if previous size was 0 |

**Success `200` — single**

```json
{
  "fileId": "...",
  "objectKey": "...",
  "versionNo": 2,
  "uploadMode": "single",
  "presignedUrl": "https://...",
  "headers": { "Content-Type": "..." }
}
```

**Success `200` — multipart**

```json
{
  "fileId": "...",
  "objectKey": "...",
  "versionNo": 2,
  "uploadMode": "multipart",
  "uploadId": "...",
  "partSizeBytes": 5242880,
  "partCount": 10
}
```

Then complete with **`POST /api/files/upload/complete`** using the **new** `fileId`.

**Errors**

- **`404`** — base file not found or deleted.

---

## Upload flow (summary)

1. **`POST /auth/register` or `/auth/login`** → save `accessToken`.
2. **`POST /files/upload/initiate`** with metadata → `fileId` + presigned URL or multipart info.
3. Upload bytes **directly to object storage** (not to the API).
4. **`POST /files/upload/complete`** with `fileId` (and `parts` if multipart).
5. Poll **`GET /files/:id`** until `status` is **`ready`** (or use your own notifications).
6. **`GET /files/:id/download-url`** or **`view-url`** when you need a temporary link.

---

## Configuration reference (env)

| Variable | Default (typical) | Role |
|----------|-------------------|------|
| `PORT` | `3001` | HTTP port |
| `MULTIPART_THRESHOLD_BYTES` | `5242880` | Above this, initiate returns multipart mode |
| `MULTIPART_PART_SIZE_BYTES` | `5242880` | Part size hint for `partCount` |
| `MAX_FILE_BYTES` | `5368709120` | Max declared size at initiate |

---

## cURL examples

**Register**

```bash
curl -s -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"a@b.com\",\"password\":\"password123\",\"tenantName\":\"T\"}"
```

**Initiate (with token)**

```bash
curl -s -X POST http://localhost:3001/api/files/upload/initiate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"originalName\":\"x.pdf\",\"sizeBytes\":1000,\"mimeType\":\"application/pdf\",\"resourceType\":\"facility\",\"resourceId\":\"507f1f77bcf86cd799439011\"}"
```

**Complete**

```bash
curl -s -X POST http://localhost:3001/api/files/upload/complete \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"fileId\":\"<fileId>\"}"
```
