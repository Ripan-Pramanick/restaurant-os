'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChefHat,
  Clock,
  Flame,
  Play,
  RefreshCw,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@restaurant-os/database';
import {
  computeTicketSlaSeverity,
  sortKdsTickets,
  type KdsTicketView,
} from '@restaurant-os/order-engine';
import type { KitchenStationType, TicketStatus, UUID } from '@restaurant-os/types';
import type { KdsStationFilter } from '@restaurant-os/validation';
import { Button, EmptyState, StatusBadge } from '@restaurant-os/ui';
import {
  advanceTicketItemStatusAction,
  advanceTicketStatusAction,
  refreshKitchenTicketsAction,
} from './actions';

const STATION_META: Record<KitchenStationType, { label: string; short: string }> = {
  hot_kitchen: { label: 'Hot Kitchen', short: 'HOT' },
  chinese: { label: 'Chinese & Wok', short: 'WOK' },
  tandoor: { label: 'Tandoor & Grill', short: 'TND' },
  beverage: { label: 'Beverage', short: 'BEV' },
  dessert: { label: 'Dessert', short: 'DST' },
  bakery: { label: 'Bakery', short: 'BKR' },
  bar: { label: 'Bar', short: 'BAR' },
};

function formatElapsedTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Plays a crisp dual-tone hospitality chime via Web Audio API when a new ticket arrives.
 */
function playNewOrderChime() {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    gain1.gain.setValueAtTime(0.18, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.28);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now + 0.16); // A5
    gain2.gain.setValueAtTime(0.22, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.16);
    osc2.stop(now + 0.55);
  } catch {
    // Browser autoplay policy may block until first tap
  }
}

