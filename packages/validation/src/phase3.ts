import { z } from 'zod';

const uuid = z.string().uuid('Invalid UUID');

export const qrOrderLineItemSchema = z.object({
  menuItemId: uuid,
  variantId: uuid.optional(),
  modifierOptionIds: z.array(uuid).default([]),
  quantity: z.number().int().min(1).max(50),
  specialInstructions: z.string().max(240).optional(),
});

export type QrOrderLineItemInput = z.infer<typeof qrOrderLineItemSchema>;

export const submitQrOrderSchema = z.object({
  qrToken: z.string().min(20).max(300),
  idempotencyKey: z.string().min(8).max(128),
  items: z.array(qrOrderLineItemSchema).min(1).max(60),
  specialNotes: z.string().max(400).optional(),
  paymentPreference: z.enum(['pay_later', 'cash', 'razorpay_online']).default('pay_later'),
  customerPhone: z.string().min(8).max(20).optional(),
  customerName: z.string().min(2).max(100).optional(),
});

export type SubmitQrOrderInput = z.infer<typeof submitQrOrderSchema>;

export const tableServiceRequestSchema = z.object({
  qrToken: z.string().min(20).max(300),
  requestType: z.enum(['call_waiter', 'request_water', 'extra_plate', 'request_bill']),
  notes: z.string().max(240).optional(),
});

export type TableServiceRequestInput = z.infer<typeof tableServiceRequestSchema>;