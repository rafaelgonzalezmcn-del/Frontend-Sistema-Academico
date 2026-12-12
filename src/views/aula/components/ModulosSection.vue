<template>
  <section class="modules-section">
    <div class="modules-grid">
      <div
        v-for="modulo in modulos"
        :key="modulo.id"
        class="module-card"
        :class="{ resaltado: resaltadoId === 'modulo-' + modulo.id }"
        :id="'modulo-' + modulo.id"
        :data-modulo-id="modulo.id"
        tabindex="-1"
      >
        <!-- Encabezado del módulo -->
        <div class="module-header">
          <!-- Modo edición -->
          <div v-if="editandoId === modulo.id" class="edit-mode">
            <div class="edit-fields">
              <input
                v-model="editNombre"
                type="text"
                class="edit-input"
                placeholder="Nombre del módulo"
                @keyup.enter="guardarEdicion(modulo.id)"
                @keyup.escape="cancelarEdicion"
                autofocus
              />
              <input
                v-model="editDescripcion"
                type="text"
                class="edit-input"
                placeholder="Descripción (opcional)"
                @keyup.enter="guardarEdicion(modulo.id)"
              />
            </div>
            <div class="edit-actions">
              <button @click="guardarEdicion(modulo.id)" class="btn-icon save" :disabled="guardandoEdicion">✓</button>
              <button @click="cancelarEdicion" class="btn-icon cancel">✕</button>
            </div>
          </div>

          <!-- Modo visualización -->
          <div v-else class="view-mode">
            <button class="toggle-btn" @click="toggleModulo(modulo.id)">
              <span class="toggle-arrow" :class="{ collapsed: modulosColapsados[modulo.id] }">▼</span>
            </button>
            <div class="module-title-section">
              <h3 class="module-title">
                📦 {{ modulo.nombre }}
                <span class="material-count">
                  ({{ modulo.materiales?.length || 0 }} archivos, {{ tareas[modulo.id]?.length || 0 }} tareas)
                </span>
              </h3>
              <p v-if="modulo.descripcion" class="module-description">{{ modulo.descripcion }}</p>
            </div>
            <div v-if="puedeGestionar" class="module-actions">
              <button @click="empezarEdicion(modulo)" class="btn-icon edit" title="Editar">✏️</button>
              <button @click="eliminarModulo(modulo.id)" class="btn-icon delete" title="Eliminar">🗑️</button>
            </div>
          </div>
        </div>

        <!-- Contenido (se puede contraer) -->
        <div :class="['module-content', { 'content-collapsed': modulosColapsados[modulo.id] }]">
          <div class="materials-list">
            <div v-for="material in modulo.materiales" :key="material.id" class="material-item">
              <div class="material-info" @click="$emit('ver-material', material)">
                <div class="material-main">
                  <span class="material-icon">📄</span>
                  <span class="material-name">{{ material.nombre_archivo }}</span>
                  <span class="material-size">({{ formatFileSize(material.tamano) }})</span>
                </div>
                <div v-if="material.descripcion" class="material-descripcion">{{ material.descripcion }}</div>
              </div>
              <button
                v-if="puedeGestionar"
                @click.stop="eliminarMaterial(modulo.id, material.id)"
                class="btn-icon delete-material"
                title="Eliminar"
              >✕</button>
            </div>

            <div v-if="!modulo.materiales?.length" class="no-materials">
              {{ modo === 'estudiante' ? 'No hay materiales disponibles' : 'No hay materiales' }}
            </div>
          </div>

          <!-- Tareas del módulo -->
          <div class="tareas-modulo">
            <p class="tareas-modulo-titulo">Tareas</p>
            <ul v-if="tareas[modulo.id]?.length" class="tareas-modulo-lista">
              <li v-for="tarea in tareas[modulo.id]" :key="tarea.id">
                <!-- Profesor: estado de la tarea y cuántos entregaron; abre las entregas -->
                <button
                  v-if="modo === 'profesor'"
                  :id="'tarea-' + tarea.id"
                  type="button"
                  class="tarea-item"
                  :class="{ resaltado: resaltadoId === 'tarea-' + tarea.id }"
                  :title="`Ver entregas de ${tarea.titulo}`"
                  @click="$emit('ver-entregas', tarea.id)"
                >
                  <span class="tarea-icono" aria-hidden="true">📝</span>
                  <span class="tarea-texto">
                    <span class="tarea-titulo">{{ tarea.titulo }}</span>
                    <span class="tarea-fecha">Entrega: {{ formatearFechaLimite(tarea.fecha_limite) }}</span>
                  </span>
                  <span v-if="entregasResumen[tarea.id]" class="tarea-entregas">
                    {{ entregasResumen[tarea.id].total_entregados }}/{{ entregasResumen[tarea.id].total_estudiantes }} entregas
                  </span>
                  <span class="tarea-estado" :class="tarea.estado === 'vencida' ? (tarea.permite_entrega_tardia ? 'tardia' : 'vencida') : 'pendiente'">
                    {{ tarea.estado === 'vencida' ? (tarea.permite_entrega_tardia ? 'Vencida · acepta tardías' : 'Vencida') : 'Abierta' }}
                  </span>
                </button>

                <!-- Estudiante: estado de SU entrega (se entrega en la pestaña Tareas) -->
                <div
                  v-else
                  :id="'tarea-' + tarea.id"
                  class="tarea-item tarea-item-estudiante"
                  :class="{ resaltado: resaltadoId === 'tarea-' + tarea.id }"
                  tabindex="-1"
                >
                  <span class="tarea-icono" aria-hidden="true">📝</span>
                  <span class="tarea-texto">
                    <span class="tarea-titulo">{{ tarea.titulo }}</span>
                    <span class="tarea-fecha">Límite: {{ formatearFechaLimite(tarea.fecha_limite) }}</span>
                  </span>
                  <span class="tarea-badges">
                    <span v-if="tarea.ha_entregado && tarea.mi_entrega?.nota" class="tarea-nota">Calificación: {{ tarea.mi_entrega.nota }}/{{ tarea.puntaje_maximo }}</span>
                    <span v-if="tarea.ha_entregado && tarea.mi_entrega?.minutos_retraso > 0" class="badge badge-tardia">⏰ Entregada con {{ formatearRetraso(tarea.mi_entrega.minutos_retraso) }} de retraso</span>
                    <span v-else-if="tarea.ha_entregado && !tarea.mi_entrega?.nota" class="badge badge-success">✓ Entregado</span>
                    <span v-else-if="!tarea.ha_entregado && tarea.estado === 'vencida' && tarea.permite_entrega_tardia" class="badge badge-tardia">🟠 Vencida · aún puedes entregar con retraso</span>
                    <span v-else-if="!tarea.ha_entregado && tarea.estado === 'vencida'" class="badge badge-vencida">⛔ Vencida · ya no se aceptan entregas</span>
                    <span v-else-if="!tarea.ha_entregado" class="badge badge-warning">⏳ Pendiente</span>
                  </span>
                </div>
              </li>
            </ul>
            <p v-else class="no-materials">
              {{ puedeGestionar ? 'No hay tareas en este módulo. Créalas en la pestaña Tareas eligiendo este módulo.' : 'No hay tareas en este módulo.' }}
            </p>
          </div>

          <!-- Subir archivo -->
          <div v-if="puedeGestionar" class="upload-section">
            <button @click="$emit('subir-material', modulo.id)" class="btn-upload">
              📎 Subir archivo (PDF, ZIP, Word)
            </button>
          </div>
        </div>
      </div>

      <div v-if="!modulos.length && !puedeGestionar" class="empty-state">
        <p>No hay módulos disponibles para esta materia.</p>
      </div>

      <template v-if="puedeGestionar">
        <!-- Tarjeta: agregar módulo -->
        <div v-if="!mostrarFormNuevo" class="module-card add-card" @click="mostrarFormNuevo = true">
          <div class="add-content">
            <span class="add-icon">+</span>
            <span class="add-text">Agregar nuevo módulo</span>
          </div>
        </div>

        <!-- Tarjeta: formulario para agregar -->
        <div v-else class="module-card add-form-card">
          <div class="add-form">
            <input
              v-model="nuevoNombre"
              type="text"
              placeholder="Nombre del nuevo módulo *"
              class="add-input"
              @keyup.enter="crearModulo"
              autofocus
            />
            <textarea
              v-model="nuevaDescripcion"
              placeholder="Descripción del módulo (opcional)"
              class="add-textarea"
              rows="2"
            ></textarea>
            <div class="add-actions">
              <button @click="crearModulo" class="btn-primary btn-sm" :disabled="guardandoNuevo || !nuevoNombre.trim()">
                {{ guardandoNuevo ? 'Guardando...' : 'Crear' }}
              </button>
              <button @click="mostrarFormNuevo = false" class="btn-secondary btn-sm">Cancelar</button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup>
