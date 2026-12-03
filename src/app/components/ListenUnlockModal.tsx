import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Link } from 'react-router';
import { membershipErrorMessage, redeemMembershipCode } from '@/data/membership';
import { MEMBERSHIP_CODE_CHANGE_EVENT, saveMembershipDisplayCode } from './membership-code-display';
import '@/styles/listen-unlock.css';

export function ListenUnlockModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inputId = useId();
  const feedbackId = `${inputId}-feedback`;
  const generation = useRef(0);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    ++generation.current;
    setMessage(''); setSuccess(false); setSubmitting(false); inFlight.current = false;
    return () => { ++generation.current; if (closing.current) clearTimeout(closing.current); };
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || success) return;
    if (!code.trim()) { setMessage('请输入会员码'); return; }
    const attempt = generation.current;
    inFlight.current = true; setSubmitting(true); setMessage('');
    try {
      // Same redemption service, cookies, learning activation and device-wide
      // membership store as the existing website unlock panel.
      const unlock = await redeemMembershipCode(code);
      if (unlock) {
        try {
          saveMembershipDisplayCode(code, unlock, window.localStorage);
          window.dispatchEvent(new Event(MEMBERSHIP_CODE_CHANGE_EVENT));
        } catch { /* Display-only storage must not interrupt successful redemption. */ }
      }
      if (attempt !== generation.current) return;
      if (!unlock) { setMessage('兑换码无效或已过期，请联系我'); return; }
      setSuccess(true);
      setMessage('已解锁——这台设备上网站也同步解锁了');
      closing.current = setTimeout(() => onOpenChange(false), 1100);
    } catch (error) {
      if (attempt === generation.current) setMessage(membershipErrorMessage(error));
    } finally {
      if (attempt === generation.current) { inFlight.current = false; setSubmitting(false); }
    }
  }

  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="listen-unlock-backdrop" />
      <Dialog.Content className="listen-unlock-sheet">
        <div className="listen-unlock-header">
          <Dialog.Title className="listen-unlock-title">输入会员码，听全部 50 集</Dialog.Title>
          <Dialog.Close className="listen-unlock-close" aria-label="关闭解锁弹窗">✕</Dialog.Close>
        </div>
        <Dialog.Description className="listen-unlock-description">这是《海外生活锦囊》第一册的配套音频，可泛听，也可对照书边听边跟读。</Dialog.Description>
        <form className="listen-unlock-form" onSubmit={submit}>
          <label htmlFor={inputId} className="sr-only">会员码</label>
          <input id={inputId} value={code} onChange={event => { setCode(event.target.value); setMessage(''); setSuccess(false); }}
            placeholder="YZ-Y-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false}
            aria-invalid={Boolean(message && !success)} aria-describedby={message ? feedbackId : undefined} />
          <button type="submit" disabled={submitting || success}>{submitting ? '验证中…' : '解锁'}</button>
        </form>
        {message && <p id={feedbackId} role={success ? 'status' : 'alert'} className={`listen-unlock-feedback${success ? ' is-success' : ''}`}>{message}</p>}
        <div className="listen-unlock-website">
          <h3>同一个会员码，可解锁精听网站</h3>
          <p>learnyzenglish.com 上有 100+ 个真实场景：看视频、做精听、查锦囊库，同一个会员码全部解锁。</p>
          <Link to="/" reloadDocument>去网站看看 →</Link>
        </div>
        <p className="listen-unlock-membership">还没有会员码？<Link to="/membership" reloadDocument>了解会员 →</Link></p>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
