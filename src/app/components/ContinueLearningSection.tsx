import { useId } from 'react';
import { Link } from 'react-router';
import { LearningSceneRows } from './LearningSceneRows';
import type { Scene } from '@/data/types';

export function ContinueLearningSection({ records, completedCount }: {
  records: { scene: Scene; progress: { percent: number; updatedAt: string } }[];
  completedCount: number;
}) {
  const listId = useId();
  if (!records.length) return null;
  return <section className="learning-scene-section" aria-labelledby={`${listId}-heading`}>
    <div className="learning-section-heading"><h2 id={`${listId}-heading`}>我的学习</h2><Link to="/my-learning/completed">已学完 {completedCount} 集 ›</Link></div>
    <div className="learning-card">
      <div id={listId} className="learning-continue-scroll"><LearningSceneRows records={records} /></div>
    </div>
  </section>;
}
