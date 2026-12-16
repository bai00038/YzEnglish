import { LearningInfoRow } from "@/app/components/LearningInfoRow";
import { ContinueLearningSection } from "@/app/components/ContinueLearningSection";
import { MembershipExitDialog } from "@/app/components/MembershipExitDialog";
import { MembershipStatusCard } from "@/app/components/MembershipStatusCard";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BookOpen, Mail, MessageCircle, Info } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { readMembershipCodeFragment } from "@/data/payments/membership-link";
import { MembershipUnlockModal } from "@/app/components/MembershipUnlockModal";
import { useMembershipAccess, type MembershipUnlock } from "@/data/membership";
import { MEMBERSHIP_CODE_CHANGE_EVENT, MEMBERSHIP_CODE_STORAGE_KEY, maskMembershipCardCode, readMembershipDisplayCode } from "@/app/components/membership-code-display";
import { useMemberLearning } from "@/data/member-learning";
import { useMessages } from "@/data/messages";
import { useLearningScenes } from "@/app/components/LearningSceneRows";
import "@/styles/learning.css";

function subscribeToDisplayCode(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === MEMBERSHIP_CODE_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(MEMBERSHIP_CODE_CHANGE_EVENT, listener);
  return () => { window.removeEventListener("storage", onStorage); window.removeEventListener(MEMBERSHIP_CODE_CHANGE_EVENT, listener); };
}

function displayCodeSnapshot() {
  try { return window.localStorage.getItem(MEMBERSHIP_CODE_STORAGE_KEY) ?? ""; } catch { return ""; }
}

export function MembershipCodeRow({ membership }: { membership: MembershipUnlock }) {
  const en = useLocation().pathname.startsWith('/en');
  const raw = useSyncExternalStore(subscribeToDisplayCode, displayCodeSnapshot, () => "");
  const code = readMembershipDisplayCode(raw, membership);
  const [revealedCode, setRevealedCode] = useState("");
  const [copiedCode, setCopiedCode] = useState("");
  const [copyError, setCopyError] = useState("");
  const visible = Boolean(code) && revealedCode === code;
  const copied = Boolean(code) && copiedCode === code;
  useEffect(() => {
    if (!copiedCode) return;
    const timer = window.setTimeout(() => setCopiedCode(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedCode]);
  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setCopyError("");
    } catch { setCopyError(en ? "Copy failed. Show the code and copy it manually." : "复制未成功，请显示兑换码后手动复制"); }
  }
  return <>
    <div className="member-card-code">
      <div className="member-card-code-main"><small>{en ? "My access code" : "我的兑换码"}</small><span className="member-card-code-value">{code ? (visible ? code : maskMembershipCardCode(code)) : (en ? "Not saved in this browser" : "本浏览器未保存")}</span></div>
      <div className="member-card-code-ops">
        <button type="button" disabled={!code} aria-label={en ? (visible ? "Hide access code" : "Show access code") : (visible ? "隐藏兑换码" : "显示兑换码")} aria-pressed={visible} onClick={() => setRevealedCode(visible ? "" : code)}>{en ? (visible ? 'Hide' : 'Show') : (visible ? '隐藏' : '显示')}</button>
        <button type="button" disabled={!code} aria-label={en ? (copied ? "Access code copied" : "Copy access code") : (copied ? "已复制兑换码" : "复制兑换码")} onClick={() => { void copyCode(); }}>{en ? (copied ? 'Copied' : 'Copy') : (copied ? '已复制' : '复制')}</button>
      </div>
    </div>
    <p role="status" className={copyError ? "member-card-code-feedback" : "sr-only"}>{copyError || (copied ? (en ? "Access code copied" : "兑换码已复制") : "")}</p>
  </>;

}

