import { cn } from '../utils';

export function Skeleton({
  className,
  tone = 'dark',
}: {
  className?: string;
  tone?: 'dark' | 'light';
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-xl',
        tone === 'dark' ? 'bg-obsidian-surface' : 'bg-ivory-border/70',
        className
      )}
    />
  );
}