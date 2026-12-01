'use client';

import * as React from 'react';
import { Building2, Plus, Shield } from 'lucide-react';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { createBranchAction } from '../actions';

export function TeamRolesClient({
  branches,
  roles,
  memberships,
}: {
  branches: Array<{ id: string; code: string; name: string; city: string; state: string; is_active: boolean }>;
  roles: Array<{ id: string; code: string; name: string; description: string | null }>;
  memberships: Array<{
    id: string;
    all_branches: boolean;
    allowed_station_types: string[];
    status: string;
    profiles: { full_name: string; email: string };
    roles: { name: string; code: string };
  }>;
}) {
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [addressLine1, setAddressLine1] = React.useState('');
  const [city, setCity] = React.useState('');
  const [state, setState] = React.useState('');
  const [postalCode, setPostalCode] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);

    const res = await createBranchAction({
      code,
      name,
      addressLine1,
      city,
      state,
      postalCode,
    });

    setSaving(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to add branch');
      return;
    }

    setCode('');
    setName('');
    setAddressLine1('');
    setCity('');
    setState('');
    setPostalCode('');
  }

  return (
    <div className="space-y-8">
      <div>
        <StatusBadge tone="gold">Multi-Branch & RBAC Isolation</StatusBadge>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
          Branches, Roles & Staff Permissions
        </h2>
      </div>

      <SurfaceCard surface="obsidian" className="space-y-4">
        <h3 className="font-display text-base font-semibold text-gold">Add Restaurant Branch</h3>
        <form onSubmit={handleCreateBranch} className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Branch Code (e.g. KOL-PARK)"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Branch Name (e.g. Park Street Flagship)"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            required
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
            placeholder="Street Address"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            required
            value={state}
            onChange={(e) => setState(e.target.value)}
            placeholder="State"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            required
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            placeholder="Postal Code"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3.5 text-sm text-white focus:border-gold focus:outline-none"
          />
          <div className="sm:col-span-3">
            <Button type="submit" variant="gold" isLoading={saving}>
              <Plus className="h-4 w-4" />
              <span>Provision Branch & Default Kitchen Stations</span>
            </Button>
          </div>
        </form>
        {errorMsg && <p className="text-xs text-[#E86B6B]">{errorMsg}</p>}
      </SurfaceCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SurfaceCard surface="obsidian" className="space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Active Outlets ({branches.length})</h3>
          </div>
          <div className="space-y-3">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-3.5"
              >
                <div>
                  <p className="font-medium text-white">{b.name}</p>
                  <p className="text-xs text-stone-light">
                    {b.city}, {b.state}
                  </p>
                </div>
                <StatusBadge tone="gold">{b.code}</StatusBadge>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">
              Team Memberships & RBAC Roles ({memberships.length})
            </h3>
          </div>
          <div className="space-y-3">
            {memberships.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-3.5"
              >
                <div>
                  <p className="font-medium text-white">{m.profiles.full_name}</p>
                  <p className="text-xs text-stone-light">{m.profiles.email}</p>
                </div>
                <div className="text-right">
                  <StatusBadge tone="emerald">{m.roles.name}</StatusBadge>
                  <p className="mt-1 text-[11px] text-stone">
                    {m.all_branches ? 'All Branches' : 'Branch Restricted'}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-obsidian-border pt-3 text-xs text-stone">
            Configured Roles: {roles.map((r) => r.name).join(' • ')}
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}