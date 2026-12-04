import type { KitCatalogue, KitEntry, KitOccurrence } from './kit';

export const KIT_FREE_ENTRIES_PER_KIND = 10;

export function kitEntriesForKind(catalogue: KitCatalogue, kind: KitEntry['kind']) {
  return kind === 'expression' ? catalogue.expressions : kind === 'chunk' ? catalogue.chunks : catalogue.words;
}

// Always take the prefix of the full live category, before search/collection filters.
export function canAccessKitEntry(catalogue: KitCatalogue, entry: KitEntry, isUnlocked: boolean) {
  return isUnlocked || kitEntriesForKind(catalogue, entry.kind).slice(0, KIT_FREE_ENTRIES_PER_KIND).some(item => item.id === entry.id);
}

export function canAccessKitSource(occurrence: KitOccurrence, isUnlocked: boolean) {
  return isUnlocked || occurrence.isFreeExperience === true;
}
