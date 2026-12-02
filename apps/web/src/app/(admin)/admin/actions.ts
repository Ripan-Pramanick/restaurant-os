'use server';

import { revalidatePath } from 'next/cache';
import {
  assignStaffMember,
  createMenuCategory,
  createMenuItemWithOptions,
  createRestaurantBranch,
  createTableWithInitialQr,
  rotateTableQrCode,
  toggleMenuItemAvailability,
} from '@restaurant-os/business-logic';
import { rupeesToPaise } from '@restaurant-os/types';
import type {
  DietaryType,
  KitchenStationType,
  UUID,
} from '@restaurant-os/types';
import { getServerSupabaseAndContext } from '@/lib/server-context';

export interface ActionResponse<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

function getWebBaseUrl(): string {
  return process.env.NEXT_PUBLIC_WEB_APP_URL ?? 'http://localhost:3000';
}

export async function createTableAction(input: {
  branchId: UUID;
  floorZone: string;
  tableNumber: string;
  displayName?: string;
  capacity: number;
  shape: 'circle' | 'rectangle' | 'square';
}): Promise<ActionResponse<{ tableId: UUID; qrUrl: string; qrSvg: string }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const result = await createTableWithInitialQr(
      supabase,
      ctx,
      {
        tenantId: ctx.tenantId,
        branchId: input.branchId,
        floorZone: input.floorZone,
        tableNumber: input.tableNumber,
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        capacity: input.capacity,
        shape: input.shape,
        posX: 0,
        posY: 0,
      },
      getWebBaseUrl()
    );

    revalidatePath('/admin/tables');
    return {
      ok: true,
      data: {
        tableId: result.tableId,
        qrUrl: result.qrUrl,
        qrSvg: result.qrSvg,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create table' };
  }
}

export async function rotateTableQrAction(input: {
  branchId: UUID;
  tableId: UUID;
}): Promise<ActionResponse<{ qrUrl: string; qrSvg: string; tokenHint: string }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const result = await rotateTableQrCode(
      supabase,
      ctx,
      {
        tenantId: ctx.tenantId,
        branchId: input.branchId,
        tableId: input.tableId,
      },
      getWebBaseUrl()
    );

    revalidatePath('/admin/tables');
    return {
      ok: true,
      data: {
        qrUrl: result.qrUrl,
        qrSvg: result.qrSvg,
        tokenHint: result.tokenHint,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to rotate QR token' };
  }
}

export async function createCategoryAction(input: {
  nameEn: string;
  nameBn?: string;
  nameHi?: string;
  imageUrl?: string;
}): Promise<ActionResponse<{ categoryId: UUID }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const result = await createMenuCategory(supabase, ctx, {
      tenantId: ctx.tenantId,
      nameEn: input.nameEn,
      ...(input.nameBn !== undefined ? { nameBn: input.nameBn } : {}),
      ...(input.nameHi !== undefined ? { nameHi: input.nameHi } : {}),
      sortOrder: 0,
    });

    if (input.imageUrl && result && typeof result === 'object') {
      const createdId =
        (result as { itemId?: string; id?: string }).itemId ?? (result as { id?: string }).id;
      if (createdId) {
        await supabase
          .from('menu_items')
          .update({ image_url: input.imageUrl })
          .eq('id', createdId)
          .eq('tenant_id', ctx.tenantId);
      }
    }
    revalidatePath('/admin/menu');
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create category' };
  }
}

