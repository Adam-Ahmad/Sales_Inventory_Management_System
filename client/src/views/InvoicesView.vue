<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { isManagerOrAdmin, loadCoreData, openReceipt } from "../composables/useStore";
import { useToast } from "../composables/useToast";
import { useConfirm } from "../composables/useConfirm";
import { fmtCurrency, fmtDateTime, exportCsv } from "../utils/format";

const { t, locale } = useI18n();
const { toast } = useToast();
const { askConfirm } = useConfirm();

const invoices = ref([]);
const statusFilter = ref("");
const search = ref("");
const payingInvoice = ref(null);
const payAmount = ref(0);

async function load() {
  try {
    invoices.value = await API.getInvoices({ status: statusFilter.value, q: search.value.trim() });
  } catch (err) {
    toast(err.message, "error");
  }
}

const summary = computed(() => {
  const active = invoices.value.filter((i) => i.status !== "void");
  const billed = active.reduce((s, i) => s + Number(i.total_amount || 0), 0);
  const collected = active.reduce((s, i) => s + Number(i.amount_paid || 0), 0);
  return { count: invoices.value.length, billed, collected, balance: Math.max(0, billed - collected) };
});

function openPay(inv) {
  payingInvoice.value = inv;
  payAmount.value = Number(Math.max(0, Number(inv.total_amount) - Number(inv.amount_paid)).toFixed(2));
}

async function submitPayment() {
  try {
    await API.recordPayment(payingInvoice.value.id, Number(payAmount.value));
    payingInvoice.value = null;
    await load();
    toast(t("invoices.paymentSuccess"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

async function handleVoid(inv) {
  const ok = await askConfirm({
    title: t("invoices.voidTitle"),
    message: t("invoices.voidMessage"),
    confirmText: t("invoices.void"),
    variant: "danger",
  });
  if (!ok) return;
  try {
    await API.voidInvoice(inv.id);
    await loadCoreData();
    await load();
    toast(t("invoices.voidSuccess"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

function doExport() {
  exportCsv(
    `invoices-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Invoice #", "Date", "Customer", "Cashier", "Total", "Paid", "Method", "Status"],
    invoices.value.map((i) => [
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
}

onMounted(load);
</script>

<template>
  <div class="flex-col gap-4">
    <div class="grid-kpis-4">
      <div class="kpi-card">
        <div>
          <div class="kpi-label">{{ t("invoices.shown") }}</div>
          <div class="kpi-value">{{ summary.count }}</div>
        </div>
        <div class="kpi-icon brand"><i class="bi bi-receipt" /></div>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">{{ t("invoices.billed") }}</div>
          <div class="kpi-value">{{ fmtCurrency(summary.billed) }}</div>
        </div>
        <div class="kpi-icon info"><i class="bi bi-currency-dollar" /></div>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">{{ t("invoices.collected") }}</div>
          <div class="kpi-value">{{ fmtCurrency(summary.collected) }}</div>
        </div>
        <div class="kpi-icon success"><i class="bi bi-check-circle" /></div>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">{{ t("invoices.balance") }}</div>
          <div class="kpi-value">{{ fmtCurrency(summary.balance) }}</div>
        </div>
        <div class="kpi-icon warning"><i class="bi bi-hourglass-split" /></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="flex flex-wrap items-center gap-2">
          <div class="search-wrap" style="min-width: 220px">
            <i class="bi bi-search" />
            <input v-model="search" type="text" class="input input-sm" :placeholder="t('invoices.searchPlaceholder')" @input="load" />
          </div>
          <div class="pill-group">
            <button
              v-for="st in ['', 'paid', 'partial', 'unpaid', 'void']"
              :key="st"
              type="button"
              :class="['pill-btn', { active: statusFilter === st }]"
              @click="statusFilter = st; load()"
            >
              {{ st ? t(`status.${st}`) : t("common.all") }}
            </button>
          </div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" @click="doExport">
          <i class="bi bi-download" /> {{ t("common.exportCsv") }}
        </button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("invoices.invoiceNo") }}</th>
              <th>{{ t("common.date") }}</th>
              <th>{{ t("invoices.customer") }}</th>
              <th>{{ t("invoices.cashier") }}</th>
              <th class="text-end">{{ t("common.total") }}</th>
              <th class="text-end">{{ t("invoices.paid") }}</th>
              <th>{{ t("invoices.status") }}</th>
              <th class="text-end">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="inv in invoices" :key="inv.id">
              <td class="fw-semibold tabular-nums">{{ inv.invoice_number }}</td>
              <td class="small text-muted-c nowrap">{{ fmtDateTime(inv.created_at, locale) }}</td>
              <td>{{ inv.customer_name || t("pos.walkIn") }}</td>
              <td>{{ inv.cashier_name }}</td>
              <td class="text-end tabular-nums fw-semibold">{{ fmtCurrency(inv.total_amount) }}</td>
              <td class="text-end tabular-nums">{{ fmtCurrency(inv.amount_paid) }}</td>
              <td>
                <span :class="['status-pill', `status-${inv.status}`]">{{ t(`status.${inv.status}`) }}</span>
              </td>
              <td class="text-end nowrap">
                <div class="flex justify-end gap-1">
                  <button type="button" class="btn btn-soft btn-sm" @click="openReceipt(inv.id)">
                    <i class="bi bi-printer" /> {{ t("invoices.receipt") }}
                  </button>
                  <button v-if="inv.status === 'partial' || inv.status === 'unpaid'" type="button" class="btn btn-success-outline btn-sm" @click="openPay(inv)">
                    {{ t("invoices.pay") }}
                  </button>
                  <button v-if="inv.status !== 'void' && isManagerOrAdmin" type="button" class="btn btn-danger-outline btn-sm" @click="handleVoid(inv)">
                    {{ t("invoices.void") }}
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!invoices.length">
              <td colspan="8"><div class="empty-state"><i class="bi bi-receipt-cutoff" />{{ t("invoices.empty") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="payingInvoice" class="modal-backdrop" @click.self="payingInvoice = null">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ t("invoices.recordPayment") }} — {{ payingInvoice.invoice_number }}</strong>
          <button type="button" class="btn-ghost" @click="payingInvoice = null"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="submitPayment">
          <div class="modal-body flex-col gap-3">
            <div class="alert-box small">
              {{ t("common.total") }}: <strong class="tabular-nums">{{ fmtCurrency(payingInvoice.total_amount) }}</strong> ·
              {{ t("invoices.paid") }}: <strong class="tabular-nums">{{ fmtCurrency(payingInvoice.amount_paid) }}</strong>
            </div>
            <div>
              <label class="label">{{ t("invoices.paymentAmount") }}</label>
              <input v-model="payAmount" type="number" step="0.01" min="0.01" required class="input tabular-nums" />
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="payingInvoice = null">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("invoices.applyPayment") }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
