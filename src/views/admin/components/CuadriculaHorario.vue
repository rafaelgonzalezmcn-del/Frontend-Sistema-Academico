<script setup>
/**
 * Cuadrícula semanal editable de los horarios de una sección.
 * Clic en una celda ocupada: editar ese horario. Clic en una libre: crear uno
 * nuevo en ese día y hora. Antes estaba dentro de Schedules.vue (AR-3).
 */
import { computed } from 'vue';
import { formatHora } from '@/utils/formatters';

const props = defineProps({
  // Horarios de la sección elegida
  horarios: { type: Array, default: () => [] },
  teachers: { type: Array, default: () => [] },
  subjects: { type: Array, default: () => [] }
});

const emit = defineEmits(['editar', 'crear']); // editar(horario) · crear(dia, 'HH:00')

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
// Rango por defecto cuando la sección aún no tiene horarios
const SCHEDULE_HOURS = { START: 6, END: 18 };

const getTeacherName = (id) => {
  const t = props.teachers.find(x => x.id === id);
  return t ? `${t.first_name} ${t.last_name}` : '-';
};

const getSubjectName = (id) => props.subjects.find(x => x.id === id)?.name || '-';

const gridHours = computed(() => {
  if (props.horarios.length === 0) {
    const hours = [];
    for (let h = SCHEDULE_HOURS.START; h < SCHEDULE_HOURS.END; h++) {
      hours.push(`${h.toString().padStart(2, '0')}:00`);
    }
    return hours;
  }

  // Calculate dynamic range from actual schedules
  let minHour = 23;
  let maxHour = 0;
  props.horarios.forEach(s => {
    const startH = parseInt(formatHora(s.start_time).split(':')[0]);
    const endH = parseInt(formatHora(s.end_time).split(':')[0]);
    if (startH < minHour) minHour = startH;
    if (endH > maxHour) maxHour = endH;
  });

  // Add 1 hour padding on each side
  minHour = Math.max(0, minHour - 1);
  maxHour = Math.min(23, maxHour + 1);

  const hours = [];
  for (let h = minHour; h <= maxHour; h++) {
    hours.push(`${h.toString().padStart(2, '0')}:00`);
  }
  return hours;
});

const getScheduleForCell = (day, hour) => {
  const hourNum = parseInt(hour.split(':')[0]);

  const schedule = props.horarios.find(s => {
    if (s.day !== day) return false;
    const startH = parseInt(formatHora(s.start_time).split(':')[0]);
    const startM = parseInt(formatHora(s.start_time).split(':')[1] || '0');
    const endH = parseInt(formatHora(s.end_time).split(':')[0]);
    const endM = parseInt(formatHora(s.end_time).split(':')[1] || '0');
    const startDecimal = startH + startM / 60;
    const endDecimal = endH + endM / 60;

    return hourNum >= startDecimal && hourNum < endDecimal;
  });

  if (!schedule) return null;

  return {
    id: schedule.id,
    subject: getSubjectName(schedule.subject_id),
    teacher: getTeacherName(schedule.teacher_id),
    timeRange: `${formatHora(schedule.start_time)}–${formatHora(schedule.end_time)}`,
    startHour: parseInt(formatHora(schedule.start_time).split(':')[0]),
    startMinute: parseInt(formatHora(schedule.start_time).split(':')[1] || '0'),
    endHour: parseInt(formatHora(schedule.end_time).split(':')[0]),
    endMinute: parseInt(formatHora(schedule.end_time).split(':')[1] || '0'),
    day: schedule.day,
    raw: schedule
  };
};

const alHacerClic = (day, hour) => {
  const existente = getScheduleForCell(day, hour);
  if (existente) {
    emit('editar', existente.raw);
  } else {
    emit('crear', day, hour);
  }
};
</script>

