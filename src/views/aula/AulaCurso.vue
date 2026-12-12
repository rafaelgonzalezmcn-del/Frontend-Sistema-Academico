<script setup>
/**
 * Aula de un curso (materia + sección), igual para el profesor y el estudiante.
 *
 * Rutas: /profesor/curso/:cursoId y /estudiante/curso/:cursoId
 *
 * Diciembre de 2026 (hallazgos AR-3 y AR-4): reemplaza a MateriaProfesor.vue
 * (1450 líneas) y MateriaEstudiante.vue. Esta vista solo arma la pantalla;
 * los datos y acciones están en el composable useAulaCurso y cada pestaña es
 * un componente. Lo que cambia según el rol:
 *   - el profesor titular, con el curso abierto, puede crear y editar
 *     (puede_gestionar, lo calcula el backend);
 *   - el profesor ve cuántos entregaron cada tarea, el acta y "Cerrar curso";
 *   - el estudiante ve el estado de sus entregas y sus notas.
 */
import { ref, computed, onMounted, nextTick, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth } from '@/composables/useAuth';
import { useAulaCurso } from '@/composables/useAulaCurso';

import CursoSidebar from '@/components/CursoSidebar.vue';
import DescargarActa from '@/components/actas/DescargarActa.vue';
import CloseCourseButton from '@/views/teacher/components/CloseCourseButton.vue';
import ModulosSection from './components/ModulosSection.vue';
import ParticipantesSection from './components/ParticipantesSection.vue';
import ModalSubirMaterial from './components/ModalSubirMaterial.vue';
import NotasSection from '@/views/shared/components/notas/NotasSection.vue';
import TareasSection from '@/views/shared/components/tareas/TareasSection.vue';
import PdfViewerModal from '@/views/shared/components/modals/PdfViewerModal.vue';

import './AulaCurso.css';

const route = useRoute();
const router = useRouter();
const { user } = useAuth();

const esProfesor = computed(() => user.value?.role?.name === 'profesor');
const modo = computed(() => (esProfesor.value ? 'profesor' : 'estudiante'));
const cursoId = computed(() => route.params.cursoId);

const {
  curso, modulos, tareas, entregasResumen, participantes,
  cargando, cargandoParticipantes, error,
  puedeGestionar, materiaId, subtitulo,
  cargar, recargarTareas, cargarParticipantes,
  crearModulo, guardarModulo, eliminarModulo,
  subirMaterial, eliminarMaterial, enlaceMaterial,
} = useAulaCurso(cursoId);

// ─── Pestañas ─────────────────────────────────────────────────────
const PESTANAS = [
  { id: 'curso', texto: '📘 Curso' },
  { id: 'participantes', texto: '👥 Participantes' },
  { id: 'notas', texto: '📝 Notas' },
  { id: 'tareas', texto: '📋 Tareas' },
];
const pestanaActiva = ref('curso');

const cambiarPestana = async (pestana) => {
  pestanaActiva.value = pestana;
  // Al volver a "Curso" se recargan las tareas: pudieron crearse, editarse
  // o entregarse en la pestaña Tareas (que tiene su propia lista)
  if (pestana === 'curso') {
    await recargarTareas();
  }
  if (pestana === 'participantes' && participantes.value.length === 0) {
    await cargarParticipantes();
  }
};

// ─── Módulos y materiales ─────────────────────────────────────────
const alCrearModulo = async (nombre, descripcion, listo) => listo(await crearModulo(nombre, descripcion));
const alGuardarModulo = async (id, nombre, descripcion, listo) => listo(await guardarModulo(id, nombre, descripcion));

const moduloParaSubir = ref(null);
const subiendo = ref(false);
const alSubirMaterial = async (archivo, nombre, descripcion) => {
  subiendo.value = true;
  const ok = await subirMaterial(moduloParaSubir.value, archivo, nombre, descripcion);
  subiendo.value = false;
  if (ok) moduloParaSubir.value = null;
};

// PDF: se ve dentro de la página. Otros formatos (ZIP, Word): se descargan.
const pdfAbierto = ref(null);
const verMaterial = async (material) => {
  const enlace = await enlaceMaterial(material);
  if (!enlace) return;
  if (enlace.esPdf) {
    pdfAbierto.value = { url: enlace.url, titulo: material.nombre_archivo };
  } else {
    window.open(enlace.url, '_blank');
  }
};

