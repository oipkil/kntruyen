import { useCallback } from 'react';

export const SPONSOR_LAST_TS_KEY = 'wedtruyen_sponsor_last_ts';
export const SPONSOR_RR_INDEX_KEY = 'wedtruyen_sponsor_rr_idx';

export interface SponsorConfig {
  enabled: boolean;
  urls: string[];
  cooldownMinutes: number;
}

function readStorageNumber(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStorageString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function useSponsorCooldown(config?: SponsorConfig | null) {
  const triggerSponsor = useCallback((): boolean => {
    if (!config || !config.enabled || config.urls.length === 0) {
      return false;
    }

    const now = Date.now();
    const cooldownMs = config.cooldownMinutes * 60_000;
    const lastTs = readStorageNumber(SPONSOR_LAST_TS_KEY);

    if (lastTs !== null && now - lastTs < cooldownMs) {
      return false;
    }

    const currentIdx = readStorageNumber(SPONSOR_RR_INDEX_KEY) ?? 0;
    const safeIdx = ((Math.floor(currentIdx) % config.urls.length) + config.urls.length) % config.urls.length;
    const targetUrl = config.urls[safeIdx];
    const nextIdx = (safeIdx + 1) % config.urls.length;

    writeStorageString(SPONSOR_RR_INDEX_KEY, String(nextIdx));
    writeStorageString(SPONSOR_LAST_TS_KEY, String(now));

    try {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // EX-014: Ignore popup blocker errors so navigation proceeds uninterrupted
    }

    return true;
  }, [config]);

  const navigateWithSponsor = useCallback(
    (onNavigate: () => void) => {
      try {
        triggerSponsor();
      } catch {
        // EX-014: Never block navigation
      }
      onNavigate();
    },
    [triggerSponsor],
  );

  return {
    triggerSponsor,
    navigateWithSponsor,
  };
}
