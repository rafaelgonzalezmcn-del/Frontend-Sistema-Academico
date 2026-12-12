import axios from 'axios';
import { getData, getMessage, getMeta, getDownloadInfo } from '@/utils/responseHelper';
import { toast } from './ToastService';
import { invalidarSiHuboCambios } from '@/composables/useCatalogos';

/**
 * Instancia base de axios
 * F4-T3: Mejorado para manejar errores 4xx/5xx correctamente
 */
/**
 * Cliente HTTP único del frontend (hallazgo AR-7). Exporta dos formas de usarlo:
 * - apiNormalized: devuelve { data, meta, message } ya extraídos (recomendado).
 * - api: la respuesta de axios tal cual (para archivos/blobs o pantallas antiguas).
 * Ambos comparten la misma instancia, el token y el manejo de errores.
 * Con { silencioso: true } la pantalla muestra sus propios errores (sin aviso automático).
 */
const api = axios.create({
  baseURL: '/api',
  headers: {
    'Accept': 'application/json',
  },
  // Se usa el validateStatus por defecto de axios (solo 2xx es éxito).
  // Antes estaba en "return true": todas las respuestas, incluso 401/403/500,
  // se trataban como exitosas, el interceptor de errores nunca se ejecutaba
  // y los try/catch de las vistas nunca entraban al catch.
});

// Interceptor para agregar el token Bearer
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// F4-T3: Interceptor para manejar errores de respuesta
api.interceptors.response.use(
  (response) => {
    // Si se creó, editó o borró algo, los catálogos en caché ya no sirven
    invalidarSiHuboCambios(response.config);
    return response;
  },
  (error) => {
    // Petición cancelada a propósito (AbortController): no es un error para el usuario
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    // Si hay respuesta del servidor
    if (error.response) {
      const status = error.response.status;
      const message = error.response.data?.message;
      const esLogin = error.config?.url?.includes('/login');

      // 401 en el login = credenciales inválidas: lo muestra la pantalla de login
      if (status === 401 && esLogin) {
        return Promise.reject(error);
      }

      // 401: Token expirado o inválido
      if (status === 401) {
        localStorage.removeItem('token');
        toast.error('Tu sesión ha expirado. Por favor, inicia sesión nuevamente.');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }

      // Peticiones marcadas con { silencioso: true } manejan su propio error
      // (ej.: cargar una selfie que no existe es normal y no debe mostrar aviso).
      // La sesión vencida (401, arriba) se maneja igual en todas.
      if (error.config?.silencioso) {
        return Promise.reject(error);
      }
      
      // 403: No autorizado
      if (status === 403) {
        toast.warning(message || 'No tienes permiso para realizar esta acción.');
      }
      
      // 404: No encontrado
      if (status === 404) {
        toast.warning(message || 'El recurso solicitado no fue encontrado.');
      }
      
      // 409: Conflicto (ej: entrega duplicada)
      if (status === 409) {
        toast.warning(message || 'Ya existe un registro similar.');
      }
      
      // 422: Error de validación
      if (status === 422) {
        toast.error(message || 'Los datos enviados no son válidos.');
      }
      
      // 500+: Errores del servidor
      if (status >= 500) {
        toast.error('Error interno del servidor. Intenta más tarde.');
      }
    } else if (error.request && !error.config?.silencioso) {
      // Error de red - no hubo respuesta
      toast.error('No se pudo conectar con el servidor. Verifica tu conexión.');
    }
    
    // Re-lanzar el error para que el código pueda manejarlo
    return Promise.reject(error);
  }
);

/**
 * Wrapper de axios que normaliza automáticamente las respuestas
 * Permite usar la API de forma tradicional o con helpers
 */
const apiNormalized = {
  /**
   * GET request
   * @param {string} url 
   * @param {object} config 
   * @returns {Promise<{data: any, raw: object, message: string, meta: object}>}
   */
  get: async (url, config = {}) => {
    const response = await api.get(url, config);
    return normalizeResponse(response);
  },

  /**
   * POST request
   * @param {string} url 
   * @param {any} data 
   * @param {object} config 
   * @returns {Promise<{data: any, raw: object, message: string, meta: object}>}
   */
  post: async (url, data = {}, config = {}) => {
    const response = await api.post(url, data, config);
    return normalizeResponse(response);
  },

  /**
   * PUT request
   * @param {string} url 
   * @param {any} data 
   * @param {object} config 
   * @returns {Promise<{data: any, raw: object, message: string, meta: object}>}
   */
  put: async (url, data = {}, config = {}) => {
    const response = await api.put(url, data, config);
    return normalizeResponse(response);
  },

  /**
   * PATCH request
   * @param {string} url 
   * @param {any} data 
   * @param {object} config 
   * @returns {Promise<{data: any, raw: object, message: string, meta: object}>}
   */
  patch: async (url, data = {}, config = {}) => {
    const response = await api.patch(url, data, config);
    return normalizeResponse(response);
  },

  /**
   * DELETE request
   * @param {string} url 
   * @param {object} config 
   * @returns {Promise<{data: any, raw: object, message: string, meta: object}>}
   */
  delete: async (url, config = {}) => {
    const response = await api.delete(url, config);
    return normalizeResponse(response);
  },

  // Métodos especiales
  
  /**
   * Para descargas - devuelve la respuesta raw sin normalizar
   * @param {string} url 
   * @param {object} config 
   * @returns {Promise<object>}
   */
  download: async (url, config = {}) => {
    return api.get(url, { ...config, responseType: 'blob' });
  },

  /**
   * Obtener respuesta raw (sin normalizar)
   * Útil cuando necesitas acceso completo al response
   * @param {string} url 
   * @param {object} config 
   * @returns {Promise<object>}
   */
  raw: async (url, config = {}) => {
    const response = await api.get(url, config);
    return response;
  }
};

/**
 * Normaliza una respuesta de axios al formato unificado
 * @param {object} response - Respuesta de axios
 * @returns {object} - Respuesta normalizada
 */
function normalizeResponse(response) {
  // Extraer los datos normalizados
  const normalizedData = getData(response);
  
  return {
    // DATOS NORMALIZADOS - esto es lo que el código espera en .data
    data: normalizedData,
    
    // METADATOS
    meta: getMeta(response),
    
    // MENSAJE
    message: getMessage(response),
    
    // INFO DE DOWNLOAD
    download: getDownloadInfo(response),
    
    // RESPUESTA RAW (completa de axios)
    raw: response,
    
    // STATUS HTTP
    status: response.status,
    
    // Verificar éxito
    success: response.status >= 200 && response.status < 300
  };
}

// Exportar ambas opciones
export { api };
export { apiNormalized };
export { api as apiRaw }; // Para requests que necesitan respuesta binaria
