<script setup>
/**
 * Formulario para crear o editar un horario de clase (ventana modal).
 *
 * Si se cambia el profesor de un horario que pertenece a un curso, ofrece
 * aplicar el cambio a todos los horarios del curso (un curso tiene un solo
 * profesor). Antes estaba dentro de Schedules.vue (hallazgo AR-3).
 */
import { ref, computed } from 'vue';
import { apiNormalized as api } from '@/services/apiNormalized';

const props = defineProps({
  // Horario que se edita (null = nuevo)
  horario: { type: Object, default: null },
  // Valores con los que empieza el formulario
  inicial: { type: Object, required: true },
  teachers: { type: Array, default: () => [] },
  subjects: { type: Array, default: () => [] },
  sections: { type: Array, default: () => [] },
  // Todos los horarios cargados (para contar los del mismo curso)
  horarios: { type: Array, default: () => [] }
});

const emit = defineEmits(['cerrar', 'guardado']);

const weekDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const form = ref({ ...props.inicial });
const saveError = ref('');
const aplicarATodoElCurso = ref(true);

// ¿Se está cambiando el profesor de un horario que pertenece a un curso?
const cambiaProfesorDelCurso = computed(() =>
  !!props.horario?.curso_id
  && form.value.teacher_id
  && Number(form.value.teacher_id) !== Number(props.horario.teacher_id)
  && Number(form.value.subject_id) === Number(props.horario.subject_id)
  && Number(form.value.section_id) === Number(props.horario.section_id)
);

const horariosDelCurso = computed(() =>
  props.horarios.filter(s => s.curso_id && s.curso_id === props.horario?.curso_id).length
);

const closeModal = () => emit('cerrar');

const saveItem = async () => {
  saveError.value = '';
  try {
    const data = { ...form.value };
    if (props.horario && cambiaProfesorDelCurso.value && aplicarATodoElCurso.value) {
      // 1) Cambia el profesor del curso y de todos sus horarios
      await api.put(`/cursos/${props.horario.curso_id}/profesor`, { teacher_id: data.teacher_id });
      // 2) Guarda el resto de cambios de este horario (día, horas)
      await api.put(`/class-schedules/${props.horario.id}`, data);
    } else if (props.horario) {
      await api.put(`/class-schedules/${props.horario.id}`, data);
    } else {
      await api.post('/class-schedules', data);
    }
    emit('guardado');
  } catch (e) {
    if (e.response?.data?.message) {
      saveError.value = e.response.data.message;
    } else if (e.response?.data?.errors) {
      saveError.value = Object.values(e.response.data.errors).flat().join(', ');
    } else {
      saveError.value = 'Error al guardar el horario';
    }
  }
};
</script>

<template>
  <div class="modal-overlay" @click.self="closeModal">
    <div class="modal">
      <div class="modal-header">
        <h3>{{ horario ? 'Editar' : 'Nuevo' }} Horario</h3>
        <button @click="closeModal" class="close-btn">&times;</button>
      </div>
      <form @submit.prevent="saveItem" class="modal-body">
        <div class="form-group">
          <label>Profesor *</label>
          <select v-model="form.teacher_id" required>
            <option value="">Seleccionar profesor</option>
            <option v-for="teacher in teachers" :key="teacher.id" :value="teacher.id">
              {{ teacher.first_name }} {{ teacher.last_name }}
            </option>
          </select>
        </div>
        <div class="form-group">
          <label>Materia *</label>
          <select v-model="form.subject_id" required>
            <option value="">Seleccionar materia</option>
            <option v-for="subject in subjects" :key="subject.id" :value="subject.id">{{ subject.name }}</option>
          </select>
        </div>
        <div class="form-group">
          <label>Sección *</label>
          <select v-model="form.section_id" required>
            <option value="">Seleccionar sección</option>
            <option v-for="section in sections" :key="section.id" :value="section.id">
              {{ section.grade?.name }} — {{ section.name }}
            </option>
          </select>
        </div>
        <div class="form-group">
          <label>Día *</label>
          <select v-model="form.day" required>
            <option value="">Seleccionar día</option>
            <option v-for="day in weekDays" :key="day" :value="day">{{ day }}</option>
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Hora Inicio *</label>
            <input v-model="form.start_time" type="time" required />
          </div>
          <div class="form-group">
            <label>Hora Fin *</label>
            <input v-model="form.end_time" type="time" required />
          </div>
        </div>
        <!-- Un curso tiene un solo profesor: si cambia, se puede aplicar a todos sus horarios -->
        <label v-if="cambiaProfesorDelCurso" class="opcion-curso">
          <input type="checkbox" v-model="aplicarATodoElCurso" />
          <span>
            Cambiar el profesor en <strong>todos los horarios</strong> de este curso
            ({{ horariosDelCurso }} horario{{ horariosDelCurso === 1 ? '' : 's' }}).
            Si no lo marcas y el curso tiene más horarios, el cambio se rechazará.
          </span>
        </label>
        <div v-if="saveError" class="form-error" role="alert">{{ saveError }}</div>
        <div class="modal-footer">
          <button type="button" @click="closeModal" class="btn-cancel">Cancelar</button>
          <button type="submit" class="btn-primary">Guardar</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
/* Mismos estilos de la ventana que tenía Schedules.vue */
/* ═══════════════════════════════════════════
   BUTTONS
   ═══════════════════════════════════════════ */
.btn-primary{
  background: var(--morado);
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
}

.btn-primary:hover{
  background: #6d28d9;
}

.btn-primary.btn-sm{
  padding: 6px 12px;
  font-size: 13px;
}

.btn-cancel{
  background: white;
  color: var(--gris-700);
  border: 1px solid var(--gris-300);
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
}

.btn-cancel:hover{
  background: var(--gris-50);
}

/* ═══════════════════════════════════════════
   MODAL
   ═══════════════════════════════════════════ */
.modal-overlay{
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal{
  background: white;
  border-radius: 12px;
  width: 90%;
  max-width: 500px;
  max-height: 90vh;
  overflow-y: auto;
}

.modal-header{
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--gris-200);
}

.modal-header h3{
  margin: 0;
  font-size: 18px;
  color: var(--gris-900);
}

.close-btn{
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: var(--gris-500);
  padding: 0;
  line-height: 1;
}

.modal-body{
  padding: 20px;
}

.form-group{
  margin-bottom: 16px;
}

.form-group label{
  display: block;
  margin-bottom: 4px;
  font-size: 14px;
  font-weight: 500;
  color: var(--gris-700);
}

.form-group select,
.form-group input{
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--gris-300);
  border-radius: 6px;
  font-size: 14px;
}

.form-row{
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.modal-footer{
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--gris-200);
}

.form-error {
  background: var(--rojo-claro);
  border: 1px solid var(--rojo-borde);
  color: var(--rojo);
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
  margin-bottom: 12px;
}

.opcion-curso {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 4px 0 12px;
  padding: 10px 12px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  font-size: 13px;
  color: #78350f;
  line-height: 1.4;
  cursor: pointer;
}

.opcion-curso input {
  margin-top: 2px;
}
</style>
