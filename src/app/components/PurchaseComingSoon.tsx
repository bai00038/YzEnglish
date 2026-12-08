import { Link } from 'react-router';

export function PurchaseComingSoon() {
  return <div className="learning-card payment-card" role="status">
    <h2>会员购买即将开放</h2>
    <p className="mt-3 leading-7">网站正在做上线准备，暂未开放付款。已有会员码仍可前往「我的学习」解锁。</p>
    <Link to="/my-learning" className="mt-4 inline-flex min-h-11 items-center font-bold underline">前往「我的学习」 →</Link>
  </div>;
}
