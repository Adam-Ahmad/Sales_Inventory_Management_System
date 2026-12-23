<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { store } from "../composables/useStore";
import { useTheme } from "../composables/useTheme";
import { useToast } from "../composables/useToast";
import { fmtCurrency } from "../utils/format";
import BaseChart from "../components/BaseChart.vue";

const emit = defineEmits(["navigate"]);
const { t } = useI18n();
const { theme } = useTheme();
const { toast } = useToast();

const now = new Date();
const preset = ref("ytd");
const start = ref(`${now.getFullYear()}-01-01`);
const end = ref(now.toISOString().slice(0, 10));

const pnl = ref({});
const overview = ref({ top_products: [], inventory: {} });
const charts = ref({ daily_trend: [], expense_breakdown: [] });

function applyPreset(p) {
  preset.value = p;
  const d = new Date();
  end.value = d.toISOString().slice(0, 10);
  if (p === "today") start.value = end.value;
  else if (p === "7d") {
    d.setDate(d.getDate() - 6);
    start.value = d.toISOString().slice(0, 10);
  } else if (p === "30d") {
    d.setDate(d.getDate() - 29);
    start.value = d.toISOString().slice(0, 10);
  } else {
    start.value = `${d.getFullYear()}-01-01`;
  }
  load();
}

async function load() {
  try {
    const [p, o, c, low] = await Promise.all([
      API.getProfitLoss(start.value, end.value),
      API.getAnalyticsOverview(),
      API.getCharts(start.value, end.value),
      API.getLowStock(),
    ]);
    pnl.value = p;
    overview.value = o;
    charts.value = c;
    store.lowStock = low;
  } catch (err) {
    toast(err.message, "error");
  }
}

const kpis = computed(() => {
  const inv = overview.value.inventory || {};
  return [
    {
      label: t("dashboard.netSales"),
      value: fmtCurrency(pnl.value.net_sales),
      meta: t("dashboard.invoicesInPeriod", { count: pnl.value.invoice_count || 0 }),
      icon: "bi-cash-stack",
      tone: "brand",
    },
    {
      label: t("dashboard.grossProfit"),
      value: fmtCurrency(pnl.value.gross_profit),
      meta: t("dashboard.margin", { pct: Number(pnl.value.gross_margin_pct || 0).toFixed(1) }),
      icon: "bi-graph-up-arrow",
      tone: "success",
    },
    {
      label: t("dashboard.expenses"),
      value: fmtCurrency(pnl.value.total_expenses),
      meta: `${t("dashboard.cogs")}: ${fmtCurrency(pnl.value.cogs)}`,
      icon: "bi-wallet2",
      tone: "warning",
    },
    {
      label: t("dashboard.netProfit"),
      value: fmtCurrency(pnl.value.net_profit),
      meta: t("dashboard.margin", { pct: Number(pnl.value.net_margin_pct || 0).toFixed(1) }),
      icon: "bi-award",
      tone: Number(pnl.value.net_profit || 0) >= 0 ? "success" : "danger",
    },
    {
      label: t("dashboard.receivables"),
      value: fmtCurrency(pnl.value.total_receivables),
      meta: `${t("dashboard.collected")}: ${fmtCurrency(pnl.value.total_collected)}`,
      icon: "bi-clock-history",
      tone: "info",
    },
    {
      label: t("dashboard.stockValue"),
      value: fmtCurrency(inv.inventory_cost_value),
      meta: t("dashboard.unitsAcross", { units: inv.total_units || 0, skus: inv.total_products || 0 }),
      icon: "bi-box-seam",
      tone: "brand",
    },
  ];
});

const trendData = computed(() => ({
  labels: (charts.value.daily_trend || []).map((d) => String(d.day).slice(0, 10)),
  datasets: [
    {
      label: t("dashboard.revenue"),
      data: (charts.value.daily_trend || []).map((d) => Number(d.revenue)),
      borderColor: "#6366f1",
      backgroundColor: "rgba(99,102,241,0.14)",
      fill: true,
      tension: 0.35,
      borderWidth: 2.5,
    },
    {
      label: t("dashboard.cogs"),
      data: (charts.value.daily_trend || []).map((d) => Number(d.cogs)),
      borderColor: "#f59e0b",
      backgroundColor: "rgba(245,158,11,0.08)",
      fill: true,
      tension: 0.35,
      borderWidth: 2,
    },
  ],
}));

const trendOptions = computed(() => {
  const isDark = theme.value === "dark";
  const color = isDark ? "#cbd5e1" : "#475569";
  const grid = isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.06)";
  return {
    plugins: { legend: { labels: { color, usePointStyle: true } } },
    scales: {
      x: { ticks: { color }, grid: { display: false } },
      y: { ticks: { color, callback: (v) => `$${v}` }, grid: { color }, beginAtZero: true },
    },
  };
});

const expenseData = computed(() => {
  const list = charts.value.expense_breakdown || [];
  const isDark = theme.value === "dark";
  return {
    labels: list.length ? list.map((e) => e.category) : [t("dashboard.noExpenses")],
    datasets: [
      {
        data: list.length ? list.map((e) => Number(e.total)) : [1],
        backgroundColor: list.length
          ? ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0ea5e9", "#a855f7"]
          : [isDark ? "#1e293b" : "#e2e8f0"],
        borderWidth: 0,
      },
    ],
  };
});

