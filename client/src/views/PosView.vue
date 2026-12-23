<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { store, loadCoreData, openReceipt } from "../composables/useStore";
import { useToast } from "../composables/useToast";
import { fmtCurrency } from "../utils/format";

const { t } = useI18n();
const { toast } = useToast();

const search = ref("");
const categoryId = ref("");
const customerId = ref("");
const discount = ref(0);
const taxPercent = ref(18);
const paymentMethod = ref("cash");
const amountPaid = ref(0);
const paidTouched = ref(false);
const checkingOut = ref(false);
const cart = ref([]);

const filteredProducts = computed(() => {
  const q = search.value.trim().toLowerCase();
  return store.products.filter((p) => {
    const matchCat = !categoryId.value || String(p.category_id) === String(categoryId.value);
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.category_name || "").toLowerCase().includes(q);
    return matchCat && matchQ;
  });
});

const cartQtyMap = computed(() => {
  const map = new Map();
  for (const item of cart.value) map.set(item.product_id, item.quantity);
  return map;
});

const cartCount = computed(() => cart.value.reduce((s, i) => s + i.quantity, 0));
const subtotal = computed(() => cart.value.reduce((s, i) => s + i.quantity * i.unit_price, 0));
const effectiveDiscount = computed(() => Math.min(Math.max(0, Number(discount.value || 0)), subtotal.value));
const taxAmount = computed(() => Math.max(0, subtotal.value - effectiveDiscount.value) * (Math.max(0, Number(taxPercent.value || 0)) / 100));
const grandTotal = computed(() => Math.max(0, subtotal.value - effectiveDiscount.value) + taxAmount.value);
const paidDiff = computed(() => Number(amountPaid.value || 0) - grandTotal.value);

watch(grandTotal, (val) => {
  if (!paidTouched.value) amountPaid.value = Number(val.toFixed(2));
});

function addToCart(product) {
  if (Number(product.stock_quantity) <= 0) return;
  const existing = cart.value.find((i) => i.product_id === product.id);
  if (existing) {
    if (existing.quantity >= Number(product.stock_quantity)) {
      return toast(t("pos.maxStock", { count: product.stock_quantity }), "error");
    }
    existing.quantity += 1;
  } else {
    cart.value.push({
      product_id: product.id,
      name: product.name,
      unit_price: Number(product.selling_price),
      quantity: 1,
    });
  }
  paidTouched.value = false;
}

function updateQty(idx, delta) {
  const item = cart.value[idx];
  const product = store.products.find((p) => p.id === item.product_id);
  const next = item.quantity + delta;
  if (next <= 0) cart.value.splice(idx, 1);
  else if (product && next > Number(product.stock_quantity)) {
    return toast(t("pos.maxStock", { count: product.stock_quantity }), "error");
  } else item.quantity = next;
  paidTouched.value = false;
}

function clearCart() {
  cart.value = [];
  discount.value = 0;
  paidTouched.value = false;
  amountPaid.value = 0;
}

async function checkout() {
  if (!cart.value.length) return toast(t("pos.addFirst"), "error");
  checkingOut.value = true;
  try {
    const res = await API.createInvoice({
      customer_id: customerId.value || null,
      items: cart.value.map(({ product_id, quantity }) => ({ product_id, quantity })),
      discount_amount: effectiveDiscount.value,
      tax_rate: Math.max(0, Number(taxPercent.value || 0)) / 100,
      amount_paid: Number(amountPaid.value || 0),
      payment_method: paymentMethod.value,
    });
    clearCart();
    await loadCoreData();
    toast(t("pos.invoiceCreated", { number: res.invoice.invoice_number }), "success");
    await openReceipt(res.invoice.id);
  } catch (err) {
    toast(err.message, "error");
  } finally {
    checkingOut.value = false;
  }
}
</script>

