import type { ReactNode } from 'react';
import '@/styles/catalogue-layout.css';

// The image never participates in sizing: this box exists before its request.
export function SceneCover({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <div className={`scene-cover ${className}`} style={{ aspectRatio: '16 / 9' }}>{children}</div>;
}
