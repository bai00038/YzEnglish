import { KitLearningActions } from './KitLearningActions';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { LoaderCircle, Volume2, X } from 'lucide-react';
import { loadKitAudioIndex, loadKitCatalogue, loadKitClipsIndex, normalizeKitText, type KitCatalogue, type KitOccurrence } from '@/data/kit';
import { kitLookupExamples } from '@/data/kit-word-matches';
import { findSceneKitMarks, type SceneKitMark } from '@/data/scene-kit-matches';
import { playKitExample, playKitTts, useKitAudio } from '@/data/kit-audio';
import { useMembershipAccess } from '@/data/membership';
import { MembershipUnlockModal } from './MembershipUnlockModal';
import '@/styles/scene-kit.css';

const markLabel = { word: '单词', chunk: '词伙' };
const keepListening = { interruptMedia: false };

function EntryDetails({ mark, audioUrl }: { mark: SceneKitMark; audioUrl?: string }) {
  const { entry, occurrence, markKind } = mark;
  const audio = useKitAudio();
  const ttsId = `tts:${normalizeKitText(entry.text)}`;
  const ttsActive = audio.id === ttsId && !audio.error;
  const examples = kitLookupExamples(entry, occurrence).filter(source => source.sceneId !== occurrence.sceneId).slice(0, 2);
  const ownAudio = audio.id === ttsId || examples.some(source => audio.id === `source:${source.sceneId}:${source.anchor_start}`);
  return <>
    <p className="scene-kit-category">{markLabel[markKind]}</p>
    <div className="scene-kit-title-row">
      <h2 className="scene-kit-title">{entry.text}</h2>
      <button type="button" className="scene-kit-tts" aria-label={ttsActive ? '停止发音' : `播放发音：${entry.text}`} aria-pressed={ttsActive} aria-busy={ttsActive && audio.loading}
        onClick={() => { void playKitTts(entry.text, audioUrl, keepListening); }}>
        {ttsActive && audio.loading ? <LoaderCircle size={19} className="animate-spin" aria-hidden="true" /> : <Volume2 size={19} className={ttsActive ? 'scene-kit-speaking' : undefined} aria-hidden="true" />}
      </button>
    </div>
    {entry.phonetic && <p className="scene-kit-pronunciation">{entry.phonetic}</p>}
    <p className="scene-kit-meaning">{entry.pos && <span className="scene-kit-pos">{entry.pos}</span>}{entry.meaningZh}</p>
    {(entry.explanation || entry.note) && <p className="scene-kit-note">{entry.explanation || entry.note}</p>}
    {examples.length > 0 && <>
      <h3 className="scene-kit-examples-heading">其他集原声例句</h3>
      <ul className="scene-kit-examples">{examples.map(source => {
        const active = audio.id === `source:${source.sceneId}:${source.anchor_start}` && !audio.error;
        return <li key={`${source.sceneId}:${source.anchor_start}`}>
          <div className="scene-kit-example-copy"><p className="scene-kit-example-sentence">{source.displayExample}</p><p className="scene-kit-source">{source.sceneId}《{source.titleZh}》</p></div>
          <button type="button" className="scene-kit-example-play" disabled={source.anchor_start === null}
            aria-label={active ? '停止例句原声' : `播放例句：${source.displayExample}`} aria-pressed={active} aria-busy={active && audio.loading}
            onClick={() => { void playKitExample(source, keepListening); }}>
            {active && audio.loading ? <LoaderCircle size={19} className="animate-spin" aria-hidden="true" /> : <Volume2 size={19} className={active ? 'scene-kit-speaking' : undefined} aria-hidden="true" />}
          </button>
        </li>;
      })}</ul>
    </>}
    {ownAudio && audio.error && <p role="status" className="scene-kit-error">{audio.error}</p>}
    <KitLearningActions entryId={entry.id} sceneId={occurrence.sceneId} />
  </>;
}

