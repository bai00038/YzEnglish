import { MEMBERSHIP_DEVICE_LIMIT } from '@/data/membership-limits';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { LockKeyhole } from 'lucide-react';
import { Btn } from './Btn';
import type { MembershipUnlock } from '@/data/membership';
import { purchasePath } from '@/data/site-routes';
import { TEST_MODE } from '@/config/site';
import '@/styles/membership-card.css';

export function MembershipStatusCard({ isUnlocked, isExpired, membership, onUnlock, onExit, children, now = Date.now() }: {
  isUnlocked: boolean; isExpired: boolean; membership: MembershipUnlock | null;
  onUnlock: () => void; onExit?: () => void; children?: ReactNode; now?: number;
}) {
  const en = useLocation().pathname.startsWith('/en');
  const remaining = membership?.expiresAt ? new Date(membership.expiresAt).getTime() - now : Infinity;
  const expiring = isUnlocked && remaining > 0 && remaining <= 30 * 86400000;
  const expiry = membership?.expiresAt ? new Date(membership.expiresAt).toLocaleDateString(en ? 'en-US' : 'zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }) : null;
  const rawPlan = membership?.planName || (membership?.type === 'month' ? '月卡' : membership?.type === 'founder' ? '创始会员' : '年卡');
  const planName = en ? ({ '年卡': '1-year membership', '双年卡': '2-year membership', '月卡': 'Monthly membership', '创始会员': 'Founding membership' } as Record<string,string>)[rawPlan] || rawPlan : rawPlan;
  const count = membership?.activeSessions;
  const devices = en ? (Number.isInteger(count) && count! >= 1 && count! <= 10 ? `In use on ${count} device${count === 1 ? '' : 's'}` : `Use on up to ${MEMBERSHIP_DEVICE_LIMIT} devices`) : (Number.isInteger(count) && count! >= 1 && count! <= 10 ? `已在 ${count} 台设备使用` : `最多同时使用 ${MEMBERSHIP_DEVICE_LIMIT} 台设备`);
  if (isUnlocked) return <section className="member-card member-card-active" aria-label={en ? "Membership status" : "会员状态"}>
    <div className="member-card-top"><span className="member-card-brand">{en ? "YZ ENGLISH MEMBERSHIP" : "YZ ENGLISH 会员"}</span>
      {expiring && <span className="member-card-warning" role="status">{en ? `${Math.ceil(remaining / 86400000)} days left` : `还剩 ${Math.ceil(remaining / 86400000)} 天`}</span>}
    </div>
    <p className="member-card-valid">{expiry ? <>{en ? 'Valid until' : '有效期至'} <b>{expiry}</b>{en ? ` (${planName})` : `（${planName}）`}</> : <b>{en ? 'Lifetime access' : '终身有效'}</b>}</p>
    {children}
    <div className="member-card-actions"><p>{expiring ? en ? 'After expiry, unlocked scenes stay available for listening and review; close listening and the Phrase Kit return when you renew' : '到期后已解锁内容终身可泛听、查阅；精听与锦囊库需续费恢复' : devices} · <button type="button" className="member-card-exit" onClick={onExit}>{en ? "Sign out this device" : "退出本设备"}</button></p>
      {TEST_MODE ? <Btn disabled variant="secondary" className={`member-card-renew ${expiring ? 'is-urgent' : ''}`}>{en ? "Coming soon" : "即将开放"}</Btn> : <Btn to={purchasePath(en)} target="_blank" variant="secondary" className={`member-card-renew ${expiring ? 'is-urgent' : ''}`}>{en ? 'Renew' : '续费'}</Btn>}
    </div>
  </section>;
  return <section className="learning-card member-card member-card-inactive" aria-label={en ? "Membership status" : "会员状态"}>
    <div className="member-card-head"><strong><LockKeyhole size={18} aria-hidden="true" />{en ? (isExpired ? 'Membership expired' : 'No membership yet') : (isExpired ? '会员已过期' : '未开通会员')}</strong>
      {TEST_MODE ? <Btn disabled className="member-card-purchase">{en ? "Coming soon" : "即将开放"}</Btn> : <Btn to={purchasePath(en)} target="_blank" className="member-card-purchase">{en ? (isExpired ? 'Renew' : 'Get membership') : (isExpired ? '续费' : '开通会员')}</Btn>}
    </div>
    {isExpired ? <>
      {expiry && <p className="member-card-valid">{en ? 'Valid until' : '有效期至'} <b>{expiry}</b>{en ? ` (${planName})` : `（${planName}）`}</p>}
      {children}
      <div className="member-card-actions"><p><button type="button" className="member-card-exit" onClick={onExit}>{en ? "Sign out this device" : "退出本设备"}</button></p></div>
    </> : <div className="member-card-sub"><p>{en ? "Already have an access code? Enter it to unlock everything." : "已有会员码？输码一样可以解锁全站。"}</p><Btn variant="secondary" className="member-card-unlock" onClick={onUnlock}>{en ? "Enter access code" : "输入兑换码解锁"}</Btn></div>}
  </section>;
}