/**
 * Módulos del curso: materiales y tareas de cada uno.
 *
 * Lo usan el profesor y el estudiante (aula única, hallazgo AR-4):
 * - puedeGestionar: muestra crear, editar y borrar módulos y subir o borrar
 *   materiales (solo el profesor titular con el curso abierto).
 * - modo 'profesor': cada tarea muestra cuántos entregaron y abre sus entregas.
 * - modo 'estudiante': cada tarea muestra el estado de SU entrega.
 */
import { ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue';
import { formatFileSize, formatearRetraso } from '@/utils/formatters';

const props = defineProps({
  modulos: { type: Array, default: () => [] },
  // Tareas de cada módulo: { moduloId: [tareas] }
  tareas: { type: Object, default: () => ({}) },
  // Resumen de entregas por tarea (modo profesor): { tareaId: { total_entregados, total_estudiantes } }
  entregasResumen: { type: Object, default: () => ({}) },
  puedeGestionar: { type: Boolean, default: false },
  modo: {
    type: String,
    default: 'profesor',
    validator: (v) => ['profesor', 'estudiante'].includes(v)
  }
});

const emit = defineEmits([
  'ver-entregas',
  'modulo-visible',
  'crear-modulo',      // (nombre, descripcion, listo)
  'guardar-modulo',    // (moduloId, nombre, descripcion, listo)
  'eliminar-modulo',   // (moduloId)
  'ver-material',      // (material)
  'eliminar-material', // (moduloId, materialId)
  'subir-material'     // (moduloId)
]);

// ─── Módulos contraídos ───────────────────────────────────────────
const modulosColapsados = ref({});
const toggleModulo = (moduloId) => {
  modulosColapsados.value[moduloId] = !modulosColapsados.value[moduloId];
};

// ─── Agregar módulo ───────────────────────────────────────────────
const mostrarFormNuevo = ref(false);
const nuevoNombre = ref('');
const nuevaDescripcion = ref('');
const guardandoNuevo = ref(false);

const crearModulo = () => {
  if (!nuevoNombre.value.trim() || guardandoNuevo.value) return;
  guardandoNuevo.value = true;
  // El aula avisa con "listo(ok)" cuando terminó de guardar
  emit('crear-modulo', nuevoNombre.value.trim(), nuevaDescripcion.value.trim(), (ok) => {
    guardandoNuevo.value = false;
    if (ok) {
      nuevoNombre.value = '';
      nuevaDescripcion.value = '';
      mostrarFormNuevo.value = false;
    }
  });
};

// ─── Editar módulo ────────────────────────────────────────────────
const editandoId = ref(null);
const editNombre = ref('');
const editDescripcion = ref('');
const guardandoEdicion = ref(false);

const empezarEdicion = (modulo) => {
  editandoId.value = modulo.id;
  editNombre.value = modulo.nombre;
  editDescripcion.value = modulo.descripcion || '';
};

const cancelarEdicion = () => {
  editandoId.value = null;
};

const guardarEdicion = (moduloId) => {
  if (!editNombre.value.trim() || guardandoEdicion.value) return;
  guardandoEdicion.value = true;
  emit('guardar-modulo', moduloId, editNombre.value.trim(), editDescripcion.value.trim(), (ok) => {
    guardandoEdicion.value = false;
    if (ok) editandoId.value = null;
  });
};

const eliminarModulo = (moduloId) => {
  if (confirm('¿Estás seguro de eliminar este módulo? Se eliminarán todos los materiales.')) {
    emit('eliminar-modulo', moduloId);
  }
};

const eliminarMaterial = (moduloId, materialId) => {
  if (confirm('¿Eliminar este material?')) {
    emit('eliminar-material', moduloId, materialId);
  }
};

// Fecha límite legible, por ejemplo "12 nov 2026, 23:59"
const formatearFechaLimite = (fecha) => {
  if (!fecha) return 'Sin fecha límite';
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return fecha;
  return d.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
};

// ─── Navegación desde el índice del curso (menú lateral) ──────────
// El aula llama a irA() cuando se hace clic en el menú lateral; este
// componente avisa qué módulo está en pantalla para resaltarlo allí.

const moduloVisible = ref(null);       // módulo que se está viendo (se resalta en el índice)
const resaltadoId = ref(null);         // elemento al que se acaba de saltar (se resalta un momento)
let temporizadorResaltado = null;

const movimientoReducido = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const irA = async (tipo, id, moduloId) => {
  // Si el módulo está contraído, se abre primero para que se vea la tarea
  if (modulosColapsados.value[moduloId]) {
    toggleModulo(moduloId);
    await nextTick();
  }

  const elementoId = `${tipo}-${id}`;
  const elemento = document.getElementById(elementoId);
  if (!elemento) return;

  elemento.scrollIntoView({ behavior: movimientoReducido() ? 'auto' : 'smooth', block: 'start' });
  moduloVisible.value = Number(moduloId); // se marca de inmediato en el índice
  elemento.focus({ preventScroll: true }); // para teclado y lectores de pantalla

  resaltadoId.value = elementoId;
  clearTimeout(temporizadorResaltado);
  temporizadorResaltado = setTimeout(() => { resaltadoId.value = null; }, 1600);
};

// Resalta en el índice el módulo que está en pantalla.
// Se calcula en cada desplazamiento: el módulo activo es el último cuyo
// inicio ya pasó por debajo de la barra superior. Al llegar al final de
// la página se marca el último módulo (aunque su inicio no haya subido).
const MARGEN_SUPERIOR = 120; // alto de la barra superior + un poco de aire
let cuadroPendiente = null;

const calcularModuloVisible = () => {
  cuadroPendiente = null;
  const tarjetas = props.modulos
    .map(m => document.getElementById(`modulo-${m.id}`))
    .filter(Boolean);
  if (!tarjetas.length) {
    moduloVisible.value = null;
    return;
  }

  const alFinal = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (alFinal) {
    moduloVisible.value = Number(tarjetas[tarjetas.length - 1].dataset.moduloId);
    return;
  }

  let activa = tarjetas[0];
  for (const tarjeta of tarjetas) {
    if (tarjeta.getBoundingClientRect().top <= MARGEN_SUPERIOR) {
      activa = tarjeta;
    } else {
      break;
    }
  }
  moduloVisible.value = Number(activa.dataset.moduloId);
};

// Como mucho un cálculo por cuadro de animación (el desplazamiento dispara muchos eventos)
const alDesplazar = () => {
  if (cuadroPendiente === null) {
    cuadroPendiente = requestAnimationFrame(calcularModuloVisible);
  }
};

const observarModulos = async () => {
  await nextTick();
  calcularModuloVisible();
};

onMounted(() => {
  window.addEventListener('scroll', alDesplazar, { passive: true });
  window.addEventListener('resize', alDesplazar, { passive: true });
  observarModulos();
});

// Si cambian los módulos (se crea, borra o contrae uno) se recalcula
watch(() => props.modulos.map(m => m.id).join(','), observarModulos);
watch(() => JSON.stringify(modulosColapsados.value), observarModulos);

onBeforeUnmount(() => {
  window.removeEventListener('scroll', alDesplazar);
  window.removeEventListener('resize', alDesplazar);
  if (cuadroPendiente !== null) cancelAnimationFrame(cuadroPendiente);
  clearTimeout(temporizadorResaltado);
});

watch(moduloVisible, (id) => emit('modulo-visible', id));

defineExpose({ irA });
</script>

<style scoped>
/* Animación para collapse - usa estilos de global.css */
.module-content {
  overflow: hidden;
  max-height: 2000px;
  opacity: 1;
  transition: all 0.3s ease;
}

.module-content.content-collapsed {
  max-height: 0;
  opacity: 0;
}

/* ── Tareas del módulo ───────────────────────────────── */
.tareas-modulo {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--gris-200);
}

