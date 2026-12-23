import { ref } from "vue";

const toasts = ref([]);
let seq = 1;

export function useToast() {
  function push(message, type = "success", duration = 3400) {
    const id = seq++;
    toasts.value.push({ id, message, type });
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    }, duration);
  }

  return { toasts, toast: push };
}
