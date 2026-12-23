import { reactive, computed } from "vue";
import { API } from "../services/api";

export const store = reactive({
  user: null,
  currentView: "dashboard",
  products: [],
  customers: [],
  suppliers: [],
  categories: [],
  lowStock: [],
  receiptInvoice: null,
  prefillPurchaseProduct: null,
  inventoryInitialTab: "catalog",
});

export const isManagerOrAdmin = computed(
  () => store.user && (store.user.role === "admin" || store.user.role === "manager"),
);

export async function loadCoreData() {
  const results = await Promise.allSettled([
    API.getProducts(),
    API.getCustomers(),
    API.getSuppliers(),
    API.getCategories(),
    API.getLowStock(),
  ]);
  store.products = results[0].status === "fulfilled" ? results[0].value : [];
  store.customers = results[1].status === "fulfilled" ? results[1].value : [];
  store.suppliers = results[2].status === "fulfilled" ? results[2].value : [];
  store.categories = results[3].status === "fulfilled" ? results[3].value : [];
  store.lowStock = results[4].status === "fulfilled" ? results[4].value : [];
}

export async function openReceipt(invoiceId) {
  store.receiptInvoice = await API.getInvoiceDetails(invoiceId);
}
