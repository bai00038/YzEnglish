import { useLayoutEffect, useRef, useState, type ImgHTMLAttributes } from 'react';

const waiting = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | undefined;

function coverObserver() {
  return observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      // A responsive shelf can exist in the DOM while display:none.
      if (!entry.isIntersecting || !entry.boundingClientRect.width || !entry.boundingClientRect.height) continue;
      waiting.get(entry.target)?.();
      waiting.delete(entry.target);
      observer?.unobserve(entry.target);
    }
  }, { rootMargin: '240px' });
}

/** Keep sizing in SceneCover/the editorial card; withhold the request, not the box. */
export function DeferredCoverImage({ src, srcSet, priority = false, style, ...props }:
  Omit<ImgHTMLAttributes<HTMLImageElement>, 'loading'> & { priority?: boolean }) {
  const ref = useRef<HTMLImageElement>(null);
  const [loadedSrc, setLoadedSrc] = useState(priority ? src : undefined);
  const ready = Boolean(src && loadedSrc === src);

  useLayoutEffect(() => {
    const image = ref.current;
    if (!image || !src || ready) return;
    const rect = image.getBoundingClientRect();
    const visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0
      && rect.top < window.innerHeight && rect.left < window.innerWidth;
    if (priority || visible || typeof IntersectionObserver === 'undefined') {
      setLoadedSrc(src);
      return;
    }
    const sharedObserver = coverObserver();
    waiting.set(image, () => setLoadedSrc(src));
    sharedObserver.observe(image);
    return () => {
      waiting.delete(image);
      sharedObserver.unobserve(image);
    };
  }, [src, ready, priority]);

  return <img {...props} ref={ref} src={ready ? src : undefined} srcSet={ready ? srcSet : undefined}
    loading="eager" decoding="async" style={{ ...style, visibility: ready ? style?.visibility : 'hidden' }} />;
}
