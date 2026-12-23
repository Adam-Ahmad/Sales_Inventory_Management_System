<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "./services/api";
import { store, loadCoreData } from "./composables/useStore";
import { useToast } from "./composables/useToast";
import { usePwa } from "./composables/usePwa";
import AppSidebar from "./components/AppSidebar.vue";
import AppTopbar from "./components/AppTopbar.vue";
import ToastStack from "./components/ToastStack.vue";
import ConfirmModal from "./components/ConfirmModal.vue";
import InvoiceModal from "./components/InvoiceModal.vue";

import LoginView from "./views/LoginView.vue";
import DashboardView from "./views/DashboardView.vue";
import PosView from "./views/PosView.vue";
import InvoicesView from "./views/InvoicesView.vue";
import InventoryView from "./views/InventoryView.vue";
import PurchasesView from "./views/PurchasesView.vue";
import RecordsView from "./views/RecordsView.vue";
import ExpensesView from "./views/ExpensesView.vue";
import UsersView from "./views/UsersView.vue";

const { t } = useI18n();
const { toast } = useToast();
const { canInstall, isOffline, installApp } = usePwa();

const booting = ref(true);
const sidebarOpen = ref(false);
const health = ref({ status: "", label: "" });
let healthTimer = null;

const views = {
  dashboard: DashboardView,
  pos: PosView,
  invoices: InvoicesView,
  inventory: InventoryView,
  purchases: PurchasesView,
  records: RecordsView,
  expenses: ExpensesView,
  users: UsersView,
};

const activeComponent = computed(() => views[store.currentView] || DashboardView);

async function checkHealth() {
  try {
    const res = await API.health();
    const latency = res.database?.latencyMs;
    health.value = {
      status: "up",
      label: latency !== undefined ? `${t("app.live")} · ${latency}ms` : t("app.live"),
    };
  } catch {
    health.value = { status: "down", label: t("app.dbOffline") };
  }
}

async function onLoggedIn(user) {
  store.user = user;
  await loadCoreData();
  store.currentView = user.role === "cashier" ? "pos" : "dashboard";
  checkHealth();
  clearInterval(healthTimer);
  healthTimer = setInterval(checkHealth, 30000);
}

function logout() {
  API.setToken(null);
  store.user = null;
  clearInterval(healthTimer);
  toast(t("auth.signedOut"), "info");
}

function navigate(view) {
  store.currentView = view;
  sidebarOpen.value = false;
}

function openLowStock() {
  store.inventoryInitialTab = "alerts";
  store.currentView = "inventory";
}

onMounted(async () => {
  window.addEventListener("auth:logout", () => {
    store.user = null;
    clearInterval(healthTimer);
  });

  if (API.getToken()) {
    try {
      const user = await API.me();
      await onLoggedIn(user);
    } catch {
      API.setToken(null);
      store.user = null;
    }
  }
  booting.value = false;
});

onUnmounted(() => clearInterval(healthTimer));
</script>

<template>
  <ToastStack />
  <ConfirmModal />
  <InvoiceModal />

  <div v-if="isOffline" class="offline-banner">
    <i class="bi bi-wifi-off" /> {{ t("app.offlineBanner") }}
  </div>

  <div v-if="booting" class="flex items-center justify-center" style="min-height: 100vh">
    <div class="brand-mark"><i class="bi bi-shop" /></div>
  </div>

  <LoginView v-else-if="!store.user" @logged-in="onLoggedIn" />

  <div v-else class="app-layout">
    <AppSidebar
      :open="sidebarOpen"
      @close="sidebarOpen = false"
      @navigate="navigate"
      @logout="logout"
    />
    <div class="app-main">
      <AppTopbar
        :health="health"
        :can-install="canInstall"
        @open-sidebar="sidebarOpen = true"
        @install="installApp"
        @open-low-stock="openLowStock"
      />
      <main class="content-area">
        <component :is="activeComponent" @navigate="navigate" />
      </main>
    </div>
  </div>
</template>
