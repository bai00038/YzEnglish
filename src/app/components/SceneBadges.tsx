export function SceneBadges({ isNew, className = "" }: {
  isNew: boolean;
  isHot?: boolean;
  isComing?: boolean;
  className?: string;
}) {
  if (!isNew) return null;

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      {isNew && <span className="display-serif rounded-full bg-accent/80 px-3 py-1 text-[12px] font-bold italic tracking-[0.08em] text-accent-foreground">NEW</span>}
    </div>
  );
}
