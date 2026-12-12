<script setup>
import HorarioSemanal from '@/components/HorarioSemanal.vue';
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../../composables/useAuth';
import { apiNormalized } from '../../services/apiNormalized';

const router = useRouter();
const { user, fetchUser } = useAuth();

// Estado
const loading = ref(true);
const error = ref('');
const dashboardData = ref(null);
const coursesData = ref([]);

// Cargar datos del dashboard
const fetchDashboard = async () => {
  loading.value = true;
  error.value = '';
  
  try {
    const [dashboardRes, coursesRes] = await Promise.all([
      apiNormalized.get('/teacher/dashboard'),
      apiNormalized.get('/teacher/courses/stats')
    ]);
    
    dashboardData.value = dashboardRes.data?.summary || null;
    coursesData.value = coursesRes.data?.courses || [];
  } catch (e) {
    console.error('Error fetching dashboard:', e);
    error.value = 'Error al cargar las estadísticas del dashboard';
  } finally {
    loading.value = false;
  }
};

// Obtener clase para estado del curso
const getStatusClass = (status, approvedPct, failedPct) => {
  if (status === 'cerrado') return 'status-closed';
  if (approvedPct > 0 && approvedPct > failedPct) return 'status-approved';
  if (failedPct > 0 && failedPct > approvedPct) return 'status-failed';
  return 'status-open';
};

// Obtener texto de estado
const getStatusText = (status) => {
  return status === 'cerrado' ? 'Cerrado' : 'Abierto';
};

// Cursos agrupados por materia (para mostrar materias juntas)
const coursesDataGrouped = computed(() => {
  const courses = coursesData.value;
  if (!courses || courses.length === 0) return [];
  
  // Ordenar por nombre de materia, luego por sección
  return [...courses].sort((a, b) => {
    const nameA = a.subject_name?.toLowerCase() || '';
    const nameB = b.subject_name?.toLowerCase() || '';
    if (nameA !== nameB) return nameA.localeCompare(nameB);
    return (a.section_name || '').localeCompare(b.section_name || '');
  });
});

// Entrar al aula de un curso (materia + sección).
// Si el backend aún no envía el id del curso, se usa la ruta anterior por materia.
const goToMateria = (subjectId, sectionId, cursoId = null) => {
  if (cursoId) {
    router.push(`/profesor/curso/${cursoId}`);
    return;
  }
  router.push({
    path: `/profesor/materia/${subjectId}`,
    query: { section: sectionId }
  });
};

// Datos originales (horario y materias)
const courses = ref([]);  // Cursos independientes (materia + sección)
const schedule = ref([]);
const schoolYear = ref(null);

// Estado para el panel de secciones
const showSectionsPanel = ref(false);
const selectedSubject = ref(null);

// Obtener materias agrupadas (una tarjeta por materia, con sus secciones)
const subjectsGrouped = computed(() => {
  const map = {};
  
  for (const course of courses.value) {
    const key = course.subject_id;
    if (!map[key]) {
      map[key] = {
        id: course.subject_id,
        name: course.subject_name,
        sections: []
      };
    }
    map[key].sections.push({
      curso_id: course.curso_id,
      id: course.section_id,
      name: course.section_name,
      grade: course.grade
    });
  }
  
  return Object.values(map);
});

// Abrir panel de secciones
const openSectionsPanel = (subject) => {
  selectedSubject.value = subject;
  showSectionsPanel.value = true;
};

// Cerrar panel
const closeSectionsPanel = () => {
  showSectionsPanel.value = false;
  selectedSubject.value = null;
};


// Cargar todos los datos al inicio
onMounted(async () => {
  if (!user.value) {
    await fetchUser();
  }
  await Promise.all([
    fetchDashboard(),
    fetchCourses(),
    fetchSchedule()
  ]);
  loading.value = false;
});

const fetchCourses = async () => {
  try {
    const response = await apiNormalized.get('/my-subjects');
    courses.value = response.data || [];
    schoolYear.value = response.meta?.school_year || null;
  } catch (e) {
    console.error('Error fetching courses:', e);
  }
};

const fetchSchedule = async () => {
  try {
    const response = await apiNormalized.get('/my-schedule');
    schedule.value = response.data || [];
  } catch (e) {
    console.error('Error fetching schedule:', e);
  }
};


</script>

