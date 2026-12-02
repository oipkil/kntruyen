import { parseArgs } from 'node:util';

const API_BASE = process.env.WEDTRUYEN_API_URL || 'http://localhost:4000/api';
const MANGADEX_API = 'https://api.mangadex.org';
const USER_AGENT = 'WedTruyen-Importer/2.0';

function printHelp() {
  console.log(`
WedTruyen MangaDex Importer

Cách dùng:
  node scripts/import-mangadex.mjs [tuỳ chọn]
  npm run import:mangadex -- [tuỳ chọn]

Tuỳ chọn:
  -q, --query <tên>       Tìm truyện theo từ khoá trên MangaDex
      --id <uuid|url>     Lấy đúng 1 truyện theo MangaDex ID hoặc link mangadex.org/title/...
  -l, --limit <số>        Số truyện tối đa mỗi lần chạy (mặc định: 3)
  -c, --chapters <số>     Số chương tối đa mỗi truyện, 0 = lấy TẤT CẢ (mặc định: 3)
      --max-chapters <n>  Chỉ lấy truyện có tổng số chương đọc trực tiếp <= n
      --from-start        Chỉ nhận truyện có chương đầu tiên <= 2 (bắt đầu từ ch.0/1)
  -p, --pages <số>        Số trang tối đa mỗi chương, 0 = lấy hết (mặc định: 0)
      --lang <mã>         Ngôn ngữ bản dịch ưu tiên (mặc định: vi; ví dụ: vi,en)
      --featured          Đánh dấu truyện mới là Nổi bật (isFeatured = true)
      --data-saver        Dùng ảnh nén nhẹ (data-saver) của MangaDex cho nhanh
  -h, --help              Hiển thị hướng dẫn này

Ví dụ:
  npm run import:mangadex -- --query "Solo Leveling" --chapters 5
  npm run import:mangadex -- --id https://mangadex.org/title/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0 --chapters 3
  npm run import:mangadex -- --limit 5 --chapters 2 --lang vi,en --featured
`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}, retries = 3) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          'User-Agent': USER_AGENT,
          ...(options.headers || {}),
        },
      });
      if (res.status === 429 || res.status >= 500) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        const waitMs = attempt * 800;
        console.warn(`  [retry ${attempt}/${retries}] ${url} (${err.message})`);
        await sleep(waitMs);
      }
    }
  }
  throw lastError;
}