export function MembershipPage() {
  const { isUnlocked, isExpired, unlock } = useMembershipAccess();
  const { continuing, completed, loading, error } = useLearningScenes();
  const { notebook: mistakes, learned } = useMemberLearning();
  const { hasUnread } = useMessages();
  const location = useLocation();
  const en = location.pathname.startsWith('/en');
  const navigate = useNavigate();
  const [initialCode, setInitialCode] = useState(() => readMembershipCodeFragment(location.hash));
  const [modalOpen, setModalOpen] = useState(Boolean(initialCode));
  const [exitOpen, setExitOpen] = useState(false);
  useEffect(() => {
    const code = readMembershipCodeFragment(location.hash);
    if (!code) return;
    setInitialCode(code);setModalOpen(true);
    navigate(location.pathname + location.search, { replace: true });
  }, [location.hash, location.pathname, location.search, navigate]);
  const hasWords = isUnlocked && (mistakes.length > 0 || learned.length > 0);
  const hasRecords = continuing.length > 0 || completed.length > 0 || hasWords;
  return <div className="learning-page learning-overview"><div className="learning-container">
    <div className="learning-member-heading-row">
      <h2 className="learning-member-heading">{en ? "My Membership" : "我的会员"}</h2>
      <Link to={en ? "/en/my-learning/messages" : "/my-learning/messages"} className="learning-mail" aria-label={en ? (hasUnread ? 'Messages, unread' : 'Messages') : (hasUnread ? '消息中心，有未读消息' : '消息中心')}><Mail size={22} />{hasUnread && <span className="learning-dot" />}</Link>
    </div>
    <MembershipStatusCard isUnlocked={isUnlocked} isExpired={isExpired} membership={unlock} onUnlock={() => setModalOpen(true)} onExit={() => setExitOpen(true)}>
      {unlock && <MembershipCodeRow membership={unlock} />}
    </MembershipStatusCard>
    <div className="learning-columns">
      <div className="learning-column-main">
        <ContinueLearningSection records={continuing} completedCount={completed.length} />
        {continuing.length === 0 && completed.length > 0 && <><div className="learning-section-heading"><h2>{en ? "My Learning" : "我的学习"}</h2></div><div className="learning-card"><Link className="learning-completed-link" to="/my-learning/completed">{en ? `Completed ${completed.length} scenes` : `已学完 ${completed.length} 集`} ›</Link></div></>}
        {!hasRecords && <><div className="learning-section-heading"><h2>{en ? "My Learning" : "我的学习"}</h2></div><p className="learning-empty">{en ? (loading ? 'Loading your learning history…' : error ? 'Your learning history could not be loaded. Please refresh later.' : 'No learning history yet. Start your first scene.') : (loading ? '正在读取学习记录…' : error ? '学习记录暂时无法加载，请稍后刷新。' : '还没有学习记录，开始第一集吧。')}</p></>}
      </div>
      <aside className="learning-column-side" aria-label={en ? "Saved Words" : "生词本"}>
        <div className="learning-section-heading"><h2>{en ? "Saved Words" : "生词本"}</h2>{isUnlocked && <Link to="/my-learning/vocabulary">{mistakes.length}{en ? " words" : " 词"} ›</Link>}</div>
        {isUnlocked ? <div className="learning-notebook-module">
          <div className="learning-notebook-head"><span className="learning-notebook-head-icon"><BookOpen size={24} /></span><span><b>{en ? "Saved Words" : "生词本"}</b><small>{en ? "Saved phrases and words, all in one place" : "收藏的表达和单词，都收在这里"}</small></span></div>
          <div className="learning-notebook-blocks">
            <Link className="learning-notebook-block" to="/my-learning/vocabulary" aria-label={en ? `${mistakes.length} saved words, open Saved Words` : `生词 ${mistakes.length} 个，进入生词本`}><b>{mistakes.length}</b><small>{en ? "Saved ›" : "生词 ›"}</small></Link>
            <Link className="learning-notebook-block learned" to="/my-learning/learned" aria-label={en ? `${learned.length} learned, view learned words` : `已学会 ${learned.length} 个，查看已学会`}><b>{learned.length}</b><small>{en ? "Learned ›" : "已学会 ›"}</small></Link>
          </div>
          <div className="learning-notebook-foot"><span>{en ? "Tap a number to open its list" : "点数字直接进对应列表"}</span><Link to="/my-learning/vocabulary">{en ? "Open Saved Words ›" : "进入生词本 ›"}</Link></div>
        </div> : <button type="button" className="learning-notebook-module learning-notebook-unlock" onClick={() => setModalOpen(true)} aria-label={en ? "Saved Words, available with membership" : "生词本，开通会员后可用"}>
          <div className="learning-notebook-head"><span className="learning-notebook-head-icon"><BookOpen size={24} /></span><span><b>{en ? "Saved Words" : "生词本"}</b><small>{en ? "Saved phrases and words, all in one place" : "收藏的表达和单词，都收在这里"}</small></span></div>
          <div className="learning-notebook-blocks">
            <div className="learning-notebook-block"><small>{en ? "Saved ›" : "生词 ›"}</small></div>
            <div className="learning-notebook-block learned"><small>{en ? "Learned ›" : "已学会 ›"}</small></div>
          </div>
          <div className="learning-notebook-foot"><span>{en ? "Available with membership" : "开通会员后可用"}</span><span>{en ? "Get membership ›" : "开通会员 ›"}</span></div>
        </button>}
      </aside>
    </div>
    <hr className="learning-divider" />
    <section className="learning-card learning-word-entrances learning-info-entrances" aria-label={en ? "About and contact" : "关于与联系"}>
      <LearningInfoRow to={en ? "/en/about" : "/about"} icon={Info} title={en ? "About" : "关于"} description={en ? "About this site and how it works" : "了解这个网站和它的学习方法"} />
      <LearningInfoRow to={en ? "/en/contact" : "/contact"} icon={MessageCircle} title={en ? "Contact" : "联系我们"} description={en ? "Membership, access codes and learning questions" : "购买咨询、兑换码、会员问题，找我本人"} />
    </section>
    <div className="learning-mobile-footer"><Link to={en ? "/en/about" : "/about"}>{en ? "About" : "关于"}</Link><span>·</span><Link to={en ? "/en/contact" : "/contact"}>{en ? "Contact" : "联系我们"}</Link></div>
    <MembershipExitDialog open={exitOpen} onOpenChange={setExitOpen} />
    <MembershipUnlockModal key={initialCode} initialCode={initialCode} open={modalOpen} onOpenChange={setModalOpen} />
  </div></div>;
}
