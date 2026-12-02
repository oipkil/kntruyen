import type { BannerDto, BannerPosition } from '../types/api';

interface PromoBannerSlotProps {
  banners: BannerDto[];
  position: BannerPosition;
  className?: string;
}

export default function PromoBannerSlot({
  banners,
  position,
  className = '',
}: PromoBannerSlotProps) {
  const visibleBanners = [...banners]
    .filter((banner) => banner.isActive && banner.position === position)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (visibleBanners.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Đối tác nổi bật"
      className={`featured-partner-slot space-y-3 ${className}`.trim()}
    >
      {visibleBanners.map((banner) => (
        <a
          key={banner.id}
          href={banner.targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={banner.title}
          className="promo-card group relative block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <img
            src={banner.imageUrl}
            alt={banner.title}
            width={banner.width}
            height={banner.height}
            style={{ aspectRatio: `${banner.width} / ${banner.height}` }}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full object-cover transition duration-300 group-hover:scale-[1.01]"
          />
        </a>
      ))}
    </section>
  );
}
