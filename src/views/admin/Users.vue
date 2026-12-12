<script setup>
import { ref, onMounted, watch, computed, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiNormalized as api } from '../../services/apiNormalized';
import { api as apiRaw } from '../../services/apiNormalized';
import { cargarCatalogo } from '@/composables/useCatalogos';
import { classifyError } from '@/utils/erroresApi';
import FormularioUsuario from './components/usuarios/FormularioUsuario.vue';
import ModalAccionesMasivas from './components/usuarios/ModalAccionesMasivas.vue';
import TablaUsuarios from './components/usuarios/TablaUsuarios.vue';
import FiltrosUsuarios from './components/usuarios/FiltrosUsuarios.vue';
import Paginacion from '@/components/Paginacion.vue';
import { useFiltrosUsuarios } from '@/composables/usuarios/useFiltrosUsuarios';
import { useSeleccionMasiva } from '@/composables/usuarios/useSeleccionMasiva';

const route = useRoute();
const router = useRouter();

// ─── Estado ──────────────────────────────────────────────────────
const users = ref([]);
const roles = ref([]);
const sections = ref([]);
const grades = ref([]);
const schoolYears = ref([]);
const loading = ref(true);
const error = ref({ message: '', type: '' });
// Formulario de usuario (crear / editar): ver components/usuarios/FormularioUsuario.vue
const showModal = ref(false);
const editingUser = ref(null);

// Ventana de operaciones masivas: ver components/usuarios/ModalAccionesMasivas.vue
const isProcessing = ref(false);
const showBatchModal = ref(false);
const batchAction = ref('');

// Filtros, página y su persistencia: composables/usuarios/useFiltrosUsuarios.js
const {
  filterRole, filterGrade, filterSchoolYear, filterSection, filterStatus, searchQuery,
  currentPage, lastPage, total,
  filteredSchoolYears, filteredSections,
  initFiltersFromQuery, buildParams, persistState, restoreState, detener: detenerFiltros,
} = useFiltrosUsuarios({ route, sections, schoolYears, alCambiar: () => fetchUsers() });

// Selección para operaciones masivas: composables/usuarios/useSeleccionMasiva.js
const { selectedUsers, toggleSelect, selectAll, isAllSelected, persistSelection, limpiarSeleccion } = useSeleccionMasiva(users);

// Control de requests concurrentes
let abortController = null;


// ─── Fetch de catálogos (se carga UNA sola vez) ──────────────────

const catalogsLoaded = ref(false);

const fetchCatalogs = async () => {
  if (catalogsLoaded.value) return;
  try {
    const [rolesRes, gradesRes, sectionsRes, yearsRaw] = await Promise.all([
      cargarCatalogo(api, '/roles'),
      cargarCatalogo(api, '/grades'),
      cargarCatalogo(api, '/sections?per_page=100'),
      cargarCatalogo(apiRaw, '/school-years?per_page=100')
    ]);
    roles.value = rolesRes.data;
    grades.value = gradesRes.data;
    sections.value = sectionsRes.data;
    schoolYears.value = yearsRaw?.data?.data || [];
    catalogsLoaded.value = true;
  } catch (e) {
    // Los catálogos son opcionales — el fetch de usuarios puede funcionar sin ellos
    console.warn('Error cargando catálogos:', e);
  }
};

// ─── Fetch de usuarios ───────────────────────────────────────────

const fetchUsers = async () => {
  abortController?.abort();
  abortController = new AbortController();

  loading.value = true;
  error.value = { message: '', type: '' };

  try {
    const params = buildParams();

    const usersRes = await api.get('/users', { params, signal: abortController.signal });

    users.value = usersRes.data || [];

    if (usersRes.meta) {
      currentPage.value = usersRes.meta.current_page || 1;
      lastPage.value = usersRes.meta.last_page || 1;
      total.value = usersRes.meta.total || 0;
    }

    if (users.value.length === 0 && currentPage.value === 1) {
      error.value = { message: 'No se encontraron usuarios con los filtros actuales.', type: 'empty' };
    }

    persistState();
  } catch (e) {
    if (e.name === 'CanceledError' || e.name === 'AbortError') return;
    const classified = classifyError(e);
    error.value = { message: classified.message, type: classified.type };
  } finally {
    loading.value = false;
  }
};


// ─── Paginación ──────────────────────────────────────────────────

