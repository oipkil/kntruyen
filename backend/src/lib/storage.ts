import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export interface S3ClientLike {
  send(command: PutObjectCommand | DeleteObjectCommand): Promise<unknown>;
}

export interface StorageUploadInput {
  key: string;
  buffer: Buffer;
  contentType: string;
}

export interface StorageServiceDeps {
  uploadDir?: string;
  env?: NodeJS.ProcessEnv;
  s3Client?: S3ClientLike;
}

export interface StorageService {
  readonly mode: 'r2' | 'local';
  uploadBuffer(input: StorageUploadInput): Promise<string>;
  deleteByUrls(urls: readonly string[]): Promise<void>;
  isManagedUrl(url: string): boolean;
}

function getTrimmedEnv(env: NodeJS.ProcessEnv, key: string): string {
  return (env[key] ?? '').trim();
}

export function resolveUploadRoot(overrideDir?: string, env: NodeJS.ProcessEnv = process.env): string {
  const target = overrideDir ?? env.UPLOAD_DIR ?? './uploads';
  return path.resolve(target);
}

/**
 * BR-047: R2 is only enabled when all 5 R2_* env vars are provided.
 */
export function getR2Config(env: NodeJS.ProcessEnv = process.env): R2Config | null {
  const accountId = getTrimmedEnv(env, 'R2_ACCOUNT_ID');
  const accessKeyId = getTrimmedEnv(env, 'R2_ACCESS_KEY_ID');
  const secretAccessKey = getTrimmedEnv(env, 'R2_SECRET_ACCESS_KEY');
  const bucketName = getTrimmedEnv(env, 'R2_BUCKET_NAME');
  const rawPublicUrl = getTrimmedEnv(env, 'R2_PUBLIC_URL');

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !rawPublicUrl) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl: rawPublicUrl.replace(/\/+$/, ''),
  };
}

export function isR2Configured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getR2Config(env) !== null;
}

export function isManagedStorageUrl(
  url: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!url) {
    return false;
  }
  if (url.startsWith('/uploads/')) {
    return true;
  }
  const r2Config = getR2Config(env);
  if (r2Config && url.startsWith(`${r2Config.publicUrl}/`)) {
    return true;
  }
  return false;
}

function normalizeObjectKey(rawKey: string): string {
  const normalized = rawKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..')) {
    throw new Error(`Invalid storage key: ${rawKey}`);
  }
  return normalized;
}

export function createStorageService(deps?: StorageServiceDeps): StorageService {
  const env = deps?.env ?? process.env;
  const r2Config = getR2Config(env);
  const uploadRoot = resolveUploadRoot(deps?.uploadDir, env);
  const normalizedRoot = uploadRoot.endsWith(path.sep) ? uploadRoot : `${uploadRoot}${path.sep}`;

  let s3Client: S3ClientLike | null = deps?.s3Client ?? null;

  function getS3Client(): S3ClientLike {
    if (s3Client) {
      return s3Client;
    }
    if (!r2Config) {
      throw new Error('R2 storage is not configured.');
    }
    s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${r2Config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: r2Config.accessKeyId,
        secretAccessKey: r2Config.secretAccessKey,
      },
    });
    return s3Client;
  }

  async function deleteLocalFile(url: string): Promise<void> {
    if (!url.startsWith('/uploads/')) {
      return;
    }
    const relativePart = url.slice('/uploads/'.length);
    const resolvedPath = path.resolve(uploadRoot, relativePart);

    // Path traversal guard: must remain strictly inside uploadRoot
    if (!resolvedPath.startsWith(normalizedRoot)) {
      return;
    }

    try {
      await fs.unlink(resolvedPath);
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  return {
    mode: r2Config ? 'r2' : 'local',

    async uploadBuffer(input: StorageUploadInput): Promise<string> {
      const key = normalizeObjectKey(input.key);

      if (r2Config) {
        const client = getS3Client();
        await client.send(
          new PutObjectCommand({
            Bucket: r2Config.bucketName,
            Key: key,
            Body: input.buffer,
            ContentType: input.contentType,
            CacheControl: 'public, max-age=31536000, immutable',
          }),
        );
        return `${r2Config.publicUrl}/${key}`;
      }

      const destPath = path.resolve(uploadRoot, key);
      if (!destPath.startsWith(normalizedRoot)) {
        throw new Error(`Storage destination escapes uploadDir: ${key}`);
      }
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, input.buffer);
      return `/uploads/${key}`;
    },

    async deleteByUrls(urls: readonly string[]): Promise<void> {
      for (const item of urls) {
        if (!item) {
          continue;
        }
        if (item.startsWith('/uploads/')) {
          await deleteLocalFile(item);
          continue;
        }
        if (r2Config && item.startsWith(`${r2Config.publicUrl}/`)) {
          const key = item.slice(r2Config.publicUrl.length + 1);
          if (key && !key.includes('..')) {
            const client = getS3Client();
            await client.send(
              new DeleteObjectCommand({
                Bucket: r2Config.bucketName,
                Key: key,
              }),
            );
          }
        }
      }
    },

    isManagedUrl(url: string): boolean {
      if (url.startsWith('/uploads/')) {
        return true;
      }
      if (r2Config && url.startsWith(`${r2Config.publicUrl}/`)) {
        return true;
      }
      return false;
    },
  };
}