export function KitchenDisplayBoard({
  tenantName,
  branchId,
  branchName,
  canManageAllStations,
  allowedStations,
  initialTickets,
}: {
  tenantName: string;
  branchId: UUID;
  branchName: string;
  canManageAllStations: boolean;
  allowedStations: KitchenStationType[];
  initialTickets: KdsTicketView[];
}) {
  const defaultFilter: KdsStationFilter = canManageAllStations
    ? 'all'
    : (allowedStations[0] ?? 'hot_kitchen');

  const [stationFilter, setStationFilter] = React.useState<KdsStationFilter>(defaultFilter);
  const [viewMode, setViewMode] = React.useState<'active' | 'completed'>('active');
  const [tickets, setTickets] = React.useState<KdsTicketView[]>(initialTickets);
  const [soundEnabled, setSoundEnabled] = React.useState(true);
  const [nowMs, setNowMs] = React.useState<number>(0);
  const [busyTicketId, setBusyTicketId] = React.useState<UUID | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setTickets(initialTickets);
  }, [initialTickets]);

  // 1-second precision timer for live SLA countdowns (initialized post-mount to prevent SSR hydration mismatch)
  React.useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const syncTickets = React.useCallback(async (filter: KdsStationFilter) => {
    const res = await refreshKitchenTicketsAction(filter);
    if (res.ok && res.data) {
      setTickets(res.data);
    }
  }, []);

  // Supabase Realtime subscription for incoming orders and ticket updates
  React.useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`kds-branch-${branchId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'kitchen_tickets',
          filter: `branch_id=eq.${branchId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as { station_type?: KitchenStationType };
            const isRelevant =
              canManageAllStations ||
              (inserted.station_type && allowedStations.includes(inserted.station_type));
            if (isRelevant && soundEnabled) {
              playNewOrderChime();
            }
          }
          void syncTickets(stationFilter);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'kitchen_ticket_items',
          filter: `branch_id=eq.${branchId}`,
        },
        () => {
          void syncTickets(stationFilter);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [branchId, canManageAllStations, allowedStations, soundEnabled, stationFilter, syncTickets]);

  async function handleFilterChange(nextFilter: KdsStationFilter) {
    setStationFilter(nextFilter);
    await syncTickets(nextFilter);
  }

  async function handleTicketAdvance(
    ticketId: UUID,
    nextStatus: 'accepted' | 'preparing' | 'ready' | 'completed'
  ) {
    setErrorMsg(null);
    setBusyTicketId(ticketId);
    const res = await advanceTicketStatusAction(ticketId, nextStatus);
    setBusyTicketId(null);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to update ticket');
      return;
    }

    await syncTickets(stationFilter);
  }

  async function handleItemReadyToggle(ticketItemId: UUID, currentStatus: TicketStatus) {
    if (currentStatus === 'ready' || currentStatus === 'completed') return;
    setErrorMsg(null);
    const res = await advanceTicketItemStatusAction(ticketItemId, 'ready');
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to mark item ready');
      return;
    }
    await syncTickets(stationFilter);
  }

  const visibleTickets = React.useMemo(() => {
    const filtered = tickets.filter((t) => {
      if (stationFilter !== 'all' && t.stationType !== stationFilter) return false;
      if (viewMode === 'active') {
        return ['pending', 'accepted', 'preparing', 'ready'].includes(t.status);
      }
      return t.status === 'completed';
    });
    return sortKdsTickets(filtered);
  }, [tickets, stationFilter, viewMode]);

  const availableStationTabs: Array<{ key: KdsStationFilter; label: string }> = [
    ...(canManageAllStations ? [{ key: 'all' as const, label: 'All Stations' }] : []),
    ...(canManageAllStations
      ? (['hot_kitchen', 'chinese', 'tandoor', 'beverage', 'dessert'] as KitchenStationType[])
      : allowedStations
    ).map((st) => ({
      key: st,
      label: STATION_META[st]?.label ?? st,
    })),
  ];

  return (
    <div className="min-h-screen bg-obsidian text-white">
      {/* High-Contrast Top KDS Control Bar */}
      <header className="sticky top-0 z-30 border-b border-obsidian-border bg-obsidian-elevated px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold text-obsidian">
              <ChefHat className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl font-bold tracking-tight text-white">
                  KITCHEN DISPLAY
                </h1>
                <StatusBadge tone="gold">{branchName}</StatusBadge>
              </div>
              <p className="text-xs text-stone-light">{tenantName} • Live Station Queue</p>
            </div>
          </div>

          {/* Station Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {availableStationTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleFilterChange(tab.key)}
                className={`rounded-xl px-4 py-2.5 font-display text-sm font-semibold transition-colors ${
                  stationFilter === tab.key
                    ? 'bg-gold text-obsidian'
                    : 'border border-obsidian-border bg-obsidian text-stone-light hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Active vs Completed + Audio Chime Toggle */}
          <div className="flex items-center gap-2.5">
            <div className="flex rounded-xl border border-obsidian-border bg-obsidian p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('active')}
                className={`rounded-lg px-3.5 py-2 ${
                  viewMode === 'active' ? 'bg-obsidian-surface text-gold' : 'text-stone-light'
                }`}
              >
                Active Queue
              </button>
              <button
                type="button"
                onClick={() => setViewMode('completed')}
                className={`rounded-lg px-3.5 py-2 ${
                  viewMode === 'completed' ? 'bg-obsidian-surface text-gold' : 'text-stone-light'
                }`}
              >
                Completed
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNewOrderChime();
              }}
              title={soundEnabled ? 'Mute incoming order chime' : 'Enable incoming order chime'}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                soundEnabled
                  ? 'border-gold/40 bg-gold-muted text-gold'
                  : 'border-obsidian-border bg-obsidian text-stone'
              }`}
            >
              {soundEnabled ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => syncTickets(stationFilter)}
              title="Force sync tickets"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-obsidian-border bg-obsidian text-stone-light hover:text-white"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="p-6">
        {errorMsg && (
          <div className="mb-5 rounded-xl border border-[#B83A3A] bg-[#B83A3A]/20 px-4 py-3 text-sm font-medium text-[#FF8A8A]">
            {errorMsg}
          </div>
        )}

        {visibleTickets.length === 0 ? (
          <EmptyState
            icon={<ChefHat className="h-7 w-7" />}
            title={
              viewMode === 'active'
                ? 'All caught up — zero pending tickets'
                : 'No completed tickets in this shift'
            }
            description="New QR table orders, POS dine-in tickets, and delivery orders routed to your station appear here instantaneously."
            className="mt-10"
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleTickets.map((ticket) => {
              const elapsedSec =
                nowMs > 0
                  ? Math.floor((nowMs - new Date(ticket.createdAt).getTime()) / 1000)
                  : 0;
              const severity = computeTicketSlaSeverity(
                elapsedSec,
                ticket.targetPrepSeconds
              );

              const headerBarStyle =
                ticket.status === 'ready'
                  ? 'bg-[#2E7D5B] text-white'
                  : severity === 'overdue'
                    ? 'bg-[#B83A3A] text-white'
                    : severity === 'warning'
                      ? 'bg-[#C9832B] text-obsidian'
                      : 'bg-obsidian-surface text-white';

              return (
                <article
                  key={ticket.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-2xl border-2 bg-obsidian-elevated ${
                    ticket.isPriority
                      ? 'border-gold shadow-lg shadow-gold/10'
                      : severity === 'overdue' && ticket.status !== 'ready'
                        ? 'border-[#B83A3A]'
                        : 'border-obsidian-border'
                  }`}
                >
                  <div>
                    {/* High-Contrast Ticket Header */}
                    <div className={`flex items-center justify-between px-4 py-3 ${headerBarStyle}`}>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-xl font-extrabold tracking-tight">
                            {ticket.tableLabel}
                          </span>
                          <span className="rounded-md bg-black/25 px-2 py-0.5 font-mono text-xs font-bold">
                            {STATION_META[ticket.stationType]?.short ?? ticket.stationType}
                          </span>
                        </div>
                        <p className="font-mono text-xs opacity-90">{ticket.orderNumber}</p>
                      </div>

                      <div className="text-right">
                        <div className="flex items-center justify-end gap-1 font-mono text-lg font-bold">
                          <Clock className="h-4 w-4" />
                          <span suppressHydrationWarning>{formatElapsedTimer(elapsedSec)}</span>
                        </div>
                        {ticket.isPriority && (
                          <span className="inline-flex items-center gap-1 rounded bg-obsidian px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                            <Flame className="h-3 w-3" /> RUSH
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dish Line Items */}
                    <ul className="divide-y divide-obsidian-border px-4 py-2">
                      {ticket.items.map((item) => {
                        const isItemReady =
                          item.status === 'ready' || item.status === 'completed';

                        return (
                          <li key={item.id} className="py-3">
                            <button
                              type="button"
                              onClick={() => handleItemReadyToggle(item.id, item.status)}
                              disabled={isItemReady || ticket.status === 'completed'}
                              className="flex w-full items-start justify-between gap-3 text-left"
                            >
                              <div className="flex items-start gap-3">
                                <span
                                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-base font-extrabold ${
                                    isItemReady
                                      ? 'bg-[#2E7D5B] text-white'
                                      : 'bg-gold text-obsidian'
                                  }`}
                                >
                                  {item.quantity}x
                                </span>

                                <div>
                                  <p
                                    className={`font-display text-base font-bold leading-snug ${
                                      isItemReady
                                        ? 'text-stone-light line-through'
                                        : 'text-white'
                                    }`}
                                  >
                                    {item.itemNameSnapshot}
                                  </p>
                                  {item.variantNameSnapshot && (
                                    <p className="text-xs font-semibold text-gold">
                                      Portion: {item.variantNameSnapshot}
                                    </p>
                                  )}
                                  {item.modifiersSummary && (
                                    <p className="text-xs text-stone-light">
                                      + {item.modifiersSummary}
                                    </p>
                                  )}
                                  {item.specialInstructions && (
                                    <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#C9832B]/20 px-2.5 py-1 text-xs font-bold text-[#FFB85C]">
                                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                      {item.specialInstructions}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <span
                                className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                                  isItemReady
                                    ? 'border-[#2E7D5B] bg-[#2E7D5B] text-white'
                                    : 'border-obsidian-border text-stone'
                                }`}
                              >
                                <Check className="h-4 w-4" />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Primary Touch Action Footer */}
                  {ticket.status !== 'completed' && (
                    <div className="border-t border-obsidian-border bg-obsidian p-3">
                      {ticket.status === 'pending' && (
                        <Button
                          type="button"
                          variant="gold"
                          size="touch"
                          isLoading={busyTicketId === ticket.id}
                          className="w-full font-display text-base font-bold"
                          onClick={() => handleTicketAdvance(ticket.id, 'accepted')}
                        >
                          <Check className="h-5 w-5" />
                          <span>Accept Ticket</span>
                        </Button>
                      )}

                      {ticket.status === 'accepted' && (
                        <Button
                          type="button"
                          variant="gold"
                          size="touch"
                          isLoading={busyTicketId === ticket.id}
                          className="w-full font-display text-base font-bold"
                          onClick={() => handleTicketAdvance(ticket.id, 'preparing')}
                        >
                          <Play className="h-5 w-5" />
                          <span>Start Preparing</span>
                        </Button>
                      )}

                      {ticket.status === 'preparing' && (
                        <Button
                          type="button"
                          variant="gold"
                          size="touch"
                          isLoading={busyTicketId === ticket.id}
                          className="w-full bg-[#2E7D5B] font-display text-base font-bold text-white hover:bg-[#25664A]"
                          onClick={() => handleTicketAdvance(ticket.id, 'ready')}
                        >
                          <CheckCheck className="h-5 w-5" />
                          <span>Mark Ticket Ready</span>
                        </Button>
                      )}

                      {ticket.status === 'ready' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="touch"
                          isLoading={busyTicketId === ticket.id}
                          className="w-full font-display text-base font-bold"
                          onClick={() => handleTicketAdvance(ticket.id, 'completed')}
                        >
                          <span>Bump / Handed to Waiter</span>
                        </Button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}