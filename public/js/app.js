/* =========================================================
   ShopOS Frontend Controller
   - Event-delegated (CSP-safe, zero inline onclick handlers)
   - Role-based navigation, theme-aware Chart.js visualizations
   - Custom modals, keyboard shortcuts, CSV export
   ========================================================= */

const VIEW_META = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Real-time sales, profit & loss, and inventory health",
  },
  pos: {
    title: "POS Terminal",
    subtitle: "Fast checkout with atomic stock protection",
  },
  invoices: {
    title: "Sales & Invoices",
    subtitle: "Browse history, record payments, void, and print receipts",
  },
  inventory: {
    title: "Inventory",
    subtitle: "Manage products, categories, alerts, and movement audit log",
  },
  purchases: {
    title: "Purchases (Restock)",
    subtitle: "Create multi-item supplier purchase orders",
  },
  records: {
    title: "Customers & Suppliers",
    subtitle: "Manage contact directories and account summaries",
  },
  expenses: {
    title: "Expenses",
    subtitle: "Track operating costs factored into net profit",
  },
  users: {
    title: "Staff & Access",
    subtitle: "Administer staff accounts and RBAC permissions",
  },
};

const state = {
  user: null,
  currentView: null,
  products: [],
  customers: [],
  suppliers: [],
  categories: [],
  invoices: [],
  expenses: [],
  lowStock: [],
  cart: [],
  posCategoryId: "",
  invoiceStatusFilter: "",
  inventoryTab: "catalog",
  poLines: [],
  charts: {},
  lastDashboardData: null,
  healthTimer: null,
  paidTouched: false,
};

const isManagerOrAdmin = () =>
  state.user && (state.user.role === "admin" || state.user.role === "manager");

// ---------- BOOTSTRAP ----------
async function initApp() {
  UI.applyTheme(UI.getTheme());
  bindGlobalEvents();
  setDatePreset("ytd");

  window.addEventListener("auth:logout", showLogin);
  window.addEventListener("theme:change", () => {
    if (state.currentView === "dashboard" && state.lastDashboardData) {
      renderCharts(state.lastDashboardData.charts);
    }
  });

  if (!API.getToken()) return showLogin();
  try {
    state.user = await API.me();
    await startSession();
  } catch {
    showLogin();
  }
}

function showLogin() {
  stopHealthPolling();
  document.getElementById("login-overlay").classList.remove("d-none");
  document.getElementById("app-shell").classList.add("d-none");
}

async function startSession() {
  document.getElementById("login-overlay").classList.add("d-none");
  document.getElementById("app-shell").classList.remove("d-none");

  document.getElementById("user-name").textContent = state.user.full_name;
  document.getElementById("user-role").textContent = state.user.role;
  document.getElementById("user-avatar").textContent = UI.initials(state.user.full_name);

  // Enforce RBAC visibility on navigation & role-gated controls
  document.querySelectorAll("[data-roles]").forEach((el) => {
    const allowed = el.dataset.roles.split(",").map((r) => r.trim());
    el.classList.toggle("d-none", !allowed.includes(state.user.role));
  });

  await loadCoreData();
  startHealthPolling();
  navigateTo(state.user.role === "cashier" ? "pos" : "dashboard");
}

async function loadCoreData() {
  const results = await Promise.allSettled([
    API.getProducts(),
    API.getCustomers(),
    API.getSuppliers(),
    API.getCategories(),
    API.getLowStock(),
  ]);
  state.products = results[0].status === "fulfilled" ? results[0].value : [];
  state.customers = results[1].status === "fulfilled" ? results[1].value : [];
  state.suppliers = results[2].status === "fulfilled" ? results[2].value : [];
  state.categories = results[3].status === "fulfilled" ? results[3].value : [];
  state.lowStock = results[4].status === "fulfilled" ? results[4].value : [];
  updateLowStockBadge();
}

function updateLowStockBadge() {
  const btn = document.getElementById("topbar-lowstock-btn");
  const countEl = document.getElementById("topbar-lowstock-count");
  if (!btn || !countEl) return;
  const count = state.lowStock.length;
  countEl.textContent = count;
  btn.classList.toggle("d-none", !(count > 0 && isManagerOrAdmin()));
  btn.classList.toggle("d-inline-flex", count > 0 && isManagerOrAdmin());
}

// ---------- HEALTH POLLING ----------
async function checkHealth() {
  const dot = document.getElementById("health-dot");
  const label = document.getElementById("health-label");
  if (!dot || !label) return;
  try {
    const res = await API.health();
    dot.className = "health-dot up";
    const latency = res.database?.latencyMs;
    label.textContent = latency !== undefined ? `Live · ${latency}ms` : "Live";
  } catch {
    dot.className = "health-dot down";
    label.textContent = "DB Offline";
  }
}

function startHealthPolling() {
  stopHealthPolling();
  checkHealth();
  state.healthTimer = setInterval(checkHealth, 30000);
}

function stopHealthPolling() {
  if (state.healthTimer) {
    clearInterval(state.healthTimer);
    state.healthTimer = null;
  }
}

// ---------- NAVIGATION ----------
async function navigateTo(view) {
  state.currentView = view;
  closeMobileSidebar();

  document.querySelectorAll(".view-section").forEach((s) => s.classList.add("d-none"));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));

  document.getElementById(`view-${view}`)?.classList.remove("d-none");
  document.querySelector(`.nav-btn[data-view="${view}"]`)?.classList.add("active");

  const meta = VIEW_META[view] || { title: view, subtitle: "" };
  document.getElementById("page-title").textContent = meta.title;
  document.getElementById("page-subtitle").textContent = meta.subtitle;

  try {
    if (view === "dashboard") await renderDashboard();
    if (view === "pos") renderPOS();
    if (view === "invoices") await renderInvoices();
    if (view === "inventory") await renderInventory();
    if (view === "purchases") await renderPurchases();
    if (view === "records") await renderRecords();
    if (view === "expenses") await renderExpenses();
    if (view === "users") await renderUsers();
  } catch (err) {
    UI.toast(err.message, "error");
  }
}

function openMobileSidebar() {
  document.getElementById("sidebar").classList.add("open");
  document.getElementById("sidebar-backdrop").classList.remove("d-none");
}

function closeMobileSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.add("d-none");
}

