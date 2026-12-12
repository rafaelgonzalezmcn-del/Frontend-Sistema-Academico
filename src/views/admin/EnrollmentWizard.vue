<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { apiNormalized as api } from '../../services/apiNormalized';
import { cargarCatalogo } from '@/composables/useCatalogos';
import PasoEstudiante from './components/matricula/PasoEstudiante.vue';

const router = useRouter();

// ═══════════════════════════════════════════
// STEPS
// ═══════════════════════════════════════════
const currentStep = ref(1);
const totalSteps = 2;

// ═══════════════════════════════════════════
// MODE
// ═══════════════════════════════════════════
const isNewStudent = ref(true);

// ═══════════════════════════════════════════
// DATA
// ═══════════════════════════════════════════
const schoolYears = ref([]);
const grades = ref([]);
const sections = ref([]);

const selectedYearId = ref(null);
const selectedGradeId = ref(null);
const selectedSectionId = ref(null);
// Estudiante existente elegido en el paso 1 (objeto completo)
const selectedStudent = ref(null);
const selectedStudentId = computed(() => selectedStudent.value?.id ?? null);

const loading = ref(true);
const submitting = ref(false);
const error = ref('');

// ═══════════════════════════════════════════
// FORM — NEW STUDENT
// ═══════════════════════════════════════════
const studentForm = ref({
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  identification_number: '',
  phone: '',
});

const existingEnrollment = ref(null);

// ═══════════════════════════════════════════
// LOAD DATA
// ═══════════════════════════════════════════
const loadData = async () => {
  loading.value = true;
  try {
    const [yearsRes, gradesRes, sectionsRes] = await Promise.all([
      cargarCatalogo(api, '/school-years?per_page=100'),
      cargarCatalogo(api, '/grades'),
      api.get('/admin/enrollments/available-sections'),
    ]);

    schoolYears.value = yearsRes?.data || [];
    grades.value = gradesRes?.data || [];
    sections.value = sectionsRes?.data || [];

    // Auto-select active year
    const active = schoolYears.value.find(y => y.active);
    if (active) selectedYearId.value = active.id;
  } catch (e) {
    console.error('Error loading enrollment data:', e);
    error.value = 'Error al cargar datos para la matrícula';
  } finally {
    loading.value = false;
  }
};

