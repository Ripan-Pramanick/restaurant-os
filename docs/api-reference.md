# RESTAURANT OS — HTTP API & Transactional RPC Reference

## HTTP Route Handlers (`apps/web`)

### `POST /api/qr/orders`
Places a customer dine-in order from a scanned table QR token.
- **Rate Limit**: 20 requests / minute / IP.
- **Body**: `{ qrToken, idempotencyKey, items: [{ menuItemId, variantId?, modifierOptionIds, quantity, specialInstructions? }], paymentPreference, customerPhone?, customerName? }`
- **Guarantees**: Server-side price/availability verification, idempotent deduplication, active `table_session` reuse, and atomic kitchen station ticket creation.

### `POST /api/qr/service-request`
Triggers a real-time floor alert (`call_waiter`, `request_water`, `extra_plate`, `request_bill`).
- **Rate Limit**: 12 requests / minute / IP.
- **Body**: `{ qrToken, requestType, notes? }`

### `POST /api/webhooks/razorpay`
Idempotent Razorpay payment webhook handler.
- **Security**: Verifies `X-Razorpay-Signature` using `HMAC-SHA256` with `crypto.timingSafeEqual`.
- **Action**: Invokes `record_invoice_payment` using `rzp-wh-<payment_id>` idempotency key.

### `GET /api/health`
Returns service readiness and PostgreSQL connection latency.

## Transactional PostgreSQL RPCs
- `bootstrap_restaurant_tenant(...)` — Atomic tenant, trial subscription, 5 RBAC roles, branch, and 5 kitchen stations setup.
- `submit_customer_qr_order(...)` — ACID QR order + station ticket creation.
- `submit_pos_order(...)` — ACID POS dine-in/takeaway/delivery order + station ticket creation.
- `merge_or_transfer_tables(...)` — Atomic table session transfer or multi-table bill merge.
- `generate_session_invoice(...)` — Aggregates unbilled session/order items with CGST/SGST.
- `record_invoice_payment(...)` — Idempotent split/partial payment capture and automatic table release on full payment.
- `process_payment_refund(...)` — RBAC-audited refund processing and cash drawer adjustment.
- `deduct_order_inventory(...)` — Idempotent recipe explosion into `stock_movements`.
- `receive_purchase_order_goods(...)` — GRN stock receipt and weighted average cost recalculation.
- `earn_loyalty_points_for_order(...)` / `redeem_loyalty_reward(...)` / `reverse_loyalty_points_on_refund(...)` — Idempotent loyalty ledger operations.