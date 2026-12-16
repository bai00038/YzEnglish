import { speakerAvatarLabel } from "@/data/speakerRoles";
import type { ReactNode } from "react";
import type { DialogueLine } from "@/data/types";
import { PracticeActionBar } from "@/app/components/PracticeActionBar";

export function SentenceListeningCard({
  line,
  englishContent,
  speakerLabel,
  speakerZh,
  isLearner,
  position,
  total,
  isLoading,
  isPlaying,
  onTogglePlay,
  onPrevious,
  onNext,
  onReplay,
  playbackRate,
  onPlaybackRateChange,
  repeatLine,
  onRepeatLineChange,
  bilingualMode,
  onBilingualModeChange,
  compact = false,
  hideSettings = false,
  en = false,
}: {
  line: DialogueLine | null;
  englishContent?: ReactNode;
  speakerLabel: string;
  speakerZh: string;
  isLearner: boolean;
  position: number;
  total: number;
  isLoading?: boolean;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onReplay: () => void;
  playbackRate: number;
  onPlaybackRateChange: (rate: number) => void;
  repeatLine: boolean;
  onRepeatLineChange: (value: boolean) => void;
  bilingualMode: boolean;
  onBilingualModeChange: (value: boolean) => void;
  compact?: boolean;
  hideSettings?: boolean;
  en?: boolean;
}) {
  const canGoPrevious = position > 0;
  const canGoNext = position >= 0 && position < total - 1;
  const isLastLine = total > 0 && position === total - 1;

  return (
    <div className={`${compact ? "rounded-[20px] p-3" : "sentence-listening-card min-h-[520px] rounded-[24px] p-3 max-[480px]:min-h-0 md:p-5"} border border-border bg-white shadow-[0_14px_38px_rgba(15,53,39,0.08)]`}>
      {!compact && <p className="practice-position">{en ? `Line ${Math.max(0, position + 1)} of ${total}` : `第 ${Math.max(0, position + 1)} 句 / 共 ${total} 句`}</p>}
      {line ? (
        <div onClick={onTogglePlay} className={`grid w-full cursor-pointer items-center bg-[#F5F1E8] text-left ${compact ? "min-h-[180px] grid-cols-[48px_minmax(0,1fr)] gap-4 rounded-[17px] px-5 py-5" : "sentence-listening-line min-h-[250px] grid-cols-[56px_minmax(0,1fr)] gap-5 rounded-[20px] px-5 py-8 max-[480px]:min-h-0 max-[480px]:grid-cols-[48px_minmax(0,1fr)] max-[480px]:gap-4 max-[480px]:px-4 max-[480px]:py-4 md:grid-cols-[68px_minmax(0,1fr)] md:gap-8 md:px-10 md:py-10"}`}>
          <span
            className={`sentence-speaker-avatar flex items-center justify-center rounded-full font-black text-white ${compact ? "h-12 w-12 text-[13px]" : "h-14 w-14 text-[14px] md:h-[68px] md:w-[68px] md:text-[16px]"}`}
            style={{ backgroundColor: isLearner ? "#0F3A2B" : "#9A7533" }}
          >
            {speakerAvatarLabel(speakerLabel)}
          </span>
          <span className="sentence-copy min-w-0">
            <span className={`sentence-role block font-black text-primary ${compact ? "text-[13px]" : "text-[15px] md:text-[17px]"}`}>{isLearner ? (en ? "You" : "你") : (en ? speakerLabel : speakerZh)}</span>
            <span className={`sentence-en block break-words font-serif leading-snug text-primary ${compact ? "mt-2 text-[22px] md:text-[25px]" : "mt-3 text-[25px] max-[480px]:text-[28px] md:text-[34px]"}`}>{englishContent ?? line.en}</span>
            {bilingualMode && !en && <span className={`sentence-zh block leading-relaxed text-muted-foreground ${compact ? "mt-2 text-[13px] md:text-[14px]" : "mt-3 text-[15px] md:text-[18px]"}`}>{line.zh}</span>}
          </span>
        </div>
      ) : (
        <div className={`flex items-center justify-center rounded-[20px] bg-secondary px-6 text-center text-sm font-semibold text-muted-foreground ${compact ? "min-h-[180px]" : "min-h-[250px] max-[480px]:min-h-0 max-[480px]:py-6"}`}>{en ? "Sentence playback timing is not available for this scene yet." : "该场景暂未配置逐句播放时间点。"}</div>
      )}

      <PracticeActionBar
        position={position}
        total={total}
        isLoading={isLoading}
        isPlaying={isPlaying}
        onPrevious={onPrevious}
        previousDisabled={!canGoPrevious}
        onTogglePlay={onTogglePlay}
        playLabel={isPlaying ? (en ? "Pause this line" : "暂停当前句") : (en ? "Play this line" : "播放当前句")}
        onNext={isLastLine ? onReplay : onNext}
        nextDisabled={isLastLine ? !line : !canGoNext}
        nextLabel={isLastLine ? (en ? "Listen again" : "再听一遍") : (en ? "Next →" : "下一句 →")}
        playbackRate={playbackRate}
        onPlaybackRateChange={onPlaybackRateChange}
        repeatLine={repeatLine}
        onRepeatLineChange={onRepeatLineChange}
        bilingualMode={bilingualMode}
        onBilingualModeChange={onBilingualModeChange}
        compact={compact}
        hideSettings={hideSettings}
        en={en}
      />
    </div>
  );
}
