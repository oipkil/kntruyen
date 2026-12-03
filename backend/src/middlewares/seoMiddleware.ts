import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { PublicService } from '../services/publicService.js';
import type { StoryMetaDto } from '../types/api.js';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function injectStoryOgTags(html: string, meta: StoryMetaDto): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDescription = escapeHtml(meta.description);
  const safeUrl = escapeHtml(meta.url);
  const safeType = escapeHtml(meta.type);

  const metaTags = [
    `<meta name="description" content="${safeDescription}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDescription}" />`,
    `<meta property="og:type" content="${safeType}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
  ];

  if (meta.image) {
    metaTags.push(`<meta property="og:image" content="${escapeHtml(meta.image)}" />`);
  }

  let output = html;
  const titleTag = `<title>${safeTitle} | WedTruyen</title>`;
  if (/<title>[\s\S]*?<\/title>/i.test(output)) {
    output = output.replace(/<title>[\s\S]*?<\/title>/i, titleTag);
  } else {
    metaTags.unshift(titleTag);
  }

  const injectedBlock = `    ${metaTags.join('\n    ')}\n`;
  if (/<\/head>/i.test(output)) {
    return output.replace(/<\/head>/i, `${injectedBlock}</head>`);
  }

  return `${injectedBlock}${output}`;
}

export interface CreateSeoMiddlewareOptions {
  publicService: PublicService;
  frontendDistDir?: string;
}

const STORY_PAGE_PATTERN = /^\/(?:stories|truyen)\/([^/]+)\/?$/;

export function createSeoMiddleware(options: CreateSeoMiddlewareOptions): RequestHandler {
  const distDir =
    options.frontendDistDir ?? path.resolve(process.cwd(), '..', 'frontend', 'dist');
  const indexHtmlPath = path.join(distDir, 'index.html');

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (req.method !== 'GET') {
      next();
      return;
    }

    const match = STORY_PAGE_PATTERN.exec(req.path);
    if (!match || !match[1]) {
      next();
      return;
    }

    if (!fs.existsSync(indexHtmlPath)) {
      next();
      return;
    }

    try {
      const slug = decodeURIComponent(match[1]);
      const host = req.get('host');
      const baseUrl = host ? `${req.protocol}://${host}` : undefined;
      const meta = await options.publicService.getStoryMeta(slug, baseUrl);
      const html = await fs.promises.readFile(indexHtmlPath, 'utf8');
      const injected = injectStoryOgTags(html, meta);
      res.status(200).type('html').send(injected);
    } catch {
      next();
    }
  };
}
