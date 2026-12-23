<script setup>
import { useI18n } from "vue-i18n";
import { store } from "../composables/useStore";
import { fmtCurrency, fmtDateTime } from "../utils/format";

const { t, locale } = useI18n();
const close = () => { store.receiptInvoice = null; };
const printReceipt = () => window.print();
</script>

<template>
  <div v-if="store.receiptInvoice" class="modal-backdrop" @click.self="close">
    <div class="modal-dialog lg" role="dialog" aria-modal="true">
      <div class="modal-header">
        <strong class="fw-bold">{{ t("invoices.receiptTitle") }}</strong>
        <button type="button" class="btn-ghost" @click="close"><i class="bi bi-x-lg" /></button>
      </div>
      <div class="modal-body">
        <div id="invoice-print-area">
          <div class="flex justify-between items-start gap-3 mb-3" style="border-bottom: 1px solid var(--border-color); padding-bottom: 0.9rem">
            <div>
              <div class="fw-bold" style="font-size: 1.25rem">{{ t("invoices.receiptTitle") }}</div>
              <div class="small text-muted-c tabular-nums">{{ store.receiptInvoice.invoice_number }}</div>
              <span :class="['status-pill mt-1', `status-${store.receiptInvoice.status}`]">
                {{ t(`status.${store.receiptInvoice.status}`) }}
              </span>
            </div>
            <div class="small text-end">
              <div><strong>{{ t("common.date") }}:</strong> {{ fmtDateTime(store.receiptInvoice.created_at, locale) }}</div>
              <div><strong>{{ t("invoices.customer") }}:</strong> {{ store.receiptInvoice.customer_name || t("pos.walkIn") }}</div>
              <div><strong>{{ t("invoices.cashier") }}:</strong> {{ store.receiptInvoice.cashier_name }}</div>
            </div>
          </div>

          <div class="table-wrap mb-3">
            <table class="data-table">
              <thead>
                <tr>
                  <th>{{ t("invoices.item") }}</th>
                  <th class="text-end">{{ t("invoices.qty") }}</th>
                  <th class="text-end">{{ t("invoices.unit") }}</th>
                  <th class="text-end">{{ t("common.total") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in store.receiptInvoice.items" :key="item.id">
                  <td>
                    <div class="fw-medium">{{ item.product_name }}</div>
                    <div class="xsmall text-muted-c">{{ item.sku }}</div>
                  </td>
                  <td class="text-end tabular-nums">{{ item.quantity }}</td>
                  <td class="text-end tabular-nums">{{ fmtCurrency(item.unit_price) }}</td>
                  <td class="text-end tabular-nums fw-semibold">{{ fmtCurrency(item.line_total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="max-width: 260px; margin-inline-start: auto" class="small">
            <div class="flex justify-between mb-1">
              <span class="text-muted-c">{{ t("pos.subtotal") }}</span>
              <span class="tabular-nums">{{ fmtCurrency(store.receiptInvoice.subtotal) }}</span>
            </div>
            <div class="flex justify-between mb-1">
              <span class="text-muted-c">{{ t("pos.discount") }}</span>
              <span class="tabular-nums">-{{ fmtCurrency(store.receiptInvoice.discount_amount) }}</span>
            </div>
            <div class="flex justify-between mb-2">
              <span class="text-muted-c">{{ t("pos.tax") }}</span>
              <span class="tabular-nums">{{ fmtCurrency(store.receiptInvoice.tax_amount) }}</span>
            </div>
            <div class="flex justify-between fw-bold" style="font-size: 1.15rem; border-top: 1px solid var(--border-color); padding-top: 0.5rem">
              <span>{{ t("common.total") }}</span>
              <span class="tabular-nums">{{ fmtCurrency(store.receiptInvoice.total_amount) }}</span>
            </div>
            <div class="flex justify-between text-muted-c mt-1">
              <span>{{ t("invoices.paid") }} ({{ t(`pos.${store.receiptInvoice.payment_method}`) }})</span>
              <span class="tabular-nums">{{ fmtCurrency(store.receiptInvoice.amount_paid) }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-soft btn-sm" @click="close">{{ t("common.close") }}</button>
        <button type="button" class="btn btn-brand btn-sm" @click="printReceipt">
          <i class="bi bi-printer" /> {{ t("common.print") }}
        </button>
      </div>
    </div>
  </div>
</template>
