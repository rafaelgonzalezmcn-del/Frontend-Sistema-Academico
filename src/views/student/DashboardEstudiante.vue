<template>
  <div class="estudiante-dashboard">
    <!-- Header de Bienvenida -->
    <div class="welcome-section">
      <h1>Bienvenido, {{ userName }}</h1>
      <p class="school-year" v-if="schoolYear">Año lectivo: {{ schoolYear }}</p>
      <p class="school-year" v-if="sectionName">Paralelo: {{ sectionName }}</p>
    </div>

    <!-- Mensaje de Error -->
    <div v-if="error" class="error-message">
      {{ error }}
      <button class="close-error" @click="error = ''">&times;</button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading">
      Cargando información...
    </div>

    <template v-else>
      <!-- Sección de Materias -->
      <section class="subjects-section">
        <h2 class="section-title">Mis Materias</h2>
        
        <div v-if="materias && materias.length > 0" class="subjects-grid">
          <div 
            v-for="materia in materias" 
            :key="materia.id" 
            class="subject-card clickable"
            @click="irAMateria(materia)"
          >
            <span class="subject-icon">📚</span>
            <div class="subject-info">
              <h3 class="subject-name">{{ materia.name }}</h3>
              <div class="subject-sections">
                <span class="section-tag" v-if="materia.section">
                  {{ materia.section.grade }} - {{ materia.section.name }}
                </span>
              </div>
              <p class="subject-teacher" v-if="materia.teacher">
                Profesor: {{ materia.teacher.name }}
              </p>
            </div>
            <span class="card-arrow">→</span>
          </div>
        </div>

        <div v-else class="empty-state">
          <p>No tienes materias asignadas actualmente.</p>
        </div>
      </section>

      <!-- Sección de Horario -->
      <section class="schedule-section">
        <h2 class="section-title">Mi Horario</h2>
        
        <HorarioSemanal v-if="schedule.length > 0" :clases="schedule" />
        
        <div v-else class="empty-state">
          <p>No tienes clases programadas.</p>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import HorarioSemanal from '@/components/HorarioSemanal.vue';
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../../composables/useAuth';
import { apiNormalized } from '../../services/apiNormalized';

const router = useRouter();
const { user } = useAuth();

const loading = ref(true);
const error = ref('');
const materias = ref([]);
const schedule = ref([]); // Array de clases
const schoolYear = ref('');
const sectionName = ref('');


const userName = computed(() => {
  if (user.value) {
    return `${user.value.first_name} ${user.value.last_name}`;
  }
  return 'Estudiante';
});



const fetchMaterias = async () => {
  try {
    // El servicio ahora devuelve respuesta normalizada
    const response = await apiNormalized.get('/my-subjects-student');
    if (response.data) {
      materias.value = response.data;
      // Los metadatos vienen en response.meta
      schoolYear.value = response.meta?.school_year || '';
      sectionName.value = response.meta?.section || '';
    }
  } catch (err) {
    error.value = 'Error al cargar las materias';
  }
};

const fetchSchedule = async () => {
  try {
    // El servicio ahora devuelve respuesta normalizada
    const response = await apiNormalized.get('/my-schedule');
    
    if (response.data) {
      // El backend retorna { Lunes: [], Martes: [], ... }
      // Convertir a array plano
      const data = response.data;
      let scheduleArray = [];
      
      Object.keys(data).forEach(dia => {
        if (data[dia] && Array.isArray(data[dia])) {
          data[dia].forEach(clase => {
            // El backend envía la hora local como "HH:mm"
            // (antes enviaba una fecha ISO en UTC y aquí se mostraba 5 horas más tarde)
            const startTime = clase.start_time ? String(clase.start_time).substring(0, 5) : '';
            const endTime = clase.end_time ? String(clase.end_time).substring(0, 5) : '';
            
            scheduleArray.push({
              day: dia, // Mantener el día como viene del backend
              start_time: startTime,
              end_time: endTime,
              subject: { name: clase.subject },
              section: { name: '' }
            });
          });
        }
      });
      
      schedule.value = scheduleArray;
    }
  } catch (err) {
    // No mostrar error, simplemente no hay horario
  }
};

// Entrar al aula del curso (materia + sección)
const irAMateria = (materia) => {
  if (materia.curso_id) {
    router.push(`/estudiante/curso/${materia.curso_id}`);
    return;
  }
  // Sin id del curso: la ruta anterior lo busca y redirige
  router.push({ name: 'MateriaEstudiante', params: { id: materia.id } });
};

onMounted(async () => {
  try {
    await Promise.all([
      fetchMaterias(),
      fetchSchedule()
    ]);
  } catch (err) {
    error.value = 'Error al cargar los datos';
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
</style>