async function fetchJson(url, options = {}) {
  const res = await fetchWithRetry(url, {
    ...options,
    headers: { Accept: 'application/json', ...(options.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} for ${url}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

async function fetchBuffer(url) {
  const res = await fetchWithRetry(url);
  if (!res.ok) {
    throw new Error(`Image HTTP ${res.status} for ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

function extractMangaId(raw) {
  if (!raw) return null;
  const match = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return match ? match[0] : null;
}

function pickTitle(attributes) {
  return (
    attributes.title?.vi ||
    attributes.title?.en ||
    attributes.title?.['ja-ro'] ||
    Object.values(attributes.title || {})[0] ||
    'Untitled Manga'
  );
}

function pickAltTitle(attributes) {
  for (const alt of attributes.altTitles || []) {
    if (alt.vi) return alt.vi;
  }
  for (const alt of attributes.altTitles || []) {
    if (alt.en) return alt.en;
  }
  return undefined;
}

function pickDescription(attributes) {
  const raw =
    attributes.description?.vi ||
    attributes.description?.en ||
    Object.values(attributes.description || {})[0] ||
    '';
  return raw.slice(0, 1000).trim() || undefined;
}

async function main() {
  const { values } = parseArgs({
    options: {
      query: { type: 'string', short: 'q' },
      id: { type: 'string' },
      limit: { type: 'string', short: 'l', default: '3' },
      chapters: { type: 'string', short: 'c', default: '3' },
      'max-chapters': { type: 'string', default: '0' },
      'from-start': { type: 'boolean', default: false },
      pages: { type: 'string', short: 'p', default: '0' },
      lang: { type: 'string', default: 'vi' },
      featured: { type: 'boolean', default: false },
      'data-saver': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    printHelp();
    return;
  }

  const limit = Math.max(1, Number.parseInt(values.limit, 10) || 3);
  const parsedChapters = Number.parseInt(values.chapters, 10);
  const maxChapters = Number.isNaN(parsedChapters) ? 3 : Math.max(0, parsedChapters);
  const maxChapterPool = Math.max(0, Number.parseInt(values['max-chapters'], 10) || 0);
  const requireFromStart = Boolean(values['from-start']);
  const maxPages = Math.max(0, Number.parseInt(values.pages, 10) || 0);
  const langs = values.lang
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const useDataSaver = Boolean(values['data-saver']);

  console.log(`1. Đăng nhập Admin vào ${API_BASE}...`);
  const loginRes = await fetchJson(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL || 'admin@wedtruyen.local',
      password: process.env.ADMIN_PASSWORD || 'Admin@123456',
    }),
  });
  const token = loginRes.data.token;
  const authHeaders = { Authorization: `Bearer ${token}` };

  const existingGenresRes = await fetchJson(`${API_BASE}/genres`);
  const genreMap = new Map(existingGenresRes.data.map((g) => [g.name.toLowerCase(), g.id]));

  const existingStoriesRes = await fetchJson(`${API_BASE}/admin/stories?limit=50`, {
    headers: authHeaders,
  });
  const existingByTitle = new Map(
    existingStoriesRes.data.map((s) => [s.title.toLowerCase(), s]),
  );

  let candidateMangas = [];
  const targetId = extractMangaId(values.id);

  if (targetId) {
    console.log(`2. Lấy thông tin truyện ID=${targetId} từ MangaDex...`);
    const single = await fetchJson(
      `${MANGADEX_API}/manga/${targetId}?includes[]=cover_art&includes[]=author`,
    );
    candidateMangas = [single.data];
  } else {
    const params = new URLSearchParams();
    const candidateFetchLimit = maxChapterPool > 0 ? 30 : Math.min(20, limit * 3);
    params.set('limit', String(candidateFetchLimit));
    for (const l of langs) {
      params.append('availableTranslatedLanguage[]', l);
    }
    params.append('includes[]', 'cover_art');
    params.append('includes[]', 'author');
    params.append('contentRating[]', 'safe');
    params.set('order[followedCount]', 'desc');
    if (values.query) {
      params.set('title', values.query);
    }

    console.log(
      `2. Tìm truyện trên MangaDex (ngôn ngữ: ${langs.join(', ')}${values.query ? `, từ khoá: "${values.query}"` : ''})...`,
    );
    const mdList = await fetchJson(`${MANGADEX_API}/manga?${params.toString()}`);
    candidateMangas = mdList.data || [];
  }

  let processedStories = 0;

  for (const manga of candidateMangas) {
    if (processedStories >= limit) break;

    const title = pickTitle(manga.attributes);

    // Try languages in priority order (paginating feed up to all chapters)
    let chosenChapters = [];
    for (const lang of langs) {
      const seenNums = new Set();
      const langChapters = [];
      let offset = 0;
      let totalFeed = Infinity;

      while (offset < totalFeed) {
        const feedParams = new URLSearchParams({
          'translatedLanguage[]': lang,
          'order[chapter]': 'asc',
          limit: '100',
          offset: String(offset),
        });
        feedParams.append('contentRating[]', 'safe');
        feedParams.append('contentRating[]', 'suggestive');

        const feedRes = await fetchJson(`${MANGADEX_API}/manga/${manga.id}/feed?${feedParams}`);
        totalFeed = typeof feedRes.total === 'number' ? feedRes.total : 0;
        const batch = feedRes.data || [];
        if (batch.length === 0) break;

        for (const ch of batch) {
          if (ch.attributes.pages <= 0 || !ch.attributes.chapter || ch.attributes.externalUrl) {
            continue;
          }
          const num = Number.parseFloat(ch.attributes.chapter);
          if (!Number.isFinite(num) || seenNums.has(num)) continue;
          seenNums.add(num);
          langChapters.push({ ...ch, parsedNum: num });
          if (maxChapters > 0 && langChapters.length >= maxChapters) break;
        }

        if (maxChapters > 0 && langChapters.length >= maxChapters) break;
        offset += batch.length;
      }

      if (langChapters.length > 0) {
        langChapters.sort((a, b) => a.parsedNum - b.parsedNum);
        const firstNum = langChapters[0].parsedNum;
        if (requireFromStart && firstNum > 2) {
          console.log(`  [${lang}] "${title}" bắt đầu từ chương ${firstNum} (> 2), thử ngôn ngữ khác...`);
          continue;
        }
        chosenChapters = langChapters;
        break;
      }
    }

    if (chosenChapters.length === 0) {
      console.log(`Bỏ qua "${title}" (không có chương đọc trực tiếp).`);
      continue;
    }

    if (maxChapterPool > 0 && chosenChapters.length > maxChapterPool) {
      console.log(`Bỏ qua "${title}" (có ${chosenChapters.length} chương > giới hạn ${maxChapterPool}).`);
      continue;
    }

    console.log(`Tìm thấy "${title}" với ${chosenChapters.length} chương hợp lệ.`);

    let storyId;
    let existingChapterNums = new Set();
    const existing = existingByTitle.get(title.toLowerCase());

    if (existing) {
      storyId = existing.id;
      const detail = await fetchJson(`${API_BASE}/admin/stories/${storyId}`, {
        headers: authHeaders,
      });
      existingChapterNums = new Set(detail.data.chapters.map((c) => c.chapterNumber));
      console.log(`Truyện "${title}" đã có (${existingChapterNums.size} chương) — kiểm tra bổ sung...`);
    } else {
      const genreIds = [];
      const tags = (manga.attributes.tags || [])
        .filter((t) => t.attributes?.group === 'genre')
        .slice(0, 3);
      for (const tag of tags) {
        const name = tag.attributes?.name?.en;
        if (!name) continue;
        const key = name.toLowerCase();
        if (!genreMap.has(key)) {
          try {
            const createdGenre = await fetchJson(`${API_BASE}/admin/genres`, {
              method: 'POST',
              headers: { ...authHeaders, 'Content-Type': 'application/json' },
              body: JSON.stringify({ name }),
            });
            genreMap.set(key, createdGenre.data.id);
          } catch {
            // Ignore conflict
          }
        }
        if (genreMap.has(key)) genreIds.push(genreMap.get(key));
      }

      const authorRel = (manga.relationships || []).find((r) => r.type === 'author');
      const authorName = authorRel?.attributes?.name || undefined;
      const coverRel = (manga.relationships || []).find((r) => r.type === 'cover_art');
      const coverFile = coverRel?.attributes?.fileName;
      const status = manga.attributes.status === 'completed' ? 'COMPLETED' : 'ONGOING';

      console.log(`Tạo truyện mới: "${title}"...`);
      const createdStory = await fetchJson(`${API_BASE}/admin/stories`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          altTitle: pickAltTitle(manga.attributes),
          author: authorName,
          description: pickDescription(manga.attributes),
          status,
          isFeatured: Boolean(values.featured),
          genreIds,
        }),
      });
      storyId = createdStory.data.id;

      if (coverFile) {
        try {
          const coverUrl = `https://uploads.mangadex.org/covers/${manga.id}/${coverFile}.512.jpg`;
          const coverBuf = await fetchBuffer(coverUrl);
          const form = new FormData();
          form.append('file', new Blob([coverBuf], { type: 'image/jpeg' }), 'cover.jpg');
          await fetchWithRetry(`${API_BASE}/admin/stories/${storyId}/cover`, {
            method: 'POST',
            headers: authHeaders,
            body: form,
          });
        } catch (err) {
          console.warn(`  Không tải được ảnh bìa "${title}": ${err.message}`);
        }
      }
    }

    let addedChapters = 0;
    for (const ch of chosenChapters) {
      if (existingChapterNums.has(ch.parsedNum)) {
        continue;
      }

      const atHome = await fetchJson(`${MANGADEX_API}/at-home/server/${ch.id}`);
      const baseUrl = atHome.baseUrl;
      const hash = atHome.chapter.hash;
      const rawFiles = useDataSaver
        ? atHome.chapter.dataSaver || atHome.chapter.data || []
        : atHome.chapter.data || atHome.chapter.dataSaver || [];
      const pageFiles = maxPages > 0 ? rawFiles.slice(0, maxPages) : rawFiles;

      if (pageFiles.length === 0) continue;

      const chTitle = ch.attributes.title ? ch.attributes.title.slice(0, 120) : undefined;
      let createdChapter;
      try {
        createdChapter = await fetchJson(`${API_BASE}/admin/stories/${storyId}/chapters`, {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chapterNumber: ch.parsedNum,
            title: chTitle,
            isPublished: false,
          }),
        });
      } catch (err) {
        if (String(err.message).includes('HTTP 409')) {
          console.log(`  ~ Bỏ qua Chương ${ch.parsedNum} (đã tồn tại).`);
          continue;
        }
        throw err;
      }
      const chapterId = createdChapter.data.id;

      const form = new FormData();
      let downloadedPages = 0;
      const folder = useDataSaver && atHome.chapter.dataSaver?.length ? 'data-saver' : 'data';

      for (let i = 0; i < pageFiles.length; i++) {
        const fileName = pageFiles[i];
        const imgUrl = `${baseUrl}/${folder}/${hash}/${fileName}`;
        try {
          const buf = await fetchBuffer(imgUrl);
          const padded = String(i + 1).padStart(3, '0');
          form.append('files', new Blob([buf], { type: 'image/jpeg' }), `${padded}.jpg`);
          downloadedPages++;
          await sleep(120);
        } catch (err) {
          console.warn(`    Bỏ qua trang ${i + 1}: ${err.message}`);
        }
      }

      if (downloadedPages > 0) {
        const upRes = await fetchWithRetry(
          `${API_BASE}/admin/chapters/${chapterId}/pages/upload?mode=replace&sortByName=false`,
          {
            method: 'POST',
            headers: authHeaders,
            body: form,
          },
        );
        if (!upRes.ok) {
          console.warn(`    Upload chương ${ch.parsedNum} lỗi: ${upRes.status}`);
        } else {
          await fetchJson(`${API_BASE}/admin/chapters/${chapterId}`, {
            method: 'PATCH',
            headers: { ...authHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({ isPublished: true }),
          });
          addedChapters++;
          console.log(`  + Chương ${ch.parsedNum}: ${downloadedPages} trang (.webp)`);
        }
      }
    }

    if (addedChapters > 0 || !existing) {
      processedStories++;
    }
  }

  console.log(`Hoàn tất! Đã xử lý ${processedStories} bộ truyện.`);
}

main().catch((err) => {
  console.error('Lỗi:', err.message);
  process.exit(1);
});
