const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export type AuthTokens = { accessToken: string; tokenType: string };

export type FileItem = {
  id: string;
  originalName: string;
  mimeType: string;
  extension?: string;
  sizeBytes: number;
  status: string;
  scanStatus: string;
  previewStatus: string;
  category?: string;
  createdAt?: string;
  updatedAt?: string;
};

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export async function parseApiError(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text) as {
      message?: string;
      errors?: Array<{ msg?: string; path?: string }>;
    };
    if (j.message === 'Validation failed' && j.errors?.length) {
      const first = j.errors[0];
      const detail = first?.msg ?? JSON.stringify(first);
      return `${j.message}: ${detail}`;
    }
    return j.message ?? text;
  } catch {
    return text || res.statusText;
  }
}

export async function apiRegister(body: {
  email: string;
  password: string;
  name?: string;
  tenantName: string;
}): Promise<AuthTokens> {
  const res = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function apiLogin(body: { email: string; password: string }): Promise<AuthTokens> {
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

/** Same user/tenant as JWT; use `X-Api-Key` on `/api/files/*` from another backend. */
export type ApiKeyStatus = { active: boolean; hint: string | null };
export type ApiKeyCreateResponse = { apiKey: string; hint: string };

export async function getApiKeyStatus(token: string): Promise<ApiKeyStatus> {
  const res = await fetch(`${base}/auth/api-key`, { headers: authHeaders(token) });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function createApiKey(token: string): Promise<ApiKeyCreateResponse> {
  const res = await fetch(`${base}/auth/api-key`, { method: 'POST', headers: authHeaders(token) });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function revokeApiKey(token: string): Promise<void> {
  const res = await fetch(`${base}/auth/api-key`, { method: 'DELETE', headers: authHeaders(token) });
  if (!res.ok) throw new Error(await parseApiError(res));
}

/** Header map for server-side scripts calling the file API with a per-user key. */
export function apiKeyHeaders(apiKey: string): HeadersInit {
  return { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' };
}

export async function initiateUpload(
  token: string,
  body: {
    originalName: string;
    sizeBytes: number;
    mimeType: string;
    resourceType: string;
    resourceId: string;
  },
) {
  const res = await fetch(`${base}/files/upload/initiate`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json() as Promise<{
    fileId: string;
    objectKey: string;
    uploadMode: 'single' | 'multipart';
    presignedUrl?: string;
    headers?: Record<string, string>;
    uploadId?: string;
    partSizeBytes?: number;
    partCount?: number;
    /** Max size for single-part upload; larger files need multipart API */
    singlePartMaxBytes?: number;
  }>;
}

export async function completeUpload(
  token: string,
  body: { fileId: string; etag?: string; checksumSha256?: string; parts?: { partNumber: number; etag: string }[] },
) {
  const res = await fetch(`${base}/files/upload/complete`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export type ScopePreviewFile = {
  id: string;
  mimeType: string;
  originalName: string;
  extension?: string;
  status: string;
};

export type ScopeSummary = {
  resourceType: string;
  resourceId: string;
  fileCount: number;
  previewFiles: ScopePreviewFile[];
};

export async function listScopes(token: string): Promise<{ items: ScopeSummary[] }> {
  const res = await fetch(`${base}/files/scopes`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

/** Exact count for one resource scope via `GET /api/files/count` (MongoDB countDocuments). */
export async function getFileCountForScope(
  token: string,
  resourceType: string,
  resourceId: string,
): Promise<number> {
  const rt = resourceType.trim();
  const rid = resourceId.trim().toLowerCase();
  const q = new URLSearchParams({ resource_type: rt, resource_id: rid });
  const res = await fetch(`${base}/files/count?${q.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  const data = (await res.json()) as { count: number };
  return typeof data.count === 'number' ? data.count : 0;
}

/** Total non-deleted files for your tenant (all scopes). */
export async function getTotalFileCount(token: string): Promise<number> {
  const res = await fetch(`${base}/files/count-all`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  const data = (await res.json()) as { count: number };
  return typeof data.count === 'number' ? data.count : 0;
}

export async function listFiles(
  token: string,
  params: { resource_type: string; resource_id: string; limit?: number; cursor?: string },
) {
  const q = new URLSearchParams({
    resource_type: params.resource_type,
    resource_id: params.resource_id,
  });
  if (params.limit) q.set('limit', String(params.limit));
  if (params.cursor) q.set('cursor', params.cursor);
  const res = await fetch(`${base}/files?${q.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json() as Promise<{
    items: FileItem[];
    nextCursor: string | null;
  }>;
}

export async function getFile(token: string, id: string): Promise<FileItem & Record<string, unknown>> {
  const res = await fetch(`${base}/files/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function getViewUrl(token: string, id: string) {
  const res = await fetch(`${base}/files/${id}/view-url`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json() as Promise<{ url: string; expiresInSeconds: number }>;
}

export async function getDownloadUrl(token: string, id: string) {
  const res = await fetch(`${base}/files/${id}/download-url`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json() as Promise<{ url: string; expiresInSeconds: number }>;
}

export async function deleteFile(token: string, id: string) {
  const res = await fetch(`${base}/files/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json() as Promise<{ ok: boolean }>;
}

export async function restoreFile(token: string, id: string) {
  const res = await fetch(`${base}/files/${id}/restore`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json() as Promise<{ ok: boolean }>;
}

export type MeResponse = {
  userId: string;
  email: string;
  name: string | null;
  tenantId: string;
  role: 'admin' | 'member';
  status: 'active' | 'disabled';
};

export async function getMe(token: string): Promise<MeResponse> {
  const res = await fetch(`${base}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export type AdminOverview = {
  tenants: number;
  users: number;
  files: number;
  totalBytes: number;
};

export type AdminTenant = {
  id: string;
  name: string;
  status: 'active' | 'suspended';
  userCount: number;
  fileCount: number;
  totalBytes: number;
  createdAt?: string;
};

export type AdminUser = {
  id: string;
  email: string;
  name: string | null;
  role: 'admin' | 'member';
  status: 'active' | 'disabled';
  tenantId: string;
  tenantName: string | null;
  apiKeyActive: boolean;
  apiKeyHint: string | null;
  createdAt?: string;
};

export async function adminGetOverview(token: string): Promise<AdminOverview> {
  const res = await fetch(`${base}/admin/overview`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminListTenants(token: string): Promise<{ items: AdminTenant[] }> {
  const res = await fetch(`${base}/admin/tenants`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminCreateTenant(token: string, body: { name: string }): Promise<AdminTenant> {
  const res = await fetch(`${base}/admin/tenants`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminUpdateTenant(
  token: string,
  id: string,
  body: { name?: string; status?: 'active' | 'suspended' },
): Promise<AdminTenant> {
  const res = await fetch(`${base}/admin/tenants/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminListUsers(token: string): Promise<{ items: AdminUser[] }> {
  const res = await fetch(`${base}/admin/users`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminCreateUser(
  token: string,
  body: { email: string; password: string; tenantId: string; name?: string; role?: 'admin' | 'member' },
): Promise<AdminUser> {
  const res = await fetch(`${base}/admin/users`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminUpdateUser(
  token: string,
  id: string,
  body: { name?: string; role?: 'admin' | 'member'; status?: 'active' | 'disabled'; tenantId?: string; password?: string },
): Promise<AdminUser> {
  const res = await fetch(`${base}/admin/users/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminCreateUserApiKey(token: string, id: string): Promise<ApiKeyCreateResponse> {
  const res = await fetch(`${base}/admin/users/${id}/api-key`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminRevokeUserApiKey(token: string, id: string): Promise<void> {
  const res = await fetch(`${base}/admin/users/${id}/api-key`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
}

export type PortalIconName = 'hard-drive' | 'folder' | 'cloud' | 'shield' | 'database' | 'box';

export type PortalSettings = {
  portalName: string;
  logoUrl: string;
  iconName: PortalIconName;
  faviconUrl: string;
};

export async function getPortalSettings(): Promise<PortalSettings> {
  const res = await fetch(`${base}/auth/portal-settings`, { cache: 'no-store' });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}

export async function adminUpdatePortalSettings(
  token: string,
  body: Partial<PortalSettings>,
): Promise<PortalSettings> {
  const res = await fetch(`${base}/admin/settings`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res));
  return res.json();
}
