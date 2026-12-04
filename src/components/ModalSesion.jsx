import { useEffect, useRef, useState } from 'react'
import { IconoCerrar } from './Iconos.jsx'
import { login, registro } from '../api.js'

// Ventana con los dos formularios de cuenta (F3): iniciar sesión y crear cuenta.
// Las reglas son las del backend: nombre de 1 a 80 caracteres, correo de hasta 254
// y contraseña de 8 a 72. Si el backend rechaza algo, se muestra su mensaje tal cual.
//   modo:      'login' | 'registro' | null (cerrada)
//   onEntrar:  se llama con { usuario } cuando la sesión quedó iniciada
function ModalSesion({ modo, onModo, onCerrar, onEntrar }) {
  const dialogo = useRef(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const el = dialogo.current
    if (modo && !el.open) {
      el.showModal()
      el.querySelector('input')?.focus() // al abrir, el cursor va al primer campo
    }
    if (!modo && el.open) el.close()
    setError(null)
  }, [modo])

  const enviar = async (e) => {
    e.preventDefault()
    const datos = Object.fromEntries(new FormData(e.currentTarget))
    setEnviando(true)
    setError(null)
    try {
      const respuesta = modo === 'registro' ? await registro(datos) : await login(datos)
      await onEntrar(respuesta)
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  const esRegistro = modo === 'registro'

  return (
    <dialog
      ref={dialogo}
      className="detalle sesion"
      aria-labelledby="sesion-titulo"
      onClose={onCerrar}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      {modo && (
        <div className="sesion-cuerpo">
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">
            <IconoCerrar />
          </button>

          <h2 id="sesion-titulo">{esRegistro ? 'Crear cuenta' : 'Iniciar sesión'}</h2>

          <div className="pestanas">
            <button type="button" aria-pressed={!esRegistro} onClick={() => onModo('login')}>
              Iniciar sesión
            </button>
            <button type="button" aria-pressed={esRegistro} onClick={() => onModo('registro')}>
              Crear cuenta
            </button>
          </div>

          {/* key reinicia los campos al cambiar de formulario */}
          <form key={modo} className="formulario" onSubmit={enviar}>
            {esRegistro && (
              <label>
                Nombre
                <input name="nombre" type="text" autoComplete="name" required maxLength={80} />
              </label>
            )}
            <label>
              Correo
              <input name="email" type="email" autoComplete="email" required maxLength={254} />
            </label>
            <label>
              Contraseña
              <input
                name="password"
                type="password"
                autoComplete={esRegistro ? 'new-password' : 'current-password'}
                required
                minLength={esRegistro ? 8 : undefined}
                maxLength={72}
                aria-describedby={esRegistro ? 'ayuda-password' : undefined}
              />
              {esRegistro && (
                <small id="ayuda-password" className="ayuda">
                  De 8 a 72 caracteres.
                </small>
              )}
            </label>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-claro" disabled={enviando}>
              {enviando ? 'Un momento…' : esRegistro ? 'Crear cuenta' : 'Iniciar sesión'}
            </button>
          </form>
        </div>
      )}
    </dialog>
  )
}

export default ModalSesion
