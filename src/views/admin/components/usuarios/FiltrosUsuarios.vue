<script setup>
/**
 * Filtros de la lista de usuarios (búsqueda, rol, año, grado, sección y estado).
 * Solo muestra los controles; Users.vue decide qué hacer cuando cambian.
 * Antes estaban dentro de Users.vue (hallazgo AR-3).
 */
const busqueda = defineModel('busqueda', { type: String, default: '' });
const rol = defineModel('rol', { type: String, default: '' });
const anio = defineModel('anio', { default: '' });
const grado = defineModel('grado', { default: '' });
const seccion = defineModel('seccion', { default: '' });
const estado = defineModel('estado', { type: String, default: '' });

defineProps({
  anios: { type: Array, default: () => [] },
  grados: { type: Array, default: () => [] },
  secciones: { type: Array, default: () => [] }
});
</script>

<template>
<div class="filters">
  <input v-model="busqueda" type="text" placeholder="Buscar por nombre, email o cédula..." />
  <select v-model="rol">
    <option value="">Todos los roles</option>
    <option value="profesor">Profesores</option>
    <option value="estudiante">Estudiantes</option>
  </select>
  <select v-model="anio">
    <option value="">Todos los años</option>
    <option v-for="year in anios" :key="year.id" :value="year.id">
      {{ year.name }}
    </option>
  </select>
  <select v-model="grado">
    <option value="">Todos los grados</option>
    <option v-for="grade in grados" :key="grade.id" :value="grade.id">
      {{ grade.name }}
    </option>
  </select>
  <select v-model="seccion">
    <option value="">Todas las secciones</option>
    <option v-for="section in secciones" :key="section.id" :value="section.id">
      {{ section.name }} ({{ section.schoolYear?.name || 'Sin año' }})
    </option>
  </select>
  <select v-model="estado">
    <option value="">Todos los estados</option>
    <option value="active">Activos</option>
    <option value="inactive">Inactivos</option>
  </select>
</div>
</template>
