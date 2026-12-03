import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import type {
  DonationDto,
  DonationLeaderboardDto,
  PaginationMeta,
  TopDonorDto,
} from '../types/api.js';

export interface DonationServiceDeps {
  prisma?: PrismaClient;
  webhookSecret?: string;
  now?: () => number;
}

export interface ListAdminDonationsInput {
  page: number;
  limit: number;
}

export interface CreateManualDonationInput {
  donorName: string;
  amount: number;
  message?: string | null;
  externalTxId?: string;
  userId?: string | null;
}

export interface WebhookResultDto {
  received: true;
  duplicate: boolean;
  ignored?: boolean;
  processed?: number;
  duplicates?: number;
  donation: DonationDto | null;
}

interface DonationRecord {
  id: string;
  userId: string | null;
  donorName: string;
  amount: number;
  message: string | null;
  provider: string;
  externalTxId: string;
  createdAt: Date;
}

interface DonationDbClient {
  donation: {
    findUnique(args: { where: { externalTxId: string } }): Promise<DonationRecord | null>;
    create(args: {
      data: {
        userId?: string | null;
        donorName: string;
        amount: number;
        message?: string | null;
        provider: string;
        externalTxId: string;
      };
    }): Promise<DonationRecord>;
    count(): Promise<number>;
    findMany(args?: {
      where?: { amount?: { gt: number } };
      orderBy?: { createdAt: 'desc' | 'asc' };
      skip?: number;
      take?: number;
    }): Promise<DonationRecord[]>;
  };
}

interface RawWebhookTx {
  id?: string | number;
  tid?: string | number;
  referenceCode?: string | number;
  transactionId?: string | number;
  transferAmount?: number | string;
  amount?: number | string;
  transferType?: string;
  content?: string;
  description?: string;
  message?: string;
  senderName?: string;
  donorName?: string;
  correspondentName?: string;
  subAccount?: string;
  gateway?: string;
  provider?: string;
}

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
}

function mapDonationDto(record: DonationRecord): DonationDto {
  return {
    id: record.id,
    userId: record.userId ?? null,
    donorName: record.donorName,
    amount: record.amount,
    message: record.message ?? null,
    provider: record.provider,
    externalTxId: record.externalTxId,
    createdAt: record.createdAt.toISOString(),
  };
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function parsePositiveInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return 0;
}

function detectProvider(tx: RawWebhookTx, isBatchPayload: boolean): string {
  const explicit = asNonEmptyString(tx.provider)?.toUpperCase();
  if (explicit && ['SEPAY', 'CASSO', 'MANUAL'].includes(explicit)) {
    return explicit;
  }
  if (tx.transferAmount !== undefined || tx.gateway !== undefined || tx.referenceCode !== undefined) {
    return 'SEPAY';
  }
  if (isBatchPayload || tx.tid !== undefined) {
    return 'CASSO';
  }
  return 'SEPAY';
}

function normalizeWebhookTransaction(
  tx: RawWebhookTx,
  isBatchPayload: boolean,
): {
  ignored: boolean;
  externalTxId: string;
  amount: number;
  donorName: string;
  message: string | null;
  provider: string;
} {
  if (typeof tx.transferType === 'string' && tx.transferType.trim().toLowerCase() === 'out') {
    return {
      ignored: true,
      externalTxId: '',
      amount: 0,
      donorName: '',
      message: null,
      provider: 'SEPAY',
    };
  }

  const amount = parsePositiveInt(tx.transferAmount ?? tx.amount);
  if (amount <= 0) {
    return {
      ignored: true,
      externalTxId: '',
      amount: 0,
      donorName: '',
      message: null,
      provider: detectProvider(tx, isBatchPayload),
    };
  }

  const externalTxId =
    asNonEmptyString(tx.referenceCode) ??
    asNonEmptyString(tx.transactionId) ??
    asNonEmptyString(tx.tid) ??
    asNonEmptyString(tx.id);

  if (!externalTxId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Thiếu mã giao dịch (externalTxId) trong payload webhook.');
  }

  const donorName = (
    asNonEmptyString(tx.senderName) ??
    asNonEmptyString(tx.donorName) ??
    asNonEmptyString(tx.correspondentName) ??
    'Ẩn danh'
  ).slice(0, 120);

  const rawMessage =
    asNonEmptyString(tx.content) ??
    asNonEmptyString(tx.description) ??
    asNonEmptyString(tx.message);

  const message = rawMessage ? rawMessage.slice(0, 255) : null;

  return {
    ignored: false,
    externalTxId: externalTxId.slice(0, 150),
    amount,
    donorName,
    message,
    provider: detectProvider(tx, isBatchPayload),
  };
}

