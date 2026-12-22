const state = {
  user: null,
  products: [],
  customers: [],
  suppliers: [],
  categories: [],
  cart: [],
  charts: {},
};

const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

function showToast(msg, type = "success") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `position-fixed bottom-0 end-0 m-4 px-4 py-3 rounded-3 shadow text-white fw-medium ${
    type === "error" ? "bg-danger" : "bg-success"
  }`;
  el.classList.remove("d-none");
  setTimeout(() => el.classList.add("d-none"), 3200);
}

// ---------- AUTH & BOOT ----------
async function initApp() {
  window.addEventListener("auth:logout", showLogin);
  setDefaultDates();

  if (!API.getToken()) return showLogin();
  try {
    state.user = await API.me();
    await startSession();
  } catch {
    showLogin();
  }
}

function showLogin() {
  document.getElementById("login-overlay").classList.remove("d-none");
  document.getElementById("app-shell").classList.add("d-none");
}

async function startSession() {
  document.getElementById("login-overlay").classList.add("d-none");
  document.getElementById("app-shell").classList.remove("d-none");
  document.getElementById("user-name").textContent = state.user.full_name;
  document.getElementById("user-role").textContent = state.user.role;

  // Apply RBAC to sidebar links
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const allowed = btn.dataset.roles.split(",");
    btn.classList.toggle("d-none", !allowed.includes(state.user.role));
  });

  await loadCoreData();
  navigateTo(state.user.role === "cashier" ? "pos" : "dashboard");
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("login-error");
  errEl.classList.add("d-none");

  try {
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const { token, user } = await API.login(email, password);
    API.setToken(token);
    state.user = user;
    await startSession();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("d-none");
  }
});

document.getElementById("logout-btn").addEventListener("click", () => {
  API.setToken(null);
  state.user = null;
  showLogin();
});

// ---------- DATA & NAVIGATION ----------
async function loadCoreData() {
  const results = await Promise.allSettled([
    API.getProducts(),
    API.getCustomers(),
    API.getSuppliers(),
    API.getCategories(),
  ]);
  state.products = results[0].status === "fulfilled" ? results[0].value : [];
  state.customers = results[1].status === "fulfilled" ? results[1].value : [];
  state.suppliers = results[2].status === "fulfilled" ? results[2].value : [];
  state.categories = results[3].status === "fulfilled" ? results[3].value : [];
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => navigateTo(btn.dataset.view));
});

