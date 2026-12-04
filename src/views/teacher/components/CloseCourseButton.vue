<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRoute } from 'vue-router';
import { apiNormalized } from '@/services/apiNormalized';
import api from '@/services/api';

const props = defineProps({
  subjectId: {
    type: Number,
    required: true
  },
  sectionId: {
    type: Number,
    required: true
  }
});

const emit = defineEmits(['closed']);

// Estado
const isLoading = ref(true);
const isChecking = ref(true);
const isClosed = ref(false);
const error = ref('');
const success = ref('');
// Confirmación antes de cerrar: siempre se pregunta, y si el backend
// devuelve advertencias (tareas abiertas, estudiantes sin notas) se muestran.
const mostrarConfirmacion = ref(false);
const advertencias = ref(null);

// Verificar estado del curso
const checkCourseStatus = async () => {
  isChecking.value = true;
  try {
    const response = await apiNormalized.get(`/subjects/${props.subjectId}/sections/${props.sectionId}/status`);
    isClosed.value = response.data.is_closed || false;
  } catch (e) {
    console.error('Error checking course status:', e);
    // Si falla, asumimos que no está cerrado
    isClosed.value = false;
  } finally {
    isChecking.value = false;
    isLoading.value = false;
  }
};

const pedirConfirmacion = () => {
  error.value = '';
  advertencias.value = null;
  mostrarConfirmacion.value = true;
};

const cancelarCierre = () => {
  mostrarConfirmacion.value = false;
  advertencias.value = null;
};

// Cerrar curso
const closeCourse = async () => {
  if (isClosed.value) return;
  
  error.value = '';
  success.value = '';
  isLoading.value = true;
  
  try {
    // Se usa el cliente sin avisos automáticos: el 409 con advertencias
    // no es un error, se muestra aquí mismo para que el profesor decida.
    const { data: response } = await api.post(
      `/subjects/${props.subjectId}/sections/${props.sectionId}/close`,
      { confirmar: !!advertencias.value }
    );
    
    success.value = response.message || 'Curso cerrado correctamente';
    isClosed.value = true;
    mostrarConfirmacion.value = false;
    advertencias.value = null;
    
    emit('closed', response.data);
    
    // Limpiar mensaje después de 3 segundos usando nextTick
    setTimeout(() => {
      success.value = '';
    }, 3000);
    
  } catch (e) {
    const status = e.response?.status;
    const message = e.response?.data?.message || 'Error al cerrar el curso';

    if (status === 409 && e.response?.data?.data?.requiere_confirmacion) {
      advertencias.value = e.response.data.data;
      return;
    }
    mostrarConfirmacion.value = false;
    
    if (status === 422) {
      // Curso ya cerrado
      error.value = message;
      isClosed.value = true;
    } else {
      error.value = message;
    }
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  checkCourseStatus();
});
</script>

<template>
  <div class="close-course-btn">
    <!-- Verificando estado -->
    <div v-if="isChecking" class="checking-state">
      <span class="spinner-small"></span>
      <span>Verificando estado...</span>
    </div>

    <!-- Botón habilitado -->
    <button 
      v-else-if="!isClosed"
      @click="pedirConfirmacion"
      :disabled="isLoading"
      class="btn-close-course"
    >
      <span v-if="isLoading" class="spinner-small"></span>
      <span v-else>🔒</span>
      Cerrar Curso
    </button>

    <!-- Botón deshabilitado (curso cerrado) -->
    <button 
      v-else
      disabled
      class="btn-close-course disabled"
    >
      <span>✓</span>
      Curso ya cerrado
    </button>

    <!-- Confirmación del cierre -->
    <div v-if="mostrarConfirmacion && !isClosed" class="modal-overlay" @click.self="cancelarCierre">
      <div class="modal-cierre">
        <h4>🔒 Cerrar el curso</h4>
        <p>Al cerrar, se calculan las notas finales y quedan oficiales. Ya no podrás crear tareas ni calificar hasta que el administrador lo reabra.</p>

        <div v-if="advertencias" class="advertencias">
          <p><strong>Antes de cerrar revisa lo siguiente:</strong></p>
          <div v-if="advertencias.tareas_abiertas?.length">
            <p>📝 Tareas que todavía no vencen ({{ advertencias.tareas_abiertas.length }}):</p>
            <ul>
              <li v-for="t in advertencias.tareas_abiertas" :key="t.id">
                {{ t.titulo }} — vence {{ new Date(t.fecha_limite).toLocaleString('es-EC') }}
              </li>
            </ul>
          </div>
          <div v-if="advertencias.estudiantes_sin_notas?.length">
            <p>👤 Estudiantes sin ninguna nota ({{ advertencias.estudiantes_sin_notas.length }}):</p>
            <ul>
              <li v-for="est in advertencias.estudiantes_sin_notas" :key="est.id">{{ est.nombre }}</li>
            </ul>
          </div>
        </div>

        <div class="acciones">
          <button class="btn-cancelar" :disabled="isLoading" @click="cancelarCierre">Cancelar</button>
          <button class="btn-close-course" :disabled="isLoading" @click="closeCourse">
            {{ isLoading ? 'Cerrando...' : (advertencias ? 'Cerrar de todos modos' : 'Sí, cerrar el curso') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Mensaje de error -->
    <div v-if="error" class="message error">
      {{ error }}
    </div>

    <!-- Mensaje de éxito -->
    <div v-if="success" class="message success">
      {{ success }}
    </div>
  </div>
</template>

<style scoped>
.close-course-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.checking-state {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  color: #6b7280;
  font-size: 14px;
}

.btn-close-course {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  background: #dc2626;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-close-course:hover:not(:disabled) {
  background: #b91c1c;
}

.btn-close-course:disabled {
  cursor: not-allowed;
}

.btn-close-course.disabled {
  background: #9ca3af;
  cursor: not-allowed;
}

.message {
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
}

.message.error {
  background: #fee2e2;
  color: #991b1b;
}

.message.success {
  background: #d1fae5;
  color: #065f46;
}

.spinner-small {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255,255,255,0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-cierre {
  background: white;
  border-radius: 12px;
  padding: 20px 24px;
  width: min(520px, 92vw);
  max-height: 85vh;
  overflow-y: auto;
  color: #1f2937;
  font-size: 14px;
}

.modal-cierre h4 {
  margin: 0 0 8px;
  font-size: 18px;
}

.advertencias {
  margin: 12px 0;
  padding: 12px 14px;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  border-radius: 8px;
  color: #7c2d12;
}

.advertencias ul {
  margin: 4px 0 8px 18px;
}

.acciones {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}

.btn-cancelar {
  padding: 10px 16px;
  background: #f3f4f6;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  cursor: pointer;
}
</style>
