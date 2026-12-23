import { ref, onMounted, onUnmounted } from "vue";

export function usePwa() {
  const canInstall = ref(false);
  const isOffline = ref(!navigator.onLine);
  let deferredPrompt = null;

  const onBeforeInstall = (e) => {
    e.preventDefault();
    deferredPrompt = e;
    canInstall.value = true;
  };
  const onInstalled = () => {
    canInstall.value = false;
    deferredPrompt = null;
  };
  const onOnline = () => { isOffline.value = false; };
  const onOffline = () => { isOffline.value = true; };

  async function installApp() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    canInstall.value = false;
  }

  onMounted(() => {
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
  });

  onUnmounted(() => {
    window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    window.removeEventListener("appinstalled", onInstalled);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  });

  return { canInstall, isOffline, installApp };
}