<template>
  <div class="teacher-dashboard">
    <!-- Mensaje de error -->
    <div v-if="error" class="error-message">{{ error }}</div>

    <!-- Loading -->
    <div v-if="loading" class="loading">Cargando...</div>

    <template v-else>
      <!-- Header de Bienvenida -->
      <div class="welcome-section">
        <h1>Bienvenido, {{ user?.first_name }} {{ user?.last_name }}</h1>
        <p v-if="schoolYear" class="school-year">Año Lectivo: {{ schoolYear }}</p>
      </div>

      <!-- SECCIÓN: ESTADÍSTICAS DEL DASHBOARD -->
      <section class="stats-section">
        <h2 class="section-title">Resumen Académico</h2>
        
        <!-- Cards de estadísticas -->
        <div class="stats-cards">
          <div class="stat-card">
            <div class="stat-icon">📚</div>
            <div class="stat-content">
              <span class="stat-value">{{ dashboardData?.total_courses || 0 }}</span>
              <span class="stat-label">Total Cursos</span>
            </div>
          </div>
          
          <div class="stat-card">
            <div class="stat-icon">👥</div>
            <div class="stat-content">
              <span class="stat-value">{{ dashboardData?.total_students || 0 }}</span>
              <span class="stat-label">Total Estudiantes</span>
            </div>
          </div>
          
          <div class="stat-card">
            <div class="stat-icon">✅</div>
            <div class="stat-content">
              <span class="stat-value">{{ dashboardData?.closed_courses || 0 }}</span>
              <span class="stat-label">Cursos Cerrados</span>
            </div>
          </div>
          
          <div class="stat-card">
            <div class="stat-icon">🔓</div>
            <div class="stat-content">
              <span class="stat-value">{{ dashboardData?.open_courses || 0 }}</span>
              <span class="stat-label">Cursos Abiertos</span>
            </div>
          </div>
        </div>
        
        <!-- Lista de cursos con estadísticas -->
        <div v-if="coursesDataGrouped.length > 0" class="courses-stats-list">
          <!-- Fila de Año Lectivo -->
          <div class="year-header-row">
            <span class="year-label">📅 Año Lectivo:</span>
            <span class="year-value">{{ coursesDataGrouped[0]?.school_year || 'No definido' }}</span>
          </div>
          
          <div class="course-stat-row header">
            <div class="course-col">Materia</div>
            <div class="section-col">Sección</div>
            <div class="students-col">Estudiantes</div>
            <div class="grade-col">Promedio</div>
            <div class="percent-col">Aprobados</div>
            <div class="percent-col">Reprobados</div>
            <div class="status-col">Estado</div>
          </div>
          
          <div 
            v-for="course in coursesDataGrouped" 
            :key="`${course.subject_id}-${course.section_id}`"
            class="course-stat-row clickable"
            :class="getStatusClass(course.status, course.approved_percentage, course.failed_percentage)"
            @click="goToMateria(course.subject_id, course.section_id, course.curso_id)"
          >
            <div class="course-col">{{ course.subject_name }}</div>
            <div class="section-col">{{ course.section_name }}</div>
            <div class="students-col">{{ course.registered_students }}/{{ course.total_students }}</div>
            <div class="grade-col">{{ course.average_grade ? course.average_grade.toFixed(2) : '-' }}</div>
            <div class="percent-col approved">
              <span class="percent-badge approved">{{ course.approved_percentage }}%</span>
            </div>
            <div class="percent-col failed">
              <span class="percent-badge failed">{{ course.failed_percentage }}%</span>
            </div>
            <div class="status-col">
              <span class="status-badge" :class="course.status">
                {{ getStatusText(course.status) }}
              </span>
            </div>
          </div>
        </div>
        
        <div v-else class="empty-state">
          <p>No hay cursos con estadísticas</p>
        </div>
      </section>

      <!-- SECCIÓN: MIS MATERIAS -->
      <section class="subjects-section">
        <h2 class="section-title">Mis Materias</h2>
        
        <div v-if="subjectsGrouped.length > 0" class="subjects-grid">
          <div 
            v-for="subject in subjectsGrouped" 
            :key="subject.id" 
            class="subject-card clickable"
            @click="openSectionsPanel(subject)"
          >
            <div class="subject-icon">📚</div>
            <div class="subject-info">
              <h3 class="subject-name">{{ subject.name }}</h3>
              <div class="subject-sections">
                <span class="section-count">
                  {{ subject.sections.length }} paralelo{{ subject.sections.length > 1 ? 's' : '' }}
                </span>
              </div>
            </div>
            <div class="card-arrow">→</div>
          </div>
        </div>
        
        <div v-else class="empty-state">
          <p>No tienes materias asignadas</p>
        </div>
      </section>

      <!-- Panel de Selección de Paralelo -->
      <div v-if="showSectionsPanel" class="panel-overlay" @click.self="closeSectionsPanel">
        <div class="sections-panel">
          <div class="panel-header">
            <h3>{{ selectedSubject?.name }}</h3>
            <button class="panel-close" @click="closeSectionsPanel">✕</button>
          </div>
          <div class="panel-body">
            <div 
              v-for="section in selectedSubject?.sections" 
              :key="section.id"
              class="panel-section-item"
              @click="goToMateria(selectedSubject.id, section.id, section.curso_id); closeSectionsPanel()"
            >
              <div class="section-info">
                <span class="section-icon">📖</span>
                <span class="section-name">{{ section.grade }} - Sección {{ section.name }}</span>
              </div>
              <span class="section-go">→</span>
            </div>
          </div>
        </div>
      </div>

      <!-- SECCIÓN: HORARIO -->
      <section class="schedule-section">
        <h2 class="section-title">Mi Horario</h2>
        
        <HorarioSemanal v-if="schedule.length > 0" :clases="schedule" />
        
        <div v-else class="empty-state">
          <p>No tienes clases programadas</p>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped src="./TeacherDashboard.css"></style>
