import { z } from 'zod';

const uuid = z.string().uuid('Invalid UUID');

export const deliveryStatusSchema = z.enum([
  'pending_assignment',
  'assigned',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'failed',
  'cancelled',
]);

export const assignDeliveryPartnerSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  deliveryOrderId: uuid,
  riderStaffId: uuid.optional(),
  externalPartnerName: z.string().min(2).max(100).optional(),
  riderPhone: z.string().min(8).max(20).optional(),
});

export type AssignDeliveryPartnerInput = z.infer<typeof assignDeliveryPartnerSchema>;

export const updateDeliveryDispatchSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  deliveryOrderId: uuid,
  nextStatus: deliveryStatusSchema,
  codCollectedPaise: z.number().int().min(0).default(0),
});

export type UpdateDeliveryDispatchInput = z.infer<typeof updateDeliveryDispatchSchema>;

export const expenseCategorySchema = z.enum([
  'ingredients',
  'utilities',
  'rent',
  'maintenance',
  'marketing',
  'packaging',
  'payroll',
  'other',
]);

export const recordBranchExpenseSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  category: expenseCategorySchema,
  title: z.string().min(2).max(140),
  vendorName: z.string().max(120).optional(),
  amountPaise: z.number().int().min(1),
  paymentMethod: z.enum(['cash', 'upi', 'card', 'razorpay_online']).default('cash'),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  notes: z.string().max(240).optional(),
});

export type RecordBranchExpenseInput = z.infer<typeof recordBranchExpenseSchema>;

export const updatePlatformTenantStatusSchema = z.object({
  targetTenantId: uuid,
  nextStatus: z.enum(['trial', 'active', 'past_due', 'suspended', 'cancelled']),
});

export type UpdatePlatformTenantStatusInput = z.infer<typeof updatePlatformTenantStatusSchema>;