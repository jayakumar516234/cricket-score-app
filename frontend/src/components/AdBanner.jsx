export function AdBanner({ features, className = '' }) {
  if (!features?.adBannerEnabled || !features?.adBannerImage) return null;

  const safeLink =
    features.adBannerLink && /^https?:\/\//i.test(features.adBannerLink)
      ? features.adBannerLink
      : '';
  const alt = features.adBannerAlt || 'Sponsored Banner';

  const content = (
    <div className="relative w-full aspect-[6/1] max-h-[88px] overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs transition hover:shadow-md">
      <img src={features.adBannerImage} alt={alt} className="h-full w-full object-cover" />
      <span className="absolute right-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
        Ad
      </span>
    </div>
  );

  return (
    <div className={className}>
      {safeLink ? (
        <a href={safeLink} target="_blank" rel="noopener noreferrer" className="block">
          {content}
        </a>
      ) : (
        content
      )}
    </div>
  );
}
