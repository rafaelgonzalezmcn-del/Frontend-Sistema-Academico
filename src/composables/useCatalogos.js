/**
 * Caché en memoria de los catálogos del panel de administración
 * (roles, grados, secciones, años lectivos, materias y profesores).
 *
 * Por qué existe (hallazgo AR-15): cada pantalla de admin volvía a pedir los
 * mismos catálogos. Al recorrer 6 pantallas se hacían 24 peticiones y 20 eran
 * catálogos repetidos; además todas cuentan para el límite de 60 peticiones
 * por minuto del backend.
 *
 * Cómo funciona:
 * - La primera vez se pide al servidor y se guarda la respuesta 5 minutos.
 * - Si dos pantallas piden lo mismo a la vez, se hace una sola petición.
 * - Cada pantalla recibe una COPIA, así puede ordenar o filtrar sin afectar a otra.
 * - Cualquier POST, PUT, PATCH o DELETE exitoso borra la caché (lo hacen los
 *   interceptor de services/apiNormalized.js), así después
 *   de crear o editar algo siempre se vuelven a pedir los datos nuevos.
 *   El login y el logout también son POST, por eso un usuario nunca ve la
 *   caché de otro.
 *
 * Uso:
 *   import { cargarCatalogo } from '@/composables/useCatalogos';
 *   const res = await cargarCatalogo(api, '/grades');   // en vez de api.get('/grades')
 */

const DURACION_MS = 5 * 60 * 1000;

// clave -> { promesa, hasta }
const cache = new Map();

// Cada cliente HTTP (api, apiNormalized) devuelve un formato distinto,
// por eso la clave incluye un número que identifica al cliente.
const idsClientes = new WeakMap();
let siguienteId = 1;

function idCliente(cliente) {
  if (!idsClientes.has(cliente)) idsClientes.set(cliente, siguienteId++);
  return idsClientes.get(cliente);
}

function copiar(respuesta) {
  if (!respuesta || typeof respuesta !== 'object') return respuesta;
  return { ...respuesta, data: structuredClone(respuesta.data) };
}

export function cargarCatalogo(cliente, url, config = {}) {
  const clave = `${idCliente(cliente)}|${url}|${JSON.stringify(config.params || {})}`;
  const guardado = cache.get(clave);

  if (guardado && guardado.hasta > Date.now()) {
    return guardado.promesa.then(copiar);
  }

  const promesa = cliente.get(url, config);
  cache.set(clave, { promesa, hasta: Date.now() + DURACION_MS });

  // Si falla no se guarda, para que el próximo intento vuelva a pedirlo
  promesa.catch(() => cache.delete(clave));

  return promesa.then(copiar);
}

export function invalidarCatalogos() {
  cache.clear();
}

/** Para los interceptores de axios: borra la caché después de cualquier cambio. */
export function invalidarSiHuboCambios(config) {
  const metodo = (config?.method || 'get').toLowerCase();
  if (metodo !== 'get' && metodo !== 'head' && metodo !== 'options') {
    invalidarCatalogos();
  }
}
