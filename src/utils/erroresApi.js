/**
 * Convierte un error de la API en { type, message } con un texto legible.
 * Antes estaba dentro de Users.vue; ahora lo comparten sus componentes.
 */
export const classifyError = (e) => {
  if (!e.response) {
    return { type: 'network', message: 'No se pudo conectar con el servidor. Verifica tu conexión a internet.' };
  }

  const status = e.response.status;
  const serverMsg = e.response.data?.message;

  if (e.response.headers?.['content-type']?.includes('text/html')) {
    return { type: 'server', message: 'Error interno del servidor. Intenta de nuevo en unos momentos.' };
  }

  const errorMap = {
    401: { type: 'auth', message: 'Tu sesión expiró. Por favor, inicia sesión nuevamente.' },
    403: { type: 'auth', message: 'No tienes permiso para acceder a esta sección.' },
    404: { type: 'notfound', message: 'El recurso solicitado no existe.' },
    422: { type: 'validation', message: serverMsg || 'Los datos enviados no son válidos.' },
    500: { type: 'server', message: 'Error interno del servidor. Intenta de nuevo en unos momentos.' },
    503: { type: 'server', message: 'El servicio no está disponible temporalmente.' },
  };

  if (errorMap[status]) return errorMap[status];

  return { type: 'unknown', message: serverMsg || 'Ocurrió un error inesperado. Intenta de nuevo.' };
};

/** Nombre legible de un rol. */
export const getRoleName = (roleName) => {
  const names = { admin: 'Administrador', profesor: 'Profesor', estudiante: 'Estudiante' };
  return names[roleName] || roleName;
};