// ---------- GLOBAL EVENT BINDING ----------
function bindGlobalEvents() {
  // Theme toggle
  document.getElementById("theme-toggle-btn").addEventListener("click", () => {
    UI.applyTheme(UI.getTheme() === "dark" ? "light" : "dark");
  });

  // Mobile sidebar controls
  document.getElementById("sidebar-open-btn").addEventListener("click", openMobileSidebar);
  document.getElementById("sidebar-close-btn").addEventListener("click", closeMobileSidebar);
  document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

  // Topbar low-stock shortcut
  document.getElementById("topbar-lowstock-btn").addEventListener("click", () => {
    state.inventoryTab = "alerts";
    navigateTo("inventory");
  });

  // Sidebar nav
  document.getElementById("sidebar-nav").addEventListener("click", (e) => {
    const btn = e.target.closest(".nav-btn");
    if (btn && btn.dataset.view) navigateTo(btn.dataset.view);
  });

  // Password toggle on login
  document.getElementById("toggle-password-btn").addEventListener("click", (e) => {
    const input = document.getElementById("login-password");
    const icon = e.currentTarget.querySelector("i");
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    icon.className = showing ? "bi bi-eye" : "bi bi-eye-slash";
  });

  // Login submit
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("login-error");
    const errText = document.getElementById("login-error-text");
    const btn = document.getElementById("login-btn");
    errEl.classList.add("d-none");

    UI.setButtonLoading(btn, true, "Signing in...");
    try {
      const email = document.getElementById("login-email").value.trim();
      const password = document.getElementById("login-password").value;
      const { token, user } = await API.login(email, password);
      API.setToken(token);
      state.user = user;
      await startSession();
      UI.toast(`Welcome back, ${user.full_name}`, "success");
    } catch (err) {
      errText.textContent = err.message;
      errEl.classList.remove("d-none");
    } finally {
      UI.setButtonLoading(btn, false);
    }
  });

  // Logout
  document.getElementById("logout-btn").addEventListener("click", () => {
    API.setToken(null);
    state.user = null;
    state.cart = [];
    showLogin();
    UI.toast("Signed out safely", "info");
  });

  // Generic modal close buttons & backdrop click
  document.getElementById("app-modal-close").addEventListener("click", UI.closeModal);
  document.getElementById("app-modal").addEventListener("click", (e) => {
    if (e.target.id === "app-modal") UI.closeModal();
  });
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.closeModal)?.classList.add("d-none");
    });
  });
  document.getElementById("print-invoice-btn").addEventListener("click", () => window.print());

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      UI.closeModal();
      document.getElementById("invoice-modal")?.classList.add("d-none");
    }
    if (
      e.key === "/" &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    ) {
      if (state.currentView === "pos") {
        e.preventDefault();
        document.getElementById("pos-search")?.focus();
      } else if (state.currentView === "inventory") {
        e.preventDefault();
        document.getElementById("inventory-search")?.focus();
      } else if (state.currentView === "invoices") {
        e.preventDefault();
        document.getElementById("inv-search")?.focus();
      }
    }
  });

  // Dashboard events
  document.getElementById("dash-presets").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    document.querySelectorAll("#dash-presets .pill-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    setDatePreset(btn.dataset.preset);
    renderDashboard();
  });
  document.getElementById("dash-refresh").addEventListener("click", renderDashboard);
  document.getElementById("dash-goto-restock").addEventListener("click", () => {
    state.inventoryTab = "alerts";
    navigateTo("inventory");
  });

  // POS events
  document.getElementById("pos-search").addEventListener("input", UI.debounce(renderPOSProducts, 100));
  document.getElementById("pos-categories").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-cat-id]");
    if (!chip) return;
    state.posCategoryId = chip.dataset.catId;
    renderPOSCategories();
    renderPOSProducts();
  });
  document.getElementById("pos-products").addEventListener("click", (e) => {
    const tile = e.target.closest("[data-product-id]");
    if (tile && !tile.disabled) addToCart(Number(tile.dataset.productId));
  });
  document.getElementById("pos-cart").addEventListener("click", (e) => {
    const actionBtn = e.target.closest("[data-cart-action]");
    if (!actionBtn) return;
    const idx = Number(actionBtn.dataset.index);
    const action = actionBtn.dataset.cartAction;
    if (action === "inc") updateCartQty(idx, 1);
    if (action === "dec") updateCartQty(idx, -1);
    if (action === "remove") {
      state.cart.splice(idx, 1);
      renderCart();
      renderPOSProducts();
    }
  });
  document.getElementById("pos-clear-btn").addEventListener("click", () => {
    state.cart = [];
    state.paidTouched = false;
    renderCart();
    renderPOSProducts();
  });
  ["pos-discount", "pos-tax"].forEach((id) =>
    document.getElementById(id).addEventListener("input", () => {
      state.paidTouched = false;
      renderCartTotals();
    }),
  );
  document.getElementById("pos-paid").addEventListener("input", () => {
    state.paidTouched = true;
    renderCartTotals();
  });
  document.getElementById("pos-checkout-btn").addEventListener("click", handleCheckout);

  // Invoices events
  document.getElementById("inv-search").addEventListener("input", UI.debounce(renderInvoices, 220));
  document.getElementById("inv-status-filter").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-status]");
    if (!btn) return;
    state.invoiceStatusFilter = btn.dataset.status;
    document.querySelectorAll("#inv-status-filter .pill-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderInvoices();
  });
  document.getElementById("invoices-body").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-inv-action]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const action = btn.dataset.invAction;
    if (action === "view") openInvoiceReceipt(id);
    if (action === "pay") openRecordPaymentModal(id);
    if (action === "void") handleVoidInvoice(id);
  });
  document.getElementById("export-invoices-btn").addEventListener("click", exportInvoicesCsv);

  // Inventory events
  document.getElementById("inventory-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    state.inventoryTab = btn.dataset.tab;
    renderInventory();
  });
  document.getElementById("inventory-search").addEventListener("input", UI.debounce(renderInventoryCatalog, 120));
  document.getElementById("inventory-cat-filter").addEventListener("change", renderInventoryCatalog);
  document.getElementById("open-add-product-btn").addEventListener("click", () => openProductModal(null));
  document.getElementById("open-add-category-btn").addEventListener("click", openCategoryModal);
  document.getElementById("export-inventory-btn").addEventListener("click", exportInventoryCsv);
  document.getElementById("inv-products-body").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-prod-action]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.prodAction === "edit") {
      const product = state.products.find((p) => p.id === id);
      if (product) openProductModal(product);
    }
    if (btn.dataset.prodAction === "adjust") openAdjustStockModal(id);
  });
  document.getElementById("inv-alerts-body").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-restock-id]");
    if (!btn) return;
    const prod = state.products.find((p) => p.id === Number(btn.dataset.restockId));
    if (prod) {
      state.poLines = [
        {
          product_id: prod.id,
          quantity: Math.max(1, Number(prod.reorder_level) * 2 - Number(prod.stock_quantity)),
          unit_cost: Number(prod.cost_price),
        },
      ];
      navigateTo("purchases");
    }
  });

  // Purchases events
  document.getElementById("po-add-line-btn").addEventListener("click", () => {
    const first = state.products[0];
    state.poLines.push({
      product_id: first ? first.id : "",
      quantity: 1,
      unit_cost: first ? Number(first.cost_price) : 0,
    });
    renderPurchaseLines();
  });
  document.getElementById("po-lines-container").addEventListener("input", (e) => {
    const row = e.target.closest("[data-po-idx]");
    if (!row) return;
    const idx = Number(row.dataset.poIdx);
    const field = e.target.dataset.poField;
    if (!field) return;
    state.poLines[idx][field] = e.target.value;
    if (field === "product_id") {
      const p = state.products.find((item) => item.id === Number(e.target.value));
      if (p) {
        state.poLines[idx].unit_cost = Number(p.cost_price);
        row.querySelector('[data-po-field="unit_cost"]').value = Number(p.cost_price).toFixed(2);
      }
    }
    updatePurchaseTotalPreview();
  });
  document.getElementById("po-lines-container").addEventListener("click", (e) => {
    const removeBtn = e.target.closest("[data-po-remove]");
    if (!removeBtn) return;
    const idx = Number(removeBtn.dataset.poRemove);
    state.poLines.splice(idx, 1);
    renderPurchaseLines();
  });
  document.getElementById("add-purchase-form").addEventListener("submit", handleCreatePurchase);

  // Records events
  document.getElementById("open-add-customer-btn").addEventListener("click", openCustomerModal);
  document.getElementById("open-add-supplier-btn").addEventListener("click", openSupplierModal);

  // Expenses events
  document.getElementById("exp-filter-btn").addEventListener("click", renderExpenses);
  document.getElementById("open-add-expense-btn").addEventListener("click", openExpenseModal);
  document.getElementById("export-expenses-btn").addEventListener("click", exportExpensesCsv);
  document.getElementById("expenses-body").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-exp-delete]");
    if (!btn) return;
    const ok = await UI.confirm({
      title: "Delete Expense",
      message: "Remove this expense entry permanently? This will recalculate Net Profit.",
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      await API.deleteExpense(Number(btn.dataset.expDelete));
      await renderExpenses();
      UI.toast("Expense removed", "success");
    } catch (err) {
      UI.toast(err.message, "error");
    }
  });

  // Users events
  document.getElementById("open-add-user-btn").addEventListener("click", openAddUserModal);
  document.getElementById("users-body").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-user-toggle]");
    if (!btn) return;
    const id = Number(btn.dataset.userToggle);
    const nextActive = btn.dataset.nextActive === "true";
    const ok = await UI.confirm({
      title: nextActive ? "Enable Staff Account" : "Disable Staff Account",
      message: nextActive
        ? "Restore workspace access for this staff member?"
        : "This staff member will be blocked from signing in until re-enabled.",
      confirmText: nextActive ? "Enable" : "Disable",
      variant: nextActive ? "success" : "danger",
    });
    if (!ok) return;
    try {
      await API.toggleUserStatus(id, nextActive);
      await renderUsers();
      UI.toast(nextActive ? "Account enabled" : "Account disabled", "success");
    } catch (err) {
      UI.toast(err.message, "error");
    }
  });
}

