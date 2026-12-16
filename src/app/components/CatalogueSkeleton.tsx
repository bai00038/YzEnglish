import { Link } from 'react-router';
import { CollectionIcon } from './CollectionIcon';
import { SceneCover } from './SceneCover';
import type { SceneCollection } from '@/data/types';

export const editorialSceneSize = (short = false) => short
  ? 'min-h-[230px] md:min-h-[250px]'
  : 'min-h-[300px] md:min-h-[330px] min-[1025px]:min-h-[430px]';

export function EditorialSceneSkeleton({ short = false }: { short?: boolean }) {
  return <div aria-hidden="true" className={`rounded-[20px] bg-secondary/60 animate-pulse ${editorialSceneSize(short)}`} />;
}

export function CollectionShelfHeader({ collection, count, en = false }: {
  collection: Pick<SceneCollection, 'id' | 'name' | 'tagline' | 'titleEn'>;
  count?: number;
  en?: boolean;
}) {
  return <div className="mb-3">
    <div className="flex items-center gap-3">
      <CollectionIcon id={collection.id} size={27} className="shrink-0 text-primary" />
      <h2 id={`collection-${collection.id}`} className="shrink-0 font-sans text-[24px] font-bold leading-tight text-primary">{en ? (collection.titleEn || collection.name) : collection.name}</h2>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <span className="text-[12px] font-semibold text-secondary-foreground">{en ? <>{count ?? <span aria-hidden="true" className="inline-block h-3 w-[2ch] animate-pulse rounded bg-primary/10" />} scenes</> : <>共 {count ?? <span aria-hidden="true" className="inline-block h-3 w-[2ch] animate-pulse rounded bg-primary/10" />} 集</>}</span>
        <Link to={`${en ? '/en' : ''}/collections/${collection.id}`} className="text-[13px] font-bold text-primary hover:underline">{en ? 'View all →' : '查看全部 →'}</Link>
      </div>
    </div>
    {!en && <p className="mt-1 truncate pl-[39px] text-[12.5px] text-muted-foreground">{collection.tagline}</p>}
  </div>;
}

function CompactCardSkeleton() {
  return <div aria-hidden="true" className="flex w-full flex-col overflow-hidden rounded-[16px] bg-card">
    <SceneCover className="animate-pulse bg-secondary/60" />
    <div className="scene-card-compact-body p-3">
      <div className="h-[60px]"><div className="h-5 w-3/4 rounded bg-secondary" /><div className="mt-1 h-3 w-1/2 rounded bg-secondary" /></div>
      <div className="pt-1.5"><div className="h-4 w-2/3 rounded bg-secondary" /></div>
    </div>
  </div>;
}

export function SceneShelfSkeleton() {
  return <>
    <div className="scene-shelf-mobile" aria-hidden="true">
      {[0, 1].map(key => <div key={key} className="scene-shelf-tile"><CompactCardSkeleton /></div>)}
    </div>
    <div className="scene-shelf-desktop" aria-hidden="true">
      {[0, 1, 2, 3].map(key => <CompactCardSkeleton key={key} />)}
    </div>
  </>;
}

export function CollectionShelfSkeleton({ collection, en = false }: { collection: SceneCollection; en?: boolean }) {
  return <section aria-busy="true" aria-label={en ? `Loading ${collection.titleEn || collection.name}` : `正在加载${collection.name}`}>
    <CollectionShelfHeader collection={collection} en={en} />
    <SceneShelfSkeleton />
  </section>;
}
