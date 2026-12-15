import type { DialogueLine } from "@/data/types";

type LanguagePack = {
  code: string;
  subtitles: { dual: string; local: string; group: string };
};

const packs = new Map<string, LanguagePack>([
  ["zh", { code: "zh", subtitles: { dual: "双", local: "中", group: "视频字幕" } }],
]);

const language = import.meta.env.VITE_SITE_LANGUAGE?.toLowerCase().split("-")[0];
export const siteLanguage = packs.get(language) ?? packs.get("zh")!;

export function translatedSubtitle(line: DialogueLine, pack = siteLanguage): string {
  // Existing scenes keep Chinese on the line. New packs can supply translations by language code.
  const text = line.translations?.[pack.code] ?? (pack.code === "zh" ? line.zh : "");
  return typeof text === "string" ? text.trim() : "";
}
