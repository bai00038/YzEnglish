import '@/styles/headings.css';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';

export function PageHeading({ children, subtitle, as: Tag = 'h1', className = '' }: {
  children: ReactNode; subtitle?: string; as?: 'h1' | 'h2'; className?: string;
}) {
  const en = useLocation().pathname.startsWith('/en');
  return <div className="site-heading">
    {subtitle && <p className="site-heading-kicker">{subtitle}</p>}
    <Tag className={`site-page-heading ${en ? 'site-page-heading-en' : ''} ${className}`.trim()}>{children}</Tag>
  </div>;
}
