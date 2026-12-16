import { KitFilterRow } from "@/app/components/KitFilterRow";
import { filterKitExpressions, kitExpressionFilters } from "@/data/kit-v2";
import { kitCatalogueCount } from "@/data/catalogue-counts";
import { ViewModeSwitch } from "@/app/components/ViewModeSwitch";
import { compileSearch } from "@/data/kit-search";
import { KitEntryList } from "@/app/components/KitEntryList";
import { PageSectionHeader } from "@/app/components/PageSectionHeader";
import { EntryCardReview, KitPageLayout, type StudyExample } from "@/app/components/KitEntryCard";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { ArrowRight, ArrowRightLeft, BookOpen, LockKeyhole, Search, X } from "lucide-react";
import { useMembershipAccess } from "@/data/membership";
import { loadKitClipsIndex, loadKitAudioIndex, type KitCatalogue, type KitEntry } from "@/data/kit";
import { stopKitAudio } from "@/data/kit-audio";
import { canAccessKitEntry, kitEntriesForKind, KIT_FREE_ENTRIES_PER_KIND } from "@/data/kit-access";
import { MembershipUnlockModal } from "@/app/components/MembershipUnlockModal";
import { CollectionIcon, CollectionIconDefs } from "@/app/components/CollectionIcon";
import "@/styles/kit.css";

function KitSearch({ value, onChange, label, en = false }: { value: string; onChange: (value: string) => void; label: string; en?: boolean }) {
  return <form className="kit-search" onSubmit={event => event.preventDefault()}><input value={value}
    aria-label={label} placeholder={label} onChange={event => onChange(event.target.value)} />
    {value && <button type="button" className="kit-search-clear" aria-label={en ? "Clear search" : "清除搜索"} onClick={() => onChange("")}><X size={14} /></button>}
    <button type="submit" className="kit-search-submit" aria-label={en ? "Search" : "搜索"}><Search size={18} /></button></form>;
}

