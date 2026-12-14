import { BookmarkCheck, BookmarkPlus } from 'lucide-react';
import { useMembershipAccess } from '@/data/membership';
import { addMistake, removeMistake, useMemberLearning } from '@/data/member-learning';

export function KitLearningActions({ entryId, sceneId = null, iconOnly = false, onRequestUnlock }: { onRequestUnlock?: () => void; iconOnly?: boolean; entryId: string; sceneId?: string | null }) {
  const { isUnlocked } = useMembershipAccess();
  const { notebook: mistakes, ready, unsupported } = useMemberLearning();
  if (!isUnlocked && !(iconOnly && onRequestUnlock)) return null;
  const saved = isUnlocked && mistakes.some(item => item.entryId === entryId);
  if (iconOnly) {
    const label = isUnlocked && unsupported ? '错题本即将开通' : saved ? '取消加入错题本' : '加入错题本';
    function toggleSaved() {
      if (!isUnlocked) return onRequestUnlock?.();
      if (saved) removeMistake(entryId);
      else addMistake(entryId, 'manual', sceneId);
    }
    const Icon = saved ? BookmarkCheck : BookmarkPlus;
    return <button type="button" className="kit-save-icon" aria-label={label} title={label}
      disabled={isUnlocked && (unsupported || !ready)} aria-pressed={saved}
      onClick={toggleSaved}>
      <Icon size={20} aria-hidden="true" />
    </button>;
  }
  if (unsupported) return <div className="kit-learning-actions" onClick={event => event.stopPropagation()}>
    <button type="button" disabled title="生词本即将开通">单词本即将开通</button>
  </div>;
  return <div className="kit-learning-actions" onClick={event => event.stopPropagation()}>
    <button type="button" disabled={!ready || saved} data-saved={saved || undefined} aria-pressed={saved} title={saved ? '已加入，请到我的学习的生词本管理' : '加入我的单词本'} onClick={() => addMistake(entryId, 'manual', sceneId)}>{saved ? '✓ 已加入单词本' : '＋ 加入单词本'}</button>

  </div>;
}
