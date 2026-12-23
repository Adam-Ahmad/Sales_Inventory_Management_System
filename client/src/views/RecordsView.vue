<script setup>
import { ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { isManagerOrAdmin, store } from "../composables/useStore";
import { useToast } from "../composables/useToast";
import { fmtCurrency } from "../utils/format";

const { t } = useI18n();
const { toast } = useToast();

const customers = ref([]);
const suppliers = ref([]);
const modal = ref("");
const form = ref({});

async function load() {
  const [c, s] = await Promise.all([API.getCustomers(), API.getSuppliers()]);
  customers.value = c;
  suppliers.value = s;
  store.customers = c;
  store.suppliers = s;
}

function openCustomer() {
  form.value = { name: "", phone: "", email: "", address: "" };
  modal.value = "customer";
}

function openSupplier() {
  form.value = { name: "", contact_person: "", phone: "", email: "", address: "" };
  modal.value = "supplier";
}

async function save() {
  try {
    if (modal.value === "customer") {
      await API.createCustomer(form.value);
      toast(t("records.customerAdded"), "success");
    } else {
      await API.createSupplier(form.value);
      toast(t("records.supplierAdded"), "success");
    }
    modal.value = "";
    await load();
  } catch (err) {
    toast(err.message, "error");
  }
}

onMounted(load);
</script>

<template>
  <div class="grid-2">
    <div class="card">
      <div class="card-header">
        <span class="fw-bold"><i class="bi bi-person-lines-fill text-brand-c" /> {{ t("records.customers") }}</span>
        <button type="button" class="btn btn-brand btn-sm" @click="openCustomer">
          <i class="bi bi-plus-lg" /> {{ t("records.addCustomer") }}
        </button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("records.name") }}</th>
              <th>{{ t("records.phone") }}</th>
              <th class="text-end">{{ t("records.orders") }}</th>
              <th class="text-end">{{ t("records.spent") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in customers" :key="c.id">
              <td>
                <div class="fw-semibold">{{ c.name }}</div>
                <div class="xsmall text-muted-c">{{ c.email || "" }}</div>
              </td>
              <td class="small text-muted-c">{{ c.phone || "-" }}</td>
              <td class="text-end tabular-nums">{{ c.order_count ?? 0 }}</td>
              <td class="text-end tabular-nums fw-semibold">{{ fmtCurrency(c.total_spent || 0) }}</td>
            </tr>
            <tr v-if="!customers.length">
              <td colspan="4"><div class="empty-state"><i class="bi bi-people" />{{ t("records.noCustomers") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="fw-bold"><i class="bi bi-building text-brand-c" /> {{ t("records.suppliers") }}</span>
        <button v-if="isManagerOrAdmin" type="button" class="btn btn-brand btn-sm" @click="openSupplier">
          <i class="bi bi-plus-lg" /> {{ t("records.addSupplier") }}
        </button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("records.company") }}</th>
              <th>{{ t("records.contactPerson") }}</th>
              <th>{{ t("records.phone") }}</th>
              <th class="text-end">{{ t("records.skus") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in suppliers" :key="s.id">
              <td class="fw-semibold">{{ s.name }}</td>
              <td>{{ s.contact_person || "-" }}</td>
              <td class="small text-muted-c">{{ s.phone || "-" }}</td>
              <td class="text-end tabular-nums">{{ s.product_count ?? 0 }}</td>
            </tr>
            <tr v-if="!suppliers.length">
              <td colspan="4"><div class="empty-state"><i class="bi bi-building" />{{ t("records.noSuppliers") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="modal" class="modal-backdrop" @click.self="modal = ''">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ modal === "customer" ? t("records.addCustomer") : t("records.addSupplier") }}</strong>
          <button type="button" class="btn-ghost" @click="modal = ''"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="save">
          <div class="modal-body form-grid">
            <div class="span-2">
              <label class="label">{{ modal === "customer" ? t("records.name") : t("records.company") }}</label>
              <input v-model="form.name" required class="input input-sm" />
            </div>
            <div v-if="modal === 'supplier'">
              <label class="label">{{ t("records.contactPerson") }}</label>
              <input v-model="form.contact_person" class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("records.phone") }}</label>
              <input v-model="form.phone" class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("records.email") }}</label>
              <input v-model="form.email" type="email" class="input input-sm" />
            </div>
            <div class="span-2">
              <label class="label">{{ t("records.address") }}</label>
              <input v-model="form.address" class="input input-sm" />
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="modal = ''">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("common.save") }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
