import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectFiles(full, acc);
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      acc.push(full);
    }
  }
  return acc;
}

describe('Zero Service-Role Exposure & SQL Security Definer Audit', () => {
  it('never references SUPABASE_SERVICE_ROLE_KEY inside any "use client" module', () => {
    const appFiles = [
      ...collectFiles(resolve(process.cwd(), 'apps/web/src')),
      ...collectFiles(resolve(process.cwd(), 'apps/pos/src')),
      ...collectFiles(resolve(process.cwd(), 'apps/kitchen/src')),
    ];

    for (const file of appFiles) {
      const content = readFileSync(file, 'utf8');
      if (content.includes("'use client'") || content.includes('"use client"')) {
        expect(content, `Client component ${file} references service role key!`).not.toContain(
          'SUPABASE_SERVICE_ROLE_KEY'
        );
        expect(content, `Client component ${file} imports admin client!`).not.toContain(
          'createSupabaseServiceClient'
        );
      }
    }
  });

  it('pins SET search_path = public on every SECURITY DEFINER PostgreSQL function', () => {
    const migrationsDir = resolve(process.cwd(), 'supabase/migrations');
    const sqlFiles = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));

    for (const file of sqlFiles) {
      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      const definerMatches = [...sql.matchAll(/SECURITY DEFINER/gi)];
      const searchPathMatches = [...sql.matchAll(/SET search_path\s*=\s*public/gi)];
      expect(
        searchPathMatches.length,
        `Migration ${file} has SECURITY DEFINER functions without SET search_path = public`
      ).toBeGreaterThanOrEqual(definerMatches.length);
    }
  });
});