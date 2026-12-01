# RESTAURANT OS — System Architecture

## 1. Modular Monolith Topology
RESTAURANT OS is organized as a strict-TypeScript `pnpm` + `Turborepo` monorepo with 3 deployable Next.js 15+ applications and 10 shared domain/infrastructure packages:

- **`apps/web` (Port 3000)**:
  - `/t/[qrToken]` — Warm Ivory (`#F5F0E6`) Customer QR Ordering Web App (EN / BN / HI, variants, add-ons, live Realtime status, waiter/water/bill alerts).
  - `/admin/*` — Obsidian (`#111111`) & Champagne Gold (`#C6A15B`) Restaurant Owner ERP (Floor Plan & QR Rotation, Menu Studio, Inventory & Recipe Ledger, Procurement GRN, Delivery Dispatch, Staff & Payroll, CRM & Loyalty, Financial P&L, Advisory AI Insights).
  - `/platform` — SaaS Super Admin Control Plane (Tenants, Subscriptions, GMV Analytics, Tenant Suspension/Activation).
- **`apps/pos` (Port 3001)**: Dedicated Touchscreen POS & Billing PWA with IndexedDB offline mutation queue, floor plan merge/transfer, N-way split billing, ESC/POS thermal byte-stream generation, cash drawer kick pulse, and GST PDF 1.4 invoices.
- **`apps/kitchen` (Port 3002)**: Dedicated High-Contrast Kitchen Display System (KDS) PWA with station isolation (`hot_kitchen`, `chinese`, `tandoor`, `beverage`, `dessert`), live 1-second SLA timers, rush order pinning, and Web Audio chime alerts.

## 2. Security & Multi-Tenant Isolation Model
1. **Database-Level Row Level Security (RLS)**: Every tenant-owned table enforces `has_tenant_access(tenant_id)` and branch-scoped tables enforce `has_branch_access(tenant_id, branch_id)`.
2. **Station-Scoped Kitchen Access**: Kitchen chefs with `kitchen:operate` can only query and transition tickets matching `memberships.allowed_station_types`.
3. **Cryptographic QR Tokens**: Physical QR cards embed `v1.<tableId>.<nonce>.<hmac_sha256>`. Only the SHA-256 `token_hash` is stored in `table_qr_codes`. Rotating a table QR immediately invalidates prior cards.
4. **Integer Paise Accounting**: Every monetary column (`*_paise`) is `BIGINT` in PostgreSQL and branded `Paise` integer in TypeScript.
5. **Advisory-Only AI Governance**: `generateBranchAdvisoryAiReport` writes exclusively to `ai_insights` and `ai_forecasts` and has zero write paths to `invoices`, `payments`, `orders`, or `stock_movements`.