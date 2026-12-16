import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { Check, Layers, ListVideo } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { isKitFeed } from "./nav-utils";

const modes = [
  { title: "系统学", description: "分层卡片 · 文字与原声", to: "/kit", Icon: Layers },
  { title: "沉浸刷", description: "搜索筛选 · 片段连播", to: "/kit?mode=feed", Icon: ListVideo },
];
const modesEn = [
  { title: "Study", description: "Cards · text & original audio", to: "/en/kit", Icon: Layers },
  { title: "Immerse", description: "Search · clip playback", to: "/en/kit?mode=feed", Icon: ListVideo },
];

export function KitNavMenu({ children, mobile = false }: { children: ReactNode; mobile?: boolean }) {
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  const current = pathname === "/kit" || pathname === "/en/kit" ? (isKitFeed(new URLSearchParams(search)) ? 1 : 0) : -1;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        aria-label={pathname.startsWith("/en") ? "Phrase Kit modes" : "锦囊库学习模式"}
        side={mobile ? "top" : "bottom"}
        sideOffset={10}
        collisionPadding={12}
        className={`w-[252px] max-w-[calc(100vw-24px)] rounded-2xl border-border bg-white p-2 shadow-lg ${mobile ? "lg:hidden" : "max-lg:hidden"}`}
      >
        {(pathname === "/en" || pathname.startsWith("/en/") ? modesEn : modes).map(({ title, description, to, Icon }, index) => (
          <Link key={to} to={to} aria-label={title} aria-current={current === index ? "page" : undefined}
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-xl p-3 text-primary hover:bg-secondary/60 focus-visible:outline-primary aria-[current=page]:bg-[#eff7df]">
            <Icon size={21} aria-hidden />
            <span className="flex-1">
              <strong className="block text-[15px] font-semibold">{title}</strong>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
            {current === index && <Check size={17} aria-hidden />}
          </Link>
        ))}
      </PopoverContent>
    </Popover>
  );
}
