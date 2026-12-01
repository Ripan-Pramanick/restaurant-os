import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission, assertStationAccess } from '@restaurant-os/auth';
import type {
  KitchenStationType,
  TenantContext,
  TicketStatus,
  UUID,
} from '@restaurant-os/types';
import {
  advanceKitchenTicketItemSchema,
  advanceKitchenTicketSchema,
  type AdvanceKitchenTicketInput,
  type AdvanceKitchenTicketItemInput,
  type KdsStationFilter,
} from '@restaurant-os/validation';

export interface KdsTicketItemView {
  id: UUID;
  orderItemId: UUID;
  itemNameSnapshot: string;
  variantNameSnapshot: string | null;
  modifiersSummary: string | null;
  specialInstructions: string | null;
  quantity: number;
  status: TicketStatus;
  readyAt: string | null;
}

export interface KdsTicketView {
  id: UUID;
  orderId: UUID;
  orderNumber: string;
  stationId: UUID;
  stationType: KitchenStationType;
  ticketNumber: string;
  tableLabel: string;
  status: TicketStatus;
  isPriority: boolean;
  targetPrepSeconds: number;
  createdAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  readyAt: string | null;
  completedAt: string | null;
  items: KdsTicketItemView[];
}

export type SlaSeverity = 'normal' | 'warning' | 'overdue';

export function computeTicketSlaSeverity(
  elapsedSeconds: number,
  targetPrepSeconds: number
): SlaSeverity {
  if (elapsedSeconds >= targetPrepSeconds) return 'overdue';
  if (elapsedSeconds >= Math.floor(targetPrepSeconds * 0.75)) return 'warning';
  return 'normal';
}

/**
 * Deterministic KDS queue ordering:
 * 1. Priority tickets first
 * 2. Oldest tickets first (FIFO kitchen queue)
 */
export function sortKdsTickets(tickets: KdsTicketView[]): KdsTicketView[] {
  return [...tickets].sort((a, b) => {
    if (a.isPriority !== b.isPriority) {
      return a.isPriority ? -1 : 1;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

export async function listBranchKitchenTickets(
  supabase: SupabaseClient,
  ctx: TenantContext,
  branchId: UUID,
  stationFilter: KdsStationFilter = 'all'
): Promise<KdsTicketView[]> {
  assertBranchAccess(ctx, branchId);
  assertPermission(ctx, 'kitchen:operate');

  const canManageAll =
    ctx.isPlatformAdmin || ctx.permissions.includes('kitchen:manage_all');

  if (stationFilter !== 'all') {
    assertStationAccess(ctx, stationFilter);
  } else if (!canManageAll && ctx.allowedStationTypes.length === 0) {
    return [];
  }

  let query = supabase
    .from('kitchen_tickets')
    .select(
      `
      id,
      order_id,
      station_id,
      station_type,
      ticket_number,
      table_label,
      status,
      is_priority,
      target_prep_seconds,
      created_at,
      accepted_at,
      started_at,
      ready_at,
      completed_at,
      orders!inner(order_number),
      kitchen_ticket_items(
        id,
        order_item_id,
        item_name_snapshot,
        variant_name_snapshot,
        modifiers_summary,
        special_instructions,
        quantity,
        status,
        ready_at
      )
    `
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('branch_id', branchId)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: true })
    .limit(120);

  if (stationFilter !== 'all') {
    query = query.eq('station_type', stationFilter);
  } else if (!canManageAll) {
    query = query.in('station_type', ctx.allowedStationTypes);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to load kitchen tickets: ${error.message}`);
  }

  const mapped: KdsTicketView[] = (data ?? []).map((row) => {
    const orderRel = row.orders as unknown as { order_number: string };
    const rawItems = Array.isArray(row.kitchen_ticket_items)
      ? row.kitchen_ticket_items
      : [];

    return {
      id: row.id as UUID,
      orderId: row.order_id as UUID,
      orderNumber: orderRel?.order_number ?? 'ORD',
      stationId: row.station_id as UUID,
      stationType: row.station_type as KitchenStationType,
      ticketNumber: row.ticket_number as string,
      tableLabel: row.table_label as string,
      status: row.status as TicketStatus,
      isPriority: Boolean(row.is_priority),
      targetPrepSeconds: Number(row.target_prep_seconds ?? 900),
      createdAt: row.created_at as string,
      acceptedAt: (row.accepted_at as string | null) ?? null,
      startedAt: (row.started_at as string | null) ?? null,
      readyAt: (row.ready_at as string | null) ?? null,
      completedAt: (row.completed_at as string | null) ?? null,
      items: rawItems.map((item: Record<string, unknown>) => ({
        id: item.id as UUID,
        orderItemId: item.order_item_id as UUID,
        itemNameSnapshot: item.item_name_snapshot as string,
        variantNameSnapshot: (item.variant_name_snapshot as string | null) ?? null,
        modifiersSummary: (item.modifiers_summary as string | null) ?? null,
        specialInstructions: (item.special_instructions as string | null) ?? null,
        quantity: Number(item.quantity ?? 1),
        status: item.status as TicketStatus,
        readyAt: (item.ready_at as string | null) ?? null,
      })),
    };
  });

  return sortKdsTickets(mapped);
}

export async function transitionKitchenTicket(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: AdvanceKitchenTicketInput
): Promise<{
  ticket_id: UUID;
  ticket_status: TicketStatus;
  order_id: UUID;
  order_status: string;
}> {
  const input = advanceKitchenTicketSchema.parse(rawInput);
  assertPermission(ctx, 'kitchen:operate');

  const { data, error } = await supabase.rpc('advance_kitchen_ticket_status', {
    p_ticket_id: input.ticketId,
    p_next_status: input.nextStatus,
    p_actor_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update kitchen ticket status.');
  }

  return data as {
    ticket_id: UUID;
    ticket_status: TicketStatus;
    order_id: UUID;
    order_status: string;
  };
}

export async function transitionKitchenTicketItem(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: AdvanceKitchenTicketItemInput
): Promise<{
  ticket_id: UUID;
  ticket_status: TicketStatus;
}> {
  const input = advanceKitchenTicketItemSchema.parse(rawInput);
  assertPermission(ctx, 'kitchen:operate');

  const { data, error } = await supabase.rpc('advance_kitchen_ticket_item_status', {
    p_ticket_item_id: input.ticketItemId,
    p_next_status: input.nextStatus,
    p_actor_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update kitchen item status.');
  }

  return data as {
    ticket_id: UUID;
    ticket_status: TicketStatus;
  };
}