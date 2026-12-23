<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { store, loadCoreData } from "../composables/useStore";
import { useToast } from "../composables/useToast";
import { fmtCurrency, fmtDateTime, exportCsv } from "../utils/format";

const emit = defineEmits(["navigate"]);
const { t, locale } = useI18n();
const { toast } = useToast();

const tab = ref(store.inventoryInitialTab || "catalog");
const search = ref("");
const catFilter = ref("");
const movements = ref([]);

const productModal = ref(false);
const editingProduct = ref(null);
const prodForm = ref({});
const adjustModal = ref(null);
const adjustDelta = ref(0);
const adjustNotes = ref("");
const catModal = ref(false);
const newCatName = ref("");

const filteredProducts = computed(() => {
  const q = search.value.trim().toLowerCase();
  return store.products.filter((p) => {
    const matchQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    const matchCat = !catFilter.value || String(p.category_id) === String(catFilter.value);
    return matchQ && matchCat;
  });
});

async function switchTab(next) {
  tab.value = next;
  store.inventoryInitialTab = "catalog";
  if (next === "movements") movements.value = await API.getMovements().catch(() => []);
  if (next === "alerts" || next === "categories") await loadCoreData();
}

function openProductModal(product = null) {
  editingProduct.value = product;
  prodForm.value = product
    ? {
        sku: product.sku,
        name: product.name,
        category_id: product.category_id || "",
        supplier_id: product.supplier_id || "",
        cost_price: Number(product.cost_price),
        selling_price: Number(product.selling_price),
        reorder_level: Number(product.reorder_level),
      }
    : {
        sku: "",
        name: "",
        category_id: "",
        supplier_id: "",
        cost_price: 0,
        selling_price: 0,
        stock_quantity: 10,
        reorder_level: 5,
      };
  productModal.value = true;
}

