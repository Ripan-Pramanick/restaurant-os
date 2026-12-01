import type { SupabaseClient } from '@supabase/supabase-js';
import { hashQrToken, verifyTableQrToken } from '@restaurant-os/business-logic';
import type { OrderStatus, Paise, PaymentStatus, UUID } from '@restaurant-os/types';
import {
  submitQrOrderSchema,
  tableServiceRequestSchema,
  type SubmitQrOrderInput,
  type TableServiceRequestInput,
} from '@restaurant-os/validation';

export interface SubmittedQrOrderResult {
  order_id: UUID;
  order_number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total_paise: Paise;
  table_session_id: UUID;
  deduplicated: boolean;
}

export async function placeCustomerQrOrder(
  serviceSupabase: SupabaseClient,
  rawInput: SubmitQrOrderInput
): Promise<SubmittedQrOrderResult> {
  const input = submitQrOrderSchema.parse(rawInput);

  const verified = verifyTableQrToken(input.qrToken);
  if (!verified) {
    throw new Error('Invalid or tampered table QR token.');
  }

  const tokenHash = hashQrToken(input.qrToken);

  const { data, error } = await serviceSupabase.rpc('submit_customer_qr_order', {
    p_qr_token_hash: tokenHash,
    p_idempotency_key: input.idempotencyKey,
    p_items: input.items,
    p_special_notes: input.specialNotes ?? null,
    p_payment_preference: input.paymentPreference,
    p_customer_phone: input.customerPhone ?? null,
    p_customer_name: input.customerName ?? null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to place QR order.');
  }

  return data as SubmittedQrOrderResult;
}

export async function triggerTableServiceRequest(
  serviceSupabase: SupabaseClient,
  rawInput: TableServiceRequestInput
): Promise<{ notification_id: UUID; table_number: string; request_type: string }> {
  const input = tableServiceRequestSchema.parse(rawInput);

  const verified = verifyTableQrToken(input.qrToken);
  if (!verified) {
    throw new Error('Invalid or tampered table QR token.');
  }

  const tokenHash = hashQrToken(input.qrToken);

  const { data, error } = await serviceSupabase.rpc('submit_table_service_request', {
    p_qr_token_hash: tokenHash,
    p_request_type: input.requestType,
    p_notes: input.notes ?? null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to submit table service request.');
  }

  return data as { notification_id: UUID; table_number: string; request_type: string };
}