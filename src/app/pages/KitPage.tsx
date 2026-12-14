import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronDown, ChevronLeft, ChevronRight, LockKeyhole, RotateCcw, Search, X } from 'lucide-react';
import { loadKitCatalogue, type KitCatalogue, type KitEntry } from '@/data/kit';
import { canAccessKitEntry } from '@/data/kit-access';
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
import { MembershipUnlockModal } from '@/app/components/MembershipUnlockModal';
import { KitFeedPlayer, Highlight } from '@/app/components/KitFeedPlayer';
import { AsyncPageSkeleton } from '@/app/components/AsyncPageSkeleton';
import '@/styles/kit.css';
import '@/styles/kit-feed.css';

const noScenes: ManifestScene[] = [];
export function KitPage() {
  const catalogue = useAsyncData(loadKitCatalogue, []);
  const scenes = useAsyncData(fetchManifestScenes, []);
  if (catalogue.error)
    return (
      <div className="feed-empty">
        锦囊库加载失败 <button onClick={() => location.reload()}>重试</button>
      </div>
    );
  if (!catalogue.data) return <AsyncPageSkeleton label="加载锦囊库" video />;
  return <Feed catalogue={catalogue.data} scenes={scenes.data ?? noScenes} />;
}

function Feed({ catalogue, scenes }: { catalogue: KitCatalogue; scenes: ManifestScene[] }) {
  const [params] = useSearchParams();
  const { isUnlocked } = useMembershipAccess();
  const [filters, setFilters] = useState<Filters>({
    ...emptyFilters,
    q: params.get('q') ?? '',
    scene: params.get('collection') ?? '',
  });
  const [selection, select] = useState({ id: params.get('entry') ?? '', example: 0, play: false });
  const [modal, setModal] = useState(false);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [buffer] = useState(createVideoBuffer);
  const entries = useMemo(() => orderedEntries(catalogue), [catalogue]);
  const levels = useMemo(() => new Map(scenes.map((s) => [s.externalId, levelGroup(s.level)])), [scenes]);
  const covers = useMemo(
    () => new Map(scenes.map((s) => [s.externalId, manifestEntryToScene(s).photo])),
    [scenes],
  );
  const rows = useMemo(() => filterFeed(entries, levels, filters), [entries, levels, filters]);
  const index = Math.max(
    0,
    rows.findIndex((r) => r.entry.id === selection.id),
  );
  const row = rows[index];
  const example = row?.sources[selection.example] ? selection.example : 0;
  const allowed = (entry: KitEntry) => canAccessKitEntry(catalogue, entry, isUnlocked);
  const locked = row && !allowed(row.entry);
  const next = rows[index + 1];
  const unlock = () => {
    stopKitAudio();
    setModal(true);
  };
  useEffect(() => () => buffer.clear(), [buffer, isUnlocked]);
  useEffect(() => {
    if (locked || !rows.length) buffer.clear();
  }, [buffer, locked, rows]);
  function update(patch: Partial<Filters>) {
    setFilters({ ...filters, ...patch });
    select({ id: '', example: 0, play: false });
  }
  function jump(i: number, example = 0) {
    if (!rows[i]) return;
    select({ id: rows[i].entry.id, example, play: true });
    if (!allowed(rows[i].entry)) unlock();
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
        <label className="feed-search">
          <Search size={19} />
          <input
            type="search"
            aria-label="搜索锦囊库"
            placeholder="搜索英文、中文释义或例句"
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
          />
          {filters.q && (
            <button aria-label="清除搜索" onClick={() => update({ q: '' })}>
              <X size={17} />
            </button>
          )}
        </label>
        <div className="feed-dropdowns">
          {dropdown(
            'scene',
            '场景',
            catalogue.collections.map((c) => (
              <optgroup key={c.id} label={c.name}>
                <option value={c.id}>{c.name}</option>
                {scenes
                  .filter((s) => s.collectionId === c.id && s.status !== 'coming')
                  .map((s) => (
                    <option key={s.externalId} value={s.externalId}>
                      {s.titleZh}
                    </option>
                  ))}
              </optgroup>
            )),
          )}
          {dropdown(
            'need',
            '表达需求',
            catalogue.expressionFunctions?.map((f) => (
              <option key={f.id} value={f.id}>
                {f.labelZh}
              </option>
            )),
          )}
          {dropdown(
            'level',
            '难度',
            ['入门', '进阶'].map((level) => <option key={level}>{level}</option>),
          )}
        </div>
        <div className="feed-sides" role="group" aria-label="说话方">
          {['我该说的', '对方常说'].map((label, i) => {
            const id = i ? 'other' : 'self';
            return (
              <button
                key={id}
                aria-pressed={filters.side === id}
                onClick={() => update({ side: filters.side === id ? '' : id })}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="feed-count">
          <span role="status">{rows.length} 条</span>
          <button onClick={() => update(emptyFilters)}>
            <RotateCcw size={13} />
            清空
          </button>
        </div>
      </div>
      {!row ? (
        <div className="feed-empty">
          没有匹配的条目<button onClick={() => update(emptyFilters)}>清空筛选</button>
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
                  <span>每类前 10 条可免费体验</span>
                  <b>输入会员码解锁</b>
                </button>
                <div className="feed-controls">
                  <button disabled={!index} onClick={() => move(-1)}>
                    <ChevronLeft />
                    上一个
                  </button>
                  <button disabled={!next} onClick={() => move(1)}>
                    下一个
                    <ChevronRight />
                  </button>
                </div>
              </article>
            ) : (
              <KitFeedPlayer
                key={
                  row.entry.id +
                  ':' +
                  row.sources[example].sceneId +
                  ':' +
                  example +
                  ':' +
                  row.sources[example].anchor_start
                }
                sceneSlug={scenes.find((s) => s.externalId === row.sources[example].sceneId)?.slug}
                row={row}
                q={filters.q}
                example={example}
                buffer={buffer}
                nextCard={next && allowed(next.entry) ? next.sources[0] : undefined}
                unlocked={isUnlocked}
                unlock={unlock}
                autoPlay={selection.play && !modal}
                previous={index > 0}
                next={!!next}
                move={move}
                changeExample={(n) => jump(index, n)}
                rate={rate}
                loop={loop}
                changeRate={() => setRate(rate === 1 ? 0.75 : rate === 0.75 ? 0.5 : 1)}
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
  allowed: (entry: KitEntry) => boolean;
  q: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(36);
  const end = Math.max(limit, index + 12);
  useEffect(() => {
    setLimit(36);
  }, [rows]);
  useEffect(() => {
    const el = list.current;
    const current = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!el || !current) return;
    const a = el.getBoundingClientRect(),
      b = current.getBoundingClientRect();
    if (b.top < a.top || b.bottom > a.bottom) el.scrollTop += b.top - a.top;
    if (b.left < a.left || b.right > a.right) el.scrollLeft += b.left - a.left;
  }, [index, rows]);
  return (
    <aside className="feed-queue">
      <div className="feed-queue-title">
        播放列表{' '}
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
        {rows.slice(0, end).map(({ entry, sources }, i) => {
          const cover = covers.get(sources[0].sceneId);
          return (
            <button key={entry.id} aria-current={index === i} onClick={() => jump(i)}>
              <span className="feed-thumb">
                {cover && <img loading="lazy" src={cover} alt="" />}
                <small>{i + 1}</small>
              </span>
              <span className="feed-label">
                <b>
                  <Highlight text={entry.text} q={q} />
                </b>
                <small>
                  <Highlight text={entry.meaningZh} q={q} />
                </small>
              </span>
              {!allowed(entry) && <LockKeyhole size={14} aria-label="会员专享" />}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
