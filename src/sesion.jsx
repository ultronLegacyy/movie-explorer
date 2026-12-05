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
//   abrirModalAuth(modo)  muestra el formulario de cuenta: 'login' (por defecto) o 'registro'
//   cerrarSesion()   cierra la sesión en el backend y deja yo en null
//   modoAuth, setModoAuth  pestaña activa del formulario de cuenta
//   favoritos        ids de Mi lista (F7), de GET /api/favoritos; vacía sin sesión
//   alternarFavorito(id)   agrega o quita de Mi lista (PUT o DELETE); sin sesión abre el formulario
//   avisoFavoritos, cerrarAvisoFavoritos   mensaje si el backend no pudo guardar Mi lista
const ContextoSesion = createContext(null)

export function SesionProvider({ children }) {
  const [yo, setYo] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [modoAuth, setModoAuth] = useState('login')
  const [favoritos, setFavoritos] = useState([])
  const [avisoFavoritos, setAvisoFavoritos] = useState(null)

  // getYo() ya convierte el 401 en null: sin sesión no es un error.
  const recargarYo = useCallback(async () => {
    let datos
    try {
      datos = await getYo()
    } catch {
      datos = null // sin conexión se trata como visitante; el formulario mostrará el error al intentar entrar
    }
    setYo(datos)
    setCargandoSesion(false)
    return datos
  }, [])

  // Al abrir la página se pregunta quién está: así recargar (F5) conserva la sesión.
  useEffect(() => {
    recargarYo()
  }, [recargarYo])

  // Sin sesión, el formulario de cuenta es la primera pantalla: aquí solo se elige la pestaña
  // y se sube al inicio de la página para que se vea.
  const abrirModalAuth = useCallback((modo = 'login') => {
    setModoAuth(modo)
    window.scrollTo({ top: 0 })
  }, [])

  // Mi lista (F7): se pide al backend cada vez que cambia el usuario; sin sesión queda vacía.
  const idUsuario = yo?.usuario?.id
  useEffect(() => {
    setFavoritos([])
    setAvisoFavoritos(null)
    if (!idUsuario) return
    let vigente = true
    getFavoritos()
      .then((ids) => vigente && setFavoritos(ids))
      .catch((e) => vigente && setAvisoFavoritos(`No se pudo cargar Mi lista. ${e.message}`))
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
      setAvisoFavoritos(null)
      setFavoritos((actuales) => (estaba ? actuales.filter((x) => x !== id) : [id, ...actuales]))
      try {
        if (estaba) await quitarFavorito(id)
        else await agregarFavorito(id)
      } catch (e) {
        setFavoritos((actuales) => (estaba ? [id, ...actuales.filter((x) => x !== id)] : actuales.filter((x) => x !== id)))
        setAvisoFavoritos(`No se pudo ${estaba ? 'quitar de' : 'agregar a'} Mi lista. ${e.message}`)
      }
    },
    [yo, favoritos, abrirModalAuth],
  )
  const cerrarAvisoFavoritos = useCallback(() => setAvisoFavoritos(null), [])

  // Lanza el error si el backend no pudo cerrar la sesión, para que la pantalla lo muestre.
  const cerrarSesion = useCallback(async () => {
    await logout()
    setYo(null)
    setModoAuth('login')
  }, [])

  const valor = useMemo(
    () => ({
      yo,
      cargandoSesion,
      recargarYo,
      abrirModalAuth,
      cerrarSesion,
      modoAuth,
      setModoAuth,
      favoritos,
      alternarFavorito,
      avisoFavoritos,
      cerrarAvisoFavoritos,
    }),
    [yo, cargandoSesion, recargarYo, abrirModalAuth, cerrarSesion, modoAuth, favoritos, alternarFavorito, avisoFavoritos, cerrarAvisoFavoritos],
  )
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>
}

export function useAuth() {
  const valor = useContext(ContextoSesion)
  if (!valor) throw new Error('useAuth() debe usarse dentro de <SesionProvider>')
  return valor
}
