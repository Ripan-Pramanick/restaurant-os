import { QrCode, ShieldAlert } from 'lucide-react';
import { createSupabaseServiceClient } from '@restaurant-os/database';
import { resolveCustomerQrExperience } from '@restaurant-os/order-engine';
import { SurfaceCard } from '@restaurant-os/ui';
import { CustomerQrOrderingApp } from './CustomerQrOrderingApp';

export const dynamic = 'force-dynamic';

export default async function CustomerTableQrPage({
  params,
}: {
  params: Promise<{ qrToken: string }>;
}) {
  const { qrToken } = await params;
  const decodedToken = decodeURIComponent(qrToken);
  const serviceSupabase = createSupabaseServiceClient();
  const experience = await resolveCustomerQrExperience(serviceSupabase, decodedToken);

  if (!experience) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ivory p-6 text-obsidian">
        <SurfaceCard surface="white" className="max-w-md space-y-4 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#B83A3A]/10 text-[#B83A3A]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold">Invalid or Expired Table QR</h1>
          <p className="text-sm text-stone">
            This table QR code is inactive or has been rotated by the restaurant. Please scan the
            current QR card placed on your table or alert a steward.
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs text-stone">
            <QrCode className="h-3.5 w-3.5" />
            <span>RESTAURANT OS Secure Table Verification</span>
          </div>
        </SurfaceCard>
      </main>
    );
  }

  return <CustomerQrOrderingApp qrToken={decodedToken} initialData={experience} />;
}