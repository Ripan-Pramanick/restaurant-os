'use client';

import * as React from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Globe,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Utensils,
  X,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@restaurant-os/database';
import {
  CUSTOMER_UI_STRINGS,
  pickLocalizedText,
  type ActiveSessionOrderSummary,
  type CustomerMenuItem,
  type CustomerQrExperienceData,
} from '@restaurant-os/order-engine';
import {
  formatINR,
  toPaise,
  type OrderStatus,
  type SupportedLocale,
  type UUID,
} from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';

type CustomerMenuItemWithImage = CustomerMenuItem & {
  imageUrl?: string | null;
};

interface CartLine {
  key: string;
  menuItem: CustomerMenuItemWithImage;
  variantId?: UUID;
  variantLabel?: string;
  modifierOptionIds: UUID[];
  modifierLabels: string[];
  unitTotalPaise: number;
  quantity: number;
  specialInstructions: string;
}

function DishPhoto({
  src,
  alt,
  className,
}: {
  src: string | null | undefined;
  alt: string;
  className: string;
}) {
  const [broken, setBroken] = React.useState(false);

  React.useEffect(() => {
    setBroken(false);
  }, [src]);

  if (!src || broken) return null;

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={className}
    />
  );
}

export function CustomerQrOrderingApp({
  qrToken,
  initialData,
}: {
  qrToken: string;
  initialData: CustomerQrExperienceData;
}) {
  const [locale, setLocale] = React.useState<SupportedLocale>('en');
  const [selectedCategory, setSelectedCategory] = React.useState<UUID | 'all'>('all');
  const [dietFilter, setDietFilter] = React.useState<'all' | 'veg' | 'non_veg'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [isCartOpen, setIsCartOpen] = React.useState(false);
  const [customizingItem, setCustomizingItem] = React.useState<CustomerMenuItemWithImage | null>(
    null
  );
  const [selectedVariantId, setSelectedVariantId] = React.useState<UUID | undefined>(undefined);
  const [selectedModifierIds, setSelectedModifierIds] = React.useState<UUID[]>([]);
  const [itemNotes, setItemNotes] = React.useState('');

  const [paymentPreference, setPaymentPreference] = React.useState<
    'pay_later' | 'cash' | 'razorpay_online'
  >('pay_later');
  const [customerPhone, setCustomerPhone] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [bannerMessage, setBannerMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [sessionId, setSessionId] = React.useState<UUID | null>(initialData.activeSessionId);
  const [orders, setOrders] = React.useState<ActiveSessionOrderSummary[]>(
    initialData.sessionOrders
  );

  const t = CUSTOMER_UI_STRINGS[locale];

  // Subscribe to Supabase Realtime order status changes for the active table session
  React.useEffect(() => {
    if (!sessionId) return;
    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel(`table-session-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `table_session_id=eq.${sessionId}`,
        },
        (payload) => {
          const updated = payload.new as { id: UUID; status: OrderStatus };
          setOrders((prev) =>
            prev.map((o) => (o.id === updated.id ? { ...o, status: updated.status } : o))
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [sessionId]);

  const filteredItems = React.useMemo(() => {
    return (initialData.items as CustomerMenuItemWithImage[]).filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (dietFilter === 'veg' && item.dietaryType !== 'veg' && item.dietaryType !== 'vegan') {
        return false;
      }
      if (dietFilter === 'non_veg' && item.dietaryType !== 'non_veg' && item.dietaryType !== 'egg') {
        return false;
      }
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase();
        const combined = [item.nameEn, item.nameBn, item.nameHi, item.descriptionEn]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!combined.includes(q)) return false;
      }
      return true;
    });
  }, [initialData.items, selectedCategory, dietFilter, searchQuery]);

  function openItemSelector(item: CustomerMenuItemWithImage) {
    if (!item.isAvailable) return;
    if (item.variants.length === 0 && item.modifierGroups.length === 0) {
      addLineToCart(item, undefined, [], '');
      return;
    }
    const defaultVar = item.variants.find((v) => v.isDefault) ?? item.variants[0];
    setSelectedVariantId(defaultVar?.id);
    setSelectedModifierIds([]);
    setItemNotes('');
    setCustomizingItem(item);
  }

  function addLineToCart(
    item: CustomerMenuItemWithImage,
    variantId: UUID | undefined,
    modifierOptionIds: UUID[],
    specialInstructions: string
  ) {
    const variant = variantId ? item.variants.find((v) => v.id === variantId) : undefined;
    const base = variant ? variant.pricePaise : item.basePricePaise;

    let modDelta = 0;
    const modLabels: string[] = [];
    for (const group of item.modifierGroups) {
      for (const opt of group.options) {
        if (modifierOptionIds.includes(opt.id)) {
          modDelta += opt.priceDeltaPaise;
          modLabels.push(pickLocalizedText(opt, locale));
        }
      }
    }

    const sortedMods = [...modifierOptionIds].sort();
    const key = `${item.id}:${variantId ?? 'base'}:${sortedMods.join(',')}:${specialInstructions.trim()}`;

    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          key,
          menuItem: item,
          ...(variant ? { variantId: variant.id, variantLabel: pickLocalizedText(variant, locale) } : {}),
          modifierOptionIds: sortedMods,
          modifierLabels: modLabels,
          unitTotalPaise: base + modDelta,
          quantity: 1,
          specialInstructions: specialInstructions.trim(),
        },
      ];
    });
    setCustomizingItem(null);
  }

  function updateCartQuantity(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => (line.key === key ? { ...line, quantity: line.quantity + delta } : line))
        .filter((line) => line.quantity > 0)
    );
  }

  const cartItemCount = cart.reduce((acc, l) => acc + l.quantity, 0);
  const cartEstimatedSubtotalPaise = cart.reduce(
    (acc, l) => acc + l.unitTotalPaise * l.quantity,
    0
  );

  async function handleSubmitOrder() {
    if (cart.length === 0 || isSubmitting) return;
    setErrorMessage(null);
    setBannerMessage(null);
    setIsSubmitting(true);

    const idempotencyKey = `qr-${initialData.table.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;

    try {
      const response = await fetch('/api/qr/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          idempotencyKey,
          paymentPreference,
          ...(customerPhone.trim().length >= 8 ? { customerPhone: customerPhone.trim() } : {}),
          items: cart.map((line) => ({
            menuItemId: line.menuItem.id,
            ...(line.variantId ? { variantId: line.variantId } : {}),
            modifierOptionIds: line.modifierOptionIds,
            quantity: line.quantity,
            ...(line.specialInstructions ? { specialInstructions: line.specialInstructions } : {}),
          })),
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: {
          order_id: UUID;
          order_number: string;
          status: OrderStatus;
          payment_status: 'unpaid' | 'paid';
          total_paise: number;
          table_session_id: UUID;
        };
      };

      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(payload.error ?? 'Order could not be placed.');
        setIsSubmitting(false);
        return;
      }

      const created = payload.data;
      setSessionId(created.table_session_id);
      setOrders((prev) => [
        {
          id: created.order_id,
          orderNumber: created.order_number,
          status: created.status,
          paymentStatus: created.payment_status,
          totalPaise: toPaise(created.total_paise),
          placedAt: new Date().toISOString(),
          items: cart.map((c, idx) => ({
            id: `${created.order_id}-${idx}`,
            itemNameSnapshot: pickLocalizedText(c.menuItem, locale),
            variantNameSnapshot: c.variantLabel ?? null,
            quantity: c.quantity,
            lineTotalPaise: toPaise(c.unitTotalPaise * c.quantity),
            itemStatus: created.status,
          })),
        },
        ...prev,
      ]);

      setCart([]);
      setIsCartOpen(false);
      setBannerMessage(`Order ${created.order_number} sent directly to the kitchen.`);
    } catch {
      setErrorMessage('Network error while submitting order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleServiceRequest(
    requestType: 'call_waiter' | 'request_water' | 'extra_plate' | 'request_bill'
  ) {
    setErrorMessage(null);
    const res = await fetch('/api/qr/service-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrToken, requestType }),
    });
    const data = (await res.json()) as { ok: boolean; error?: string };
    if (data.ok) {
      setBannerMessage(`Staff notified for Table ${initialData.table.tableNumber}.`);
    } else {
      setErrorMessage(data.error ?? 'Could not send request.');
    }
  }

  return (
    <div className="min-h-screen bg-ivory pb-28 text-obsidian">
      {/* Top Luxury Hospitality Header */}
      <header className="sticky top-0 z-30 border-b border-ivory-border bg-ivory/95 px-4 py-3.5 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-stone">
              {initialData.branch.name}
            </p>
            <h1 className="font-display text-lg font-bold tracking-tight text-obsidian">
              {initialData.tenant.name}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switcher: EN / BN / HI */}
            <div className="flex items-center rounded-full border border-ivory-border bg-white p-0.5 text-xs">
              <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-stone" />
              {(['en', 'bn', 'hi'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLocale(lang)}
                  className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                    locale === lang
                      ? 'bg-obsidian text-gold'
                      : 'text-stone hover:text-obsidian'
                  }`}
                >
                  {lang === 'en' ? 'EN' : lang === 'bn' ? 'বাংলা' : 'हिन्दी'}
                </button>
              ))}
            </div>

            <span className="rounded-full bg-obsidian px-3 py-1.5 font-display text-xs font-semibold text-gold">
              {t.tableBadge} {initialData.table.tableNumber}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pt-4">
        {/* Feedback Banners */}
        {bannerMessage && (
          <div className="flex items-center justify-between rounded-2xl border border-[#2E7D5B]/30 bg-[#2E7D5B]/10 px-4 py-3 text-xs font-medium text-[#1F5C42]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {bannerMessage}
            </span>
            <button type="button" onClick={() => setBannerMessage(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="rounded-2xl border border-[#B83A3A]/30 bg-[#B83A3A]/10 px-4 py-3 text-xs font-medium text-[#962929]">
            {errorMessage}
          </div>
        )}

        {/* Quick Table Service Bar */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => handleServiceRequest('call_waiter')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-ivory-border bg-white py-2.5 text-[11px] font-medium text-obsidian transition-colors hover:border-gold"
          >
            <BellRing className="h-4 w-4 text-gold" />
            <span>{t.callWaiter}</span>
          </button>
          <button
            type="button"
            onClick={() => handleServiceRequest('request_water')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-ivory-border bg-white py-2.5 text-[11px] font-medium text-obsidian transition-colors hover:border-gold"
          >
            <Droplets className="h-4 w-4 text-gold" />
            <span>{t.requestWater}</span>
          </button>
          <button
            type="button"
            onClick={() => handleServiceRequest('extra_plate')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-ivory-border bg-white py-2.5 text-[11px] font-medium text-obsidian transition-colors hover:border-gold"
          >
            <Utensils className="h-4 w-4 text-gold" />
            <span>{t.extraPlate}</span>
          </button>
          <button
            type="button"
            onClick={() => handleServiceRequest('request_bill')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-ivory-border bg-white py-2.5 text-[11px] font-medium text-obsidian transition-colors hover:border-gold"
          >
            <Receipt className="h-4 w-4 text-gold" />
            <span>{t.requestBill}</span>
          </button>
        </div>

        {/* Live Order Tracking for Active Table Session */}
        {orders.length > 0 && (
          <SurfaceCard surface="white" className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-obsidian">
                {t.liveTrackingTitle}
              </h2>
              <StatusBadge tone="gold">{orders.length} Active</StatusBadge>
            </div>
            <div className="space-y-2.5">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl border border-ivory-border bg-ivory-card p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-obsidian">
                      {ord.orderNumber}
                    </span>
                    <StatusBadge
                      tone={
                        ord.status === 'ready' || ord.status === 'served'
                          ? 'emerald'
                          : ord.status === 'cancelled'
                            ? 'crimson'
                            : 'amber'
                      }
                    >
                      {t.orderStatuses[ord.status]}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-stone">
                    {ord.items
                      .map((i) => `${i.quantity}x ${i.itemNameSnapshot}`)
                      .join(' • ')}
                  </p>
                  <div className="mt-2 flex items-center justify-between border-t border-ivory-border pt-2 font-semibold text-obsidian">
                    <span>{ord.paymentStatus.toUpperCase()}</span>
                    <span>{formatINR(ord.totalPaise)}</span>
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>
        )}

        {/* Search & Dietary Filters */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="h-10 w-full rounded-2xl border border-ivory-border bg-white pl-10 pr-4 text-sm text-obsidian placeholder:text-stone focus:border-obsidian focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['all', 'veg', 'non_veg'] as const).map((df) => (
              <button
                key={df}
                type="button"
                onClick={() => setDietFilter(df)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  dietFilter === df
                    ? 'border-obsidian bg-obsidian text-white'
                    : 'border-ivory-border bg-white text-stone hover:text-obsidian'
                }`}
              >
                {df === 'all' ? t.allCategories : df === 'veg' ? t.vegOnly : t.nonVegOnly}
              </button>
            ))}
          </div>

          {/* Horizontal Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-gold text-obsidian'
                  : 'bg-white text-stone hover:text-obsidian'
              }`}
            >
              {t.allCategories}
            </button>
            {initialData.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-gold text-obsidian'
                    : 'bg-white text-stone hover:text-obsidian'
                }`}
              >
                {pickLocalizedText(cat, locale)}
              </button>
            ))}
          </div>
        </div>

        {/* Dish Grid */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {filteredItems.map((item) => {
            const localizedName = pickLocalizedText(item, locale);
            const isVeg = item.dietaryType === 'veg' || item.dietaryType === 'vegan';

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-ivory-border bg-white shadow-sm"
              >
                <div>
                  <DishPhoto
                    src={item.imageUrl}
                    alt={localizedName}
                    className="h-40 w-full object-cover"
                  />

                  <div className="space-y-2 p-4 pb-0">
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border ${
                          isVeg ? 'border-[#2E7D5B]' : 'border-[#B83A3A]'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isVeg ? 'bg-[#2E7D5B]' : 'bg-[#B83A3A]'
                          }`}
                        />
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-stone">
                        <Clock className="h-3 w-3" />
                        {item.prepTimeMinutes}m
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-base font-bold text-obsidian">
                        {localizedName}
                      </h3>
                      {item.descriptionEn && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone">
                          {item.descriptionEn}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-ivory-border px-4 py-3">
                  <div>
                    <p className="font-display text-base font-bold text-obsidian">
                      {formatINR(item.basePricePaise)}
                    </p>
                    {(item.variants.length > 0 || item.modifierGroups.length > 0) && (
                      <p className="text-[10px] text-stone">Customizable</p>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={item.isAvailable ? 'obsidian' : 'ivory'}
                    disabled={!item.isAvailable}
                    onClick={() => openItemSelector(item)}
                  >
                    {item.isAvailable ? (
                      <>
                        <Plus className="h-3.5 w-3.5 text-gold" />
                        <span>{t.addToOrder}</span>
                      </>
                    ) : (
                      <span>{t.soldOut}</span>
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Sticky Bottom Cart Trigger */}
      {cartItemCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ivory-border bg-ivory/95 p-4 backdrop-blur-sm">
          <div className="mx-auto max-w-2xl">
            <Button
              type="button"
              variant="obsidian"
              size="touch"
              className="w-full justify-between shadow-xl"
              onClick={() => setIsCartOpen(true)}
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-gold" />
                <span>
                  {cartItemCount} {cartItemCount === 1 ? 'Item' : 'Items'} • {t.viewCart}
                </span>
              </span>
              <span className="font-display font-bold text-gold">
                {formatINR(toPaise(cartEstimatedSubtotalPaise))}
              </span>
            </Button>
          </div>
        </div>
      )}

      {/* Variant & Modifier Customization Modal */}
      {customizingItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-ivory p-6 text-obsidian sm:rounded-3xl">
            <div className="flex items-start justify-between border-b border-ivory-border pb-4">
              <div>
                <h3 className="font-display text-xl font-bold">
                  {pickLocalizedText(customizingItem, locale)}
                </h3>
                <p className="text-xs text-stone">{customizingItem.descriptionEn}</p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                className="rounded-full bg-white p-1.5 text-stone"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <DishPhoto
              src={customizingItem.imageUrl}
              alt={pickLocalizedText(customizingItem, locale)}
              className="mt-4 h-44 w-full rounded-2xl object-cover"
            />

            <div className="my-5 space-y-5">
              {customizingItem.variants.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-stone">
                    Portion / Size
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {customizingItem.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs font-semibold ${
                          selectedVariantId === v.id
                            ? 'border-obsidian bg-obsidian text-white'
                            : 'border-ivory-border bg-white text-obsidian'
                        }`}
                      >
                        <span>{pickLocalizedText(v, locale)}</span>
                        <span className="text-gold">{formatINR(v.pricePaise)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {customizingItem.modifierGroups.map((group) => (
                <div key={group.id} className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-stone">
                    {pickLocalizedText(group, locale)}
                  </p>
                  <div className="space-y-1.5">
                    {group.options.map((opt) => {
                      const checked = selectedModifierIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setSelectedModifierIds((prev) =>
                              checked ? prev.filter((id) => id !== opt.id) : [...prev, opt.id]
                            )
                          }
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                            checked
                              ? 'border-obsidian bg-obsidian text-white'
                              : 'border-ivory-border bg-white text-obsidian'
                          }`}
                        >
                          <span>{pickLocalizedText(opt, locale)}</span>
                          <span className="font-semibold text-gold">
                            +{formatINR(opt.priceDeltaPaise)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div>
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder={t.specialInstructionsPlaceholder}
                  className="h-10 w-full rounded-xl border border-ivory-border bg-white px-3.5 text-xs text-obsidian focus:border-obsidian focus:outline-none"
                />
              </div>
            </div>

            <Button
              type="button"
              variant="obsidian"
              size="touch"
              className="w-full"
              onClick={() =>
                addLineToCart(
                  customizingItem,
                  selectedVariantId,
                  selectedModifierIds,
                  itemNotes
                )
              }
            >
              {t.customizeAndAdd}
            </Button>
          </div>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-ivory p-6 text-obsidian sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-ivory-border pb-4">
              <div>
                <h3 className="font-display text-xl font-bold">{t.yourOrder}</h3>
                <p className="text-xs text-stone">
                  {t.tableBadge} {initialData.table.tableNumber} • {initialData.branch.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="rounded-full bg-white p-1.5 text-stone"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 space-y-3">
              {cart.map((line) => (
                <div
                  key={line.key}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-ivory-border bg-white p-3.5"
                >
                  <DishPhoto
                    src={line.menuItem.imageUrl}
                    alt={pickLocalizedText(line.menuItem, locale)}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-bold">
                      {pickLocalizedText(line.menuItem, locale)}
                    </p>
                    {line.variantLabel && (
                      <p className="text-xs text-stone">{line.variantLabel}</p>
                    )}
                    {line.modifierLabels.length > 0 && (
                      <p className="text-[11px] text-stone">
                        + {line.modifierLabels.join(', ')}
                      </p>
                    )}
                    {line.specialInstructions && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#C9832B]">
                        <Flame className="h-3 w-3" />
                        {line.specialInstructions}
                      </p>
                    )}
                    <p className="mt-1 text-xs font-semibold text-obsidian">
                      {formatINR(toPaise(line.unitTotalPaise * line.quantity))}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-ivory-border bg-ivory px-2 py-1">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(line.key, -1)}
                      className="p-1 text-obsidian"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[1.25rem] text-center text-xs font-bold">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(line.key, 1)}
                      className="p-1 text-obsidian"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Loyalty Phone & Payment Preference */}
            <div className="space-y-3 border-t border-ivory-border pt-4">
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={t.loyaltyRewardLabel}
                className="h-10 w-full rounded-xl border border-ivory-border bg-white px-3.5 text-xs text-obsidian focus:border-obsidian focus:outline-none"
              />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPaymentPreference('pay_later')}
                  className={`rounded-xl border p-2.5 font-semibold ${
                    paymentPreference === 'pay_later'
                      ? 'border-obsidian bg-obsidian text-gold'
                      : 'border-ivory-border bg-white text-obsidian'
                  }`}
                >
                  {t.payLaterEndOfMeal}
                </button>
                {initialData.settings.allowCashOnQr && (
                  <button
                    type="button"
                    onClick={() => setPaymentPreference('cash')}
                    className={`rounded-xl border p-2.5 font-semibold ${
                      paymentPreference === 'cash'
                        ? 'border-obsidian bg-obsidian text-gold'
                        : 'border-ivory-border bg-white text-obsidian'
                    }`}
                  >
                    {t.payCashAtTable}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5">
              <Button
                type="button"
                variant="obsidian"
                size="touch"
                isLoading={isSubmitting}
                className="w-full"
                onClick={handleSubmitOrder}
              >
                {isSubmitting ? t.placingOrder : t.placeOrder}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}