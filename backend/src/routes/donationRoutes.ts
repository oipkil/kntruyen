import { Router, type NextFunction, type Request, type Response } from 'express';
import type { DonationService } from '../services/donationService.js';

export interface CreateDonationRouterOptions {
  donationService: DonationService;
}

function extractWebhookSecret(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string') {
    const trimmed = authHeader.trim();
    const apiKeyMatch = /^apikey\s+(.+)$/i.exec(trimmed);
    if (apiKeyMatch?.[1]) {
      return apiKeyMatch[1].trim();
    }
    const bearerMatch = /^bearer\s+(.+)$/i.exec(trimmed);
    if (bearerMatch?.[1]) {
      return bearerMatch[1].trim();
    }
  }

  const xWebhookSecret = req.headers['x-webhook-secret'];
  if (typeof xWebhookSecret === 'string' && xWebhookSecret.trim().length > 0) {
    return xWebhookSecret.trim();
  }

  const secureToken = req.headers['secure-token'];
  if (typeof secureToken === 'string' && secureToken.trim().length > 0) {
    return secureToken.trim();
  }

  return undefined;
}

export function createDonationRouter({ donationService }: CreateDonationRouterOptions): Router {
  const router = Router();

  router.post('/webhooks/donate', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const secret = extractWebhookSecret(req);
      const data = await donationService.handleWebhook(secret, req.body);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/donations/leaderboard', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await donationService.getLeaderboard();
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
