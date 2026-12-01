'use client';

import * as React from 'react';
import type { MenuCategory, MenuItem } from '@/data/menu';
import { SmoothScrollProvider } from '@/components/providers/SmoothScrollProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { CartDrawer, type CartLine } from '@/components/menu/CartDrawer';
import { HeroSection } from '@/components/sections/HeroSection';
import { InfoStripSection } from '@/components/sections/InfoStripSection';
import { SignatureScrollStorySection } from '@/components/sections/SignatureScrollStorySection';
import { SignatureDishesSection } from '@/components/sections/SignatureDishesSection';
import { ExploreMenuSection } from '@/components/sections/ExploreMenuSection';
import { ChefCookingSection } from '@/components/sections/ChefCookingSection';
import { RestaurantStorySection } from '@/components/sections/RestaurantStorySection';
import { RestaurantExperienceSection } from '@/components/sections/RestaurantExperienceSection';
import { GallerySection } from '@/components/sections/GallerySection';
import { TestimonialsSection } from '@/components/sections/TestimonialsSection';
import { ReservationSection } from '@/components/sections/ReservationSection';
import { LocationContactSection } from '@/components/sections/LocationContactSection';
import { FinalCtaSection } from '@/components/sections/FinalCtaSection';

export function StorefrontApp({
  categories,
  items,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
}) {
  const [selectedCategory, setSelectedCategory] = React.useState<MenuCategory>('All');
  const [cartLines, setCartLines] = React.useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = React.useState(false);

  function handleAddToCart(item: MenuItem) {
    setCartLines((prev) => {
      const existing = prev.find((line) => line.item.id === item.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
  }

  function handleUpdateQty(itemId: string, delta: number) {
    setCartLines((prev) =>
      prev
        .map((line) =>
          line.item.id === itemId ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter((line) => line.quantity > 0)
    );
  }

  function handleRemoveItem(itemId: string) {
    setCartLines((prev) => prev.filter((line) => line.item.id !== itemId));
  }

  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <SmoothScrollProvider>
      <Navbar cartCount={cartCount} onOpenCart={() => setCartOpen(true)} />

      <main>
        <HeroSection />
        <InfoStripSection />
        <SignatureScrollStorySection />
        <SignatureDishesSection items={items} onAddToCart={handleAddToCart} />
        <ExploreMenuSection
          categories={categories}
          items={items}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          onAddToCart={handleAddToCart}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
        />
        <ChefCookingSection />
        <RestaurantStorySection />
        <RestaurantExperienceSection />
        <GallerySection />
        <TestimonialsSection />
        <ReservationSection />
        <LocationContactSection />
        <FinalCtaSection />
      </main>

      <Footer categories={categories} onSelectCategory={setSelectedCategory} />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lines={cartLines}
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemoveItem}
        onClear={() => setCartLines([])}
      />
    </SmoothScrollProvider>
  );
}