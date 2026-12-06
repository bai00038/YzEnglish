/** Optional milestones keep legacy percentage-only clients readable. */
export interface LearningMilestones { completionVersion?: 2; watchedAt?: string; completedAt?: string }
export interface ProgressRecord extends LearningMilestones { percent: number; updatedAt: string }
export function isLessonCompleted(progress?: Partial<ProgressRecord>): boolean {
  return (typeof progress?.completedAt === 'string' && Number.isFinite(Date.parse(progress.completedAt))) || (progress?.completionVersion !== 2 && (progress?.percent ?? 0) >= 100);
}
export function lessonStatus(progress?: Partial<ProgressRecord>): 'unstarted' | 'started' | 'watched' | 'completed' {
  if (isLessonCompleted(progress)) return 'completed';
  if (progress?.watchedAt) return 'watched';
  return (progress?.percent ?? 0) > 0 ? 'started' : 'unstarted';
}
/** A late progress tick or an older client must never erase an earned milestone. */
export function mergeProgressRecords(previous: ProgressRecord | undefined, incoming: ProgressRecord): ProgressRecord {
  const latest = !previous || incoming.updatedAt >= previous.updatedAt ? incoming : previous;
  if (previous?.completionVersion !== 2 && incoming.completionVersion !== 2) return latest;
  const completedAt = previous?.completedAt || incoming.completedAt
    || (isLessonCompleted(previous) ? previous!.updatedAt : undefined)
    || (previous?.completionVersion !== 2 && isLessonCompleted(incoming) ? incoming.updatedAt : undefined);
  const watchedAt = previous?.watchedAt || incoming.watchedAt;
  return { ...latest, completionVersion: 2, ...(watchedAt ? { watchedAt } : {}), ...(completedAt ? { completedAt } : {}),
    percent: completedAt ? 100 : Math.min(99, latest.percent) };
}
