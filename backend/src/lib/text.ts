const naturalCollator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
});

/**
 * BR-005: Normalize Vietnamese text to lowercase, unaccented, collapsed whitespace.
 */
export function normalizeVietnamese(input: string): string {
  return input
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * BR-005: Generate URL-safe slug from Vietnamese/Unicode text.
 */
export function slugify(input: string): string {
  return normalizeVietnamese(input)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * BR-005: Build normalized searchText from title, altTitle, and author.
 */
export function buildSearchText(
  title: string,
  altTitle?: string | null,
  author?: string | null,
): string {
  return normalizeVietnamese([title, altTitle ?? '', author ?? ''].filter(Boolean).join(' '));
}

/**
 * BR-010: Case-insensitive natural sort comparator (e.g. 1.png < 2.png < 10.png).
 */
export function naturalCompare(a: string, b: string): number {
  return naturalCollator.compare(a, b);
}

/**
 * BR-010: Non-mutating natural sort for strings or objects with a key extractor.
 */
export function naturalSort<T>(
  items: readonly T[],
  getKey: (item: T) => string = (item) => String(item),
): T[] {
  return [...items].sort((a, b) => naturalCompare(getKey(a), getKey(b)));
}
