import * as React from 'react';
import { cn } from '../utils';

export type ButtonVariant = 'gold' | 'obsidian' | 'ivory' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'touch';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  gold: 'bg-gold text-obsidian font-semibold hover:bg-gold-hover focus-visible:ring-gold',
  obsidian: 'bg-obsidian text-white font-medium hover:bg-obsidian-surface focus-visible:ring-obsidian',
  ivory: 'bg-ivory text-obsidian font-medium hover:bg-ivory-border focus-visible:ring-stone',
  outline:
    'border border-obsidian-border bg-transparent text-current hover:border-gold hover:text-gold focus-visible:ring-gold',
  ghost: 'bg-transparent text-current hover:bg-black/5 dark:hover:bg-white/5',
  danger: 'bg-[#B83A3A] text-white font-medium hover:bg-[#9E2F2F] focus-visible:ring-[#B83A3A]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-lg',
  md: 'h-10 px-5 text-sm rounded-xl',
  lg: 'h-12 px-6 text-base rounded-xl',
  touch: 'h-14 px-6 text-base rounded-2xl',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'gold', size = 'md', isLoading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-sans tracking-tight transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      >
        {isLoading && (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';