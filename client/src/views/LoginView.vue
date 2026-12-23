<script setup>
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { applyLocale } from "../i18n";
import { useTheme } from "../composables/useTheme";
import { API } from "../services/api";

const emit = defineEmits(["loggedIn"]);
const { t, locale } = useI18n();
const { theme, toggleTheme } = useTheme();

const email = ref("admin@shop.com");
const password = ref("Admin123!");
const showPassword = ref(false);
const loading = ref(false);
const error = ref("");

const toggleLang = () => applyLocale(locale.value === "ar" ? "en" : "ar");

async function submit() {
  error.value = "";
  loading.value = true;
  try {
    const res = await API.login(email.value.trim(), password.value);
    API.setToken(res.token);
    emit("loggedIn", res.user);
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="login-shell">
    <div class="login-brand">
      <div class="flex items-center gap-3" style="position: relative; z-index: 1">
        <div class="brand-mark"><i class="bi bi-shop" /></div>
        <div>
          <div class="fw-bold" style="font-size: 1.25rem">{{ t("app.name") }}</div>
          <div class="small" style="color: rgba(203, 213, 225, 0.85)">{{ t("app.subtitle") }}</div>
        </div>
      </div>

      <div style="position: relative; z-index: 1; max-width: 440px">
        <h1 style="font-size: 2rem; line-height: 1.25; margin: 0 0 1rem; font-weight: 700">
          {{ t("auth.heroTitle") }}
        </h1>
        <p style="color: rgba(226, 232, 240, 0.85); margin: 0 0 2rem; line-height: 1.6">
          {{ t("auth.heroDesc") }}
        </p>

        <div class="flex-col gap-3">
          <div class="login-feature">
            <i class="bi bi-shield-check" />
            <div>
              <div class="fw-semibold">{{ t("auth.feature1Title") }}</div>
              <div class="small" style="opacity: 0.78">{{ t("auth.feature1Desc") }}</div>
            </div>
          </div>
          <div class="login-feature">
            <i class="bi bi-graph-up-arrow" />
            <div>
              <div class="fw-semibold">{{ t("auth.feature2Title") }}</div>
              <div class="small" style="opacity: 0.78">{{ t("auth.feature2Desc") }}</div>
            </div>
          </div>
          <div class="login-feature">
            <i class="bi bi-phone" />
            <div>
              <div class="fw-semibold">{{ t("auth.feature3Title") }}</div>
              <div class="small" style="opacity: 0.78">{{ t("auth.feature3Desc") }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="small" style="position: relative; z-index: 1; color: rgba(148, 163, 184, 0.85)">
        {{ t("app.poweredBy") }}
      </div>
    </div>

    <div class="login-form-side">
      <div class="login-card">
        <div class="flex items-center justify-between mb-4">
          <div class="flex items-center gap-2 mobile-only">
            <div class="brand-mark" style="width: 34px; height: 34px; font-size: 1rem">
              <i class="bi bi-shop" />
            </div>
            <span class="fw-bold">{{ t("app.name") }}</span>
          </div>
          <div class="flex items-center gap-1" style="margin-inline-start: auto">
            <button type="button" class="btn btn-soft btn-sm" @click="toggleLang">
              <i class="bi bi-translate" /> {{ t("app.switchLang") }}
            </button>
            <button type="button" class="btn btn-soft btn-icon" @click="toggleTheme">
              <i :class="['bi', theme === 'dark' ? 'bi-sun' : 'bi-moon-stars']" />
            </button>
          </div>
        </div>

        <h2 style="margin: 0 0 0.25rem; font-size: 1.4rem; font-weight: 700">{{ t("auth.welcome") }}</h2>
        <p class="small text-muted-c mb-4" style="margin-top: 0">{{ t("auth.signInSubtitle") }}</p>

        <div v-if="error" class="alert-box danger mb-3">
          <i class="bi bi-exclamation-circle-fill" /> {{ error }}
        </div>

        <form @submit.prevent="submit" class="flex-col gap-3">
          <div>
            <label class="label">{{ t("auth.email") }}</label>
            <input v-model="email" type="email" required autocomplete="username" class="input" />
          </div>

          <div>
            <label class="label">{{ t("auth.password") }}</label>
            <div class="flex gap-1">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                required
                autocomplete="current-password"
                class="input grow"
              />
              <button type="button" class="btn btn-soft btn-icon" @click="showPassword = !showPassword">
                <i :class="['bi', showPassword ? 'bi-eye-slash' : 'bi-eye']" />
              </button>
            </div>
          </div>

          <button type="submit" :disabled="loading" class="btn btn-brand btn-lg w-full mt-1">
            {{ loading ? t("auth.signingIn") : t("auth.signIn") }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>