export function KitStudy({ catalogue, studyExample }: { catalogue: KitCatalogue; studyExample: StudyExample }) {
  const { isUnlocked } = useMembershipAccess();
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pendingEntry, setPendingEntry] = useState<{ entry: KitEntry; scope: string | null; expressionFilter: string } | null>(null);
  const rememberedCollection = useRef<string | null>(null);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const en = location.pathname.startsWith('/en');
  const kind = params.get("kind") === "word" ? "word" : params.get("kind") === "chunk" ? "chunk" : "expression";
  const collectionId = kind === "expression" ? null : params.get("collection");
  const expressionFilters = useMemo(() => kitExpressionFilters(catalogue, en), [catalogue, en]);
  const expressionFilter = kind === "expression" && expressionFilters.some(item => item.id === params.get("filter")) ? params.get("filter")! : "all";
  const listMode = params.get("view") === "list";
  const isHome = !params.has("kind") && !collectionId && !params.has("entry");

  useEffect(() => {
    if (kind !== "expression") rememberedCollection.current = collectionId;
  }, [kind, collectionId]);

  useEffect(() => {
    void loadKitClipsIndex().catch(() => {});
    void loadKitAudioIndex().catch(() => {});
  }, []);

  useLayoutEffect(() => {
    stopKitAudio();
    setQuery("");
    return stopKitAudio;
  }, [location.key, isUnlocked]);

  useEffect(() => {
    if (!isUnlocked) return;
    if (pendingEntry) {
      const next = new URLSearchParams({ kind: pendingEntry.entry.kind, entry: pendingEntry.entry.id });
      if (pendingEntry.entry.kind === 'expression' && pendingEntry.expressionFilter !== 'all') next.set('filter', pendingEntry.expressionFilter);
      if (pendingEntry.scope && pendingEntry.entry.kind !== 'expression') next.set('collection', pendingEntry.scope);
      setParams(next);
      setPendingEntry(null);
    }
    setModalOpen(false);
  }, [isUnlocked, pendingEntry, setParams]);

  const scopedEntries = useMemo(() => {
    const source = kitEntriesForKind(catalogue, kind);
    const filtered = kind === "expression" ? filterKitExpressions(source, expressionFilter) : source;
    return filtered.filter(entry => !collectionId || entry.occurrences.some(item => item.collectionId === collectionId));
  }, [catalogue, kind, collectionId, expressionFilter]);
  const entries = scopedEntries;
  const searching = query.trim().length > 0;
  // Global search: one box covers all three layers (表达 / 固定搭配 / 单词),
  // matching entry text, Chinese meaning, and example sentences.
  const allEntries = useMemo(() => [...catalogue.expressions, ...kitEntriesForKind(catalogue, "chunk"), ...catalogue.words], [catalogue]);
  const groupedResults = useMemo(() => {
    if (!searching) return [];
    const { span, chinese } = compileSearch(query);
    const ranked = allEntries.flatMap(entry => {
      const rank = span(entry.text) ? 0
        : chinese && span(entry.meaningZh) ? 1
        : entry.occurrences.some(item => span(item.displayExample || item.anchor_line || "")) ? 2 : -1;
      return rank < 0 ? [] : [{ entry, rank }];
    }).sort((a, b) => a.rank - b.rank || a.entry.text.length - b.entry.text.length);
    return (en ? [["expression", "Expressions"], ["chunk", "Chunks"], ["word", "Vocabulary"]] : [["expression", "表达"], ["chunk", "固定搭配"], ["word", "单词"]] as const)
      .map(([groupKind, label]) => ({ kind: groupKind, label, entries: ranked.filter(item => item.entry.kind === groupKind).map(item => item.entry) }))
      .filter(group => group.entries.length > 0);
  }, [searching, query, allEntries, en]);
  const resultCount = groupedResults.reduce((total, group) => total + group.entries.length, 0);
  const selectedIndex = Math.max(0, entries.findIndex(entry => entry.id === params.get("entry")));
  const current = entries[selectedIndex];
  const currentLocked = Boolean(current && !canAccessKitEntry(catalogue, current, isUnlocked));
  useEffect(() => {
    if (!isHome && !listMode && params.has("entry") && currentLocked) { stopKitAudio(); setModalOpen(true); }
  }, [isHome, listMode, currentLocked, current?.id, params]);
  const collection = catalogue.collections.find(item => item.id === collectionId);
  const kindLabel = en ? (kind === "word" ? "Vocabulary" : kind === "chunk" ? "Chunks" : "Expressions") : (kind === "word" ? "单词" : kind === "chunk" ? "固定搭配" : "表达");
  const kindEnglish = kind === "word" ? "Vocabulary" : kind === "chunk" ? "Chunks" : "Expressions";
  const expressionLabel = expressionFilters.find(item => item.id === expressionFilter)?.label;
  const title = en ? (kind === "expression" && expressionFilter !== "all" ? `${expressionLabel} · Expressions` : collection ? `${collection.titleEn} · ${kindLabel}` : `All ${kindLabel}`) : (kind === "expression" && expressionFilter !== "all" ? `${expressionLabel}·表达` : collection ? `${collection.name}·${kindLabel}` : `全部${kindLabel}`);

  function openCategory(nextKind: KitEntry["kind"]) {
    setPendingEntry(null);
    setParams({ kind: nextKind });
  }
  function changeFilter(nextKind: KitEntry["kind"], nextCollection: string | null) {
    setPendingEntry(null);
    const next = new URLSearchParams({ kind: nextKind });
    if (nextKind !== "expression" && nextCollection) next.set("collection", nextCollection);
    if (listMode) next.set("view", "list");
    setParams(next);
    setSlideDir(0);
  }

  function changeExpressionFilter(filter: string) {
    setPendingEntry(null);
    const next = new URLSearchParams({ kind: 'expression' });
    if (filter !== 'all') next.set('filter', filter);
    if (listMode) next.set('view', 'list');
    setParams(next); setSlideDir(0);
  }

  const [slideDir, setSlideDir] = useState(0);
  const wheelLock = useRef(0);
  const wheelAcc = useRef(0);
  function openEntry(entry: KitEntry, scope = collectionId) {
    // A global-search hit may live in another layer/collection: jump unscoped
    // so the target card is always in the destination list.
    const jumpScope = searching ? null : scope;
    const jumpFilter = searching ? "all" : expressionFilter;
    if (!canAccessKitEntry(catalogue, entry, isUnlocked)) {
      stopKitAudio(); setPendingEntry({ entry, scope: jumpScope, expressionFilter: jumpFilter }); setModalOpen(true); return;
    }
    setPendingEntry(null);
    setQuery("");
    const next = new URLSearchParams({ kind: entry.kind, entry: entry.id });
    if (entry.kind === "expression" && jumpFilter !== "all") next.set("filter", jumpFilter);
    if (jumpScope && entry.kind !== "expression") next.set("collection", jumpScope);
    setParams(next);
  }
  function moveEntry(delta: number) {
    const next = entries[selectedIndex + delta];
    if (next) {
      setSlideDir(delta);
      openEntry(next);
    }
  }
  useEffect(() => {
    if (isHome || listMode || modalOpen || currentLocked) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], [role="dialog"]')) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const next = entries[selectedIndex + (event.key === "ArrowRight" ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      moveEntry(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entries, selectedIndex, params, setParams, isHome, listMode, isUnlocked, catalogue, modalOpen, currentLocked]);
  useEffect(() => {
    if (isHome || listMode || modalOpen || currentLocked) return;
    const onWheel = (event: WheelEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.closest(".kit-carousel")) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      const now = Date.now();
      if (now < wheelLock.current) return;
      wheelAcc.current += event.deltaX;
      if (Math.abs(wheelAcc.current) < 50) return;
      const step = wheelAcc.current > 0 ? 1 : -1;
      wheelAcc.current = 0;
      wheelLock.current = now + 450;
      moveEntry(step);
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [entries, selectedIndex, isHome, listMode, isUnlocked, catalogue, modalOpen, currentLocked]);

  const studying = !isHome && !listMode;
  const layoutClass = studying ? "section-page async-page-shell kit-study" : "section-page async-page-shell";
  const changeView = (nextListMode: boolean) => {
    const next = new URLSearchParams(params);
    if (nextListMode) next.set("view", "list"); else next.delete("view");
    setParams(next);
  };
  return <KitPageLayout home={isHome} cardMode={studying} className={layoutClass}>
    <PageSectionHeader title={isHome ? (en ? 'Phrase Kit' : '锦囊库') : title} subtitle={isHome && !en ? 'Survival Kit' : undefined}
      back={isHome ? undefined : { to: en ? '/en/kit' : '/kit', label: en ? 'Back to Phrase Kit' : '返回锦囊库' }}
      description={en ? (isHome ? `${kitCatalogueCount(catalogue)} entries · ${catalogue.expressions.length} expressions / ${catalogue.chunks.length} chunks / ${catalogue.words.length} words` : `${kindLabel} · ${entries.length} entries`) : (isHome ? `共 ${kitCatalogueCount(catalogue)} 条 · 表达 ${catalogue.expressions.length} / 固定搭配 ${catalogue.chunks.length} / 单词 ${catalogue.words.length}` : `${kind === 'expression' ? '表达＝句式' : kind === 'chunk' ? '固定搭配＝词伙' : '单词'} · ${collection?.titleEn || kindEnglish} · 共 ${entries.length} 条`)}
      headingAside={!isHome && <div className="kit-kind-links" aria-label={en ? "Switch content type" : "切换内容类型"}>
        {(en ? [{ kind: 'expression', label: 'Expressions' }, { kind: 'chunk', label: 'Chunks' }, { kind: 'word', label: 'Vocabulary' }] : [{ kind: 'expression', label: '表达' }, { kind: 'chunk', label: '固定搭配' }, { kind: 'word', label: '单词' }] as const)
          .filter(item => item.kind !== kind).map(item => <button key={item.kind} type="button" className="kit-kind-link"
            onClick={() => changeFilter(item.kind, kind === 'expression' ? rememberedCollection.current : collectionId)}>
            <ArrowRightLeft size={15} aria-hidden="true" />{item.label}
          </button>)}
      </div>}
      action={(isHome || entries.length > 0) && <div className="kit-header-actions">
        <KitSearch value={query} onChange={setQuery} en={en} label={en ? "Search: expressions / chunks / words" : "搜索：表达 / 搭配 / 单词"} />
        {!isHome && <ViewModeSwitch listMode={listMode} onChange={changeView} en={en} />}
      </div>}
      controls={!isHome && (kind === 'expression'
        ? <KitFilterRow label={en ? "Filter by function" : "按表达功能筛选"} selected={expressionFilter} options={expressionFilters} onChange={changeExpressionFilter} />
        : <><CollectionIconDefs /><KitFilterRow label={en ? "Filter by collection" : "按合集筛选"} selected={collectionId ?? 'all'}
            options={[{ id: 'all', label: en ? 'All' : '全部' }, ...catalogue.collections.map(item => ({ id: item.id, label: en ? item.titleEn : item.name, icon: <CollectionIcon id={item.id} size={15} /> }))]}
            onChange={id => changeFilter(kind, id === 'all' ? null : id)} /></>)}
    />
    {searching ? <>
      <p className="kit-empty" role="status">{en ? (resultCount ? `${resultCount} found — tap one to open its card` : "No matching entries. Try another word.") : (resultCount ? `找到 ${resultCount} 条，点一条定位到卡片` : "没有找到匹配的条目，换个词试试")}</p>
      {groupedResults.map(group => <section key={group.kind} className="kit-search-group" aria-label={en ? `${group.label} results` : `${group.label}搜索结果`}>
        <h3>{group.label}<span>{en ? group.entries.length : `${group.entries.length} 条`}</span></h3>
        <KitEntryList entries={group.entries} onSelect={entry => openEntry(entry)} en={en}
          isLocked={entry => !canAccessKitEntry(catalogue, entry, isUnlocked)} />
      </section>)}
    </> : isHome ? <>
      <div className="kit-category-grid">
        <CategoryCard en={en} label={en ? "Expressions" : "表达"} english="Expressions" kind="expression" entries={catalogue.expressions}
          description={en ? "Ready-to-say sentence patterns." : "表达＝句式，开口就能用。"} isUnlocked={isUnlocked} onClick={() => openCategory("expression")} />
        <CategoryCard en={en} label={en ? "Chunks" : "固定搭配"} english="Chunks" kind="chunk" entries={kitEntriesForKind(catalogue, "chunk")}
          description={en ? "Words that naturally go together." : "固定搭配＝词伙，经常一起说的词。"} isUnlocked={isUnlocked} onClick={() => openCategory("chunk")} />
        <CategoryCard en={en} label={en ? "Vocabulary" : "单词"} english="Vocabulary" kind="word" entries={catalogue.words}
          description={en ? "Words you will actually use in these scenes." : "场景里真正会用到的词。"} isUnlocked={isUnlocked} onClick={() => openCategory("word")}
          collectionTotal={catalogue.collections.length} />
      </div>
    </> : <>
      {entries.length === 0 ? <div className="kit-pending"><BookOpen size={32} />
        <h2>{en ? `${kindLabel} coming soon` : `${kindLabel}提炼中`}</h2>
        <p>{en ? "This collection is still being prepared." : (kind === "word" ? "各集讲义中的核心词会逐合集整理到这里。" : `这个合集的${kindLabel}还在提炼中`)}</p>
      </div>
      : listMode ? <KitEntryList entries={entries} onSelect={entry => openEntry(entry)} en={en}
        isLocked={entry => !canAccessKitEntry(catalogue, entry, isUnlocked)} /> : currentLocked ? <div className="kit-locked">
      <LockKeyhole size={34} /><p>{en ? `The first ${KIT_FREE_ENTRIES_PER_KIND} entries in each category are free. Enter a membership code to unlock this one.` : `每类前 ${KIT_FREE_ENTRIES_PER_KIND} 条可免费体验，输入会员码解锁这个条目。`}</p>
      <button type="button" className="kit-primary is-pill" onClick={() => setModalOpen(true)}>{en ? "Enter a code to unlock everything" : "输入会员码，解锁全部条目"}</button>
    </div> : <>
      <EntryCardReview onRequestUnlock={() => { stopKitAudio(); setModalOpen(true); }} current={current} previous={entries[selectedIndex - 1]} next={entries[selectedIndex + 1]}
        studyExample={studyExample}
        audioOnly allowExampleAudio={!currentLocked} index={selectedIndex} total={entries.length} onMove={moveEntry} slideDir={slideDir}
        previousLocked={Boolean(entries[selectedIndex - 1] && !canAccessKitEntry(catalogue, entries[selectedIndex - 1], isUnlocked))}
        nextLocked={Boolean(entries[selectedIndex + 1] && !canAccessKitEntry(catalogue, entries[selectedIndex + 1], isUnlocked))} />
      </>}
    </>}
    <MembershipUnlockModal open={modalOpen} onOpenChange={setModalOpen} />
  </KitPageLayout>;
}

function CategoryCard({ label, english, kind, entries, description, isUnlocked, onClick, collectionTotal = 0, en = false }: {
  label: string; english: string; kind: KitEntry["kind"]; entries: KitEntry[]; description: string;
  isUnlocked: boolean; onClick: () => void; collectionTotal?: number; en?: boolean;
}) {
  const completedCollections = new Set(entries.flatMap(entry => entry.occurrences.map(source => source.collectionId))).size;
  return <button type="button" className={`kit-category-card is-${kind}`} onClick={onClick}
    aria-label={en ? `${label}, ${entries.length} entries${isUnlocked ? '' : `, first ${KIT_FREE_ENTRIES_PER_KIND} free`}` : `${label}，${entries.length ? `${isUnlocked ? '' : '共 '}${entries.length} 条${isUnlocked ? '' : ` · 免费体验前 ${KIT_FREE_ENTRIES_PER_KIND} 条`}` : '提炼中'}，开始练习`}>
    <div className="kit-category-heading"><h2>{label}{!en && <em>{english}</em>}</h2>
      {!isUnlocked && <span className="kit-member-label">{en ? "Free preview" : "免费体验"}</span>}
    </div>
    <p className="kit-category-description">{description}</p>
    {kind === "word" && entries.length === 0
      ? <div className="kit-word-progress"><p>{en ? `Progress ${completedCollections} / ${collectionTotal} collections` : `提炼进度 ${completedCollections} / ${collectionTotal} 个合集`}</p>
          <progress value={completedCollections} max={collectionTotal} />
          <p>{en ? "Drawn from each episode, only words that actually appear." : "从每集讲义的词表逐条提炼，只收片子里真正出现过的词。"}</p></div>
      : <div className="kit-category-examples"><span className="kit-example-label">{en ? "e.g." : "比如"}</span>
          {entries.slice(0, 2).map(entry => { const m = en ? entry.meaningEn : entry.meaningZh; return <div key={entry.id}><strong>{entry.text}</strong>{m && <small>{m.length > (en ? 60 : 24) ? m.split(en ? /\. / : /[；;。]/)[0] : m}</small>}</div>; })}
        </div>}
    <div className="kit-category-footer">
      <span className="kit-category-total">{entries.length > 0 ? <><span className="kit-category-count">{!isUnlocked && !en && <span>共 </span>}<b>{entries.length}</b><span>{en ? " entries" : " 条"}</span></span>
        {!isUnlocked && <small className="kit-trial-hint">{en ? ` · first ${KIT_FREE_ENTRIES_PER_KIND} free` : ` · 免费体验前 ${KIT_FREE_ENTRIES_PER_KIND} 条`}</small>}</> : (en ? 'Coming soon' : '提炼中')}</span>
      <span className="kit-category-cta" aria-hidden="true">{en ? (isUnlocked ? 'Start practicing' : 'Free preview') : (isUnlocked ? '开始练习' : '免费体验')}<ArrowRight size={16} /></span>
    </div>
  </button>;
}
