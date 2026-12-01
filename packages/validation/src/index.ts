export * from './phase2';
export * from './phase3';
export * from './phase4';
export * from './phase5';
export * from './phase6';
export * from './phase7';
export * from './phase8';

import { z } from 'zod';

export const uuidSchema = z.string().uuid('Invalid UUID identifier');

export const localeSchema = z.enum(['en', 'bn', 'hi']);

export const tenantOnboardingSchema = z.object({
  restaurantName: z.string().min(2).max(120),
  slug: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  ownerFullName: z.string().min(2).max(120),
  ownerEmail: z.string().email(),
  ownerPhone: z.string().min(8).max(20),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
    .optional()
    .or(z.literal('')),
  planCode: z.enum(['starter', 'growth', 'enterprise']).default('growth'),
  isSingleTenantMode: z.boolean().default(false),
  primaryBranch: z.object({
    name: z.string().min(2).max(120),
    code: z.string().min(2).max(20).toUpperCase(),
    addressLine1: z.string().min(5).max(200),
    city: z.string().min(2).max(80),
    state: z.string().min(2).max(80),
    postalCode: z.string().min(4).max(12),
  }),
});

export type TenantOnboardingInput = z.infer<typeof tenantOnboardingSchema>;

export const branchTaxSettingsSchema = z.object({
  tenantId: uuidSchema,
  branchId: uuidSchema,
  allowCashOnQr: z.boolean(),
  allowOnlineQrPayment: z.boolean(),
  autoAcceptQrOrders: z.boolean(),
  serviceChargeBps: z.number().int().min(0).max(3000),
  cgstBps: z.number().int().min(0).max(2800),
  sgstBps: z.number().int().min(0).max(2800),
  packagingChargePaise: z.number().int().min(0),
  defaultDeliveryFeePaise: z.number().int().min(0),
  invoicePrefix: z.string().min(1).max(12).toUpperCase(),
});

export type BranchTaxSettingsInput = z.infer<typeof branchTaxSettingsSchema>;