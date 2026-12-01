import * as React from 'react';
import { cn } from '../utils';

export interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'obsidian' | 'ivory' | 'white';
}

export function SurfaceCard({
  className,
  surface = 'obsidian',
  children,
  ...props
}: SurfaceCardProps) {
  const surfaceStyles = {
    obsidian: 'bg-obsidian-elevated border border-obsidian-border text-white',
    ivory: 'bg-ivory-card border border-ivory-border text-obsidian',
    white: 'bg-white border border-ivory-border text-obsidian',
  }[surface];

  return (
    <div className={cn('rounded-2xl p-6 transition-colors', surfaceStyles, className)} {...props}>
      {children}
    </div>
  );
}