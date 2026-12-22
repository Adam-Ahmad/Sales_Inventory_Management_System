const API = {
  baseUrl: "/api",

  getToken() {
    return localStorage.getItem("sis_jwt_token");
  },

  setToken(token) {
    if (token) localStorage.setItem("sis_jwt_token", token);
    else localStorage.removeItem("sis_jwt_token");
  },

  async request(path, options = {}) {
    const token = this.getToken();
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    const res = await fetch(`${this.baseUrl}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401) {
      this.setToken(null);
      window.dispatchEvent(new CustomEvent("auth:logout"));
      throw new Error(data.error || "Session expired. Please sign in again.");
    }

    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  },

  // Auth & Users
  login: (email, password) =>
    API.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => API.request("/auth/me"),
  getUsers: () => API.request("/auth/users"),
  createUser: (payload) =>
    API.request("/auth/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleUserStatus: (id, is_active) =>
    API.request(`/auth/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }),

  // Inventory & Purchases
  getProducts: (q = "") =>
    API.request(`/inventory/products?q=${encodeURIComponent(q)}`),
  createProduct: (payload) =>
    API.request("/inventory/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adjustStock: (id, payload) =>
    API.request(`/inventory/products/${id}/adjust`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getLowStock: () => API.request("/inventory/alerts/low-stock"),
  getCategories: () => API.request("/inventory/categories"),
  getPurchases: () => API.request("/inventory/purchases"),
  createPurchase: (payload) =>
    API.request("/inventory/purchases", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Sales & Invoices
  getInvoices: () => API.request("/sales/invoices"),
  getInvoiceDetails: (id) => API.request(`/sales/invoices/${id}`),
  createInvoice: (payload) =>
    API.request("/sales/invoices", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  recordPayment: (id, amount) =>
    API.request(`/sales/invoices/${id}/payment`, {
      method: "POST",
      body: JSON.stringify({ amount }),
    }),
  voidInvoice: (id) =>
    API.request(`/sales/invoices/${id}/void`, { method: "POST" }),

  // Customers, Suppliers & Expenses
  getCustomers: () => API.request("/records/customers"),
  createCustomer: (payload) =>
    API.request("/records/customers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSuppliers: () => API.request("/records/suppliers"),
  createSupplier: (payload) =>
    API.request("/records/suppliers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getExpenses: (start = "", end = "") =>
    API.request(`/records/expenses?start=${start}&end=${end}`),
  createExpense: (payload) =>
    API.request("/records/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Reports & Analytics
  getProfitLoss: (start, end) =>
    API.request(`/reports/profit-loss?start=${start}&end=${end}`),
  getAnalyticsOverview: () => API.request("/reports/analytics/overview"),
  getCharts: (start, end) =>
    API.request(`/reports/charts?start=${start}&end=${end}`),
};
