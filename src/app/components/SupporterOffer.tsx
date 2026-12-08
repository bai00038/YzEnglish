import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { X } from 'lucide-react';
import { useMembershipAccess } from '@/data/membership';
import { SUPPORTER_OFFER, isOfferActive, offerDates, offerDismissalKey } from '@/config/supporter-offer';
import '@/styles/supporter-offer.css';

const dismissalEvent = 'yz-offer-dismissed';
const memoryDismissals = new Set<string>();
function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(dismissalEvent, listener);
  return () => { window.removeEventListener('storage', listener); window.removeEventListener(dismissalEvent, listener); };
}
function dismissedSnapshot() {
  const key = offerDismissalKey(SUPPORTER_OFFER);
  try { return memoryDismissals.has(key) || window.localStorage.getItem(key) === '1'; }
  catch { return memoryDismissals.has(key); }
}
function useOfferEligibility(includeMembers = false) {
  const { isUnlocked } = useMembershipAccess();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const time = Date.now();
      setNow(time);
      const boundary = [Date.parse(SUPPORTER_OFFER.startsAt), Date.parse(SUPPORTER_OFFER.endsAt)].find(t => t > time);
      timer = setTimeout(update, Math.min(60_000, boundary ? boundary - time : 60_000));
    };
    update();
    const refresh = () => { clearTimeout(timer); update(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearTimeout(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return (includeMembers || !isUnlocked) && isOfferActive(SUPPORTER_OFFER, now);
}

export function SupporterOfferBanner() {
  const eligible = useOfferEligibility(import.meta.env.VITE_SUPPORTER_OFFER_SHOW_MEMBERS === 'true');
  const dismissed = useSyncExternalStore(subscribe, dismissedSnapshot, () => false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = setTimeout(() => setCopyState('idle'), 1800);
    return () => clearTimeout(timer);
  }, [copyState]);
  if (!eligible || dismissed) return null;
  async function copyCode() {
    try { await navigator.clipboard.writeText(SUPPORTER_OFFER.code); setCopyState('copied'); }
    catch { setCopyState('error'); }
  }
  function dismiss() {
    const key = offerDismissalKey(SUPPORTER_OFFER);
    memoryDismissals.add(key);
    try { window.localStorage.setItem(key, '1'); } catch { /* Keep the current visit usable if storage is disabled. */ }
    window.dispatchEvent(new Event(dismissalEvent));
  }
  return <aside className="supporter-offer" aria-label="首批礼遇">
    <div className="supporter-offer-inner">
      <span className="supporter-offer-tag">首发限时优惠</span>
      <span className="supporter-offer-message">首批礼遇 · 年卡、双年卡<strong>立减 ¥20</strong></span>
      <span className="supporter-offer-dates">{offerDates(SUPPORTER_OFFER).range}</span>
      <button type="button" className="supporter-offer-code" onClick={() => { void copyCode(); }} aria-label={`复制优惠码 ${SUPPORTER_OFFER.code}`}>
        <span>优惠码 <strong>{SUPPORTER_OFFER.code}</strong></span>
        <span className="supporter-offer-copy-label">· {copyState === 'copied' ? '已复制' : '点击复制'}</span>
      </button>
      <span className="supporter-offer-actions"><Link to="/membership" className="supporter-offer-cta">立即开通 →</Link>
        <button type="button" className="supporter-offer-close" aria-label="关闭本期礼遇横幅" onClick={dismiss}><X size={13} aria-hidden="true" /></button>
      </span>
      <span role="status" className="sr-only">{copyState === 'copied' ? '优惠码已复制' : copyState === 'error' ? `复制未成功，请手动输入 ${SUPPORTER_OFFER.code}` : ''}</span>
    </div>
  </aside>;
}

export function SupporterOfferHint() {
  const eligible = useOfferEligibility();
  if (!eligible) return null;
  return <p className="supporter-offer-hint">首批支持者礼遇：结账时输入优惠码 <strong>{SUPPORTER_OFFER.code}</strong>，立减 ¥20<span className="supporter-offer-deadline">（{offerDates(SUPPORTER_OFFER).deadline}截止）</span></p>;
}
