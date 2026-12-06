import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getYo, logout } from './api.js'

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
const ContextoSesion = createContext(null)

export function SesionProvider({ children }) {
  const [yo, setYo] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [modoAuth, setModoAuth] = useState('login')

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

  // Lanza el error si el backend no pudo cerrar la sesión, para que la pantalla lo muestre.
  const cerrarSesion = useCallback(async () => {
    await logout()
    setYo(null)
    setModoAuth('login')
  }, [])

  const valor = useMemo(
    () => ({ yo, cargandoSesion, recargarYo, abrirModalAuth, cerrarSesion, modoAuth, setModoAuth }),
    [yo, cargandoSesion, recargarYo, abrirModalAuth, cerrarSesion, modoAuth],
  )
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>
}

export function useAuth() {
  const valor = useContext(ContextoSesion)
  if (!valor) throw new Error('useAuth() debe usarse dentro de <SesionProvider>')
  return valor
}
