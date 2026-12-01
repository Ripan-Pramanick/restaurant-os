import * as React from 'react';
import { cn } from '../utils';

export type BadgeTone = 'gold' | 'emerald' | 'amber' | 'crimson' | 'stone';

const TONE_STYLES: Record<BadgeTone, string> = {
  gold: 'bg-gold-muted text-gold border-gold/30',
  emerald: 'bg-[#2E7D5B]/15 text-[#49B684] border-[#2E7D5B]/30',
  amber: 'bg-[#C9832B]/15 text-[#E8A54B] border-[#C9832B]/30',
  crimson: 'bg-[#B83A3A]/15 text-[#E86B6B] border-[#B83A3A]/30',
  stone: 'bg-stone/15 text-stone-light border-stone/30',
};

export function StatusBadge({
  tone = 'gold',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium tracking-wide',
        TONE_STYLES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}