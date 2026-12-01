'use client';

import * as React from 'react';
import { Check, Plus, ShoppingBag } from 'lucide-react';
import type { MenuCategory, MenuItem } from '@/data/menu';
import { formatDemoPrice } from '@/lib/format';

export function ExploreMenuSection({
  categories,
  items,
  selectedCategory,
  onSelectCategory,
  onAddToCart,
  cartCount,
  onOpenCart,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  selectedCategory: MenuCategory;
  onSelectCategory: (cat: MenuCategory) => void;
  onAddToCart: (item: MenuItem) => void;
  cartCount: number;
  onOpenCart: () => void;
}) {
  const [recentlyAddedId, setRecentlyAddedId] = React.useState<string | null>(null);

  const visibleItems = React.useMemo(() => {
    if (selectedCategory === 'All') return items;
    return items.filter((item) => item.category === selectedCategory);
  }, [items, selectedCategory]);

  function handleAdd(item: MenuItem) {
    onAddToCart(item);
    setRecentlyAddedId(item.id);
    window.setTimeout(() => {
      setRecentlyAddedId((curr) => (curr === item.id ? null : curr));
    }, 900);
  }

  return (
    <section id="menu" className="border-t border-[#E4D9C6] bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
              Explore
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-bold text-[#33251E] sm:text-4xl">
              Explore the Menu
            </h2>
            <p className="mt-1 text-xs text-[#6E5C4E] sm:text-sm">
              Live menu catalog synced directly from our kitchen.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2BC] bg-[#F8F5EF] px-4 py-2.5 text-xs font-semibold text-[#33251E] hover:border-[#C6A15B]"
          >
            <ShoppingBag className="h-4 w-4 text-[#C6A15B]" />
            <span>View Preview Tray ({cartCount})</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Menu Categories"
          className="mt-8 flex items-center gap-2.5 overflow-x-auto pb-2"
        >
          {categories.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(category)}
                className={`shrink-0 rounded-full border px-5 py-2.5 text-xs font-semibold transition-all ${
                  active
                    ? 'border-[#33251E] bg-[#33251E] text-[#F8F5EF] shadow-xs'
                    : 'border-[#E4D9C6] bg-[#F8F5EF] text-[#4F3E33] hover:border-[#C6A15B]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => {
            const isAdded = recentlyAddedId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E4D9C6] bg-[#F8F5EF]/65 transition-colors hover:border-[#C6A15B]"
              >
                <div>
                  <div className="relative h-44 overflow-hidden bg-[#EFE8DB]">
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = '/images/dishes/grilled-steak.svg';
                      }}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#33251E]">
                      {item.category}
                    </span>
                  </div>

                  <div className="p-5 pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-serif text-lg font-bold text-[#33251E]">{item.name}</h3>
                      <span className="shrink-0 font-serif text-base font-bold text-[#33251E]">
                        {formatDemoPrice(item.demoPrice)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#6E5C4E]">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#E4D9C6]/80 px-5 py-3.5">
                  <span className="text-[11px] font-medium text-[#7A6655]">
                    {item.dietary} • {item.prepMinutes}m
                  </span>

                  <button
                    type="button"
                    onClick={() => handleAdd(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#33251E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#49362C]"
                  >
                    {isAdded ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#C6A15B]" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
                        <span>Add to Cart</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}