<template>
<div class="schedule-grid">
  <div class="grid-header">
    <div class="time-header">Hora</div>
    <div v-for="day in DIAS" :key="day" class="day-header">{{ day }}</div>
  </div>
  <div class="grid-body">
    <div v-for="hour in gridHours" :key="hour" class="grid-row">
      <div class="time-cell">{{ hour }}</div>
      <div
        v-for="day in DIAS"
        :key="day"
        class="schedule-cell"
        :class="{ 'has-schedule': getScheduleForCell(day, hour) }"
        @click="alHacerClic(day, hour)"
      >
        <div v-if="getScheduleForCell(day, hour)" class="schedule-content">
          <div class="subject-name">{{ getScheduleForCell(day, hour).subject }}</div>
          <div class="teacher-name">{{ getScheduleForCell(day, hour).teacher }}</div>
          <div class="time-badge">{{ getScheduleForCell(day, hour).timeRange }}</div>
        </div>
        <div v-else class="empty-cell">
          <span class="plus-icon">+</span>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Leyenda -->
<div v-if="horarios.length > 0" class="grid-legend">
  <span class="legend-item">
    <span class="legend-color occupied"></span> Ocupado (clic para editar)
  </span>
  <span class="legend-item">
    <span class="legend-color free"></span> Libre (clic para crear)
  </span>
</div>
</template>

<style scoped>
/* ═══════════════════════════════════════════
   SCHEDULE GRID
   ═══════════════════════════════════════════ */
.schedule-grid {
  display: flex;
  flex-direction: column;
}

.grid-header {
  display: grid;
  grid-template-columns: 80px repeat(6, 1fr);
  background: var(--gris-800);
  color: white;
}

.time-header, .day-header {
  padding: 10px 8px;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
}

.time-header {
  background: var(--gris-900);
}

.grid-body {
  display: flex;
  flex-direction: column;
}

.grid-row {
  display: grid;
  grid-template-columns: 80px repeat(6, 1fr);
  border-bottom: 1px solid var(--gris-100);
}

.grid-row:last-child {
  border-bottom: none;
}

.time-cell {
  padding: 8px;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--gris-500);
  background: var(--gris-50);
  display: flex;
  align-items: center;
  justify-content: center;
  border-right: 1px solid var(--gris-200);
}

.schedule-cell {
  min-height: 56px;
  padding: 4px;
  cursor: pointer;
  transition: background 0.15s ease;
  border-right: 1px solid var(--gris-100);
}

.schedule-cell:last-child {
  border-right: none;
}

.schedule-cell:hover {
  background: #f0f9ff;
}

.schedule-cell.has-schedule:hover {
  background: var(--ambar-suave);
}

.schedule-content {
  background: var(--azul-suave);
  border: 1px solid #93c5fd;
  border-radius: 6px;
  padding: 6px 8px;
  min-height: 44px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.subject-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--azul-oscuro);
  line-height: 1.3;
}

.teacher-name {
  font-size: 11px;
  color: var(--azul);
  margin-top: 2px;
}

.time-badge {
  font-size: 10px;
  color: #60a5fa;
  margin-top: 2px;
  font-weight: 500;
}

.empty-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
}

.plus-icon {
  font-size: 18px;
  color: var(--gris-300);
  opacity: 0;
  transition: opacity 0.15s ease;
}

.schedule-cell:hover .plus-icon {
  opacity: 1;
}

/* Legend */
.grid-legend {
  display: flex;
  gap: 20px;
  padding: 12px 20px;
  background: var(--gris-50);
  border-top: 1px solid var(--gris-200);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--gris-500);
}

.legend-color {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1px solid;
}

.legend-color.occupied {
  background: var(--azul-suave);
  border-color: #93c5fd;
}

.legend-color.free {
  background: white;
  border-color: var(--gris-300);
}

@media (max-width: 768px) {
  .grid-header, .grid-row {
    grid-template-columns: 60px repeat(6, minmax(100px, 1fr));
  }
}
</style>
