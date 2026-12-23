<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { useToast } from "../composables/useToast";
import { useConfirm } from "../composables/useConfirm";
import { fmtCurrency, exportCsv } from "../utils/format";

const { t } = useI18n();
const { toast } = useToast();
const { askConfirm } = useConfirm();

const start = ref("");
const end = ref("");
const expenses = ref([]);
const modal = ref(false);
const form = ref({});

const total = computed(() => expenses.value.reduce((s, e) => s + Number(e.amount || 0), 0));

async function load() {
  try {
    expenses.value = await API.getExpenses(start.value, end.value);
  } catch (err) {
    toast(err.message, "error");
  }
}

function openAdd() {
  form.value = {
    category: "",
    description: "",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
  };
  modal.value = true;
}

async function save() {
  try {
    await API.createExpense({ ...form.value, amount: Number(form.value.amount) });
    modal.value = false;
    await load();
    toast(t("expenses.saved"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

async function remove(id) {
  const ok = await askConfirm({
    title: t("expenses.deleteTitle"),
    message: t("expenses.deleteMsg"),
    confirmText: t("common.delete"),
    variant: "danger",
  });
  if (!ok) return;
  try {
    await API.deleteExpense(id);
    await load();
    toast(t("expenses.deleted"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

function doExport() {
  exportCsv(
    `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Date", "Category", "Description", "Recorded By", "Amount"],
    expenses.value.map((e) => [String(e.expense_date).slice(0, 10), e.category, e.description, e.recorded_by || "", e.amount]),
  );
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="card-header">
      <div class="flex flex-wrap items-center gap-2">
        <input v-model="start" type="date" class="input input-sm" style="width: auto" />
        <span class="small text-muted-c">{{ t("common.to") }}</span>
        <input v-model="end" type="date" class="input input-sm" style="width: auto" />
        <button type="button" class="btn btn-soft btn-sm" @click="load">{{ t("common.filter") }}</button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="small text-muted-c">
          {{ t("common.total") }}: <strong class="tabular-nums" style="color: var(--text-primary)">{{ fmtCurrency(total) }}</strong>
        </span>
        <button type="button" class="btn btn-soft btn-sm" @click="doExport"><i class="bi bi-download" /> CSV</button>
        <button type="button" class="btn btn-brand btn-sm" @click="openAdd"><i class="bi bi-plus-lg" /> {{ t("expenses.logExpense") }}</button>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ t("common.date") }}</th>
            <th>{{ t("expenses.category") }}</th>
            <th>{{ t("expenses.description") }}</th>
            <th>{{ t("expenses.recordedBy") }}</th>
            <th class="text-end">{{ t("expenses.amount") }}</th>
            <th class="text-end">{{ t("common.actions") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in expenses" :key="e.id">
            <td class="small text-muted-c tabular-nums">{{ String(e.expense_date).slice(0, 10) }}</td>
            <td><span class="stock-badge">{{ e.category }}</span></td>
            <td>{{ e.description }}</td>
            <td class="small text-muted-c">{{ e.recorded_by || "-" }}</td>
            <td class="text-end fw-semibold tabular-nums">{{ fmtCurrency(e.amount) }}</td>
            <td class="text-end">
              <button type="button" class="btn-ghost-danger" @click="remove(e.id)"><i class="bi bi-trash3" /></button>
            </td>
          </tr>
          <tr v-if="!expenses.length">
            <td colspan="6"><div class="empty-state"><i class="bi bi-wallet2" />{{ t("expenses.empty") }}</div></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="modal" class="modal-backdrop" @click.self="modal = false">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ t("expenses.logExpense") }}</strong>
          <button type="button" class="btn-ghost" @click="modal = false"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="save">
          <div class="modal-body form-grid">
            <div>
              <label class="label">{{ t("expenses.category") }}</label>
              <input v-model="form.category" required class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("common.date") }}</label>
              <input v-model="form.expense_date" type="date" class="input input-sm" />
            </div>
            <div class="span-2">
              <label class="label">{{ t("expenses.description") }}</label>
              <input v-model="form.description" required class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("expenses.amount") }}</label>
              <input v-model="form.amount" type="number" step="0.01" min="0.01" required class="input input-sm tabular-nums" />
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="modal = false">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("common.save") }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
