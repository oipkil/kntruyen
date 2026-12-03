import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Heart, QrCode, X } from 'lucide-react';
import DonationLeaderboard from './DonationLeaderboard';
import type { PublicConfigDto } from '../types/api';

const QUICK_AMOUNTS = [
  { value: 10_000, label: '10.000đ' },
  { value: 20_000, label: '20.000đ' },
  { value: 50_000, label: '50.000đ' },
  { value: 0, label: 'Tuỳ tâm' },
] as const;

const MAX_DONATE_AMOUNT = 500_000_000;

export function normalizeVietQrMessage(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50)
    .trim();
}

export function buildVietQrUrl(params: {
  bankId: string;
  accountNo: string;
  accountName: string;
  amount: number;
  message: string;
}): string {
  const bankId = encodeURIComponent(params.bankId.trim());
  const accountNo = encodeURIComponent(params.accountNo.trim());
  const queryParts = [`accountName=${encodeURIComponent(params.accountName.trim())}`];

  if (Number.isInteger(params.amount) && params.amount > 0) {
    queryParts.push(`amount=${params.amount}`);
  }

  const cleanMessage = normalizeVietQrMessage(params.message);
  if (cleanMessage.length > 0) {
    queryParts.push(`addInfo=${encodeURIComponent(cleanMessage)}`);
  }

  return `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?${queryParts.join('&')}`;
}

interface DonateModalProps {
  isOpen: boolean;
  onClose: () => void;
  vietqr: PublicConfigDto['vietqr'];
  storyTitle?: string;
}

export default function DonateModal({
  isOpen,
  onClose,
  vietqr,
  storyTitle,
}: DonateModalProps) {
  const defaultMsg = useMemo(() => {
    if (storyTitle) {
      return normalizeVietQrMessage(`Ung ho ${storyTitle}`);
    }
    return normalizeVietQrMessage(vietqr.defaultMessage || 'Ung ho nhom dich');
  }, [storyTitle, vietqr.defaultMessage]);

  const [amount, setAmount] = useState<number>(20_000);
  const [customAmountInput, setCustomAmountInput] = useState<string>('20000');
  const [message, setMessage] = useState<string>(defaultMsg);
  const [qrError, setQrError] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<'account' | 'message' | null>(null);
  const [activeTab, setActiveTab] = useState<'qr' | 'leaderboard'>('qr');

  useEffect(() => {
    setMessage(defaultMsg);
  }, [defaultMsg]);

  const normalizedMessage = useMemo(() => normalizeVietQrMessage(message), [message]);

  const qrUrl = useMemo(() => {
    if (!vietqr.enabled || !vietqr.bankId || !vietqr.accountNo || !vietqr.accountName) {
      return '';
    }
    return buildVietQrUrl({
      bankId: vietqr.bankId,
      accountNo: vietqr.accountNo,
      accountName: vietqr.accountName,
      amount,
      message: normalizedMessage,
    });
  }, [vietqr, amount, normalizedMessage]);

  useEffect(() => {
    setQrError(false);
  }, [qrUrl]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !vietqr.enabled) {
    return null;
  }

  const handleSelectQuickAmount = (val: number) => {
    setAmount(val);
    setCustomAmountInput(val === 0 ? '' : String(val));
  };

  const handleCustomAmountChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    setCustomAmountInput(digitsOnly);
    if (!digitsOnly) {
      setAmount(0);
      return;
    }
    const parsed = Math.min(MAX_DONATE_AMOUNT, Number.parseInt(digitsOnly, 10));
    setAmount(Number.isFinite(parsed) ? parsed : 0);
  };

  const handleCopy = async (field: 'account' | 'message', value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại ủng hộ"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-2.5 pr-8">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Heart className="h-5 w-5" />
          </div>
          <div>
            <h2
              id="donate-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              Ủng hộ nhóm dịch
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {vietqr.thankYouText || 'Cảm ơn bạn đã tiếp thêm động lực cho nhóm!'}
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'qr'}
            onClick={() => setActiveTab('qr')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              activeTab === 'qr'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Chuyển khoản VietQR
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'leaderboard'}
            onClick={() => setActiveTab('leaderboard')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              activeTab === 'leaderboard'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Top Ủng Hộ
          </button>
        </div>

        {activeTab === 'leaderboard' ? (
          <DonationLeaderboard compact />
        ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Chọn mức ủng hộ
            </span>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((item) => {
                const active = amount === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleSelectQuickAmount(item.value)}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={customAmountInput}
                onChange={(e) => handleCustomAmountChange(e.target.value)}
                placeholder="Nhập số tiền khác (VNĐ)"
                aria-label="Số tiền ủng hộ"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-12 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">
                VNĐ
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="donate-message-input"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              Lời nhắn chuyển khoản (không dấu, tối đa 50 ký tự)
            </label>
            <input
              id="donate-message-input"
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ung ho nhom dich"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Nội dung thực tế: <span className="font-mono font-medium">{normalizedMessage || '(trống)'}</span>
            </p>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            {qrUrl && !qrError ? (
              <img
                src={qrUrl}
                alt="Mã QR chuyển khoản VietQR"
                width={240}
                height={240}
                onError={() => setQrError(true)}
                className="h-60 w-60 rounded-lg bg-white object-contain p-1 shadow-sm"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 py-6 text-center text-slate-500 dark:text-slate-400">
                <QrCode className="h-10 w-10 text-slate-400" />
                <p className="text-xs">
                  Không tải được ảnh QR tự động. Bạn vẫn có thể sao chép thông tin chuyển khoản bên dưới.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Ngân hàng</span>
              <span className="font-semibold text-slate-900 dark:text-white">{vietqr.bankId}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Chủ tài khoản</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {vietqr.accountName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Số tài khoản</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {vietqr.accountNo}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy('account', vietqr.accountNo)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  {copiedField === 'account' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Đã chép
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy STK
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Nội dung</span>
              <div className="flex items-center gap-2">
                <span className="max-w-36 truncate font-mono text-xs font-medium text-slate-900 dark:text-white">
                  {normalizedMessage || '—'}
                </span>
                {normalizedMessage && (
                  <button
                    type="button"
                    onClick={() => void handleCopy('message', normalizedMessage)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copiedField === 'message' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Nội dung
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
