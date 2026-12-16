import { ArrowRight } from 'lucide-react';
import { SceneLearningBadge } from './SceneLearningBadge';
import type { ProgressRecord } from '@/data/learning-status';
import { buildSceneHref } from '@/data/scene-navigation';
import { Link, useLocation } from 'react-router';
import { useScenes } from '@/data/scenes-access';
import { useAllLearningProgress } from '@/data/learning-progress';
import { splitLearningScenes } from '@/data/learning-overview';
import { responsiveImageProps } from '@/data/responsive-image';
import { DeferredCoverImage } from './DeferredCoverImage';
import type { Scene } from '@/data/types';
export function useLearningScenes() {
  const { data, loading, error } = useScenes();
  const progress = useAllLearningProgress();
  return { ...splitLearningScenes(data || [], progress), loading, error };
}
// 行样式复用场景库合集列表（CollectionPage），去掉序号，右侧换「继续/复习」。
export function LearningSceneRows({ records, completed = false }: { records: { scene: Scene; progress: ProgressRecord }[]; completed?: boolean }) {
  const en = useLocation().pathname.startsWith('/en');
  return <div>{records.map(({ scene, progress }) => <Link className="block border-b border-border last:border-b-0" key={scene.externalId || scene.id} to={en ? buildSceneHref(scene.slug, { from: 'membership', resume: !completed }).replace('/scenes/', '/en/scenes/') : buildSceneHref(scene.slug, { from: 'membership', resume: !completed })}>
    <div className="grid grid-cols-[136px_minmax(0,1fr)] [grid-template-areas:'thumb_text'] items-center gap-x-[12px] px-4 py-[13px] transition-colors hover:bg-secondary/60 md:grid-cols-[160px_minmax(0,1fr)_auto] md:[grid-template-areas:'thumb_text_continue'] md:gap-x-[18px] md:px-5">
      <div className="relative aspect-video w-[136px] self-center overflow-hidden rounded-[9px] bg-[#E9E4DA] [grid-area:thumb] md:w-[160px] md:rounded-[10px]">
        {scene.photo ? <DeferredCoverImage {...responsiveImageProps(scene.photo, '(max-width: 767px) 136px, 160px')} alt="" width={1600} height={900} className="h-full w-full object-cover" /> : <div className="h-full w-full bg-[radial-gradient(circle_at_70%_30%,rgba(200,241,105,.3),transparent_26%),linear-gradient(145deg,#315848,#0f3527)]" />}
        {!completed && progress.percent > 0 && <span role="progressbar" aria-label={en ? `${scene.titleEn} progress` : `${scene.titleZh}学习进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} className="absolute inset-x-0 bottom-0 h-1 bg-white/35"><span className="block h-full bg-accent" style={{ width: `${progress.percent}%` }} /></span>}
      </div>
      <div className="min-w-0 [grid-area:text]">
        <h2 className="font-sans text-[16px] font-bold leading-tight text-primary md:text-[17px]">{en ? scene.titleEn : (scene.titleZh || scene.titleEn)}{!en && <span className="mt-0.5 block truncate font-sans text-[11px] font-normal italic text-muted-foreground md:ml-[9px] md:mt-0 md:inline md:text-[12.5px]">{scene.titleEn}</span>}</h2>
        <SceneLearningBadge progress={progress} className="mt-1" />
        <p className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted-foreground"><span className="min-w-0 truncate"><time dateTime={progress.updatedAt}>{en ? (completed ? 'Completed ' : 'Last studied ') : (completed ? '学完于 ' : '上次学习 ')}{new Date(progress.updatedAt).toLocaleDateString(en ? 'en-US' : 'zh-CN')}</time></span><span className="shrink-0 whitespace-nowrap font-semibold text-primary md:hidden">{en ? (completed ? 'Review ›' : 'Continue ›') : (completed ? '复习 ›' : '继续 ›')}</span></p>
      </div>
      <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold text-primary md:flex md:justify-end md:[grid-area:continue]"><span>{en ? (completed ? 'Review' : 'Continue') : (completed ? '复习' : '继续')}</span><ArrowRight size={16} /></div>
    </div>
  </Link>)}</div>;
}