// ---------- DASHBOARD ----------
function setDatePreset(preset) {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  let start = end;
  if (preset === "7d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    start = d.toISOString().slice(0, 10);
  } else if (preset === "30d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    start = d.toISOString().slice(0, 10);
  } else if (preset === "ytd") {
    start = `${now.getFullYear()}-01-01`;
  }
  document.getElementById("dash-start").value = start;
  document.getElementById("dash-end").value = end;
}

async function renderDashboard() {
  const start = document.getElementById("dash-start").value;
  const end = document.getElementById("dash-end").value;

  const [pnl, overview, charts, lowStock] = await Promise.all([
    API.getProfitLoss(start, end),
    API.getAnalyticsOverview(),
    API.getCharts(start, end),
    API.getLowStock(),
  ]);

  state.lowStock = lowStock;
  state.lastDashboardData = { pnl, overview, charts, lowStock };
  updateLowStockBadge();

  const inv = overview.inventory || {};
  const kpis = [
    {
      label: "Net Sales",
      value: UI.fmtCurrency(pnl.net_sales),
      meta: `${pnl.invoice_count} invoice(s) in period`,
      icon: "bi-cash-stack",
      tone: "brand",
    },
    {
      label: "Gross Profit",
      value: UI.fmtCurrency(pnl.gross_profit),
      meta: `${Number(pnl.gross_margin_pct || 0).toFixed(1)}% gross margin`,
      icon: "bi-graph-up-arrow",
      tone: "success",
    },
    {
      label: "Operating Expenses",
      value: UI.fmtCurrency(pnl.total_expenses),
      meta: `COGS: ${UI.fmtCurrency(pnl.cogs)}`,
      icon: "bi-wallet2",
      tone: "warning",
    },
    {
      label: "Net Profit",
      value: UI.fmtCurrency(pnl.net_profit),
      meta: `${Number(pnl.net_margin_pct || 0).toFixed(1)}% net margin`,
      icon: "bi-award",
      tone: pnl.net_profit >= 0 ? "success" : "danger",
    },
    {
      label: "Receivables",
      value: UI.fmtCurrency(pnl.total_receivables),
      meta: `Collected: ${UI.fmtCurrency(pnl.total_collected)}`,
      icon: "bi-clock-history",
      tone: "info",
    },
    {
      label: "Stock Valuation",
      value: UI.fmtCurrency(inv.inventory_cost_value),
      meta: `${inv.total_units || 0} units across ${inv.total_products || 0} SKUs`,
      icon: "bi-box-seam",
      tone: "brand",
    },
  ];

  document.getElementById("kpi-grid").innerHTML = kpis
    .map(
      (k) => `
      <div class="col-sm-6 col-xl-4">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div>
              <div class="kpi-label">${UI.esc(k.label)}</div>
              <div class="kpi-value">${UI.esc(k.value)}</div>
              <div class="kpi-meta">${UI.esc(k.meta)}</div>
            </div>
            <div class="kpi-icon ${k.tone}"><i class="bi ${k.icon}"></i></div>
          </div>
        </div>
      </div>`,
    )
    .join("");

  renderCharts(charts);

  document.getElementById("low-stock-body").innerHTML = lowStock.length
    ? lowStock
        .slice(0, 8)
        .map(
          (p) => `
          <tr>
            <td>
              <div class="fw-semibold">${UI.esc(p.name)}</div>
              <div class="small text-muted-token">${UI.esc(p.sku)}</div>
            </td>
            <td class="text-danger fw-bold tabular-nums">${p.stock_quantity}</td>
            <td class="tabular-nums text-muted-token">${p.reorder_level}</td>
            <td>${UI.esc(p.supplier_name || "-")}</td>
          </tr>`,
        )
        .join("")
    : UI.emptyRow(4, "All products are sufficiently stocked", "bi-check2-circle");

  const top = overview.top_products || [];
  const maxRev = Math.max(...top.map((p) => Number(p.revenue || 0)), 1);
  document.getElementById("top-products-body").innerHTML = top.length
    ? top
        .slice(0, 8)
        .map((p) => {
          const pct = Math.round((Number(p.revenue || 0) / maxRev) * 100);
          return `
            <tr>
              <td>
                <div class="fw-semibold">${UI.esc(p.name)}</div>
                <div class="thin-progress"><div class="thin-progress-bar" style="width:${pct}%"></div></div>
              </td>
              <td class="text-end tabular-nums">${p.units_sold}</td>
              <td class="text-end fw-semibold tabular-nums">${UI.fmtCurrency(p.revenue)}</td>
            </tr>`;
        })
        .join("")
    : UI.emptyRow(3, "No sales recorded yet", "bi-bar-chart");
}

function renderCharts(charts) {
  const isDark = UI.getTheme() === "dark";
  const textColor = isDark ? "#cbd5e1" : "#475569";
  const gridColor = isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.06)";

  if (state.charts.trend) state.charts.trend.destroy();
  const trendCtx = document.getElementById("chart-trend");
  state.charts.trend = new Chart(trendCtx, {
    type: "line",
    data: {
      labels: (charts.daily_trend || []).map((d) => String(d.day).slice(0, 10)),
      datasets: [
        {
          label: "Revenue",
          data: (charts.daily_trend || []).map((d) => Number(d.revenue)),
          borderColor: "#6366f1",
          backgroundColor: "rgba(99, 102, 241, 0.14)",
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointRadius: 3,
        },
        {
          label: "COGS",
          data: (charts.daily_trend || []).map((d) => Number(d.cogs)),
          borderColor: "#f59e0b",
          backgroundColor: "rgba(245, 158, 11, 0.08)",
          fill: true,
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { labels: { color: textColor, usePointStyle: true } },
      },
      scales: {
        x: { ticks: { color: textColor }, grid: { display: false } },
        y: {
          ticks: {
            color: textColor,
            callback: (v) => `$${v}`,
          },
          grid: { color: gridColor },
          beginAtZero: true,
        },
      },
    },
  });

  if (state.charts.expenses) state.charts.expenses.destroy();
  const expData = charts.expense_breakdown || [];
  state.charts.expenses = new Chart(document.getElementById("chart-expenses"), {
    type: "doughnut",
    data: {
      labels: expData.length ? expData.map((e) => e.category) : ["No Expenses"],
      datasets: [
        {
          data: expData.length ? expData.map((e) => Number(e.total)) : [1],
          backgroundColor: expData.length
            ? ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0ea5e9", "#a855f7"]
            : [isDark ? "#1e293b" : "#e2e8f0"],
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      cutout: "66%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: textColor, usePointStyle: true, padding: 14 },
        },
      },
    },
  });
}

