import { Check } from 'lucide-react';
import { lessonStatus, type ProgressRecord } from '@/data/learning-status';

export function SceneLearningBadge({ progress, className = '' }: { progress?: Partial<ProgressRecord>; className?: string }) {
  const status = lessonStatus(progress);
  if (status !== 'watched' && status !== 'completed') return null;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-normal ${status === 'completed' ? 'bg-[#E5EDE6] text-primary' : 'bg-[#F2F1EC] text-muted-foreground'} ${className}`}>
    {status === 'completed' && <Check size={11} aria-hidden="true" />}{status === 'completed' ? '已学完' : '已看'}
  </span>;
}
