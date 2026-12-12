<script setup>
/**
 * Ventana de operaciones masivas sobre usuarios: asignar sección o desactivar.
 * Primero muestra una vista previa (cuántos se actualizarán y cuáles darán
 * conflicto) y después el resultado.
 *
 * Antes estaba dentro de Users.vue (hallazgo AR-3). De paso se corrigió que
 * la vista previa y el resultado nunca se mostraban: se leía "res.data.data"
 * y el cliente HTTP ya entrega los datos en "res.data".
 */
import { ref, onMounted } from 'vue';
import { apiNormalized as api } from '@/services/apiNormalized';

const props = defineProps({
  // 'assign_section' | 'deactivate'
  batchAction: { type: String, required: true },
  userIds: { type: Array, required: true },
  sections: { type: Array, default: () => [] }
});

const emit = defineEmits(['cerrar', 'terminado', 'error']);

const batchSectionId = ref('');
const batchPreview = ref(null);
const batchResult = ref(null);
const isProcessing = ref(false);

onMounted(async () => {
  try {
    const res = await api.post('/admin/users/batch-preview', {
      user_ids: props.userIds,
      action: props.batchAction === 'assign_section' ? 'assign_section' : 'deactivate',
    }, { silencioso: true });
    batchPreview.value = res.data;
  } catch {
    batchPreview.value = null;
  }
});

const closeBatchModal = () => emit('cerrar');

const executeBatch = async () => {
  if (props.userIds.length === 0) return;

  isProcessing.value = true;
  try {
    const res = props.batchAction === 'assign_section'
      ? await api.patch('/admin/users/batch-assign-section', {
          user_ids: props.userIds,
          section_id: parseInt(batchSectionId.value),
        })
      : await api.patch('/admin/users/batch-deactivate', { user_ids: props.userIds });
    batchResult.value = res.data;
    emit('terminado');
  } catch (e) {
    emit('error', { message: e.response?.data?.message || 'Error en operación masiva', type: 'server' });
  } finally {
    isProcessing.value = false;
  }
};
</script>

<template>
  <div class="modal-overlay" @click.self="closeBatchModal">
    <div class="modal">
      <div class="modal-header">
        <h3>{{ props.batchAction === 'assign_section' ? 'Asignar sección' : 'Desactivar usuarios' }}</h3>
        <button @click="closeBatchModal" class="close-btn">&times;</button>
      </div>
      <div class="modal-body">
        <div v-if="batchResult" class="batch-result">
          <p class="result-success">✅ {{ batchResult.success }} usuario(s) actualizado(s)</p>
          <div v-if="batchResult.errors.length > 0" class="result-errors">
            <p>⚠️ {{ batchResult.errors.length }} error(es):</p>
            <ul>
              <li v-for="(err, i) in batchResult.errors" :key="i">
                <strong>{{ err.user_name }}</strong>: {{ err.reason }}
              </li>
            </ul>
          </div>
        </div>

        <template v-else>
          <div v-if="batchPreview" class="batch-preview">
            <p class="preview-summary">
              Se actualizarán <strong>{{ batchPreview.will_update }} usuario(s)</strong> correctamente.
            </p>
            <p v-if="batchPreview.will_fail > 0" class="preview-warnings">
              ⚠️ {{ batchPreview.will_fail }} usuario(s) tendrán conflictos:
            </p>
            <ul v-if="batchPreview.will_fail > 0" class="preview-errors">
              <li v-for="(detail, i) in batchPreview.details.filter(d => d.status !== 'ok')" :key="i">
                <strong>{{ detail.user_name || 'ID ' + detail.user_id }}</strong>: {{ detail.reason }}
              </li>
            </ul>
          </div>

          <p v-else>¿Deseas aplicar esta acción a <strong>{{ userIds.length }} usuario(s)</strong>?</p>

          <div v-if="batchAction === 'deactivate'" class="batch-warning">
            ⚠️ Esta acción desactivará el acceso al sistema de los usuarios seleccionados.
          </div>

          <div v-if="batchAction === 'assign_section'" class="form-group">
            <label>Sección destino *</label>
            <select v-model="batchSectionId" required>
              <option value="">Seleccionar sección</option>
              <option v-for="section in sections" :key="section.id" :value="section.id">
                {{ section.grade?.name }} - {{ section.name }}
              </option>
            </select>
          </div>
        </template>
      </div>
      <div class="modal-footer">
        <button v-if="batchResult" @click="closeBatchModal" class="btn-primary">Cerrar</button>
        <template v-else>
          <button @click="closeBatchModal" class="btn-cancel" :disabled="isProcessing">Cancelar</button>
          <button @click="executeBatch" class="btn-primary" :disabled="isProcessing || (batchAction === 'assign_section' && !batchSectionId)">
            {{ isProcessing ? 'Procesando...' : 'Confirmar' }}
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ─── Modal batch resultado ───────────────────────────────── */
.batch-result { padding: 8px 0; }

.result-success { color: var(--verde-oscuro); font-weight: 600; margin-bottom: 8px; }

.result-errors { color: var(--ambar-oscuro); }

.result-errors ul { margin: 4px 0 0 20px; font-size: 13px; }

.result-errors li { margin-bottom: 2px; }

.batch-warning { background: var(--ambar-suave); border: 1px solid #fde68a; border-radius: 6px; padding: 10px 14px; color: var(--ambar-oscuro); font-size: 14px; margin-top: 8px; }

/* ─── Preview de operación masiva (F12-H8) ────────────────── */
.batch-preview { background: var(--verde-claro); border: 1px solid var(--verde-borde); border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; }

.preview-summary { color: var(--verde-oscuro); font-size: 14px; margin: 0 0 4px; }

.preview-warnings { color: var(--ambar-oscuro); font-size: 13px; margin: 4px 0 2px; }

.preview-errors { margin: 4px 0 0 16px; font-size: 12px; color: #b45309; }

.preview-errors li { margin-bottom: 2px; }
</style>
