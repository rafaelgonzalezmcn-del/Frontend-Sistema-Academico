/**
 * Utilitarios de formato
 */

export const formatFecha = (fecha) => {
  if (!fecha) return '';
  const d = new Date(fecha);
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatFileSize = (bytes) => {
  if (!bytes) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
};

export const getEstadoColor = (estado) => {
  if (estado === 'vencida') return '#ef4444';
  return '#f59e0b';
};

export const getParamIcon = (tipo) => {
  const icons = {
    'actividades_clase': '📝',
    'tareas': '📋',
    'actuacion': '🎭',
    'examenes': '📖'
  };
  return icons[tipo] || '📌';
};

export const getIniciales = (nombre) => {
  if (!nombre) return '?';
  const partes = nombre.split(' ');
  if (partes.length >= 2) {
    return (partes[0][0] + partes[1][0]).toUpperCase();
  }
  return partes[0].substring(0, 2).toUpperCase();
};

/**
 * Convierte minutos de retraso en texto: "45 min", "3 h 10 min", "2 días 5 h".
 * Devuelve '' si no hubo retraso.
 */
export function formatearRetraso(minutos) {
  const total = Number(minutos) || 0;
  if (total <= 0) return '';

  const dias = Math.floor(total / 1440);
  const horas = Math.floor((total % 1440) / 60);
  const mins = total % 60;

  if (dias > 0) {
    return `${dias} día${dias !== 1 ? 's' : ''}` + (horas > 0 ? ` ${horas} h` : '');
  }
  if (horas > 0) {
    return `${horas} h` + (mins > 0 ? ` ${mins} min` : '');
  }
  return `${mins} min`;
}

/**
 * Hora como "HH:mm" a partir de "H:mm", "HH:mm:ss" u otro valor.
 * (Antes estaba dentro de Schedules.vue.)
 */
export const formatHora = (time) => {
  if (!time) return '';
  if (typeof time === 'string') {
    const parts = time.split(':');
    return `${parts[0].padStart(2, '0')}:${parts[1] || '00'}`;
  }
  if (time.format) return time.format('HH:mm');
  return String(time);
};
