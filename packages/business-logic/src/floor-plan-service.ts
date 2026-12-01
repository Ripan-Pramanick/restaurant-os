import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission } from '@restaurant-os/auth';
import type { TableStatus, TenantContext, UUID } from '@restaurant-os/types';
import {
  createTableSchema,
  rotateTableQrSchema,
  type CreateTableInput,
  type RotateTableQrInput,
} from '@restaurant-os/validation';
import { generateTableQrToken, renderTableQrSvg } from './qr-crypto';

export interface TableWithQrView {
  id: UUID;
  floorZone: string;
  tableNumber: string;
  displayName: string | null;
  capacity: number;
  shape: 'circle' | 'rectangle' | 'square';
  posX: number;
  posY: number;
  status: TableStatus;
  qrHint: string | null;
  qrRotatedAt: string | null;
}

export async function createTableWithInitialQr(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateTableInput,
  webAppBaseUrl: string
): Promise<{ tableId: UUID; rawQrToken: string; qrUrl: string; qrSvg: string }> {
  const input = createTableSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'tables:manage');
  assertBranchAccess(ctx, input.branchId);

  const { data: table, error: tableError } = await supabase
    .from('restaurant_tables')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      floor_zone: input.floorZone,
      table_number: input.tableNumber,
      display_name: input.displayName ?? null,
      capacity: input.capacity,
      shape: input.shape,
      pos_x: input.posX,
      pos_y: input.posY,
    })
    .select('id')
    .single();

  if (tableError || !table) {
    throw new Error(`Failed to create table: ${tableError?.message ?? 'Unknown error'}`);
  }

  const generated = generateTableQrToken(table.id as UUID);

  const { error: qrError } = await supabase.from('table_qr_codes').insert({
    tenant_id: ctx.tenantId,
    branch_id: input.branchId,
    table_id: table.id,
    token_hash: generated.tokenHash,
    token_hint: generated.tokenHint,
    is_active: true,
  });

  if (qrError) {
    throw new Error(`Table created, but QR registration failed: ${qrError.message}`);
  }

  const qrUrl = `${webAppBaseUrl.replace(/\/$/, '')}/t/${generated.rawToken}`;
  const qrSvg = await renderTableQrSvg(qrUrl);

  await supabase.from('audit_logs').insert({
    tenant_id: ctx.tenantId,
    branch_id: input.branchId,
    actor_user_id: ctx.userId,
    action: 'table.created',
    resource_type: 'restaurant_table',
    resource_id: table.id,
    after_state: { table_number: input.tableNumber, floor_zone: input.floorZone, qr_hint: generated.tokenHint },
  });

  return {
    tableId: table.id as UUID,
    rawQrToken: generated.rawToken,
    qrUrl,
    qrSvg,
  };
}

export async function rotateTableQrCode(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: RotateTableQrInput,
  webAppBaseUrl: string
): Promise<{ rawQrToken: string; qrUrl: string; qrSvg: string; tokenHint: string }> {
  const input = rotateTableQrSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'tables:manage');
  assertBranchAccess(ctx, input.branchId);

  // Deactivate all prior QR tokens for this table immediately
  await supabase
    .from('table_qr_codes')
    .update({ is_active: false })
    .eq('tenant_id', ctx.tenantId)
    .eq('branch_id', input.branchId)
    .eq('table_id', input.tableId)
    .eq('is_active', true);

  const generated = generateTableQrToken(input.tableId);

  const { error: insertError } = await supabase.from('table_qr_codes').insert({
    tenant_id: ctx.tenantId,
    branch_id: input.branchId,
    table_id: input.tableId,
    token_hash: generated.tokenHash,
    token_hint: generated.tokenHint,
    is_active: true,
    rotated_at: new Date().toISOString(),
  });

  if (insertError) {
    throw new Error(`Failed to rotate QR code: ${insertError.message}`);
  }

  const qrUrl = `${webAppBaseUrl.replace(/\/$/, '')}/t/${generated.rawToken}`;
  const qrSvg = await renderTableQrSvg(qrUrl);

  await supabase.from('audit_logs').insert({
    tenant_id: ctx.tenantId,
    branch_id: input.branchId,
    actor_user_id: ctx.userId,
    action: 'table.qr_rotated',
    resource_type: 'restaurant_table',
    resource_id: input.tableId,
    after_state: { new_qr_hint: generated.tokenHint },
  });

  return {
    rawQrToken: generated.rawToken,
    qrUrl,
    qrSvg,
    tokenHint: generated.tokenHint,
  };
}

export async function listBranchTablesWithQr(
  supabase: SupabaseClient,
  ctx: TenantContext,
  branchId: UUID
): Promise<TableWithQrView[]> {
  assertBranchAccess(ctx, branchId);

  const { data, error } = await supabase
    .from('restaurant_tables')
    .select(
      `
      id,
      floor_zone,
      table_number,
      display_name,
      capacity,
      shape,
      pos_x,
      pos_y,
      status,
      table_qr_codes(token_hint, rotated_at, is_active)
    `
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('branch_id', branchId)
    .eq('is_active', true)
    .order('floor_zone', { ascending: true })
    .order('table_number', { ascending: true });

  if (error) {
    throw new Error(`Failed to load branch tables: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    const activeQr = Array.isArray(row.table_qr_codes)
      ? row.table_qr_codes.find((q: { is_active: boolean }) => q.is_active)
      : undefined;

    return {
      id: row.id as UUID,
      floorZone: row.floor_zone as string,
      tableNumber: row.table_number as string,
      displayName: (row.display_name as string | null) ?? null,
      capacity: row.capacity as number,
      shape: row.shape as 'circle' | 'rectangle' | 'square',
      posX: row.pos_x as number,
      posY: row.pos_y as number,
      status: row.status as TableStatus,
      qrHint: activeQr?.token_hint ?? null,
      qrRotatedAt: activeQr?.rotated_at ?? null,
    };
  });
}