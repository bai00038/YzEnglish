import { useEffect, useRef, useState, type ReactNode } from 'react';
import { collectionShortcutClass } from './CollectionIcon';

export function KitFilterRow({ label, selected, options, onChange }: {
  label: string; selected: string; options: { id: string; label: string; count?: number; icon?: ReactNode }[]; onChange: (id: string) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const optionKeys = options.map(option => option.id).join('|');
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () => {
      const next = { left: row.scrollLeft > 3, right: row.scrollWidth - row.clientWidth - row.scrollLeft > 3 };
      setEdges(old => old.left === next.left && old.right === next.right ? old : next);
    };
    update();
    row.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(() => {
      const chip = row.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (chip) row.scrollTo({ left: Math.max(0, chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2) });
      update();
    });
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    return () => { row.removeEventListener('scroll', update); observer.disconnect(); };
  }, [optionKeys]);
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (row && chip) row.scrollTo({ left: Math.max(0, chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2) });
  }, [selected, optionKeys]);
  return <div className="kit-filter-wrap">
    <div className="kit-filter-chips" ref={rowRef} role="group" aria-label={label}>
      {options.map(option => <button key={option.id} type="button" className={collectionShortcutClass} aria-pressed={selected === option.id} onClick={() => onChange(option.id)}>
        {option.icon}{option.label}{option.count !== undefined && <span className="kit-filter-count">{option.count}</span>}
      </button>)}
    </div>
    {edges.left && <div aria-hidden="true" className="kit-filter-fade is-left" />}
    {edges.right && <div aria-hidden="true" className="kit-filter-fade is-right" />}
  </div>;
}