.tareas-modulo-titulo {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--gris-500);
}

.tareas-modulo-lista {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tarea-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--gris-200);
  border-radius: 8px;
  background: #ffffff;
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.tarea-item:hover {
  background: var(--gris-50);
  border-color: var(--gris-300);
}

.tarea-item:focus-visible {
  outline: 2px solid #047857;
  outline-offset: 2px;
}

.tarea-icono {
  font-size: 18px;
}

.tarea-texto {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.tarea-titulo {
  font-weight: 600;
  color: var(--gris-900);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tarea-fecha {
  font-size: 12px;
  color: var(--gris-600);
}

.tarea-entregas {
  font-size: 12px;
  color: var(--gris-700);
  white-space: nowrap;
}

.tarea-estado {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.tarea-estado.pendiente {
  background: #ecfdf5;
  color: #065f46;
}

.tarea-estado.vencida {
  background: var(--rojo-claro);
  color: #991b1b;
}

.tarea-estado.tardia {
  background: #fff4e5;
  color: #b45309;
}

@media (max-width: 600px) {
  .tarea-entregas {
    display: none;
  }
}

/* Que el destino no quede tapado por la barra superior fija */
.module-card,
.tarea-item {
  scroll-margin-top: calc(var(--navbar-alto, 62px) + 16px);
}

.module-card:focus {
  outline: none;
}

/* Resaltado breve del lugar al que se saltó */
.module-card.resaltado,
.tarea-item.resaltado {
  box-shadow: 0 0 0 3px #6ee7b7;
  transition: box-shadow 0.2s;
}


/* ── Tareas vistas por el estudiante: estado de su entrega ── */
.tarea-item-estudiante {
  cursor: default;
  flex-wrap: wrap;
}

.tarea-item-estudiante:hover {
  background: #ffffff;
  border-color: var(--gris-200);
}

.tarea-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
}

.tarea-nota {
  font-weight: 600;
  color: var(--verde-oscuro);
  background: var(--verde-suave);
  padding: 4px 8px;
  border-radius: 4px;
}

.badge {
  padding: 4px 8px;
  border-radius: 4px;
  font-weight: 500;
}

.badge-success {
  background: var(--verde-suave);
  color: var(--verde-oscuro);
}

.badge-warning {
  background: var(--ambar-suave);
  color: var(--ambar-oscuro);
}

.badge-tardia {
  background: #fff4e5;
  color: #b45309;
}

.badge-vencida {
  background: #fdecea;
  color: #9b1c1c;
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  background: #f8fafc;
  border-radius: 12px;
  color: #94a3b8;
}
</style>
