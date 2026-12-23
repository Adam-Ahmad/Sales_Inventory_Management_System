<script setup>
import { useI18n } from "vue-i18n";
import { applyLocale } from "../i18n";
import { store, isManagerOrAdmin } from "../composables/useStore";
import { useTheme } from "../composables/useTheme";

defineProps({
  health: Object,
  canInstall: Boolean,
});
const emit = defineEmits(["openSidebar", "install", "openLowStock"]);

const { t, locale } = useI18n();
const { theme, toggleTheme } = useTheme();

function switchLang() {
  applyLocale(locale.value === "ar" ? "en" : "ar");
}
</script>

<template>
  <header class="topbar">
    <div class="flex items-center gap-2 grow">
      <button type="button" class="btn btn-soft btn-icon mobile-only" @click="emit('openSidebar')">
        <i class="bi bi-list" style="font-size: 1.2rem" />
      </button>
      <div class="grow">
        <h1 class="fw-bold truncate" style="margin: 0; font-size: 1.08rem">
          {{ t(`nav.${store.currentView}`) }}
        </h1>
        <div class="xsmall text-muted-c truncate desktop-only">
          {{ t(`subtitles.${store.currentView}`) }}
        </div>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <button
        v-if="canInstall"
        type="button"
        class="btn btn-brand btn-sm"
        @click="emit('install')"
      >
        <i class="bi bi-download" />
        <span class="desktop-only">{{ t("app.installApp") }}</span>
      </button>

      <button
        v-if="isManagerOrAdmin && store.lowStock.length > 0"
        type="button"
        class="btn btn-soft btn-sm"
        @click="emit('openLowStock')"
      >
        <i class="bi bi-exclamation-triangle-fill text-warning-c" />
        <span class="tabular-nums fw-bold">{{ store.lowStock.length }}</span>
        <span class="desktop-only">{{ t("app.lowStock") }}</span>
      </button>

      <div class="health-pill desktop-only">
        <span :class="['health-dot', health?.status || '']" />
        <span class="tabular-nums">{{ health?.label || t("app.checking") }}</span>
      </div>

      <button type="button" class="btn btn-soft btn-sm" @click="switchLang">
        <i class="bi bi-translate" />
        <span>{{ t("app.switchLang") }}</span>
      </button>

      <button
        type="button"
        class="btn btn-soft btn-icon"
        :title="t('app.toggleTheme')"
        @click="toggleTheme"
      >
        <i :class="['bi', theme === 'dark' ? 'bi-sun' : 'bi-moon-stars']" />
      </button>
    </div>
  </header>
</template>
