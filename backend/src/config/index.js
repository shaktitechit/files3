/**
 * Environment-driven settings (loaded once at process start).
 */
require("dotenv").config();

const num = (v, fallback) => {
  const n = parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
};

const optStr = (v) => {
  const s = (v ?? "").trim();
  return s ? s : undefined;
};

const parseCorsOrigins = (v) => {
  const raw = optStr(v) ?? "http://localhost:3000";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
};

module.exports = {
  port: num(process.env.PORT, 3001),
  mongodbUri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/filemanagement",
  jwtSecret: process.env.JWT_SECRET ?? "dev-secret-change-me",
  allowPublicRegister: optStr(process.env.ALLOW_PUBLIC_REGISTER) === "true",
  admin: {
    email: optStr(process.env.ADMIN_EMAIL),
    password: optStr(process.env.ADMIN_PASSWORD),
    tenantName: optStr(process.env.ADMIN_TENANT_NAME) ?? "Admin Workspace",
  },
  corsOrigin: parseCorsOrigins(process.env.CORS_ORIGIN),
  redis: {
    host: process.env.REDIS_HOST ?? "localhost",
    port: num(process.env.REDIS_PORT, 6379),
  },
  s3: (() => {
    const provider = (optStr(process.env.STORAGE_PROVIDER) ?? "").toLowerCase();
    const autoConfigureCorsEnv = optStr(process.env.S3_AUTO_CONFIGURE_CORS);
    if (provider === "aws") {
      return {
        provider: "aws",
        endpoint: undefined,
        publicEndpoint: undefined,
        region: optStr(process.env.AWS_S3_REGION) ?? optStr(process.env.S3_REGION) ?? "us-east-1",
        accessKey: optStr(process.env.AWS_S3_ACCESS_KEY) ?? optStr(process.env.S3_ACCESS_KEY),
        secretKey: optStr(process.env.AWS_S3_SECRET_KEY) ?? optStr(process.env.S3_SECRET_KEY),
        bucket: optStr(process.env.AWS_S3_BUCKET) ?? optStr(process.env.S3_BUCKET),
        forcePathStyle: false,
        autoConfigureCors: autoConfigureCorsEnv === "true",
      };
    }

    if (provider === "minio") {
      const endpoint =
        optStr(process.env.MINIO_ENDPOINT) ??
        optStr(process.env.S3_ENDPOINT) ??
        "http://127.0.0.1:9000";
      const publicEndpoint =
        optStr(process.env.MINIO_PUBLIC_ENDPOINT) ??
        optStr(process.env.S3_PUBLIC_ENDPOINT) ??
        (endpoint.includes("://minio")
          ? endpoint.replace("://minio", "://localhost")
          : endpoint);
      return {
        provider: "minio",
        endpoint,
        publicEndpoint,
        region: optStr(process.env.MINIO_REGION) ?? optStr(process.env.S3_REGION) ?? "us-east-1",
        accessKey: optStr(process.env.MINIO_ACCESS_KEY) ?? optStr(process.env.S3_ACCESS_KEY) ?? "minioadmin",
        secretKey: optStr(process.env.MINIO_SECRET_KEY) ?? optStr(process.env.S3_SECRET_KEY) ?? "minioadmin",
        bucket: optStr(process.env.MINIO_BUCKET) ?? optStr(process.env.S3_BUCKET) ?? "company-files",
        forcePathStyle: true,
        autoConfigureCors: autoConfigureCorsEnv !== "false",
      };
    }

    const endpoint = optStr(process.env.S3_ENDPOINT);
    const publicEndpoint =
      optStr(process.env.S3_PUBLIC_ENDPOINT) ??
      (endpoint && endpoint.includes("://minio")
        ? endpoint.replace("://minio", "://localhost")
        : endpoint);
    const forcePathStyleEnv = optStr(process.env.S3_FORCE_PATH_STYLE);
    const forcePathStyle =
      forcePathStyleEnv !== undefined
        ? forcePathStyleEnv !== "false"
        : Boolean(endpoint);
    return {
      provider: endpoint ? "custom" : "aws",
      endpoint,
      publicEndpoint,
      region: optStr(process.env.S3_REGION) ?? "us-east-1",
      accessKey: optStr(process.env.S3_ACCESS_KEY) ?? "minioadmin",
      secretKey: optStr(process.env.S3_SECRET_KEY) ?? "minioadmin",
      bucket: optStr(process.env.S3_BUCKET) ?? "company-files",
      forcePathStyle,
      autoConfigureCors:
        autoConfigureCorsEnv !== undefined ? autoConfigureCorsEnv === "true" : Boolean(endpoint),
    };
  })(),
  upload: {
    multipartThresholdBytes: num(
      process.env.MULTIPART_THRESHOLD_BYTES,
      5 * 1024 * 1024,
    ),
    multipartPartSizeBytes: num(
      process.env.MULTIPART_PART_SIZE_BYTES,
      5 * 1024 * 1024,
    ),
    maxFileBytes: num(process.env.MAX_FILE_BYTES, 5 * 1024 * 1024 * 1024),
  },
};
