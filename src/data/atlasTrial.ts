export const trialLimit = 6;
export const trialKey = 'yzenglish:atlas-trial:v1';

export function isTrialLocked(visited: string[], slug: string, member: boolean) {
  return !member && visited.length >= trialLimit && !visited.includes(slug);
}

export function readTrial(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(trialKey) || '[]');
    if (Array.isArray(saved) && saved.every(s => typeof s === 'string')) return [...new Set<string>(saved)];
  } catch { /* A failed write will show a storage warning on first use. */ }
  return [];
}

// Recheck inside the lock when two tabs try to claim the final slot together.
export async function visitAtlas(slug: string) {
  const claim = () => {
    const saved = readTrial();
    if (!saved.includes(slug) && !isTrialLocked(saved, slug, false)) {
      saved.push(slug);
      localStorage.setItem(trialKey, JSON.stringify(saved));
    }
    return saved;
  };
  return navigator.locks ? navigator.locks.request(trialKey, claim) : claim();
}
