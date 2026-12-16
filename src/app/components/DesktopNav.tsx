import { ChevronDown } from "lucide-react";
import { KitNavMenu } from "./KitNavMenu";
import { useMessages } from "@/data/messages";
import { Link, useLocation } from "react-router";
import { isNavActive, languageSwitchPath } from "@/app/components/nav-utils";
import { useNavVisibility } from "@/app/components/nav-visibility";
import { useMembershipAccess } from "@/data/membership";
import { SHOW_ATLAS, SHOW_ENGLISH, SHOW_LANGUAGE_SWITCH } from "@/config/features";

export function DesktopNav() {
  const { pathname, search } = useLocation();
  const en = pathname === "/en" || pathname.startsWith("/en/");
  const { hasUnread } = useMessages();
  const { isUnlocked } = useMembershipAccess();
  const { hidden } = useNavVisibility();
  return (
    <nav className={`sticky top-0 z-50 border-b border-primary/10 bg-background transition-transform duration-300 ease-out ${hidden ? "-translate-y-full" : "translate-y-0"}`}>
      <div className="mx-auto flex max-w-[1180px] items-center gap-4 px-3 py-2 sm:px-6 md:py-2.5 lg:gap-5 lg:px-8 lg:py-3">
        <Link to={en ? "/en" : "/"} aria-label={en ? "Yz English home" : "Yz English 首页"} className="flex min-w-0 flex-none items-center">
          <img src="/yz-english-logo.svg?v=df89f7f2c6ba" alt="" width={578} height={179} className="block h-auto w-[168px] object-contain sm:w-[180px] lg:w-[184px]" />
        </Link>

        <div className="ml-auto hidden items-center gap-1 text-[15px] font-medium text-[#666] lg:flex xl:gap-2 xl:text-[16px]">
          {(en ? [['/en', 'Home'], ['/en/explore', 'Scenes'], ['/en/kit', 'Phrase Kit'], ['/en/my-learning', 'My Learning']] : [['/', '首页'], ['/explore', '场景库'], ['/kit', '锦囊库'], ...(SHOW_ATLAS ? [['/atlas', '生活图鉴']] : []), ['/my-learning', '我的']] as [string, string][]).map(([path, label]) => {
            const style = `relative rounded-full px-4 py-2.5 transition-colors xl:px-5 xl:py-3 ${isNavActive(pathname, path, search) ? 'bg-secondary font-semibold text-[#0F3527]' : 'hover:bg-secondary hover:text-foreground'}`;
            if (path === "/kit" || path === "/en/kit") return (
              <KitNavMenu key={path}>
                <button type="button" className={`${style} flex items-center gap-1 cursor-pointer [&[aria-expanded=true]>svg]:rotate-180`}>
                  {label}<ChevronDown size={15} className="transition-transform" aria-hidden />
                </button>
              </KitNavMenu>
            );
            return <Link key={path} to={path} className={style}>
              {label}{(path === "/my-learning" || path === "/en/my-learning") && hasUnread && <span className="learning-dot" aria-label="有未读消息" />}
            </Link>;
          })}
        </div>
        {SHOW_ENGLISH && SHOW_LANGUAGE_SWITCH && <Link to={languageSwitchPath(pathname, search)} className="ml-auto shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold text-[#666] transition-colors hover:bg-secondary hover:text-foreground lg:ml-1">{en ? "中文" : "EN"}</Link>}
        {!isUnlocked && <Link to={en ? "/en/membership" : "/membership"} className={`${SHOW_ENGLISH && SHOW_LANGUAGE_SWITCH ? "" : "ml-auto lg:ml-0 "}shrink-0 whitespace-nowrap rounded-full border border-accent bg-accent px-3 py-2 text-[12px] font-semibold text-primary transition-[filter] hover:brightness-95 sm:px-4 sm:text-sm lg:py-2.5 lg:text-[15px] xl:px-5 xl:py-3 xl:text-[16px]`}>{en ? "Join" : "开通会员"}</Link>}
      </div>
    </nav>
  );
}
