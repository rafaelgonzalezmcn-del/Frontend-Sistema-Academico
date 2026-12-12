<script setup>
/**
 * Ventana para subir un material a un módulo (PDF, ZIP o Word de hasta 8 MB).
 * Antes este formulario estaba dentro de MateriaProfesor.vue.
 */
import { ref } from 'vue';

const props = defineProps({
  subiendo: { type: Boolean, default: false }
});

const emit = defineEmits(['cerrar', 'subir']); // subir(archivo, nombre, descripcion)

const EXTENSIONES = ['.pdf', '.zip', '.doc', '.docx'];
const TAMANO_MAXIMO = 8 * 1024 * 1024;

const nombre = ref('');
const descripcion = ref('');
const archivo = ref(null);

const elegirArchivo = (evento) => {
  const elegido = evento.target.files[0];
  archivo.value = null;
  if (!elegido) return;

  const extension = elegido.name.toLowerCase().substring(elegido.name.lastIndexOf('.'));
  if (!EXTENSIONES.includes(extension)) {
    alert('Solo se permiten archivos PDF, ZIP o Word');
    evento.target.value = '';
    return;
  }
  if (elegido.size > TAMANO_MAXIMO) {
    alert('El archivo no puede superar 8MB');
    evento.target.value = '';
    return;
  }

  archivo.value = elegido;
  // Se propone como nombre el del archivo, sin la extensión
  if (!nombre.value) {
    nombre.value = elegido.name.substring(0, elegido.name.lastIndexOf('.'));
  }
};

const subir = () => {
  if (!archivo.value || !nombre.value.trim()) {
    alert('Selecciona un archivo y escribe un nombre');
    return;
  }
  emit('subir', archivo.value, nombre.value.trim(), descripcion.value.trim());
};
</script>

<template>
  <div class="upload-form-overlay" @click.self="emit('cerrar')">
    <div class="upload-form-modal">
      <div class="upload-form-header">
        <h3>Subir Archivo</h3>
        <button class="upload-form-close" @click="emit('cerrar')">✕</button>
      </div>
      <div class="upload-form-body">
        <div class="form-group">
          <label>Nombre del archivo *</label>
          <input v-model="nombre" type="text" placeholder="Ej: Tema 1 - Introducción" class="form-input" />
        </div>
        <div class="form-group">
          <label>Descripción (opcional)</label>
          <textarea
            v-model="descripcion"
            placeholder="Breve descripción del contenido..."
            class="form-textarea"
            rows="3"
          ></textarea>
        </div>
        <div class="form-group">
          <label>Seleccionar archivo *</label>
          <input type="file" accept=".pdf,.zip,.doc,.docx" @change="elegirArchivo" class="form-input" />
        </div>
        <div v-if="archivo" class="file-selected">
          <span class="file-icon">📄</span>
          <span class="file-name">{{ archivo.name }}</span>
          <span class="file-size">({{ Math.round(archivo.size / 1024) }} KB)</span>
        </div>
        <div v-else class="no-file">Selecciona un archivo usando el botón</div>
      </div>
      <div class="upload-form-footer">
        <button @click="emit('cerrar')" class="btn-cancel">Cancelar</button>
        <button @click="subir" class="btn-submit" :disabled="!archivo || !nombre.trim() || props.subiendo">
          {{ props.subiendo ? 'Subiendo...' : 'Subir Archivo' }}
        </button>
      </div>
    </div>
  </div>
</template>
