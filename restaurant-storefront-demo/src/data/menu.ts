export type MenuCategory = string;

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  description: string;
  demoPrice: number;
  sampleRating: string;
  dietary: 'Veg' | 'Non-Veg';
  prepMinutes: number;
  image: string;
  isSignature?: boolean;
  keyElements?: string[];
}

export const MENU_CATEGORIES: MenuCategory[] = [
  'All',
  'Starters',
  'Main Course',
  'Biryani',
  'Pasta',
  'Desserts',
  'Beverages',
];

export const MENU_ITEMS: MenuItem[] = [
  {
    id: 'sig-grilled-steak',
    name: 'Grilled Chicken Steak',
    category: 'Main Course',
    description:
      'Herb-marinated chicken breast seared over open flame with charred asparagus, blistered cherry tomatoes, and pan jus.',
    demoPrice: 499,
    sampleRating: '4.9 (Sample)',
    dietary: 'Non-Veg',
    prepMinutes: 20,
    image: '/images/dishes/grilled-steak.svg',
    isSignature: true,
    keyElements: ['Charred Asparagus', 'Roasted Pan Jus', 'Heirloom Tomatoes', 'Garden Thyme'],
  },
  {
    id: 'sig-alfredo-pasta',
    name: 'Creamy Alfredo Pasta',
    category: 'Pasta',
    description:
      'Silky handmade fettuccine folded into aged parmesan cream, roasted garlic, cracked black pepper, and fresh basil.',
    demoPrice: 349,
    sampleRating: '4.8 (Sample)',
    dietary: 'Veg',
    prepMinutes: 15,
    image: '/images/dishes/alfredo-pasta.svg',
    isSignature: true,
    keyElements: ['Aged Parmesan', 'Roasted Garlic', 'Sweet Basil', 'Cracked Pepper'],
  },
  {
    id: 'sig-chicken-biryani',
    name: 'Chicken Biryani',
    category: 'Biryani',
    description:
      'Fragrant saffron-infused basmati rice slow-sealed with tender spiced chicken, caramelized shallots, and mint.',
    demoPrice: 299,
    sampleRating: '4.9 (Sample)',
    dietary: 'Non-Veg',
    prepMinutes: 25,
    image: '/images/dishes/chicken-biryani.svg',
    isSignature: true,
    keyElements: ['Saffron Threads', 'Caramelized Shallots', 'Fresh Mint', 'Whole Cardamom'],
  },
  {
    id: 'sig-lava-cake',
    name: 'Chocolate Lava Cake',
    category: 'Desserts',
    description:
      'Warm dark cocoa fondant cake with a molten bittersweet ganache center, paired with chilled vanilla bean cream.',
    demoPrice: 199,
    sampleRating: '4.9 (Sample)',
    dietary: 'Veg',
    prepMinutes: 14,
    image: '/images/dishes/lava-cake.svg',
    isSignature: true,
    keyElements: ['70% Dark Cocoa', 'Vanilla Bean Cream', 'Berry Compote', 'Mint Leaf'],
  },
];