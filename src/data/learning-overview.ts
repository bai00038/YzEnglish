import { isLessonCompleted, lessonStatus, type ProgressRecord } from './learning-status.ts';
// Presentation selectors only: §十五's persisted records remain unchanged.
export function splitLearningScenes<T extends { id: number; externalId?: string }>(scenes: T[], progress: Record<string, ProgressRecord>) {
  const records = scenes.flatMap(scene => {
    const record = progress[scene.externalId || String(scene.id)];
    return record && lessonStatus(record) !== 'unstarted' ? [{ scene, progress: record }] : [];
  }).sort((a, b) => b.progress.updatedAt.localeCompare(a.progress.updatedAt));
  return { continuing: records.filter(item => !isLessonCompleted(item.progress)), completed: records.filter(item => isLessonCompleted(item.progress)) };
}

export type MessageAction = { label: string; path: string };
export type SiteMessage = { id: string; type: 'announcement' | 'new-scene' | 'personal'; title: string; body: string; publishedAt: string; action?: MessageAction; href?: string };
export function isInternalMessagePath(value: unknown): value is string {
  return typeof value === 'string' && /^\/(?!\/|\\)/.test(value) && !/[\u0000-\u0020\u007f\\]/.test(value);
}
export function getMessageAction(message: SiteMessage, en = false): MessageAction | undefined {
  const localize = (path: string) => en && !path.startsWith('/en') ? `/en${path === '/' ? '' : path}` : path;
  if (message.action && message.action.label.trim() && isInternalMessagePath(message.action.path)) return en ? { label: message.type === 'personal' ? 'View my membership' : message.type === 'new-scene' ? 'Watch this scene' : 'View', path: localize(message.action.path) } : message.action;
  // Older announcement files used href. Keep them usable during rollout.
  if (isInternalMessagePath(message.href)) return { label: en ? (message.type === 'personal' ? 'View my membership' : message.type === 'new-scene' ? 'Watch this scene' : 'View') : (message.type === 'personal' ? '查看我的会员' : message.type === 'new-scene' ? '去看这一集' : '前往查看'), path: localize(message.href) };
}
export function messageDetailHref(id: string, en = false) {
  return `${en ? '/en' : ''}/my-learning/messages/detail?id=${encodeURIComponent(id)}`;
}
export function isAnnouncementFile(value: unknown): value is { announcements: SiteMessage[] } {
  if (!value || typeof value !== 'object' || !('announcements' in value) || !Array.isArray(value.announcements)) return false;
  const ids = new Set<string>();
  return value.announcements.every(item => {
    if (!item || typeof item !== 'object' || !['announcement', 'new-scene'].includes(item.type) ||
      !['id', 'title', 'body', 'publishedAt'].every(key => typeof item[key] === 'string') || !item.id || !item.title ||
      !Number.isFinite(Date.parse(item.publishedAt)) || ids.has(item.id) ||
      (item.href !== undefined && !isInternalMessagePath(item.href)) ||
      (item.action !== undefined && (!item.action || typeof item.action !== 'object' || typeof item.action.label !== 'string' || !item.action.label.trim() || !isInternalMessagePath(item.action.path)))) return false;
    ids.add(item.id); return true;
  });
}
export function expiryNotice(unlock: { type: string; expiresAt: string | null; unlockedAt: string } | null, now = Date.now(), en = false): SiteMessage[] {
  if (!unlock?.expiresAt) return [];
  const expires = Date.parse(unlock.expiresAt);
  const days = Math.ceil((expires - now) / 86400000);
  if (!Number.isFinite(expires) || days > 7) return [];
  const date = new Date(expires).toLocaleDateString(en ? 'en-US' : 'zh-CN');
  return [{ id: `expiry:${unlock.type}:${unlock.expiresAt}`, type: 'personal',
    title: en ? (days <= 0 ? 'Membership expired' : `Membership expires in ${days} day${days === 1 ? '' : 's'}`) : (days <= 0 ? '会员已到期' : `会员还有 ${days} 天到期`),
    body: en ? (days <= 0 ? `Your membership expired on ${date}.\n\nGo to My Learning to check your status or enter a new code.` : `Your membership is valid until ${date} (${days} day${days === 1 ? '' : 's'} left).\n\nGo to My Learning to check the expiry date and keep learning at your own pace.`)
      : days <= 0 ? `你的会员已于 ${date} 到期。\n\n可以前往「我的学习」查看会员状态或更换兑换码。` : `你的会员有效期至 ${date}，目前还剩 ${days} 天。\n\n可以前往「我的学习」查看有效期，按自己的节奏继续学习。`,
    publishedAt: new Date(expires - 7 * 86400000).toISOString(), action: { label: en ? 'View my membership' : '查看我的会员', path: en ? '/en/my-learning' : '/my-learning' } }];
}
export function unreadMessageIds(messages: SiteMessage[], readIds: string[]) { return messages.filter(message => !readIds.includes(message.id)).map(message => message.id); }
