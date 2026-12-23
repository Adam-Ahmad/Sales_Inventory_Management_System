<script setup>
import { useI18n } from "vue-i18n";
import { useConfirm } from "../composables/useConfirm";
const { t } = useI18n();
const { confirmState, finishConfirm } = useConfirm();
</script>

<template>
  <div v-if="confirmState.open" class="modal-backdrop" @click.self="finishConfirm(false)">
    <div class="modal-dialog" role="dialog" aria-modal="true">
      <div class="modal-header">
        <strong class="fw-bold">{{ confirmState.title }}</strong>
        <button type="button" class="btn-ghost" @click="finishConfirm(false)">
          <i class="bi bi-x-lg" />
        </button>
      </div>
      <div class="modal-body">
        <p class="text-secondary-c" style="margin: 0">{{ confirmState.message }}</p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-soft btn-sm" @click="finishConfirm(false)">
          {{ t("common.cancel") }}
        </button>
        <button
          type="button"
          :class="['btn btn-sm', confirmState.variant === 'danger' ? 'btn-danger' : 'btn-brand']"
          @click="finishConfirm(true)"
        >
          {{ confirmState.confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>
