import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { agregarFavorito, getFavoritos, getYo, logout, quitarFavorito } from './api.js'

// Estado global de la sesión (F3).
// La cookie httpOnly la maneja el navegador: aquí solo se guarda lo que responde GET /api/auth/yo
// ({ usuario, membresia, programadas, comprados, rentas }), o null si no hay sesión.
//
// useAuth() expone:
//   yo               datos de la sesión o null
//   cargandoSesion   true mientras se pregunta al backend al abrir la página
//   recargarYo()     vuelve a pedir yo (después de entrar, comprar, contratar o ver) y lo devuelve
//   abrirModalAuth(modo)  abre la ventana de cuenta: 'login' (por defecto) o 'registro'
//   authAbierto, cerrarModalAuth()  si la ventana de cuenta está abierta, y cerrarla
//   cerrarSesion()   cierra la sesión en el backend y deja yo en null
//   modoAuth, setModoAuth  pestaña activa del formulario de cuenta
//   favoritos        ids de Mi lista (F7), de GET /api/favoritos; vacía sin sesión
//   alternarFavorito(id)   agrega o quita de Mi lista (PUT o DELETE); sin sesión abre el formulario
//   mostrarAviso(texto), cerrarAviso()   aviso flotante en español para errores que no tienen
//                    otro lugar en la pantalla (Mi lista, sesión, cerrar sesión)
const ContextoSesion = createContext(null)

export function SesionProvider({ children }) {
  const [yo, setYo] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [modoAuth, setModoAuth] = useState('login')
  const [authAbierto, setAuthAbierto] = useState(false)
  const [favoritos, setFavoritos] = useState([])
  const [aviso, setAviso] = useState(null)

  // getYo() ya convierte el 401 en null: sin sesión no es un error.
  // Si falla por otra razón (sin conexión, 500), se avisa y se conserva lo que había:
  // un error de red después de comprar no debe sacar al usuario de su sesión.
  const recargarYo = useCallback(async () => {
    try {
      const datos = await getYo()
      setYo(datos)
      return datos
    } catch (e) {
      setAviso(`No se pudo comprobar tu sesión. ${e.message}`)
      return undefined
    } finally {
      setCargandoSesion(false)
    }
  }, [])

  // Al abrir la página se pregunta quién está: así recargar (F5) conserva la sesión.
  useEffect(() => {
    recargarYo()
  }, [recargarYo])

  // Sin sesión, la ventana de cuenta se abre desde los botones de arriba a la derecha.
  const abrirModalAuth = useCallback((modo = 'login') => {
    setModoAuth(modo)
    setAuthAbierto(true)
  }, [])
  const cerrarModalAuth = useCallback(() => setAuthAbierto(false), [])

  // Mi lista (F7): se pide al backend cada vez que cambia el usuario; sin sesión queda vacía.
  const idUsuario = yo?.usuario?.id
  useEffect(() => {
    setFavoritos([])
    if (!idUsuario) return
    let vigente = true
    getFavoritos()
      .then((ids) => vigente && setFavoritos(ids))
      .catch((e) => vigente && setAviso(`No se pudo cargar Mi lista. ${e.message}`))
    return () => {
      vigente = false
    }
  }, [idUsuario])

  // Cambia el botón al instante y, si el backend falla, lo regresa como estaba y avisa.
  const alternarFavorito = useCallback(
    async (id) => {
      if (!yo) {
        abrirModalAuth('login')
        return
      }
      const estaba = favoritos.includes(id)
      setAviso(null)
      setFavoritos((actuales) => (estaba ? actuales.filter((x) => x !== id) : [id, ...actuales]))
      try {
        if (estaba) await quitarFavorito(id)
        else await agregarFavorito(id)
      } catch (e) {
        setFavoritos((actuales) => (estaba ? [id, ...actuales.filter((x) => x !== id)] : actuales.filter((x) => x !== id)))
        setAviso(`No se pudo ${estaba ? 'quitar de' : 'agregar a'} Mi lista. ${e.message}`)
      }
    },
    [yo, favoritos, abrirModalAuth],
  )
  const mostrarAviso = useCallback((texto) => setAviso(texto), [])
  const cerrarAviso = useCallback(() => setAviso(null), [])

  // Lanza el error si el backend no pudo cerrar la sesión, para que la pantalla lo muestre.
  const cerrarSesion = useCallback(async () => {
    await logout()
    setYo(null)
    setModoAuth('login')
    setAuthAbierto(false)
  }, [])

  const valor = useMemo(
    () => ({
      yo,
      cargandoSesion,
      recargarYo,
      abrirModalAuth,
      authAbierto,
      cerrarModalAuth,
      cerrarSesion,
      modoAuth,
      setModoAuth,
      favoritos,
      alternarFavorito,
      mostrarAviso,
      cerrarAviso,
    }),
    [yo, cargandoSesion, recargarYo, abrirModalAuth, authAbierto, cerrarModalAuth, cerrarSesion, modoAuth, favoritos, alternarFavorito, mostrarAviso, cerrarAviso],
  )
  return (
    <ContextoSesion.Provider value={valor}>
      {children}
      {aviso && (
        <div className="aviso aviso-error aviso-flotante" role="alert">
          {aviso}
          <button type="button" className="cerrar-aviso" onClick={cerrarAviso} aria-label="Cerrar aviso">
            ×
          </button>
        </div>
      )}
    </ContextoSesion.Provider>
  )
}

export function useAuth() {
  const valor = useContext(ContextoSesion)
  if (!valor) throw new Error('useAuth() debe usarse dentro de <SesionProvider>')
  return valor
}
