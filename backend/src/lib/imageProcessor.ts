import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { AppError } from '../middlewares/errorHandler.js';
import { naturalSort } from './text.js';

export const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif']);
export const MAX_IMAGE_FILE_SIZE = 15 * 1024 * 1024; // 15MB (BR-009 / EX-017)
export const MAX_CHAPTER_UPLOAD_FILES = 100; // 100 files / request (BR-009 / EX-017)

export const CHAPTER_MAX_WIDTH = 1000;
export const CHAPTER_SLICE_HEIGHT = 4000;
export const CHAPTER_MIN_REMAINDER = 100;
export const CHAPTER_WEBP_QUALITY = 82;

export const COVER_MAX_WIDTH = 600;
export const COVER_WEBP_QUALITY = 82;

export const BANNER_MAX_WIDTH = 1200;
export const BANNER_WEBP_QUALITY = 85;

export interface ImageProcessOptions {
  uploadDir?: string;
}

export interface ProcessedImageResult {
  imageUrl: string;
  width: number;
  height: number;
}

export interface SliceRange {
  top: number;
  height: number;
}

export interface UploadFileInput {
  buffer: Buffer;
  originalname?: string;
}

export function getUploadRoot(overrideDir?: string): string {
  const target = overrideDir ?? process.env.UPLOAD_DIR ?? './uploads';
  return path.resolve(target);
}

/**
 * BR-009 / EX-016: Validate image magic bytes and format via sharp metadata.
 */
export async function validateImageBuffer(
  buffer: Buffer,
): Promise<{ format: string; width: number; height: number; orientation?: number }> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(
      400,
      'INVALID_IMAGE_FILE',
      'File tải lên rỗng hoặc không phải là ảnh hợp lệ.',
    );
  }

  try {
    const metadata = await sharp(buffer, { limitInputPixels: false }).metadata();
    if (
      !metadata.format ||
      !ALLOWED_IMAGE_FORMATS.has(metadata.format) ||
      !metadata.width ||
      !metadata.height
    ) {
      throw new AppError(
        400,
        'INVALID_IMAGE_FILE',
        'Định dạng ảnh không được hỗ trợ (chỉ chấp nhận JPEG, PNG, WebP, AVIF).',
      );
    }

    return {
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
      orientation: metadata.orientation,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      400,
      'INVALID_IMAGE_FILE',
      'File tải lên không phải là ảnh hợp lệ hoặc đã bị hỏng.',
    );
  }
}

/**
 * BR-011: Compute vertical slice ranges for tall Webtoon strips.
 * Slices into chunks of maxSliceHeight (default 4000px); if remainder < minRemainder (default 100px),
 * merges it into the preceding slice (<= 4099px).
 */
export function computeSliceRanges(
  totalHeight: number,
  maxSliceHeight: number = CHAPTER_SLICE_HEIGHT,
  minRemainder: number = CHAPTER_MIN_REMAINDER,
): SliceRange[] {
  if (totalHeight <= 0) {
    return [];
  }
  if (totalHeight <= maxSliceHeight) {
    return [{ top: 0, height: totalHeight }];
  }

  const slices: SliceRange[] = [];
  let top = 0;

  while (top < totalHeight) {
    const remaining = totalHeight - top;
    if (remaining <= maxSliceHeight) {
      slices.push({ top, height: remaining });
      break;
    }

    const afterThisSlice = remaining - maxSliceHeight;
    if (afterThisSlice < minRemainder) {
      slices.push({ top, height: remaining });
      break;
    }

    slices.push({ top, height: maxSliceHeight });
    top += maxSliceHeight;
  }

  return slices;
}

