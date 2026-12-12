<script setup>
/**
 * Tabla de usuarios con casillas para elegir varios (operaciones masivas).
 * Antes estaba dentro de Users.vue (hallazgo AR-3).
 */
import { computed } from 'vue';
import { getRoleName } from '@/utils/erroresApi';

const props = defineProps({
  usuarios: { type: Array, default: () => [] },
  // Set con los id elegidos
  seleccionados: { type: Set, required: true }
});

defineEmits(['alternar', 'alternar-todos', 'editar', 'desactivar']);

const todosSeleccionados = computed(() =>
  props.usuarios.length > 0 && props.usuarios.every(u => props.seleccionados.has(u.id))
);
</script>

<template>
<table class="data-table">
  <thead>
    <tr>
      <th class="col-checkbox">
        <input type="checkbox" :checked="todosSeleccionados" @change="$emit('alternar-todos')" />
      </th>
      <th>Nombre</th>
      <th>Cédula</th>
      <th>Email</th>
      <th>Rol</th>
      <th>Sección</th>
      <th>Grado</th>
      <th>Año Lectivo</th>
      <th>Estado</th>
      <th>Acciones</th>
    </tr>
  </thead>
  <tbody>
    <tr v-for="user in usuarios" :key="user.id" :class="{ 'row-selected': seleccionados.has(user.id) }">
      <td class="col-checkbox">
        <input type="checkbox" :checked="seleccionados.has(user.id)" @change="$emit('alternar', user.id)" />
      </td>
      <td>{{ user.first_name }} {{ user.last_name }}</td>
      <td>{{ user.identification_number || '-' }}</td>
      <td>{{ user.email }}</td>
      <td>
        <span :class="['role-badge', user.role?.name]">
          {{ getRoleName(user.role?.name) }}
        </span>
      </td>
      <td>{{ user.section?.name || '-' }}</td>
      <td>{{ user.section?.grade?.name || '-' }}</td>
      <td>{{ user.section?.schoolYear?.name || '-' }}</td>
      <td>
        <span :class="['badge', user.activo ? 'badge-success' : 'badge-danger']">
          {{ user.activo ? 'Activo' : 'Inactivo' }}
        </span>
      </td>
      <td>
        <button @click="$emit('editar', user)" class="btn-primary btn-sm">Editar</button>
        <button v-if="user.role?.name === 'estudiante'" @click="$router.push(`/admin/students/${user.id}/history`)" class="btn-secondary btn-sm">Ver historial</button>
        <button @click="$emit('desactivar', user.id)" class="btn-danger btn-sm">Desactivar</button>
      </td>
    </tr>
  </tbody>
</table>
</template>

<style scoped>
/* ─── Fila seleccionada ───────────────────────────────────── */
.row-selected {
  background: var(--azul-claro);
}

.col-checkbox {
  width: 40px;
  text-align: center;
}

.col-checkbox input[type="checkbox"] {
  cursor: pointer;
  width: 16px;
  height: 16px;
}
</style>