const scrollToTable = () => {
  const table = document.querySelector('.users-view .data-table');
  if (table) table.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const goToPage = (page) => {
  if (page < 1 || page > lastPage.value) return;
  currentPage.value = page;
  scrollToTable();
  fetchUsers();
};

// ─── CRUD de usuarios ────────────────────────────────────────────

const isUnassignedFilter = computed(() => route.query.unassigned === '1');
const isEligibleFilter = computed(() => route.query.eligible === '1');
const isRoleFromDashboard = computed(() => !!route.query.role);
const dashboardRoleLabel = computed(() => {
  if (route.query.role === 'estudiante') return 'Estudiantes activos';
  if (route.query.role === 'profesor') return 'Profesores activos';
  return '';
});

const clearDashboardFilter = () => {
  router.push('/admin/usuarios');
  // No llamar fetchData() aquí — el watcher de route.query ya lo hará
  // O si no hay watcher de route, el router.push no dispara fetch automáticamente
  // Necesitamos fetch después de limpiar
  // Pero router.push es async, así que usamos nextTick o then
  router.isReady().then(() => fetchUsers());
};

// ─── Operaciones masivas ─────────────────────────────────────────

const openBatchModal = (action) => {
  batchAction.value = action;
  showBatchModal.value = true;
};

// Terminó una operación masiva: se limpia la selección y se recarga la tabla
const alTerminarLote = async () => {
  limpiarSeleccion();
  await fetchUsers();
};

const openModal = (user = null) => {
  editingUser.value = user;
  showModal.value = true;
};

const closeModal = () => {
  showModal.value = false;
  editingUser.value = null;
};

const alGuardarUsuario = async () => {
  await fetchUsers();
  closeModal();
};

const mostrarError = (e) => {
  error.value = { message: e.message, type: e.type };
};

const deleteUser = async (id) => {
  if (!confirm('¿Desactivar este usuario?')) return;
  try {
    await api.delete(`/users/${id}`);
    await fetchUsers();
  } catch (e) {
    const classified = classifyError(e);
    error.value = { message: classified.message, type: classified.type };
  }
};

// ─── Ciclo de vida ───────────────────────────────────────────────

onMounted(() => {
  // 1. Aplicar filtros desde URL (dashboard drill-down)
  initFiltersFromQuery();
  // 2. Restaurar filtros guardados SOLO si no hay query params de dashboard
  if (!route.query.role && !route.query.unassigned && !route.query.eligible && !route.query.grade_id && !route.query.section_id) {
    restoreState();
  }
  // 3. Cargar catálogos UNA sola vez
  fetchCatalogs();
  // 4. Fetch de usuarios
  fetchUsers();
});

onUnmounted(() => {
  detenerFiltros();
  abortController?.abort();
});
</script>

<template>
  <div class="users-view">
    <div class="page-header">
      <h2>Gestión de Usuarios</h2>
      <button @click="openModal()" class="btn-primary">+ Nuevo Usuario</button>
    </div>

    <FiltrosUsuarios
      v-model:busqueda="searchQuery"
      v-model:rol="filterRole"
      v-model:anio="filterSchoolYear"
      v-model:grado="filterGrade"
      v-model:seccion="filterSection"
      v-model:estado="filterStatus"
      :anios="filteredSchoolYears"
      :grados="grades"
      :secciones="filteredSections"
    />

    <!-- Banner: filtro desde dashboard -->
    <div v-if="isRoleFromDashboard" class="filter-banner role">
      <span class="banner-icon">{{ route.query.role === 'estudiante' ? '🎓' : '👨‍🏫' }}</span>
      <span class="banner-text">Mostrando {{ dashboardRoleLabel }}</span>
      <button @click="clearDashboardFilter" class="banner-clear">✕ Limpiar filtro</button>
    </div>
    <div v-if="isUnassignedFilter" class="filter-banner">
      <span class="banner-icon">📋</span>
      <span class="banner-text">Mostrando estudiantes sin sección asignada</span>
      <button @click="clearDashboardFilter" class="banner-clear">✕ Limpiar filtro</button>
    </div>
    <div v-if="isEligibleFilter" class="filter-banner eligible">
      <span class="banner-icon">🎉</span>
      <span class="banner-text">Mostrando estudiantes elegibles para promoción</span>
      <button @click="clearDashboardFilter" class="banner-clear">✕ Limpiar filtro</button>
    </div>

    <div v-if="loading" class="loading">
      <span class="loading-spinner"></span>
      Cargando usuarios...
    </div>

    <div v-else-if="error.message && users.length === 0" class="error-message" :data-type="error.type">
      <span class="error-icon">{{ error.type === 'empty' ? '🔍' : error.type === 'auth' ? '🔒' : error.type === 'network' ? '📡' : '⚠️' }}</span>
      <p>{{ error.message }}</p>
      <button v-if="error.type !== 'empty'" @click="fetchUsers" class="btn-retry">Reintentar</button>
    </div>

    <template v-else>
    <!-- Barra de acciones masivas -->
    <div v-if="selectedUsers.size > 0" class="batch-bar">
      <span class="batch-count">{{ selectedUsers.size }} seleccionado(s)</span>
      <button @click="openBatchModal('assign_section')" class="btn-batch" :disabled="isProcessing">Asignar sección</button>
      <button @click="openBatchModal('deactivate')" class="btn-batch btn-batch-danger" :disabled="isProcessing">Desactivar</button>
      <button @click="limpiarSeleccion" class="btn-batch-clear">Limpiar selección</button>
    </div>

    <TablaUsuarios
      :usuarios="users"
      :seleccionados="selectedUsers"
      @alternar="toggleSelect"
      @alternar-todos="selectAll"
      @editar="openModal"
      @desactivar="deleteUser"
    />

    <Paginacion
      :current-page="currentPage"
      :last-page="lastPage"
      :total="total"
      :cantidad="users.length"
      etiqueta="usuarios"
      :cargando="loading"
      @ir="goToPage"
    />

    <div v-if="error.message && users.length > 0" class="error-inline">
      {{ error.message }}
    </div>
    </template>

    <FormularioUsuario
      v-if="showModal"
      :usuario="editingUser"
      :roles="roles"
      :sections="sections"
      @cerrar="closeModal"
      @guardado="alGuardarUsuario"
      @error="mostrarError"
    />

    <ModalAccionesMasivas
      v-if="showBatchModal"
      :batch-action="batchAction"
      :user-ids="Array.from(selectedUsers)"
      :sections="sections"
      @cerrar="showBatchModal = false"
      @terminado="alTerminarLote"
      @error="mostrarError"
    />
  </div>
</template>

<style scoped src="./Users.css"></style>