async function saveProduct() {
  try {
    const payload = {
      ...prodForm.value,
      category_id: prodForm.value.category_id || null,
      supplier_id: prodForm.value.supplier_id || null,
      cost_price: Number(prodForm.value.cost_price),
      selling_price: Number(prodForm.value.selling_price),
      reorder_level: Number(prodForm.value.reorder_level),
    };
    if (editingProduct.value) {
      await API.updateProduct(editingProduct.value.id, payload);
    } else {
      payload.stock_quantity = Number(prodForm.value.stock_quantity || 0);
      await API.createProduct(payload);
    }
    productModal.value = false;
    await loadCoreData();
    toast(t("inventory.saved"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

function openAdjust(p) {
  adjustModal.value = p;
  adjustDelta.value = 0;
  adjustNotes.value = "";
}

async function submitAdjust() {
  try {
    await API.adjustStock(adjustModal.value.id, {
      quantity_change: Number(adjustDelta.value),
      notes: adjustNotes.value,
    });
    adjustModal.value = null;
    await loadCoreData();
    if (tab.value === "movements") movements.value = await API.getMovements();
    toast(t("inventory.adjusted"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

async function submitCategory() {
  try {
    await API.createCategory(newCatName.value);
    newCatName.value = "";
    catModal.value = false;
    await loadCoreData();
    toast(t("inventory.categoryAdded"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

function restockProduct(p) {
  store.prefillPurchaseProduct = p;
  emit("navigate", "purchases");
}

function doExport() {
  exportCsv(
    `inventory-${new Date().toISOString().slice(0, 10)}.csv`,
    ["SKU", "Name", "Category", "Supplier", "Cost", "Price", "Stock", "Reorder"],
    store.products.map((p) => [p.sku, p.name, p.category_name || "", p.supplier_name || "", p.cost_price, p.selling_price, p.stock_quantity, p.reorder_level]),
  );
}

onMounted(() => {
  if (tab.value === "movements") switchTab("movements");
  store.inventoryInitialTab = "catalog";
});
</script>

<template>
  <div class="flex-col gap-3">
    <div class="flex flex-wrap justify-between items-center gap-2">
      <div class="pill-group">
        <button v-for="id in ['catalog', 'alerts', 'movements', 'categories']" :key="id" type="button" :class="['pill-btn', { active: tab === id }]" @click="switchTab(id)">
          {{ t(`inventory.${id}`) }}
        </button>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-soft btn-sm" @click="doExport"><i class="bi bi-download" /> {{ t("common.exportCsv") }}</button>
        <button type="button" class="btn btn-soft btn-sm" @click="catModal = true"><i class="bi bi-tag" /> {{ t("inventory.newCategory") }}</button>
        <button type="button" class="btn btn-brand btn-sm" @click="openProductModal(null)"><i class="bi bi-plus-lg" /> {{ t("inventory.addProduct") }}</button>
      </div>
    </div>

    <div v-if="tab === 'catalog'" class="card">
      <div class="card-header">
        <div class="flex flex-wrap items-center gap-2">
          <div class="search-wrap" style="min-width: 230px">
            <i class="bi bi-search" />
            <input v-model="search" type="text" class="input input-sm" :placeholder="t('inventory.filterPlaceholder')" />
          </div>
          <select v-model="catFilter" class="select select-sm" style="width: auto">
            <option value="">{{ t("inventory.allCategories") }}</option>
            <option v-for="c in store.categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <span class="small text-muted-c tabular-nums">{{ t("inventory.countLabel", { count: filteredProducts.length }) }}</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("inventory.sku") }}</th>
              <th>{{ t("inventory.name") }}</th>
              <th>{{ t("inventory.category") }}</th>
              <th class="text-end">{{ t("inventory.cost") }}</th>
              <th class="text-end">{{ t("inventory.price") }}</th>
              <th class="text-end">{{ t("inventory.margin") }}</th>
              <th class="text-end">{{ t("inventory.stock") }}</th>
              <th class="text-end">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filteredProducts" :key="p.id">
              <td class="xsmall text-muted-c tabular-nums">{{ p.sku }}</td>
              <td class="fw-semibold">{{ p.name }}</td>
              <td>{{ p.category_name || "-" }}</td>
              <td class="text-end tabular-nums">{{ fmtCurrency(p.cost_price) }}</td>
              <td class="text-end tabular-nums fw-semibold">{{ fmtCurrency(p.selling_price) }}</td>
              <td class="text-end tabular-nums small">
                {{ Number(p.selling_price) > 0 ? (((Number(p.selling_price) - Number(p.cost_price)) / Number(p.selling_price)) * 100).toFixed(1) : "0.0" }}%
              </td>
              <td :class="['text-end tabular-nums fw-bold', Number(p.stock_quantity) <= Number(p.reorder_level || 5) ? 'text-danger-c' : '']">
                {{ p.stock_quantity }}
              </td>
              <td class="text-end nowrap">
                <div class="flex justify-end gap-1">
                  <button type="button" class="btn btn-soft btn-sm" @click="openProductModal(p)">{{ t("common.edit") }}</button>
                  <button type="button" class="btn btn-brand btn-sm" @click="openAdjust(p)">{{ t("inventory.adjust") }}</button>
                </div>
              </td>
            </tr>
            <tr v-if="!filteredProducts.length">
              <td colspan="8"><div class="empty-state"><i class="bi bi-box-seam" />{{ t("inventory.noProducts") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-else-if="tab === 'alerts'" class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("inventory.sku") }}</th>
              <th>{{ t("inventory.name") }}</th>
              <th>{{ t("inventory.supplier") }}</th>
              <th class="text-end">{{ t("inventory.stock") }}</th>
              <th class="text-end">{{ t("inventory.reorder") }}</th>
              <th class="text-end">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in store.lowStock" :key="p.id">
              <td class="xsmall text-muted-c tabular-nums">{{ p.sku }}</td>
              <td class="fw-semibold">{{ p.name }}</td>
              <td>{{ p.supplier_name || "-" }}</td>
              <td class="text-end fw-bold text-danger-c tabular-nums">{{ p.stock_quantity }}</td>
              <td class="text-end tabular-nums">{{ p.reorder_level }}</td>
              <td class="text-end">
                <button type="button" class="btn btn-brand btn-sm" @click="restockProduct(p)">{{ t("inventory.restock") }}</button>
              </td>
            </tr>
            <tr v-if="!store.lowStock.length">
              <td colspan="6"><div class="empty-state"><i class="bi bi-check2-circle" />{{ t("inventory.noAlerts") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-else-if="tab === 'movements'" class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ t("common.date") }}</th>
              <th>{{ t("inventory.name") }}</th>
              <th>{{ t("inventory.type") }}</th>
              <th class="text-end">{{ t("inventory.delta") }}</th>
              <th>{{ t("inventory.user") }}</th>
              <th>{{ t("common.notes") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in movements" :key="m.id">
              <td class="xsmall text-muted-c nowrap">{{ fmtDateTime(m.created_at, locale) }}</td>
              <td>
                <div class="fw-semibold">{{ m.product_name }}</div>
                <div class="xsmall text-muted-c">{{ m.sku }}</div>
              </td>
              <td><span :class="['status-pill', `status-${m.movement_type}`]">{{ t(`status.${m.movement_type}`) }}</span></td>
              <td :class="['text-end fw-bold tabular-nums', m.quantity_change >= 0 ? 'text-success-c' : 'text-danger-c']">
                {{ m.quantity_change >= 0 ? "+" : "" }}{{ m.quantity_change }}
              </td>
              <td>{{ m.user_name || "-" }}</td>
              <td class="small text-muted-c">{{ m.notes || "-" }}</td>
            </tr>
            <tr v-if="!movements.length">
              <td colspan="6"><div class="empty-state"><i class="bi bi-journal-text" />{{ t("inventory.noMovements") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-else class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>{{ t("inventory.categoryName") }}</th>
              <th class="text-end">{{ t("inventory.productCount") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in store.categories" :key="c.id">
              <td class="tabular-nums text-muted-c">{{ c.id }}</td>
              <td class="fw-semibold">{{ c.name }}</td>
              <td class="text-end tabular-nums">{{ c.product_count ?? 0 }}</td>
            </tr>
            <tr v-if="!store.categories.length">
              <td colspan="3"><div class="empty-state"><i class="bi bi-tags" />{{ t("inventory.noCategories") }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Product Modal -->
    <div v-if="productModal" class="modal-backdrop" @click.self="productModal = false">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ editingProduct ? t("inventory.editProduct") : t("inventory.addProduct") }}</strong>
          <button type="button" class="btn-ghost" @click="productModal = false"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="saveProduct">
          <div class="modal-body form-grid">
            <div>
              <label class="label">{{ t("inventory.sku") }}</label>
              <input v-model="prodForm.sku" required class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("inventory.name") }}</label>
              <input v-model="prodForm.name" required class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("inventory.category") }}</label>
              <select v-model="prodForm.category_id" class="select select-sm">
                <option value="">{{ t("inventory.noCategory") }}</option>
                <option v-for="c in store.categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">{{ t("inventory.supplier") }}</label>
              <select v-model="prodForm.supplier_id" class="select select-sm">
                <option value="">{{ t("inventory.noSupplier") }}</option>
                <option v-for="s in store.suppliers" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">{{ t("inventory.cost") }}</label>
              <input v-model="prodForm.cost_price" type="number" min="0" step="0.01" required class="input input-sm tabular-nums" />
            </div>
            <div>
              <label class="label">{{ t("inventory.price") }}</label>
              <input v-model="prodForm.selling_price" type="number" min="0" step="0.01" required class="input input-sm tabular-nums" />
            </div>
            <div>
              <label class="label">{{ t("inventory.reorder") }}</label>
              <input v-model="prodForm.reorder_level" type="number" min="0" required class="input input-sm tabular-nums" />
            </div>
            <div v-if="!editingProduct">
              <label class="label">{{ t("inventory.initialStock") }}</label>
              <input v-model="prodForm.stock_quantity" type="number" min="0" required class="input input-sm tabular-nums" />
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="productModal = false">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("common.save") }}</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Adjust Modal -->
    <div v-if="adjustModal" class="modal-backdrop" @click.self="adjustModal = null">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ t("inventory.adjustTitle") }} — {{ adjustModal.name }}</strong>
          <button type="button" class="btn-ghost" @click="adjustModal = null"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="submitAdjust">
          <div class="modal-body flex-col gap-3">
            <div class="alert-box small">
              {{ t("inventory.currentStock") }}: <strong class="tabular-nums">{{ adjustModal.stock_quantity }}</strong> ·
              {{ t("inventory.projectedStock") }}:
              <strong :class="['tabular-nums', Number(adjustModal.stock_quantity) + Number(adjustDelta || 0) < 0 ? 'text-danger-c' : 'text-brand-c']">
                {{ Number(adjustModal.stock_quantity) + Number(adjustDelta || 0) }}
              </strong>
            </div>
            <div>
              <label class="label">{{ t("inventory.qtyChange") }}</label>
              <input v-model="adjustDelta" type="number" step="1" required class="input tabular-nums" />
            </div>
            <div>
              <label class="label">{{ t("inventory.reason") }}</label>
              <input v-model="adjustNotes" type="text" class="input" />
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="adjustModal = null">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("inventory.applyAdjust") }}</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Category Modal -->
    <div v-if="catModal" class="modal-backdrop" @click.self="catModal = false">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ t("inventory.newCategory") }}</strong>
          <button type="button" class="btn-ghost" @click="catModal = false"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="submitCategory">
          <div class="modal-body">
            <label class="label">{{ t("inventory.categoryName") }}</label>
            <input v-model="newCatName" required class="input" />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="catModal = false">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("common.create") }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
