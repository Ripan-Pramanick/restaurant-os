'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const redirectTarget =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/admin';

  const [email, setEmail] = React.useState('owner@luxedine.in');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      setLoading(false);
      setErrorMsg('Supabase environment variables are missing in apps/web/.env.local.');
      return;
    }

    const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setLoading(false);
      setErrorMsg(error.message);
      return;
    }

    router.push(redirectTarget);
    router.refresh();
  }

  return (
    <SurfaceCard surface="obsidian" className="w-full max-w-md space-y-6 p-8">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gold font-display text-xl font-bold text-obsidian">
          R
        </div>
        <StatusBadge tone="gold">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Operator & Super Admin Portal</span>
        </StatusBadge>
        <h1 className="pt-1 font-display text-2xl font-bold tracking-tight text-white">
          Sign in to RESTAURANT OS
        </h1>
        <p className="text-xs text-stone-light">
          Access Restaurant Admin ERP, POS Terminal, Kitchen Display, and Platform Control.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#FF8A8A]">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="mb-1.5 block font-semibold text-stone-light">Operator Email</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone" />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@luxedine.in"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian pl-10 pr-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block font-semibold text-stone-light">Password</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone" />
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian pl-10 pr-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
          </div>
        </div>

        <Button
          type="submit"
          variant="gold"
          isLoading={loading}
          className="h-11 w-full font-display text-sm font-bold"
        >
          Sign In
        </Button>
      </form>
    </SurfaceCard>
  );
}