import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  EyeOff,
  Link2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import type {
  AdminChapterDetailDto,
  AdminStoryDetailDto,
  ApiResponse,
  ChapterPageDto,
} from '../../types/api';

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function sortFilesNaturally(files: File[]): File[] {
  return [...files].sort((a, b) => naturalCollator.compare(a.name, b.name));
}

export default function AdminChaptersPage() {
  const { storyId } = useParams<{ storyId: string }>();

  const [story, setStory] = useState<AdminStoryDetailDto | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [chapterDetail, setChapterDetail] = useState<AdminChapterDetailDto | null>(null);
  const [pages, setPages] = useState<ChapterPageDto[]>([]);
  const [pagesDirty, setPagesDirty] = useState(false);

  const [isLoadingStory, setIsLoadingStory] = useState(true);
  const [isLoadingChapter, setIsLoadingChapter] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create chapter state
  const [newChapterNumber, setNewChapterNumber] = useState('1');
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);

  // Edit chapter metadata state
  const [editChapterNumber, setEditChapterNumber] = useState('');
  const [editChapterTitle, setEditChapterTitle] = useState('');

  // Upload / URLs tabs
  const [pageTab, setPageTab] = useState<'upload' | 'urls'>('upload');
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [urlsText, setUrlsText] = useState('');

  const loadChapterDetail = useCallback(async (chapterId: string) => {
    setIsLoadingChapter(true);
    setError(null);
    try {
      const res = await apiClient.get<ApiResponse<AdminChapterDetailDto>>(
        `/admin/chapters/${chapterId}`,
      );
      setChapterDetail(res.data);
      setPages(res.data.pages);
      setPagesDirty(false);
      setEditChapterNumber(String(res.data.chapterNumber));
      setEditChapterTitle(res.data.title ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải chi tiết chương.');
    } finally {
      setIsLoadingChapter(false);
    }
  }, []);

  const loadStory = useCallback(
    async (preferredChapterId?: string | null) => {
      if (!storyId) {
        return;
      }
      setIsLoadingStory(true);
      setError(null);
      try {
        const res = await apiClient.get<ApiResponse<AdminStoryDetailDto>>(
          `/admin/stories/${storyId}`,
        );
        setStory(res.data);
        const chapters = res.data.chapters;
        const maxNum = chapters.reduce((acc, ch) => Math.max(acc, ch.chapterNumber), 0);
        setNewChapterNumber(String(maxNum + 1));

        const targetId =
          preferredChapterId && chapters.some((c) => c.id === preferredChapterId)
            ? preferredChapterId
            : chapters[0]?.id ?? null;

        setSelectedChapterId(targetId);
        if (targetId) {
          await loadChapterDetail(targetId);
        } else {
          setChapterDetail(null);
          setPages([]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể tải thông tin truyện.');
      } finally {
        setIsLoadingStory(false);
      }
    },
    [storyId, loadChapterDetail],
  );

  useEffect(() => {
    void loadStory();
  }, [loadStory]);

  const handleSelectChapter = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    setSuccessMsg(null);
    setError(null);
    setQueuedFiles([]);
    void loadChapterDetail(chapterId);
  };

  const handleCreateChapter = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!storyId) {
      return;
    }
    const num = Number(newChapterNumber);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Số chương phải lớn hơn 0.');
      return;
    }

    setIsCreatingChapter(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiClient.post<ApiResponse<{ id: string }>>(
        `/admin/stories/${storyId}/chapters`,
        {
          chapterNumber: num,
          title: newChapterTitle.trim() || undefined,
          isPublished: false,
        },
      );
      setNewChapterTitle('');
      setSuccessMsg(`Đã tạo Chương ${num} (nháp).`);
      await loadStory(res.data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo chương mới.');
    } finally {
      setIsCreatingChapter(false);
    }
  };

  const handleSaveChapterMeta = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!chapterDetail) {
      return;
    }
    const num = Number(editChapterNumber);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Số chương không hợp lệ.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    try {
      await apiClient.patch<ApiResponse<AdminChapterDetailDto>>(
        `/admin/chapters/${chapterDetail.id}`,
        {
          chapterNumber: num,
          title: editChapterTitle.trim() || null,
        },
      );
      setSuccessMsg('Đã lưu thông tin chương.');
      await loadStory(chapterDetail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật chương.');
    }
  };

  const handleTogglePublish = async (chapterId: string, nextPublished: boolean) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await apiClient.patch<ApiResponse<AdminChapterDetailDto>>(`/admin/chapters/${chapterId}`, {
        isPublished: nextPublished,
      });
      setSuccessMsg(nextPublished ? 'Đã xuất bản chương.' : 'Đã chuyển chương về nháp.');
      await loadStory(chapterId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi trạng thái xuất bản.');
    }
  };

  const handleDeleteChapter = async (chapterId: string, chapterNumber: number) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Xoá Chương ${chapterNumber} và toàn bộ trang ảnh?`)
    ) {
      return;
    }

    setError(null);
    setSuccessMsg(null);
    try {
      await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/chapters/${chapterId}`);
      setSuccessMsg(`Đã xoá Chương ${chapterNumber}.`);
      await loadStory(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoá chương.');
    }
  };

  const addFilesWithNaturalSort = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      return;
    }
    const incoming = Array.from(fileList);
    setQueuedFiles((prev) => sortFilesNaturally([...prev, ...incoming]));
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    addFilesWithNaturalSort(event.target.files);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    addFilesWithNaturalSort(event.dataTransfer.files);
  };

  const moveQueuedFile = (index: number, delta: -1 | 1) => {
    setQueuedFiles((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleUploadPages = async () => {
    if (!chapterDetail || queuedFiles.length === 0) {
      return;
    }
    setIsUploading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const formData = new FormData();
      for (const file of queuedFiles) {
        formData.append('files', file);
      }
      const res = await apiClient.post<ApiResponse<ChapterPageDto[]>>(
        `/admin/chapters/${chapterDetail.id}/pages/upload?mode=${uploadMode}&sortByName=false`,
        formData,
      );
      setPages(res.data);
      setPagesDirty(false);
      setQueuedFiles([]);
      setSuccessMsg(`Đã upload ${res.data.length} trang ảnh.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload trang ảnh thất bại.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveExternalUrls = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!chapterDetail) {
      return;
    }
    const urls = urlsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (urls.length === 0) {
      setError('Vui lòng nhập ít nhất 1 URL ảnh hợp lệ.');
      return;
    }

    setIsUploading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiClient.put<ApiResponse<ChapterPageDto[]>>(
        `/admin/chapters/${chapterDetail.id}/pages/urls`,
        {
          urls,
          mode: uploadMode,
        },
      );
      setPages(res.data);
      setPagesDirty(false);
      setUrlsText('');
      setSuccessMsg(`Đã lưu ${res.data.length} trang ảnh từ URL ngoài.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu danh sách URL.');
    } finally {
      setIsUploading(false);
    }
  };

  const moveExistingPage = (index: number, delta: -1 | 1) => {
    setPages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setPagesDirty(true);
  };

  const removeExistingPage = (pageId: string) => {
    setPages((prev) => prev.filter((p) => p.id !== pageId));
    setPagesDirty(true);
  };

  const handleSaveReorder = async () => {
    if (!chapterDetail) {
      return;
    }
    setIsUploading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiClient.put<ApiResponse<ChapterPageDto[]>>(
        `/admin/chapters/${chapterDetail.id}/pages/reorder`,
        { pageIds: pages.map((p) => p.id) },
      );
      setPages(res.data);
      setPagesDirty(false);
      setSuccessMsg('Đã lưu thứ tự trang.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thứ tự trang.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/stories"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Danh sách truyện
          </Link>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {story ? `Quản lý chương: ${story.title}` : 'Quản lý chương'}
          </h2>
        </div>
      </div>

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

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <form
            onSubmit={handleCreateChapter}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Thêm chương mới
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                  Số chương
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={newChapterNumber}
                  onChange={(e) => setNewChapterNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                  Tiêu đề (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={isCreatingChapter}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo chương (nháp)</span>
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-semibold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Danh sách chương ({story?.chapters.length ?? 0})
            </div>
            {isLoadingStory ? (
              <p className="p-4 text-center text-sm text-slate-500">Đang tải...</p>
            ) : !story || story.chapters.length === 0 ? (
              <p className="p-4 text-center text-sm text-slate-500">Chưa có chương nào.</p>
            ) : (
              <ul className="max-h-[480px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
                {story.chapters.map((ch) => {
                  const isSelected = ch.id === selectedChapterId;
                  return (
                    <li
                      key={ch.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                        isSelected ? 'bg-indigo-50 dark:bg-indigo-950/40' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectChapter(ch.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          Chương {ch.chapterNumber}
                          {ch.title ? `: ${ch.title}` : ''}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {ch.isPublished ? 'Đã xuất bản' : 'Nháp'} • {ch.viewCount} lượt xem
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleTogglePublish(ch.id, !ch.isPublished)}
                          title={ch.isPublished ? 'Chuyển về nháp' : 'Xuất bản'}
                          aria-label={
                            ch.isPublished
                              ? `Ẩn Chương ${ch.chapterNumber}`
                              : `Xuất bản Chương ${ch.chapterNumber}`
                          }
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {ch.isPublished ? (
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-amber-500" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteChapter(ch.id, ch.chapterNumber)}
                          aria-label={`Xoá Chương ${ch.chapterNumber}`}
                          className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        <div className="space-y-6 lg:col-span-8">
          {!selectedChapterId ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Chọn một chương ở danh sách bên trái hoặc tạo chương mới để quản lý trang ảnh.
            </div>
          ) : isLoadingChapter || !chapterDetail ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Đang tải dữ liệu chương...
            </div>
          ) : (
            <>
              <form
                onSubmit={handleSaveChapterMeta}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Thông tin Chương {chapterDetail.chapterNumber}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      void handleTogglePublish(chapterDetail.id, !chapterDetail.isPublished)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      chapterDetail.isPublished
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {chapterDetail.isPublished ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Đang xuất bản (Bấm để ẩn)
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Đang nháp (Bấm để xuất bản)
                      </>
                    )}
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                      Số chương
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      value={editChapterNumber}
                      onChange={(e) => setEditChapterNumber(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                      Tiêu đề chương
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={editChapterTitle}
                        onChange={(e) => setEditChapterTitle(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                      >
                        Lưu
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPageTab('upload')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        pageTab === 'upload'
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload nhiều ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageTab('urls')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        pageTab === 'urls'
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Dán danh sách URL ngoài
                    </button>
                  </div>

                  <select
                    value={uploadMode}
                    onChange={(e) => setUploadMode(e.target.value as 'replace' | 'append')}
                    aria-label="Chế độ cập nhật trang ảnh"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="replace">Thay thế toàn bộ trang cũ</option>
                    <option value="append">Thêm vào cuối chương</option>
                  </select>
                </div>

                {pageTab === 'upload' ? (
                  <div className="space-y-3">
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                        isDragging
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50'
                      }`}
                    >
                      <Upload className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        Kéo-thả nhiều ảnh vào đây hoặc chọn từ máy
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Tự động sắp xếp theo tên tự nhiên (1.png, 2.png, ..., 10.png). Tối đa 100
                        file.
                      </p>
                      <label className="mt-3 inline-block cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700">
                        Chọn file ảnh
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          aria-label="Chọn nhiều file ảnh chương"
                          onChange={handleFileInputChange}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {queuedFiles.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Hàng đợi upload ({queuedFiles.length} file — đã natural sort):
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setQueuedFiles([])}
                              className="text-xs text-slate-500 hover:underline"
                            >
                              Xoá hàng đợi
                            </button>
                            <button
                              type="button"
                              disabled={isUploading}
                              onClick={() => void handleUploadPages()}
                              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                            >
                              {isUploading ? 'Đang upload...' : 'Bắt đầu upload'}
                            </button>
                          </div>
                        </div>

                        <ul className="max-h-48 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
                          {queuedFiles.map((file, index) => (
                            <li
                              key={`${file.name}-${index}`}
                              className="flex items-center justify-between px-3 py-1.5"
                            >
                              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {index + 1}. {file.name}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => moveQueuedFile(index, -1)}
                                  aria-label={`Đưa ${file.name} lên`}
                                  className="rounded p-1 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === queuedFiles.length - 1}
                                  onClick={() => moveQueuedFile(index, 1)}
                                  aria-label={`Đưa ${file.name} xuống`}
                                  className="rounded p-1 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSaveExternalUrls} className="space-y-3">
                    <textarea
                      rows={5}
                      value={urlsText}
                      onChange={(e) => setUrlsText(e.target.value)}
                      placeholder="Mỗi dòng 1 URL ảnh (https://...)"
                      aria-label="Danh sách URL ảnh ngoài"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={isUploading}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {isUploading ? 'Đang lưu...' : 'Lưu danh sách URL'}
                    </button>
                  </form>
                )}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Trang ảnh hiện có ({pages.length})
                  </h3>
                  {pagesDirty && (
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => void handleSaveReorder()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Lưu thứ tự trang
                    </button>
                  )}
                </div>

                {pages.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    Chương này chưa có trang ảnh nào.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {pages.map((page, index) => (
                      <li key={page.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-6 text-center text-xs font-semibold text-slate-500">
                            #{index + 1}
                          </span>
                          <img
                            src={page.imageUrl}
                            alt={`Trang ${index + 1}`}
                            className="h-14 w-10 shrink-0 rounded border border-slate-200 object-cover dark:border-slate-700"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                              {page.imageUrl}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {page.width && page.height
                                ? `${page.width}×${page.height}px`
                                : 'Kích thước ngoài'}{' '}
                              • {page.isLocalUpload ? 'Local WebP' : 'URL ngoài'}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveExistingPage(index, -1)}
                            aria-label={`Di chuyển trang ${index + 1} lên`}
                            className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === pages.length - 1}
                            onClick={() => moveExistingPage(index, 1)}
                            aria-label={`Di chuyển trang ${index + 1} xuống`}
                            className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExistingPage(page.id)}
                            aria-label={`Xoá trang ${index + 1}`}
                            className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