async function ensureSubDir(uploadRoot: string, subDir: 'covers' | 'chapters' | 'banners'): Promise<string> {
  const dir = path.join(uploadRoot, subDir);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/**
 * BR-009 / BR-011: Process a single chapter image:
 * - Validate magic bytes
 * - Resize to max width 1000px (withoutEnlargement)
 * - If resized height <= 4000px: save single .webp (quality 82)
 * - If resized height > 4000px: slice vertically and save each slice as .webp (quality 82)
 */
export async function processChapterImage(
  buffer: Buffer,
  options?: ImageProcessOptions,
): Promise<ProcessedImageResult[]> {
  const meta = await validateImageBuffer(buffer);
  const uploadRoot = getUploadRoot(options?.uploadDir);
  const chaptersDir = await ensureSubDir(uploadRoot, 'chapters');

  const swapsDimensions = meta.orientation !== undefined && [5, 6, 7, 8].includes(meta.orientation);
  const orientedWidth = swapsDimensions ? meta.height : meta.width;
  const orientedHeight = swapsDimensions ? meta.width : meta.height;

  const estimatedHeight =
    orientedWidth > CHAPTER_MAX_WIDTH
      ? Math.round(orientedHeight * (CHAPTER_MAX_WIDTH / orientedWidth))
      : orientedHeight;

  const createdUrls: string[] = [];

  try {
    if (estimatedHeight <= CHAPTER_SLICE_HEIGHT) {
      const filename = `${crypto.randomUUID()}.webp`;
      const outputPath = path.join(chaptersDir, filename);
      const imageUrl = `/uploads/chapters/${filename}`;

      const info = await sharp(buffer, { limitInputPixels: false })
        .rotate()
        .resize({ width: CHAPTER_MAX_WIDTH, withoutEnlargement: true })
        .webp({ quality: CHAPTER_WEBP_QUALITY })
        .toFile(outputPath);

      createdUrls.push(imageUrl);
      return [{ imageUrl, width: info.width, height: info.height }];
    }

    // Tall strip (> 4000px): decode resized raw pixels once, then extract each slice
    const { data, info } = await sharp(buffer, { limitInputPixels: false })
      .rotate()
      .resize({ width: CHAPTER_MAX_WIDTH, withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const slices = computeSliceRanges(info.height, CHAPTER_SLICE_HEIGHT, CHAPTER_MIN_REMAINDER);
    const results: ProcessedImageResult[] = [];

    for (const slice of slices) {
      const filename = `${crypto.randomUUID()}.webp`;
      const outputPath = path.join(chaptersDir, filename);
      const imageUrl = `/uploads/chapters/${filename}`;

      await sharp(data, {
        raw: {
          width: info.width,
          height: info.height,
          channels: info.channels,
        },
        limitInputPixels: false,
      })
        .extract({
          left: 0,
          top: slice.top,
          width: info.width,
          height: slice.height,
        })
        .webp({ quality: CHAPTER_WEBP_QUALITY })
        .toFile(outputPath);

      createdUrls.push(imageUrl);
      results.push({
        imageUrl,
        width: info.width,
        height: slice.height,
      });
    }

    return results;
  } catch (err) {
    await deleteLocalFiles(createdUrls, uploadRoot);
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(400, 'INVALID_IMAGE_FILE', 'Không thể xử lý file ảnh tải lên.');
  }
}

/**
 * BR-009 / BR-010 / BR-011 / EX-016:
 * Sort chapter upload files naturally (default true), process all images,
 * and roll back (delete) every newly created .webp file if any file in the batch fails.
 */
export async function processChapterImages(
  files: readonly UploadFileInput[],
  options?: ImageProcessOptions & { sortByName?: boolean },
): Promise<ProcessedImageResult[]> {
  if (files.length === 0) {
    return [];
  }

  const orderedFiles =
    options?.sortByName === false
      ? [...files]
      : naturalSort(files, (file) => file.originalname ?? '');

  const uploadRoot = getUploadRoot(options?.uploadDir);
  const allResults: ProcessedImageResult[] = [];

  try {
    for (const file of orderedFiles) {
      const sliced = await processChapterImage(file.buffer, { uploadDir: uploadRoot });
      allResults.push(...sliced);
    }
    return allResults;
  } catch (err) {
    await deleteLocalFiles(
      allResults.map((item) => item.imageUrl),
      uploadRoot,
    );
    throw err;
  }
}

/**
 * BR-011: Process story cover image (max width 600px, WebP quality 82, saved in /uploads/covers/).
 */
export async function processCoverImage(
  buffer: Buffer,
  options?: ImageProcessOptions,
): Promise<ProcessedImageResult> {
  await validateImageBuffer(buffer);
  const uploadRoot = getUploadRoot(options?.uploadDir);
  const coversDir = await ensureSubDir(uploadRoot, 'covers');

  const filename = `${crypto.randomUUID()}.webp`;
  const outputPath = path.join(coversDir, filename);
  const imageUrl = `/uploads/covers/${filename}`;

  const info = await sharp(buffer, { limitInputPixels: false })
    .rotate()
    .resize({ width: COVER_MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: COVER_WEBP_QUALITY })
    .toFile(outputPath);

  return {
    imageUrl,
    width: info.width,
    height: info.height,
  };
}

/**
 * BR-011: Process banner image (max width 1200px, WebP quality 85, saved in /uploads/banners/).
 */
export async function processBannerImage(
  buffer: Buffer,
  options?: ImageProcessOptions,
): Promise<ProcessedImageResult> {
  await validateImageBuffer(buffer);
  const uploadRoot = getUploadRoot(options?.uploadDir);
  const bannersDir = await ensureSubDir(uploadRoot, 'banners');

  const filename = `${crypto.randomUUID()}.webp`;
  const outputPath = path.join(bannersDir, filename);
  const imageUrl = `/uploads/banners/${filename}`;

  const info = await sharp(buffer, { limitInputPixels: false })
    .rotate()
    .resize({ width: BANNER_MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: BANNER_WEBP_QUALITY })
    .toFile(outputPath);

  return {
    imageUrl,
    width: info.width,
    height: info.height,
  };
}

/**
 * ERD Section 3 / CR-07: Safely delete local uploaded files inside uploadDir.
 * Ignores non-local URLs, blocks path traversal, and silently ignores ENOENT.
 */
export async function deleteLocalFiles(
  urlsOrPaths: readonly string[],
  overrideDir?: string,
): Promise<void> {
  const uploadRoot = getUploadRoot(overrideDir);
  const normalizedRoot = uploadRoot.endsWith(path.sep) ? uploadRoot : `${uploadRoot}${path.sep}`;

  for (const item of urlsOrPaths) {
    if (!item || !item.startsWith('/uploads/')) {
      continue;
    }

    const relativePart = item.slice('/uploads/'.length);
    const resolvedPath = path.resolve(uploadRoot, relativePart);

    // Path traversal guard: must remain strictly inside uploadRoot
    if (!resolvedPath.startsWith(normalizedRoot)) {
      continue;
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
}

/**
 * BR-009 / EX-017: Multer middleware factory for single image upload (cover / banner).
 */
export function createSingleImageUpload(): multer.Multer {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_IMAGE_FILE_SIZE,
      files: 1,
    },
  });
}

/**
 * BR-009 / EX-017: Multer middleware factory for chapter pages upload (up to 100 files, 15MB each).
 */
export function createChapterPagesUpload(): multer.Multer {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_IMAGE_FILE_SIZE,
      files: MAX_CHAPTER_UPLOAD_FILES,
    },
  });
}
