import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { siteLanguage } from '@/config/site-language';
import type { AtlasSlide } from '@/data/atlas';
import { SplitPlayer } from '@/lib/split-player';
import { SceneVideoControls } from './SceneVideoControls';
import { LoopToggle } from './LoopToggle';
import '@/styles/scene-study.css';

const modes = [
  ['off', 'Off'], ['en', 'EN'],
  ['local', siteLanguage.subtitles.local], ['dual', siteLanguage.subtitles.dual],
] as const;
type Mode = typeof modes[number][0];

export function AtlasVideo({ src, title, subtitles, onClose }: {
  src: string;
  title: string;
  subtitles: AtlasSlide['subtitles'];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [player] = useState(() => {
    const instance = new SplitPlayer(document.createElement('audio'));
    instance.setLoop(true);
    return instance;
  });
  const [mode, setMode] = useState<Mode>('dual');
  const [loop, setLoop] = useState(player.loop);
  const [cue, setCue] = useState(subtitles?.find(line => line.start === 0));

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    player.start();
    player.attachVideo(video.current);
    player.setPlaylist([{ id: src, title, videoUrl: src }]);
    const unsubscribe = player.on(({ time }) => {
      setCue(subtitles?.find(line => line.start <= time && time < line.end));
    });
    void player.load(src, { autoplay: true });
    return () => {
      unsubscribe();
      player.destroy();
      modal.close();
    };
  }, [player, src, title, subtitles]);

  return (
    <dialog ref={dialog} className="atlas-modal-backdrop scene-page" aria-label={title}
      onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && frame.current?.classList.contains('is-web-fullscreen')) event.preventDefault();
      }}>
      <button type="button" className="atlas-modal-close" aria-label="关闭视频" onClick={onClose}>
        <X size={22} />
      </button>
      <div ref={frame} className="scene-video-frame atlas-video-frame">
        <video ref={video} playsInline disablePictureInPicture className="h-full w-full object-contain" />
        <SceneVideoControls player={player} frameRef={frame}
          onToggle={() => player.paused ? void player.play() : player.pause()}
          onSeek={seconds => player.seek(seconds)} />
        {cue && mode !== 'off' && (
          <div className="scene-video-subtitle absolute inset-x-0 flex justify-center pointer-events-none">
            <div className="text-center text-white">
              {mode !== 'local' && <p lang="en">{cue.en}</p>}
              {mode !== 'en' && <p lang="zh">{cue.zh}</p>}
            </div>
          </div>
        )}
        <div className="scene-video-controls">
          <LoopToggle enabled={loop} onChange={value => { player.setLoop(value); setLoop(value); }} overlay />
          {!!subtitles?.length && (
            <div className="scene-subtitle-switch" role="group" aria-label={siteLanguage.subtitles.group}>
              {modes.map(([key, label]) => (
                <button key={key} type="button" onClick={() => setMode(key)} aria-pressed={key === mode}
                  className={'scene-subtitle-option ' + (key === mode ? 'bg-white text-black' : 'text-white hover:bg-white/20')}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
