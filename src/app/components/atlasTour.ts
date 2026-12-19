import type { AtlasWord } from '@/data/atlas';

export type TourState = 'idle' | 'playing' | 'paused' | 'done';
export type PlayAudio = (word: AtlasWord, part?: 'word' | 'example', ended?: () => void) => void;

export function createAtlasTour(words: AtlasWord[], focus: (index: number) => void,
  play: PlayAudio, notify: (state: TourState) => void) {
  let route: number[] = [];
  let cursor = 0;
  let running = false;
  let generation = 0;
  let rate = 1;
  let pending: { timer: ReturnType<typeof setTimeout>; start: number; ms: number; action: () => void } | undefined;

  function schedule(ms: number, action: () => void) {
    const timer = setTimeout(() => {
      pending = undefined;
      action();
    }, ms / rate);
    pending = { timer, start: performance.now(), ms, action };
  }

  function step() {
    const token = generation;
    const index = route[cursor];
    const word = words[index];
    focus(index);
    function later(ms: number, action: () => void) {
      if (token === generation) schedule(ms, action);
    }
    function readWord() {
      play(word, 'word', () => later(600, readExample));
    }
    function readExample() {
      play(word, 'example', () => later(1000, advance));
    }
    function advance() {
      if (++cursor < route.length) step();
      else {
        running = false;
        route = [];
        notify('done');
      }
    }
    // Start narration with the camera so the inter-item pause is only one second.
    readWord();
  }

  return {
    setRate(next: number) {
      if (next === rate) return;
      const previous = rate;
      rate = next;
      if (pending) {
        clearTimeout(pending.timer);
        const elapsed = (performance.now() - pending.start) * previous;
        schedule(Math.max(0, pending.ms - elapsed), pending.action);
      }
    },
    start(yaw: number, pitch: number) {
      if (running) return;
      if (!route.length) {
        const offset = (i: number) => ((Number(words[i].yaw) - yaw) % 360 + 360) % 360;
        route = words.map((_, i) => i).filter(i => Number.isFinite(offset(i)) && Number.isFinite(words[i].pitch))
          .sort((a, b) => offset(a) - offset(b));
        if (!route.length) return;
        // Start near the centre of the current view, then sweep clockwise once.
        const distance = (i: number) => Math.hypot(Math.min(offset(i), 360 - offset(i)), Number(words[i].pitch) - pitch);
        const first = route.reduce((a, b) => distance(a) <= distance(b) ? a : b);
        route.push(...route.splice(0, route.indexOf(first)));
        cursor = 0;
      }
      running = true;
      notify('playing');
      step();
    },
    pause() {
      if (!running) return;
      running = false;
      generation++;
      clearTimeout(pending?.timer);
      pending = undefined;
      notify('paused');
    },
  };
}
