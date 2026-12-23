<script setup>
import { useI18n } from "vue-i18n";
import { store } from "../composables/useStore";
import { initials } from "../utils/format";

defineProps({ open: Boolean });
const emit = defineEmits(["close", "navigate", "logout"]);
const { t } = useI18n();

const sections = [
  {
    label: "nav.operations",
    roles: ["admin", "manager", "cashier"],
    items: [
      { id: "dashboard", icon: "bi-grid-1x2", label: "nav.dashboard", roles: ["admin", "manager"] },
      { id: "pos", icon: "bi-cart3", label: "nav.pos", roles: ["admin", "manager", "cashier"] },
      { id: "invoices", icon: "bi-receipt-cutoff", label: "nav.invoices", roles: ["admin", "manager", "cashier"] },
    ],
  },
  {
    label: "nav.stockSupply",
    roles: ["admin", "manager"],
    items: [
      { id: "inventory", icon: "bi-box-seam", label: "nav.inventory", roles: ["admin", "manager"] },
      { id: "purchases", icon: "bi-truck", label: "nav.purchases", roles: ["admin", "manager"] },
    ],
  },
  {
    label: "nav.directoryFinance",
    roles: ["admin", "manager", "cashier"],
    items: [
      { id: "records", icon: "bi-people", label: "nav.records", roles: ["admin", "manager", "cashier"] },
      { id: "expenses", icon: "bi-wallet2", label: "nav.expenses", roles: ["admin", "manager"] },
      { id: "users", icon: "bi-shield-lock", label: "nav.users", roles: ["admin"] },
    ],
  },
];

const canSee = (roles) => store.user && roles.includes(store.user.role);
</script>

<template>
  <div v-if="open" class="sidebar-backdrop" @click="emit('close')" />
  <aside :class="['sidebar', { open }]">
    <div class="sidebar-header">
      <div class="flex items-center gap-2">
        <div class="brand-mark" style="width: 34px; height: 34px; font-size: 1rem">
          <i class="bi bi-shop" />
        </div>
        <div>
          <div class="fw-bold" style="color: #fff; line-height: 1.1">{{ t("app.name") }}</div>
          <div class="xsmall" style="color: #94a3b8">{{ t("app.subtitle") }}</div>
        </div>
      </div>
      <button type="button" class="btn-ghost mobile-only" style="color: #94a3b8" @click="emit('close')">
        <i class="bi bi-x-lg" />
      </button>
    </div>

    <nav class="sidebar-nav">
      <template v-for="sec in sections" :key="sec.label">
        <div v-if="canSee(sec.roles)" class="nav-section-label">{{ t(sec.label) }}</div>
        <button
          v-for="item in sec.items.filter((i) => canSee(i.roles))"
          :key="item.id"
          type="button"
          :class="['nav-btn', { active: store.currentView === item.id }]"
          @click="emit('navigate', item.id)"
        >
          <i :class="['bi', item.icon]" />
          <span>{{ t(item.label) }}</span>
        </button>
      </template>
    </nav>

    <div class="sidebar-footer">
      <div class="user-card">
        <div class="user-avatar">{{ initials(store.user?.full_name) }}</div>
        <div class="grow">
          <div class="small fw-semibold truncate" style="color: #fff">{{ store.user?.full_name }}</div>
          <div class="xsmall fw-semibold" style="color: #818cf8; text-transform: uppercase">
            {{ store.user ? t(`roles.${store.user.role}`) : "" }}
          </div>
        </div>
      </div>
      <button type="button" class="btn btn-danger-outline btn-sm w-full" @click="emit('logout')">
        <i class="bi bi-box-arrow-right" />
        <span>{{ t("auth.signOut") }}</span>
      </button>
    </div>
  </aside>
</template>
