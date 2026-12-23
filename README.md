# ShopOS — Sales & Inventory Management System

A modern, full-stack Point of Sale (POS), inventory tracking, purchasing, and financial analytics system built with **Node.js**, **Express**, **PostgreSQL**, and a clean, themeable SaaS frontend.

## Key Features

- **Role-Based Access Control (RBAC)**: `admin`, `manager`, and `cashier` roles enforced across API and UI.
- **Executive Dashboard & Analytics**: Date-range presets (`Today`, `7D`, `30D`, `YTD`), KPI cards (Net Sales, Gross Profit, Expenses, Net Profit, Receivables, Inventory Value), Revenue vs. COGS trend chart, Expense breakdown, Payment mix, Low-Stock alerts (with one-click restock), and Top Selling products.
- **High-Speed POS Terminal**: Instant search (`/` shortcut), category filters, live cart with inline quantity controls, discount/tax/change calculation, atomic checkout with row-level locking, and printable invoices.
- **Sales & Invoice Management**: Search, status filtering (`Paid`, `Partial`, `Unpaid`, `Void`), summary metrics, **partial payment recording**, safe invoice voiding (restores stock atomically), and CSV export.
- **Inventory & Audit Trail**: Full product catalog CRUD, margin calculation, low-stock alert tab, stock adjustment modal with live preview, category management, and complete **Stock Movements audit log**.
- **Purchases (Multi-Item Restocking)**: Create multi-line purchase orders that atomically update stock quantities, unit costs, and audit logs.
- **Customers, Suppliers & Expenses**: Searchable directories with order/spend metrics, expense tracking with category totals, and CSV exports.
- **Modern UX**: Slate & Indigo design system, **Light & Dark themes**, collapsible mobile sidebar, custom accessible modals (zero browser `alert`/`confirm`/`prompt`), toast notifications, and live server health indicator.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   Copy `.env.example` to `.env` and fill in your PostgreSQL connection string and JWT secret.

3. **Initialize schema & seed demo data**
   ```bash
   npm run seed
   ```

4. **Start the server**
   ```bash
   npm run dev     # development with auto-reload
   npm start       # production
   ```

5. Open `http://localhost:4000` in your browser.

### Seeded Demo Accounts
| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@shop.com` | `Admin123!` |
| Manager | `manager@shop.com` | `Manager123!` |
| Cashier | `cashier@shop.com` | `Cashier123!` |

## Health Check & Documentation

- Readiness Probe: `GET /api/health`
- Full Architecture, ERD & Design Decisions: [ARCHITECTURE.md](./ARCHITECTURE.md)
