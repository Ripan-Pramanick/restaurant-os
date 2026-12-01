import type { OrderStatus, SupportedLocale } from '@restaurant-os/types';

export interface LocalizedTextFields {
  nameEn: string;
  nameBn?: string | null;
  nameHi?: string | null;
}

export function pickLocalizedText(fields: LocalizedTextFields, locale: SupportedLocale): string {
  if (locale === 'bn' && fields.nameBn && fields.nameBn.trim().length > 0) {
    return fields.nameBn;
  }
  if (locale === 'hi' && fields.nameHi && fields.nameHi.trim().length > 0) {
    return fields.nameHi;
  }
  return fields.nameEn;
}

export const CUSTOMER_UI_STRINGS: Record<
  SupportedLocale,
  {
    tableBadge: string;
    searchPlaceholder: string;
    allCategories: string;
    vegOnly: string;
    nonVegOnly: string;
    addToOrder: string;
    customizeAndAdd: string;
    soldOut: string;
    viewCart: string;
    yourOrder: string;
    placeOrder: string;
    placingOrder: string;
    specialInstructionsPlaceholder: string;
    callWaiter: string;
    requestWater: string;
    extraPlate: string;
    requestBill: string;
    liveTrackingTitle: string;
    payOnlineUpi: string;
    payCashAtTable: string;
    payLaterEndOfMeal: string;
    loyaltyRewardLabel: string;
    orderStatuses: Record<OrderStatus, string>;
  }
> = {
  en: {
    tableBadge: 'Table',
    searchPlaceholder: 'Search dishes, ingredients...',
    allCategories: 'All',
    vegOnly: 'Pure Veg',
    nonVegOnly: 'Non-Veg',
    addToOrder: 'Add',
    customizeAndAdd: 'Add to Order',
    soldOut: 'Sold Out',
    viewCart: 'Review Order',
    yourOrder: 'Your Table Order',
    placeOrder: 'Send Order to Kitchen',
    placingOrder: 'Sending to Kitchen...',
    specialInstructionsPlaceholder: 'Cooking notes (e.g. less spicy, no onion)...',
    callWaiter: 'Call Waiter',
    requestWater: 'Water',
    extraPlate: 'Extra Plate',
    requestBill: 'Request Bill',
    liveTrackingTitle: 'Live Kitchen & Table Orders',
    payOnlineUpi: 'Pay Now (UPI / Card)',
    payCashAtTable: 'Cash Payment',
    payLaterEndOfMeal: 'Add to Table Tab',
    loyaltyRewardLabel: 'Phone for Loyalty Rewards (Optional)',
    orderStatuses: {
      placed: 'Order Received',
      accepted: 'Accepted by Kitchen',
      preparing: 'Chef Preparing',
      ready: 'Ready to Serve',
      served: 'Served at Table',
      completed: 'Completed',
      cancelled: 'Cancelled',
    },
  },
  bn: {
    tableBadge: 'টেবিল',
    searchPlaceholder: 'খাবার খুঁজুন...',
    allCategories: 'সব পদ',
    vegOnly: 'নিরামিষ',
    nonVegOnly: 'আমিষ',
    addToOrder: 'যোগ করুন',
    customizeAndAdd: 'অর্ডারে যোগ করুন',
    soldOut: 'শেষ হয়ে গেছে',
    viewCart: 'অর্ডার দেখুন',
    yourOrder: 'আপনার টেবিল অর্ডার',
    placeOrder: 'কিচেনে অর্ডার পাঠান',
    placingOrder: 'অর্ডার পাঠানো হচ্ছে...',
    specialInstructionsPlaceholder: 'বিশেষ নির্দেশ (যেমন: কম ঝাল, পেঁয়াজ ছাড়া)...',
    callWaiter: 'ওয়েটার ডাকুন',
    requestWater: 'জল দিন',
    extraPlate: 'অতিরিক্ত প্লেট',
    requestBill: 'বিল দিন',
    liveTrackingTitle: 'লাইভ অর্ডার স্ট্যাটাস',
    payOnlineUpi: 'অনলাইন পেমেন্ট (UPI)',
    payCashAtTable: 'নগদ পেমেন্ট',
    payLaterEndOfMeal: 'টেবিল বিলে যোগ করুন',
    loyaltyRewardLabel: 'লয়্যালটি পয়েন্টের জন্য ফোন নম্বর (ঐচ্ছিক)',
    orderStatuses: {
      placed: 'অর্ডার গৃহীত হয়েছে',
      accepted: 'কিচেন গ্রহণ করেছে',
      preparing: 'রান্না চলছে',
      ready: 'পরিবেশনের জন্য প্রস্তুত',
      served: 'টেবিলে পরিবেশিত',
      completed: 'সম্পন্ন',
      cancelled: 'বাতিল',
    },
  },
  hi: {
    tableBadge: 'टेबल',
    searchPlaceholder: 'व्यंजन खोजें...',
    allCategories: 'सभी',
    vegOnly: 'शुद्ध शाकाहारी',
    nonVegOnly: 'मांसाहारी',
    addToOrder: 'जोड़ें',
    customizeAndAdd: 'ऑर्डर में जोड़ें',
    soldOut: 'उपलब्ध नहीं',
    viewCart: 'ऑर्डर देखें',
    yourOrder: 'आपका टेबल ऑर्डर',
    placeOrder: 'किचन में ऑर्डर भेजें',
    placingOrder: 'ऑर्डर भेजा जा रहा है...',
    specialInstructionsPlaceholder: 'विशेष निर्देश (जैसे: कम तीखा, बिना प्याज)...',
    callWaiter: 'वेटर बुलाएं',
    requestWater: 'पानी मंगाएं',
    extraPlate: 'अतिरिक्त प्लेट',
    requestBill: 'बिल मंगाएं',
    liveTrackingTitle: 'लाइव ऑर्डर ट्रैकिंग',
    payOnlineUpi: 'ऑनलाइन भुगतान (UPI)',
    payCashAtTable: 'नकद भुगतान',
    payLaterEndOfMeal: 'टेबल बिल में जोड़ें',
    loyaltyRewardLabel: 'लॉयल्टी पॉइंट्स के लिए फ़ोन नंबर (वैकल्पिक)',
    orderStatuses: {
      placed: 'ऑर्डर प्राप्त हुआ',
      accepted: 'किचन ने स्वीकार किया',
      preparing: 'तैयार हो रहा है',
      ready: 'परोसने के लिए तैयार',
      served: 'टेबल पर परोसा गया',
      completed: 'पूर्ण',
      cancelled: 'रद्द',
    },
  },
};