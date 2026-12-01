export interface GalleryItem {
  id: string;
  title: string;
  category: 'Food' | 'Interior' | 'Chef' | 'Dining';
  caption: string;
  image: string;
  aspect: 'tall' | 'wide' | 'square';
}

export const RESTAURANT_CONFIG = {
  name: 'The Bistro Lounge',
  subtitle: 'Restaurant & Cafe',
  hero: {
    eyebrow: 'A PLACE TO SLOW DOWN & SAVOUR',
    heading: 'A Taste Worth Remembering.',
    description:
      'Exceptional food, beautiful moments, and an unforgettable dining experience.',
    primaryCta: 'Explore Our Menu',
    secondaryCta: 'Reserve a Table',
  },
  placeholders: {
    ratingLabel: '4.8 / 5.0',
    ratingSublabel: 'Guest Rating',
    openingHours: '10:00 AM – 11:00 PM',
    openingDays: 'Mon – Sun',
    address: '24 Park Street, Park Street Area, Kolkata, West Bengal 700016',
    phone: '+91 33 4000 0000',
    email: 'hello@thebistrolounge-kolkata.in',
    directionsHref: 'https://www.google.com/maps/search/?api=1&query=Park+Street+Kolkata+West+Bengal',
    directionsLabel: 'Get Directions (Kolkata)',
    mapEmbedUrl:
      'https://maps.google.com/maps?q=Park%20Street%2C%20Kolkata%2C%20West%20Bengal&t=&z=15&ie=UTF8&iwloc=&output=embed',
  },
  socialLinks: [
    { label: 'Instagram', href: '#contact' },
    { label: 'Facebook', href: '#contact' },
    { label: 'Journal', href: '#contact' },
  ],
  videos: {
    hero: {
      src: '/videos/restaurant-hero.mp4',
      poster: '/images/hero-poster.svg',
    },
    signatureDish: {
      src: '/videos/signature-dish.mp4',
      poster: '/images/signature-poster.svg',
    },
    chefCooking: {
      src: '/videos/chef-cooking.mp4',
      poster: '/images/chef-poster.svg',
    },
    foodPlating: {
      src: '/videos/food-plating.mp4',
      poster: '/images/plating-poster.svg',
    },
    restaurantInterior: {
      src: '/videos/restaurant-interior.mp4',
      poster: '/images/interior-poster.svg',
    },
  },
} as const;

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal-1',
    title: 'Herb-Crusted Signature Main',
    category: 'Food',
    caption: 'Plated on warm ivory porcelain with roasted seasonal vegetables.',
    image: '/images/dishes/grilled-steak.svg',
    aspect: 'wide',
  },
  {
    id: 'gal-2',
    title: 'Warm Candlelit Dining Room',
    category: 'Interior',
    caption: 'Soft amber pendant lighting and espresso timber tables.',
    image: '/images/gallery-interior.svg',
    aspect: 'tall',
  },
  {
    id: 'gal-3',
    title: 'Finishing Touches at the Pass',
    category: 'Chef',
    caption: 'Every dish inspected and garnished immediately prior to service.',
    image: '/images/gallery-chef.svg',
    aspect: 'square',
  },
  {
    id: 'gal-4',
    title: 'Saffron Dum Biryani',
    category: 'Food',
    caption: 'Aromatic long-grain basmati layered with warming spices.',
    image: '/images/dishes/chicken-biryani.svg',
    aspect: 'square',
  },
  {
    id: 'gal-5',
    title: 'Intimate Table Setting',
    category: 'Dining',
    caption: 'Crisp ivory linen and warm hospitality for unhurried evenings.',
    image: '/images/gallery-dining.svg',
    aspect: 'wide',
  },
  {
    id: 'gal-6',
    title: 'Dark Chocolate Lava Tart',
    category: 'Food',
    caption: 'Served warm alongside vanilla bean cream.',
    image: '/images/dishes/lava-cake.svg',
    aspect: 'tall',
  },
];