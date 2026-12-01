import { describe, expect, it } from 'vitest';
import {
  computeTicketSlaSeverity,
  sortKdsTickets,
  type KdsTicketView,
} from '../../packages/order-engine/src';

function buildTicket(overrides: Partial<KdsTicketView>): KdsTicketView {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    orderId: '22222222-2222-2222-2222-222222222222',
    orderNumber: 'ORD-261130-0001',
    stationId: '33333333-3333-3333-3333-333333333333',
    stationType: 'tandoor',
    ticketNumber: 'ORD-261130-0001-TAN',
    tableLabel: 'Table T-04',
    status: 'pending',
    isPriority: false,
    targetPrepSeconds: 900,
    createdAt: '2026-11-30T14:00:00.000Z',
    acceptedAt: null,
    startedAt: null,
    readyAt: null,
    completedAt: null,
    items: [],
    ...overrides,
  };
}

describe('Kitchen Display System (KDS) SLA & Priority Engine', () => {
  it('classifies preparation timers into normal, warning (>=75% SLA), and overdue (>=100% SLA)', () => {
    expect(computeTicketSlaSeverity(300, 900)).toBe('normal');
    expect(computeTicketSlaSeverity(675, 900)).toBe('warning');
    expect(computeTicketSlaSeverity(900, 900)).toBe('overdue');
    expect(computeTicketSlaSeverity(1200, 900)).toBe('overdue');
  });

  it('pins rush/priority tickets ahead of standard tickets while maintaining FIFO order', () => {
    const olderNormal = buildTicket({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      tableLabel: 'Table T-01',
      isPriority: false,
      createdAt: '2026-11-30T14:00:00.000Z',
    });
    const newerNormal = buildTicket({
      id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      tableLabel: 'Table T-02',
      isPriority: false,
      createdAt: '2026-11-30T14:05:00.000Z',
    });
    const rushOrder = buildTicket({
      id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      tableLabel: 'Table VIP-1',
      isPriority: true,
      createdAt: '2026-11-30T14:08:00.000Z',
    });

    const sorted = sortKdsTickets([newerNormal, olderNormal, rushOrder]);
    expect(sorted[0]?.tableLabel).toBe('Table VIP-1');
    expect(sorted[1]?.tableLabel).toBe('Table T-01');
    expect(sorted[2]?.tableLabel).toBe('Table T-02');
  });
});