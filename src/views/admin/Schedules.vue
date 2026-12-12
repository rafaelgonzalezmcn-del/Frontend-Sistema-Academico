<template>
  <div class="schedules-view">
    <div class="page-header">
      <h2>Horarios</h2>
      <div class="header-actions">
        <button @click="viewMode = viewMode === 'grid' ? 'list' : 'grid'" class="btn-secondary btn-sm">
          {{ viewMode === 'grid' ? '☰ Ver Lista' : '▦ Ver Cuadrícula' }}
        </button>
        <button @click="openModal()" class="btn-primary">+ Nuevo Horario</button>
      </div>
    </div>

    <div v-if="error" class="error-message">
      {{ error }}
      <button @click="fetchData" class="btn-retry">Reintentar</button>
    </div>

    <div v-else-if="loading" class="loading">Cargando horarios...</div>

    <!-- ═══════════ VISTA CUADRÍCULA (principal) ═══════════ -->
    <div v-else-if="viewMode === 'grid'" class="grid-view">
      <!-- Filtros -->
      <div class="filters-bar">
        <div class="filter-group">
          <label>Año Lectivo</label>
          <select v-model="selectedYearId" @change="onYearChange">
            <option v-for="year in schoolYears" :key="year.id" :value="year.id">{{ year.name }}</option>
          </select>
        </div>
        <div class="filter-group">
          <label>Grado</label>
          <select v-model="selectedGradeId" @change="onGradeChange">
            <option :value="null">Todos</option>
            <option v-for="grade in filteredGrades" :key="grade.id" :value="grade.id">{{ grade.name }}</option>
          </select>
        </div>
        <div class="filter-group">
          <label>Sección</label>
          <select v-model="selectedSectionId">
            <option :value="null">— Selecciona una sección —</option>
            <option v-for="section in filteredSections" :key="section.id" :value="section.id">
              {{ section.grade?.name }} — {{ section.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- Cuadrícula de la sección seleccionada -->
      <div v-if="selectedSectionId" class="schedule-grid-container">
        <div class="grid-title-bar">
          <h3 class="grid-title">
            {{ currentSectionLabel }}
          </h3>
          <span class="schedule-count">{{ currentSectionSchedules.length }} horario{{ currentSectionSchedules.length !== 1 ? 's' : '' }}</span>
        </div>

        <!-- Estado vacío -->
        <div v-if="currentSectionSchedules.length === 0" class="empty-state">
          <div class="empty-icon">📅</div>
          <p>No hay horarios para esta sección</p>
          <button @click="openModalForSection(selectedSectionId)" class="btn-primary btn-sm">+ Crear primer horario</button>
        </div>

        <!-- Cuadrícula (components/CuadriculaHorario.vue) -->
        <CuadriculaHorario
          v-else
          :horarios="currentSectionSchedules"
          :teachers="teachers"
          :subjects="subjects"
          @editar="openModal"
          @crear="openModalWithDayHour"
        />
      </div>

      <!-- Sin sección seleccionada -->
      <div v-else class="no-section-selected">
        <div class="empty-icon">👆</div>
        <p>Selecciona una sección para ver su horario semanal</p>
      </div>
    </div>

    <!-- ═══════════ VISTA LISTA (alternativa) ═══════════ -->
    <div v-else class="list-view">
      <div class="schedules-hierarchy">
        <div v-for="yearData in groupedSchedules" :key="yearData.year.id" class="year-section">
          <h3 class="year-title">{{ yearData.year.name }}</h3>
          <div v-for="gradeData in yearData.grades" :key="gradeData.grade.id" class="grade-section">
            <h4 class="grade-title">{{ gradeData.grade.name }}</h4>
            <div v-for="sectionData in gradeData.sections" :key="sectionData.section.id" class="section-section">
              <h5 class="section-title">{{ sectionData.section.name }}</h5>
              <div class="section-schedules-table">
                <table v-if="sectionData.schedules.length > 0" class="data-table">
                  <thead>
                    <tr>
                      <th>Profesor</th>
                      <th>Materia</th>
                      <th>Día</th>
                      <th>Hora</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="schedule in sectionData.schedules" :key="schedule.id">
                      <td>{{ getTeacherName(schedule.teacher_id) }}</td>
                      <td>{{ getSubjectName(schedule.subject_id) }}</td>
                      <td>{{ schedule.day }}</td>
                      <td>{{ formatTime(schedule.start_time) }} - {{ formatTime(schedule.end_time) }}</td>
                      <td>
                        <button @click="openModal(schedule)" class="btn-primary btn-sm">Editar</button>
                        <button @click="deleteItem(schedule.id)" class="btn-danger btn-sm">Eliminar</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div v-else class="no-schedules">No hay horarios para esta sección</div>
              </div>
            </div>
          </div>
        </div>
        <div v-if="groupedSchedules.length === 0" class="no-data">No hay horarios registrados.</div>
      </div>
    </div>

    <FormularioHorario
      v-if="showModal"
      :horario="editingItem"
      :inicial="form"
      :teachers="teachers"
      :subjects="subjects"
      :sections="filteredSections"
      :horarios="schedules"
      @cerrar="closeModal"
      @guardado="alGuardarHorario"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiNormalized as api } from '../../services/apiNormalized';
import { cargarCatalogo } from '@/composables/useCatalogos';
import FormularioHorario from './components/FormularioHorario.vue';
import CuadriculaHorario from './components/CuadriculaHorario.vue';
import { formatHora } from '@/utils/formatters';

// ═══════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════

const weekDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// ═══════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════
const viewMode = ref('grid');
const schedules = ref([]);
const teachers = ref([]);
const subjects = ref([]);
const sections = ref([]);
const schoolYears = ref([]);
const grades = ref([]);
const selectedYearId = ref(null);
const selectedGradeId = ref(null);
const selectedSectionId = ref(null);
const loading = ref(true);
const error = ref('');
const showModal = ref(false);
const editingItem = ref(null);

// Valores iniciales del formulario (components/FormularioHorario.vue)
const form = ref({
  teacher_id: '',
  subject_id: '',
  section_id: '',
  day: '',
  start_time: '',
  end_time: ''
});

// ═══════════════════════════════════════════
// DATA FETCHING
// ═══════════════════════════════════════════
const fetchData = async () => {
  loading.value = true;
  error.value = '';
  try {
    const results = await Promise.allSettled([
      Promise.resolve(null), // los horarios se cargan aparte, por año (fetchSchedules)
      cargarCatalogo(api, '/teachers'),
      cargarCatalogo(api, '/subjects'),
      cargarCatalogo(api, '/sections?per_page=100'),
      cargarCatalogo(api, '/school-years?per_page=100'),
      cargarCatalogo(api, '/grades')
    ]);

    const [sRes, tRes, subRes, secRes, yrRes, grRes] = results.map(r => r.value);

    teachers.value = tRes?.data || [];
    subjects.value = subRes?.data || [];
    sections.value = (secRes?.data || []).map(s => ({
      ...s,
      grade_name: s.grade?.name || '',
      year_name: s.schoolYear?.name || ''
    }));
    schoolYears.value = yrRes?.data || [];
    grades.value = grRes?.data || [];

    // Por defecto, el año lectivo activo
    if (!selectedYearId.value) {
      const activo = schoolYears.value.find(y => y.active) || schoolYears.value[0];
      selectedYearId.value = activo?.id ?? null;
    }
    await fetchSchedules();
  } catch (e) {
    console.error('Error loading schedules data', e);
    error.value = 'Error al cargar horarios';
  } finally {
    loading.value = false;
  }
};

// Horarios del año elegido: el backend los devuelve TODOS (antes solo llegaban 15)
const fetchSchedules = async () => {
  if (!selectedYearId.value) {
    schedules.value = [];
    return;
  }
  const res = await api.get('/class-schedules', { params: { school_year_id: selectedYearId.value } });
  schedules.value = res?.data || [];
};

// ═══════════════════════════════════════════
// FILTERS
// ═══════════════════════════════════════════
const filteredGrades = computed(() => {
  if (!selectedYearId.value) return grades.value;
  const sectionGradeIds = sections.value
    .filter(s => s.school_year_id === selectedYearId.value)
    .map(s => s.grade_id);
  return grades.value.filter(g => sectionGradeIds.includes(g.id));
});

const filteredSections = computed(() => {
  let result = sections.value;
  if (selectedYearId.value) {
    result = result.filter(s => s.school_year_id === selectedYearId.value);
  }
  if (selectedGradeId.value) {
    result = result.filter(s => s.grade_id === selectedGradeId.value);
  }
  return result;
});

const onYearChange = async () => {
  selectedGradeId.value = null;
  if (!filteredSections.value.some(s => s.id === selectedSectionId.value)) {
    selectedSectionId.value = null;
  }
  try {
    await fetchSchedules();
  } catch {
    error.value = 'Error al cargar horarios';
  }
};

const onGradeChange = () => {
  if (!filteredSections.value.some(s => s.id === selectedSectionId.value)) {
    selectedSectionId.value = null;
  }
};

// ═══════════════════════════════════════════
// GRID COMPUTED
// ═══════════════════════════════════════════
const currentSectionSchedules = computed(() => {
  if (!selectedSectionId.value) return [];
  return schedules.value.filter(s => s.section_id === selectedSectionId.value);
});

const currentSectionLabel = computed(() => {
  const section = sections.value.find(s => s.id === selectedSectionId.value);
  if (!section) return '';
  const grade = grades.value.find(g => g.id === section.grade_id);
  const year = schoolYears.value.find(y => y.id === section.school_year_id);
  const parts = [];
  if (grade) parts.push(grade.name);
  parts.push(`Sección ${section.name}`);
  if (year) parts.push(`(${year.name})`);
  return parts.join(' — ');
});

// ═══════════════════════════════════════════
// GRID HELPERS
// ═══════════════════════════════════════════
const formatTime = formatHora;

// ═══════════════════════════════════════════
// CELL INTERACTIONS
// ═══════════════════════════════════════════
const openModalWithDayHour = (day, hour) => {
  const hourNum = parseInt(hour.split(':')[0]);
  // Default 1-hour slot starting at the clicked hour
  form.value = {
    teacher_id: '',
    subject_id: '',
    section_id: selectedSectionId.value || '',
    day: day,
    start_time: `${hourNum.toString().padStart(2, '0')}:00`,
    end_time: `${(hourNum + 1).toString().padStart(2, '0')}:00`
  };
  editingItem.value = null;
  showModal.value = true;
};

const openModalForSection = (sectionId) => {
  form.value = {
    teacher_id: '',
    subject_id: '',
    section_id: sectionId,
    day: '',
    start_time: '',
    end_time: ''
  };
  editingItem.value = null;
  showModal.value = true;
};

// ═══════════════════════════════════════════
// HIERARCHICAL GROUPING (for list view)
// ═══════════════════════════════════════════
const groupedSchedules = computed(() => {
  const gradesMap = {};
  grades.value.forEach(g => gradesMap[g.id] = g);
  const yearsMap = {};
  schoolYears.value.forEach(y => yearsMap[y.id] = y);
  const result = {};

  sections.value.forEach(section => {
    const grade = gradesMap[section.grade_id];
    const year = yearsMap[section.school_year_id];
    if (!year || !grade) return;
    const yk = year.id, gk = grade.id, sk = section.id;
    if (!result[yk]) result[yk] = { year, grades: {} };
    if (!result[yk].grades[gk]) result[yk].grades[gk] = { grade, sections: {} };
    if (!result[yk].grades[gk].sections[sk]) result[yk].grades[gk].sections[sk] = { section, schedules: [] };
  });

  schedules.value.forEach(schedule => {
    const section = sections.value.find(s => s.id === schedule.section_id);
    if (!section) return;
    const grade = gradesMap[section.grade_id];
    const year = yearsMap[schedule.school_year_id] || yearsMap[section.school_year_id];
    if (!year || !grade) return;
    const yk = year.id, gk = grade.id, sk = section.id;
    if (result[yk]?.grades[gk]?.sections[sk]) {
      result[yk].grades[gk].sections[sk].schedules.push(schedule);
    }
  });

  return Object.values(result).map(yd => ({
    ...yd,
    grades: Object.values(yd.grades).map(gd => ({
      ...gd,
      sections: Object.values(gd.sections)
    }))
  }));
});

// ═══════════════════════════════════════════
// LOOKUP HELPERS
// ═══════════════════════════════════════════
const getTeacherName = (id) => {
  const t = teachers.value.find(x => x.id === id);
  return t ? `${t.first_name} ${t.last_name}` : '-';
};

const getSubjectName = (id) => {
  const s = subjects.value.find(x => x.id === id);
  return s?.name || '-';
};

// ═══════════════════════════════════════════
// MODAL CRUD
// ═══════════════════════════════════════════
const openModal = (item = null) => {
  editingItem.value = item;
  if (item) {
    form.value = {
      teacher_id: item.teacher_id,
      subject_id: item.subject_id,
      section_id: item.section_id,
      day: item.day,
      start_time: formatTime(item.start_time),
      end_time: formatTime(item.end_time)
    };
  } else {
    form.value = {
      teacher_id: '',
      subject_id: '',
      section_id: selectedSectionId.value || '',
      day: '',
      start_time: '',
      end_time: ''
    };
  }
  showModal.value = true;
};

const closeModal = () => {
  showModal.value = false;
  editingItem.value = null;
};

const alGuardarHorario = async () => {
  await fetchData();
  closeModal();
};

const deleteItem = async (id) => {
  if (!confirm('¿Eliminar este horario?')) return;
  try {
    await api.delete(`/class-schedules/${id}`);
    await fetchData();
  } catch (e) {
    error.value = e.response?.data?.message || 'Error al eliminar';
  }
};

// ═══════════════════════════════════════════
// LIFECYCLE
// ═══════════════════════════════════════════
onMounted(fetchData);
</script>

<style scoped src="./Schedules.css"></style>
