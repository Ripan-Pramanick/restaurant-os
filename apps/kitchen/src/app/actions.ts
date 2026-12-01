'use server';

import { revalidatePath } from 'next/cache';
import {
  listBranchKitchenTickets,
  transitionKitchenTicket,
  transitionKitchenTicketItem,
  type KdsTicketView,
} from '@restaurant-os/order-engine';
import type { TicketStatus, UUID } from '@restaurant-os/types';
import type { KdsStationFilter } from '@restaurant-os/validation';
import { getKitchenServerContext, resolveKitchenBranchId } from '@/lib/server-context';

export interface KdsActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function advanceTicketStatusAction(
  ticketId: UUID,
  nextStatus: 'accepted' | 'preparing' | 'ready' | 'completed'
): Promise<KdsActionResult<{ ticket_status: TicketStatus; order_status: string }>> {
  try {
    const { supabase, ctx } = await getKitchenServerContext();
    const res = await transitionKitchenTicket(supabase, ctx, { ticketId, nextStatus });
    revalidatePath('/');
    return {
      ok: true,
      data: { ticket_status: res.ticket_status, order_status: res.order_status },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to advance ticket status',
    };
  }
}

export async function advanceTicketItemStatusAction(
  ticketItemId: UUID,
  nextStatus: 'preparing' | 'ready'
): Promise<KdsActionResult<{ ticket_status: TicketStatus }>> {
  try {
    const { supabase, ctx } = await getKitchenServerContext();
    const res = await transitionKitchenTicketItem(supabase, ctx, { ticketItemId, nextStatus });
    revalidatePath('/');
    return {
      ok: true,
      data: { ticket_status: res.ticket_status },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update item readiness',
    };
  }
}

export async function refreshKitchenTicketsAction(
  stationFilter: KdsStationFilter
): Promise<KdsActionResult<KdsTicketView[]>> {
  try {
    const { supabase, ctx } = await getKitchenServerContext();
    const branchId = await resolveKitchenBranchId(supabase, ctx);
    const tickets = await listBranchKitchenTickets(supabase, ctx, branchId, stationFilter);
    return { ok: true, data: tickets };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to refresh kitchen tickets',
    };
  }
}