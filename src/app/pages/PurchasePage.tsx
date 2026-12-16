import { PurchaseComingSoon } from '@/app/components/PurchaseComingSoon';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Check, LoaderCircle, X } from 'lucide-react';
import { PageHeading } from '@/app/components/PageHeading';
import { Btn } from '@/app/components/Btn';
import { defaultPaymentPlans, englishPaymentPlans, formatPaymentPrice, loadPaymentPlans, startCheckout, hasPendingCheckout, type PaymentPlan } from '@/data/payments/client';
import { subscribeCheckoutReturn } from '@/data/payments/checkout-return';
import { TEST_MODE, PURCHASES_OPEN } from '@/config/site';
import { SupporterOfferHint } from '@/app/components/SupporterOffer';
import { fetchManifestScenes } from '@/data/oss-content';
import { loadKitCatalogue } from '@/data/kit';
import { useAsyncData } from '@/data/useAsyncData';
import { catalogueCountLabel, publishedSceneCount, kitCatalogueCount } from '@/data/catalogue-counts';
import '@/styles/learning.css';
import '@/styles/payments.css';

const WECHAT_NOTICE_KEY = 'yz.membership.wechatNoticeDismissed';

function WeChatPaymentNotice() {
  const [visible, setVisible] = useState(() => {
    if (typeof navigator === 'undefined' || !/MicroMessenger/i.test(navigator.userAgent)) return false;
    try { return sessionStorage.getItem(WECHAT_NOTICE_KEY) !== '1'; }
    catch { return true; }
  });

  if (!visible) return null;

  function dismiss() {
    setVisible(false);
    try { sessionStorage.setItem(WECHAT_NOTICE_KEY, '1'); }
    catch { /* Storage may be blocked in an embedded browser. */ }
  }

  return <aside className="payment-notice payment-wechat" aria-label="微信付款提示">
    <p><strong>建议在浏览器打开本页付款：</strong>点右上角 ···，选择『在浏览器打开』</p>
    <button type="button" aria-label="关闭微信付款提示" onClick={dismiss}>
      <X size={18} aria-hidden="true" />
    </button>
  </aside>;
}

