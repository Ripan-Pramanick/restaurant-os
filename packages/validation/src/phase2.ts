import { z } from 'zod';

const uuid = z.string().uuid('Invalid UUID');

export const kitchenStationTypeSchema = z.enum([
  'hot_kitchen',
  'chinese',
  'tandoor',
  'beverage',
  'dessert',
  'bakery',
  'bar',
]);

export const dietaryTypeSchema = z.enum(['veg', 'non_veg', 'egg', 'vegan']);

export const createBranchSchema = z.object({
  tenantId: uuid,
  code: z
    .string()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9_-]+$/i, 'Branch code must be alphanumeric')
    .transform((v) => v.toUpperCase()),
  name: z.string().min(2).max(120),
  addressLine1: z.string().min(5).max(200),
  addressLine2: z.string().max(200).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  postalCode: z.string().min(4).max(12),
  phone: z.string().min(8).max(20).optional(),
  email: z.string().email().optional().or(z.literal('')),
  gstinOverride: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
    .optional()
    .or(z.literal('')),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;

export const createTableSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  floorZone: z.string().min(2).max(60).default('Main Dining'),
  tableNumber: z.string().min(1).max(20),
  displayName: z.string().max(60).optional(),
  capacity: z.number().int().min(1).max(40).default(4),
  shape: z.enum(['circle', 'rectangle', 'square']).default('rectangle'),
  posX: z.number().int().min(0).max(2000).default(0),
  posY: z.number().int().min(0).max(2000).default(0),
});

export type CreateTableInput = z.infer<typeof createTableSchema>;

export const rotateTableQrSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  tableId: uuid,
});

export type RotateTableQrInput = z.infer<typeof rotateTableQrSchema>;

export const createMenuCategorySchema = z.object({
  tenantId: uuid,
  branchId: uuid.nullable().optional(),
  nameEn: z.string().min(2).max(100),
  nameBn: z.string().max(100).optional(),
  nameHi: z.string().max(100).optional(),
  descriptionEn: z.string().max(300).optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export type CreateMenuCategoryInput = z.infer<typeof createMenuCategorySchema>;

export const menuVariantInputSchema = z.object({
  nameEn: z.string().min(1).max(80),
  nameBn: z.string().max(80).optional(),
  nameHi: z.string().max(80).optional(),
  pricePaise: z.number().int().min(0),
  isDefault: z.boolean().default(false),
});

export const modifierOptionInputSchema = z.object({
  nameEn: z.string().min(1).max(80),
  nameBn: z.string().max(80).optional(),
  nameHi: z.string().max(80).optional(),
  priceDeltaPaise: z.number().int().min(0).default(0),
});

export const menuModifierGroupInputSchema = z.object({
  nameEn: z.string().min(1).max(80),
  nameBn: z.string().max(80).optional(),
  nameHi: z.string().max(80).optional(),
  isRequired: z.boolean().default(false),
  minSelections: z.number().int().min(0).default(0),
  maxSelections: z.number().int().min(1).max(20).default(5),
  options: z.array(modifierOptionInputSchema).min(1),
});

export const createMenuItemSchema = z.object({
  tenantId: uuid,
  branchId: uuid.nullable().optional(),
  categoryId: uuid,
  sku: z.string().max(40).optional(),
  nameEn: z.string().min(2).max(140),
  nameBn: z.string().max(140).optional(),
  nameHi: z.string().max(140).optional(),
  descriptionEn: z.string().max(500).optional(),
  descriptionBn: z.string().max(500).optional(),
  descriptionHi: z.string().max(500).optional(),
  imageUrl: z.string().url().optional().or(z.literal('')),
  dietaryType: dietaryTypeSchema.default('veg'),
  spiceLevel: z.number().int().min(0).max(4).default(1),
  basePricePaise: z.number().int().min(0),
  taxRateBps: z.number().int().min(0).max(2800).default(500),
  kitchenStation: kitchenStationTypeSchema.default('hot_kitchen'),
  prepTimeMinutes: z.number().int().min(1).max(180).default(15),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  variants: z.array(menuVariantInputSchema).default([]),
  modifierGroups: z.array(menuModifierGroupInputSchema).default([]),
});

export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;

export const toggleMenuItemAvailabilitySchema = z.object({
  tenantId: uuid,
  menuItemId: uuid,
  isAvailable: z.boolean(),
});

export const assignStaffMembershipSchema = z.object({
  tenantId: uuid,
  userId: uuid,
  roleId: uuid,
  allBranches: z.boolean().default(false),
  allowedBranchIds: z.array(uuid).default([]),
  allowedStationTypes: z.array(kitchenStationTypeSchema).default([]),
  designation: z.string().min(2).max(80),
  employeeCode: z.string().min(2).max(30),
  primaryBranchId: uuid,
  monthlySalaryPaise: z.number().int().min(0).default(0),
});

export type AssignStaffMembershipInput = z.infer<typeof assignStaffMembershipSchema>;