const verEntregasTarea = (tareaId) => {
  router.push(`/profesor/curso/${cursoId.value}/tarea/${tareaId}`);
};

// ─── Menú lateral: índice del curso ───────────────────────────────
const modulosSectionRef = ref(null);
const moduloVisible = ref(null);

// Bajar hasta un módulo o una tarea; si se está en otra pestaña, primero se vuelve a "Curso"
const irAContenido = async (tipo, id, moduloId) => {
  if (pestanaActiva.value !== 'curso') {
    await cambiarPestana('curso');
    await nextTick();
  }
  modulosSectionRef.value?.irA(tipo, id, moduloId);
};

const volver = () => router.push(esProfesor.value ? '/profesor' : '/estudiante');

onMounted(cargar);

// Si se cambia de curso sin salir de la pantalla (otro paralelo), se recarga todo
watch(cursoId, () => {
  pestanaActiva.value = 'curso';
  participantes.value = [];
  cargar();
});
</script>

<template>
  <!-- Menú lateral fijo con el índice del curso -->
  <CursoSidebar
    :titulo="curso?.materia?.name || ''"
    :subtitulo="subtitulo"
    :modulos="modulos"
    :tareas="tareas"
    :modulo-visible="moduloVisible"
    @ir-a="irAContenido"
    @volver="volver"
  />

  <div class="materia-profesor aula-curso">
    <div class="page-header">
      <button @click="volver" class="btn-back">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
        Volver
      </button>
      <div class="header-info">
        <h1>{{ curso?.materia?.name || 'Cargando...' }}</h1>
        <p class="subtitle">
          {{ subtitulo }}<template v-if="esProfesor">{{ subtitulo ? ' • ' : '' }}Gestión de módulos y materiales</template>
        </p>
      </div>
      <!-- Acta y cierre: solo el profesor -->
      <div v-if="esProfesor && curso" class="header-actions">
        <!-- :key: al pasar a otro curso sin salir de la pantalla, se vuelve a consultar su estado -->
        <DescargarActa :key="'acta-' + curso.id" :curso-id="curso.id" />
        <CloseCourseButton :key="'cierre-' + curso.id" :curso-id="curso.id" @closed="cargar" />
      </div>
    </div>

    <div v-if="error" class="error-message">
      {{ error }}
      <button @click="error = ''" class="close-error">✕</button>
    </div>

    <div v-if="cargando && !curso" class="loading">Cargando...</div>

    <template v-else-if="curso">
      <div class="tabs-container">
        <button
          v-for="pestana in PESTANAS"
          :key="pestana.id"
          class="tab-button"
          :class="{ active: pestanaActiva === pestana.id }"
          @click="cambiarPestana(pestana.id)"
        >
          {{ pestana.texto }}
        </button>
      </div>

      <ModulosSection
        v-if="pestanaActiva === 'curso'"
        ref="modulosSectionRef"
        :modulos="modulos"
        :tareas="tareas"
        :entregas-resumen="entregasResumen"
        :puede-gestionar="puedeGestionar"
        :modo="modo"
        @modulo-visible="moduloVisible = $event"
        @ver-entregas="verEntregasTarea"
        @crear-modulo="alCrearModulo"
        @guardar-modulo="alGuardarModulo"
        @eliminar-modulo="eliminarModulo"
        @ver-material="verMaterial"
        @eliminar-material="eliminarMaterial"
        @subir-material="moduloParaSubir = $event"
      />

      <ParticipantesSection
        v-if="pestanaActiva === 'participantes'"
        :participantes="participantes"
        :loading-participantes="cargandoParticipantes"
        :current-user-id="user?.id"
      />

      <NotasSection
        v-if="pestanaActiva === 'notas'"
        :modulos="modulos"
        :materia-id="materiaId"
        :mode="modo"
        :estudiante-id="esProfesor ? null : user?.id"
      />

      <TareasSection
        v-if="pestanaActiva === 'tareas'"
        :modulos="modulos"
        :materia-id="materiaId"
        :mode="modo"
      />
    </template>

    <PdfViewerModal
      v-if="pdfAbierto"
      :show="!!pdfAbierto"
      :pdf-url="pdfAbierto.url"
      :title="pdfAbierto.titulo"
      @close="pdfAbierto = null"
    />

    <ModalSubirMaterial
      v-if="moduloParaSubir"
      :subiendo="subiendo"
      @cerrar="moduloParaSubir = null"
      @subir="alSubirMaterial"
    />
  </div>
</template>