// ---------- POS TERMINAL ----------
function renderPOS() {
  document.getElementById("pos-customer").innerHTML =
    '<option value="">Walk-in Customer</option>' +
    state.customers
      .map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`)
      .join("");
  renderPOSCategories();
  renderPOSProducts();
  renderCart();
}

function renderPOSCategories() {
  const container = document.getElementById("pos-categories");
  const chips = [
    `<button type="button" class="chip-btn ${state.posCategoryId === "" ? "active" : ""}" data-cat-id="">All Items</button>`,
    ...state.categories.map(
      (c) =>
        `<button type="button" class="chip-btn ${String(state.posCategoryId) === String(c.id) ? "active" : ""}" data-cat-id="${c.id}">${UI.esc(c.name)}</button>`,
    ),
  ];
  container.innerHTML = chips.join("");
}

function renderPOSProducts() {
  const q = document.getElementById("pos-search").value.trim().toLowerCase();
  const filtered = state.products.filter((p) => {
    const matchesCat =
      !state.posCategoryId || String(p.category_id) === String(state.posCategoryId);
    const matchesQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.category_name || "").toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const grid = document.getElementById("pos-products");
  if (!filtered.length) {
    grid.innerHTML = `<div class="surface-card empty-state" style="grid-column:1/-1"><i class="bi bi-search"></i><div>No matching products found</div></div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const inCart = state.cart.find((c) => c.product_id === p.id);
      const out = Number(p.stock_quantity) <= 0;
      const low = !out && Number(p.stock_quantity) <= Number(p.reorder_level || 5);
      return `
        <button type="button" data-product-id="${p.id}" ${out ? "disabled" : ""}
          class="product-tile ${inCart ? "in-cart" : ""}">
          ${inCart ? `<span class="tile-qty-badge tabular-nums">${inCart.quantity}</span>` : ""}
          <div>
            <div class="d-flex justify-content-between align-items-center gap-1 mb-1">
              <span class="text-muted-token" style="font-size:0.7rem">${UI.esc(p.sku)}</span>
              ${p.category_name ? `<span class="small text-muted-token text-truncate" style="font-size:0.68rem">${UI.esc(p.category_name)}</span>` : ""}
            </div>
            <div class="fw-semibold" style="font-size:0.9rem; line-height:1.25">${UI.esc(p.name)}</div>
          </div>
          <div class="d-flex justify-content-between align-items-center mt-3">
            <span class="fw-bold text-primary tabular-nums">${UI.fmtCurrency(p.selling_price)}</span>
            <span class="badge rounded-pill tabular-nums ${
              out ? "text-bg-danger" : low ? "text-bg-warning" : "text-bg-secondary"
            }">${out ? "Out" : `${p.stock_quantity} left`}</span>
          </div>
        </button>`;
    })
    .join("");
}

function addToCart(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;
  const existing = state.cart.find((c) => c.product_id === productId);
  if (existing) {
    if (existing.quantity >= Number(product.stock_quantity)) {
      return UI.toast(`Only ${product.stock_quantity} in stock`, "error");
    }
    existing.quantity += 1;
  } else {
    if (Number(product.stock_quantity) <= 0) {
      return UI.toast("Product is out of stock", "error");
    }
    state.cart.push({
      product_id: product.id,
      name: product.name,
      unit_price: Number(product.selling_price),
      quantity: 1,
    });
  }
  state.paidTouched = false;
  renderCart();
  renderPOSProducts();
}

function updateCartQty(idx, delta) {
  const item = state.cart[idx];
  if (!item) return;
  const product = state.products.find((p) => p.id === item.product_id);
  const next = item.quantity + delta;
  if (next <= 0) {
    state.cart.splice(idx, 1);
  } else if (product && next > Number(product.stock_quantity)) {
    return UI.toast(`Max available stock is ${product.stock_quantity}`, "error");
  } else {
    item.quantity = next;
  }
  state.paidTouched = false;
  renderCart();
  renderPOSProducts();
}

function computeCartTotals() {
  const subtotal = state.cart.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const discountRaw = Math.max(0, Number(document.getElementById("pos-discount").value || 0));
  const discount = Math.min(discountRaw, subtotal);
  const taxRate = Math.max(0, Number(document.getElementById("pos-tax").value || 0)) / 100;
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * taxRate;
  const total = taxable + tax;
  return { subtotal, discount, taxRate, tax, total };
}

function renderCart() {
  const cartCount = state.cart.reduce((s, i) => s + i.quantity, 0);
  document.getElementById("pos-cart-count").textContent = cartCount;

  const listEl = document.getElementById("pos-cart");
  listEl.innerHTML = state.cart.length
    ? state.cart
        .map(
          (item, idx) => `
          <div class="cart-item">
            <div class="min-w-0 flex-grow-1">
              <div class="fw-semibold small text-truncate">${UI.esc(item.name)}</div>
              <div class="small text-muted-token tabular-nums">${UI.fmtCurrency(item.unit_price)} each</div>
            </div>
            <div class="d-flex align-items-center gap-2">
              <div class="qty-stepper">
                <button type="button" data-cart-action="dec" data-index="${idx}" aria-label="Decrease">−</button>
                <span>${item.quantity}</span>
                <button type="button" data-cart-action="inc" data-index="${idx}" aria-label="Increase">+</button>
              </div>
              <button type="button" data-cart-action="remove" data-index="${idx}"
                class="btn btn-link btn-sm text-danger p-0" aria-label="Remove">
                <i class="bi bi-trash3"></i>
              </button>
            </div>
          </div>`,
        )
        .join("")
    : `<div class="empty-state py-4"><i class="bi bi-bag"></i><div class="small">Tap products to add to cart</div></div>`;

  renderCartTotals();
}

function renderCartTotals() {
  const { subtotal, discount, tax, total } = computeCartTotals();
  document.getElementById("pos-subtotal").textContent = UI.fmtCurrency(subtotal);
  document.getElementById("pos-discount-display").textContent = `-${UI.fmtCurrency(discount)}`;
  document.getElementById("pos-tax-display").textContent = UI.fmtCurrency(tax);
  document.getElementById("pos-total").textContent = UI.fmtCurrency(total);

  const paidInput = document.getElementById("pos-paid");
  if (!state.paidTouched) {
    paidInput.value = total.toFixed(2);
  }
  const paid = Number(paidInput.value || 0);
  const diff = paid - total;
  const changeRow = document.getElementById("pos-change-row");
  const changeLabel = document.getElementById("pos-change-label");
  const changeVal = document.getElementById("pos-change-val");

  if (state.cart.length > 0 && Math.abs(diff) >= 0.01) {
    changeRow.classList.remove("d-none");
    if (diff > 0) {
      changeLabel.textContent = "Change Due";
      changeVal.className = "fw-semibold tabular-nums text-success";
      changeVal.textContent = UI.fmtCurrency(diff);
    } else {
      changeLabel.textContent = "Balance Remaining";
      changeVal.className = "fw-semibold tabular-nums text-warning";
      changeVal.textContent = UI.fmtCurrency(Math.abs(diff));
    }
  } else {
    changeRow.classList.add("d-none");
  }
}

