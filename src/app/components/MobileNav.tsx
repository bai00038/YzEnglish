import { KitNavMenu } from "./KitNavMenu";
import { useMessages } from "@/data/messages";
import { Link, useLocation } from "react-router";
import { isNavActive } from "@/app/components/nav-utils";
import { Home, Grid, UserRound, BookOpen, Compass } from "lucide-react";
import { SHOW_ATLAS } from "@/config/features";


export function MobileNav() {
  const { pathname, search } = useLocation();
  const { hasUnread } = useMessages();
const en = pathname === "/en" || pathname.startsWith("/en/");
const items = en ? [
  { label: "Home", path: "/en", Icon: Home },
  { label: "Scenes", path: "/en/explore", Icon: Grid },
  { label: "Phrase Kit", path: "/en/kit", Icon: BookOpen },
  { label: "Mine", path: "/en/my-learning", Icon: UserRound },
] : [
  { label: "首页", path: "/", Icon: Home },
  { label: "场景库", path: "/explore", Icon: Grid },
  ...(SHOW_ATLAS ? [{ label: "生活图鉴", path: "/atlas", Icon: Compass }] : []),
  { label: "锦囊库", path: "/kit", Icon: BookOpen },
  { label: "我的", path: "/my-learning", Icon: UserRound },
];
  return (
    <nav
      className="mobile-site-nav fixed bottom-0 left-0 right-0 z-50 flex w-full border-t border-border bg-card lg:hidden"
      style={{
        height: "var(--mobile-nav-height)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {items.map(({ label, path, Icon }) => {
        const active = isNavActive(pathname, path, search);
        const style = "group flex-1 flex flex-col items-center justify-center gap-1 py-2";
        const content = (<>
            <div className={`flex items-center justify-center relative w-9 h-6 rounded-full transition-colors ${active ? "bg-secondary" : "group-hover:bg-secondary group-active:bg-secondary"}`}>
              {(path === "/my-learning" || path === "/en/my-learning") && hasUnread && <span className="learning-dot" aria-label="有未读消息" />}
              <Icon size={19} className={active ? "text-[#0F3527]" : "text-[#666]"} strokeWidth={active ? 2.5 : 1.75} />
            </div>
            <span className={`text-[10px] font-semibold ${active ? "text-[#0F3527]" : "text-[#666]"}`}>{label}</span>
        </>);
        return path === "/kit" || path === "/en/kit" ? (
          <KitNavMenu key={path} mobile>
            <button type="button" className={style}>{content}</button>
          </KitNavMenu>
        ) : <Link key={path} to={path} className={style}>{content}</Link>;
      })}
    </nav>
  );
}
