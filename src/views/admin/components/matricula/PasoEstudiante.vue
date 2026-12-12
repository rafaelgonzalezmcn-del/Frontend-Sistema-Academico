<script setup>
/**
 * Paso 1 de la matrícula: datos de un estudiante nuevo o búsqueda de uno
 * que ya existe. Antes estaba dentro de EnrollmentWizard.vue (hallazgo AR-3).
 *
 * De paso se corrigió que, al elegir un estudiante existente, el resumen del
 * paso 2 no mostraba su cédula, correo ni sección actual: se buscaba en la
 * lista de resultados, que ya se había vaciado. Ahora se guarda el estudiante
 * elegido.
 */
import { ref, watch, onUnmounted } from 'vue';
import { apiNormalized as api } from '@/services/apiNormalized';

const esNuevo = defineModel('esNuevo', { type: Boolean, default: true });
const formulario = defineModel('formulario', { type: Object, required: true });
const estudiante = defineModel('estudiante', { default: null });          // estudiante existente elegido
const matriculaActual = defineModel('matriculaActual', { default: null }); // dónde está matriculado hoy

const FORMULARIO_VACIO = () => ({
  first_name: '', last_name: '', email: '', password: '', identification_number: '', phone: ''
});

const searchQuery = ref(estudiante.value
  ? `${estudiante.value.first_name} ${estudiante.value.last_name || ''}`.trim()
  : '');
const searchLoading = ref(false);
const searchResults = ref([]);
const showPassword = ref(false);

const elegirNuevo = () => {
  esNuevo.value = true;
  estudiante.value = null;
  matriculaActual.value = null;
  searchQuery.value = '';
};

const elegirExistente = () => {
  esNuevo.value = false;
  formulario.value = FORMULARIO_VACIO();
};

let searchTimeout = null;
watch(searchQuery, (val) => {
  clearTimeout(searchTimeout);
  if (!val || val.length < 2) {
    searchResults.value = [];
    return;
  }
  searchTimeout = setTimeout(async () => {
    searchLoading.value = true;
    try {
      const res = await api.get('/users', { params: { role: 'estudiante', search: val, page: 1 } });
      searchResults.value = res?.data || [];
    } catch {
      searchResults.value = [];
    } finally {
      searchLoading.value = false;
    }
  }, 400);
});

const selectExistingStudent = async (student) => {
  estudiante.value = student;
  searchResults.value = [];
  searchQuery.value = `${student.first_name} ${student.last_name || ''}`.trim();

  // ¿Ya está matriculado en alguna sección?
  try {
    const res = await api.get(`/admin/enrollments/check-student/${student.id}`);
    matriculaActual.value = res?.data?.current_enrollment || null;
  } catch {
    matriculaActual.value = null;
  }
};

onUnmounted(() => clearTimeout(searchTimeout));
</script>

<template>
  <!-- Mode toggle -->
  <div class="mode-toggle">
    <button
      :class="{ active: esNuevo }"
      @click="elegirNuevo"
    >
      🆕 Estudiante Nuevo
    </button>
    <button
      :class="{ active: !esNuevo }"
      @click="elegirExistente"
    >
      🔍 Estudiante Existente
    </button>
  </div>

  <!-- NEW STUDENT FORM -->
  <div v-if="esNuevo" class="form-card">
    <h3>Datos del Estudiante</h3>
    <div class="form-grid">
      <div class="form-group">
        <label>Nombre *</label>
        <input v-model="formulario.first_name" type="text" placeholder="Ej: Carlos" required />
      </div>
      <div class="form-group">
        <label>Apellido</label>
        <input v-model="formulario.last_name" type="text" placeholder="Ej: Ramírez" />
      </div>
      <div class="form-group">
        <label>Cédula</label>
        <input v-model="formulario.identification_number" type="text" placeholder="Ej: 1723456789" />
      </div>
      <div class="form-group">
        <label>Teléfono</label>
        <input v-model="formulario.phone" type="text" placeholder="Ej: 0987654321" />
      </div>
      <div class="form-group">
        <label>Correo Electrónico *</label>
        <input v-model="formulario.email" type="email" placeholder="Ej: carlos@email.com" required />
      </div>
      <div class="form-group">
        <label>Contraseña *</label>
        <div class="password-input-wrapper">
          <input v-model="formulario.password" :type="showPassword ? 'text' : 'password'" placeholder="Mínimo 8 caracteres" required />
          <button type="button" class="password-toggle" @click="showPassword = !showPassword">
            {{ showPassword ? '🙈' : '👁️' }}
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- EXISTING STUDENT SEARCH -->
  <div v-else class="search-card">
    <h3>Buscar Estudiante Existente</h3>
    <div class="search-input-wrapper">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Buscar por nombre, cédula o correo..."
        class="search-input"
      />
      <span v-if="searchLoading" class="search-spinner">⏳</span>
    </div>

    <!-- Existing enrollment warning -->
    <div v-if="matriculaActual" class="enrollment-warning">
      <span>⚠️</span>
      <div>
        <strong>Estudiante ya matriculado</strong>
        <p>Actualmente está en: {{ matriculaActual.grade }} — {{ matriculaActual.section }} ({{ matriculaActual.school_year }})</p>
        <small>Al continuar, se moverá a la nueva sección seleccionada en el paso 2.</small>
      </div>
    </div>

    <!-- Search results -->
    <div v-if="searchResults.length > 0" class="search-results">
      <div
        v-for="student in searchResults"
        :key="student.id"
        class="search-result-item"
        :class="{ selected: estudiante?.id === student.id }"
        @click="selectExistingStudent(student)"
      >
        <div class="result-name">{{ student.first_name }} {{ student.last_name || '' }}</div>
        <div class="result-meta">
          <span v-if="student.identification_number">Cédula: {{ student.identification_number }}</span>
          <span v-if="student.email">| {{ student.email }}</span>
          <span v-if="student.section">| {{ student.section?.grade?.name }} — {{ student.section?.name }}</span>
        </div>
      </div>
    </div>

    <div v-else-if="searchQuery.length >= 2 && !searchLoading" class="no-results">
      No se encontraron estudiantes con ese criterio
    </div>
  </div>
