# System Architecture — ShopOS (Sales & Inventory Management System)

## 1. Architectural Overview

ShopOS uses a **layered Clean Architecture** designed for reliability, maintainability, strict financial integrity, and zero build-step operational simplicity.

```mermaid
flowchart LR
    Client["Browser SPA (Vanilla JS + CSS Tokens)"] -->|"HTTPS / REST + Bearer JWT"| Sec["Security, CORS & Request ID"]
    Sec --> RL["Sliding-Window Rate Limiter"]
    RL --> Routes["Thin Express Route Controllers"]
    Routes --> Auth["JWT Auth & RBAC Middleware"]
    Auth --> Services["Domain Service Layer"]
    Services --> Valid["Input Validators & Money Math"]
    Services --> DB["PostgreSQL Pool (ACID Transactions + FOR UPDATE)"]
    Routes --> Err["Centralized Error Handler (AppError + PG Codes)"]
    Routes --> Health["GET /api/health Readiness Probe"]
```

## 2. Layer Responsibilities

| Layer | Directory | Responsibility |
| --- | --- | --- |
| **Config** | `src/config/` | Fail-fast environment validation (`env.js`), PostgreSQL pool & `withTransaction` helper (`db.js`). |
| **Middleware** | `src/middleware/` | Security headers & CSP, structured request logging with `X-Request-Id`, sliding-window rate limiting, JWT auth/RBAC, centralized error mapping. |
| **Utils** | `src/utils/` | Operational `AppError` hierarchy, Express 4 `asyncHandler`, reusable strict input validators. |
| **Services** | `src/services/` | Core business rules, ACID transactions, deadlock-safe pessimistic row locking, server-side pricing/profit calculations. |
| **Routes** | `src/routes/` | Thin HTTP controllers delegating directly to services and returning semantic status codes. |
| **App / Server** | `src/app.js`, `src/server.js` | Express factory decoupled from `http.Server` listener for testability, plus graceful shutdown on `SIGTERM`/`SIGINT`. |
| **Database** | `database/` | Idempotent DDL (`schema.sql`) with constraints/indexes and starter seed (`seed.js`). |
| **Presentation** | `public/` | Design-token-driven light/dark SaaS UI, modular API client (`api.js`), UI helpers (`utils.js`), event-delegated controller (`app.js`). |

## 3. Data Model (ERD)

```mermaid
erDiagram
    USERS ||--o{ INVOICES : creates
    USERS ||--o{ PURCHASES : records
    USERS ||--o{ STOCK_MOVEMENTS : performs
    USERS ||--o{ EXPENSES : logs
    CUSTOMERS ||--o{ INVOICES : places
    CATEGORIES ||--o{ PRODUCTS : classifies
    SUPPLIERS ||--o{ PRODUCTS : supplies
    SUPPLIERS ||--o{ PURCHASES : fulfills
    INVOICES ||--|{ INVOICE_ITEMS : contains
    PRODUCTS ||--o{ INVOICE_ITEMS : sold_in
    PURCHASES ||--|{ PURCHASE_ITEMS : contains
    PRODUCTS ||--o{ PURCHASE_ITEMS : restocked_in
    PRODUCTS ||--o{ STOCK_MOVEMENTS : tracked_by
```

## 4. Key System Design Principles Applied

1. **ACID & Concurrency Safety**:
   - Checkouts (`POST /api/sales/invoices`), voids (`POST /api/sales/invoices/:id/void`), payments (`POST /api/sales/invoices/:id/payment`), restocks (`POST /api/inventory/purchases`), and stock adjustments (`POST /api/inventory/products/:id/adjust`) execute inside `db.withTransaction()`.
   - Checkout locks products using `SELECT ... FOR UPDATE` in **sorted product ID order** to eliminate both overselling and deadlocks under concurrent load.
2. **Financial Integrity (Zero Client Trust)**:
   - Server always reads authoritative `selling_price` and `cost_price` from PostgreSQL and recomputes `subtotal`, `discount_amount`, `tax_amount`, `total_amount`, `amount_paid`, and `status`.
   - Duplicate line items in a cart are merged before stock validation.
3. **Immutable Stock Audit Trail**:
   - Every stock mutation appends a record to `stock_movements` (`sale`, `purchase`, `adjustment`, `return`) linked to the acting user and source reference.
4. **Defense-in-Depth Security**:
   - Bcrypt password hashing (configurable rounds, default 12), JWT authentication with expiration, strict RBAC (`admin`, `manager`, `cashier`), self-disable lockout guard, rate limiting on `/api/auth/login` and `/api`, CSP headers with **no `unsafe-inline` scripts**, zero inline `onclick` handlers in frontend, and complete HTML escaping on rendered strings.
5. **Observability & Operations**:
   - Structured JSON logging with `X-Request-Id` correlation.
   - `GET /api/health` readiness endpoint reporting DB latency, uptime, and status (`200` / `503`).
   - Graceful HTTP & DB pool draining on shutdown.
6. **Scalability Considerations**:
   - All hot-path and reporting columns are indexed (`schema.sql`).
   - Current in-memory rate limiter is suitable for a single instance; swap with Redis when scaling horizontally across multiple nodes.
