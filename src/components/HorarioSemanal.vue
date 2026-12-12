<script setup>
/**
 * Cuadrícula semanal de clases (lunes a sábado, por horas).
 *
 * La usan el inicio del profesor y el del estudiante. Antes cada pantalla
 * tenía su propia copia del mismo código (hallazgo AR-3).
 *
 * Cada clase: { day: 'Lunes', start_time: 'HH:mm', end_time: 'HH:mm',
 *               subject: { name }, section: { name } }
 */
import { computed } from 'vue';

const props = defineProps({
  clases: { type: Array, default: () => [] }
});

const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const horaDe = (texto) => (typeof texto === 'string' ? parseInt(texto.split(':')[0], 10) : NaN);

// Horas que cubren las clases, desde la primera hasta la última (entre 5:00 y 22:00)
const hours = computed(() => {
  if (!props.clases.length) return [];

  let minHour = 23;
  let maxHour = 0;
  for (const item of props.clases) {
    const inicio = horaDe(item.start_time);
    const fin = horaDe(item.end_time);
    if (!isNaN(inicio) && inicio < minHour) minHour = inicio;
    if (!isNaN(fin) && fin > maxHour) maxHour = fin;
  }

  const result = [];
  for (let h = Math.max(minHour, 5); h <= Math.min(maxHour, 22); h++) {
    result.push(h);
  }
  return result;
});

// Clase que ocupa una celda (día + hora)
const getScheduleForCell = (day, hour) => props.clases.find(item => {
  if (item.day !== day) return false;
  const inicio = horaDe(item.start_time);
  const fin = horaDe(item.end_time);
  if (isNaN(inicio) || isNaN(fin)) return false;
  return hour >= inicio && hour < fin;
});
</script>

<template>
  <div class="schedule-grid-wrapper">
    <div class="schedule-grid">
      <div class="grid-header">
        <div class="time-header">Hora</div>
        <div v-for="day in days" :key="day" class="day-header">{{ day }}</div>
      </div>

      <div class="grid-body">
        <div v-for="hour in hours" :key="hour" class="grid-row">
          <div class="time-cell">{{ hour.toString().padStart(2, '0') }}:00</div>
          <div v-for="day in days" :key="day" class="schedule-cell">
            <div v-if="getScheduleForCell(day, hour)" class="schedule-content">
              <div class="subject-name">{{ getScheduleForCell(day, hour).subject?.name }}</div>
              <div class="section-name">{{ getScheduleForCell(day, hour).section?.name }}</div>
              <div class="time-range">
                {{ getScheduleForCell(day, hour).start_time }} -
                {{ getScheduleForCell(day, hour).end_time }}
              </div>
            </div>
            <div v-else class="empty-cell"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.schedule-grid-wrapper{
  overflow-x: auto;
}

.schedule-grid{
  background: white;
  border: 1px solid var(--gris-200);
  border-radius: 12px;
  overflow: hidden;
  min-width: 800px;
}

.grid-header{
  display: grid;
  grid-template-columns: 80px repeat(6, 1fr);
  background: var(--gris-50);
  border-bottom: 1px solid var(--gris-200);
}

.time-header, .day-header{
  padding: 12px 8px;
  text-align: center;
  font-weight: 600;
  font-size: 13px;
  color: var(--gris-500);
}

.grid-body{
  max-height: 400px;
  overflow-y: auto;
}

.grid-row{
  display: grid;
  grid-template-columns: 80px repeat(6, 1fr);
  border-bottom: 1px solid var(--gris-100);
}

.grid-row:last-child{
  border-bottom: none;
}

.time-cell{
  padding: 12px 8px;
  text-align: center;
  color: var(--gris-500);
  font-size: 13px;
  font-weight: 500;
  border-right: 1px solid var(--gris-100);
  background: var(--gris-50);
}

.schedule-cell{
  border-right: 1px solid var(--gris-100);
  min-height: 60px;
  position: relative;
}

.schedule-cell:last-child{
  border-right: none;
}

.schedule-content{
  padding: 8px;
  background: var(--azul-claro);
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.schedule-content .subject-name{
  font-size: 12px;
  font-weight: 600;
  color: var(--azul-oscuro);
}

.schedule-content .section-name{
  font-size: 11px;
  color: var(--gris-500);
}

.schedule-content .time-range{
  font-size: 10px;
  color: var(--gris-400);
  margin-top: auto;
}

.empty-cell{
  height: 100%;
  min-height: 60px;
}
</style>
