import { getSceneNavigation } from '../../data/scene-navigation.ts';

export function isNavActive(pathname: string, path: string, search = '') {
  const en = pathname === '/en' || pathname.startsWith('/en/');
  if (pathname.startsWith('/scenes/') || pathname.startsWith('/en/scenes/')) {
    const returnTo = getSceneNavigation(search).returnTo;
    return path === (en && returnTo === '/explore' ? '/en/explore' : returnTo);
  }
  if (pathname.startsWith('/collections/')) return path === '/explore';
  if (pathname.startsWith('/en/collections/')) return path === '/en/explore';
  // Home ("/" and "/en") is exact-only, otherwise "/en" prefix-matches every English subpage.
  if (path === '/' || path === '/en') return pathname === path;
  return pathname === path || pathname.startsWith(`${path}/`);
}

// Language switch stays on the current page when a counterpart exists:
// / <-> /en, /explore <-> /en/explore,
// /scenes/:slug <-> /en/scenes/:slug, /collections/:id <-> /en/collections/:id, /kit <-> /en/kit.
// Pages without a counterpart (kit, my-learning, atlas...) fall back to that language's home.
export function languageSwitchPath(pathname: string, search = '') {
  const en = pathname === '/en' || pathname.startsWith('/en/');
  const bare = en ? pathname.replace(/^\/en/, '') || '/' : pathname;
  const hasCounterpart =
    bare === '/' ||
    bare === '/explore' ||
    bare.startsWith('/scenes/') ||
    bare.startsWith('/collections/') ||
    bare === '/kit' ||
    bare === '/my-learning' ||
    bare === '/about' ||
    bare === '/contact';
  if (!hasCounterpart) return en ? '/' : '/en';
  const target = en ? bare : bare === '/' ? '/en' : `/en${bare}`;
  return `${target}${search}`;
}

export function isKitFeed(params: URLSearchParams) {
  return params.get('mode') === 'feed' || params.has('q');
}
