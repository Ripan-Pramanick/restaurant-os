import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATION_FILES = [
  'supabase/migrations/20261130000001_init_extensions_and_core_tenant_auth.sql',
  'supabase/migrations/20261130000002_restaurant_menu_orders_kitchen_billing.sql',
  'supabase/migrations/20261130000003_inventory_procurement_staff_crm_analytics.sql',
];

describe('PostgreSQL Schema & RLS Security Audit', () => {
  const combinedSql = MIGRATION_FILES.map((file) =>
    readFileSync(resolve(process.cwd(), file), 'utf8')
  ).join('\n');

  it('enables Row Level Security on every created table', () => {
    const createdTables = [...combinedSql.matchAll(/CREATE TABLE public\.([a-z0-9_]+)/g)].map(
      (m) => m[1]
    );
    const rlsEnabledTables = new Set(
      [...combinedSql.matchAll(/ALTER TABLE public\.([a-z0-9_]+) ENABLE ROW LEVEL SECURITY/g)].map(
        (m) => m[1]
      )
    );

    expect(createdTables.length).toBeGreaterThanOrEqual(45);
    for (const table of createdTables) {
      expect(rlsEnabledTables.has(table), `Table public.${table} is missing RLS!`).toBe(true);
    }
  });

  it('enforces integer paise (BIGINT) rather than FLOAT/DOUBLE PRECISION for money', () => {
    expect(combinedSql).not.toMatch(/\bFLOAT\b/i);
    expect(combinedSql).not.toMatch(/\bDOUBLE PRECISION\b/i);
    expect(combinedSql).not.toMatch(/\bREAL\b/i);
  });
});