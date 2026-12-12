/**
 * Filtros, página actual y su persistencia para la lista de usuarios.
 *
 * Antes todo esto estaba dentro de Users.vue (hallazgo AR-3). La vista solo
 * pasa los catálogos (secciones y años) y qué hacer cuando cambia un filtro.
 *
 * - Lee los filtros que llegan en la URL desde el panel (rol, sección, etc.).
 * - Guarda y restaura los filtros en localStorage.
 * - Si cambia el grado o el año, limpia la sección o el año que ya no aplican.
 */
import { ref, computed, watch } from 'vue';

const STORAGE_KEY = 'admin_users_filters';

export function useFiltrosUsuarios({ route, sections, schoolYears, alCambiar }) {
  const filterRole = ref('');
  const filterGrade = ref('');
  const filterSchoolYear = ref('');
  const filterSection = ref('');
  const filterStatus = ref('');
  const searchQuery = ref('');

  const currentPage = ref(1);
  const lastPage = ref(1);
  const total = ref(0);

  /**
   * Inicializa filtros desde query params de la URL (viene del dashboard)
   */
  const initFiltersFromQuery = () => {
    if (route.query.role) filterRole.value = route.query.role;
    if (route.query.grade_id) filterGrade.value = String(route.query.grade_id);
    if (route.query.school_year_id) filterSchoolYear.value = String(route.query.school_year_id);
    if (route.query.section_id) filterSection.value = String(route.query.section_id);
    if (route.query.activo !== undefined) filterStatus.value = route.query.activo === '1' ? 'active' : 'inactive';
    // Filtros implícitos de estudiantes (unassigned y eligible solo aplican a estudiantes)
    if (route.query.unassigned || route.query.eligible) {
      filterRole.value = 'estudiante';
    }
  };

  /**
   * Construye los query params para la petición de usuarios
   */
  const buildParams = () => {
    const params = { page: currentPage.value };
    if (filterRole.value) params.role = filterRole.value;
    if (filterGrade.value) params.grade_id = filterGrade.value;
    if (filterSchoolYear.value) params.school_year_id = filterSchoolYear.value;
    if (filterSection.value) params.section_id = filterSection.value;
    if (filterStatus.value !== '') params.activo = filterStatus.value === 'active' ? '1' : '0';
    if (searchQuery.value) params.search = searchQuery.value;
    // Soporte para filtros desde alertas del dashboard
    if (route.query.unassigned) params.unassigned = route.query.unassigned;
    if (route.query.eligible) params.eligible = route.query.eligible;
    return params;
  };

  /**
   * Persiste el estado actual de filtros y página en localStorage
   */
  const persistState = () => {
    try {
      const state = {
        page: currentPage.value,
        role: filterRole.value,
        grade: filterGrade.value,
        schoolYear: filterSchoolYear.value,
        section: filterSection.value,
        status: filterStatus.value,
        search: searchQuery.value
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch { /* quota exceeded, modo privado, etc. */ }
  };

  /**
   * Restaura filtros y página desde localStorage.
   */
  const restoreState = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const state = JSON.parse(raw);
      if (typeof state !== 'object' || state === null) return;
      if (state.page && Number.isInteger(state.page) && state.page > 0) currentPage.value = state.page;
      if (typeof state.role === 'string') filterRole.value = state.role;
      if (typeof state.grade === 'string') filterGrade.value = state.grade;
      if (typeof state.schoolYear === 'string') filterSchoolYear.value = state.schoolYear;
      if (typeof state.section === 'string') filterSection.value = state.section;
      if (typeof state.status === 'string') filterStatus.value = state.status;
      if (typeof state.search === 'string') searchQuery.value = state.search;
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }
  };

  /**
   * Años lectivos que tienen secciones del grado seleccionado.
   * Si no hay grado seleccionado, muestra todos los años.
   */
  const filteredSchoolYears = computed(() => {
    if (!filterGrade.value) return schoolYears.value;
    // Obtener school_year_ids únicos de las secciones que pertenecen al grado seleccionado
    const yearIds = new Set(
      sections.value
        .filter(s => s.grade_id === Number(filterGrade.value))
        .map(s => s.school_year_id)
    );
    return schoolYears.value.filter(y => yearIds.has(y.id));
  });

  /**
   * Secciones filtradas por grado y año lectivo seleccionados.
   */
  const filteredSections = computed(() => {
    let result = sections.value;
    if (filterGrade.value) {
      result = result.filter(s => s.grade_id === Number(filterGrade.value));
    }
    if (filterSchoolYear.value) {
      result = result.filter(s => s.school_year_id === Number(filterSchoolYear.value));
    }
    return result;
  });

  // ─── Reactividad de filtros ─────────────────────────────────────
  const reiniciarYBuscar = () => {
    currentPage.value = 1;
    alCambiar();
  };

  // Cuando cambia grado: resetear año y sección si ya no son válidos
  watch(filterGrade, () => {
    // Resetear año lectivo si el seleccionado no tiene secciones para este grado
    if (filterSchoolYear.value) {
      const validYearIds = new Set(
        sections.value
          .filter(s => s.grade_id === Number(filterGrade.value))
          .map(s => s.school_year_id)
      );
      if (!validYearIds.has(Number(filterSchoolYear.value))) {
        filterSchoolYear.value = '';
      }
    }
    // Resetear sección siempre (depende de grado + año)
    filterSection.value = '';
    currentPage.value = 1;
    alCambiar();
  });

  // Cuando cambia año lectivo: resetear sección si ya no es válida
  watch(filterSchoolYear, () => {
    if (filterSection.value) {
      const section = sections.value.find(s => s.id === Number(filterSection.value));
      if (!section || section.school_year_id !== Number(filterSchoolYear.value)) {
        filterSection.value = '';
      }
    }
    currentPage.value = 1;
    alCambiar();
  });

  // Los demás filtros también resetean página
  watch([filterRole, filterSection, filterStatus], reiniciarYBuscar);

  // Búsqueda con debounce (400ms)
  let searchTimeout = null;
  watch(searchQuery, () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(reiniciarYBuscar, 400);
  });

  const detener = () => clearTimeout(searchTimeout);

  return {
    filterRole, filterGrade, filterSchoolYear, filterSection, filterStatus, searchQuery,
    currentPage, lastPage, total,
    filteredSchoolYears, filteredSections,
    initFiltersFromQuery, buildParams, persistState, restoreState, detener,
  };
}