async function navigateTo(view) {
  document
    .querySelectorAll(".view-section")
    .forEach((s) => s.classList.add("d-none"));
  document
    .querySelectorAll(".nav-btn")
    .forEach((b) => b.classList.remove("active"));

  const target = document.getElementById(`view-${view}`);
  if (target) target.classList.remove("d-none");
  const activeBtn = document.querySelector(`.nav-btn[data-view="${view}"]`);
  if (activeBtn) {
    activeBtn.classList.add("active");
    document.getElementById("page-title").textContent =
      activeBtn.textContent.trim();
  }

  try {
    if (view === "dashboard") await renderDashboard();
    if (view === "pos") renderPOS();
    if (view === "invoices") await renderInvoices();
    if (view === "inventory") renderInventory();
    if (view === "purchases") await renderPurchases();
    if (view === "records") renderRecords();
    if (view === "expenses") await renderExpenses();
    if (view === "users") await renderUsers();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ---------- DASHBOARD & CHARTS ----------
function setDefaultDates() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
  const end = now.toISOString().slice(0, 10);
  document.getElementById("dash-start").value = start;
  document.getElementById("dash-end").value = end;
}

document
  .getElementById("dash-refresh")
  .addEventListener("click", renderDashboard);

async function renderDashboard() {
  const start = document.getElementById("dash-start").value;
  const end = document.getElementById("dash-end").value;

  const [pnl, overview, charts, lowStock] = await Promise.all([
    API.getProfitLoss(start, end),
    API.getAnalyticsOverview(),
    API.getCharts(start, end).catch(() => ({
      daily_trend: [],
      expense_breakdown: [],
    })),
    API.getLowStock(),
  ]);

  const kpis = [
    ["Net Sales", fmt(pnl.net_sales), "text-primary"],
    ["Gross Profit", fmt(pnl.gross_profit), "text-success"],
    ["Total Expenses", fmt(pnl.total_expenses), "text-warning"],
    ["Net Profit", fmt(pnl.net_profit), "text-dark"],
  ];

  document.getElementById("kpi-grid").innerHTML = kpis
    .map(
      ([label, val, color]) => `
    <div class="col-sm-6 col-xl-3">
      <div class="card border-0 shadow-sm h-100">
        <div class="card-body">
          <div class="text-uppercase text-muted fw-semibold" style="font-size: 0.72rem;">${label}</div>
          <div class="fs-4 fw-bold mt-1 ${color}">${val}</div>
        </div>
      </div>
    </div>`,
    )
    .join("");

  if (state.charts.trend) state.charts.trend.destroy();
  state.charts.trend = new Chart(document.getElementById("chart-trend"), {
    type: "line",
    data: {
      labels: charts.daily_trend.map((d) => String(d.day).slice(0, 10)),
      datasets: [
        {
          label: "Revenue",
          data: charts.daily_trend.map((d) => Number(d.revenue)),
          borderColor: "#0d6efd",
          tension: 0.3,
        },
        {
          label: "COGS",
          data: charts.daily_trend.map((d) => Number(d.cogs)),
          borderColor: "#fd7e14",
          tension: 0.3,
        },
      ],
    },
  });

  if (state.charts.expenses) state.charts.expenses.destroy();
  state.charts.expenses = new Chart(document.getElementById("chart-expenses"), {
    type: "doughnut",
    data: {
      labels: charts.expense_breakdown.map((e) => e.category),
      datasets: [
        {
          data: charts.expense_breakdown.map((e) => Number(e.total)),
          backgroundColor: [
            "#0d6efd",
            "#198754",
            "#ffc107",
            "#dc3545",
            "#6f42c1",
          ],
        },
      ],
    },
  });

  document.getElementById("low-stock-body").innerHTML = lowStock.length
    ? lowStock
        .map(
          (p) =>
            `<tr><td>${esc(p.name)}</td><td class="text-danger fw-bold">${p.stock_quantity}</td><td>${p.reorder_level}</td><td>${esc(
              p.supplier_name || "-",
            )}</td></tr>`,
        )
        .join("")
    : '<tr><td colspan="4" class="text-muted py-3 text-center">All products sufficiently stocked</td></tr>';

  document.getElementById("top-products-body").innerHTML = overview.top_products
    .length
    ? overview.top_products
        .map(
          (p) =>
            `<tr><td>${esc(p.name)}</td><td>${p.units_sold}</td><td>${fmt(p.revenue)}</td></tr>`,
        )
        .join("")
    : '<tr><td colspan="3" class="text-muted py-3 text-center">No sales recorded yet</td></tr>';
}

// ---------- POS TERMINAL ----------
function renderPOS() {
  const q = document.getElementById("pos-search").value.toLowerCase();
  const filtered = state.products.filter(
    (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
  );

  document.getElementById("pos-products").innerHTML = filtered
    .map(
      (p) => `
    <div class="col-sm-6 col-md-4">
      <button onclick="addToCart(${p.id})" ${p.stock_quantity <= 0 ? "disabled" : ""}
        class="btn btn-light border text-start w-100 p-3 product-tile">
        <div class="text-muted" style="font-size: 0.72rem;">${esc(p.sku)}</div>
        <div class="fw-semibold text-truncate">${esc(p.name)}</div>
        <div class="d-flex justify-content-between align-items-center mt-2">
          <span class="fw-bold text-primary">${fmt(p.selling_price)}</span>
          <span class="badge ${p.stock_quantity > 5 ? "text-bg-secondary" : "text-bg-danger"}">Stock: ${p.stock_quantity}</span>
        </div>
      </button>
    </div>`,
    )
    .join("");

  document.getElementById("pos-customer").innerHTML =
    '<option value="">Walk-in Customer</option>' +
    state.customers
      .map((c) => `<option value="${c.id}">${esc(c.name)}</option>`)
      .join("");

  renderCart();
}

window.addToCart = (productId) => {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;
  const existing = state.cart.find((c) => c.product_id === productId);
  if (existing) {
    if (existing.quantity >= product.stock_quantity)
      return showToast("Not enough stock", "error");
    existing.quantity += 1;
  } else {
    state.cart.push({
      product_id: product.id,
      name: product.name,
      unit_price: Number(product.selling_price),
      quantity: 1,
    });
  }
  renderCart();
};

window.removeFromCart = (idx) => {
  state.cart.splice(idx, 1);
  renderCart();
};

function renderCart() {
  document.getElementById("pos-cart").innerHTML = state.cart.length
    ? state.cart
        .map(
          (item, idx) => `
        <div class="d-flex justify-content-between align-items-center py-2 border-bottom small">
          <div>
            <div class="fw-semibold">${esc(item.name)}</div>
            <div class="text-muted">${item.quantity} x ${fmt(item.unit_price)}</div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="fw-bold">${fmt(item.quantity * item.unit_price)}</span>
            <button onclick="removeFromCart(${idx})" class="btn btn-link btn-sm text-danger p-0 text-decoration-none">Remove</button>
          </div>
        </div>`,
        )
        .join("")
    : '<p class="text-muted text-center small py-3 mb-0">Cart is empty</p>';

  const subtotal = state.cart.reduce(
    (s, i) => s + i.quantity * i.unit_price,
    0,
  );
  const discount = Number(document.getElementById("pos-discount").value || 0);
  const taxRate = Number(document.getElementById("pos-tax").value || 0) / 100;
  const total = Math.max(0, subtotal - discount) * (1 + taxRate);

  document.getElementById("pos-subtotal").textContent = fmt(subtotal);
  document.getElementById("pos-total").textContent = fmt(total);
  document.getElementById("pos-paid").value = total.toFixed(2);
}

document.getElementById("pos-search").addEventListener("input", renderPOS);
["pos-discount", "pos-tax"].forEach((id) =>
  document.getElementById(id).addEventListener("input", renderCart),
);

document
  .getElementById("pos-checkout-btn")
  .addEventListener("click", async () => {
    if (!state.cart.length)
      return showToast("Add items to the cart first", "error");
    try {
      const res = await API.createInvoice({
        customer_id: document.getElementById("pos-customer").value || null,
        items: state.cart.map(({ product_id, quantity, unit_price }) => ({
          product_id,
          quantity,
          unit_price,
        })),
        discount_amount: Number(
          document.getElementById("pos-discount").value || 0,
        ),
        tax_rate: Number(document.getElementById("pos-tax").value || 0) / 100,
        amount_paid: Number(document.getElementById("pos-paid").value || 0),
        payment_method: document.getElementById("pos-method").value,
      });
      state.cart = [];
      state.products = await API.getProducts();
      renderPOS();
      showToast(`Invoice ${res.invoice.invoice_number} created`);
      const details = await API.getInvoiceDetails(res.invoice.id);
      openInvoiceModal(details);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

// ---------- INVOICES & PRINT MODAL ----------
function statusBadge(status) {
  const map = {
    paid: "text-bg-success",
    partial: "text-bg-warning",
    unpaid: "text-bg-secondary",
    void: "text-bg-danger",
  };
  return `<span class="badge ${map[status] || "text-bg-secondary"} text-uppercase">${esc(status)}</span>`;
}

async function renderInvoices() {
  const invoices = await API.getInvoices();
  document.getElementById("invoices-body").innerHTML = invoices
    .map(
      (inv) => `
    <tr>
      <td class="fw-semibold">${esc(inv.invoice_number)}</td>
      <td>${esc(inv.customer_name || "Walk-in")}</td>
      <td>${esc(inv.cashier_name)}</td>
      <td>${fmt(inv.total_amount)}</td>
      <td>${fmt(inv.amount_paid)}</td>
      <td>${statusBadge(inv.status)}</td>
      <td>
        <button onclick="viewInvoice(${inv.id})" class="btn btn-outline-primary btn-sm py-0 px-2">Print</button>
        ${
          inv.status !== "void" && state.user.role !== "cashier"
            ? `<button onclick="voidInv(${inv.id})" class="btn btn-outline-danger btn-sm py-0 px-2 ms-1">Void</button>`
            : ""
        }
      </td>
    </tr>`,
    )
    .join("");
}

window.viewInvoice = async (id) => {
  const details = await API.getInvoiceDetails(id);
  openInvoiceModal(details);
};

window.voidInv = async (id) => {
  if (!confirm("Void this invoice and return items to stock?")) return;
  try {
    await API.voidInvoice(id);
    state.products = await API.getProducts();
    await renderInvoices();
    showToast("Invoice voided and stock restored");
  } catch (err) {
    showToast(err.message, "error");
  }
};

function openInvoiceModal(inv) {
  document.getElementById("invoice-print-area").innerHTML = `
    <div class="d-flex justify-content-between border-bottom pb-3 mb-3">
      <div>
        <h4 class="fw-bold mb-0">INVOICE</h4>
        <div class="text-muted small">${esc(inv.invoice_number)}</div>
      </div>
      <div class="text-end small">
        <div>Date: ${new Date(inv.created_at).toLocaleString()}</div>
        <div>Customer: ${esc(inv.customer_name || "Walk-in")}</div>
        <div>Cashier: ${esc(inv.cashier_name)}</div>
      </div>
    </div>
    <table class="table table-sm small mb-3">
      <thead class="table-light">
        <tr><th>Item</th><th>Qty</th><th>Unit</th><th class="text-end">Total</th></tr>
      </thead>
      <tbody>
        ${inv.items
          .map(
            (i) =>
              `<tr><td>${esc(i.product_name)}</td><td>${i.quantity}</td><td>${fmt(i.unit_price)}</td><td class="text-end">${fmt(
                i.line_total,
              )}</td></tr>`,
          )
          .join("")}
      </tbody>
    </table>
    <div class="text-end small">
      <div>Subtotal: ${fmt(inv.subtotal)}</div>
      <div>Discount: -${fmt(inv.discount_amount)}</div>
      <div>Tax: ${fmt(inv.tax_amount)}</div>
      <div class="fs-5 fw-bold mt-1">Total: ${fmt(inv.total_amount)}</div>
      <div class="text-muted">Paid (${esc(inv.payment_method)}): ${fmt(inv.amount_paid)}</div>
    </div>
  `;
  document.getElementById("invoice-modal").classList.remove("d-none");
}

document.getElementById("close-invoice-modal").addEventListener("click", () => {
  document.getElementById("invoice-modal").classList.add("d-none");
});
document
  .getElementById("print-invoice-btn")
  .addEventListener("click", () => window.print());

// ---------- INVENTORY ----------
function renderInventory() {
  document.getElementById("inv-category-select").innerHTML =
    '<option value="">No Category</option>' +
    state.categories
      .map((c) => `<option value="${c.id}">${esc(c.name)}</option>`)
      .join("");
  document.getElementById("inv-supplier-select").innerHTML =
    '<option value="">No Supplier</option>' +
    state.suppliers
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join("");

  document.getElementById("inv-products-body").innerHTML = state.products
    .map(
      (p) => `
    <tr>
      <td>${esc(p.sku)}</td>
      <td class="fw-semibold">${esc(p.name)}</td>
      <td>${esc(p.category_name || "-")}</td>
      <td>${fmt(p.cost_price)}</td>
      <td>${fmt(p.selling_price)}</td>
      <td class="fw-bold">${p.stock_quantity}</td>
      <td><button onclick="promptAdjust(${p.id})" class="btn btn-outline-primary btn-sm py-0 px-2">Adjust</button></td>
    </tr>`,
    )
    .join("");
}

document
  .getElementById("add-product-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await API.createProduct({
        sku: fd.get("sku"),
        name: fd.get("name"),
        category_id: fd.get("category_id") || null,
        supplier_id: fd.get("supplier_id") || null,
        cost_price: Number(fd.get("cost_price")),
        selling_price: Number(fd.get("selling_price")),
        stock_quantity: Number(fd.get("stock_quantity")),
      });
      e.target.reset();
      state.products = await API.getProducts();
      renderInventory();
      showToast("Product added");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

window.promptAdjust = async (id) => {
  const delta = prompt("Enter stock change (e.g. 5 or -2):");
  if (delta === null || isNaN(Number(delta))) return;
  try {
    await API.adjustStock(id, {
      quantity_change: Number(delta),
      notes: "Manual adjustment",
    });
    state.products = await API.getProducts();
    renderInventory();
    showToast("Stock updated");
  } catch (err) {
    showToast(err.message, "error");
  }
};

// ---------- PURCHASES ----------
async function renderPurchases() {
  document.getElementById("po-supplier-select").innerHTML = state.suppliers
    .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
    .join("");
  document.getElementById("po-product-select").innerHTML = state.products
    .map(
      (p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.sku)})</option>`,
    )
    .join("");

  const pos = await API.getPurchases();
  document.getElementById("purchases-body").innerHTML = pos
    .map(
      (po) =>
        `<tr><td>${esc(po.reference_no)}</td><td>${esc(po.supplier_name || "-")}</td><td>${fmt(po.total_cost)}</td><td>${new Date(
          po.purchase_date,
        ).toLocaleDateString()}</td></tr>`,
    )
    .join("");
}

document
  .getElementById("add-purchase-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await API.createPurchase({
        supplier_id: Number(
          document.getElementById("po-supplier-select").value,
        ),
        items: [
          {
            product_id: Number(
              document.getElementById("po-product-select").value,
            ),
            quantity: Number(document.getElementById("po-qty").value),
            unit_cost: Number(document.getElementById("po-cost").value),
          },
        ],
        notes: "Restock from dashboard",
      });
      e.target.reset();
      state.products = await API.getProducts();
      await renderPurchases();
      showToast("Purchase recorded and stock increased");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

// ---------- CUSTOMERS & SUPPLIERS ----------
function renderRecords() {
  document.getElementById("customers-body").innerHTML = state.customers
    .map(
      (c) =>
        `<tr><td>${esc(c.name)}</td><td>${esc(c.phone || "-")}</td><td>${esc(c.email || "-")}</td></tr>`,
    )
    .join("");
  document.getElementById("suppliers-body").innerHTML = state.suppliers
    .map(
      (s) =>
        `<tr><td>${esc(s.name)}</td><td>${esc(s.contact_person || "-")}</td><td>${esc(s.phone || "-")}</td></tr>`,
    )
    .join("");
}

document
  .getElementById("add-customer-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await API.createCustomer({
        name: fd.get("name"),
        phone: fd.get("phone"),
        email: fd.get("email"),
      });
      e.target.reset();
      state.customers = await API.getCustomers();
      renderRecords();
      showToast("Customer added");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

document
  .getElementById("add-supplier-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await API.createSupplier({
        name: fd.get("name"),
        contact_person: fd.get("contact_person"),
        phone: fd.get("phone"),
      });
      e.target.reset();
      state.suppliers = await API.getSuppliers();
      renderRecords();
      showToast("Supplier added");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

// ---------- EXPENSES ----------
async function renderExpenses() {
  const expenses = await API.getExpenses();
  document.getElementById("expenses-body").innerHTML = expenses
    .map(
      (ex) =>
        `<tr><td>${String(ex.expense_date).slice(0, 10)}</td><td>${esc(ex.category)}</td><td>${esc(
          ex.description,
        )}</td><td>${fmt(ex.amount)}</td></tr>`,
    )
    .join("");
}

document
  .getElementById("add-expense-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await API.createExpense({
        category: fd.get("category"),
        description: fd.get("description"),
        amount: Number(fd.get("amount")),
      });
      e.target.reset();
      await renderExpenses();
      showToast("Expense saved");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

// ---------- STAFF & USERS ----------
async function renderUsers() {
  const users = await API.getUsers();
  document.getElementById("users-body").innerHTML = users
    .map(
      (u) => `
    <tr>
      <td>${esc(u.full_name)}</td>
      <td>${esc(u.email)}</td>
      <td class="text-uppercase small fw-semibold">${esc(u.role)}</td>
      <td><span class="badge ${u.is_active ? "text-bg-success" : "text-bg-secondary"}">${u.is_active ? "Active" : "Disabled"}</span></td>
      <td>
        <button onclick="toggleUser(${u.id}, ${!u.is_active})" class="btn btn-outline-secondary btn-sm py-0 px-2">
          ${u.is_active ? "Disable" : "Enable"}
        </button>
      </td>
    </tr>`,
    )
    .join("");
}

document
  .getElementById("add-user-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await API.createUser({
        full_name: fd.get("full_name"),
        email: fd.get("email"),
        password: fd.get("password"),
        role: fd.get("role"),
      });
      e.target.reset();
      await renderUsers();
      showToast("Staff user created");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

window.toggleUser = async (id, active) => {
  try {
    await API.toggleUserStatus(id, active);
    await renderUsers();
  } catch (err) {
    showToast(err.message, "error");
  }
};

document.addEventListener("DOMContentLoaded", initApp);
