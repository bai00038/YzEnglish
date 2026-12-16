import { MEMBERSHIP_DEVICE_LIMIT } from '@/data/membership-limits';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Check } from 'lucide-react';
import { PageHeading } from './PageHeading';
import { Btn } from './Btn';
import type { PaymentReceipt } from '@/data/payments/client';
import { membershipCodeLink } from '@/data/payments/membership-link';
import { paymentEmailMessage } from '@/data/payments/email-message';

export function PaymentSuccessCard({ receipt, onRetryEmail, en = false }: { receipt: PaymentReceipt & { membership: NonNullable<PaymentReceipt['membership']> }; onRetryEmail?: () => Promise<void>; en?: boolean }) {
  const { membership } = receipt;
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  const codeRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(membership.code);
      setManual(false); setCopied(true);
    } catch {
      const selection = window.getSelection();
      if (selection && codeRef.current) {
        const range = document.createRange(); range.selectNodeContents(codeRef.current);
        selection.removeAllRanges(); selection.addRange(range);
      }
      setManual(true);
    }
  }
  const expiry = new Date(membership.expiresAt).toLocaleDateString(en ? 'en-US' : 'zh-CN', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
  return <>
    <div className="payment-success-check"><Check size={30} aria-hidden="true" /></div>
    <PageHeading>{en ? (membership.renewed ? 'Renewed — keep practicing' : 'Welcome, your membership is active') : (membership.renewed ? '续费成功，继续一起练习' : '开通成功，欢迎加入')}</PageHeading>
    <p>{en ? 'Your membership is active. Here is your membership code.' : '你的会员已经生效，下面是你的会员码。'}</p>
    <p className="payment-copy-feedback" role="status" aria-live="polite">{copied ? (en ? 'Membership code copied' : '会员码已复制') : manual ? (en ? 'Code selected. Please copy it using the system menu.' : '已选中会员码，请使用系统菜单手动复制。') : '\u00a0'}</p>
    <section className="learning-card payment-code-card" onClick={() => { void copy(); }}>
      <div className="payment-code-copy-area" role="button" tabIndex={0} aria-label={en ? 'Copy membership code' : '复制会员码'}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void copy(); } }}>
        <span className="payment-code-label">{en ? 'Your membership code' : '你的会员码'}</span>
        <span className="payment-member-code" ref={codeRef}>{membership.code}</span>
        <span className="payment-code-expiry">{membership.planName} · {en ? `Valid until ${expiry}` : `有效期至 ${expiry}`}</span>
      </div>
      <div className="payment-success-actions" onClick={event => event.stopPropagation()}>
        <Btn to={membershipCodeLink(membership.code, en)}>{en ? 'Enter your code and start learning' : '去输入会员码，开始学习'}</Btn>
        <Btn variant="secondary" onClick={() => { void copy(); }}>{copied ? (en ? 'Copied ✓' : '已复制 ✓') : (en ? 'Copy membership code' : '复制会员码')}</Btn>
      </div>
    </section>
    <p className="payment-success-note" role="status">{paymentEmailMessage(receipt.emailStatus, en)}<br />{en ? `On a new device, enter this code in My Learning to continue. Up to ${MEMBERSHIP_DEVICE_LIMIT} devices at the same time.` : `以后换设备时，在新设备的「我的学习」输入这个码即可继续，最多同时用 ${MEMBERSHIP_DEVICE_LIMIT} 台设备。`}</p>
    {receipt.emailStatus !== 'sent' && onRetryEmail && <button type="button" className="payment-receipt-link" disabled={retrying} onClick={async () => {
      if (retrying) return;
      setRetrying(true); setRetryError('');
      try { await onRetryEmail(); } catch { setRetryError(en ? 'We could not confirm the email status. Please retry later or contact us.' : '暂时无法确认邮件状态，请稍后重试或联系我们。'); }
      finally { setRetrying(false); }
    }}>{retrying ? (en ? 'Retrying…' : '正在重试…') : (en ? 'Retry email / check status' : '重试邮件发送／查询')}</button>}
    {retryError && <p role="alert">{retryError}</p>}
    <Link to={en ? '/en/contact' : '/contact'} className="payment-receipt-link">{en ? 'Need help? Contact us ›' : '需要帮助？联系我们 ›'}</Link>
  </>;
}
