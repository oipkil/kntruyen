import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  computeSliceRanges,
  deleteLocalFiles,
  processBannerImage,
  processChapterImage,
  processChapterImages,
  processCoverImage,
} from '../src/lib/imageProcessor.js';
import { AppError } from '../src/middlewares/errorHandler.js';

async function createSolidPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 64, g: 128, b: 192 },
    },
  })
    .png()
    .toBuffer();
}

describe('lib/imageProcessor (BR-009, BR-010, BR-011, EX-016)', () => {
  let tempUploadDir: string;

  beforeEach(async () => {
    tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wedtruyen-img-test-'));
  });

  afterEach(async () => {
    await fs.rm(tempUploadDir, { recursive: true, force: true });
  });

  it('computes vertical slice ranges and merges thin remainders < 100px', () => {
    expect(computeSliceRanges(7500)).toEqual([
      { top: 0, height: 4000 },
      { top: 4000, height: 3500 },
    ]);

    expect(computeSliceRanges(4050)).toEqual([{ top: 0, height: 4050 }]);

    expect(computeSliceRanges(8099)).toEqual([
      { top: 0, height: 4000 },
      { top: 4000, height: 4099 },
    ]);

    expect(computeSliceRanges(8100)).toEqual([
      { top: 0, height: 4000 },
      { top: 4000, height: 4000 },
      { top: 8000, height: 100 },
    ]);
  });

  it('resizes 1200x9000 image to 1000px width and slices into 1000x4000 + 1000x3500 WebP (TC-032)', async () => {
    const tallBuffer = await createSolidPng(1200, 9000);
    const pages = await processChapterImage(tallBuffer, { uploadDir: tempUploadDir });

    expect(pages).toHaveLength(2);
    expect(pages[0].width).toBe(1000);
    expect(pages[0].height).toBe(4000);
    expect(pages[0].imageUrl).toMatch(/^\/uploads\/chapters\/[0-9a-f-]+\.webp$/);

    expect(pages[1].width).toBe(1000);
    expect(pages[1].height).toBe(3500);
    expect(pages[1].imageUrl).toMatch(/^\/uploads\/chapters\/[0-9a-f-]+\.webp$/);

    // Verify actual written WebP files on disk (read into buffer to avoid Windows libvips file lock)
    for (const page of pages) {
      const diskPath = path.join(tempUploadDir, page.imageUrl.replace(/^\/uploads\//, ''));
      const fileBuffer = await fs.readFile(diskPath);
      const meta = await sharp(fileBuffer).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(page.width);
      expect(meta.height).toBe(page.height);
    }
  });

  it('merges remainder < 100px into preceding slice for 1000x4050 image (BR-011)', async () => {
    const imgBuffer = await createSolidPng(1000, 4050);
    const pages = await processChapterImage(imgBuffer, { uploadDir: tempUploadDir });

    expect(pages).toHaveLength(1);
    expect(pages[0].width).toBe(1000);
    expect(pages[0].height).toBe(4050);
  });

  it('does not upscale images narrower than 1000px', async () => {
    const smallBuffer = await createSolidPng(600, 800);
    const pages = await processChapterImage(smallBuffer, { uploadDir: tempUploadDir });

    expect(pages).toHaveLength(1);
    expect(pages[0].width).toBe(600);
    expect(pages[0].height).toBe(800);
  });

  it('sorts uploaded chapter files naturally by filename (TC-031)', async () => {
    const files = [
      { originalname: '10.png', buffer: await createSolidPng(300, 200) },
      { originalname: '2.png', buffer: await createSolidPng(200, 200) },
      { originalname: '1.png', buffer: await createSolidPng(100, 200) },
    ];

    const results = await processChapterImages(files, { uploadDir: tempUploadDir });
    expect(results.map((r) => r.width)).toEqual([100, 200, 300]);
  });

  it('rejects fake/corrupt image file with INVALID_IMAGE_FILE and cleans up batch files (TC-034, EX-016)', async () => {
    const validImg = await createSolidPng(400, 400);
    const fakeImg = Buffer.from('not an image', 'utf-8');

    await expect(
      processChapterImages(
        [
          { originalname: '1.png', buffer: validImg },
          { originalname: 'hack.jpg', buffer: fakeImg },
        ],
        { uploadDir: tempUploadDir },
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_IMAGE_FILE',
    });

    // Verify no orphan .webp files were left behind in chapters/
    const chaptersDir = path.join(tempUploadDir, 'chapters');
    const remaining = await fs.readdir(chaptersDir);
    expect(remaining).toEqual([]);
  });

  it('throws AppError INVALID_IMAGE_FILE for single fake image', async () => {
    const fakeImg = Buffer.from('<script>alert(1)</script>', 'utf-8');

    let caught: unknown;
    try {
      await processChapterImage(fakeImg, { uploadDir: tempUploadDir });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).statusCode).toBe(400);
    expect((caught as AppError).code).toBe('INVALID_IMAGE_FILE');
  });

  it('processes cover (max 600px) and banner (max 1200px) images as WebP', async () => {
    const coverBuf = await createSolidPng(1000, 1500);
    const cover = await processCoverImage(coverBuf, { uploadDir: tempUploadDir });
    expect(cover.width).toBe(600);
    expect(cover.height).toBe(900);
    expect(cover.imageUrl).toMatch(/^\/uploads\/covers\/[0-9a-f-]+\.webp$/);

    const bannerBuf = await createSolidPng(1600, 400);
    const banner = await processBannerImage(bannerBuf, { uploadDir: tempUploadDir });
    expect(banner.width).toBe(1200);
    expect(banner.height).toBe(300);
    expect(banner.imageUrl).toMatch(/^\/uploads\/banners\/[0-9a-f-]+\.webp$/);
  });

  it('safely deletes local files, ignores ENOENT, external URLs, and path traversal', async () => {
    const coverBuf = await createSolidPng(300, 400);
    const cover = await processCoverImage(coverBuf, { uploadDir: tempUploadDir });
    const coverDiskPath = path.join(tempUploadDir, cover.imageUrl.replace(/^\/uploads\//, ''));

    await expect(fs.access(coverDiskPath)).resolves.toBeUndefined();

    await deleteLocalFiles(
      [
        cover.imageUrl,
        '/uploads/covers/does-not-exist.webp',
        'https://example.com/image.jpg',
        '/uploads/../../outside.txt',
      ],
      tempUploadDir,
    );

    await expect(fs.access(coverDiskPath)).rejects.toThrow();
  });
});
