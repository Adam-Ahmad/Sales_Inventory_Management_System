import { reactive } from "vue";

const confirmState = reactive({
  open: false,
  title: "",
  message: "",
  confirmText: "Confirm",
  variant: "danger",
  resolve: null,
});

export function useConfirm() {
  function ask({ title, message, confirmText = "Confirm", variant = "danger" }) {
    return new Promise((resolve) => {
      confirmState.open = true;
      confirmState.title = title;
      confirmState.message = message;
      confirmState.confirmText = confirmText;
      confirmState.variant = variant;
      confirmState.resolve = resolve;
    });
  }

  function finish(result) {
    confirmState.open = false;
    if (confirmState.resolve) confirmState.resolve(result);
    confirmState.resolve = null;
  }

  return { confirmState, askConfirm: ask, finishConfirm: finish };
}
