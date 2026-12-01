import { createServerClient, type CookieOptions } from '@supabase/ssr';

export interface CookieStoreAdapter {
  getAll(): Array<{ name: string; value: string }>;
  setAll?(cookies: Array<{ name: string; value: string; options?: CookieOptions }>): void;
}

export function createSupabaseServerClient(cookieStore: CookieStoreAdapter) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>
      ) {
        cookieStore.setAll?.(cookiesToSet);
      },
    },
  });
}