async function handleCheckout() {
  if (!state.cart.length) {
    return UI.toast("Add at least one item to the cart first", "error");
  }
  const btn = document.getElementById("pos-checkout-btn");
  btn.disabled = true;

  try {
    const { discount, taxRate } = computeCartTotals();
    const res = await API.createInvoice({
      customer_id: document.getElementById("pos-customer").value || null,
      items: state.cart.map(({ product_id, quantity }) => ({ product_id, quantity })),
      discount_amount: discount,
      tax_rate: taxRate,
      amount_paid: Number(document.getElementById("pos-paid").value || 0),
      payment_method: document.getElementById("pos-method").value,
    });

    state.cart = [];
    state.paidTouched = false;
    document.getElementById("pos-discount").value = "0";
    await loadCoreData();
    renderPOS();
    UI.toast(`Invoice ${res.invoice.invoice_number} completed`, "success");
    await openInvoiceReceipt(res.invoice.id);
  } catch (err) {
    UI.toast(err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

// ---------- INVOICES ----------
async function renderInvoices() {
  const q = document.getElementById("inv-search").value.trim();
  const invoices = await API.getInvoices({ status: state.invoiceStatusFilter, q });
  state.invoices = invoices;

  const activeInvoices = invoices.filter((i) => i.status !== "void");
  const totalBilled = activeInvoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);
  const totalPaid = activeInvoices.reduce((s, i) => s + Number(i.amount_paid || 0), 0);
  const balance = Math.max(0, totalBilled - totalPaid);

  document.getElementById("invoices-summary").innerHTML = [
    ["Invoices Shown", invoices.length, "bi-receipt", "brand"],
    ["Total Billed", UI.fmtCurrency(totalBilled), "bi-currency-dollar", "info"],
    ["Collected", UI.fmtCurrency(totalPaid), "bi-check-circle", "success"],
    ["Outstanding Balance", UI.fmtCurrency(balance), "bi-hourglass-split", "warning"],
  ]
    .map(
      ([label, val, icon, tone]) => `
      <div class="col-6 col-xl-3">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <div class="kpi-label">${label}</div>
              <div class="kpi-value" style="font-size:1.3rem">${val}</div>
            </div>
            <div class="kpi-icon ${tone}"><i class="bi ${icon}"></i></div>
          </div>
        </div>
      </div>`,
    )
    .join("");

  document.getElementById("invoices-body").innerHTML = invoices.length
    ? invoices
        .map((inv) => {
          const canPay = inv.status === "partial" || inv.status === "unpaid";
          const canVoid = inv.status !== "void" && isManagerOrAdmin();
          return `
            <tr>
              <td class="fw-semibold tabular-nums">${UI.esc(inv.invoice_number)}</td>
              <td class="small text-muted-token">${UI.fmtDateTime(inv.created_at)}</td>
              <td>${UI.esc(inv.customer_name || "Walk-in")}</td>
              <td>${UI.esc(inv.cashier_name)}</td>
              <td class="text-end tabular-nums fw-semibold">${UI.fmtCurrency(inv.total_amount)}</td>
              <td class="text-end tabular-nums">${UI.fmtCurrency(inv.amount_paid)}</td>
              <td>${UI.statusBadge(inv.status)}</td>
              <td class="text-end text-nowrap">
                <button type="button" data-inv-action="view" data-id="${inv.id}" class="btn btn-soft btn-sm py-0 px-2">
                  <i class="bi bi-printer me-1"></i>Receipt
                </button>
                ${
                  canPay
                    ? `<button type="button" data-inv-action="pay" data-id="${inv.id}" class="btn btn-outline-success btn-sm py-0 px-2 ms-1">Pay</button>`
                    : ""
                }
                ${
                  canVoid
                    ? `<button type="button" data-inv-action="void" data-id="${inv.id}" class="btn btn-outline-danger btn-sm py-0 px-2 ms-1">Void</button>`
                    : ""
                }
              </td>
            </tr>`;
        })
        .join("")
    : UI.emptyRow(8, "No invoices match your filter", "bi-receipt-cutoff");
}

async function openInvoiceReceipt(id) {
  try {
    const inv = await API.getInvoiceDetails(id);
    document.getElementById("invoice-print-area").innerHTML = `
      <div class="d-flex justify-content-between align-items-start border-bottom pb-3 mb-3">
        <div>
          <h4 class="fw-bold mb-1">ShopOS Receipt</h4>
          <div class="text-muted small tabular-nums">${UI.esc(inv.invoice_number)}</div>
          <div class="mt-1">${UI.statusBadge(inv.status)}</div>
        </div>
        <div class="text-end small">
          <div><strong>Date:</strong> ${UI.fmtDateTime(inv.created_at)}</div>
          <div><strong>Customer:</strong> ${UI.esc(inv.customer_name || "Walk-in")}</div>
          <div><strong>Cashier:</strong> ${UI.esc(inv.cashier_name)}</div>
        </div>
      </div>
      <table class="table table-sm mb-3">
        <thead>
          <tr>
            <th>Item</th>
            <th class="text-end">Qty</th>
            <th class="text-end">Unit</th>
            <th class="text-end">Total</th>
          </tr>
        </thead>
        <tbody>
          ${inv.items
            .map(
              (i) => `
              <tr>
                <td>
                  <div class="fw-medium">${UI.esc(i.product_name)}</div>
                  <div class="small text-muted">${UI.esc(i.sku || "")}</div>
                </td>
                <td class="text-end tabular-nums">${i.quantity}</td>
                <td class="text-end tabular-nums">${UI.fmtCurrency(i.unit_price)}</td>
                <td class="text-end tabular-nums fw-medium">${UI.fmtCurrency(i.line_total)}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
      <div class="ms-auto" style="max-width: 260px">
        <div class="d-flex justify-content-between small mb-1">
          <span class="text-muted">Subtotal</span>
          <span class="tabular-nums">${UI.fmtCurrency(inv.subtotal)}</span>
        </div>
        <div class="d-flex justify-content-between small mb-1">
          <span class="text-muted">Discount</span>
          <span class="tabular-nums">-${UI.fmtCurrency(inv.discount_amount)}</span>
        </div>
        <div class="d-flex justify-content-between small mb-2">
          <span class="text-muted">Tax</span>
          <span class="tabular-nums">${UI.fmtCurrency(inv.tax_amount)}</span>
        </div>
        <div class="d-flex justify-content-between fs-5 fw-bold border-top pt-2">
          <span>Total</span>
          <span class="tabular-nums">${UI.fmtCurrency(inv.total_amount)}</span>
        </div>
        <div class="d-flex justify-content-between small text-muted mt-1">
          <span>Paid (${UI.esc(String(inv.payment_method).replace("_", " "))})</span>
          <span class="tabular-nums">${UI.fmtCurrency(inv.amount_paid)}</span>
        </div>
      </div>
    `;
    document.getElementById("invoice-modal").classList.remove("d-none");
  } catch (err) {
    UI.toast(err.message, "error");
  }
}

function openRecordPaymentModal(id) {
  const inv = state.invoices.find((i) => i.id === id);
  if (!inv) return;
  const remaining = Math.max(0, Number(inv.total_amount) - Number(inv.amount_paid));

  UI.openModal({
    title: `Record Payment — ${inv.invoice_number}`,
    bodyHtml: `
      <form id="modal-pay-form">
        <div class="alert alert-light border small mb-3">
          Total: <strong class="tabular-nums">${UI.fmtCurrency(inv.total_amount)}</strong> ·
          Paid: <strong class="tabular-nums">${UI.fmtCurrency(inv.amount_paid)}</strong> ·
          Balance: <strong class="text-danger tabular-nums">${UI.fmtCurrency(remaining)}</strong>
        </div>
        <label class="form-label small fw-semibold">Payment Amount ($)</label>
        <input name="amount" type="number" step="0.01" min="0.01" max="${remaining.toFixed(2)}"
          value="${remaining.toFixed(2)}" required class="form-control tabular-nums" />
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-pay-form" class="btn btn-brand btn-sm">Apply Payment</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-pay-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const amount = Number(new FormData(e.target).get("amount"));
        try {
          await API.recordPayment(id, amount);
          UI.closeModal();
          await renderInvoices();
          UI.toast("Payment recorded successfully", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

async function handleVoidInvoice(id) {
  const ok = await UI.confirm({
    title: "Void Invoice & Restore Stock",
    message:
      "This marks the invoice as void and atomically returns all sold quantities back to inventory.",
    confirmText: "Void Invoice",
  });
  if (!ok) return;
  try {
    await API.voidInvoice(id);
    await loadCoreData();
    await renderInvoices();
    UI.toast("Invoice voided and stock restored", "success");
  } catch (err) {
    UI.toast(err.message, "error");
  }
}

function exportInvoicesCsv() {
  UI.exportCsv(
    `invoices-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Invoice #", "Date", "Customer", "Cashier", "Total", "Paid", "Method", "Status"],
    state.invoices.map((i) => [
      i.invoice_number,
      String(i.created_at).slice(0, 19),
      i.customer_name || "Walk-in",
      i.cashier_name,
      i.total_amount,
      i.amount_paid,
      i.payment_method,
      i.status,
    ]),
  );
  UI.toast("Exported invoices CSV", "info");
}

// ---------- INVENTORY ----------
async function renderInventory() {
  document.querySelectorAll("#inventory-tabs .pill-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === state.inventoryTab);
  });

  ["catalog", "alerts", "movements", "categories"].forEach((tab) => {
    document
      .getElementById(`inv-tab-${tab}`)
      .classList.toggle("d-none", state.inventoryTab !== tab);
  });

  if (state.inventoryTab === "catalog") {
    const catSelect = document.getElementById("inventory-cat-filter");
    const prev = catSelect.value;
    catSelect.innerHTML =
      '<option value="">All Categories</option>' +
      state.categories
        .map((c) => `<option value="${c.id}">${UI.esc(c.name)}</option>`)
        .join("");
    catSelect.value = prev;
    renderInventoryCatalog();
  } else if (state.inventoryTab === "alerts") {
    const alerts = await API.getLowStock();
    state.lowStock = alerts;
    updateLowStockBadge();
    document.getElementById("inv-alerts-body").innerHTML = alerts.length
      ? alerts
          .map(
            (p) => `
            <tr>
              <td class="tabular-nums small text-muted-token">${UI.esc(p.sku)}</td>
              <td class="fw-semibold">${UI.esc(p.name)}</td>
              <td>${UI.esc(p.supplier_name || "-")}</td>
              <td class="text-end text-danger fw-bold tabular-nums">${p.stock_quantity}</td>
              <td class="text-end tabular-nums">${p.reorder_level}</td>
              <td class="text-end">
                <button type="button" data-restock-id="${p.id}" class="btn btn-brand btn-sm py-0 px-2">Restock</button>
              </td>
            </tr>`,
          )
          .join("")
      : UI.emptyRow(6, "No low-stock alerts right now", "bi-check2-circle");
  } else if (state.inventoryTab === "movements") {
    const movements = await API.getMovements();
    document.getElementById("inv-movements-body").innerHTML = movements.length
      ? movements
          .map(
            (m) => `
            <tr>
              <td class="small text-muted-token">${UI.fmtDateTime(m.created_at)}</td>
              <td>
                <div class="fw-semibold">${UI.esc(m.product_name)}</div>
                <div class="small text-muted-token">${UI.esc(m.sku)}</div>
              </td>
              <td>${UI.statusBadge(m.movement_type)}</td>
              <td class="text-end fw-bold tabular-nums ${Number(m.quantity_change) >= 0 ? "text-success" : "text-danger"}">
                ${Number(m.quantity_change) >= 0 ? "+" : ""}${m.quantity_change}
              </td>
              <td>${UI.esc(m.user_name || "System")}</td>
              <td class="small text-muted-token">${UI.esc(m.notes || "-")}</td>
            </tr>`,
          )
          .join("")
      : UI.emptyRow(6, "No stock movements recorded yet", "bi-journal-text");
  } else if (state.inventoryTab === "categories") {
    state.categories = await API.getCategories();
    document.getElementById("inv-categories-body").innerHTML = state.categories.length
      ? state.categories
          .map(
            (c) => `
            <tr>
              <td class="tabular-nums text-muted-token">${c.id}</td>
              <td class="fw-semibold">${UI.esc(c.name)}</td>
              <td class="text-end tabular-nums">${c.product_count ?? 0}</td>
            </tr>`,
          )
          .join("")
      : UI.emptyRow(3, "No categories yet", "bi-tags");
  }
}

function renderInventoryCatalog() {
  const q = document.getElementById("inventory-search").value.trim().toLowerCase();
  const catId = document.getElementById("inventory-cat-filter").value;
  const rows = state.products.filter((p) => {
    const matchesQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    const matchesCat = !catId || String(p.category_id) === String(catId);
    return matchesQ && matchesCat;
  });

  document.getElementById("inventory-count-label").textContent = `${rows.length} product(s)`;
  document.getElementById("inv-products-body").innerHTML = rows.length
    ? rows
        .map((p) => {
          const cost = Number(p.cost_price || 0);
          const price = Number(p.selling_price || 0);
          const margin = price > 0 ? ((price - cost) / price) * 100 : 0;
          const isLow = Number(p.stock_quantity) <= Number(p.reorder_level || 5);
          return `
            <tr>
              <td class="tabular-nums small text-muted-token">${UI.esc(p.sku)}</td>
              <td class="fw-semibold">${UI.esc(p.name)}</td>
              <td>${UI.esc(p.category_name || "-")}</td>
              <td class="text-end tabular-nums">${UI.fmtCurrency(cost)}</td>
              <td class="text-end tabular-nums fw-semibold">${UI.fmtCurrency(price)}</td>
              <td class="text-end tabular-nums small ${margin >= 25 ? "text-success" : "text-muted-token"}">${margin.toFixed(1)}%</td>
              <td class="text-end tabular-nums fw-bold ${isLow ? "text-danger" : ""}">${p.stock_quantity}</td>
              <td class="text-end text-nowrap">
                <button type="button" data-prod-action="edit" data-id="${p.id}" class="btn btn-soft btn-sm py-0 px-2">Edit</button>
                <button type="button" data-prod-action="adjust" data-id="${p.id}" class="btn btn-outline-primary btn-sm py-0 px-2 ms-1">Adjust</button>
              </td>
            </tr>`;
        })
        .join("")
    : UI.emptyRow(8, "No products found", "bi-box-seam");
}

function openProductModal(product) {
  const isEdit = Boolean(product);
  const catOptions =
    '<option value="">No Category</option>' +
    state.categories
      .map(
        (c) =>
          `<option value="${c.id}" ${product && String(product.category_id) === String(c.id) ? "selected" : ""}>${UI.esc(c.name)}</option>`,
      )
      .join("");
  const supOptions =
    '<option value="">No Supplier</option>' +
    state.suppliers
      .map(
        (s) =>
          `<option value="${s.id}" ${product && String(product.supplier_id) === String(s.id) ? "selected" : ""}>${UI.esc(s.name)}</option>`,
      )
      .join("");

  UI.openModal({
    title: isEdit ? `Edit Product — ${product.sku}` : "Add New Product",
    bodyHtml: `
      <form id="modal-product-form" class="row g-3">
        <div class="col-md-4">
          <label class="form-label small fw-semibold">SKU</label>
          <input name="sku" required value="${UI.esc(product?.sku || "")}" placeholder="SKU-101" class="form-control form-control-sm" />
        </div>
        <div class="col-md-8">
          <label class="form-label small fw-semibold">Product Name</label>
          <input name="name" required value="${UI.esc(product?.name || "")}" placeholder="Product title" class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Category</label>
          <select name="category_id" class="form-select form-select-sm">${catOptions}</select>
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Supplier</label>
          <select name="supplier_id" class="form-select form-select-sm">${supOptions}</select>
        </div>
        <div class="col-md-4">
          <label class="form-label small fw-semibold">Cost Price ($)</label>
          <input name="cost_price" type="number" min="0" step="0.01" required value="${product ? Number(product.cost_price).toFixed(2) : ""}" class="form-control form-control-sm tabular-nums" />
        </div>
        <div class="col-md-4">
          <label class="form-label small fw-semibold">Selling Price ($)</label>
          <input name="selling_price" type="number" min="0" step="0.01" required value="${product ? Number(product.selling_price).toFixed(2) : ""}" class="form-control form-control-sm tabular-nums" />
        </div>
        <div class="col-md-4">
          <label class="form-label small fw-semibold">Reorder Level</label>
          <input name="reorder_level" type="number" min="0" required value="${product ? product.reorder_level : 5}" class="form-control form-control-sm tabular-nums" />
        </div>
        ${
          !isEdit
            ? `<div class="col-md-6">
                 <label class="form-label small fw-semibold">Initial Opening Stock</label>
                 <input name="stock_quantity" type="number" min="0" required value="10" class="form-control form-control-sm tabular-nums" />
               </div>`
            : ""
        }
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-product-form" class="btn btn-brand btn-sm">${isEdit ? "Save Changes" : "Create Product"}</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-product-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
          sku: fd.get("sku"),
          name: fd.get("name"),
          category_id: fd.get("category_id") || null,
          supplier_id: fd.get("supplier_id") || null,
          cost_price: Number(fd.get("cost_price")),
          selling_price: Number(fd.get("selling_price")),
          reorder_level: Number(fd.get("reorder_level")),
        };
        try {
          if (isEdit) {
            await API.updateProduct(product.id, payload);
            UI.toast("Product updated", "success");
          } else {
            payload.stock_quantity = Number(fd.get("stock_quantity"));
            await API.createProduct(payload);
            UI.toast("Product created", "success");
          }
          UI.closeModal();
          await loadCoreData();
          await renderInventory();
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

function openCategoryModal() {
  UI.openModal({
    title: "Create Category",
    bodyHtml: `
      <form id="modal-cat-form">
        <label class="form-label small fw-semibold">Category Name</label>
        <input name="name" required placeholder="e.g. Accessories" class="form-control" />
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-cat-form" class="btn btn-brand btn-sm">Create</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-cat-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await API.createCategory(new FormData(e.target).get("name"));
          UI.closeModal();
          await loadCoreData();
          await renderInventory();
          UI.toast("Category added", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

function openAdjustStockModal(id) {
  const product = state.products.find((p) => p.id === id);
  if (!product) return;

  UI.openModal({
    title: `Adjust Stock — ${product.name}`,
    bodyHtml: `
      <form id="modal-adjust-form" class="d-flex flex-column gap-3">
        <div class="alert alert-light border small mb-0">
          Current stock: <strong class="tabular-nums">${product.stock_quantity}</strong> ·
          Projected new stock: <strong id="adj-preview" class="tabular-nums">${product.stock_quantity}</strong>
        </div>
        <div>
          <label class="form-label small fw-semibold">Quantity Change (use negative for shrinkage/damage)</label>
          <input name="quantity_change" id="adj-delta" type="number" required step="1" placeholder="e.g. 10 or -3" class="form-control tabular-nums" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Audit Reason / Notes</label>
          <input name="notes" placeholder="Cycle recount, damaged goods, return..." class="form-control" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-adjust-form" class="btn btn-brand btn-sm">Apply Adjustment</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      const deltaInput = body.querySelector("#adj-delta");
      const preview = body.querySelector("#adj-preview");
      deltaInput.addEventListener("input", () => {
        const next = Number(product.stock_quantity) + Number(deltaInput.value || 0);
        preview.textContent = next;
        preview.className = `tabular-nums ${next < 0 ? "text-danger" : "text-primary"}`;
      });
      body.querySelector("#modal-adjust-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await API.adjustStock(id, {
            quantity_change: Number(fd.get("quantity_change")),
            notes: fd.get("notes"),
          });
          UI.closeModal();
          await loadCoreData();
          await renderInventory();
          UI.toast("Stock adjusted and logged", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

function exportInventoryCsv() {
  UI.exportCsv(
    `inventory-${new Date().toISOString().slice(0, 10)}.csv`,
    ["SKU", "Name", "Category", "Supplier", "Cost", "Price", "Stock", "Reorder Level"],
    state.products.map((p) => [
      p.sku,
      p.name,
      p.category_name || "",
      p.supplier_name || "",
      p.cost_price,
      p.selling_price,
      p.stock_quantity,
      p.reorder_level,
    ]),
  );
  UI.toast("Exported inventory CSV", "info");
}

// ---------- PURCHASES ----------
async function renderPurchases() {
  document.getElementById("po-supplier-select").innerHTML = state.suppliers
    .map((s) => `<option value="${s.id}">${UI.esc(s.name)}</option>`)
    .join("");

  if (!state.poLines.length && state.products.length) {
    state.poLines = [
      {
        product_id: state.products[0].id,
        quantity: 10,
        unit_cost: Number(state.products[0].cost_price),
      },
    ];
  }
  renderPurchaseLines();

  const pos = await API.getPurchases();
  document.getElementById("purchases-body").innerHTML = pos.length
    ? pos
        .map(
          (po) => `
          <tr>
            <td class="fw-semibold tabular-nums">${UI.esc(po.reference_no)}</td>
            <td>${UI.esc(po.supplier_name || "-")}</td>
            <td>${UI.esc(po.user_name || "-")}</td>
            <td class="small text-muted-token">${UI.esc(po.notes || "-")}</td>
            <td class="text-end fw-semibold tabular-nums">${UI.fmtCurrency(po.total_cost)}</td>
            <td class="small text-muted-token">${UI.fmtDate(po.purchase_date)}</td>
          </tr>`,
        )
        .join("")
    : UI.emptyRow(6, "No purchase orders recorded yet", "bi-truck");
}

function renderPurchaseLines() {
  const container = document.getElementById("po-lines-container");
  if (!state.poLines.length) {
    container.innerHTML = `<div class="small text-muted-token py-2">Click "Add Line Item" to begin building a purchase order.</div>`;
    updatePurchaseTotalPreview();
    return;
  }

  container.innerHTML = state.poLines
    .map(
      (line, idx) => `
      <div class="row g-2 align-items-center" data-po-idx="${idx}">
        <div class="col-md-6">
          <select class="form-select form-select-sm" data-po-field="product_id" required>
            ${state.products
              .map(
                (p) =>
                  `<option value="${p.id}" ${Number(line.product_id) === p.id ? "selected" : ""}>${UI.esc(p.name)} (${UI.esc(p.sku)}) — On hand: ${p.stock_quantity}</option>`,
              )
              .join("")}
          </select>
        </div>
        <div class="col-6 col-md-2">
          <input type="number" min="1" step="1" required placeholder="Qty" value="${line.quantity}" data-po-field="quantity" class="form-control form-control-sm tabular-nums" />
        </div>
        <div class="col-5 col-md-3">
          <input type="number" min="0" step="0.01" required placeholder="Unit cost" value="${Number(line.unit_cost).toFixed(2)}" data-po-field="unit_cost" class="form-control form-control-sm tabular-nums" />
        </div>
        <div class="col-1 text-end">
          <button type="button" class="btn btn-link btn-sm text-danger p-0" data-po-remove="${idx}" aria-label="Remove line">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      </div>`,
    )
    .join("");
  updatePurchaseTotalPreview();
}

function updatePurchaseTotalPreview() {
  const total = state.poLines.reduce(
    (s, l) => s + Number(l.quantity || 0) * Number(l.unit_cost || 0),
    0,
  );
  document.getElementById("po-total-preview").textContent = UI.fmtCurrency(total);
}

async function handleCreatePurchase(e) {
  e.preventDefault();
  if (!state.poLines.length) {
    return UI.toast("Add at least one line item", "error");
  }
  try {
    await API.createPurchase({
      supplier_id: Number(document.getElementById("po-supplier-select").value) || null,
      notes: document.getElementById("po-notes").value.trim(),
      items: state.poLines.map((l) => ({
        product_id: Number(l.product_id),
        quantity: Number(l.quantity),
        unit_cost: Number(l.unit_cost),
      })),
    });
    document.getElementById("po-notes").value = "";
    state.poLines = [];
    await loadCoreData();
    await renderPurchases();
    UI.toast("Purchase order committed and stock increased", "success");
  } catch (err) {
    UI.toast(err.message, "error");
  }
}

// ---------- CUSTOMERS & SUPPLIERS ----------
async function renderRecords() {
  const [customers, suppliers] = await Promise.all([
    API.getCustomers(),
    API.getSuppliers(),
  ]);
  state.customers = customers;
  state.suppliers = suppliers;

  document.getElementById("customers-body").innerHTML = customers.length
    ? customers
        .map(
          (c) => `
          <tr>
            <td class="fw-semibold">${UI.esc(c.name)}</td>
            <td class="small text-muted-token">
              ${c.phone ? `<div>${UI.esc(c.phone)}</div>` : ""}
              ${c.email ? `<div>${UI.esc(c.email)}</div>` : ""}
              ${!c.phone && !c.email ? "-" : ""}
            </td>
            <td class="text-end tabular-nums">${c.order_count ?? 0}</td>
            <td class="text-end tabular-nums fw-semibold">${UI.fmtCurrency(c.total_spent || 0)}</td>
          </tr>`,
        )
        .join("")
    : UI.emptyRow(4, "No customers added yet", "bi-people");

  document.getElementById("suppliers-body").innerHTML = suppliers.length
    ? suppliers
        .map(
          (s) => `
          <tr>
            <td class="fw-semibold">${UI.esc(s.name)}</td>
            <td>${UI.esc(s.contact_person || "-")}</td>
            <td class="small text-muted-token">${UI.esc(s.phone || "-")}</td>
            <td class="text-end tabular-nums">${s.product_count ?? 0}</td>
          </tr>`,
        )
        .join("")
    : UI.emptyRow(4, "No suppliers added yet", "bi-building");
}

function openCustomerModal() {
  UI.openModal({
    title: "Add Customer",
    bodyHtml: `
      <form id="modal-cust-form" class="row g-3">
        <div class="col-12">
          <label class="form-label small fw-semibold">Full Name</label>
          <input name="name" required class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Phone</label>
          <input name="phone" class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Email</label>
          <input name="email" type="email" class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold">Address</label>
          <input name="address" class="form-control form-control-sm" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-cust-form" class="btn btn-brand btn-sm">Save Customer</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-cust-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await API.createCustomer({
            name: fd.get("name"),
            phone: fd.get("phone"),
            email: fd.get("email"),
            address: fd.get("address"),
          });
          UI.closeModal();
          await renderRecords();
          UI.toast("Customer added", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

function openSupplierModal() {
  UI.openModal({
    title: "Add Supplier",
    bodyHtml: `
      <form id="modal-sup-form" class="row g-3">
        <div class="col-12">
          <label class="form-label small fw-semibold">Company Name</label>
          <input name="name" required class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Contact Person</label>
          <input name="contact_person" class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Phone</label>
          <input name="phone" class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Email</label>
          <input name="email" type="email" class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Address</label>
          <input name="address" class="form-control form-control-sm" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-sup-form" class="btn btn-brand btn-sm">Save Supplier</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-sup-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await API.createSupplier({
            name: fd.get("name"),
            contact_person: fd.get("contact_person"),
            phone: fd.get("phone"),
            email: fd.get("email"),
            address: fd.get("address"),
          });
          UI.closeModal();
          await renderRecords();
          UI.toast("Supplier added", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

// ---------- EXPENSES ----------
async function renderExpenses() {
  const start = document.getElementById("exp-start").value;
  const end = document.getElementById("exp-end").value;
  const expenses = await API.getExpenses(start, end);
  state.expenses = expenses;

  const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  document.getElementById("exp-total-label").textContent = UI.fmtCurrency(total);

  document.getElementById("expenses-body").innerHTML = expenses.length
    ? expenses
        .map(
          (ex) => `
          <tr>
            <td class="small text-muted-token tabular-nums">${String(ex.expense_date).slice(0, 10)}</td>
            <td><span class="badge rounded-pill text-bg-light border text-dark">${UI.esc(ex.category)}</span></td>
            <td>${UI.esc(ex.description)}</td>
            <td class="small text-muted-token">${UI.esc(ex.recorded_by || "-")}</td>
            <td class="text-end fw-semibold tabular-nums">${UI.fmtCurrency(ex.amount)}</td>
            <td class="text-end">
              <button type="button" data-exp-delete="${ex.id}" class="btn btn-link btn-sm text-danger p-0" aria-label="Delete expense">
                <i class="bi bi-trash3"></i>
              </button>
            </td>
          </tr>`,
        )
        .join("")
    : UI.emptyRow(6, "No expenses logged for this period", "bi-wallet2");
}

function openExpenseModal() {
  const today = new Date().toISOString().slice(0, 10);
  UI.openModal({
    title: "Log Operating Expense",
    bodyHtml: `
      <form id="modal-exp-form" class="row g-3">
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Category</label>
          <input name="category" required placeholder="Rent, Utilities, Payroll..." class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Date</label>
          <input name="expense_date" type="date" value="${today}" class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold">Description</label>
          <input name="description" required placeholder="Brief description" class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Amount ($)</label>
          <input name="amount" type="number" step="0.01" min="0.01" required class="form-control form-control-sm tabular-nums" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-exp-form" class="btn btn-brand btn-sm">Save Expense</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-exp-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await API.createExpense({
            category: fd.get("category"),
            description: fd.get("description"),
            amount: Number(fd.get("amount")),
            expense_date: fd.get("expense_date"),
          });
          UI.closeModal();
          await renderExpenses();
          UI.toast("Expense recorded", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

function exportExpensesCsv() {
  UI.exportCsv(
    `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Date", "Category", "Description", "Recorded By", "Amount"],
    state.expenses.map((e) => [
      String(e.expense_date).slice(0, 10),
      e.category,
      e.description,
      e.recorded_by || "",
      e.amount,
    ]),
  );
  UI.toast("Exported expenses CSV", "info");
}

// ---------- STAFF & USERS ----------
async function renderUsers() {
  const users = await API.getUsers();
  document.getElementById("users-body").innerHTML = users
    .map((u) => {
      const isSelf = u.id === state.user.id;
      return `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-2">
              <div class="user-avatar" style="width:30px;height:30px;font-size:0.72rem">${UI.esc(UI.initials(u.full_name))}</div>
              <span class="fw-semibold">${UI.esc(u.full_name)}${isSelf ? ' <span class="badge text-bg-light border text-muted ms-1">You</span>' : ""}</span>
            </div>
          </td>
          <td class="text-muted-token">${UI.esc(u.email)}</td>
          <td class="text-uppercase small fw-semibold">${UI.esc(u.role)}</td>
          <td>${UI.statusBadge(u.is_active ? "active" : "disabled")}</td>
          <td class="text-end">
            <button type="button" data-user-toggle="${u.id}" data-next-active="${!u.is_active}"
              ${isSelf && u.is_active ? "disabled title='Cannot disable yourself'" : ""}
              class="btn btn-soft btn-sm py-0 px-2">
              ${u.is_active ? "Disable" : "Enable"}
            </button>
          </td>
        </tr>`;
    })
    .join("");
}

function openAddUserModal() {
  UI.openModal({
    title: "Create Staff Account",
    bodyHtml: `
      <form id="modal-user-form" class="row g-3">
        <div class="col-12">
          <label class="form-label small fw-semibold">Full Name</label>
          <input name="full_name" required class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold">Email</label>
          <input name="email" type="email" required class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Temporary Password (min 8 chars)</label>
          <input name="password" type="password" minlength="8" required class="form-control form-control-sm" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">Role</label>
          <select name="role" class="form-select form-select-sm">
            <option value="cashier">Cashier</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-soft btn-sm" id="modal-cancel">Cancel</button>
      <button type="submit" form="modal-user-form" class="btn btn-brand btn-sm">Create User</button>
    `,
    onOpen: (body, footer) => {
      footer.querySelector("#modal-cancel").addEventListener("click", UI.closeModal);
      body.querySelector("#modal-user-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await API.createUser({
            full_name: fd.get("full_name"),
            email: fd.get("email"),
            password: fd.get("password"),
            role: fd.get("role"),
          });
          UI.closeModal();
          await renderUsers();
          UI.toast("Staff account created", "success");
        } catch (err) {
          UI.toast(err.message, "error");
        }
      });
    },
  });
}

document.addEventListener("DOMContentLoaded", initApp);
