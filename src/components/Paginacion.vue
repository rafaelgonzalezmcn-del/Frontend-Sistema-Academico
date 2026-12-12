<script setup>
/**
 * Controles de paginación: Anterior, números de página (con "..." si hay
 * muchas) y Siguiente. Antes estaban dentro de Users.vue (hallazgo AR-3).
 */
import { computed } from 'vue';

const props = defineProps({
  currentPage: { type: Number, required: true },
  lastPage: { type: Number, required: true },
  total: { type: Number, default: 0 },
  // Cuántos elementos se muestran en esta página
  cantidad: { type: Number, default: 0 },
  // Qué se cuenta, por ejemplo "usuarios"
  etiqueta: { type: String, default: 'registros' },
  cargando: { type: Boolean, default: false }
});

const emit = defineEmits(['ir']); // ir(número de página)

const ir = (pagina) => {
  if (pagina < 1 || pagina > props.lastPage || pagina === props.currentPage) return;
  emit('ir', pagina);
};

// Hasta 5 números alrededor de la página actual
const visiblePages = computed(() => {
  const pages = [];
  const maxVisible = 5;
  let start = Math.max(1, props.currentPage - Math.floor(maxVisible / 2));
  let end = Math.min(props.lastPage, start + maxVisible - 1);
  if (end - start < maxVisible - 1) start = Math.max(1, end - maxVisible + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  return pages;
});
</script>

<template>
<div v-if="lastPage > 1" class="pagination-container">
  <div class="pagination-info">
    Mostrando {{ cantidad }} de {{ total }} {{ etiqueta }}
    <span v-if="lastPage > 1">— Página {{ currentPage }} de {{ lastPage }}</span>
  </div>
  <div class="pagination-controls">
    <button
      @click="ir(currentPage - 1)"
      :disabled="currentPage === 1 || cargando"
      class="btn-pagination"
      :class="{ disabled: currentPage === 1 || cargando }"
    >
      &laquo; Anterior
    </button>

    <button
      v-if="visiblePages[0] > 1"
      @click="ir(1)"
      class="btn-pagination"
      :class="{ active: currentPage === 1 }"
      :disabled="cargando"
    >
      1
    </button>
    <span v-if="visiblePages[0] > 2" class="pagination-ellipsis">...</span>

    <button
      v-for="page in visiblePages"
      :key="page"
      @click="ir(page)"
      class="btn-pagination"
      :class="{ active: page === currentPage, disabled: cargando }"
      :disabled="cargando"
    >
      {{ page }}
    </button>

    <span v-if="visiblePages[visiblePages.length - 1] < lastPage - 1" class="pagination-ellipsis">...</span>
    <button
      v-if="visiblePages[visiblePages.length - 1] < lastPage"
      @click="ir(lastPage)"
      class="btn-pagination"
      :class="{ active: currentPage === lastPage, disabled: cargando }"
      :disabled="cargando"
    >
      {{ lastPage }}
    </button>

    <button
      @click="ir(currentPage + 1)"
      :disabled="currentPage === lastPage || cargando"
      class="btn-pagination"
      :class="{ disabled: currentPage === lastPage || cargando }"
    >
      Siguiente &raquo;
    </button>
  </div>
</div>
</template>

<style scoped>
/* ─── Paginación ──────────────────────────────────────────── */
.pagination-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin-top: 20px;
  padding: 16px 0;
}

.pagination-info {
  font-size: 14px;
  color: #666;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.btn-pagination {
  min-width: 36px;
  height: 36px;
  padding: 0 8px;
  border: 1px solid var(--gris-300);
  background: white;
  color: var(--gris-700);
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.15s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-pagination:hover:not(.disabled):not(.active) {
  background: var(--gris-100);
  border-color: var(--gris-400);
}

.btn-pagination.active {
  background: var(--morado);
  color: white;
  border-color: var(--morado);
}

.btn-pagination.disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.pagination-ellipsis {
  padding: 0 4px;
  color: var(--gris-400);
  font-size: 14px;
}
</style>