export function createDonationService(deps?: DonationServiceDeps) {
  const db = (deps?.prisma ?? defaultPrisma) as unknown as DonationDbClient;

  async function saveDonationIdempotent(input: {
    externalTxId: string;
    donorName: string;
    amount: number;
    message: string | null;
    provider: string;
  }): Promise<{ donation: DonationDto; duplicate: boolean }> {
    const existing = await db.donation.findUnique({
      where: { externalTxId: input.externalTxId },
    });
    if (existing) {
      return { donation: mapDonationDto(existing), duplicate: true };
    }

    try {
      const created = await db.donation.create({
        data: {
          donorName: input.donorName,
          amount: input.amount,
          message: input.message,
          provider: input.provider,
          externalTxId: input.externalTxId,
        },
      });
      return { donation: mapDonationDto(created), duplicate: false };
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        const conflicted = await db.donation.findUnique({
          where: { externalTxId: input.externalTxId },
        });
        if (conflicted) {
          return { donation: mapDonationDto(conflicted), duplicate: true };
        }
      }
      throw err;
    }
  }

  return {
    /**
     * UC-30 / BR-048 / BR-049: Verify webhook secret (timing-safe) and record incoming donations idempotently.
     */
    async handleWebhook(providedSecret: string | undefined, payload: unknown): Promise<WebhookResultDto> {
      const expectedSecret = (deps?.webhookSecret ?? process.env.DONATE_WEBHOOK_SECRET ?? '').trim();
      if (!expectedSecret) {
        throw new AppError(
          503,
          'WEBHOOK_NOT_CONFIGURED',
          'Webhook donate chưa được cấu hình trên máy chủ.',
        );
      }

      if (!providedSecret || !constantTimeEquals(providedSecret.trim(), expectedSecret)) {
        throw new AppError(401, 'INVALID_WEBHOOK_SECRET', 'Mã xác thực webhook không hợp lệ.');
      }

      if (!payload || typeof payload !== 'object') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Payload webhook không hợp lệ.');
      }

      const rawObj = payload as Record<string, unknown>;
      const isBatchPayload = Array.isArray(rawObj.data);
      const rawItems: RawWebhookTx[] = isBatchPayload
        ? (rawObj.data as RawWebhookTx[]).filter(
            (item): item is RawWebhookTx => Boolean(item) && typeof item === 'object',
          )
        : [rawObj as RawWebhookTx];

      let processedCount = 0;
      let duplicateCount = 0;
      let lastDonation: DonationDto | null = null;
      let anyNonIgnored = false;

      for (const rawTx of rawItems) {
        const normalized = normalizeWebhookTransaction(rawTx, isBatchPayload);
        if (normalized.ignored) {
          continue;
        }
        anyNonIgnored = true;
        const result = await saveDonationIdempotent({
          externalTxId: normalized.externalTxId,
          donorName: normalized.donorName,
          amount: normalized.amount,
          message: normalized.message,
          provider: normalized.provider,
        });
        lastDonation = result.donation;
        if (result.duplicate) {
          duplicateCount += 1;
        } else {
          processedCount += 1;
        }
      }

      if (!anyNonIgnored) {
        return {
          received: true,
          ignored: true,
          duplicate: false,
          processed: 0,
          duplicates: 0,
          donation: null,
        };
      }

      return {
        received: true,
        duplicate: processedCount === 0 && duplicateCount > 0,
        processed: processedCount,
        duplicates: duplicateCount,
        donation: lastDonation,
      };
    },

    /**
     * UC-30 / BR-050: Public leaderboard (top 10 donors by total amount + 10 most recent donations).
     */
    async getLeaderboard(): Promise<DonationLeaderboardDto> {
      const donations = await db.donation.findMany({
        where: { amount: { gt: 0 } },
        orderBy: { createdAt: 'desc' },
      });

      const recentDonations = donations.slice(0, 10).map(mapDonationDto);

      const donorMap = new Map<
        string,
        {
          donorName: string;
          totalAmount: number;
          donationCount: number;
          lastDonatedAtMs: number;
        }
      >();

      for (const donation of donations) {
        const displayName = donation.donorName.trim() || 'Ẩn danh';
        const key = displayName.toLowerCase();
        const createdMs = donation.createdAt.getTime();
        const existing = donorMap.get(key);

        if (existing) {
          existing.totalAmount += donation.amount;
          existing.donationCount += 1;
          if (createdMs > existing.lastDonatedAtMs) {
            existing.lastDonatedAtMs = createdMs;
            existing.donorName = displayName;
          }
        } else {
          donorMap.set(key, {
            donorName: displayName,
            totalAmount: donation.amount,
            donationCount: 1,
            lastDonatedAtMs: createdMs,
          });
        }
      }

      const topDonors: TopDonorDto[] = Array.from(donorMap.values())
        .sort((a, b) => {
          if (b.totalAmount !== a.totalAmount) {
            return b.totalAmount - a.totalAmount;
          }
          return b.lastDonatedAtMs - a.lastDonatedAtMs;
        })
        .slice(0, 10)
        .map((entry) => ({
          donorName: entry.donorName,
          totalAmount: entry.totalAmount,
          donationCount: entry.donationCount,
          lastDonatedAt: new Date(entry.lastDonatedAtMs).toISOString(),
        }));

      return {
        topDonors,
        recentDonations,
      };
    },

    /**
     * UC-30: Admin paginated donation history.
     */
    async listAdminDonations(
      input: ListAdminDonationsInput,
    ): Promise<{ data: DonationDto[]; meta: PaginationMeta }> {
      const skip = (input.page - 1) * input.limit;
      const [total, donations] = await Promise.all([
        db.donation.count(),
        db.donation.findMany({
          orderBy: { createdAt: 'desc' },
          skip,
          take: input.limit,
        }),
      ]);

      return {
        data: donations.map(mapDonationDto),
        meta: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
        },
      };
    },

    /**
     * UC-30: Admin manually records a donation (provider = 'MANUAL').
     */
    async createManualDonation(input: CreateManualDonationInput): Promise<DonationDto> {
      const externalTxId =
        input.externalTxId && input.externalTxId.trim().length > 0
          ? input.externalTxId.trim().slice(0, 150)
          : `MANUAL-${crypto.randomUUID()}`;

      const existing = await db.donation.findUnique({ where: { externalTxId } });
      if (existing) {
        throw new AppError(409, 'DUPLICATE_RESOURCE', 'Mã giao dịch donate này đã tồn tại.');
      }

      try {
        const created = await db.donation.create({
          data: {
            userId: input.userId ?? null,
            donorName: input.donorName.trim().slice(0, 120),
            amount: input.amount,
            message: input.message && input.message.trim().length > 0 ? input.message.trim().slice(0, 255) : null,
            provider: 'MANUAL',
            externalTxId,
          },
        });
        return mapDonationDto(created);
      } catch (err) {
        if (isPrismaUniqueError(err)) {
          throw new AppError(409, 'DUPLICATE_RESOURCE', 'Mã giao dịch donate này đã tồn tại.');
        }
        throw err;
      }
    },
  };
}

export type DonationService = ReturnType<typeof createDonationService>;
