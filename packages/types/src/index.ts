export type UUID = string;

/**
 * Branded integer representation of monetary value in Paise (1 INR = 100 Paise).
 * Eliminates floating-point rounding drift across billing, tax, and ledger math.
 */
export type Paise = number & { readonly __brand: 'Paise' };

export function toPaise(amount: number): Paise {
  if (!Number.isInteger(amount)) {
    throw new Error(`Monetary value must be an integer in paise. Received: ${amount}`);
  }
  return amount as Paise;
}

export function rupeesToPaise(rupees: number): Paise {
  return Math.round(rupees * 100) as Paise;
}

export function formatINR(paise: Paise): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export type SupportedLocale = 'en' | 'bn' | 'hi';

export type TenantStatus = 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'paused' | 'cancelled';
export type MembershipStatus = 'invited' | 'active' | 'suspended';

export type TableStatus = 'available' | 'occupied' | 'bill_requested' | 'cleaning' | 'blocked';
export type SessionStatus = 'open' | 'bill_requested' | 'closed';
export type DietaryType = 'veg' | 'non_veg' | 'egg' | 'vegan';
export type OrderChannel = 'qr_table' | 'pos_dine_in' | 'pos_takeaway' | 'delivery';

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'completed'
  | 'cancelled';

export type PaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'refunded'
  | 'partially_refunded';

export type KitchenStationType =
  | 'hot_kitchen'
  | 'chinese'
  | 'tandoor'
  | 'beverage'
  | 'dessert'
  | 'bakery'
  | 'bar';

export type TicketStatus = 'pending' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'razorpay_online' | 'loyalty_points' | 'split';

export const PERMISSION_CODES = [
  'settings:manage',
  'branches:manage',
  'roles:manage',
  'staff:manage',
  'tables:manage',
  'menu:manage',
  'orders:read',
  'orders:manage',
  'kitchen:operate',
  'kitchen:manage_all',
  'billing:operate',
  'billing:refund',
  'inventory:read',
  'inventory:manage',
  'procurement:manage',
  'crm:manage',
  'delivery:manage',
  'analytics:read',
  'audit:read',
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

export interface TenantContext {
  userId: UUID;
  email: string;
  tenantId: UUID;
  tenantSlug: string;
  tenantName: string;
  tenantStatus: TenantStatus;
  membershipId: UUID;
  roleCode: string;
  allBranches: boolean;
  allowedBranchIds: UUID[];
  allowedStationTypes: KitchenStationType[];
  permissions: PermissionCode[];
  isPlatformAdmin: boolean;
}