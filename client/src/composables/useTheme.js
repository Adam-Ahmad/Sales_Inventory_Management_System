import { ref } from "vue";

const theme = ref(localStorage.getItem("sis_theme") || "light");

function apply(next) {
  theme.value = next === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme.value);
  localStorage.setItem("sis_theme", theme.value);
}

apply(theme.value);

export function useTheme() {
  const toggleTheme = () => apply(theme.value === "dark" ? "light" : "dark");
  return { theme, toggleTheme };
}
