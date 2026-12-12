import { ref, computed, watch } from 'vue';
import { api } from '@/services/apiNormalized';
import { getData, getListData } from '@/utils/responseHelper';
import { useEntregas } from '@/composables/useEntregas';
import { useParciales } from '@/composables/useParciales';
import { toast } from '@/services/ToastService';

export function useTareas(modulos) {
  const { entregasResumen, fetchEntregasResumen, fetchAllEntregasResumen } = useEntregas();
  
  const tareas = ref({});
  const loadingTareas = ref(false);
  const showAddTarea = ref(false);
  const editingTareaId = ref(null);
  const editingTareaData = ref({});
  const editingTareaArchivo = ref(null);

  // Datos para formularios
  const newTareaModuloId = ref(null);
  const newTareaTitulo = ref('');
  const newTareaDescripcion = ref('');
  const newTareaFechaLimite = ref('');
  const newTareaPuntajeMaximo = ref(100);
  // Por defecto no se aceptan entregas después de la fecha límite
  const newTareaPermiteTardia = ref(false);
  const newTareaArchivo = ref(null);
  const newTareaParcialId = ref(null);
  const newTareaParametroId = ref(null);

  const savingTarea = ref(false);

  // Parámetros para edición
  const parametrosEdicion = ref([]);

  // Computed
  const todasLasTareas = computed(() => {
    return Object.values(tareas.value).flat();
  });

  const tareasPorModulo = computed(() => {
    return tareas.value;
  });

  // Métodos
  const fetchTareas = async (moduloId) => {
    try {
      const response = await api.get(`/modulos/${moduloId}/tareas`, { silencioso: true });
      // Compatible con ambos formatos (antiguo y nuevo)
      tareas.value[moduloId] = getListData(response);
    } catch (e) {
      // FASE 1.1: Notificar error al usuario en lugar de solo console.error
      toast.showFromError(e);
    }
  };

  /**
   * Carga las tareas de todos los módulos.
   * Hallazgo AR-1: si los módulos pertenecen a un curso, se piden todos con
   * sus tareas en UNA petición (GET /cursos/{id}/modulos), que ya trae la
   * entrega del estudiante o el resumen de entregas del profesor. Antes se
   * hacía una petición por módulo y otra por cada tarea.
   */
  const fetchAllTareas = async () => {
    if (!modulos.value || modulos.value.length === 0) return;
    loadingTareas.value = true;
    try {
      const cursoId = modulos.value[0]?.curso_id;
      if (cursoId) {
        const response = await api.get(`/cursos/${cursoId}/modulos`, { silencioso: true });
        const nuevas = {};
        for (const modulo of getListData(response)) {
          nuevas[modulo.id] = (modulo.tareas || []).map(tarea => ({
            ...tarea,
            resumen: tarea.resumen_entregas || null,
          }));
        }
        tareas.value = nuevas;
        return;
      }

      // Módulos sin curso (no debería pasar): forma anterior, por módulo y por tarea
      for (const modulo of modulos.value) {
        await fetchTareas(modulo.id);
      }
      const resultados = await fetchAllEntregasResumen(tareas.value);
      for (const [tareaId, data] of Object.entries(resultados)) {
        for (const moduloId in tareas.value) {
          const tarea = tareas.value[moduloId].find(t => t.id === Number(tareaId));
          if (tarea) {
            if (data.mi_entrega) tarea.mi_entrega = data.mi_entrega;
            if (data.ha_entregado !== undefined) tarea.ha_entregado = data.ha_entregado;
            if (data.resumen) tarea.resumen = data.resumen;
            break;
          }
        }
      }
    } catch (e) {
      toast.showFromError(e);
    } finally {
      loadingTareas.value = false;
    }
  };

  const createTarea = async () => {
    if (!newTareaTitulo.value.trim() || !newTareaFechaLimite.value) return null;
    
    try {
      savingTarea.value = true;
      const formData = new FormData();
      formData.append('titulo', newTareaTitulo.value);
      formData.append('descripcion', newTareaDescripcion.value || '');
      formData.append('fecha_limite', newTareaFechaLimite.value);
      formData.append('modulo_id', newTareaModuloId.value);
      formData.append('puntaje_maximo', newTareaPuntajeMaximo.value);
      formData.append('permite_entrega_tardia', newTareaPermiteTardia.value ? '1' : '0');
      if (newTareaParcialId.value) formData.append('parcial_id', newTareaParcialId.value);
      if (newTareaParametroId.value) formData.append('parametro_id', newTareaParametroId.value);
      
      console.log('useTareas createTarea - Archivo:', newTareaArchivo.value);
      console.log('useTareas createTarea - Es archivo?', newTareaArchivo.value instanceof File);
      
      if (newTareaArchivo.value) {
        formData.append('archivo', newTareaArchivo.value);
        console.log('useTareas createTarea - Archivo agregado al formData');
      }

      console.log('useTareas createTarea - Enviando POST a /tareas');
      const response = await api.post('/tareas', formData, { silencioso: true });
      console.log('useTareas createTarea - Respuesta:', response);
      
      if (!tareas.value[newTareaModuloId.value]) {
        tareas.value[newTareaModuloId.value] = [];
      }
      // Compatible con ambos formatos
      const newTarea = getData(response);
      tareas.value[newTareaModuloId.value].push(newTarea);

      resetNewTareaForm();
      return newTarea;
    } catch (e) {
      // FASE 1.1: Notificar error al usuario (se relanza para que el componente maneje)
      console.error('useTareas createTarea - Error:', e.response?.data || e.message);
      toast.showFromError(e);
      throw e;
    } finally {
      savingTarea.value = false;
    }
  };

  const updateTarea = async (tareaId, data) => {
    try {
      savingTarea.value = true;
      const formData = new FormData();
      formData.append('titulo', data.titulo);
      formData.append('descripcion', data.descripcion || '');
      formData.append('fecha_limite', data.fecha_limite);
      formData.append('puntaje_maximo', Number(data.puntaje_maximo) || 100);
      formData.append('permite_entrega_tardia', data.permite_entrega_tardia ? '1' : '0');
      formData.append('modulo_id', Number(data.moduloId));
      
      if (data.parcial_id && data.parcial_id > 0) {
        formData.append('parcial_id', Number(data.parcial_id));
      }
      if (data.parametro_id && data.parametro_id > 0) {
        formData.append('parametro_id', Number(data.parametro_id));
      }
      if (editingTareaArchivo.value) {
        formData.append('archivo', editingTareaArchivo.value);
      }

      const response = await api.put(`/tareas/${tareaId}`, formData, { silencioso: true });
      const moduloId = data.moduloId;
      const index = tareas.value[moduloId].findIndex(t => t.id === tareaId);
      const updatedTarea = getData(response);
      if (index !== -1) {
        tareas.value[moduloId][index] = updatedTarea;
      }
      return updatedTarea;
    } catch (e) {
      // FASE 1.1: Notificar error al usuario
      toast.showFromError(e);
      throw e;
    } finally {
      savingTarea.value = false;
    }
  };

  const deleteTarea = async (tareaId, moduloId) => {
    try {
      await api.delete(`/tareas/${tareaId}`, { silencioso: true });
      tareas.value[moduloId] = tareas.value[moduloId].filter(t => t.id !== tareaId);
    } catch (e) {
      // FASE 1.1: Notificar error al usuario
      toast.showFromError(e);
      throw e;
    }
  };

  const startEditTarea = async (tarea, moduloId) => {
    editingTareaId.value = tarea.id;
    
    let fechaFormateada = '';
    if (tarea.fecha_limite) {
      const fecha = new Date(tarea.fecha_limite);
      fechaFormateada = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}T${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
    }
    
    editingTareaData.value = {
      titulo: tarea.titulo,
      descripcion: tarea.descripcion || '',
      fecha_limite: fechaFormateada,
      puntaje_maximo: tarea.puntaje_maximo || 100,
      permite_entrega_tardia: !!tarea.permite_entrega_tardia,
      moduloId: moduloId,
      parcial_id: tarea.parcial_id && tarea.parcial_id > 0 ? Number(tarea.parcial_id) : null,
      parametro_id: tarea.parametro_id && tarea.parametro_id > 0 ? Number(tarea.parametro_id) : null
    };
    
    // Cargar parámetros para edición si hay parcial
    if (tarea.parcial_id) {
      try {
        const response = await api.get(`/parciales/${tarea.parcial_id}/parametros`, { silencioso: true });
        parametrosEdicion.value = getListData(response);
      } catch (e) {
        // FASE 1.1: Notificar error al usuario
        toast.showFromError(e);
        parametrosEdicion.value = [];
      }
    } else {
      parametrosEdicion.value = [];
    }
  };

  const cancelEditTarea = () => {
    editingTareaId.value = null;
    editingTareaData.value = {};
    editingTareaArchivo.value = null;
    parametrosEdicion.value = [];
  };

  const resetNewTareaForm = () => {
    newTareaTitulo.value = '';
    newTareaDescripcion.value = '';
    newTareaFechaLimite.value = '';
    newTareaPuntajeMaximo.value = 100;
    newTareaPermiteTardia.value = false;
    newTareaArchivo.value = null;
    newTareaModuloId.value = null;
    newTareaParcialId.value = null;
    newTareaParametroId.value = null;
    showAddTarea.value = false;
  };

  const handleTareaFileSelect = (file) => {
    newTareaArchivo.value = file;
  };

  const handleEditTareaFileSelect = (file) => {
    editingTareaArchivo.value = file;
  };

  const notaMaximaSugerida = computed(() => {
    if (!newTareaParametroId.value) return null;
    const { parametros } = useParciales();
    const param = parametros.value.find(p => p.id === newTareaParametroId.value);
    return param?.nota_maxima_default || null;
  });

  return {
    tareas,
    loadingTareas,
    showAddTarea,
    editingTareaId,
    editingTareaData,
    newTareaModuloId,
    newTareaTitulo,
    newTareaDescripcion,
    newTareaFechaLimite,
    newTareaPuntajeMaximo,
    newTareaPermiteTardia,
    newTareaArchivo,
    newTareaParcialId,
    newTareaParametroId,
    parametrosEdicion,
    savingTarea,
    todasLasTareas,
    tareasPorModulo,
    fetchTareas,
    fetchAllTareas,
    createTarea,
    updateTarea,
    deleteTarea,
    startEditTarea,
    cancelEditTarea,
    resetNewTareaForm,
    handleTareaFileSelect,
    handleEditTareaFileSelect,
    notaMaximaSugerida
  };
}