<template>
  <div class="grid-pos">
    <div class="flex-col gap-3">
      <div class="card">
        <div class="card-body flex-col gap-2">
          <div class="search-wrap">
            <i class="bi bi-search" />
            <input v-model="search" type="text" class="input" :placeholder="t('pos.searchPlaceholder')" />
          </div>
          <div class="chips-row">
            <button type="button" :class="['chip-btn', { active: categoryId === '' }]" @click="categoryId = ''">
              {{ t("pos.allItems") }}
            </button>
            <button
              v-for="cat in store.categories"
              :key="cat.id"
              type="button"
              :class="['chip-btn', { active: String(categoryId) === String(cat.id) }]"
              @click="categoryId = cat.id"
            >
              {{ cat.name }}
            </button>
          </div>
        </div>
      </div>

      <div class="pos-products-grid">
        <button
          v-for="p in filteredProducts"
          :key="p.id"
          type="button"
          :disabled="Number(p.stock_quantity) <= 0"
          :class="['product-tile', { 'in-cart': cartQtyMap.has(p.id) }]"
          @click="addToCart(p)"
        >
          <span v-if="cartQtyMap.has(p.id)" class="tile-qty-badge tabular-nums">
            {{ cartQtyMap.get(p.id) }}
          </span>
          <div>
            <div class="flex justify-between xsmall text-muted-c mb-1">
              <span>{{ p.sku }}</span>
              <span class="truncate">{{ p.category_name || "" }}</span>
            </div>
            <div class="fw-semibold" style="font-size: 0.89rem; line-height: 1.3">{{ p.name }}</div>
          </div>
          <div class="flex justify-between items-center mt-2">
            <span class="fw-bold text-brand-c tabular-nums">{{ fmtCurrency(p.selling_price) }}</span>
            <span
              :class="[
                'stock-badge tabular-nums',
                Number(p.stock_quantity) <= 0 ? 'out' : Number(p.stock_quantity) <= Number(p.reorder_level || 5) ? 'low' : '',
              ]"
            >
              {{ Number(p.stock_quantity) <= 0 ? t("pos.out") : t("pos.left", { count: p.stock_quantity }) }}
            </span>
          </div>
        </button>

        <div v-if="!filteredProducts.length" class="card empty-state" style="grid-column: 1 / -1">
          <i class="bi bi-search" /> {{ t("pos.noProducts") }}
        </div>
      </div>
    </div>

    <div class="card pos-cart-panel">
      <div class="card-header">
        <div class="flex items-center gap-2">
          <span class="fw-bold">{{ t("pos.cart") }}</span>
          <span class="badge-count tabular-nums">{{ cartCount }}</span>
        </div>
        <button type="button" class="btn-ghost-danger small" @click="clearCart">{{ t("pos.clear") }}</button>
      </div>
      <div class="card-body flex-col gap-3">
        <div>
          <label class="label">{{ t("pos.customer") }}</label>
          <select v-model="customerId" class="select select-sm">
            <option value="">{{ t("pos.walkIn") }}</option>
            <option v-for="c in store.customers" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>

        <div class="cart-list">
          <div v-for="(item, idx) in cart" :key="item.product_id" class="cart-item">
            <div class="grow">
              <div class="small fw-semibold truncate">{{ item.name }}</div>
              <div class="xsmall text-muted-c tabular-nums">{{ fmtCurrency(item.unit_price) }}</div>
            </div>
            <div class="flex items-center gap-1">
              <div class="qty-stepper">
                <button type="button" @click="updateQty(idx, -1)">−</button>
                <span class="tabular-nums">{{ item.quantity }}</span>
                <button type="button" @click="updateQty(idx, 1)">+</button>
              </div>
              <button type="button" class="btn-ghost-danger" @click="cart.splice(idx, 1); paidTouched = false">
                <i class="bi bi-trash3" />
              </button>
            </div>
          </div>
          <div v-if="!cart.length" class="empty-state" style="padding: 1.5rem 0.5rem">
            <i class="bi bi-bag" /> <span class="small">{{ t("pos.emptyCart") }}</span>
          </div>
        </div>

        <div class="form-grid">
          <div>
            <label class="label">{{ t("pos.discount") }}</label>
            <input v-model="discount" type="number" min="0" step="0.01" class="input input-sm tabular-nums" @input="paidTouched = false" />
          </div>
          <div>
            <label class="label">{{ t("pos.taxRate") }}</label>
            <input v-model="taxPercent" type="number" min="0" max="100" step="0.1" class="input input-sm tabular-nums" @input="paidTouched = false" />
          </div>
          <div>
            <label class="label">{{ t("pos.paymentMethod") }}</label>
            <select v-model="paymentMethod" class="select select-sm">
              <option value="cash">{{ t("pos.cash") }}</option>
              <option value="card">{{ t("pos.card") }}</option>
              <option value="mobile_money">{{ t("pos.mobile_money") }}</option>
              <option value="bank_transfer">{{ t("pos.bank_transfer") }}</option>
            </select>
          </div>
          <div>
            <label class="label">{{ t("pos.amountPaid") }}</label>
            <input v-model="amountPaid" type="number" min="0" step="0.01" class="input input-sm tabular-nums" @input="paidTouched = true" />
          </div>
        </div>

        <div class="small" style="border-top: 1px solid var(--border-color); padding-top: 0.75rem">
          <div class="flex justify-between text-muted-c mb-1">
            <span>{{ t("pos.subtotal") }}</span>
            <span class="tabular-nums">{{ fmtCurrency(subtotal) }}</span>
          </div>
          <div class="flex justify-between text-muted-c mb-1">
            <span>{{ t("pos.discount") }}</span>
            <span class="tabular-nums">-{{ fmtCurrency(effectiveDiscount) }}</span>
          </div>
          <div class="flex justify-between text-muted-c mb-2">
            <span>{{ t("pos.tax") }}</span>
            <span class="tabular-nums">{{ fmtCurrency(taxAmount) }}</span>
          </div>
          <div class="flex justify-between fw-bold" style="font-size: 1.2rem; border-top: 1px solid var(--border-color); padding-top: 0.55rem">
            <span>{{ t("common.total") }}</span>
            <span class="tabular-nums">{{ fmtCurrency(grandTotal) }}</span>
          </div>
          <div v-if="cart.length && Math.abs(paidDiff) >= 0.01" class="flex justify-between mt-1 xsmall">
            <span class="text-muted-c">{{ paidDiff > 0 ? t("pos.changeDue") : t("pos.balanceRemaining") }}</span>
            <span :class="['fw-bold tabular-nums', paidDiff > 0 ? 'text-success-c' : 'text-warning-c']">
              {{ fmtCurrency(Math.abs(paidDiff)) }}
            </span>
          </div>
        </div>

        <button type="button" :disabled="checkingOut || !cart.length" class="btn btn-brand btn-lg w-full" @click="checkout">
          <i class="bi bi-check2-circle" /> {{ t("pos.completeSale") }}
        </button>
      </div>
    </div>
  </div>
</template>
