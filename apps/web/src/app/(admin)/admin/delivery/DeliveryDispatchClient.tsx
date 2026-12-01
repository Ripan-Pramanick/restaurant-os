'use client';

import * as React from 'react';
import { Bike, CheckCircle2, MapPin, Navigation, Package } from 'lucide-react';
import type { DeliveryReportMetrics } from '@restaurant-os/business-logic';
import { formatINR, type Paise, type UUID } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { advanceDeliveryStatusAction, assignDeliveryPartnerAction } from './actions';

export function DeliveryDispatchClient({
  deliveries,
  riders,
  metrics,
}: {
  deliveries: Array<{
    id: UUID;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    addressText: string;
    status: string;
    deliveryFeePaise: Paise;
    orderTotalPaise: Paise;
    isCod: boolean;
    codCollectedPaise: Paise;
    assignedPartnerLabel: string | null;
  }>;
  riders: Array<{ id: UUID; label: string }>;
  metrics: DeliveryReportMetrics;
}) {
  const [selectedRiderId, setSelectedRiderId] = React.useState<UUID>(riders[0]?.id ?? '');
  const [externalPartner, setExternalPartner] = React.useState('');
  const [busyId, setBusyId] = React.useState<UUID | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleAssign(deliveryOrderId: UUID) {
    setBusyId(deliveryOrderId);
    setErrorMsg(null);
    const ext = externalPartner.trim();
    const res = await assignDeliveryPartnerAction({
      deliveryOrderId,
      ...(ext ? { externalPartnerName: ext } : selectedRiderId ? { riderStaffId: selectedRiderId } : {}),
    });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Failed to assign partner');
  }

  async function handleAdvance(
    deliveryOrderId: UUID,
    nextStatus: 'picked_up' | 'out_for_delivery' | 'delivered',
    orderTotalPaise: Paise
  ) {
    setBusyId(deliveryOrderId);
    setErrorMsg(null);
    const res = await advanceDeliveryStatusAction({
      deliveryOrderId,
      nextStatus,
      codCollectedRupees: nextStatus === 'delivered' ? orderTotalPaise / 100 : 0,
    });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Failed to update dispatch');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Last-Mile Dispatch & COD Reconciliation</StatusBadge>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            Delivery Dispatch & Rider Tracking
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <SurfaceCard surface="obsidian" className="px-4 py-3">
            <p className="text-[11px] uppercase text-stone">Active In-Transit</p>
            <p className="font-display text-xl font-bold text-gold">
              {metrics.activeInTransitCount}
            </p>
          </SurfaceCard>
          <SurfaceCard surface="obsidian" className="px-4 py-3">
            <p className="text-[11px] uppercase text-stone">Delivered</p>
            <p className="font-display text-xl font-bold text-[#49B684]">
              {metrics.deliveredCount}
            </p>
          </SurfaceCard>
          <SurfaceCard surface="obsidian" className="px-4 py-3">
            <p className="text-[11px] uppercase text-stone">COD Collected</p>
            <p className="font-display text-xl font-bold text-white">
              {formatINR(metrics.totalCodCollectedPaise)}
            </p>
          </SurfaceCard>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      {/* Default Dispatch Rider / 3PL Selector */}
      <SurfaceCard surface="obsidian" className="grid gap-3 text-xs sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-stone-light">In-House Fleet Rider</label>
          <select
            value={selectedRiderId}
            onChange={(e) => setSelectedRiderId(e.target.value as UUID)}
            className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          >
            <option value="">-- Select Staff Rider --</option>
            {riders.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-stone-light">
            Or External Partner (Shadowfax / Porter / Dunzo)
          </label>
          <input
            type="text"
            value={externalPartner}
            onChange={(e) => setExternalPartner(e.target.value)}
            placeholder="External Partner Name (overrides staff selector)"
            className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />
        </div>
      </SurfaceCard>

      {/* Delivery Orders Queue */}
      <div className="grid gap-4 md:grid-cols-2">
        {deliveries.map((d) => (
          <SurfaceCard key={d.id} surface="obsidian" className="flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-gold">{d.orderNumber}</span>
                <div className="flex items-center gap-2">
                  {d.isCod && <StatusBadge tone="amber">COD</StatusBadge>}
                  <StatusBadge tone={d.status === 'delivered' ? 'emerald' : 'gold'}>
                    {d.status.replace(/_/g, ' ').toUpperCase()}
                  </StatusBadge>
                </div>
              </div>

              <div>
                <p className="font-semibold text-white">
                  {d.customerName} • <span className="text-stone-light">{d.customerPhone}</span>
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-stone-light">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                  <span>{d.addressText}</span>
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-obsidian-border pt-2 text-xs">
                <span className="text-stone-light">
                  Partner: <strong className="text-white">{d.assignedPartnerLabel ?? 'Unassigned'}</strong>
                </span>
                <span className="font-semibold text-gold">
                  Total: {formatINR(d.orderTotalPaise)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              {d.status === 'pending_assignment' && (
                <Button
                  type="button"
                  size="sm"
                  variant="gold"
                  isLoading={busyId === d.id}
                  className="w-full"
                  onClick={() => handleAssign(d.id)}
                >
                  <Bike className="h-3.5 w-3.5" />
                  <span>Assign Rider</span>
                </Button>
              )}

              {d.status === 'assigned' && (
                <Button
                  type="button"
                  size="sm"
                  variant="gold"
                  isLoading={busyId === d.id}
                  className="w-full"
                  onClick={() => handleAdvance(d.id, 'picked_up', d.orderTotalPaise)}
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>Mark Picked Up</span>
                </Button>
              )}

              {d.status === 'picked_up' && (
                <Button
                  type="button"
                  size="sm"
                  variant="gold"
                  isLoading={busyId === d.id}
                  className="w-full"
                  onClick={() => handleAdvance(d.id, 'out_for_delivery', d.orderTotalPaise)}
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>Out for Delivery</span>
                </Button>
              )}

              {d.status === 'out_for_delivery' && (
                <Button
                  type="button"
                  size="sm"
                  variant="gold"
                  isLoading={busyId === d.id}
                  className="w-full bg-[#2E7D5B] text-white"
                  onClick={() => handleAdvance(d.id, 'delivered', d.orderTotalPaise)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {d.isCod ? `Delivered & Collect ${formatINR(d.orderTotalPaise)}` : 'Mark Delivered'}
                  </span>
                </Button>
              )}
            </div>
          </SurfaceCard>
        ))}
      </div>
    </div>
  );
}