import { PageHeading } from "@/app/components/PageHeading";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router";
import { CollectionIcon, CollectionIconDefs, collectionShortcutClass } from "@/app/components/CollectionIcon";
import { SceneCard } from "@/app/components/SceneCard";
import { useNavVisibility } from "@/app/components/nav-visibility";
import { CollectionShelfHeader, CollectionShelfSkeleton, SceneShelfSkeleton } from "@/app/components/CatalogueSkeleton";
import { ErrorState } from "@/app/components/DataState";
import { useCollections } from "@/data/collections-access";
import { COLLECTION_TAGS, DEFAULT_COLLECTIONS } from "@/data/content-collections";
import type { CollectionWithScenes } from "@/data/collections-access";
import { isSceneVisible } from "@/data/preview";

const CATALOGUE_TAGS = [{ id: "All", label: "全部" }, ...COLLECTION_TAGS];

function CollectionShortcuts({ collections, onSelect, loading = false, en = false }: { collections: CollectionWithScenes[]; loading?: boolean; en?: boolean; onSelect: (id: string) => void }) {
  const navRef = useRef<HTMLElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const nav = navRef.current;
    const row = rowRef.current;
    if (!nav || !row) return;

    const updateEdges = () => {
      const left = nav.scrollLeft > 1;
      const right = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 1;
      setEdges(previous => previous.left === left && previous.right === right ? previous : { left, right });
    };

    updateEdges();
    nav.addEventListener("scroll", updateEdges, { passive: true });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(nav);
    observer.observe(row);
    return () => {
      nav.removeEventListener("scroll", updateEdges);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="relative mt-2">
      <nav ref={navRef} aria-label={en ? "Collection shortcuts" : "合集快捷导航"} className="overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div ref={rowRef} className="flex w-max min-w-full gap-3 lg:justify-between lg:gap-2">
          {collections.filter(collection => loading || collection.scenes.some(scene => scene.status === "live")).map(collection => (
            <button key={collection.id} type="button" onClick={() => onSelect(collection.id)} className={collectionShortcutClass}>
              <CollectionIcon id={collection.id} size={15} className="text-primary" />
              {en ? (collection.titleEn || collection.name) : collection.name}
            </button>
          ))}
        </div>
      </nav>
      {edges.left && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-[linear-gradient(to_right,var(--background),transparent)]" />}
      {edges.right && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-[linear-gradient(to_left,var(--background),transparent)]" />}
    </div>
  );
}

function CollectionSection({ collection, eager = false, en = false }: { collection: CollectionWithScenes; eager?: boolean; en?: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(eager);
  const liveScenes = collection.scenes.filter(scene => isSceneVisible(scene));

  useEffect(() => {
    if (isNearViewport || !sectionRef.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsNearViewport(true);
      observer.disconnect();
    }, { rootMargin: "1000px 0px" });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [isNearViewport]);

  if (liveScenes.length === 0) {
    return (
      <div className="flex h-10 items-center justify-between rounded-[14px] border border-border bg-secondary/55 px-4 text-muted-foreground">
        <span className="font-zh-serif text-[17px] font-bold">{en ? (collection.titleEn || collection.name) : collection.name}</span>
        <span className="text-[12px] font-semibold">{en ? "Coming soon" : "建设中"}</span>
      </div>
    );
  }

  return (
    <section ref={sectionRef} id={`shelf-${collection.id}`} className="scroll-mt-[192px] lg:scroll-mt-[212px]" aria-labelledby={`collection-${collection.id}`}>
      <CollectionShelfHeader collection={collection} count={liveScenes.length} en={en} />
      {isNearViewport ? <>
        <div className="scene-shelf-mobile">
          {liveScenes.map(scene => (
            <div key={scene.externalId ?? scene.id} className="scene-shelf-tile">
              <SceneCard compact showProgress={false} en={en} scene={scene} collectionLabels={[en ? (collection.titleEn || collection.name) : collection.name]} />
            </div>
          ))}
        </div>
        <div className="scene-shelf-desktop">
          {liveScenes.slice(0, 4).map(scene => <SceneCard compact showProgress={false} en={en} key={scene.externalId ?? scene.id} scene={scene} collectionLabels={[en ? (collection.titleEn || collection.name) : collection.name]} />)}
        </div>
      </> : <SceneShelfSkeleton />}
    </section>
  );
}

export function ExplorePage({
  activeCategory, setActiveCategory,
  searchQuery, setSearchQuery,
}: {
  activeCategory: string; setActiveCategory: (c: string) => void;
  searchQuery: string; setSearchQuery: (q: string) => void;
}) {
  const { pathname } = useLocation();
  const en = pathname === "/en" || pathname.startsWith("/en/");
  const [searchParams] = useSearchParams();
  const { data: collectionsData, loading, error } = useCollections();
  const collections = collectionsData ?? DEFAULT_COLLECTIONS.filter(collection => !collection.hidden).slice().sort((a, b) => a.shelfOrder - b.shelfOrder).map(collection => ({ ...collection, scenes: [] }));
  const requestedTag = searchParams.get("tag");
  const { hidden: navHidden, hold: holdNav } = useNavVisibility();
  const releaseHoldRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (requestedTag && CATALOGUE_TAGS.some(tag => tag.id === requestedTag)) {
      setActiveCategory(requestedTag);
      setSearchQuery("");
    }
  }, [requestedTag, setActiveCategory, setSearchQuery]);
  const query = searchQuery.trim().toLowerCase();
  const hasActiveFilter = activeCategory !== "All" || Boolean(query);
  const collectionNames = new Map(collections.map(collection => [collection.id, en ? (collection.titleEn || collection.name) : collection.name]));
  const filteredScenes = collections
    .flatMap(collection => collection.scenes)
    .filter(scene => isSceneVisible(scene))
    .filter(scene => {
      const matchesTag = activeCategory === "All" || (scene.tags ?? []).includes(activeCategory);
      const matchesQuery = !query || [scene.titleEn, scene.titleZh, scene.desc, (scene.searchKeywords ?? []).join(" ")]
        .some(value => value.toLowerCase().includes(query));
      return matchesTag && matchesQuery;
    });
  return (
    <div className="pb-10">
      <CollectionIconDefs />
      <div className={`sticky top-[65px] z-40 bg-background transition-transform duration-300 ease-out md:top-[73px] lg:top-[77px] ${navHidden ? "-translate-y-[calc(100%+65px)] md:-translate-y-[calc(100%+73px)] lg:-translate-y-[calc(100%+77px)]" : "translate-y-0"}`}>
        <div className="mx-auto max-w-[1180px] px-3 py-3 md:px-8">
          <form className="box-border flex h-[36px] w-full items-center gap-3 rounded-full bg-card py-0 pl-4 pr-4 md:h-[40px] shadow-[0_1px_2px_rgba(18,51,37,0.04),0_4px_14px_rgba(18,51,37,0.05)] transition-shadow focus-within:shadow-[0_1px_2px_rgba(18,51,37,0.04),0_4px_14px_rgba(18,51,37,0.05),0_0_0_2px_rgba(26,74,53,0.18)]" onSubmit={event => event.preventDefault()}>
            <input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} onFocus={() => { releaseHoldRef.current = holdNav(); }} onBlur={() => { releaseHoldRef.current?.(); releaseHoldRef.current = null; }}
              placeholder={en ? "Search scenes: dentist, returns, ordering food…" : "搜索场景或合集：牙医、退货、点餐…"}
              className="h-full min-w-0 flex-1 bg-transparent py-0 text-[14px] leading-none text-foreground outline-none placeholder:text-[14px] placeholder:text-muted-foreground" />
            {searchQuery && <button type="button" onClick={() => setSearchQuery("")} aria-label={en ? "Clear search" : "清除搜索"} className="text-muted-foreground hover:text-foreground"><X size={14} /></button>}
            <button type="submit" aria-label={en ? "Search" : "搜索"} className="grid h-full w-7 flex-shrink-0 place-items-center text-muted-foreground transition-colors hover:text-foreground"><Search size={18} /></button>
          </form>
          {!hasActiveFilter && collections.length > 0 && (
            <CollectionShortcuts collections={collections} loading={loading} en={en} onSelect={id => {
              const release = holdNav();
              window.setTimeout(release, 1200);
              document.getElementById(`shelf-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }} />
          )}
        </div>
      </div>

      <main className="mx-auto max-w-[1180px] px-3 py-2 md:px-8 md:py-2">
        {loading ? <div className="space-y-8">{collections.map(collection => <CollectionShelfSkeleton key={collection.id} collection={collection} en={en} />)}</div> : error ? <ErrorState message={error} /> : hasActiveFilter ? (
          <section>
            <div className="mb-4 flex items-center justify-between gap-4">
              <PageHeading>{en ? "Search results" : "搜索结果"}</PageHeading>
              <p className="text-[13px] font-semibold text-muted-foreground">{en ? `${filteredScenes.length} scenes` : `共 ${filteredScenes.length} 个场景`}</p>
            </div>
            {filteredScenes.length ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {filteredScenes.map(scene => <SceneCard compact showProgress={false} en={en} key={scene.externalId ?? scene.id} scene={scene} collectionLabels={scene.collectionId ? [collectionNames.get(scene.collectionId) ?? ""] : []} />)}
              </div>
            ) : <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">{en ? "No matching scenes. Try another keyword." : "没有找到匹配的场景，换个关键词或标签试试。"}</div>}
          </section>
        ) : (
          <div className="space-y-8">
            {collections.map((collection, index) => <CollectionSection key={collection.id} collection={collection} eager={index < 2} en={en} />)}
          </div>
        )}
      </main>
    </div>
  );
}
