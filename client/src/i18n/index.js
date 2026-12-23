import { createI18n } from "vue-i18n";
import ar from "./ar";
import en from "./en";

const savedLocale = localStorage.getItem("sis_locale") || "ar";

export const i18n = createI18n({
  legacy: false,
  locale: savedLocale,
  fallbackLocale: "en",
  messages: { ar, en },
});

export function applyLocale(locale) {
  const next = locale === "en" ? "en" : "ar";
  i18n.global.locale.value = next;
  localStorage.setItem("sis_locale", next);
  document.documentElement.lang = next;
  document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
}

applyLocale(savedLocale);
