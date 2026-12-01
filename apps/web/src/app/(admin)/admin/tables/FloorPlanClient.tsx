'use client';

import * as React from 'react';
import { QrCode, RefreshCw, Plus, Download, Users } from 'lucide-react';
import type { TableWithQrView } from '@restaurant-os/business-logic';
import type { UUID } from '@restaurant-os/types';
import { Button, EmptyState, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { createTableAction, rotateTableQrAction } from '../actions';

interface ActiveQrModal {
  tableNumber: string;
  floorZone: string;
  qrUrl: string;
  qrSvg: string;
}

export function FloorPlanClient({
  branchId,
  restaurantName,
  initialTables,
}: {
  branchId: UUID;
  restaurantName: string;
  initialTables: TableWithQrView[];
}) {
  const [floorZone, setFloorZone] = React.useState('Main Dining');
  const [tableNumber, setTableNumber] = React.useState('');
  const [capacity, setCapacity] = React.useState(4);
  const [shape, setShape] = React.useState<'circle' | 'rectangle' | 'square'>('rectangle');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [rotatingId, setRotatingId] = React.useState<UUID | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [qrModal, setQrModal] = React.useState<ActiveQrModal | null>(null);

  async function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    const res = await createTableAction({
      branchId,
      floorZone,
      tableNumber: tableNumber.trim(),
      capacity,
      shape,
    });

    setIsSubmitting(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Could not create table');
      return;
    }

    setQrModal({
      tableNumber: tableNumber.trim(),
      floorZone,
      qrUrl: res.data.qrUrl,
      qrSvg: res.data.qrSvg,
    });
    setTableNumber('');
  }

  async function handleRotateQr(table: TableWithQrView) {
    setErrorMsg(null);
    setRotatingId(table.id);

    const res = await rotateTableQrAction({
      branchId,
      tableId: table.id,
    });

    setRotatingId(null);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Failed to rotate QR token');
      return;
    }

    setQrModal({
      tableNumber: table.tableNumber,
      floorZone: table.floorZone,
      qrUrl: res.data.qrUrl,
      qrSvg: res.data.qrSvg,
    });
  }

  function downloadSvgCard(modal: ActiveQrModal) {
    const blob = new Blob([modal.qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${restaurantName.toLowerCase().replace(/\s+/g, '-')}-table-${modal.tableNumber}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Cryptographic Table Identity</StatusBadge>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            Floor Plan & Table QR Codes
          </h2>
          <p className="text-sm text-stone-light">
            Each table is bound to an HMAC-SHA256 signed QR token. Rotating a token immediately invalidates the old physical card.
          </p>
        </div>
      </div>

      <SurfaceCard surface="obsidian">
        <form onSubmit={handleCreateTable} className="grid gap-4 sm:grid-cols-5 sm:items-end">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-stone-light">Floor Zone</label>
            <input
              type="text"
              required
              value={floorZone}
              onChange={(e) => setFloorZone(e.target.value)}
              placeholder="Main Dining"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-stone-light">Table Number</label>
            <input
              type="text"
              required
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="T-01"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-stone-light">Seats</label>
            <input
              type="number"
              min={1}
              max={40}
              required
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-stone-light">Shape</label>
            <select
              value={shape}
              onChange={(e) => setShape(e.target.value as 'circle' | 'rectangle' | 'square')}
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
            >
              <option value="rectangle">Rectangle</option>
              <option value="circle">Round</option>
              <option value="square">Square</option>
            </select>
          </div>

          <Button type="submit" variant="gold" isLoading={isSubmitting} className="w-full">
            <Plus className="h-4 w-4" />
            <span>Add Table & QR</span>
          </Button>
        </form>

        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-[#E86B6B]" role="alert">
            {errorMsg}
          </p>
        )}
      </SurfaceCard>

      {initialTables.length === 0 ? (
        <EmptyState
          icon={<QrCode className="h-6 w-6" />}
          title="No tables configured for this branch"
          description="Create your first dining table above to generate a signed customer QR ordering token."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {initialTables.map((table) => (
            <SurfaceCard key={table.id} surface="obsidian" className="flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-stone">{table.floorZone}</span>
                  <StatusBadge tone={table.status === 'available' ? 'emerald' : 'amber'}>
                    {table.status.replace('_', ' ')}
                  </StatusBadge>
                </div>

                <div>
                  <h3 className="font-display text-2xl font-semibold text-white">
                    {table.tableNumber}
                  </h3>
                  <div className="mt-1 flex items-center gap-2 text-xs text-stone-light">
                    <Users className="h-3.5 w-3.5 text-gold" />
                    <span>{table.capacity} Guests • {table.shape}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-obsidian-border bg-obsidian px-3 py-2 text-xs">
                  <span className="text-stone">Active Token: </span>
                  <span className="font-mono text-gold">{table.qrHint ?? 'Unassigned'}</span>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={rotatingId === table.id}
                onClick={() => handleRotateQr(table)}
                className="w-full"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Rotate & View QR</span>
              </Button>
            </SurfaceCard>
          ))}
        </div>
      )}

      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <SurfaceCard surface="ivory" className="w-full max-w-md space-y-5 text-center shadow-2xl">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-stone">
                {restaurantName} • {qrModal.floorZone}
              </p>
              <h3 className="font-display text-2xl font-bold text-obsidian">
                Table {qrModal.tableNumber}
              </h3>
              <p className="text-xs text-stone">Scan to browse menu, order & request service</p>
            </div>

            <div
              className="mx-auto flex w-fit items-center justify-center rounded-2xl border border-ivory-border bg-ivory p-4"
              dangerouslySetInnerHTML={{ __html: qrModal.qrSvg }}
            />

            <p className="break-all rounded-lg bg-white px-3 py-2 font-mono text-[11px] text-stone">
              {qrModal.qrUrl}
            </p>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="obsidian"
                className="flex-1"
                onClick={() => downloadSvgCard(qrModal)}
              >
                <Download className="h-4 w-4" />
                <span>Download SVG</span>
              </Button>
              <Button
                type="button"
                variant="ivory"
                className="flex-1"
                onClick={() => setQrModal(null)}
              >
                Close
              </Button>
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
}