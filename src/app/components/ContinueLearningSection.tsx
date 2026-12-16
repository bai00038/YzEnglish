import { useId } from 'react';
import { Link, useLocation } from 'react-router';
import { LearningSceneRows } from './LearningSceneRows';
import type { Scene } from '@/data/types';

export function ContinueLearningSection({ records, completedCount }: {
  records: { scene: Scene; progress: { percent: number; updatedAt: string } }[];
  completedCount: number;
}) {
  const listId = useId();
  const en = useLocation().pathname.startsWith('/en');
  if (!records.length) return null;
  return <section className="learning-scene-section" aria-labelledby={`${listId}-heading`}>
    <div className="learning-section-heading"><h2 id={`${listId}-heading`}>{en ? "My Learning" : "我的学习"}</h2><Link to="/my-learning/completed">{en ? `Completed ${completedCount} scenes` : `已学完 ${completedCount} 集`} ›</Link></div>
    <div className="learning-card">
      <div id={listId} className="learning-continue-scroll"><LearningSceneRows records={records} /></div>
    </div>
  </section>;
}