export async function createMenuItemAction(input: {
  imageUrl?: string;
  categoryId: UUID;
  nameEn: string;
  nameBn?: string;
  nameHi?: string;
  descriptionEn?: string;
  dietaryType: DietaryType;
  spiceLevel: number;
  priceRupees: number;
  taxRateBps: number;
  kitchenStation: KitchenStationType;
  prepTimeMinutes: number;
  isFeatured: boolean;
  variants: Array<{ nameEn: string; priceRupees: number; isDefault: boolean }>;
  modifierGroups: Array<{
    nameEn: string;
    isRequired: boolean;
    maxSelections: number;
    options: Array<{ nameEn: string; priceDeltaRupees: number }>;
  }>;
}): Promise<ActionResponse<{ menuItemId: UUID }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const result = await createMenuItemWithOptions(supabase, ctx, {
      tenantId: ctx.tenantId,
      categoryId: input.categoryId,
      nameEn: input.nameEn,
      ...(input.nameBn !== undefined ? { nameBn: input.nameBn } : {}),
      ...(input.nameHi !== undefined ? { nameHi: input.nameHi } : {}),
      ...(input.descriptionEn !== undefined ? { descriptionEn: input.descriptionEn } : {}),
      dietaryType: input.dietaryType,
      spiceLevel: input.spiceLevel,
      basePricePaise: rupeesToPaise(input.priceRupees),
      taxRateBps: input.taxRateBps,
      kitchenStation: input.kitchenStation,
      prepTimeMinutes: input.prepTimeMinutes,
      isAvailable: true,
      isFeatured: input.isFeatured,
      variants: input.variants.map((v) => ({
        nameEn: v.nameEn,
        pricePaise: rupeesToPaise(v.priceRupees),
        isDefault: v.isDefault,
      })),
      modifierGroups: input.modifierGroups.map((g) => ({
        nameEn: g.nameEn,
        isRequired: g.isRequired,
        minSelections: g.isRequired ? 1 : 0,
        maxSelections: g.maxSelections,
        options: g.options.map((o) => ({
          nameEn: o.nameEn,
          priceDeltaPaise: rupeesToPaise(o.priceDeltaRupees),
        })),
      })),
    });

    revalidatePath('/admin/menu');
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create menu item' };
  }
}

export async function updateDishImageAction(
  menuItemId: UUID,
  imageUrl: string | null
): Promise<ActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const { error } = await supabase
      .from('menu_items')
      .update({ image_url: imageUrl })
      .eq('id', menuItemId)
      .eq('tenant_id', ctx.tenantId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath('/admin/menu');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to update dish image' };
  }
}

export async function toggleDishAvailabilityAction(
  menuItemId: UUID,
  isAvailable: boolean
): Promise<ActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    await toggleMenuItemAvailability(supabase, ctx, {
      tenantId: ctx.tenantId,
      menuItemId,
      isAvailable,
    });

    revalidatePath('/admin/menu');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to toggle availability' };
  }
}

export async function createBranchAction(input: {
  code: string;
  name: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  phone?: string;
}): Promise<ActionResponse<{ branchId: UUID }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const result = await createRestaurantBranch(supabase, ctx, {
      tenantId: ctx.tenantId,
      code: input.code,
      name: input.name,
      addressLine1: input.addressLine1,
      city: input.city,
      state: input.state,
      postalCode: input.postalCode,
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
    });

    revalidatePath('/admin/team');
    revalidatePath('/admin');
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create branch' };
  }
}

export async function assignStaffAction(input: {
  userId: UUID;
  roleId: UUID;
  primaryBranchId: UUID;
  allBranches: boolean;
  allowedStationTypes: KitchenStationType[];
  designation: string;
  employeeCode: string;
  monthlySalaryRupees: number;
}): Promise<ActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    await assignStaffMember(supabase, ctx, {
      tenantId: ctx.tenantId,
      userId: input.userId,
      roleId: input.roleId,
      allBranches: input.allBranches,
      allowedBranchIds: [input.primaryBranchId],
      allowedStationTypes: input.allowedStationTypes,
      designation: input.designation,
      employeeCode: input.employeeCode,
      primaryBranchId: input.primaryBranchId,
      monthlySalaryPaise: rupeesToPaise(input.monthlySalaryRupees),
    });

    revalidatePath('/admin/team');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to assign staff member' };
  }
}