export function PaymentPlanPicker({ plans, selected, onChange, disabled, en = false }: {
  plans: PaymentPlan[]; selected: string; onChange: (id: string) => void; disabled: boolean; en?: boolean;
}) {
  return <fieldset className="payment-plan-options" disabled={disabled}>
    <legend className="sr-only">{en ? 'Choose membership length' : '选择会员时长'}</legend>
    {plans.map(plan => <label key={plan.id} className={`payment-plan ${selected === plan.id ? 'is-selected' : ''}`}>
      <input type="radio" name="membership-plan" value={plan.id} checked={selected === plan.id} onChange={() => onChange(plan.id)} />
      <span className="payment-plan-row"><strong>{plan.name}{(plan.id === 'two_year' || plan.id === 'two_year_usd') && <span className="payment-value-badge" aria-hidden="true">{en ? 'Best value' : '更划算'}</span>}</strong><span className="payment-price">{formatPaymentPrice(plan.amount, plan.currency)}{!en && <small>／{plan.period}</small>}</span></span>
      <span className="payment-plan-note">{plan.note}</span>
    </label>)}
  </fieldset>;
}
export function PurchasePage() {
  const { pathname } = useLocation();
  const en = pathname === '/en' || pathname.startsWith('/en/');
  const scenes = useAsyncData(fetchManifestScenes, []);
  const catalogue = useAsyncData(loadKitCatalogue, []);
  const sceneTotal = catalogueCountLabel(scenes.data ? publishedSceneCount(scenes.data) : undefined);
  const kitTotal = catalogueCountLabel(catalogue.data ? kitCatalogueCount(catalogue.data) : undefined);
  // If a catalogue cannot load, keep the benefit truthful without a stale number.
  const benefits = en ? [
    [`${sceneTotal ? `${sceneTotal} ` : 'All '}real-life scene videos, `, 'new scenes unlocked free during membership, ', <strong className="font-semibold">unlocked scenes stay yours to rewatch</strong>],
    ['Sentence-by-sentence listening, ', 'dictation practice, ', 'and lock-screen audio'],
    ['Full Phrase Kit: ', `${kitTotal ? `${kitTotal} ` : ''}expressions, collocations and words `, 'from real scenes, ', <strong className="font-semibold">growing during membership</strong>],
  ] : [
    [`${sceneTotal ? `${sceneTotal} 集` : '全部'}真实场景视频，`, '会员期内新增免费同步解锁，', <strong className="font-semibold">解锁内容终身可泛听、查阅</strong>],
    ['逐句精听＋', '挖空听写＋', '锁屏听，', '把每一句练熟'],
    ['锦囊库全部解锁：', `${kitTotal ? `${kitTotal} 条` : ''}表达、词伙、词汇，`, '提炼自真实场景，', <strong className="font-semibold">会员期内持续新增</strong>],
    ['《海外生活锦囊》电子书', '（50 集）＋配套音频，', '随时听、随手查'],
    ['每集配套 PDF 讲义，', '可下载、可打印'],
  ];
  const [params] = useSearchParams();
  const [plans, setPlans] = useState(en ? englishPaymentPlans : defaultPaymentPlans);
  const [selected, setSelected] = useState(en ? 'two_year_usd' : 'two_year');
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState('');
  const [returnedFromCheckout, setReturnedFromCheckout] = useState(false);
  const inFlight = useRef(false);
  const plan = plans.find(p => p.id === selected)!;
  useEffect(() => subscribeCheckoutReturn(window, () => inFlight.current, () => {
    inFlight.current = false;
    setBusy(false);
    setError('');
    // A successful authenticated receipt clears the draft. Avoid telling a
    // customer who already paid that no payment happened when they go Back.
    setReturnedFromCheckout(hasPendingCheckout());
  }), []);
  useEffect(() => {
    if (!PURCHASES_OPEN || TEST_MODE) { setConnecting(false);return; }
    const controller = new AbortController();
    const deadline = setTimeout(() => { setConnecting(false);setError(en ? 'Secure checkout is unavailable right now. Please try again later, or email aria@yzenglishteam.cn.' : '暂时无法连接安全结账，请稍后重试，或通过联系页联系我们。');controller.abort(); }, 10000);
    loadPaymentPlans(controller.signal, en ? 'usd' : 'cny').then(setPlans).catch(() => {
      if (!controller.signal.aborted) setError(en ? 'Secure checkout is unavailable right now. Please try again later, or email aria@yzenglishteam.cn.' : '暂时无法连接安全结账，请稍后重试，或通过联系页联系我们。');
    }).finally(() => { clearTimeout(deadline);if (!controller.signal.aborted) setConnecting(false); });
    return () => { clearTimeout(deadline);controller.abort(); };
  }, []);
  async function checkout() {
    if (!PURCHASES_OPEN || TEST_MODE || inFlight.current) return;
    inFlight.current = true;setBusy(true);setError('');
    try { window.location.assign(await startCheckout(selected)); }
    catch { inFlight.current = false;setBusy(false);setError(en ? 'Could not reach secure checkout. Please try again, or email aria@yzenglishteam.cn.' : '暂时无法前往安全结账，请重新尝试；仍有问题请通过联系页联系我们。'); }
  }
  if (!PURCHASES_OPEN) return <div className="payment-page"><div className="payment-container">
    <PageHeading subtitle="Membership">{en ? 'Join membership' : '开通会员'}</PageHeading>
    <PurchaseComingSoon />
  </div></div>;
  if (TEST_MODE) return <div className="payment-page"><div className="payment-container">
    <PageHeading subtitle="Membership">{en ? 'Join membership' : '开通会员'}</PageHeading>
    <p className="payment-subtitle">{en ? 'Unlock every real-life scene. Rehearse first, then show up ready. ' : '解锁全部真实场景，先排练，再上场。'}<span className="payment-subtitle-english">Real scenes for real life.</span></p>
    <section className="learning-card payment-card"><h2>{en ? 'Purchases opening soon' : '购买即将开放'}</h2>
      {!en && <SupporterOfferHint />}
      <p>{en ? 'Purchases are not open yet. If you have a membership code, enter it in My Learning.' : '现在是测试阶段，购买功能还没开放。如果你有会员码，直接在「我的学习」输码就能用。'}</p>
      <Btn asChild className="payment-checkout"><Link to={en ? '/en/my-learning' : '/my-learning'}>{en ? 'Enter code in My Learning' : '去「我的学习」输码'}</Link></Btn>
    </section>
  </div></div>;
  return <div className="payment-page"><div className="payment-container">
    {!en && <WeChatPaymentNotice />}
    {(returnedFromCheckout || ['cancelled', 'failed'].includes(params.get('checkout') || '')) && <p role="status" className="payment-notice">{en ? 'Payment was not completed and you were not charged. You can try again.' : '付款未完成，没有扣款，可以重新尝试'}</p>}
    <PageHeading subtitle="Membership">{en ? 'Join membership' : '开通会员'}</PageHeading>
    <p className="payment-subtitle">{en ? 'Unlock every real-life scene. Rehearse first, then show up ready. ' : '解锁全部真实场景，先排练，再上场。'}<span className="payment-subtitle-english">Real scenes for real life.</span></p>
    <div className="payment-grid">
      <div className="payment-benefits-column"><section className="learning-card payment-card"><h2>{en ? 'What membership includes' : '会员包含'}</h2>
        <ul className="payment-benefits">{benefits.map(phrases => <li key={String(phrases[0])}><span><Check size={13} strokeWidth={2.5} aria-hidden="true" /></span><p>{phrases.map((phrase, index) => <span className="payment-benefit-phrase" key={index}>{phrase}</span>)}</p></li>)}</ul>
      </section>
      {en ? <p className="payment-trust">We want every renewal to be because it genuinely helps. No no-reason refunds. Questions? Email <a href="mailto:aria@yzenglishteam.cn" className="font-semibold text-primary underline underline-offset-4 hover:opacity-80">aria@yzenglishteam.cn</a>.</p> : <p className="payment-trust">我们希望你每次续费，都是因为它真的有用。不支持无理由退款，详见<Link to="/refund-policy">《退款政策》</Link>与<Link to="/terms">《服务条款》</Link>。</p>}
      </div>
      <section className="learning-card payment-card"><h2>{en ? 'Choose your plan' : '选择时长'}</h2>
        {!en && <SupporterOfferHint />}
        <PaymentPlanPicker plans={plans} selected={selected} onChange={setSelected} disabled={busy} en={en} />
        <Btn className="payment-checkout" disabled={busy || connecting} onClick={() => { void checkout(); }}>
          {busy ? <><LoaderCircle size={17} className="animate-spin" aria-hidden="true" />{en ? 'Going to secure checkout…' : '正在前往安全结账…'}</> : connecting ? (en ? 'Preparing secure checkout…' : '正在准备安全结账…') : en ? `Join now · ${formatPaymentPrice(plan.amount, plan.currency)}` : `立即开通 · ${formatPaymentPrice(plan.amount, plan.currency)}`}
        </Btn>
        <div role="status" aria-live="polite">{error && <p className="payment-error">{error} <Link to={en ? '/en/contact' : '/contact'}>{en ? 'Contact us ›' : '联系我们 ›'}</Link></p>}</div>
        <p className="payment-delivery">{en ? 'After payment, your membership code is emailed to you. Enter it in My Learning to start.' : '付款后，会员码即时发到你的邮箱，在「我的学习」输码即可用。'}</p>
        <p className="payment-delivery"><Link to={en ? '/en/my-learning' : '/my-learning'}>{en ? <>Already have a code? Enter it in <span className="underline underline-offset-4">My Learning</span> ›</> : <>已有会员码？去<span className="underline underline-offset-4">我的学习</span>输码 ›</>}</Link></p>
      </section>
    </div>
  </div></div>;
}
