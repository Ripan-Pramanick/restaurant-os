export interface DemoTestimonial {
  id: string;
  guestLabel: string;
  occasionLabel: string;
  quote: string;
  sampleRating: string;
}

export const DEMO_TESTIMONIALS: DemoTestimonial[] = [
  {
    id: 'demo-note-1',
    guestLabel: 'Sample Guest Note A',
    occasionLabel: 'Evening Dinner • Illustrative Demo',
    quote:
      '“The warm lighting, unhurried pacing, and herb-seared mains made our evening feel genuinely special. Every course arrived hot and thoughtfully plated.”',
    sampleRating: '5.0 (Demo)',
  },
  {
    id: 'demo-note-2',
    guestLabel: 'Sample Guest Note B',
    occasionLabel: 'Weekend Lunch • Illustrative Demo',
    quote:
      '“From the fragrant saffron biryani to the warm chocolate lava cake, the balance of flavours and attentive table service stood out immediately.”',
    sampleRating: '4.9 (Demo)',
  },
  {
    id: 'demo-note-3',
    guestLabel: 'Sample Guest Note C',
    occasionLabel: 'Cafe & Dessert • Illustrative Demo',
    quote:
      '“A calm, refined space to slow down over freshly brewed drinks and handmade pasta. We look forward to returning with friends.”',
    sampleRating: '4.8 (Demo)',
  },
];