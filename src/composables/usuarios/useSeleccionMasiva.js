/**
 * Usuarios elegidos con las casillas para las operaciones masivas.
 * La selección se guarda en localStorage para no perderla al cambiar de página.
 * Antes estaba dentro de Users.vue (hallazgo AR-3).
 */
import { ref, computed } from 'vue';

export function useSeleccionMasiva(users) {
  const selectedUsers = ref(new Set());

  const BATCH_SELECTION_KEY = 'admin_users_batch_selection';

  const loadPersistedSelection = () => {
    try {
      const saved = localStorage.getItem(BATCH_SELECTION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        selectedUsers.value = new Set(parsed);
      }
    } catch { /* ignore corrupt data */ }
  };

  const persistSelection = () => {
    try {
      if (selectedUsers.value.size > 0) {
        localStorage.setItem(BATCH_SELECTION_KEY, JSON.stringify(Array.from(selectedUsers.value)));
      } else {
        localStorage.removeItem(BATCH_SELECTION_KEY);
      }
    } catch { /* ignore quota errors */ }
  };

  loadPersistedSelection();

  const toggleSelect = (userId) => {
    if (selectedUsers.value.has(userId)) {
      selectedUsers.value.delete(userId);
    } else {
      selectedUsers.value.add(userId);
    }
    selectedUsers.value = new Set(selectedUsers.value);
    persistSelection();
  };

  const selectAllOnPage = () => {
    const pageIds = users.value.map(u => u.id);
    pageIds.forEach(id => selectedUsers.value.add(id));
    selectedUsers.value = new Set(selectedUsers.value);
    persistSelection();
  };

  const deselectAllOnPage = () => {
    const pageIds = new Set(users.value.map(u => u.id));
    for (const id of selectedUsers.value) {
      if (pageIds.has(id)) selectedUsers.value.delete(id);
    }
    selectedUsers.value = new Set(selectedUsers.value);
    persistSelection();
  };

  const selectAll = () => {
    if (isAllSelected.value) {
      deselectAllOnPage();
    } else {
      selectAllOnPage();
    }
  };

  // ¿Están elegidos todos los de esta página?
  const isAllSelected = computed(() => users.value.length > 0 && users.value.every(u => selectedUsers.value.has(u.id)));

  const limpiarSeleccion = () => {
    selectedUsers.value = new Set();
    persistSelection();
  };

  return { selectedUsers, toggleSelect, selectAll, isAllSelected, persistSelection, limpiarSeleccion };
}
