import type { ReactNode } from 'react';
import { ChevronRight, LockKeyhole } from 'lucide-react';
import '@/styles/kit.css';

export interface KitListItem { id: string; text: string; meaningZh: string; meaningEn?: string }

// One grid/tile implementation for Kit and the personal learning lists.
// A tile either opens a card or exposes a separate learning action.
export function KitEntryList<T extends KitListItem>({ entries, onSelect, renderAction, isLocked, en = false }: {
  entries: T[]; onSelect?: (entry: T) => void; renderAction?: (entry: T) => ReactNode; isLocked?: (entry: T) => boolean; en?: boolean;
}) {
  if (!entries.length) return <p className="kit-empty">{en ? "No matching entries." : "没有找到匹配的条目。"}</p>;
  return <div className="kit-entry-list">{entries.map(entry => {
    const meaning = en ? entry.meaningEn : entry.meaningZh;
    const copy = <span className="kit-entry-list-copy"><strong>{entry.text}</strong>{meaning && <small>{meaning}</small>}</span>;
    return onSelect ? <button className="kit-entry-tile" type="button" key={entry.id} onClick={() => onSelect(entry)}
      aria-label={isLocked?.(entry) ? (en ? `${entry.text}, enter a membership code to unlock` : `${entry.text}，输入会员码解锁`) : undefined}>{copy}{isLocked?.(entry) ? <LockKeyhole size={16} /> : <ChevronRight size={16} />}</button>
      : <div className="kit-entry-tile" key={entry.id}>{copy}{renderAction?.(entry)}</div>;
  })}</div>;
}
