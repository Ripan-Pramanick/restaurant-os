'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Database, Save, Settings, Trash2 } from 'lucide-react';
import type { UUID } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import {
  purgeAllHistoryAction,
  updateRestaurantSettingsAction,
  type PurgeHistoryStats,
} from './actions';

export function SettingsClient({
  branchId,
  tenantName,
  roleCode,
  initialSettings,
  storageStats,
}: {
  branchId: UUID;
  tenantName: string;
  roleCode: string;
  initialSettings: {
    allowCashOnQr: boolean;
    allowOnlineQrPayment: boolean;
    autoAcceptQrOrders: boolean;
    serviceChargeBps: number;
    invoicePrefix: string;
  };
  storageStats: {
    orders: number;
    tickets: number;
    payments: number;
    sessions: number;
  };
}) {
  const router = useRouter();

  const [allowCashOnQr, setAllowCashOnQr] = React.useState(initialSettings.allowCashOnQr);
  const [allowOnlineQrPayment, setAllowOnlineQrPayment] = React.useState(
    initialSettings.allowOnlineQrPayment
  );
  const [autoAcceptQrOrders, setAutoAcceptQrOrders] = React.useState(
    initialSettings.autoAcceptQrOrders
  );
  const [serviceChargePercent, setServiceChargePercent] = React.useState(
    String(initialSettings.serviceChargeBps / 100)
  );
  const [invoicePrefix, setInvoicePrefix] = React.useState(initialSettings.invoicePrefix);

  const [savingSettings, setSavingSettings] = React.useState(false);
  const [settingsMsg, setSettingsMsg] = React.useState<string | null>(null);
  const [settingsErr, setSettingsErr] = React.useState<string | null>(null);

  const [showConfirmBox, setShowConfirmBox] = React.useState(false);
  const [confirmText, setConfirmText] = React.useState('');
  const [purging, setPurging] = React.useState(false);
  const [purgeResult, setPurgeResult] = React.useState<PurgeHistoryStats | null>(null);
  const [purgeErr, setPurgeErr] = React.useState<string | null>(null);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsMsg(null);
    setSettingsErr(null);
    setSavingSettings(true);

    const bps = Math.round((parseFloat(serviceChargePercent) || 0) * 100);
    const res = await updateRestaurantSettingsAction({
      branchId,
      allowCashOnQr,
      allowOnlineQrPayment,
      autoAcceptQrOrders,
      serviceChargeBps: bps,
      invoicePrefix,
    });

    setSavingSettings(false);
    if (!res.ok) {
      setSettingsErr(res.error ?? 'Could not save settings');
      return;
    }
    setSettingsMsg('Outlet settings updated successfully.');
    router.refresh();
  }

  async function handlePurgeAllHistory() {
    setPurgeErr(null);
    setPurgeResult(null);
    setPurging(true);

    const res = await purgeAllHistoryAction(confirmText);
    setPurging(false);

    if (!res.ok || !res.data) {
      setPurgeErr(res.error ?? 'Failed to delete database history');
      return;
    }

    setPurgeResult(res.data);
    setConfirmText('');
    setShowConfirmBox(false);
    router.refresh();
  }

  const totalStoredRows =
    storageStats.orders + storageStats.tickets + storageStats.payments + storageStats.sessions;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Outlet Control & Storage</StatusBadge>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-white">
            Admin Settings & Database Cleanup
          </h1>
          <p className="mt-1 text-sm text-stone-light">
            Configure QR ordering rules for {tenantName} and free up database space by purging old
            transactional history.
          </p>
        </div>
      </div>

      {/* Outlet QR & Billing Settings */}
      <SurfaceCard className="p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <Settings className="h-5 w-5 text-gold" />
          <h2 className="font-display text-lg font-semibold text-white">
            QR Ordering & Invoice Preferences
          </h2>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-4">
              <div>
                <p className="text-sm font-semibold text-white">Cash / Pay at Counter</p>
                <p className="text-xs text-stone-light">Allow cash on table QR orders</p>
              </div>
              <input
                type="checkbox"
                checked={allowCashOnQr}
                onChange={(e) => setAllowCashOnQr(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-4">
              <div>
                <p className="text-sm font-semibold text-white">Online QR Payment</p>
                <p className="text-xs text-stone-light">Enable UPI / Razorpay checkout</p>
              </div>
              <input
                type="checkbox"
                checked={allowOnlineQrPayment}
                onChange={(e) => setAllowOnlineQrPayment(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-4">
              <div>
                <p className="text-sm font-semibold text-white">Auto-Accept QR Orders</p>
                <p className="text-xs text-stone-light">Send straight to KDS prep queue</p>
              </div>
              <input
                type="checkbox"
                checked={autoAcceptQrOrders}
                onChange={(e) => setAutoAcceptQrOrders(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-light">
                Service Charge (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                value={serviceChargePercent}
                onChange={(e) => setServiceChargePercent(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 py-2.5 text-sm text-white focus:border-gold focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-light">
                GST Invoice Prefix
              </label>
              <input
                type="text"
                maxLength={12}
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-obsidian-border bg-obsidian px-3.5 py-2.5 text-sm text-white focus:border-gold focus:outline-none"
              />
            </div>
          </div>

          {settingsErr && (
            <p className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-3.5 py-2.5 text-xs text-[#FF8A8A]">
              {settingsErr}
            </p>
          )}
          {settingsMsg && (
            <p className="rounded-xl border border-[#2E7D5B] bg-[#2E7D5B]/15 px-3.5 py-2.5 text-xs text-[#7CE0B5]">
              {settingsMsg}
            </p>
          )}

          <div>
            <Button type="submit" variant="gold" isLoading={savingSettings}>
              <Save className="h-4 w-4" />
              <span>Save Outlet Settings</span>
            </Button>
          </div>
        </form>
      </SurfaceCard>

      {/* Database Storage & Delete All History Danger Zone */}
      <div className="rounded-2xl border-2 border-[#B83A3A]/60 bg-obsidian-elevated p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#FF8A8A]">
              <Database className="h-5 w-5" />
              <h2 className="font-display text-lg font-semibold">
                Database Storage & History Cleanup
              </h2>
            </div>
            <p className="max-w-2xl text-sm text-stone-light">
              Permanently deletes all past orders, kitchen tickets, payments, invoices, table
              sessions, and operational logs to keep your Supabase database lightweight. Your menu,
              tables, QR codes, and staff accounts remain untouched.
            </p>
          </div>

          <StatusBadge tone="gold">{totalStoredRows} Historical Records</StatusBadge>
        </div>

        {/* Live Record Counters */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-obsidian-border bg-obsidian p-3.5">
            <p className="text-xs text-stone-light">Orders</p>
            <p className="mt-1 font-display text-xl font-bold text-white">{storageStats.orders}</p>
          </div>
          <div className="rounded-xl border border-obsidian-border bg-obsidian p-3.5">
            <p className="text-xs text-stone-light">Kitchen Tickets</p>
            <p className="mt-1 font-display text-xl font-bold text-white">{storageStats.tickets}</p>
          </div>
          <div className="rounded-xl border border-obsidian-border bg-obsidian p-3.5">
            <p className="text-xs text-stone-light">Payments</p>
            <p className="mt-1 font-display text-xl font-bold text-white">
              {storageStats.payments}
            </p>
          </div>
          <div className="rounded-xl border border-obsidian-border bg-obsidian p-3.5">
            <p className="text-xs text-stone-light">Table Sessions</p>
            <p className="mt-1 font-display text-xl font-bold text-white">
              {storageStats.sessions}
            </p>
          </div>
        </div>

        {purgeResult && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#2E7D5B] bg-[#2E7D5B]/15 p-4 text-xs text-[#7CE0B5]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">All operational history removed from database.</p>
              <p className="mt-1">
                Deleted {purgeResult.orders_deleted} orders, {purgeResult.tickets_deleted} kitchen
                tickets, {purgeResult.payments_deleted} payments, and {purgeResult.sessions_deleted}{' '}
                table sessions ({purgeResult.tables_reset} tables reset to available).
              </p>
            </div>
          </div>
        )}

        {purgeErr && (
          <div className="mt-5 rounded-xl border border-[#B83A3A] bg-[#B83A3A]/20 px-4 py-3 text-xs text-[#FF8A8A]">
            {purgeErr}
          </div>
        )}

        <div className="mt-6">
          {!showConfirmBox ? (
            <button
              type="button"
              onClick={() => {
                setShowConfirmBox(true);
                setPurgeErr(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B83A3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9E2F2F]"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete All History</span>
            </button>
          ) : (
            <div className="space-y-4 rounded-xl border border-[#B83A3A] bg-obsidian p-4">
              <div className="flex items-start gap-2.5 text-xs text-[#FF8A8A]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  This action cannot be undone. Type <strong>DELETE</strong> below to confirm
                  wiping all historical records for <strong>{tenantName}</strong> (signed in as{' '}
                  <span className="uppercase">{roleCode}</span>).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  placeholder="Type DELETE to confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  className="w-60 rounded-xl border border-obsidian-border bg-obsidian-elevated px-3.5 py-2 text-sm text-white placeholder:text-stone focus:border-[#B83A3A] focus:outline-none"
                />

                <button
                  type="button"
                  disabled={purging || confirmText.trim().toUpperCase() !== 'DELETE'}
                  onClick={handlePurgeAllHistory}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B83A3A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9E2F2F] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{purging ? 'Deleting All Data...' : 'Confirm Permanent Delete'}</span>
                </button>

                <button
                  type="button"
                  disabled={purging}
                  onClick={() => {
                    setShowConfirmBox(false);
                    setConfirmText('');
                    setPurgeErr(null);
                  }}
                  className="rounded-xl border border-obsidian-border px-4 py-2 text-sm font-medium text-stone-light hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}