'use client';

import * as React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { MenuItem } from '@/data/menu';
import { formatDemoPrice } from '@/lib/format';

export interface CartLine {
  item: MenuItem;
  quantity: number;
}

export function CartDrawer({
  open,
  onClose,
  lines,
  onUpdateQty,
  onRemove,
  onClear,
}: {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemove: (itemId: string) => void;
  onClear: () => void;
}) {
  const [previewAcknowledged, setPreviewAcknowledged] = React.useState(false);

  React.useEffect(() => {
    if (!open) setPreviewAcknowledged(false);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const subtotal = lines.reduce((sum, l) => sum + l.item.demoPrice * l.quantity, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Demo Order Preview Cart"
      className="fixed inset-0 z-50 flex justify-end bg-[#33251E]/60 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-md flex-col justify-between bg-[#F8F5EF] p-6 text-[#33251E] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4D9C6] pb-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#C6A15B]" />
            <div>
              <h2 className="font-serif text-xl font-bold">Order Preview</h2>
              <p className="text-[11px] text-[#7A6655]">Frontend Storefront Demo Only</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Cart Drawer"
            className="rounded-xl border border-[#E4D9C6] bg-white p-2 text-[#33251E] hover:border-[#C6A15B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1">
          {lines.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-serif text-lg font-semibold text-[#33251E]">
                Your preview tray is empty
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#7A6655]">
                Select any dish from the menu to test interactive quantity and cart summary
                controls.
              </p>
            </div>
          ) : (
            lines.map(({ item, quantity }) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4D9C6] bg-white p-3.5"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-14 w-14 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif text-sm font-bold text-[#33251E]">
                    {item.name}
                  </p>
                  <p className="text-xs font-medium text-[#7A6655]">
                    {formatDemoPrice(item.demoPrice)} each (Demo)
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.id, -1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4D9C6] bg-[#F8F5EF] text-[#33251E]"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-5 text-center text-xs font-bold">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.id, 1)}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4D9C6] bg-[#F8F5EF] text-[#33251E]"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <span className="text-xs font-bold text-[#33251E]">
                    {formatDemoPrice(item.demoPrice * quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="text-[#8C6D53] hover:text-[#B83A3A]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {lines.length > 0 && (
          <div className="space-y-3 border-t border-[#E4D9C6] pt-4">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Estimated Demo Subtotal</span>
              <span className="font-serif text-lg">{formatDemoPrice(subtotal)}</span>
            </div>

            <p className="rounded-xl border border-[#DFD2BC] bg-[#EFE8DB] px-3 py-2 text-[11px] leading-relaxed text-[#4F3E33]">
              <strong>Storefront Preview Notice:</strong> This cart demonstrates frontend
              interaction only. No live order is transmitted or billed.
            </p>

            {previewAcknowledged && (
              <div className="rounded-xl border border-[#C6A15B] bg-white px-3.5 py-2.5 text-xs text-[#33251E]">
                Demo summary verified ({lines.reduce((s, l) => s + l.quantity, 0)} items). No
                order was sent to a restaurant.
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClear}
                className="rounded-xl border border-[#DFD2BC] bg-white px-4 py-3 text-xs font-semibold text-[#4F3E33] hover:border-[#33251E]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setPreviewAcknowledged(true)}
                className="flex-1 rounded-xl bg-[#33251E] py-3 text-xs font-semibold text-white transition-colors hover:bg-[#47342B]"
              >
                Preview Order Summary
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}