'use client';

import * as React from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Flame,
  LayoutGrid,
  Mail,
  MapPin,
  Menu,
  Minus,
  Phone,
  Play,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react';

export interface PublicRestaurantProfile {
  name: string;
  tagline: string;
  branchName: string;
  address: string;
  phone: string;
  email: string;
  openingHours: string;
}

export interface PublicMenuCategory {
  id: string;
  nameEn: string;
  nameBn: string | null;
}

export interface PublicMenuDish {
  id: string;
  categoryId: string;
  categoryName: string;
  nameEn: string;
  nameBn: string | null;
  descriptionEn: string;
  priceRupees: number;
  dietaryType: string;
  imageUrl: string | null;
  prepTimeMinutes: number;
  rating: string;
  reviewsCount: number;
  isFeatured: boolean;
}

export interface PublicTableInfo {
  id: string;
  tableNumber: string;
  floorZone: string;
  capacity: number;
  status: string;
}

interface CartItem {
  dish: PublicMenuDish;
  quantity: number;
}

/**
 * GPU-accelerated scroll reveal wrapper with staggered entrance choreography.
 */
function Reveal({
  children,
  delayMs = 0,
  className = '',
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 ease-out will-change-transform ${
        visible ? 'translate-y-0 opacity-100 blur-0' : 'translate-y-7 opacity-0 blur-[2px]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

function DishImage({
  src,
  alt,
  className,
}: {
  src: string | null;
  alt: string;
  className: string;
}) {
  const [broken, setBroken] = React.useState(false);

  React.useEffect(() => {
    setBroken(false);
  }, [src]);

  if (!src || broken) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F0E6D6] to-[#DFD0B8] text-[#7A583B]">
        <UtensilsCrossed className="h-7 w-7 opacity-60" />
        <span className="mt-1 text-[10px] font-semibold">Chef&apos;s Special</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={className}
    />
  );
}

function getCategoryIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('starter') || lower.includes('tandoor') || lower.includes('kebab')) {
    return Flame;
  }
  if (lower.includes('biryani') || lower.includes('bread') || lower.includes('rice')) {
    return Utensils;
  }
  if (lower.includes('dessert') || lower.includes('sweet')) {
    return Sparkles;
  }
  if (lower.includes('beverage') || lower.includes('drink') || lower.includes('chai')) {
    return Coffee;
  }
  return UtensilsCrossed;
}

