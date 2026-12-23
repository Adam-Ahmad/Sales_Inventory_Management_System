const TOKEN_KEY = "sis_jwt_token";

export const API = {
  baseUrl: "/api",
  timeoutMs: 15000,

  getToken() {
    return localStorage.getItem(TOKEN_KEY);
  },

  setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  },

  async request(path, options = {}) {
    const token = this.getToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers,
        },
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401 && path !== "/auth/login") {
        this.setToken(null);
        window.dispatchEvent(new CustomEvent("auth:logout"));
        throw new Error(data.error || "Session expired");
      }

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data;
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  },

  health: () => API.request("/health"),

  // Auth & Users
  login: (email, password) =>
    API.request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => API.request("/auth/me"),
  getUsers: () => API.request("/auth/users"),
  createUser: (payload) =>
    API.request("/auth/users", { method: "POST", body: JSON.stringify(payload) }),
  toggleUserStatus: (id, is_active) =>
    API.request(`/auth/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ is_active }) }),

  // Inventory & Purchases
  getProducts: (q = "", categoryId = "") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categoryId) params.set("category_id", categoryId);
    const qs = params.toString();
    return API.request(`/inventory/products${qs ? `?${qs}` : ""}`);
  },
  createProduct: (payload) =>
    API.request("/inventory/products", { method: "POST", body: JSON.stringify(payload) }),
  updateProduct: (id, payload) =>
    API.request(`/inventory/products/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  adjustStock: (id, payload) =>
    API.request(`/inventory/products/${id}/adjust`, { method: "POST", body: JSON.stringify(payload) }),
  getLowStock: () => API.request("/inventory/alerts/low-stock"),
  getMovements: () => API.request("/inventory/movements?limit=150"),
  getCategories: () => API.request("/inventory/categories"),
  createCategory: (name) =>
    API.request("/inventory/categories", { method: "POST", body: JSON.stringify({ name }) }),
  getPurchases: () => API.request("/inventory/purchases"),
  createPurchase: (payload) =>
    API.request("/inventory/purchases", { method: "POST", body: JSON.stringify(payload) }),

  // Sales
  getInvoices: ({ status = "", q = "" } = {}) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    const qs = params.toString();
    return API.request(`/sales/invoices${qs ? `?${qs}` : ""}`);
  },
  getInvoiceDetails: (id) => API.request(`/sales/invoices/${id}`),
  createInvoice: (payload) =>
    API.request("/sales/invoices", { method: "POST", body: JSON.stringify(payload) }),
  recordPayment: (id, amount) =>
    API.request(`/sales/invoices/${id}/payment`, { method: "POST", body: JSON.stringify({ amount }) }),
  voidInvoice: (id) => API.request(`/sales/invoices/${id}/void`, { method: "POST" }),

  // Records
  getCustomers: () => API.request("/records/customers"),
  createCustomer: (payload) =>
    API.request("/records/customers", { method: "POST", body: JSON.stringify(payload) }),
  getSuppliers: () => API.request("/records/suppliers"),
  createSupplier: (payload) =>
    API.request("/records/suppliers", { method: "POST", body: JSON.stringify(payload) }),
  getExpenses: (start = "", end = "") => {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const qs = params.toString();
    return API.request(`/records/expenses${qs ? `?${qs}` : ""}`);
  },
  createExpense: (payload) =>
    API.request("/records/expenses", { method: "POST", body: JSON.stringify(payload) }),
  deleteExpense: (id) => API.request(`/records/expenses/${id}`, { method: "DELETE" }),

  // Reports
  getProfitLoss: (start, end) =>
    API.request(`/reports/profit-loss?start=${start}&end=${end}`),
  getAnalyticsOverview: () => API.request("/reports/analytics/overview"),
  getCharts: (start, end) => API.request(`/reports/charts?start=${start}&end=${end}`),
};
