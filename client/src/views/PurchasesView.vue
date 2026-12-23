<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { store, loadCoreData } from "../composables/useStore";
import { useToast } from "../composables/useToast";
import { fmtCurrency, fmtDate } from "../utils/format";

const { t, locale } = useI18n();
const { toast } = useToast();

const supplierId = ref("");
const notes = ref("");
const lines = ref([]);
const history = ref([]);

const totalPreview = computed(() =>
  lines.value.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unit_cost || 0), 0),
);

function addLine(prod = null) {
  const p = prod || store.products[0];
  lines.value.push({
    product_id: p ? p.id : "",
    quantity: prod ? Math.max(1, Number(prod.reorder_level) * 2 - Number(prod.stock_quantity)) : 1,
    unit_cost: p ? Number(p.cost_price) : 0,
  });
}

function onProductChange(line) {
  const p = store.products.find((item) => item.id === Number(line.product_id));
  if (p) line.unit_cost = Number(p.cost_price);
}

async function loadHistory() {
  history.value = await API.getPurchases().catch(() => []);
}

async function commit() {
  if (!lines.value.length) return;
  try {
    await API.createPurchase({
      supplier_id: supplierId.value || null,
      notes: notes.value,
      items: lines.value.map((l) => ({
        product_id: Number(l.product_id),
        quantity: Number(l.quantity),
        unit_cost: Number(l.unit_cost),
      })),
    });
    notes.value = "";
    lines.value = [];
    addLine();
    await loadCoreData();
    await loadHistory();
    toast(t("purchases.committed"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

onMounted(async () => {
  supplierId.value = store.suppliers[0]?.id || "";
  if (store.prefillPurchaseProduct) {
    addLine(store.prefillPurchaseProduct);
    store.prefillPurchaseProduct = null;
  } else if (store.products.length) {
    addLine();
  }
  await loadHistory();
});
</script>

<template>
  <div class="flex-col gap-4">
    <div class="card">
      <div class="card-header">
        <div>
          <div class="fw-bold">{{ t("purchases.title") }}</div>
          <div class="xsmall text-muted-c">{{ t("purchases.subtitle") }}</div>
        </div>
      </div>
      <form class="card-body flex-col gap-3" @submit.prevent="commit">
        <div class="form-grid">
          <div>
            <label class="label">{{ t("purchases.supplier") }}</label>
            <select v-model="supplierId" class="select select-sm">
              <option v-for="s in store.suppliers" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">{{ t("common.notes") }}</label>
            <input v-model="notes" type="text" class="input input-sm" :placeholder="t('purchases.notesPlaceholder')" />
          </div>
        </div>

        <div class="flex-col gap-2">
          <div v-for="(line, idx) in lines" :key="idx" class="flex flex-wrap items-center gap-2">
            <select v-model="line.product_id" class="select select-sm grow" style="min-width: 220px" @change="onProductChange(line)">
              <option v-for="p in store.products" :key="p.id" :value="p.id">
                {{ p.name }} ({{ p.sku }}) — {{ p.stock_quantity }}
              </option>
            </select>
            <input v-model="line.quantity" type="number" min="1" step="1" required class="input input-sm tabular-nums" style="width: 100px" />
            <input v-model="line.unit_cost" type="number" min="0" step="0.01" required class="input input-sm tabular-nums" style="width: 120px" />
            <button type="button" class="btn-ghost-danger" @click="lines.splice(idx, 1)">
              <i class="bi bi-x-lg" />
            </button>
          </div>
          <div v-if="!lines.length" class="small text-muted-c">{{ t("purchases.emptyLines") }}</div>
        </div>

        <div class="flex flex-wrap justify-between items-center gap-2" style="border-top: 1px solid var(--border-color); padding-top: 0.85rem">
          <button type="button" class="btn btn-soft btn-sm" @click="addLine()">
            <i class="bi bi-plus-lg" /> {{ t("purchases.addLine") }}
          </button>
          <div class="flex items-center gap-3">
            <span class="small text-muted-c">
              {{ t("purchases.estimatedTotal") }}:
              <strong class="tabular-nums" style="color: var(--text-primary); font-size: 1.05rem">{{ fmtCurrency(totalPreview) }}</strong>
            </span>
            <button type="submit" :disabled="!lines.length" class="btn btn-brand btn-sm">
              <i class="bi bi-box-arrow-in-down" /> {{ t("purchases.commit") }}
            </button>
          </div>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><span class="fw-bold">{{ t("purchases.history") }}</span></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("purchases.ref") }}</th>
              <th>{{ t("purchases.supplier") }}</th>
              <th>{{ t("purchases.recordedBy") }}</th>
              <th>{{ t("common.notes") }}</th>
              <th class="text-end">{{ t("purchases.totalCost") }}</th>
              <th>{{ t("common.date") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="po in history" :key="po.id">
              <td class="fw-semibold tabular-nums">{{ po.reference_no }}</td>
              <td>{{ po.supplier_name || "-" }}</td>
              <td>{{ po.user_name || "-" }}</td>
              <td class="small text-muted-c">{{ po.notes || "-" }}</td>
              <td class="text-end fw-semibold tabular-nums">{{ fmtCurrency(po.total_cost) }}</td>
              <td class="small text-muted-c">{{ fmtDate(po.purchase_date, locale) }}</td>
            </tr>
            <tr v-if="!history.length">
              <td colspan="6"><div class="empty-state"><i class="bi bi-truck" />{{ t("purchases.empty") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