// ═══════════════════════════════════════════
// FILTERS
// ═══════════════════════════════════════════
const filteredGrades = computed(() => {
  if (!selectedYearId.value) return grades.value;
  const gradeIds = [...new Set(
    sections.value
      .filter(s => s.school_year_id === selectedYearId.value)
      .map(s => s.grade_id)
  )];
  return grades.value.filter(g => gradeIds.includes(g.id));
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

const onYearChange = () => {
  selectedGradeId.value = null;
  selectedSectionId.value = null;
};

const onGradeChange = () => {
  selectedSectionId.value = null;
};

// ═══════════════════════════════════════════
// STEP NAVIGATION
// ═══════════════════════════════════════════
const canProceedStep1 = computed(() => {
  if (isNewStudent.value) {
    return studentForm.value.first_name.trim() !== '';
  } else {
    return selectedStudentId.value !== null;
  }
});

const canProceedStep2 = computed(() => {
  return selectedSectionId.value !== null;
});

const goToStep = (step) => {
  if (step === 2 && !canProceedStep1.value) return;
  currentStep.value = step;
  error.value = '';
};

// ═══════════════════════════════════════════
// SUBMIT
// ═══════════════════════════════════════════
const submitEnrollment = async () => {
  if (!canProceedStep2.value) return;

  submitting.value = true;
  error.value = '';

  try {
    const payload = {
      section_id: selectedSectionId.value,
    };

    if (isNewStudent.value) {
      // Flat structure matching backend validation
      Object.assign(payload, studentForm.value);
    } else {
      payload.student_id = selectedStudentId.value;
    }

    await api.post('/admin/enrollments', payload);
    router.push({ path: '/admin/usuarios', query: { role: 'estudiante' } });
  } catch (e) {
    if (e.response?.data?.message) {
      error.value = e.response.data.message;
    } else {
      error.value = 'Error al matricular el estudiante';
    }
  } finally {
    submitting.value = false;
  }
};

// ═══════════════════════════════════════════
// SUMMARY
// ═══════════════════════════════════════════
const summaryStudent = computed(() => {
  if (isNewStudent.value) {
    const name = [studentForm.value.first_name, studentForm.value.last_name].filter(Boolean).join(' ');
    return {
      name: name || '(sin nombre completo)',
      cedula: studentForm.value.identification_number || '—',
      email: studentForm.value.email || '—',
      phone: studentForm.value.phone || '—',
      isNew: true,
    };
  } else {
    const student = selectedStudent.value;
    const existing = existingEnrollment.value;
    return {
      name: student ? `${student.first_name} ${student.last_name || ''}`.trim() : 'Estudiante seleccionado',
      cedula: student?.identification_number || '—',
      email: student?.email || '—',
      currentSection: existing ? `${existing.grade} — ${existing.section}` : 'Sin sección',
      currentYear: existing?.school_year || '—',
      currentGradeId: student?.section?.grade_id || null,
      // El listado de usuarios trae el año dentro de section.schoolYear
      currentSchoolYearId: student?.section?.school_year_id ?? student?.section?.schoolYear?.id ?? null,
      isNew: false,
    };
  }
});

const summarySection = computed(() => {
  const section = sections.value.find(s => s.id === selectedSectionId.value);
  if (!section) return null;
  return {
    label: section.label,
    enrolled: section.enrolled,
    available: section.available,
    maxCapacity: section.max_capacity,
    gradeId: section.grade_id,
    schoolYearId: section.school_year_id,
    gradeName: section.grade_name,
    schoolYearName: section.school_year_name,
  };
});

// Detectar si el cambio es válido (mismo grado/año) o intentaría saltar reglas
const moveTypeLabel = computed(() => {
  if (isNewStudent.value) return null;
  if (!summarySection.value) return null;
  const current = summaryStudent.value;
  const dest = summarySection.value;
  if (!current.currentGradeId) return 'Primera matrícula';

  const sameGrade = current.currentGradeId === dest.gradeId;
  const sameYear = current.currentSchoolYearId === dest.schoolYearId;

  if (sameGrade && sameYear) return { type: 'parallel', label: 'Cambio de paralelo', valid: true };
  if (!sameGrade) return { type: 'grade_change', label: 'Cambio de grado — use Promociones', valid: false };
  if (!sameYear) return { type: 'year_change', label: 'Cambio de año lectivo — use Promociones', valid: false };
  return null;
});


// ═══════════════════════════════════════════
// LIFECYCLE
// ═══════════════════════════════════════════
onMounted(loadData);
</script>

<template>
  <div class="enrollment-wizard">
    <div class="page-header">
      <div>
        <h2>Matricular Estudiante</h2>
        <p class="subtitle">Asistente guiado para inscribir un estudiante en una sección</p>
      </div>
      <button @click="router.push('/admin/usuarios')" class="btn-cancel">← Volver</button>
    </div>

    <!-- Error -->
    <div v-if="error" class="error-message">
      <span>⚠️</span>
      <span>{{ error }}</span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading">Cargando datos...</div>

    <div v-else class="wizard-container">
      <!-- Step indicators -->
      <div class="step-indicators">
        <div
          v-for="step in totalSteps"
          :key="step"
          class="step-item"
          :class="{ active: currentStep >= step, completed: currentStep > step }"
          @click="goToStep(step)"
        >
          <div class="step-number">{{ step }}</div>
          <div class="step-label">
            {{ step === 1 ? 'Estudiante' : 'Sección y Confirmar' }}
          </div>
        </div>
        <div v-for="i in totalSteps - 1" :key="`arrow-${i}`" class="step-arrow">→</div>
      </div>

      <!-- ═══════ STEP 1: Student (components/matricula/PasoEstudiante.vue) ═══════ -->
      <div v-if="currentStep === 1" class="step-content">
        <PasoEstudiante
          v-model:es-nuevo="isNewStudent"
          v-model:formulario="studentForm"
          v-model:estudiante="selectedStudent"
          v-model:matricula-actual="existingEnrollment"
        />

        <!-- Step 1 navigation -->
        <div class="step-nav">
          <div></div>
          <button
            @click="goToStep(2)"
            :disabled="!canProceedStep1"
            class="btn-primary"
          >
            Siguiente →
          </button>
        </div>
      </div>

      <!-- ═══════ STEP 2: Section + Confirm ═══════ -->
      <div v-if="currentStep === 2" class="step-content">
        <!-- Section selection -->
        <div class="form-card">
          <h3>Seleccionar Sección</h3>

          <div class="filters-row">
            <div class="form-group">
              <label>Año Lectivo</label>
              <select v-model="selectedYearId" @change="onYearChange">
                <option :value="null">Todos</option>
                <option v-for="year in schoolYears" :key="year.id" :value="year.id">
                  {{ year.name }}{{ year.active ? ' (Activo)' : '' }}
                </option>
              </select>
            </div>
            <div class="form-group">
              <label>Grado</label>
              <select v-model="selectedGradeId" @change="onGradeChange">
                <option :value="null">Todos</option>
                <option v-for="grade in filteredGrades" :key="grade.id" :value="grade.id">{{ grade.name }}</option>
              </select>
            </div>
          </div>

          <!-- Section cards -->
          <div class="section-cards">
            <div
              v-for="section in filteredSections"
              :key="section.id"
              class="section-card"
              :class="{
                selected: selectedSectionId === section.id,
                full: section.is_full
              }"
              @click="!section.is_full && (selectedSectionId = section.id)"
            >
              <div class="section-info">
                <div class="section-name">{{ section.label }}</div>
                <div class="section-capacity">
                  <span v-if="section.max_capacity">
                    {{ section.enrolled }}/{{ section.max_capacity }} estudiantes
                    <span v-if="section.available > 0" class="capacity-available">
                      ({{ section.available }} disponibles)
                    </span>
                  </span>
                  <span v-else class="capacity-unlimited">♾️ Sin límite</span>
                </div>
              </div>
              <div v-if="section.is_full" class="full-badge">Llena</div>
              <div v-else-if="selectedSectionId === section.id" class="selected-badge">✓</div>
            </div>
          </div>

          <div v-if="filteredSections.length === 0" class="no-sections">
            No hay secciones disponibles con los filtros seleccionados
          </div>
        </div>

        <!-- Summary -->
        <div v-if="selectedSectionId" class="summary-card">
          <h3>📋 Resumen de Matrícula</h3>

          <div class="summary-grid">
            <!-- Current state -->
            <div class="summary-section">
              <h4>{{ summaryStudent.isNew ? '🆕 Estudiante Nuevo' : '📍 Estado Actual' }}</h4>
              <div class="summary-row">
                <span>Nombre:</span>
                <strong>{{ summaryStudent.name }}</strong>
              </div>
              <div class="summary-row">
                <span>Cédula:</span>
                <span>{{ summaryStudent.cedula }}</span>
              </div>
              <div class="summary-row">
                <span>Email:</span>
                <span>{{ summaryStudent.email }}</span>
              </div>
              <div v-if="summaryStudent.phone" class="summary-row">
                <span>Teléfono:</span>
                <span>{{ summaryStudent.phone }}</span>
              </div>
              <div v-if="!summaryStudent.isNew" class="summary-row">
                <span>Sección actual:</span>
                <span>{{ summaryStudent.currentSection }}</span>
              </div>
              <div v-if="!summaryStudent.isNew" class="summary-row">
                <span>Año actual:</span>
                <span>{{ summaryStudent.currentYear }}</span>
              </div>
            </div>

            <!-- Destination state -->
            <div class="summary-section">
              <h4>🎯 Sección de Destino</h4>
              <div class="summary-row">
                <span>Sección:</span>
                <strong>{{ summarySection.label }}</strong>
              </div>
              <div class="summary-row">
                <span>Cupo:</span>
                <span v-if="summarySection.maxCapacity">
                  {{ summarySection.enrolled }}/{{ summarySection.maxCapacity }}
                  ({{ summarySection.available }} disponibles)
                </span>
                <span v-else>Sin límite</span>
              </div>
              <!-- Move type indicator -->
              <div v-if="moveTypeLabel" class="move-type-indicator" :class="moveTypeLabel.valid ? 'valid' : 'invalid'">
                <span class="move-type-icon">{{ moveTypeLabel.valid ? '✅' : '⚠️' }}</span>
                <span class="move-type-text">{{ moveTypeLabel.label }}</span>
              </div>
            </div>
          </div>

          <div class="summary-actions">
            <button @click="goToStep(1)" class="btn-cancel" :disabled="submitting">← Volver</button>
            <button
              @click="submitEnrollment"
              class="btn-primary btn-lg"
              :disabled="submitting"
            >
              <span v-if="submitting">⏳ Matriculando...</span>
              <span v-else>✅ Confirmar Matrícula</span>
            </button>
          </div>
        </div>

        <!-- Step 2 navigation (without summary) -->
        <div v-if="!selectedSectionId" class="step-nav">
          <button @click="goToStep(1)" class="btn-cancel">← Volver</button>
          <div></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped src="./EnrollmentWizard.css"></style>
