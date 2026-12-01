import { z } from 'zod';
import { kitchenStationTypeSchema } from './phase2';

const uuid = z.string().uuid('Invalid UUID');

export const ticketStatusSchema = z.enum([
  'pending',
  'accepted',
  'preparing',
  'ready',
  'completed',
  'cancelled',
]);

export const advanceKitchenTicketSchema = z.object({
  ticketId: uuid,
  nextStatus: z.enum(['accepted', 'preparing', 'ready', 'completed']),
});

export type AdvanceKitchenTicketInput = z.infer<typeof advanceKitchenTicketSchema>;

export const advanceKitchenTicketItemSchema = z.object({
  ticketItemId: uuid,
  nextStatus: z.enum(['preparing', 'ready']),
});

export type AdvanceKitchenTicketItemInput = z.infer<typeof advanceKitchenTicketItemSchema>;

export const kdsStationFilterSchema = z.union([z.literal('all'), kitchenStationTypeSchema]);

export type KdsStationFilter = z.infer<typeof kdsStationFilterSchema>;