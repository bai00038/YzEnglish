import '@/styles/async-page.css';

// Keep the page shell and footer outside the first viewport while data arrives.
// Decorative placeholders are replaced, rather than moving existing content.
export function AsyncPageSkeleton({ label, video = false }: { label: string; video?: boolean }) {
  return <div role="status" aria-busy="true" className="async-page-skeleton">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true">
      <div className="async-skeleton-title" />
      <div className="async-skeleton-copy" />
      {video ? <div className="async-skeleton-video" /> : <div className="async-skeleton-cards">{[0, 1, 2].map(key => <div key={key} />)}</div>}
    </div>
  </div>;
}