export function RestaurantWebsiteClient({
  profile,
  categories,
  dishes,
  tables,
}: {
  profile: PublicRestaurantProfile;
  categories: PublicMenuCategory[];
  dishes: PublicMenuDish[];
  tables: PublicTableInfo[];
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = React.useState<string>('all');
  const [dietFilter, setDietFilter] = React.useState<'all' | 'veg' | 'non_veg'>('all');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  // Hero showcase auto-rotating slide
  const [heroSlide, setHeroSlide] = React.useState(0);
  const [specialOffset, setSpecialOffset] = React.useState(0);

  // Cart & Quick Add Feedback
  const [cart, setCart] = React.useState<CartItem[]>([]);
  const [justAddedId, setJustAddedId] = React.useState<string | null>(null);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [orderType, setOrderType] = React.useState<'takeaway' | 'delivery'>('takeaway');
  const [promoApplied, setPromoApplied] = React.useState(true);
  const [guestName, setGuestName] = React.useState('');
  const [guestPhone, setGuestPhone] = React.useState('');
  const [guestAddress, setGuestAddress] = React.useState('');
  const [orderConfirmation, setOrderConfirmation] = React.useState<string | null>(null);

  // Table Reservation State
  const [reserveDate, setReserveDate] = React.useState('2026-12-02');
  const [reserveGuests, setReserveGuests] = React.useState('2 Guests');
  const [selectedTableNumber, setSelectedTableNumber] = React.useState<string>(
    tables[0]?.tableNumber ?? 'T-01'
  );
  const [reserveTime, setReserveTime] = React.useState('08:00 PM');
  const [reserveName, setReserveName] = React.useState('');
  const [reservePhone, setReservePhone] = React.useState('');
  const [bookingModalOpen, setBookingModalOpen] = React.useState(false);
  const [bookingConfirmed, setBookingConfirmed] = React.useState(false);

  // Ambiance Video Preview Modal
  const [storyModalOpen, setStoryModalOpen] = React.useState(false);

  const signatureDishes = React.useMemo(() => {
    const featured = dishes.filter((d) => d.isFeatured);
    return featured.length >= 4 ? featured : dishes;
  }, [dishes]);

  const heroDishes = React.useMemo(() => signatureDishes.slice(0, 3), [signatureDishes]);

  // Smooth auto-cycle for Hero Platter every 5 seconds
  React.useEffect(() => {
    if (heroDishes.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % heroDishes.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroDishes.length]);

  const visibleSignatureDishes = React.useMemo(() => {
    if (signatureDishes.length <= 4) return signatureDishes;
    const slice: PublicMenuDish[] = [];
    for (let i = 0; i < 4; i++) {
      const item = signatureDishes[(specialOffset + i) % signatureDishes.length];
      if (item) slice.push(item);
    }
    return slice;
  }, [signatureDishes, specialOffset]);

  const filteredMenuDishes = React.useMemo(() => {
    return dishes.filter((dish) => {
      if (selectedCategoryId !== 'all' && dish.categoryId !== selectedCategoryId) {
        return false;
      }
      if (dietFilter === 'veg' && dish.dietaryType !== 'veg' && dish.dietaryType !== 'vegan') {
        return false;
      }
      if (
        dietFilter === 'non_veg' &&
        dish.dietaryType !== 'non_veg' &&
        dish.dietaryType !== 'egg'
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          dish.nameEn.toLowerCase().includes(q) ||
          (dish.nameBn ?? '').toLowerCase().includes(q) ||
          dish.descriptionEn.toLowerCase().includes(q) ||
          dish.categoryName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [dishes, selectedCategoryId, dietFilter, searchQuery]);

  function handleAddToCart(dish: PublicMenuDish) {
    setCart((prev) => {
      const exists = prev.find((item) => item.dish.id === dish.id);
      if (exists) {
        return prev.map((item) =>
          item.dish.id === dish.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { dish, quantity: 1 }];
    });
    setJustAddedId(dish.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === dish.id ? null : curr));
    }, 900);
  }

  function updateCartQuantity(dishId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.dish.id === dishId ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  const cartItemCount = cart.reduce((acc, i) => acc + i.quantity, 0);
  const cartSubtotal = cart.reduce((acc, i) => acc + i.dish.priceRupees * i.quantity, 0);
  const discountRupees = promoApplied ? Math.round(cartSubtotal * 0.2) : 0;
  const totalPayableRupees = Math.max(0, cartSubtotal - discountRupees);

  const activeHeroDish = heroDishes[heroSlide] ?? dishes[0];
  const availableTablesCount = tables.filter((t) => t.status === 'available').length;

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#231810] selection:bg-[#4A2C18] selection:text-white">
      {/* Custom Keyframe Animations */}
      <style jsx global>{`
        @keyframes floatPlatter {
          0%,
          100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-9px);
          }
        }
        @keyframes pulseGlow {
          0%,
          100% {
            opacity: 0.45;
            transform: scale(1);
          }
          50% {
            opacity: 0.85;
            transform: scale(1.06);
          }
        }
        .animate-float-platter {
          animation: floatPlatter 5.5s ease-in-out infinite;
        }
        .animate-pulse-glow {
          animation: pulseGlow 4.5s ease-in-out infinite;
        }
      `}</style>

      {/* 1. Sticky Luxury Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#EAE0D2]/90 bg-[#FAF6F0]/90 backdrop-blur-md transition-all">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <a href="#home" className="group flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFD2C0] bg-white text-[#4A2C18] shadow-xs transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105">
              <ChefHat className="h-5 w-5" />
            </span>
            <div>
              <span className="block font-display text-lg font-extrabold leading-none tracking-tight text-[#231810]">
                {profile.name}
              </span>
              <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.2em] text-[#8C6D53]">
                Restaurant &amp; Cafe
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#5C4938] md:flex">
            <a
              href="#home"
              className="border-b-2 border-[#4A2C18] pb-0.5 font-semibold text-[#231810]"
            >
              Home
            </a>
            <a href="#menu" className="transition-colors hover:text-[#231810]">
              Menu
            </a>
            <a href="#about" className="transition-colors hover:text-[#231810]">
              About
            </a>
            <a href="#specials" className="transition-colors hover:text-[#231810]">
              Gallery
            </a>
            <a href="#reservation" className="transition-colors hover:text-[#231810]">
              Reservation
            </a>
            <a href="#contact" className="transition-colors hover:text-[#231810]">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
              }}
              aria-label="Search Dishes"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5D8C5] bg-white text-[#4A2C18] transition-all hover:border-[#4A2C18] active:scale-95"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open Cart"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5D8C5] bg-white text-[#4A2C18] transition-all hover:border-[#4A2C18] active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" />
              {cartItemCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#B83A3A] px-1 text-[10px] font-bold text-white shadow">
                  {cartItemCount}
                </span>
              )}
            </button>

            <a
              href="#menu"
              className="hidden rounded-xl bg-[#4A2C18] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#361F10] active:scale-95 sm:inline-flex"
            >
              Order Online
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5D8C5] bg-white text-[#231810] md:hidden"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="space-y-2 border-t border-[#EAE0D2] bg-[#FAF6F0] px-4 py-4 md:hidden">
            <div className="flex flex-col space-y-2 text-sm font-medium text-[#5C4938]">
              <a href="#home" onClick={() => setMobileMenuOpen(false)} className="font-bold text-[#231810]">
                Home
              </a>
              <a href="#menu" onClick={() => setMobileMenuOpen(false)}>
                Menu
              </a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)}>
                About
              </a>
              <a href="#specials" onClick={() => setMobileMenuOpen(false)}>
                Gallery
              </a>
              <a href="#reservation" onClick={() => setMobileMenuOpen(false)}>
                Reservation
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>
                Contact
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Order Placed Banner */}
      {orderConfirmation && (
        <div className="border-b border-[#2E7D5B]/30 bg-[#E6F4EC] px-4 py-3 text-center text-xs font-semibold text-[#1F5C42]">
          <span>{orderConfirmation}</span>
          <button
            type="button"
            onClick={() => setOrderConfirmation(null)}
            className="ml-3 underline"
          >
            Close
          </button>
        </div>
      )}

      {/* 2. Hero Section (Warm Cream Left + Rich Espresso Plated Dish Showcase Right) */}
      <section
        id="home"
        className="relative overflow-hidden border-b border-[#EAE0D2] bg-gradient-to-r from-[#FAF6F0] via-[#F3E9DB] to-[#3A2213]"
      >
        {/* Ambient Golden Light Orb */}
        <div className="animate-pulse-glow pointer-events-none absolute right-10 top-8 h-80 w-80 rounded-full bg-[#C68B3F]/25 blur-3xl" />

        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-16">
          {/* Left Editorial Content */}
          <div className="space-y-5 lg:col-span-6">
            <Reveal delayMs={0}>
              <p className="font-serif text-2xl italic text-[#8C5E35]">Welcome to</p>
            </Reveal>

            <Reveal delayMs={90}>
              <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-[#231810] sm:text-5xl lg:text-[54px]">
                {profile.name}
              </h1>
            </Reveal>

            <Reveal delayMs={170}>
              <p className="font-display text-lg font-bold text-[#3D291A]">{profile.tagline}</p>
            </Reveal>

            <Reveal delayMs={240}>
              <p className="max-w-lg text-sm leading-relaxed text-[#6E5D4F]">
                Delicious food, cozy ambiance and a memorable dining experience for you and your
                loved ones at {profile.branchName}. Freshly prepared to order from our live kitchen.
              </p>
            </Reveal>

            <Reveal delayMs={310}>
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <a
                  href="#menu"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4A2C18] px-6 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-[#361F10] active:scale-95"
                >
                  <span>Order Online</span>
                  <ArrowRight className="h-4 w-4" />
                </a>

                <a
                  href="#reservation"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D4C4B0] bg-white/95 px-6 py-3.5 text-sm font-semibold text-[#231810] transition-all hover:-translate-y-0.5 hover:border-[#4A2C18] hover:bg-white active:scale-95"
                >
                  <Calendar className="h-4 w-4 text-[#8C5E35]" />
                  <span>Book a Table</span>
                </a>
              </div>
            </Reveal>

            {/* 3 Culinary Quality Badges */}
            <Reveal delayMs={380}>
              <div className="grid max-w-md grid-cols-3 gap-4 pt-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5D8C5] bg-white text-[#8C5E35] shadow-2xs">
                    <Utensils className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold leading-tight text-[#231810]">
                    Fresh Food
                    <br />
                    Daily
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5D8C5] bg-white text-[#8C5E35] shadow-2xs">
                    <ChefHat className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold leading-tight text-[#231810]">
                    Expert
                    <br />
                    Chefs
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5D8C5] bg-white text-[#8C5E35] shadow-2xs">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold leading-tight text-[#231810]">
                    Premium
                    <br />
                    Ingredients
                  </span>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Right Floating Plated Dish Card */}
          <Reveal delayMs={200} className="lg:col-span-6">
            <div className="animate-float-platter relative mx-auto max-w-lg rounded-3xl border border-[#E5D5C0]/35 bg-[#2B190E]/90 p-5 text-white shadow-2xl backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C68B3F]/25 px-3 py-1 text-[11px] font-semibold text-[#F5D393]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Live Kitchen Special
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F5D393]/40 bg-[#4A2C18] text-[#F5D393] shadow-lg">
                  <ChefHat className="h-5 w-5" />
                </span>
              </div>

              <div className="relative mx-auto h-64 w-full overflow-hidden rounded-2xl border-4 border-[#FAF6F0]/90 bg-[#FAF6F0] shadow-xl sm:h-72">
                {activeHeroDish ? (
                  <DishImage
                    key={activeHeroDish.id}
                    src={activeHeroDish.imageUrl}
                    alt={activeHeroDish.nameEn}
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-[#6E5D4F]">
                    Fresh Menu Loading...
                  </div>
                )}
              </div>

              {activeHeroDish && (
                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold text-white">
                      {activeHeroDish.nameEn}
                    </p>
                    <p className="text-xs text-[#E5D5C0]">
                      ₹{activeHeroDish.priceRupees} • ★ {activeHeroDish.rating} (
                      {activeHeroDish.reviewsCount} reviews)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddToCart(activeHeroDish)}
                    className="shrink-0 rounded-xl bg-[#C68B3F] px-4 py-2 text-xs font-bold text-[#231810] transition-all hover:bg-[#D99B4E] active:scale-95"
                  >
                    {justAddedId === activeHeroDish.id ? 'Added ✓' : '+ Add Dish'}
                  </button>
                </div>
              )}

              {heroDishes.length > 1 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  {heroDishes.map((d, idx) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setHeroSlide(idx)}
                      aria-label={`Showcase dish ${idx + 1}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        heroSlide === idx ? 'w-6 bg-[#F5D393]' : 'w-2 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 3. Quick Info Bar */}
      <section className="border-b border-[#EAE0D2] bg-white py-5">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 sm:px-6 lg:grid-cols-4 lg:px-8">
          <Reveal delayMs={0} className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5EFE6] text-[#4A2C18]">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[#231810]">Open Today</p>
              <p className="text-[11px] text-[#6E5D4F]">{profile.openingHours}</p>
            </div>
          </Reveal>

          <Reveal delayMs={80} className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5EFE6] text-[#4A2C18]">
              <MapPin className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#231810]">Our Location</p>
              <p className="truncate text-[11px] text-[#6E5D4F]">{profile.address}</p>
            </div>
          </Reveal>

          <Reveal delayMs={160} className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5EFE6] text-[#4A2C18]">
              <Phone className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[#231810]">Call Us</p>
              <p className="text-[11px] text-[#6E5D4F]">{profile.phone}</p>
            </div>
          </Reveal>

          <Reveal delayMs={240} className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5EFE6] text-[#C68B3F]">
              <Star className="h-4 w-4 fill-current" />
            </span>
            <div>
              <p className="text-xs font-bold text-[#231810]">Rated 4.8</p>
              <p className="text-[11px] text-[#6E5D4F]">(2,450+ Reviews)</p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 4. OUR SPECIALS — Our Signature Dishes (Live from Database) */}
      <section id="specials" className="py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C5E35]">
              Our Specials
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-[#231810] sm:text-4xl">
              Our Signature Dishes
            </h2>
            <p className="mt-1.5 text-xs text-[#6E5D4F] sm:text-sm">
              Handpicked favourites loved by our customers.
            </p>
          </Reveal>

          <div className="relative mt-9">
            {signatureDishes.length > 4 && (
              <button
                type="button"
                onClick={() =>
                  setSpecialOffset(
                    (prev) => (prev - 1 + signatureDishes.length) % signatureDishes.length
                  )
                }
                aria-label="Previous Signature Dishes"
                className="absolute -left-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#DFD2C0] bg-white text-[#4A2C18] shadow-md transition-all hover:bg-[#4A2C18] hover:text-white lg:flex"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleSignatureDishes.map((dish, idx) => (
                <Reveal key={dish.id} delayMs={idx * 90}>
                  <div className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#EAE0D2] bg-white p-3 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-[#C68B3F] hover:shadow-xl">
                    <div>
                      <div className="relative h-44 w-full overflow-hidden rounded-xl bg-[#F5EFE6]">
                        <DishImage
                          src={dish.imageUrl}
                          alt={dish.nameEn}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-[#4A2C18] backdrop-blur-xs">
                          {dish.categoryName}
                        </span>
                      </div>

                      <div className="mt-3.5 flex items-start justify-between gap-2 px-1">
                        <h3 className="font-display text-sm font-bold text-[#231810]">
                          {dish.nameEn}
                        </h3>
                        <span className="shrink-0 font-display text-sm font-extrabold text-[#4A2C18]">
                          ₹{dish.priceRupees}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between px-1 pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C68B3F]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <span className="text-[#231810]">{dish.rating}</span>
                        <span className="font-normal text-[#8C6D53]">({dish.reviewsCount})</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => handleAddToCart(dish)}
                        className="rounded-lg bg-[#F5EFE6] px-2.5 py-1 text-[11px] font-bold text-[#4A2C18] transition-colors hover:bg-[#4A2C18] hover:text-white active:scale-95"
                      >
                        {justAddedId === dish.id ? 'Added ✓' : '+ Add'}
                      </button>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>

            {signatureDishes.length > 4 && (
              <button
                type="button"
                onClick={() => setSpecialOffset((prev) => (prev + 1) % signatureDishes.length)}
                aria-label="Next Signature Dishes"
                className="absolute -right-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#DFD2C0] bg-[#4A2C18] text-white shadow-md transition-all hover:bg-[#361F10] lg:flex"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 5. Special Offer Banner (Flat 20% Off) */}
      <section className="px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-7xl overflow-hidden rounded-3xl border border-[#E5D8C5] bg-gradient-to-r from-[#2D1A0E] via-[#4A2C18] to-[#F4ECE0] shadow-lg">
          <div className="grid items-center md:grid-cols-12">
            <div className="flex flex-col justify-between p-7 text-white sm:p-9 md:col-span-6">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#F5D393]/40 bg-black/25 px-3 py-1 text-[11px] font-semibold text-[#F5D393]">
                <ChefHat className="h-3.5 w-3.5" />
                <span>{profile.name} • Exclusive Dining</span>
              </div>
              <p className="mt-4 font-display text-2xl font-bold leading-snug text-[#FFFBEB]">
                Warm Lighting, Artisanal Flavours &amp; Unforgettable Evenings
              </p>
              <p className="mt-1.5 text-xs text-[#E7D5B4]">
                Apply code <strong className="text-[#F5D393]">BISTRO20</strong> automatically at
                online checkout.
              </p>
            </div>

            <div className="flex flex-col items-start justify-center bg-[#F4ECE0]/95 p-7 sm:p-9 md:col-span-6 md:items-center md:text-center">
              <span className="rounded-full bg-[#E8D5BC] px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-[#6B4226]">
                Special Offer
              </span>
              <h3 className="mt-2 font-display text-3xl font-extrabold text-[#231810] sm:text-4xl">
                Flat 20% Off
              </h3>
              <p className="mt-1 text-xs font-medium text-[#5C4938]">On All Online Orders</p>
              <a
                href="#menu"
                onClick={() => setPromoApplied(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#4A2C18] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#361F10] active:scale-95"
              >
                <span>Order Now</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 6. EXPLORE — Our Full Live Menu */}
      <section id="menu" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C5E35]">
              Explore
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-[#231810] sm:text-4xl">
              Our Menu
            </h2>
            <p className="mt-1.5 text-xs text-[#6E5D4F] sm:text-sm">
              A wide range of delicious dishes for every taste — synced live from our kitchen.
            </p>
          </Reveal>

          {/* Optional Search & Dietary Filter Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {(['all', 'veg', 'non_veg'] as const).map((diet) => (
              <button
                key={diet}
                type="button"
                onClick={() => setDietFilter(diet)}
                className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
                  dietFilter === diet
                    ? 'border-[#4A2C18] bg-[#4A2C18] text-white'
                    : 'border-[#E5D8C5] bg-white text-[#5C4938] hover:border-[#4A2C18]'
                }`}
              >
                {diet === 'all' ? 'All Items' : diet === 'veg' ? 'Pure Veg' : 'Non-Veg'}
              </button>
            ))}

            {(searchOpen || searchQuery) && (
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C6D53]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search biryani, paneer, kebab..."
                  className="h-9 w-full rounded-full border border-[#DFD2C0] bg-white pl-9 pr-3 text-xs text-[#231810] focus:border-[#4A2C18] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Icon Category Tabs (Matching Reference Design) */}
          <div className="mt-8 flex items-center gap-3 overflow-x-auto pb-2 sm:justify-center">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`flex min-w-[96px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 transition-all duration-300 ${
                selectedCategoryId === 'all'
                  ? 'border-[#4A2C18] bg-[#4A2C18] text-white shadow-md'
                  : 'border-[#E5D8C5] bg-white text-[#4A2C18] hover:-translate-y-0.5 hover:border-[#4A2C18]'
              }`}
            >
              <LayoutGrid className="h-5 w-5" />
              <span className="text-xs font-bold">All</span>
            </button>

            {categories.map((cat) => {
              const Icon = getCategoryIcon(cat.nameEn);
              const active = selectedCategoryId === cat.id;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`flex min-w-[108px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 transition-all duration-300 ${
                    active
                      ? 'border-[#4A2C18] bg-[#4A2C18] text-white shadow-md'
                      : 'border-[#E5D8C5] bg-white text-[#4A2C18] hover:-translate-y-0.5 hover:border-[#4A2C18]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate text-xs font-bold">{cat.nameEn}</span>
                </button>
              );
            })}
          </div>

          {/* Live Menu Dish Cards Grid */}
          {filteredMenuDishes.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-[#EAE0D2] bg-white p-10 text-center">
              <UtensilsCrossed className="mx-auto h-8 w-8 text-[#8C6D53]" />
              <p className="mt-2 font-display text-base font-bold text-[#231810]">
                No matching dishes found
              </p>
              <p className="mt-1 text-xs text-[#6E5D4F]">
                Try clearing the filter or adding new dishes from Admin Menu Studio.
              </p>
            </div>
          ) : (
            <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredMenuDishes.map((dish, idx) => {
                const isVeg = dish.dietaryType === 'veg' || dish.dietaryType === 'vegan';

                return (
                  <Reveal key={dish.id} delayMs={(idx % 6) * 60}>
                    <div className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#EAE0D2] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#C68B3F] hover:shadow-lg">
                      <div>
                        <div className="relative h-44 w-full overflow-hidden bg-[#F5EFE6]">
                          <DishImage
                            src={dish.imageUrl}
                            alt={dish.nameEn}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <span
                            className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold shadow-2xs ${
                              isVeg ? 'text-[#2E7D5B]' : 'text-[#B83A3A]'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                isVeg ? 'bg-[#2E7D5B]' : 'bg-[#B83A3A]'
                              }`}
                            />
                            {isVeg ? 'VEG' : 'NON-VEG'}
                          </span>
                          <span className="absolute right-3 top-3 rounded-full bg-[#231810]/80 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-xs">
                            {dish.prepTimeMinutes} mins
                          </span>
                        </div>

                        <div className="p-4 pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display text-base font-bold text-[#231810]">
                                {dish.nameEn}
                              </h3>
                              {dish.nameBn && (
                                <p className="text-[11px] font-medium text-[#8C6D53]">
                                  {dish.nameBn}
                                </p>
                              )}
                            </div>
                            <span className="font-display text-base font-extrabold text-[#4A2C18]">
                              ₹{dish.priceRupees}
                            </span>
                          </div>

                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#6E5D4F]">
                            {dish.descriptionEn}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#F2EAE0] px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C68B3F]">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          <span className="text-[#231810]">{dish.rating}</span>
                          <span className="font-normal text-[#8C6D53]">({dish.reviewsCount})</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(dish)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#4A2C18] px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-[#361F10] active:scale-95"
                        >
                          {justAddedId === dish.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#F5D393]" />
                              <span>Added</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5 text-[#F5D393]" />
                              <span>Add to Order</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 7. OUR STORY — About Us */}
      <section id="about" className="border-t border-[#EAE0D2] bg-white py-16">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <Reveal className="space-y-4 lg:col-span-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C5E35]">
              Our Story
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#231810] sm:text-4xl">
              About Us
            </h2>
            <p className="text-sm leading-relaxed text-[#5C4938]">
              {profile.name} is a contemporary restaurant that brings together great food, warm
              hospitality, and a cozy atmosphere. We serve a variety of cuisines prepared with
              fresh, high-quality ingredients.
            </p>
            <p className="text-xs leading-relaxed text-[#7A6858]">
              Whether you are visiting for a family dinner, an evening coffee, or ordering from
              home, every plate leaves our kitchen crafted with care.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStoryModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#4A2C18] px-5 py-3 text-xs font-bold text-white transition-all hover:bg-[#361F10] active:scale-95"
              >
                <span>Learn More</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </Reveal>

          <Reveal delayMs={150} className="lg:col-span-7">
            <div
              onClick={() => setStoryModalOpen(true)}
              className="group relative cursor-pointer overflow-hidden rounded-3xl border border-[#E5D8C5] bg-gradient-to-br from-[#2B190E] via-[#4A2C18] to-[#7C4D2B] p-8 text-white shadow-xl"
            >
              <div className="flex h-60 flex-col items-center justify-center rounded-2xl border border-[#F5D393]/30 bg-black/25 p-6 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#4A2C18] shadow-lg transition-transform duration-300 group-hover:scale-110">
                  <Play className="ml-0.5 h-6 w-6 fill-current" />
                </span>
                <p className="mt-4 font-display text-2xl font-extrabold text-[#FFFBEB]">
                  {profile.name}
                </p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.22em] text-[#F5D393]">
                  Restaurant &amp; Cafe • {profile.branchName}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 8. Book a Table Now Bar (Connected to Live Restaurant Tables) */}
      <section id="reservation" className="bg-[#FAF6F0] px-4 py-12 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-7xl rounded-3xl border border-[#E5D8C5] bg-white p-6 shadow-md sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex items-start gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F5EFE6] text-[#4A2C18]">
                <Calendar className="h-6 w-6" />
              </span>
              <div>
                <h2 className="font-display text-xl font-extrabold text-[#231810]">
                  Book a Table Now
                </h2>
                <p className="mt-0.5 text-xs text-[#6E5D4F]">
                  Reserve your favourite spot ({availableTablesCount} tables currently open).
                </p>
              </div>
            </div>

            <div className="grid flex-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
              <input
                type="date"
                value={reserveDate}
                onChange={(e) => setReserveDate(e.target.value)}
                className="h-11 rounded-xl border border-[#E5D8C5] bg-[#FAF6F0] px-3.5 text-xs font-semibold text-[#231810] focus:border-[#4A2C18] focus:outline-none"
              />

              <select
                value={reserveGuests}
                onChange={(e) => setReserveGuests(e.target.value)}
                className="h-11 rounded-xl border border-[#E5D8C5] bg-[#FAF6F0] px-3.5 text-xs font-semibold text-[#231810] focus:border-[#4A2C18] focus:outline-none"
              >
                <option value="2 Guests">2 Guests</option>
                <option value="4 Guests">4 Guests</option>
                <option value="6 Guests">6 Guests</option>
                <option value="8+ Family Table">8+ Family Table</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setBookingConfirmed(false);
                  setBookingModalOpen(true);
                }}
                className="h-11 rounded-xl bg-[#4A2C18] px-5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#361F10] active:scale-95"
              >
                Check Availability
              </button>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 9. Roasted Espresso Footer */}
      <footer id="contact" className="bg-[#3A2213] text-[#E7D8C9]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#4A2C18] text-[#F5D393] ring-1 ring-[#F5D393]/30">
                  <ChefHat className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-base font-extrabold text-white">
                    {profile.name}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-[#C68B3F]">
                    Restaurant &amp; Cafe
                  </p>
                </div>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-[#CDBBA8]">
                Delicious food, great ambiance and unforgettable moments crafted daily for our
                guests.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Quick Links</h4>
              <ul className="mt-3 space-y-2 text-xs text-[#CDBBA8]">
                <li>
                  <a href="#home" className="hover:text-white">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#menu" className="hover:text-white">
                    Menu
                  </a>
                </li>
                <li>
                  <a href="#about" className="hover:text-white">
                    About Us
                  </a>
                </li>
                <li>
                  <a href="#specials" className="hover:text-white">
                    Gallery
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Services</h4>
              <ul className="mt-3 space-y-2 text-xs text-[#CDBBA8]">
                <li>
                  <a href="#reservation" className="hover:text-white">
                    Dine In
                  </a>
                </li>
                <li>
                  <a href="#menu" className="hover:text-white">
                    Takeaway
                  </a>
                </li>
                <li>
                  <a href="#menu" className="hover:text-white">
                    Home Delivery
                  </a>
                </li>
                <li>
                  <a href="#reservation" className="hover:text-white">
                    Table Reservation
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Contact Us</h4>
              <ul className="space-y-2 text-xs text-[#CDBBA8]">
                <li className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#F5D393]" />
                  <span>{profile.phone}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#F5D393]" />
                  <span className="truncate">{profile.email}</span>
                </li>
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5D393]" />
                  <span>{profile.address}</span>
                </li>
              </ul>

              <div className="pt-2">
                <p className="text-xs font-bold text-white">Opening Hours</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#CDBBA8]">
                  <Clock className="h-3.5 w-3.5 text-[#F5D393]" />
                  <span>Mon - Sun: {profile.openingHours}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-[#4E311E] pt-6 text-center text-xs text-[#A8927E]">
            © 2026 {profile.name}. All rights reserved.
          </div>
        </div>
      </footer>

      {/* Floating Bottom Cart Button (Mobile & Desktop Quick Checkout) */}
      {cartItemCount > 0 && !cartOpen && (
        <div className="fixed bottom-5 right-5 z-40">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex items-center gap-3 rounded-full bg-[#4A2C18] px-5 py-3.5 text-xs font-bold text-white shadow-2xl transition-transform hover:scale-105 active:scale-95"
          >
            <ShoppingBag className="h-4 w-4 text-[#F5D393]" />
            <span>
              {cartItemCount} {cartItemCount === 1 ? 'Item' : 'Items'} • ₹{totalPayableRupees}
            </span>
          </button>
        </div>
      )}

      {/* Online Order Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col justify-between bg-[#FAF6F0] p-6 text-[#231810] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5D8C5] pb-4">
              <div>
                <h3 className="font-display text-lg font-extrabold">Your Online Order</h3>
                <p className="text-xs text-[#6E5D4F]">{profile.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-full bg-white p-1.5 text-[#5C4938]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 flex-1 space-y-3 overflow-y-auto">
              {cart.length === 0 ? (
                <div className="py-16 text-center text-xs text-[#6E5D4F]">
                  Your bag is empty. Add your favourite dishes from the menu!
                </div>
              ) : (
                cart.map(({ dish, quantity }) => (
                  <div
                    key={dish.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5D8C5] bg-white p-3"
                  >
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#F5EFE6]">
                      <DishImage
                        src={dish.imageUrl}
                        alt={dish.nameEn}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#231810]">{dish.nameEn}</p>
                      <p className="text-xs font-semibold text-[#8C5E35]">
                        ₹{dish.priceRupees * quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF6F0] px-2 py-1">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(dish.id, -1)}
                        className="p-1 text-[#4A2C18]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-xs font-bold">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(dish.id, 1)}
                        className="p-1 text-[#4A2C18]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}

              {cart.length > 0 && (
                <form
                  id="online-checkout-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setOrderConfirmation(
                      `Thank you ${guestName || 'Guest'}! Your ${orderType} order (₹${totalPayableRupees}) has been sent to ${profile.name}.`
                    );
                    setCart([]);
                    setCartOpen(false);
                  }}
                  className="space-y-2.5 border-t border-[#E5D8C5] pt-4"
                >
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setOrderType('takeaway')}
                      className={`rounded-xl border py-2 font-bold ${
                        orderType === 'takeaway'
                          ? 'border-[#4A2C18] bg-[#4A2C18] text-white'
                          : 'border-[#E5D8C5] bg-white text-[#231810]'
                      }`}
                    >
                      Takeaway Pickup
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderType('delivery')}
                      className={`rounded-xl border py-2 font-bold ${
                        orderType === 'delivery'
                          ? 'border-[#4A2C18] bg-[#4A2C18] text-white'
                          : 'border-[#E5D8C5] bg-white text-[#231810]'
                      }`}
                    >
                      Home Delivery
                    </button>
                  </div>

                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your Full Name"
                    className="h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3.5 text-xs focus:border-[#4A2C18] focus:outline-none"
                  />
                  <input
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Mobile Number (+91)"
                    className="h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3.5 text-xs focus:border-[#4A2C18] focus:outline-none"
                  />
                  {orderType === 'delivery' && (
                    <input
                      type="text"
                      required
                      value={guestAddress}
                      onChange={(e) => setGuestAddress(e.target.value)}
                      placeholder="Delivery Address & Landmark"
                      className="h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3.5 text-xs focus:border-[#4A2C18] focus:outline-none"
                    />
                  )}
                </form>
              )}
            </div>

            {cart.length > 0 && (
              <div className="space-y-3 border-t border-[#E5D8C5] pt-4">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[#6E5D4F]">
                    <span>Item Subtotal</span>
                    <span>₹{cartSubtotal}</span>
                  </div>
                  {promoApplied && (
                    <div className="flex justify-between font-semibold text-[#2E7D5B]">
                      <span>Flat 20% Online Offer</span>
                      <span>-₹{discountRupees}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 font-display text-base font-extrabold text-[#231810]">
                    <span>Total Payable</span>
                    <span>₹{totalPayableRupees}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  form="online-checkout-form"
                  className="w-full rounded-xl bg-[#4A2C18] py-3.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-[#361F10]"
                >
                  Place Online Order • ₹{totalPayableRupees}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table Reservation Modal */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#E5D8C5] bg-[#FAF6F0] p-6 text-[#231810] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5D8C5] pb-3">
              <h3 className="font-display text-lg font-extrabold">Confirm Table Reservation</h3>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="rounded-full bg-white p-1 text-[#5C4938]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {bookingConfirmed ? (
              <div className="space-y-4 py-6 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E6F4EC] text-[#2E7D5B]">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <p className="font-display text-base font-bold">
                  Table {selectedTableNumber} Reserved!
                </p>
                <p className="text-xs text-[#5C4938]">
                  We look forward to hosting <strong>{reserveName}</strong> ({reserveGuests}) on{' '}
                  <strong>{reserveDate}</strong> at <strong>{reserveTime}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(false)}
                  className="rounded-xl bg-[#4A2C18] px-6 py-2.5 text-xs font-bold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setBookingConfirmed(true);
                }}
                className="mt-4 space-y-3"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5C4938]">
                      Preferred Time
                    </label>
                    <select
                      value={reserveTime}
                      onChange={(e) => setReserveTime(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3 text-xs font-semibold"
                    >
                      <option value="01:00 PM">01:00 PM (Lunch)</option>
                      <option value="02:30 PM">02:30 PM (Lunch)</option>
                      <option value="07:30 PM">07:30 PM (Dinner)</option>
                      <option value="08:00 PM">08:00 PM (Prime Dinner)</option>
                      <option value="09:15 PM">09:15 PM (Late Dinner)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#5C4938]">
                      Select Table
                    </label>
                    <select
                      value={selectedTableNumber}
                      onChange={(e) => setSelectedTableNumber(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3 text-xs font-semibold"
                    >
                      {tables.length > 0 ? (
                        tables.map((t) => (
                          <option key={t.id} value={t.tableNumber}>
                            {t.tableNumber} ({t.floorZone} • {t.capacity} Seats)
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="T-01">T-01 (Main Dining • 4 Seats)</option>
                          <option value="T-02">T-02 (Cozy Corner • 2 Seats)</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <input
                  type="text"
                  required
                  value={reserveName}
                  onChange={(e) => setReserveName(e.target.value)}
                  placeholder="Guest Name"
                  className="h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3.5 text-xs focus:border-[#4A2C18] focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  value={reservePhone}
                  onChange={(e) => setReservePhone(e.target.value)}
                  placeholder="Phone Number (+91)"
                  className="h-10 w-full rounded-xl border border-[#E5D8C5] bg-white px-3.5 text-xs focus:border-[#4A2C18] focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#4A2C18] py-3 text-xs font-bold text-white hover:bg-[#361F10]"
                >
                  Confirm Table Booking ({reserveDate} • {reserveGuests})
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Restaurant Story Modal */}
      {storyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#E5D8C5] bg-[#FAF6F0] p-6 text-[#231810] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5D8C5] pb-3">
              <h3 className="font-display text-lg font-extrabold">Inside {profile.name}</h3>
              <button
                type="button"
                onClick={() => setStoryModalOpen(false)}
                className="rounded-full bg-white p-1 text-[#5C4938]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#5C4938]">
              <p>
                Every morning at <strong>{profile.name}</strong>, our chefs hand-roast whole
                spices, prepare fresh paneer and marinades, and slow-simmer signature gravies from
                scratch.
              </p>
              <p>
                At every table, guests can scan our smart QR menu to browse dishes in English,
                Bengali, or Hindi and send orders straight to our live kitchen stations.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}