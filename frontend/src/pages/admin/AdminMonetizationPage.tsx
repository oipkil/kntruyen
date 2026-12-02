import { Plus, Save, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { usePublicConfig } from '../../hooks/usePublicConfig';
import { apiClient } from '../../services/apiClient';
import type { ApiResponse, BannerDto, BannerPosition, SiteConfigDto } from '../../types/api';

const INITIAL_CONFIG: SiteConfigDto = {
  vietqrEnabled: false,
  vietqrBankId: '',
  vietqrAccountNo: '',
  vietqrAccountName: '',
  vietqrDefaultMessage: 'Ung ho nhom dich',
  vietqrThankYouText: 'Cảm ơn bạn đã ủng hộ nhóm dịch!',
  sponsorEnabled: false,
  sponsorUrls: [],
  cooldownMinutes: 30,
};

export default function AdminMonetizationPage() {
  const { refreshConfig } = usePublicConfig();

  const [config, setConfig] = useState<SiteConfigDto>(INITIAL_CONFIG);
  const [sponsorUrlsText, setSponsorUrlsText] = useState('');
  const [banners, setBanners] = useState<BannerDto[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isCreatingBanner, setIsCreatingBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // New banner form
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerPosition, setBannerPosition] = useState<BannerPosition>('HOME_TOP');
  const [bannerTargetUrl, setBannerTargetUrl] = useState('');
  const [bannerSortOrder, setBannerSortOrder] = useState('0');
  const [bannerIsActive, setBannerIsActive] = useState(true);
  const [bannerFile, setBannerFile] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [cfgRes, bannerRes] = await Promise.all([
        apiClient.get<ApiResponse<SiteConfigDto>>('/admin/config'),
        apiClient.get<ApiResponse<BannerDto[]>>('/admin/banners'),
      ]);
      setConfig(cfgRes.data);
      setSponsorUrlsText(cfgRes.data.sponsorUrls.join('\n'));
      setBanners(bannerRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải cấu hình doanh thu.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveConfig = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSavingConfig(true);
    setError(null);
    setSuccessMsg(null);

    const parsedUrls = sponsorUrlsText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean);

    try {
      const res = await apiClient.put<ApiResponse<SiteConfigDto>>('/admin/config', {
        ...config,
        vietqrBankId: config.vietqrBankId.trim(),
        vietqrAccountNo: config.vietqrAccountNo.trim(),
        vietqrAccountName: config.vietqrAccountName.trim(),
        vietqrDefaultMessage: config.vietqrDefaultMessage.trim(),
        vietqrThankYouText: config.vietqrThankYouText.trim(),
        sponsorUrls: parsedUrls,
        cooldownMinutes: Number(config.cooldownMinutes),
      });
      setConfig(res.data);
      setSponsorUrlsText(res.data.sponsorUrls.join('\n'));
      setSuccessMsg('Đã lưu cấu hình VietQR & Sponsor Cooldown.');
      await refreshConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cấu hình doanh thu.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleBannerFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setBannerFile(event.target.files?.[0] ?? null);
  };

  const handleCreateBanner = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!bannerFile) {
      setError('Vui lòng chọn file ảnh banner.');
      return;
    }
    if (!bannerTitle.trim() || !bannerTargetUrl.trim()) {
      setError('Vui lòng nhập tiêu đề và link đích cho banner.');
      return;
    }

    setIsCreatingBanner(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData();
      formData.append('file', bannerFile);
      formData.append('title', bannerTitle.trim());
      formData.append('position', bannerPosition);
      formData.append('targetUrl', bannerTargetUrl.trim());
      formData.append('sortOrder', String(Number(bannerSortOrder) || 0));
      formData.append('isActive', String(bannerIsActive));

      const res = await apiClient.post<ApiResponse<BannerDto>>('/admin/banners', formData);
      setBanners((prev) => [...prev, res.data]);
      setBannerTitle('');
      setBannerTargetUrl('');
      setBannerSortOrder('0');
      setBannerIsActive(true);
      setBannerFile(null);
      setSuccessMsg('Đã thêm banner mới.');
      await refreshConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo banner.');
    } finally {
      setIsCreatingBanner(false);
    }
  };

  const handleToggleBannerActive = async (banner: BannerDto) => {
    setError(null);
    try {
      const res = await apiClient.patch<ApiResponse<BannerDto>>(`/admin/banners/${banner.id}`, {
        isActive: !banner.isActive,
      });
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? res.data : b)));
      await refreshConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái banner.');
    }
  };

  const handleDeleteBanner = async (banner: BannerDto) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Xoá banner "${banner.title}"?`)
    ) {
      return;
    }

    setError(null);
    try {
      await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/banners/${banner.id}`);
      setBanners((prev) => prev.filter((b) => b.id !== banner.id));
      setSuccessMsg(`Đã xoá banner "${banner.title}".`);
      await refreshConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoá banner.');
    }
  };

  if (isLoading) {
    return (
      <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Đang tải cấu hình doanh thu...
      </p>
    );
  }

  return (
    <section className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      <form
        onSubmit={handleSaveConfig}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Cấu hình Ủng hộ VietQR
            </h2>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.vietqrEnabled}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vietqrEnabled: e.target.checked }))
                }
              />
              <span>Bật nút Ủng hộ (VietQR)</span>
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mã ngân hàng (Bank ID)
              </label>
              <input
                type="text"
                value={config.vietqrBankId}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vietqrBankId: e.target.value }))
                }
                placeholder="VD: MB, VCB, TCB..."
                aria-label="Mã ngân hàng VietQR"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Số tài khoản
              </label>
              <input
                type="text"
                value={config.vietqrAccountNo}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vietqrAccountNo: e.target.value }))
                }
                aria-label="Số tài khoản VietQR"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tên chủ tài khoản
              </label>
              <input
                type="text"
                value={config.vietqrAccountName}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vietqrAccountName: e.target.value }))
                }
                aria-label="Chủ tài khoản VietQR"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Lời nhắn mặc định (tối đa 50 ký tự)
              </label>
              <input
                type="text"
                maxLength={50}
                value={config.vietqrDefaultMessage}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vietqrDefaultMessage: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Lời cảm ơn hiển thị trong Modal
              </label>
              <input
                type="text"
                value={config.vietqrThankYouText}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vietqrThankYouText: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        <hr className="border-slate-200 dark:border-slate-800" />

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Cấu hình Link nút bấm (Sponsor Cooldown)
            </h2>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.sponsorEnabled}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, sponsorEnabled: e.target.checked }))
                }
              />
              <span>Bật Sponsor Cooldown</span>
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Danh sách URL tài trợ (mỗi dòng 1 link https://...)
              </label>
              <textarea
                rows={3}
                value={sponsorUrlsText}
                onChange={(e) => setSponsorUrlsText(e.target.value)}
                placeholder="https://partner.example.com/offer"
                aria-label="Danh sách URL Sponsor"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Thời gian chờ (phút, 1–1440)
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                value={config.cooldownMinutes}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    cooldownMinutes: Number(e.target.value) || 1,
                  }))
                }
                aria-label="Thời gian chờ Sponsor (phút)"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSavingConfig}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{isSavingConfig ? 'Đang lưu...' : 'Lưu cấu hình Doanh thu'}</span>
          </button>
        </div>
      </form>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Quản lý Banner tự host
        </h2>

        <form onSubmit={handleCreateBanner} className="grid gap-3 md:grid-cols-5">
          <input
            type="text"
            value={bannerTitle}
            onChange={(e) => setBannerTitle(e.target.value)}
            placeholder="Tiêu đề banner *"
            aria-label="Tiêu đề banner"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={bannerPosition}
            onChange={(e) => setBannerPosition(e.target.value as BannerPosition)}
            aria-label="Vị trí banner"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="HOME_TOP">Trang chủ (HOME_TOP)</option>
            <option value="CHAPTER_END">Cuối chương (CHAPTER_END)</option>
          </select>
          <input
            type="url"
            value={bannerTargetUrl}
            onChange={(e) => setBannerTargetUrl(e.target.value)}
            placeholder="https://link-dich.com *"
            aria-label="Link đích banner"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            type="number"
            value={bannerSortOrder}
            onChange={(e) => setBannerSortOrder(e.target.value)}
            placeholder="Thứ tự"
            aria-label="Thứ tự banner"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">{bannerFile ? bannerFile.name : 'Chọn ảnh banner...'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleBannerFileChange}
              className="hidden"
            />
          </label>

          <div className="flex items-center justify-between md:col-span-5">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={bannerIsActive}
                onChange={(e) => setBannerIsActive(e.target.checked)}
              />
              <span>Hiển thị ngay</span>
            </label>
            <button
              type="submit"
              disabled={isCreatingBanner}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isCreatingBanner ? 'Đang tải lên...' : 'Thêm Banner'}</span>
            </button>
          </div>
        </form>

        {banners.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có banner nào.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {banners.map((banner) => (
              <div
                key={banner.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    className="h-14 w-28 shrink-0 rounded border border-slate-200 object-cover dark:border-slate-700"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {banner.title}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {banner.position} • Thứ tự: {banner.sortOrder} • {banner.targetUrl}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleBannerActive(banner)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      banner.isActive
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {banner.isActive ? 'Đang bật' : 'Đang tắt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBanner(banner)}
                    aria-label={`Xoá banner ${banner.title}`}
                    className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xoá
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
