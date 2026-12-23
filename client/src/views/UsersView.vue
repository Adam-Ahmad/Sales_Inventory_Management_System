<script setup>
import { ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { API } from "../services/api";
import { store } from "../composables/useStore";
import { useToast } from "../composables/useToast";
import { useConfirm } from "../composables/useConfirm";
import { initials } from "../utils/format";

const { t } = useI18n();
const { toast } = useToast();
const { askConfirm } = useConfirm();

const users = ref([]);
const modal = ref(false);
const form = ref({ full_name: "", email: "", password: "", role: "cashier" });

async function load() {
  users.value = await API.getUsers().catch(() => []);
}

async function createUser() {
  try {
    await API.createUser(form.value);
    modal.value = false;
    form.value = { full_name: "", email: "", password: "", role: "cashier" };
    await load();
    toast(t("users.created"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

async function toggle(u) {
  const next = !u.is_active;
  const ok = await askConfirm({
    title: next ? t("users.enableTitle") : t("users.disableTitle"),
    message: next ? t("users.enableMsg") : t("users.disableMsg"),
    confirmText: next ? t("users.enable") : t("users.disable"),
    variant: next ? "brand" : "danger",
  });
  if (!ok) return;
  try {
    await API.toggleUserStatus(u.id, next);
    await load();
    toast(t("users.statusUpdated"), "success");
  } catch (err) {
    toast(err.message, "error");
  }
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="card-header">
      <div>
        <div class="fw-bold">{{ t("users.title") }}</div>
        <div class="xsmall text-muted-c">{{ t("users.subtitle") }}</div>
      </div>
      <button type="button" class="btn btn-brand btn-sm" @click="modal = true">
        <i class="bi bi-person-plus" /> {{ t("users.addUser") }}
      </button>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ t("users.fullName") }}</th>
            <th>{{ t("users.email") }}</th>
            <th>{{ t("users.role") }}</th>
            <th>{{ t("users.status") }}</th>
            <th class="text-end">{{ t("common.actions") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in users" :key="u.id">
            <td>
              <div class="flex items-center gap-2">
                <div class="user-avatar" style="width: 30px; height: 30px; font-size: 0.72rem">{{ initials(u.full_name) }}</div>
                <span class="fw-semibold">{{ u.full_name }}</span>
                <span v-if="u.id === store.user?.id" class="stock-badge">{{ t("common.you") }}</span>
              </div>
            </td>
            <td class="text-muted-c">{{ u.email }}</td>
            <td class="small fw-semibold">{{ t(`roles.${u.role}`) }}</td>
            <td>
              <span :class="['status-pill', u.is_active ? 'status-active' : 'status-disabled']">
                {{ u.is_active ? t("status.active") : t("status.disabled") }}
              </span>
            </td>
            <td class="text-end">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                :disabled="u.id === store.user?.id && u.is_active"
                @click="toggle(u)"
              >
                {{ u.is_active ? t("users.disable") : t("users.enable") }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="modal" class="modal-backdrop" @click.self="modal = false">
      <div class="modal-dialog">
        <div class="modal-header">
          <strong class="fw-bold">{{ t("users.addUser") }}</strong>
          <button type="button" class="btn-ghost" @click="modal = false"><i class="bi bi-x-lg" /></button>
        </div>
        <form @submit.prevent="createUser">
          <div class="modal-body form-grid">
            <div class="span-2">
              <label class="label">{{ t("users.fullName") }}</label>
              <input v-model="form.full_name" required class="input input-sm" />
            </div>
            <div class="span-2">
              <label class="label">{{ t("users.email") }}</label>
              <input v-model="form.email" type="email" required class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("users.password") }}</label>
              <input v-model="form.password" type="password" minlength="8" required class="input input-sm" />
            </div>
            <div>
              <label class="label">{{ t("users.role") }}</label>
              <select v-model="form.role" class="select select-sm">
                <option value="cashier">{{ t("roles.cashier") }}</option>
                <option value="manager">{{ t("roles.manager") }}</option>
                <option value="admin">{{ t("roles.admin") }}</option>
              </select>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="modal = false">{{ t("common.cancel") }}</button>
            <button type="submit" class="btn btn-brand btn-sm">{{ t("common.create") }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
