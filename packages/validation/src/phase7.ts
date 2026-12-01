import { z } from 'zod';

const uuid = z.string().uuid('Invalid UUID');

export const scheduleShiftSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  staffProfileId: uuid,
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:MM'),
  notes: z.string().max(240).optional(),
});

export type ScheduleShiftInput = z.infer<typeof scheduleShiftSchema>;

export const clockAttendanceSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  staffProfileId: uuid,
  action: z.enum(['clock_in', 'clock_out']),
});

export type ClockAttendanceInput = z.infer<typeof clockAttendanceSchema>;

export const generateSalaryRecordSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  staffProfileId: uuid,
  salaryMonth: z.string().regex(/^\d{4}-\d{2}-01$/, 'Salary month must be YYYY-MM-01'),
  daysPresent: z.number().int().min(0).max(31),
  bonusPaise: z.number().int().min(0).default(0),
  deductionsPaise: z.number().int().min(0).default(0),
});

export type GenerateSalaryRecordInput = z.infer<typeof generateSalaryRecordSchema>;

export const createCustomerSchema = z.object({
  tenantId: uuid,
  fullName: z.string().min(2).max(120),
  phone: z.string().min(8).max(20),
  email: z.string().email().optional().or(z.literal('')),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal('')),
  referredByCode: z.string().max(20).optional(),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const createLoyaltyRewardSchema = z.object({
  tenantId: uuid,
  name: z.string().min(2).max(120),
  description: z.string().max(240).optional(),
  pointsRequired: z.number().int().min(1),
  discountPaise: z.number().int().min(0).default(0),
  discountBps: z.number().int().min(0).max(10000).default(0),
});

export type CreateLoyaltyRewardInput = z.infer<typeof createLoyaltyRewardSchema>;

export const createCouponSchema = z.object({
  tenantId: uuid,
  branchId: uuid.optional(),
  code: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[A-Z0-9_-]+$/i, 'Coupon code must be alphanumeric')
    .transform((v) => v.toUpperCase()),
  description: z.string().max(240).optional(),
  discountPaise: z.number().int().min(0).default(0),
  discountBps: z.number().int().min(0).max(10000).default(0),
  minOrderPaise: z.number().int().min(0).default(0),
  isBirthdayOnly: z.boolean().default(false),
  validUntil: z.string().optional(),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;