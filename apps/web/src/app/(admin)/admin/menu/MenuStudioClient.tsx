'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  Flame,
  ImagePlus,
  Link2,
  Plus,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { MenuCatalogItem } from '@restaurant-os/business-logic';
import {
  formatINR,
  type DietaryType,
  type KitchenStationType,
  type UUID,
} from '@restaurant-os/types';
import { Button, EmptyState, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import {
  createCategoryAction,
  createMenuItemAction,
  toggleDishAvailabilityAction,
  updateDishImageAction,
} from '../actions';

const STATION_LABELS: Record<KitchenStationType, string> = {
  hot_kitchen: 'Hot Kitchen',
  chinese: 'Wok & Chinese',
  tandoor: 'Tandoor & Grill',
  beverage: 'Beverage',
  dessert: 'Dessert',
  bakery: 'Bakery',
  bar: 'Bar',
};

export type MenuCatalogItemWithImage = MenuCatalogItem & {
  imageUrl?: string | null;
};

function DishImagePreview({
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

  if (!src || broken) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-stone">
        <UtensilsCrossed className="h-6 w-6 opacity-50" />
        <span className="text-[11px]">{broken ? 'Image link unavailable' : 'No dish photo set'}</span>
      </div>
    );
  }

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

export function MenuStudioClient({
  initialCategories,
  initialItems,
}: {
  initialCategories: Array<{ id: UUID; nameEn: string; nameBn: string | null; nameHi: string | null }>;
  initialItems: MenuCatalogItemWithImage[];
}) {
  const router = useRouter();

  const [catNameEn, setCatNameEn] = React.useState('');
  const [catNameBn, setCatNameBn] = React.useState('');
  const [catNameHi, setCatNameHi] = React.useState('');
  const [creatingCat, setCreatingCat] = React.useState(false);

  const [categoryId, setCategoryId] = React.useState<UUID>(initialCategories[0]?.id ?? '');
  const [activeFilterCategoryId, setActiveFilterCategoryId] = React.useState<UUID | 'all'>('all');
  const [nameEn, setNameEn] = React.useState('');
  const [nameBn, setNameBn] = React.useState('');
  const [nameHi, setNameHi] = React.useState('');
  const [descriptionEn, setDescriptionEn] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');
  const [previewBroken, setPreviewBroken] = React.useState(false);
  const [dietaryType, setDietaryType] = React.useState<DietaryType>('veg');
  const [kitchenStation, setKitchenStation] = React.useState<KitchenStationType>('hot_kitchen');
  const [priceRupees, setPriceRupees] = React.useState('349');
  const [creatingDish, setCreatingDish] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Inline image editor for existing menu items
  const [editingImageItemId, setEditingImageItemId] = React.useState<UUID | null>(null);
  const [editingImageUrl, setEditingImageUrl] = React.useState('');
  const [savingImage, setSavingImage] = React.useState(false);

  React.useEffect(() => {
    if (!categoryId && initialCategories.length > 0 && initialCategories[0]) {
      setCategoryId(initialCategories[0].id);
    }
  }, [categoryId, initialCategories]);

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setCreatingCat(true);

    const bn = catNameBn.trim();
    const hi = catNameHi.trim();

    const res = await createCategoryAction({
      nameEn: catNameEn.trim(),
      ...(bn ? { nameBn: bn } : {}),
      ...(hi ? { nameHi: hi } : {}),
    });

    setCreatingCat(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Failed to add category');
      return;
    }

    setCategoryId(res.data.categoryId);
    setCatNameEn('');
    setCatNameBn('');
    setCatNameHi('');
    setSuccessMsg('New menu category added.');
    router.refresh();
  }

  async function handleCreateDish(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!categoryId) {
      setErrorMsg('Create or select a menu category first.');
      return;
    }

    const bn = nameBn.trim();
    const hi = nameHi.trim();
    const desc = descriptionEn.trim();
    const img = imageUrl.trim();

    setCreatingDish(true);
    const res = await createMenuItemAction({
      categoryId,
      nameEn: nameEn.trim(),
      ...(bn ? { nameBn: bn } : {}),
      ...(hi ? { nameHi: hi } : {}),
      ...(desc ? { descriptionEn: desc } : {}),
      ...(img ? { imageUrl: img } : {}),
      dietaryType,
      spiceLevel: 1,
      priceRupees: Number(priceRupees),
      taxRateBps: 500,
      kitchenStation,
      prepTimeMinutes: 15,
      isFeatured: false,
      variants: [],
      modifierGroups: [],
    });

    if (!res.ok) {
      setCreatingDish(false);
      setErrorMsg(res.error ?? 'Failed to create dish');
      return;
    }

    // Ensure image_url is persisted even if createMenuItemAction returns itemId/id separately
    if (img && res.data && typeof res.data === 'object') {
      const payload = res.data as { itemId?: UUID; id?: UUID };
      const createdId = payload.itemId ?? payload.id;
      if (createdId) {
        await updateDishImageAction(createdId, img);
      }
    }

    setCreatingDish(false);
    setNameEn('');
    setNameBn('');
    setNameHi('');
    setDescriptionEn('');
    setImageUrl('');
    setPreviewBroken(false);
    setSuccessMsg('Dish published to live menu!');
    router.refresh();
  }

  async function handleSaveItemImage(itemId: UUID) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingImage(true);
    const res = await updateDishImageAction(itemId, editingImageUrl.trim() || null);
    setSavingImage(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to update dish image');
      return;
    }

    setEditingImageItemId(null);
    setEditingImageUrl('');
    setSuccessMsg('Dish photo updated.');
    router.refresh();
  }

  async function handleToggleAvailability(item: MenuCatalogItemWithImage) {
    setErrorMsg(null);
    await toggleDishAvailabilityAction(item.id, !item.isAvailable);
    router.refresh();
  }

  const visibleItems = React.useMemo(() => {
    if (activeFilterCategoryId === 'all') return initialItems;
    return initialItems.filter((item) => item.categoryId === activeFilterCategoryId);
  }, [initialItems, activeFilterCategoryId]);

  return (
    <div className="space-y-8">
      <div>
        <StatusBadge tone="gold">Multilingual Culinary Catalog</StatusBadge>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
          Menu, Pricing & Station Routing Studio
        </h2>
        <p className="text-sm text-stone-light">
          Configure dishes in English, Bengali, and Hindi, attach browser image URLs, route each item to its kitchen station, and toggle live 86 availability.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#2E7D5B] bg-[#2E7D5B]/15 px-4 py-3 text-xs text-[#7CE0B5]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <SurfaceCard surface="obsidian" className="space-y-4">
          <h3 className="font-display text-base font-semibold text-gold">1. Add Menu Category</h3>
          <form onSubmit={handleCreateCategory} className="space-y-3">
            <input
              type="text"
              required
              value={catNameEn}
              onChange={(e) => setCatNameEn(e.target.value)}
              placeholder="Category (English) e.g. Tandoor Starters"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
            <input
              type="text"
              value={catNameBn}
              onChange={(e) => setCatNameBn(e.target.value)}
              placeholder="Category (Bengali — Optional)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
            <input
              type="text"
              value={catNameHi}
              onChange={(e) => setCatNameHi(e.target.value)}
              placeholder="Category (Hindi — Optional)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
            <Button type="submit" variant="outline" size="sm" isLoading={creatingCat} className="w-full">
              <Plus className="h-4 w-4" />
              <span>Save Category</span>
            </Button>
          </form>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-4 lg:col-span-2">
          <h3 className="font-display text-base font-semibold text-gold">2. Add Dish to Menu</h3>
          <form onSubmit={handleCreateDish} className="grid gap-3 sm:grid-cols-2">
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            >
              <option value="" disabled>
                Select Category
              </option>
              {initialCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameEn}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="Dish Name (English)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />

            <input
              type="text"
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
              placeholder="Dish Name (বাংলা)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />

            <input
              type="text"
              value={nameHi}
              onChange={(e) => setNameHi(e.target.value)}
              placeholder="Dish Name (हिन्दी)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />

            <select
              value={dietaryType}
              onChange={(e) => setDietaryType(e.target.value as DietaryType)}
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            >
              <option value="veg">Pure Veg</option>
              <option value="non_veg">Non-Veg</option>
              <option value="vegan">Vegan</option>
              <option value="egg">Contains Egg</option>
            </select>

            <select
              value={kitchenStation}
              onChange={(e) => setKitchenStation(e.target.value as KitchenStationType)}
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            >
              {Object.entries(STATION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  Station: {label}
                </option>
              ))}
            </select>

            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
              placeholder="Price in INR (e.g. 349)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />

            <input
              type="text"
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              placeholder="Short culinary description"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />

            {/* Browser Image URL Input + Live Preview */}
            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => {
                      setImageUrl(e.target.value);
                      setPreviewBroken(false);
                    }}
                    placeholder="Paste Dish Image URL from browser (Right-click image → Copy image address)"
                    className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian pl-10 pr-3.5 text-sm text-white placeholder:text-stone focus:border-gold focus:outline-none"
                  />
                </div>
                {imageUrl.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setPreviewBroken(false);
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-obsidian-border bg-obsidian text-stone-light hover:text-white"
                    title="Clear image URL"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {imageUrl.trim() && (
                <div className="flex items-center gap-3 rounded-xl border border-obsidian-border bg-obsidian p-2.5">
                  {!previewBroken ? (
                    <img
                      src={imageUrl.trim()}
                      alt="Dish preview"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewBroken(true)}
                      className="h-14 w-20 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-obsidian-elevated text-[10px] text-[#FF8A8A]">
                      Invalid URL
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-white">
                      {previewBroken
                        ? 'Image could not be loaded — try copying direct image address'
                        : 'Live Dish Photo Preview'}
                    </p>
                    <p className="truncate text-[11px] text-stone-light">{imageUrl.trim()}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <Button type="submit" variant="gold" isLoading={creatingDish} className="w-full">
                <Plus className="h-4 w-4" />
                <span>Publish Dish to Live Menu</span>
              </Button>
            </div>
          </form>
        </SurfaceCard>
      </div>

      {/* Category Filter Pills */}
      {initialCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveFilterCategoryId('all')}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeFilterCategoryId === 'all'
                ? 'bg-gold text-obsidian'
                : 'border border-obsidian-border bg-obsidian-elevated text-stone-light hover:text-white'
            }`}
          >
            All Dishes ({initialItems.length})
          </button>
          {initialCategories.map((cat) => {
            const count = initialItems.filter((it) => it.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveFilterCategoryId(cat.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeFilterCategoryId === cat.id
                    ? 'bg-gold text-obsidian'
                    : 'border border-obsidian-border bg-obsidian-elevated text-stone-light hover:text-white'
                }`}
              >
                {cat.nameEn} ({count})
              </button>
            );
          })}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" />}
          title="No dishes found in this view"
          description="Add a category and publish your first dish above to populate the Customer QR Menu and POS terminal."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => {
            const isEditingThisImage = editingImageItemId === item.id;

            return (
              <SurfaceCard
                key={item.id}
                surface="obsidian"
                className="flex flex-col justify-between overflow-hidden p-0"
              >
                <div>
                  {/* Dish Image Header */}
                  <div className="relative h-40 w-full bg-obsidian">
                    <DishImagePreview
                      src={item.imageUrl}
                      alt={item.nameEn}
                      className="h-full w-full object-cover"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingThisImage) {
                          setEditingImageItemId(null);
                        } else {
                          setEditingImageItemId(item.id);
                          setEditingImageUrl(item.imageUrl ?? '');
                        }
                      }}
                      className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-obsidian/85 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors hover:border-gold hover:text-gold"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-gold" />
                      <span>{item.imageUrl ? 'Change Photo' : 'Add Photo'}</span>
                    </button>
                  </div>

                  {/* Inline Image URL Editor */}
                  {isEditingThisImage && (
                    <div className="border-b border-obsidian-border bg-obsidian p-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingImageUrl}
                          onChange={(e) => setEditingImageUrl(e.target.value)}
                          placeholder="Paste browser image URL or /images/menu/..."
                          className="h-8 min-w-0 flex-1 rounded-lg border border-obsidian-border bg-obsidian-elevated px-2.5 text-xs text-white focus:border-gold focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingImage}
                          onClick={() => handleSaveItemImage(item.id)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold text-obsidian hover:opacity-90 disabled:opacity-50"
                          title="Save image"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={savingImage}
                          onClick={() => setEditingImageItemId(null)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-obsidian-border text-stone-light hover:text-white"
                          title="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 p-5 pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        tone={
                          item.dietaryType === 'veg' || item.dietaryType === 'vegan'
                            ? 'emerald'
                            : 'crimson'
                        }
                      >
                        {item.dietaryType.replace('_', ' ').toUpperCase()}
                      </StatusBadge>
                      <span className="flex items-center gap-1 text-xs text-stone-light">
                        <Flame className="h-3.5 w-3.5 text-gold" />
                        {STATION_LABELS[item.kitchenStation]}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs text-stone">{item.categoryNameEn}</p>
                      <h4 className="font-display text-lg font-semibold text-white">
                        {item.nameEn}
                      </h4>
                      {(item.nameBn || item.nameHi) && (
                        <p className="text-xs text-stone-light">
                          {[item.nameBn, item.nameHi].filter(Boolean).join(' • ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-obsidian-border px-5 py-3">
                  <span className="font-display text-lg font-semibold text-gold">
                    {formatINR(item.basePricePaise)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={item.isAvailable ? 'outline' : 'danger'}
                    onClick={() => handleToggleAvailability(item)}
                  >
                    {item.isAvailable ? 'In Stock' : '86 / Sold Out'}
                  </Button>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}
    </div>
  );
}