</template>

<style scoped>
/* Mismos estilos de campo que en el resto de la matrícula */
.form-group{
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.form-group label{
  font-size: 13px;
  font-weight: 500;
  color: var(--gris-700);
}

.form-group input,
.form-group select{
  padding: 8px 12px;
  border: 1px solid var(--gris-300);
  border-radius: 6px;
  font-size: 14px;
  color: var(--gris-900);
}

/* ═══════════════════════════════════════════
   MODE TOGGLE
   ═══════════════════════════════════════════ */
.mode-toggle {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
}

.mode-toggle button {
  flex: 1;
  padding: 12px 16px;
  border: 2px solid var(--gris-200);
  border-radius: 8px;
  background: white;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  color: var(--gris-500);
  transition: all 0.2s;
}

.mode-toggle button.active {
  border-color: var(--morado);
  background: #f5f3ff;
  color: var(--morado);
}

.mode-toggle button:hover:not(.active) {
  border-color: var(--gris-300);
  background: var(--gris-50);
}

/* ═══════════════════════════════════════════
   FORM CARD
   ═══════════════════════════════════════════ */
.form-card {
  background: white;
  border: 1px solid var(--gris-200);
  border-radius: 12px;
  padding: 24px;
  margin-bottom: 20px;
}

.form-card h3 {
  margin: 0 0 16px;
  font-size: 16px;
  color: var(--gris-900);
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.password-input-wrapper {
  position: relative;
}

.password-input-wrapper input {
  width: 100%;
  padding-right: 40px;
}

.password-toggle {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  background: none;
  border: none;
  cursor: pointer;
  font-size: 16px;
  padding: 4px;
  line-height: 1;
  opacity: 0.6;
  transition: opacity 0.15s;
}

.password-toggle:hover {
  opacity: 1;
}

/* ═══════════════════════════════════════════
   SEARCH
   ═══════════════════════════════════════════ */
.search-card {
  background: white;
  border: 1px solid var(--gris-200);
  border-radius: 12px;
  padding: 24px;
  margin-bottom: 20px;
}

.search-card h3 {
  margin: 0 0 16px;
  font-size: 16px;
  color: var(--gris-900);
}

.search-input-wrapper {
  position: relative;
}

.search-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--gris-300);
  border-radius: 6px;
  font-size: 14px;
}

.search-spinner {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
}

.search-results {
  margin-top: 12px;
  max-height: 300px;
  overflow-y: auto;
  border: 1px solid var(--gris-200);
  border-radius: 8px;
}

.search-result-item {
  padding: 12px 16px;
  border-bottom: 1px solid var(--gris-100);
  cursor: pointer;
  transition: background 0.15s;
}

.search-result-item:last-child {
  border-bottom: none;
}

.search-result-item:hover {
  background: #f5f3ff;
}

.search-result-item.selected {
  background: #ede9fe;
  border-left: 3px solid var(--morado);
}

.result-name {
  font-weight: 600;
  color: var(--gris-900);
  font-size: 14px;
}

.result-meta {
  font-size: 12px;
  color: var(--gris-500);
  margin-top: 2px;
}

.no-results {
  text-align: center;
  padding: 20px;
  color: var(--gris-400);
  font-size: 14px;
}

.enrollment-warning {
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  padding: 12px 16px;
  margin-top: 12px;
  display: flex;
  gap: 10px;
  font-size: 13px;
  color: var(--ambar-oscuro);
}

.enrollment-warning strong {
  display: block;
  margin-bottom: 4px;
}

.enrollment-warning p {
  margin: 4px 0;
}

.enrollment-warning small {
  color: #a16207;
}

@media (max-width: 768px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
