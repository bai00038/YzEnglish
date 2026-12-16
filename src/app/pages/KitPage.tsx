import { isKitFeed } from '@/app/components/nav-utils';
import { KitStudy } from '@/app/components/KitStudy';
import { suggestEntries } from '@/data/kit-search';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { ChevronDown, LockKeyhole, RotateCcw, Search, X } from 'lucide-react';
import { loadKitCatalogue, type KitCatalogue } from '@/data/kit';
import { canPlayFeedRow } from '@/data/kit-trial';
import { useMembershipAccess } from '@/data/membership';
import { useAsyncData } from '@/data/useAsyncData';
import { fetchManifestScenes, manifestEntryToScene, type ManifestScene } from '@/data/oss-content';
import { createVideoBuffer } from '@/data/kit-video';
import { stopKitAudio } from '@/data/kit-audio';
import {
  emptyFilters,
  filterFeed,
  levelGroup,
  orderedEntries,
  type Filters,
  type FeedRow,
} from '@/data/kit-feed';
import { kitEntryForSense } from '@/data/scene-kit-matches';
import { MembershipUnlockModal } from '@/app/components/MembershipUnlockModal';
import { FeedControls, KitFeedPlayer, Highlight } from '@/app/components/KitFeedPlayer';
import { AsyncPageSkeleton } from '@/app/components/AsyncPageSkeleton';
import '@/styles/kit.css';
import '@/styles/kit-feed.css';

const noScenes: ManifestScene[] = [];
export function KitPage() {
  const en = useLocation().pathname.startsWith('/en');
  const [params] = useSearchParams();
  const immersive = isKitFeed(params);
  const { key } = useLocation();
  // Keep the selected example across a trip to the feed without navigating on each audio change.
  const [study, setStudy] = useState({ key, index: 0 });
  const catalogue = useAsyncData(loadKitCatalogue, []);
  const scenes = useAsyncData(fetchManifestScenes, []);
  if (catalogue.error)
    return (
      <div className="feed-empty">
        {en ? "Phrase Kit failed to load" : "锦囊库加载失败"} <button onClick={() => location.reload()}>{en ? "Retry" : "重试"}</button>
      </div>
    );
  if (!catalogue.data) return <AsyncPageSkeleton label={en ? "Loading Phrase Kit" : "加载锦囊库"} video />;
  if (!immersive) return <KitStudy catalogue={catalogue.data} studyExample={{
    index: study.key === key ? study.index : 0,
    select: index => setStudy({ key, index }),
  }} />;
  return <Feed catalogue={catalogue.data} scenes={scenes.data ?? noScenes} />;
}

