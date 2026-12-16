import { Archive } from 'lucide-react';
import { setEntryLearned, useMemberLearning } from '@/data/member-learning';

// Both review cards and the full notebook list invoke the same actions.
export function NotebookEntryActions({ entryId, label, iconOnly = false }: { entryId: string; label: string; iconOnly?: boolean }) {
  const { ready } = useMemberLearning();
  if (iconOnly) return <button type="button" className="kit-save-icon" disabled={!ready}
    aria-label={`标记为已学会 ${label}`} title="已学会" onClick={() => setEntryLearned(entryId, true)}>
    <Archive size={20} aria-hidden="true" />
  </button>;
  return <div className="kit-learning-actions notebook-entry-actions">
    <button type="button" disabled={!ready} aria-label={`标记为已学会 ${label}`} onClick={() => setEntryLearned(entryId, true)}>已学会</button>
  </div>;
}
