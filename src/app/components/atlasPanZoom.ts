// Loaded only by the lazy AtlasRoam component. The low-level renderer lets us
// use the atlas' accessible buttons and audio controls instead of viewer chrome.
import 'pannellum';
import type { AtlasSlide, AtlasWord } from '@/data/atlas';

interface Renderer {
  init(image: HTMLImageElement, type: 'equirectangular', dynamic: boolean,
    horizontal: number, vertical: number, offset: number, ready: () => void, options: Record<string, never>): void;
  resize(): void;
  render(pitch: number, yaw: number, hfov: number): void;
  destroy(): void;
}
declare global {
  interface Window { libpannellum: { renderer: (surface: HTMLElement) => Renderer } }
}

type Point = { x: number; y: number };
const rad = Math.PI / 180;
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const centre = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function bindAtlasGestures(view: HTMLElement, surface: HTMLElement, plane: HTMLElement,
  image: HTMLImageElement, hotspots: AtlasWord[], tap: (index: number) => void,
  flat = false, swipe?: (direction: number) => void, initialView?: AtlasSlide["pano_initial_view"]) {
  let renderer: Renderer;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dots = Array.from(plane.querySelectorAll('button'), (button, i) => {
    const { yaw, pitch } = hotspots[i];
    return { button, x: 0, y: 0, visible: false, longitude: Number(yaw) * rad, latitude: Number(pitch) * rad };
  });
  const pointers = new Map<number, Point>();
  let width = view.clientWidth, height = view.clientHeight;
  const initialFov = () => width < height ? 70 : 90;
  let yaw = initialView?.yaw ?? 15, pitch = initialView?.pitch ?? -12, fov = initialFov();
  let animation = 0, vx = 0, vy = 0, lastMove = 0;
  let origin: Point | null = null;
  let lastTap: { at: number; point: Point } | null = null;
  const focal = () => width / (2 * Math.tan(fov * rad / 2));

  let positionCard: (() => void) | undefined;

  function draw() {
    yaw = ((yaw % 360 + 540) % 360) - 180;
    pitch = clamp(pitch, -70, 70);
    if (flat) {
      // Keep the image and its percentage coordinates in the same contain rectangle.
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      dots.forEach((dot, i) => {
        const h = hotspots[i];
        if (!('left' in h && 'top' in h)) return;
        dot.x = width / 2 + (Number(h.left) / 100 - .5) * image.naturalWidth * scale;
        dot.y = height / 2 + (Number(h.top) / 100 - .5) * image.naturalHeight * scale;
        dot.visible = true;
        dot.button.style.visibility = 'visible';
        dot.button.style.transform = `translate3d(${dot.x - 22}px,${dot.y - 22}px,0)`;
      });
      positionCard?.();
      return;
    }
    renderer.render(pitch * rad, yaw * rad, fov * rad);
    const sin = Math.sin(pitch * rad), cos = Math.cos(pitch * rad), f = focal();
    for (const dot of dots) {
      const { button, longitude, latitude } = dot;
      // Rotate the unit direction into camera space, then project onto the canvas.
      const delta = longitude - yaw * rad;
      const forward = Math.cos(latitude) * Math.cos(delta);
      const up = Math.sin(latitude);
      const depth = forward * cos + up * sin;
      const x = width / 2 + f * Math.cos(latitude) * Math.sin(delta) / depth;
      const y = height / 2 - f * (up * cos - forward * sin) / depth;
      const visible = depth > 0 && x >= 0 && x <= width && y >= 0 && y <= height;
      dot.x = x;
      dot.y = y;
      dot.visible = visible;
      button.style.visibility = visible ? 'visible' : 'hidden';
      if (visible) button.style.transform = `translate3d(${x - 22}px,${y - 22}px,0)`;
    }
    positionCard?.();
  }
  function resize() {
    width = view.clientWidth;
    height = view.clientHeight;
    if (!flat) renderer.resize();
    draw();
  }
  // Draw the replacement before releasing the preview, keeping camera and gestures live.
  function replaceImage(source: HTMLImageElement) {
    const next = window.libpannellum.renderer(surface);
    const previous = renderer;
    try {
      next.init(source, 'equirectangular', false, Math.PI * 2, Math.PI, 0, () => {
        renderer = next;
        resize();
      }, {});
    } catch (error) {
      renderer = previous;
      next.destroy();
      throw error;
    }
    previous?.destroy();
  }
  if (flat) {
    image.draggable = false;
    image.alt = '';
    surface.append(image);
    draw();
  } else replaceImage(image);

  function point(e: MouseEvent) {
    const rect = view.getBoundingClientRect();
    return { x: e.clientX - rect.left - width / 2, y: e.clientY - rect.top - height / 2 };
  }
  function ray(p: Point) {
    const f = focal(), sin = Math.sin(pitch * rad), cos = Math.cos(pitch * rad);
    const forward = f * cos + p.y * sin;
    return { x: Math.atan2(p.x, forward) / rad,
      y: Math.atan2(f * sin - p.y * cos, Math.hypot(forward, p.x)) / rad };
  }
  function zoom(next: number, from: Point, to = from) {
    const before = ray(from);
    fov = clamp(next, 40, 90);
    const after = ray(to);
    pitch += before.y - after.y;
    yaw += before.x - ray(to).x;
    draw();
  }
  function toggleAt(p: Point) {
    const start = performance.now(), initial = fov, target = fov < initialFov() - 2 ? initialFov() : 40;
    if (reduced.matches) return zoom(target, p);
    function step(now: number) {
      const t = clamp((now - start) / 230, 0, 1);
      zoom(target + (initial - target) * (1 - t) ** 3, p);
      if (t < 1) animation = requestAnimationFrame(step);
    }
    animation = requestAnimationFrame(step);
  }
  function coast(now: number) {
    if (reduced.matches || Math.hypot(vx, vy) < .003) return;
    const dt = clamp(now - lastMove, 0, 32);
    lastMove = now;
    const damping = Math.exp(-dt / 145);
    vx *= damping;
    vy *= damping;
    yaw += vx * dt;
    pitch += vy * dt;
    draw();
    animation = requestAnimationFrame(coast);
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    cancelAnimationFrame(animation);
    vx = vy = 0;
    lastMove = performance.now();
    view.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
    origin = pointers.size === 1 ? point(e) : null;
    if (!origin) lastTap = null;
  }
  function move(e: PointerEvent) {
    if (flat) return;
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const next = point(e);
    if (origin && distance(origin, next) <= 6) return;
    origin = lastTap = null;
    pointers.set(e.pointerId, next);
    if (pointers.size === 1) {
      const dx = (old.x - next.x) * fov / width;
      const dy = (next.y - old.y) * fov / width;
      const now = performance.now(), dt = Math.max(8, now - lastMove);
      vx = clamp(.5 * vx + .5 * dx / dt, -.32, .32);
      vy = clamp(.5 * vy + .5 * dy / dt, -.32, .32);
      lastMove = now;
      yaw += dx;
      pitch += dy;
      draw();
    } else if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      zoom(fov * distance(old, other) / Math.max(1, distance(next, other)), centre(old, other), centre(next, other));
    }
  }
  function cancel(e: PointerEvent) {
    if (pointers.delete(e.pointerId)) origin = lastTap = null;
  }
  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return;
    if (!origin) {
      if (!pointers.size && performance.now() - lastMove < 70) animation = requestAnimationFrame(coast);
      return;
    }
    const p = point(e), moved = distance(p, origin);
    if (flat && Math.abs(p.x - origin.x) > Math.max(45, Math.abs(p.y - origin.y))) {
      swipe?.(p.x < origin.x ? 1 : -1);
    }
    origin = null;
    if (moved > 6) return;
    let index = -1, best = Infinity;
    dots.forEach(({ button }, i) => {
      if (button.style.visibility !== 'visible') return;
      const r = button.getBoundingClientRect();
      const d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
      if (d <= r.width / 2 && d < best) { best = d; index = i; }
    });
    const at = performance.now();
    if (!flat && index === -1 && lastTap && at - lastTap.at < 320 && distance(lastTap.point, p) < 24) {
      lastTap = null;
      toggleAt(p);
      return;
    }
    lastTap = index === -1 ? { at, point: p } : null;
    tap(index);
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    cancelAnimationFrame(animation);
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1);
    zoom(fov * Math.exp(delta * .0015), point(e));
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowLeft': yaw -= 10; break;
      case 'ArrowRight': yaw += 10; break;
      case 'ArrowUp': pitch += 10; break;
      case 'ArrowDown': pitch -= 10; break;
      case '+': case '=': fov = Math.max(40, fov - 10); break;
      case '-': fov = Math.min(90, fov + 10); break;
      default: return;
    }
    cancelAnimationFrame(animation);
    e.preventDefault();
    view.focus({ preventScroll: true });
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(view);
  const controller = new AbortController();
  const { signal } = controller;
  view.addEventListener('pointerdown', down, { signal });
  view.addEventListener('pointermove', move, { signal });
  view.addEventListener('pointerup', up, { signal });
  view.addEventListener('pointercancel', cancel, { signal });
  view.addEventListener('lostpointercapture', cancel, { signal });
  if (!flat) view.addEventListener('wheel', wheel, { passive: false, signal });
  if (!flat) view.addEventListener('keydown', key, { signal });
  return {
    replaceImage,
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    stopMotion() { cancelAnimationFrame(animation); },
    focusWord(index: number) {
      if (flat || !dots[index]) return;
      cancelAnimationFrame(animation);
      const dot = dots[index];
      if (!Number.isFinite(dot.longitude + dot.latitude)) return;
      const targetYaw = dot.longitude / rad;
      const targetPitch = dot.latitude / rad;
      // Only pan to an object the learner can already see.
      if (!dot.visible || reduced.matches) {
        yaw = targetYaw;
        pitch = targetPitch;
        draw();
        if (!reduced.matches) view.animate([{opacity: .45}, {opacity: 1}], {duration: 160, easing: 'ease-out'});
        return;
      }
      const fromYaw = yaw, fromPitch = pitch;
      const dx = (targetYaw - yaw + 540) % 360 - 180;
      const dy = targetPitch - pitch;
      const distance = Math.hypot(dx, dy);
      if (distance < .1) return;
      const duration = clamp(distance * 12, 260, 620);
      const start = performance.now();
      function step(now: number) {
        const t = clamp((now - start) / duration, 0, 1);
        const progress = t * t * (3 - 2 * t);
        yaw = fromYaw + dx * progress;
        pitch = fromPitch + dy * progress;
        draw();
        if (t < 1) animation = requestAnimationFrame(step);
      }
      animation = requestAnimationFrame(step);
    },
    followCard(card: HTMLElement, index: number) {
      const dot = dots[index];
      let w = card.offsetWidth, h = card.offsetHeight;
      let side = '';
      // Project once per frame. Only measure the card when its content or size changes.
      function place() {
        if (!dot?.visible) {
          card.style.visibility = 'hidden';
          return;
        }
        const { x, y } = dot;
        const pad = 10;
        const gap = 32;
        const left = clamp(x - w / 2, pad, width - w - pad);
        const top = clamp(y - h / 2, pad, height - h - pad);
        const choices = [
          { side: 'above', left, top: y - h - gap },
          { side: 'below', left, top: y + gap },
          { side: 'right', left: x + gap, top },
          { side: 'left', left: x - w - gap, top },
        ];
        const fits = choices.filter(c => c.left >= pad && c.top >= pad &&
          c.left + w <= width - pad && c.top + h <= height - pad);
        let next = fits.find(c => c.side === side);
        if (!next) {
          // Prefer the side covering the fewest neighbouring targets, then stay there.
          let best = Infinity;
          for (const c of fits) {
            let score = 0;
            for (const other of dots) {
              if (other === dot || !other.visible) continue;
              if (other.x >= c.left - 18 && other.x <= c.left + w + 18 &&
                other.y >= c.top - 18 && other.y <= c.top + h + 18) {
                score += 1 + 100 / Math.max(1, Math.hypot(other.x - x, other.y - y));
              }
            }
            if (score < best) { best = score; next = c; }
          }
        }
        if (!next) { card.style.visibility = 'hidden'; return; }
        side = next.side;
        const vertical = side === 'above' || side === 'below';
        const tip = vertical ? clamp(x - next.left, 20, w - 20) : clamp(y - next.top, 20, h - 20);
        card.dataset.side = side;
        card.style.setProperty('--tip', tip + 'px');
        card.style.transform = `translate3d(${next.left}px,${next.top}px,0)`;
        card.style.visibility = 'visible';
      }
      const sizes = new ResizeObserver(() => {
        w = card.offsetWidth;
        h = card.offsetHeight;
        place();
      });
      sizes.observe(card);
      positionCard = place;
      place();
      return () => {
        sizes.disconnect();
        positionCard = undefined;
        card.style.removeProperty('transform');
        card.style.removeProperty('visibility');
        card.style.removeProperty('--tip');
        delete card.dataset.side;
      };
    },
    destroy() {
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(animation);
      if (flat) image.remove();
      else renderer.destroy();
    },
  };
}