function Feed({ catalogue, scenes }: { catalogue: KitCatalogue; scenes: ManifestScene[] }) {
  const en = useLocation().pathname.startsWith('/en');
  const [params] = useSearchParams();
  const { isUnlocked } = useMembershipAccess();
  const [filters, setFilters] = useState<Filters>({
    ...emptyFilters,
    q: params.get('q') ?? '',
    scene: params.get('collection') ?? '',
  });
  const [draft, setDraft] = useState(filters.q);
  const composing = useRef(false);
  const [selection, select] = useState({ id: params.get('entry') ?? '', play: 0 });
  const [modal, setModal] = useState(false);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const entries = useMemo(() => orderedEntries(catalogue), [catalogue]);
  const levels = useMemo(() => new Map(scenes.map((s) => [s.externalId, levelGroup(s.level)])), [scenes]);
  const covers = useMemo(
    () => new Map(scenes.map((s) => [s.externalId, manifestEntryToScene(s).photo])),
    [scenes],
  );
  const rows = useMemo(() => filterFeed(entries, levels, filters), [entries, levels, filters]);
  const buffer = useMemo(() => createVideoBuffer({
    rows, filters, api: (import.meta.env.VITE_MEMBERSHIP_API_URL ?? '').replace(/\/+$/, ''),
  }), [rows, filters, isUnlocked]);
  const suggestions = useMemo(() => {
    if (rows.length || !filters.q.trim()) return [];
    const eligible = filterFeed(entries, levels, { ...filters, q: '' });
    return suggestEntries([...new Set(eligible.map(r => r.entry))], filters.q);
  }, [rows, filters, entries, levels]);
  const index = Math.max(
    0,
    rows.findIndex((r) => r.exampleKey === selection.id || r.entry.id === selection.id),
  );
  const row = rows[index];
  const allowed = (i: number) => canPlayFeedRow(i, rows[i].source.sceneId, isUnlocked);
  const locked = row && !allowed(index);
  const next = rows[index + 1];
  // Only natural playback wraps. A single result repeats via the loop control.
  const autoIndex = next ? index + 1 : 0;
  const canAdvance = rows.length > 1 && !modal;
  const nextExample = next?.entry === row?.entry ? next : undefined;
  const nextCardIndex = rows.findIndex((r, i) => i > index && r.entry.id !== row.entry.id);
  const nextCard = rows[nextCardIndex];
  const skipEntry = nextCard ? () => jump(nextCardIndex) : undefined;
  const unlock = () => {
    stopKitAudio();
    setModal(true);
  };
  useEffect(() => () => buffer.clear(), [buffer, isUnlocked]);
  useEffect(() => {
    if (locked || !rows.length) buffer.clear();
  }, [buffer, locked, rows]);
  useEffect(() => {
    if (locked) setModal(true);
  }, [locked, row?.exampleKey]);
  function update(patch: Partial<Filters>) {
    if (patch.q !== undefined) setDraft(patch.q);
    setFilters({ ...filters, ...patch });
    select({ id: '', play: 0 });
  }
  function jump(i: number) {
    if (!rows[i]) return;
    select((prev) => ({ id: rows[i].exampleKey, play: prev.play + 1 }));
    if (!allowed(i)) unlock();
  }
  const move = (step: number) => jump(index + step);
  const touch = useRef<[number, number] | null>(null);
  const gestures = {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      touch.current = [t.clientX, t.clientY];
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touch.current;
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start[0];
      if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - start[1]) * 1.6)
        move(dx < 0 ? 1 : -1);
      touch.current = null;
    },
  };
  const dropdown = (key: 'scene' | 'need' | 'level', title: string, options: React.ReactNode) => (
    <label className="feed-select" data-active={!!filters[key]}>
      <select aria-label={title} value={filters[key]} onChange={(e) => update({ [key]: e.target.value })}>
        <option value="">{title}</option>
        {options}
      </select>
      <ChevronDown size={15} />
    </label>
  );
  return (
    <section className="kit-feed">
      <div className="feed-filters">
        <form
          className="feed-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (!composing.current) update({ q: draft.trim() });
          }}
        >
          <input
            type="search"
            enterKeyHint="search"
            aria-label={en ? "Search Phrase Kit" : "搜索锦囊库"}
            placeholder={en ? "Search phrases or example sentences" : "搜索英文、中文释义或例句"}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229))
                event.preventDefault();
            }}
          />
          {draft && (
            <button type="button" className="feed-search-clear" aria-label={en ? "Clear search" : "清除搜索"} onClick={() => update({ q: '' })}>
              <X size={14} />
            </button>
          )}
          <button type="submit" className="feed-search-submit" aria-label={en ? "Search" : "搜索"}><Search size={18} aria-hidden="true" /></button>
        </form>
        <div className="feed-dropdowns">
          {dropdown(
            'scene',
            en ? 'Collection' : '场景',
            catalogue.collections.map((c) => (
              <option key={c.id} value={c.id}>
                {en ? c.titleEn : c.name}
              </option>
            )),
          )}
          {dropdown(
            'need',
            en ? 'Function' : '表达需求',
            catalogue.expressionFunctions?.map((f) => (
              <option key={f.id} value={f.id}>
                {en ? ({ help: 'Asking for help', info: 'Asking for info', clarify: 'Checking understanding', explain: 'Explaining', request: 'Making requests', booking: 'Booking & rescheduling', gratitude: 'Polite phrases', decline: 'Saying no politely', complain: 'Complaining', social: 'Small talk' } as Record<string, string>)[f.id] ?? f.labelZh : f.labelZh}
              </option>
            )),
          )}
          {dropdown(
            'level',
            en ? 'Level' : '难度',
            ['入门', '进阶'].map((level) => <option key={level} value={level}>{en ? (level === '入门' ? 'Beginner' : 'Intermediate') : level}</option>),
          )}
        </div>
        <div className="feed-count">
          <span role="status">{en ? `${rows.length} examples` : `${rows.length} 条例句`}</span>
          <button onClick={() => update(emptyFilters)}>
            <RotateCcw size={13} />
            {en ? "Clear" : "清空"}
          </button>
        </div>
      </div>
      {!row ? (
        <div className="feed-empty">
          <strong>{en ? "No matching entries" : "没有匹配的条目"}</strong>
          {suggestions.length > 0 && (
            <div className="feed-suggestions">
              {en ? "Similar entries" : "相近条目"}
              {suggestions.map(q => <button key={q} onClick={() => update({ q })}>{q}</button>)}
            </div>
          )}
          <button onClick={() => update(emptyFilters)}>{en ? "Clear filters" : "清空筛选"}</button>
        </div>
      ) : (
        <div className="feed-layout">
          <div className="feed-stage" {...gestures}>
            {locked ? (
              <article className="feed-card">
                <button className="feed-screen feed-lock" onClick={unlock}>
                  <LockKeyhole size={30} />
                  <strong>
                    <Highlight q={filters.q} text={row.entry.text} />
                  </strong>
                  <span>{en ? "The first 10 examples in these results are free" : "当前结果前 10 条例句可免费体验"}</span>
                  <b>{en ? "Enter a membership code to unlock" : "输入会员码解锁"}</b>
                </button>
                <FeedControls previous={index > 0} next={!!next} move={move} skipEntry={skipEntry} />
              </article>
            ) : (
              <KitFeedPlayer
                key={row.exampleKey + ':' + selection.play}
                sceneSlug={scenes.find((s) => s.externalId === row.source.sceneId)?.slug}
                poster={covers.get(row.source.sceneId)}
                row={row}
                q={filters.q}
                buffer={buffer}
                nextExample={nextExample && allowed(index + 1) ? nextExample.source : undefined}
                nextCard={nextCard && allowed(nextCardIndex) ? nextCard.source : undefined}
                unlocked={isUnlocked}
                unlock={unlock}
                autoPlay={selection.play > 0 && !modal}
                previous={index > 0}
                next={!!next}
                skipEntry={skipEntry}
                advance={canAdvance ? () => jump(autoIndex) : undefined}
                move={move}
                rate={rate}
                loop={loop}
                changeRate={setRate}
                toggleLoop={() => setLoop(!loop)}
              />
            )}
          </div>
          <Sequence rows={rows} index={index} jump={jump} covers={covers} allowed={allowed} q={filters.q} />
        </div>
      )}
      <MembershipUnlockModal open={modal} onOpenChange={setModal} />
    </section>
  );
}