export function SceneKitText({ text, sceneId, anchorStart, isFreeExperience = false }: {
  text: string; sceneId: string; anchorStart?: number; isFreeExperience?: boolean;
}) {
  const { isUnlocked } = useMembershipAccess();
  const canLookup = isFreeExperience || isUnlocked;
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [catalogue, setCatalogue] = useState<KitCatalogue | null>(null);
  const [audioIndex, setAudioIndex] = useState<Record<string, { audioUrl: string }>>({});
  const [selection, setSelection] = useState<{ match: SceneKitMark; anchor: HTMLButtonElement } | null>(null);
  const dismissClick = useRef<(() => void) | null>(null);
  useEffect(() => {
    let active = true;
    loadKitCatalogue().then(data => { if (active) setCatalogue(data); }).catch(() => {});
    loadKitAudioIndex().then(index => { if (active) setAudioIndex(index); }).catch(() => {});
    void loadKitClipsIndex().catch(() => {});
    return () => { active = false; dismissClick.current?.(); };
  }, []);
  useEffect(() => { setSelection(null); }, [sceneId, text, anchorStart]);
  useEffect(() => { if (!canLookup) setSelection(null); else setUnlockOpen(false); }, [canLookup]);
  const matches = useMemo(() => findSceneKitMarks(text, sceneId, anchorStart, catalogue), [text, sceneId, anchorStart, catalogue]);
  const virtualAnchor = useMemo(() => ({ current: selection ? { getBoundingClientRect: () => selection.anchor.getBoundingClientRect(), contextElement: selection.anchor } : null }), [selection]);

  function trigger(mark: SceneKitMark) {
    const { start, end } = mark;
    if (start === end) return null;
    return <button key={`${start}:${end}:${mark.entry.id}`} type="button" className={`scene-kit-word is-${mark.markKind}`}
      aria-label={`查看${markLabel[mark.markKind]}：${mark.entry.text}`} aria-haspopup="dialog" aria-expanded={Boolean(selection && selection.match.entry.id === mark.entry.id && selection.match.start === mark.start && selection.match.end === mark.end)}
      onPointerDown={event => event.stopPropagation()} onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') event.stopPropagation(); }}
      onClick={event => {
        event.stopPropagation();
        if (!canLookup) { setUnlockOpen(true); return; }
        const anchor = event.currentTarget;
        setSelection(previous => previous?.anchor === anchor ? null : { match: mark, anchor });
      }}>{text.slice(start, end)}</button>;
  }
  let cursor = 0;
  const parts = matches.map(mark => { const before = text.slice(cursor,mark.start); cursor = mark.end; return <Fragment key={`${mark.start}:${mark.entry.id}`}>{before}{trigger(mark)}</Fragment>; });
  return <>{parts}{text.slice(cursor)}
    <MembershipUnlockModal open={unlockOpen} onOpenChange={setUnlockOpen} />
    <Popover.Root modal={false} open={Boolean(selection)} onOpenChange={open => { if (!open) setSelection(null); }}>
      {selection && <>
        <Popover.Anchor virtualRef={virtualAnchor} />
        <Popover.Portal><Popover.Content className="scene-kit-popup" align="start" sideOffset={9} collisionPadding={12} sticky="always"
          aria-label={`${markLabel[selection.match.markKind]}：${selection.match.entry.text}`}
          onOpenAutoFocus={event => event.preventDefault()} onCloseAutoFocus={event => event.preventDefault()}
          onClick={event => event.stopPropagation()}
          onKeyDown={event => { if (event.key.startsWith('Arrow') || event.key === ' ') event.stopPropagation(); }}
          onPointerDownOutside={event => {
            // Consume the dismissing tap: a click on the surrounding sentence
            // must close this card without also toggling lesson playback.
            event.preventDefault(); event.detail.originalEvent.preventDefault();
            dismissClick.current?.();
            const consume = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); cleanup(); };
            const cleanup = () => { document.removeEventListener('click',consume,true); window.clearTimeout(timer); dismissClick.current = null; };
            const timer = window.setTimeout(cleanup,800);
            document.addEventListener('click',consume,true); dismissClick.current = cleanup;
            setSelection(null);
          }}>
          <Popover.Close className="scene-kit-close" aria-label="关闭词卡"><X size={16} /></Popover.Close>
          <div className="scene-kit-popup-scroll"><EntryDetails mark={selection.match} audioUrl={audioIndex[selection.match.entry.key]?.audioUrl ?? selection.match.entry.audioUrl ?? undefined} /></div>
          <Popover.Arrow className="scene-kit-arrow" width={12} height={6} />
        </Popover.Content></Popover.Portal>
      </>}
    </Popover.Root>
  </>;
}
