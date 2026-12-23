<script setup>
import { useToast } from "../composables/useToast";
const { toasts } = useToast();
const iconMap = {
  success: "bi-check-circle-fill",
  error: "bi-exclamation-octagon-fill",
  info: "bi-info-circle-fill",
};
</script>

<template>
  <div class="toast-stack" aria-live="polite">
    <div v-for="item in toasts" :key="item.id" :class="['toast-item', item.type]">
      <i :class="['bi', iconMap[item.type] || iconMap.info]" />
      <span>{{ item.message }}</span>
    </div>
  </div>
</template>
