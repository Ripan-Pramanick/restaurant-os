'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { LogOut } from 'lucide-react';

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function handleSignOut() {
    setBusy(true);
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
      await supabase.auth.signOut();
    }

    router.push('/login');
    router.refresh();
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleSignOut}
      className="flex w-full items-center gap-2.5 rounded-xl border border-obsidian-border bg-obsidian px-3.5 py-2.5 text-xs font-semibold text-stone-light transition-colors hover:border-[#B83A3A] hover:text-[#FF8A8A] disabled:opacity-50"
    >
      <LogOut className="h-4 w-4" />
      <span>{busy ? 'Signing out...' : 'Sign Out'}</span>
    </button>
  );
}