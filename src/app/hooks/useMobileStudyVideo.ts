import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { dictationRevealDelta } from './dictation-viewport';

const STUDY_DOCK_GAP = 16;

function isDictationInput(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
  return (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && Boolean(element.closest('.dictation-practice-card'));
}

export function useMobileStudyVideo(sectionRef: RefObject<HTMLElement | null>, enabled: boolean) {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  const [studySnapped, setStudySnapped] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const keyboardOpenRef = useRef(false);
  const [viewportTop, setViewportTop] = useState(0);
  const enterStudyRef = useRef<(() => void) | null>(null);
  const enterStudy = useCallback(() => {
    if (!enterStudyRef.current) return false;
    enterStudyRef.current();
    return true;
  }, []);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 768px)');
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!mobile || !enabled) {
      keyboardOpenRef.current = false;
      setKeyboardOpen(false); setViewportTop(0);
      return;
    }
    const viewport = window.visualViewport;
    let fullHeight = viewport?.height ?? window.innerHeight;
    let practiceSession = false;
    let layoutKeyboardOpen = false;
    let pendingInput: HTMLInputElement | HTMLTextAreaElement | null = null;
    let settleTimer = 0;
    const clearReveal = () => { window.clearTimeout(settleTimer); pendingInput = null; };
    const syncViewport = () => {
      const focused = isDictationInput(document.activeElement);
      const height = viewport?.height ?? window.innerHeight;
      const offset = viewport?.offsetTop ?? 0;
      const loss = Math.max(fullHeight - height, window.innerHeight - height - offset);
      if (focused) practiceSession = true;
      // Suspend snapping immediately on focus, but do not resize the video
      // during the same native tap that is opening Safari's keyboard.
      // Only a real viewport contraction switches the visible layout.
      if (practiceSession && loss > 100) layoutKeyboardOpen = true;
      else if (loss < 60) layoutKeyboardOpen = false;
      const open = practiceSession && layoutKeyboardOpen;
      keyboardOpenRef.current = focused || open;
      setKeyboardOpen(open);
      setViewportTop(open ? offset : 0);
      if (!open && !focused) {
        practiceSession = false;
        fullHeight = Math.max(fullHeight, height);
      }
    };
    const scheduleReveal = (delay: number) => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        const input = pendingInput;
        pendingInput = null; // Our own scroll must never schedule a second correction.
        if (!input || document.activeElement !== input || !layoutKeyboardOpen) return;
        const heading = sectionRef.current?.querySelector('.scene-study-heading');
        const delta = dictationRevealDelta(
          input.getBoundingClientRect(), viewport?.offsetTop ?? 0,
          viewport?.height ?? window.innerHeight, heading?.getBoundingClientRect().top,
        );
        if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
      }, delay);
    };
    const focus = () => {
      syncViewport();
      const input = document.activeElement;
      clearReveal();
      if (!isDictationInput(input)) return;
      pendingInput = input;
      // If focus precedes the keyboard, wait for the actual contraction.
      if (layoutKeyboardOpen) scheduleReveal(180);
    };
    const resize = () => {
      // Safari can pan before it resizes. Keep the same pending correction
      // through both events, even when the keyboard animation starts late.
      syncViewport();
      if (!keyboardOpenRef.current) { clearReveal(); return; }
      if (pendingInput && layoutKeyboardOpen) scheduleReveal(180);
    };
    const blur = () => { clearReveal(); syncViewport(); };
    // Manual scrolling cancels the pending focus correction; it never locks
    // the learner into the practice card while the keyboard is showing.
    const manualScroll = () => clearReveal();
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    window.addEventListener('touchmove', manualScroll, { passive: true });
    window.addEventListener('wheel', manualScroll, { passive: true });
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
    focus();
    return () => {
      clearReveal();
      keyboardOpenRef.current = false;
      document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur);
      window.removeEventListener('touchmove', manualScroll);
      window.removeEventListener('wheel', manualScroll);
      viewport?.removeEventListener('resize', resize); viewport?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
    };
  }, [mobile, enabled, sectionRef]);
  const videoDocked = mobile && enabled && (studySnapped || keyboardOpen);
  useEffect(() => {
    const section = sectionRef.current;
    if (!mobile || !enabled || !section) { setStudySnapped(false); return; }
    let snapped = false;
    let blocked = false;
    let aligning = false;
    let releaseGesture = false;
    let touchY = 0;
    let frame = 0;
    const target = () => window.innerWidth * 9 / 16 + STUDY_DOCK_GAP;
    let previous = section.getBoundingClientRect().top - target();
    const dismiss = () => {
      snapped = false;
      blocked = true;
      setStudySnapped(false);
    };
    const snap = () => {
      if (keyboardOpenRef.current || snapped) return;
      window.cancelAnimationFrame(frame);
      snapped = true;
      blocked = false;
      aligning = true;
      releaseGesture = false;
      setStudySnapped(true);
      frame = window.requestAnimationFrame(() => {
        if (keyboardOpenRef.current || isDictationInput(document.activeElement)) { aligning = false; return; }
        // The layout effect owns the single alignment after docking styles
        // commit. This frame only releases the guard for its scroll event.
        previous = section.getBoundingClientRect().top - target();
        aligning = false;
      });
    };
    enterStudyRef.current = snap;
    const scroll = () => {
      const distance = section.getBoundingClientRect().top - target();
      if (keyboardOpenRef.current || aligning || isDictationInput(document.activeElement)) { previous = distance; return; }
      if (snapped) {
        // Native momentum may carry the page back above the sticky slot
        // without a new touchstart. Release instead of forcing another scroll.
        if (distance > 12) dismiss();
        previous = distance;
        return;
      }
      if (blocked) {
        // Leave the docking point before allowing another approach from either side.
        if (Math.abs(distance) > 100) blocked = false;
      } else if (!snapped && ((previous > 0 && distance <= 0) || (previous < 0 && distance >= 0))) {
        snap();
      }
      previous = distance;
    };
    const start = (event: TouchEvent) => {
      if (keyboardOpenRef.current) return;
      touchY = event.touches[0]?.clientY ?? 0;
      releaseGesture = snapped;
    };
    const move = (event: TouchEvent) => {
      if (keyboardOpenRef.current) return;
      const nextY = event.touches[0]?.clientY ?? touchY;
      if (releaseGesture && Math.abs(nextY - touchY) > 12) dismiss();
      else if (snapped && !releaseGesture && event.cancelable) event.preventDefault();
    };
    const wheel = (event: WheelEvent) => {
      if (keyboardOpenRef.current) return;
      // Trackpads emit frequent sub-4px deltas. Each vertical wheel input
      // must release the dock, without waiting for a gap or blocking scroll.
      if (snapped && event.deltaY !== 0) dismiss();
    };
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('wheel', wheel, { passive: true });
    return () => {
      enterStudyRef.current = null;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('wheel', wheel);
    };
  }, [mobile, enabled, sectionRef]);
  useLayoutEffect(() => {
    if (!videoDocked || keyboardOpenRef.current || keyboardOpen) return;
    const section = sectionRef.current;
    if (!section) return;
    // Docking hides the start CTA and changes heading margins. Measure the
    // actual heading after that layout settles, identically from either side.
    const alignmentFrame = window.requestAnimationFrame(() => {
      if (keyboardOpenRef.current || isDictationInput(document.activeElement)) return;
      const heading = section.querySelector('.scene-study-heading') ?? section;
      const video = section.closest('.scene-page')?.querySelector('.scene-video-frame');
      // A sticky player can still be below the top when entering by button.
      const safeTop = (video?.getBoundingClientRect().height ?? 0) + STUDY_DOCK_GAP;
      const delta = heading.getBoundingClientRect().top - safeTop;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
    });
    return () => window.cancelAnimationFrame(alignmentFrame);
  }, [videoDocked, keyboardOpen, sectionRef]);
  return { videoDocked, keyboardOpen: mobile && keyboardOpen, viewportTop, enterStudy };
}
