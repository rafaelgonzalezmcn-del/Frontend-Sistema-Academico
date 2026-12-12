/**
 * Datos y acciones del aula de un curso (materia + sección).
 *
 * Lo usa AulaCurso.vue, que es la misma pantalla para el profesor y para el
 * estudiante (hallazgo AR-4). Antes cada rol tenía su propia vista
 * (MateriaProfesor.vue y MateriaEstudiante.vue) que cargaba los datos a su
 * manera y por rutas distintas.
 *
 * Todo se pide por el id del curso (hallazgo AR-2):
 *   GET  /cursos/{id}                 datos del curso y si se puede gestionar
 *   GET  /cursos/{id}/modulos         módulos con sus materiales
 *   GET  /cursos/{id}/participantes   profesor y estudiantes de la sección
 *   POST /cursos/{id}/modulos         crear módulo
 */
import { ref, computed } from 'vue';
import { apiNormalized } from '@/services/apiNormalized';

export function useAulaCurso(cursoIdRef) {
  const cursoId = computed(() => Number(cursoIdRef.value) || null);

  const curso = ref(null);           // datos de GET /cursos/{id}
  const modulos = ref([]);
  const tareas = ref({});            // { moduloId: [tareas] }
  const entregasResumen = ref({});   // { tareaId: { total_entregados, total_estudiantes } } (solo profesor)
  const participantes = ref([]);
  const cargando = ref(true);
  const cargandoParticipantes = ref(false);
  const error = ref('');

  // Solo el profesor titular, con el curso abierto, ve los botones de edición
  const puedeGestionar = computed(() => !!curso.value?.puede_gestionar);
  const materiaId = computed(() => curso.value?.materia?.id ?? null);
  const subtitulo = computed(() => {
    const c = curso.value;
    if (!c) return '';
    return [c.grado?.name, c.seccion ? `Sección ${c.seccion.name}` : null].filter(Boolean).join(' - ');
  });

  const mensajeDe = (e, porDefecto) => e?.response?.data?.message || porDefecto;

  // ─── Carga ────────────────────────────────────────────────────────
  // Hallazgo AR-1: GET /cursos/{id}/modulos ya trae cada módulo con sus
  // tareas (y, para el profesor, cuántos entregaron cada una). Antes se hacía
  // una petición por módulo y otra por tarea.
  const aplicarModulos = (lista) => {
    modulos.value = lista;
    const porModulo = {};
    const resumen = {};
    for (const modulo of lista) {
      porModulo[modulo.id] = modulo.tareas || [];
      for (const tarea of porModulo[modulo.id]) {
        if (tarea.resumen_entregas) resumen[tarea.id] = tarea.resumen_entregas;
      }
    }
    tareas.value = porModulo;
    entregasResumen.value = resumen;
  };

  // Vuelve a pedir los módulos con sus tareas (una sola petición), por
  // ejemplo al volver de la pestaña Tareas, donde se pudieron crear o entregar
  const recargarTareas = async () => {
    try {
      const response = await apiNormalized.get(`/cursos/${cursoId.value}/modulos`);
      aplicarModulos(response.data || []);
    } catch {
      // Si falla se conserva lo que ya se mostraba
    }
  };

  const cargar = async () => {
    if (!cursoId.value) return;
    cargando.value = true;
    error.value = '';
    try {
      const [infoCurso, respuestaModulos] = await Promise.all([
        apiNormalized.get(`/cursos/${cursoId.value}`),
        apiNormalized.get(`/cursos/${cursoId.value}/modulos`),
      ]);
      curso.value = infoCurso.data;
      aplicarModulos(respuestaModulos.data || []);
    } catch (e) {
      error.value = mensajeDe(e, 'Error al cargar el curso');
    } finally {
      cargando.value = false;
    }
  };

  const cargarParticipantes = async () => {
    cargandoParticipantes.value = true;
    try {
      const response = await apiNormalized.get(`/cursos/${cursoId.value}/participantes`);
      participantes.value = response.data || [];
    } catch (e) {
      error.value = mensajeDe(e, 'Error al cargar participantes');
    } finally {
      cargandoParticipantes.value = false;
    }
  };

  // ─── Módulos (solo profesor) ─────────────────────────────────────
  const crearModulo = async (nombre, descripcion) => {
    try {
      const response = await apiNormalized.post(`/cursos/${cursoId.value}/modulos`, {
        nombre,
        descripcion: descripcion || null,
      });
      modulos.value.push(response.data);
      tareas.value[response.data.id] = [];
      return true;
    } catch (e) {
      error.value = mensajeDe(e, 'Error al crear el módulo');
      return false;
    }
  };

  const guardarModulo = async (moduloId, nombre, descripcion) => {
    try {
      await apiNormalized.put(`/modulos/${moduloId}`, { nombre, descripcion: descripcion || null });
      const modulo = modulos.value.find(m => m.id === moduloId);
      if (modulo) {
        modulo.nombre = nombre;
        modulo.descripcion = descripcion || null;
      }
      return true;
    } catch (e) {
      error.value = mensajeDe(e, 'Error al actualizar el módulo');
      return false;
    }
  };

  const eliminarModulo = async (moduloId) => {
    try {
      await apiNormalized.delete(`/modulos/${moduloId}`);
      modulos.value = modulos.value.filter(m => m.id !== moduloId);
    } catch (e) {
      error.value = mensajeDe(e, 'Error al eliminar el módulo');
    }
  };

  // ─── Materiales ──────────────────────────────────────────────────
  const subirMaterial = async (moduloId, archivo, nombre, descripcion) => {
    const formData = new FormData();
    formData.append('archivo', archivo);
    formData.append('nombre_personalizado', nombre);
    formData.append('descripcion', descripcion || '');
    try {
      const response = await apiNormalized.post(`/modulos/${moduloId}/materiales`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const modulo = modulos.value.find(m => m.id === moduloId);
      if (modulo) {
        modulo.materiales = [...(modulo.materiales || []), response.data];
      }
      return true;
    } catch (e) {
      error.value = mensajeDe(e, 'Error al subir el archivo');
      return false;
    }
  };

  const eliminarMaterial = async (moduloId, materialId) => {
    try {
      await apiNormalized.delete(`/materiales/${materialId}`);
      const modulo = modulos.value.find(m => m.id === moduloId);
      if (modulo?.materiales) {
        modulo.materiales = modulo.materiales.filter(m => m.id !== materialId);
      }
    } catch (e) {
      error.value = mensajeDe(e, 'Error al eliminar el material');
    }
  };

  /**
   * Enlace temporal (firmado) para abrir un material.
   * Devuelve { url, esPdf } o null si falló.
   */
  const enlaceMaterial = async (material) => {
    try {
      const response = await apiNormalized.get(`/materiales/${material.id}/descargar`);
      const url = response.data?.download_url;
      if (!url) return null;
      // El nombre visible puede no tener extensión (lo elige el profesor):
      // se mira el tipo de archivo y el nombre real guardado
      const esPdf = material.tipo_archivo === 'application/pdf'
        || [response.data.filename, material.ruta, material.nombre_archivo]
          .some(n => (n || '').toLowerCase().endsWith('.pdf'));
      return { url, esPdf };
    } catch {
      error.value = 'Error al cargar el archivo';
      return null;
    }
  };

  return {
    curso, modulos, tareas, entregasResumen, participantes,
    cargando, cargandoParticipantes, error,
    puedeGestionar, materiaId, subtitulo,
    cargar, recargarTareas, cargarParticipantes,
    crearModulo, guardarModulo, eliminarModulo,
    subirMaterial, eliminarMaterial, enlaceMaterial,
  };
}
