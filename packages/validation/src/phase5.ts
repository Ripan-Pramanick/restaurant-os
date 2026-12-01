import { z } from 'zod';
import { qrOrderLineItemSchema } from './phase3';

const uuid = z.string().uuid('Invalid UUID');

export const submitPosOrderSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  idempotencyKey: z.string().min(8).max(128),
  channel: z.enum(['pos_dine_in', 'pos_takeaway', 'delivery']),
  tableId: uuid.optional(),
  items: z.array(qrOrderLineItemSchema).min(1).max(100),
  discountPaise: z.number().int().min(0).default(0),
  isPriority: z.boolean().default(false),
  specialNotes: z.string().max(400).optional(),
  customerPhone: z.string().min(8).max(20).optional(),
  customerName: z.string().min(2).max(100).optional(),
  deliveryAddress: z
    .object({
      addressLine1: z.string().min(4).max(200),
      city: z.string().min(2).max(80),
      postalCode: z.string().min(4).max(12),
    })
    .optional(),
  deliveryFeePaise: z.number().int().min(0).default(0),
  isCod: z.boolean().default(false),
});

export type SubmitPosOrderInput = z.infer<typeof submitPosOrderSchema>;

export const mergeTransferTablesSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  sourceTableId: uuid,
  targetTableId: uuid,
  mode: z.enum(['transfer', 'merge']),
});

export type MergeTransferTablesInput = z.infer<typeof mergeTransferTablesSchema>;

export const generateInvoiceSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  tableSessionId: uuid.optional(),
  orderId: uuid.optional(),
  extraDiscountPaise: z.number().int().min(0).default(0),
  tipPaise: z.number().int().min(0).default(0),
});

export type GenerateInvoiceInput = z.infer<typeof generateInvoiceSchema>;

export const recordPaymentSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  invoiceId: uuid,
  idempotencyKey: z.string().min(8).max(128),
  method: z.enum(['cash', 'upi', 'card', 'razorpay_online', 'loyalty_points']),
  amountPaise: z.number().int().min(1),
  tenderedPaise: z.number().int().min(0).optional(),
  gatewayOrderId: z.string().optional(),
  gatewayPaymentId: z.string().optional(),
  gatewaySignature: z.string().optional(),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const processRefundSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  paymentId: uuid,
  idempotencyKey: z.string().min(8).max(128),
  amountPaise: z.number().int().min(1),
  reason: z.string().min(3).max(240),
});

export type ProcessRefundInput = z.infer<typeof processRefundSchema>;