function Sequence({
  rows,
  index,
  jump,
  covers,
  allowed,
  q,
}: {
  rows: FeedRow[];
  index: number;
  jump: (i: number) => void;
  covers: Map<string, string | undefined>;
  allowed: (index: number) => boolean;
  q: string;
}) {
  const en = useLocation().pathname.startsWith('/en');
  const list = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(36);
  const end = Math.max(limit, index + 12);
  useEffect(() => {
    setLimit(36);
  }, [rows]);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const current = el.children[index];
    if (!current) return;
    const a = el.getBoundingClientRect(),
      b = current.getBoundingClientRect();
    if (b.top < a.top || b.bottom > a.bottom) el.scrollTop += b.top - a.top;
    if (b.left < a.left || b.right > a.right) el.scrollLeft += b.left - a.left;
  }, [index, rows]);
  return (
    <aside className="feed-queue">
      <div className="feed-queue-title">
        {en ? "Examples" : "例句列表"}
        <span>
          {index + 1} / {rows.length}
        </span>
      </div>
      <div
        ref={list}
        className="feed-sequence"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (
            end < rows.length &&
            el.scrollHeight - el.scrollTop - el.clientHeight < 250 &&
            el.scrollWidth - el.scrollLeft - el.clientWidth < 350
          )
            setLimit(end + 36);
        }}
      >
        {rows.slice(0, end).map((row, i) => {
          const { entry, source } = row;
          const cover = covers.get(source.sceneId);
          return (
            <div className="feed-item" key={row.exampleKey}>
              <div className="feed-row" data-active={index === i}>
                <button className="feed-entry" aria-current={index === i} onClick={() => jump(i)}>
                  <span className="feed-thumb">
                    {cover && <img loading="lazy" src={cover} alt="" />}
                    <small>{i + 1}</small>
                    {!allowed(i) && <LockKeyhole size={15} aria-label={en ? "Members only" : "会员专享"} />}
                  </span>
                  <span className="feed-label">
                    <b>
                      <Highlight
                        text={source.displayExample || source.anchor_line || entry.text}
                        q={q}
                        entry={entry}
                      />
                    </b>
                    {row.direct ? (
                      <small>
                        {source.sceneId}{en ? (source.titleEn ? ` · ${source.titleEn}` : "") : ` · ${source.titleZh}`}
                      </small>
                    ) : (en ? entry.meaningEn : kitEntryForSense(entry, source).meaningZh) ? (
                      <small>
                        <Highlight text={(en ? entry.meaningEn : kitEntryForSense(entry, source).meaningZh)!} q={q} />
                      </small>
                    ) : null}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