const expenseOptions = computed(() => ({
  cutout: "66%",
  plugins: {
    legend: {
      position: "bottom",
      labels: { color: theme.value === "dark" ? "#cbd5e1" : "#475569", usePointStyle: true },
    },
  },
}));

const maxTopRev = computed(() =>
  Math.max(...(overview.value.top_products || []).map((p) => Number(p.revenue || 0)), 1),
);

function goRestock() {
  store.inventoryInitialTab = "alerts";
  emit("navigate", "inventory");
}

onMounted(load);
</script>

<template>
  <div class="flex-col gap-4">
    <div class="card">
      <div class="card-body flex flex-wrap items-center justify-between gap-2">
        <div class="pill-group">
          <button type="button" :class="['pill-btn', { active: preset === 'today' }]" @click="applyPreset('today')">{{ t("dashboard.today") }}</button>
          <button type="button" :class="['pill-btn', { active: preset === '7d' }]" @click="applyPreset('7d')">{{ t("dashboard.d7") }}</button>
          <button type="button" :class="['pill-btn', { active: preset === '30d' }]" @click="applyPreset('30d')">{{ t("dashboard.d30") }}</button>
          <button type="button" :class="['pill-btn', { active: preset === 'ytd' }]" @click="applyPreset('ytd')">{{ t("dashboard.ytd") }}</button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input v-model="start" type="date" class="input input-sm" style="width: auto" />
          <span class="small text-muted-c">{{ t("common.to") }}</span>
          <input v-model="end" type="date" class="input input-sm" style="width: auto" />
          <button type="button" class="btn btn-brand btn-sm" @click="load">
            <i class="bi bi-arrow-clockwise" /> {{ t("common.apply") }}
          </button>
        </div>
      </div>
    </div>

    <div class="grid-kpis">
      <div v-for="k in kpis" :key="k.label" class="kpi-card">
        <div>
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-value">{{ k.value }}</div>
          <div class="xsmall text-muted-c mt-1">{{ k.meta }}</div>
        </div>
        <div :class="['kpi-icon', k.tone]"><i :class="['bi', k.icon]" /></div>
      </div>
    </div>

    <div class="grid-charts">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="fw-bold">{{ t("dashboard.trendTitle") }}</div>
            <div class="xsmall text-muted-c">{{ t("dashboard.trendSubtitle") }}</div>
          </div>
        </div>
        <div class="card-body">
          <BaseChart type="line" :data="trendData" :options="trendOptions" :height="115" />
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="fw-bold">{{ t("dashboard.expenseTitle") }}</div>
            <div class="xsmall text-muted-c">{{ t("dashboard.expenseSubtitle") }}</div>
          </div>
        </div>
        <div class="card-body">
          <BaseChart type="doughnut" :data="expenseData" :options="expenseOptions" :height="210" />
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <span class="fw-bold"><i class="bi bi-exclamation-triangle text-warning-c" /> {{ t("dashboard.lowStockTitle") }}</span>
          <button type="button" class="btn btn-soft btn-sm" @click="goRestock">
            {{ t("dashboard.restockQueue") }}
          </button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>{{ t("dashboard.product") }}</th>
                <th class="text-end">{{ t("dashboard.stock") }}</th>
                <th class="text-end">{{ t("dashboard.reorder") }}</th>
                <th>{{ t("dashboard.supplier") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in store.lowStock.slice(0, 8)" :key="p.id">
                <td>
                  <div class="fw-semibold">{{ p.name }}</div>
                  <div class="xsmall text-muted-c">{{ p.sku }}</div>
                </td>
                <td class="text-end fw-bold text-danger-c tabular-nums">{{ p.stock_quantity }}</td>
                <td class="text-end text-muted-c tabular-nums">{{ p.reorder_level }}</td>
                <td>{{ p.supplier_name || "-" }}</td>
              </tr>
              <tr v-if="!store.lowStock.length">
                <td colspan="4">
                  <div class="empty-state"><i class="bi bi-check2-circle" />{{ t("dashboard.allStocked") }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <span class="fw-bold"><i class="bi bi-trophy text-brand-c" /> {{ t("dashboard.topProductsTitle") }}</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>{{ t("dashboard.product") }}</th>
                <th class="text-end">{{ t("dashboard.units") }}</th>
                <th class="text-end">{{ t("dashboard.revenue") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in (overview.top_products || []).slice(0, 8)" :key="p.id">
                <td>
                  <div class="fw-semibold">{{ p.name }}</div>
                  <div class="thin-progress">
                    <div class="thin-progress-bar" :style="{ width: `${Math.round((Number(p.revenue) / maxTopRev) * 100)}%` }" />
                  </div>
                </td>
                <td class="text-end tabular-nums">{{ p.units_sold }}</td>
                <td class="text-end fw-semibold tabular-nums">{{ fmtCurrency(p.revenue) }}</td>
              </tr>
              <tr v-if="!(overview.top_products || []).length">
                <td colspan="3">
                  <div class="empty-state"><i class="bi bi-bar-chart" />{{ t("dashboard.noSales") }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
