<script setup>
import { ref, onMounted, onUnmounted, watch } from "vue";
import { Chart, registerables } from "chart.js";

Chart.register(...registerables);

const props = defineProps({
  type: { type: String, required: true },
  data: { type: Object, required: true },
  options: { type: Object, default: () => ({}) },
  height: { type: Number, default: 130 },
});

const canvasRef = ref(null);
let chartInstance = null;

function render() {
  if (!canvasRef.value) return;
  if (chartInstance) chartInstance.destroy();
  chartInstance = new Chart(canvasRef.value, {
    type: props.type,
    data: props.data,
    options: { responsive: true, maintainAspectRatio: true, ...props.options },
  });
}

onMounted(render);
watch(() => [props.data, props.options], render, { deep: true });
onUnmounted(() => {
  if (chartInstance) chartInstance.destroy();
});
</script>

<template>
  <canvas ref="canvasRef" :height="height" />
</template>
