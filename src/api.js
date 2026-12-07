// Comunicación con el backend (F1).
//
// Todas las peticiones de la app pasan por apiFetch(): ningún otro archivo llama a fetch().
// - Rutas relativas /api/…: en desarrollo Vite las reenvía a Express; publicado, es el mismo dominio.
// - La sesión viaja en una cookie httpOnly que el navegador manda solo: aquí no se guardan
//   tokens ni se agregan encabezados de autorización.
// - Los precios nunca se envían: siempre los pone el servidor.

const SIN_CONEXION = 'No se pudo conectar con el servidor. Intenta de nuevo.'

// Mensajes de respaldo si el backend responde JSON pero sin el campo "error".
const MENSAJES = {
  400: 'Revisa los datos e inténtalo de nuevo.',
  401: 'Inicia sesión para continuar.',
  403: 'No tienes acceso a este título.',
  404: 'No encontramos lo que buscas.',
  409: 'Esta operación no se puede realizar.',
}

// Crea un Error con el código HTTP adjunto (0 = no hubo respuesta).
function crearError(mensaje, status) {
  const err = new Error(mensaje)
  err.status = status
  return err
}

// La única función que hace fetch.
//   ruta:     '/api/titulos', '/api/auth/login', …
//   opciones: las de fetch; si body es un objeto se envía como JSON.
// Devuelve el JSON de la respuesta, o null si es 204.
export async function apiFetch(ruta, opciones = {}) {
  const { body, headers, ...resto } = opciones
  const config = { ...resto, credentials: 'same-origin', headers: { ...headers } }

  if (body !== undefined) {
    const esObjeto = body !== null && typeof body === 'object'
    config.body = esObjeto ? JSON.stringify(body) : body
    config.headers['Content-Type'] = 'application/json'
  }

  let res
  try {
    res = await fetch(ruta, config)
  } catch (e) {
    if (e.name === 'AbortError') throw e // la pantalla canceló la petición; no es un error para mostrar
    throw crearError(SIN_CONEXION, 0)
  }

  if (res.status === 204) return null

  // Si el servidor devolvió HTML o texto (por ejemplo, el proxy con el backend apagado), no es JSON.
  let datos
  try {
    datos = await res.json()
  } catch {
    throw crearError(SIN_CONEXION, res.status)
  }

  if (!res.ok) {
    const mensaje =
      datos && typeof datos.error === 'string' && datos.error ? datos.error : MENSAJES[res.status] || SIN_CONEXION
    throw crearError(mensaje, res.status)
  }

  return datos
}

const enc = encodeURIComponent

// Arma "?q=…&tipo=…" omitiendo los filtros vacíos.
function consulta(params) {
  const qs = new URLSearchParams()
  for (const [clave, valor] of Object.entries(params)) {
    if (valor !== undefined && valor !== null && valor !== '') qs.set(clave, valor)
  }
  const texto = qs.toString()
  return texto ? `?${texto}` : ''
}

// ---------- Cuentas ----------

// Sin sesión el backend responde 401: es normal, así que se devuelve null.
export async function getYo() {
  try {
    return await apiFetch('/api/auth/yo')
  } catch (e) {
    if (e.status === 401) return null
    throw e
  }
}

export const login = ({ email, password }) =>
  apiFetch('/api/auth/login', { method: 'POST', body: { email, password } })

export const registro = ({ nombre, email, password }) =>
  apiFetch('/api/auth/registro', { method: 'POST', body: { nombre, email, password } })

export const logout = () => apiFetch('/api/auth/logout', { method: 'POST' })

// ---------- Catálogo ----------

// filtros opcionales: { q, tipo: 'movie' | 'series', genero, plan: 'plata' | 'oro' | 'diamante' }
// signal (opcional) permite cancelar la búsqueda anterior al escribir.
export const getTitulos = ({ q, tipo, genero, plan } = {}, signal) =>
  apiFetch(`/api/titulos${consulta({ q, tipo, genero, plan })}`, { signal })

export const getTitulo = (id, signal) => apiFetch(`/api/titulos/${enc(id)}`, { signal })

export const verTitulo = (id) => apiFetch(`/api/titulos/${enc(id)}/ver`, { method: 'POST' })

export const getGeneros = () => apiFetch('/api/generos')

export const getPlanes = () => apiFetch('/api/planes')

// ---------- Compras ----------

export const getCompras = () => apiFetch('/api/compras')

// Termina el plan en curso ahora y cancela los programados (POST /api/compras/cancelar-plan).
export const cancelarPlan = () => apiFetch('/api/compras/cancelar-plan', { method: 'POST' })

// payload: { tipo: 'compra' | 'renta', tituloId } o { tipo: 'membresia', plan, periodo }.
// Solo se envían esos campos: si llegara un precio, no sale del navegador.
export function crearCompra(payload) {
  const { tipo, tituloId, plan, periodo } = payload
  const body = tipo === 'membresia' ? { tipo, plan, periodo } : { tipo, tituloId }
  return apiFetch('/api/compras', { method: 'POST', body })
}

// ---------- Mi lista ----------

export const getFavoritos = () => apiFetch('/api/favoritos')

export const agregarFavorito = (tituloId) => apiFetch(`/api/favoritos/${enc(tituloId)}`, { method: 'PUT' })

export const quitarFavorito = (tituloId) => apiFetch(`/api/favoritos/${enc(tituloId)}`, { method: 'DELETE' })

// ---------- Formatos de México ----------
// Las fechas llegan en UTC (ISO 8601); los montos son números
// (Number() por si algún numeric de PostgreSQL llegara como texto).

export const formatoFecha = (fecha) => new Date(fecha).toLocaleString('es-MX')

export const formatoMoneda = (monto) => Number(monto).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
