import { StorefrontApp } from '@/components/StorefrontApp';
import { getStorefrontMenu } from '@/lib/menu-service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { categories, items } = await getStorefrontMenu();

  return <StorefrontApp categories={categories} items={items} />;
}