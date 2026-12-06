import { useState } from 'react'
import { login, registro } from '../api.js'
import { useAuth } from '../sesion.jsx'
import ListaPlanes from './ListaPlanes.jsx'

// Mismas reglas que el backend (server/validar.js). Se revisan antes de enviar para avisar
// sin esperar al servidor; si el servidor rechaza algo, se muestra su mensaje tal cual.
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validar({ nombre, email, password }, esRegistro) {
  const errores = {}
  if (esRegistro) {
    const limpio = (nombre ?? '').trim()
    if (limpio.length < 1 || limpio.length > 80) errores.nombre = 'Escribe tu nombre (de 1 a 80 caracteres).'
  }
  const correo = (email ?? '').trim()
  if (correo.length > 254 || !CORREO.test(correo)) errores.email = 'Escribe un correo válido.'
  const clave = password ?? ''
  if (clave.length < 8 || clave.length > 72) errores.password = 'La contraseña debe tener entre 8 y 72 caracteres.'
  return errores
}

// Campo del formulario con su mensaje de error debajo.
function Campo({ etiqueta, nombre, error, ayuda, ...props }) {
  const idMensaje = `${nombre}-mensaje`
  return (
    <label>
      {etiqueta}
      <input name={nombre} aria-invalid={error ? true : undefined} aria-describedby={idMensaje} {...props} />
      {error ? (
        <small id={idMensaje} className="campo-error">
          {error}
        </small>
      ) : (
        ayuda && (
          <small id={idMensaje} className="ayuda">
            {ayuda}
          </small>
        )
      )}
    </label>
  )
}

// Primera pantalla sin sesión (F3): iniciar sesión o crear cuenta y, abajo, los planes con su precio.
function PaginaSesion() {
  const { recargarYo, modoAuth: modo, setModoAuth } = useAuth()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)
  const [errores, setErrores] = useState({})

  const cambiarModo = (nuevo) => {
    setModoAuth(nuevo)
    setError(null)
    setErrores({})
  }

  const esRegistro = modo === 'registro'

  const enviar = async (e) => {
    e.preventDefault()
    const formulario = e.currentTarget
    const datos = Object.fromEntries(new FormData(formulario))
    setError(null)

    const encontrados = validar(datos, esRegistro)
    setErrores(encontrados)
    const primero = Object.keys(encontrados)[0]
    if (primero) {
      formulario.elements[primero].focus()
      return
    }

    setEnviando(true)
    try {
      const { email, password } = datos
      if (esRegistro) await registro({ nombre: datos.nombre.trim(), email: email.trim(), password })
      else await login({ email: email.trim(), password })
      // Con la sesión iniciada, App deja de mostrar esta página y entra al catálogo.
      const yo = await recargarYo()
      if (!yo) {
        setError('No se pudo iniciar la sesión. Intenta de nuevo.')
        setEnviando(false)
      }
    } catch (err) {
      setError(err.message)
      setEnviando(false)
    }
  }

  return (
    <main className="pagina-sesion">
      <h1 className="logo">
        Net<b>flis</b>
      </h1>

      <section className="sesion-cuerpo sesion-caja" aria-labelledby="sesion-titulo">
        <h2 id="sesion-titulo">{esRegistro ? 'Crear cuenta' : 'Iniciar sesión'}</h2>

        <div className="pestanas">
          <button type="button" aria-pressed={!esRegistro} onClick={() => cambiarModo('login')}>
            Iniciar sesión
          </button>
          <button type="button" aria-pressed={esRegistro} onClick={() => cambiarModo('registro')}>
            Crear cuenta
          </button>
        </div>

        {/* key reinicia los campos al cambiar de formulario; noValidate: los mensajes son los nuestros, en español */}
        <form key={modo} className="formulario" onSubmit={enviar} noValidate>
          {esRegistro && (
            <Campo etiqueta="Nombre" nombre="nombre" type="text" autoComplete="name" maxLength={80} error={errores.nombre} />
          )}
          <Campo etiqueta="Correo" nombre="email" type="email" autoComplete="email" maxLength={254} error={errores.email} />
          <Campo
            etiqueta="Contraseña"
            nombre="password"
            type="password"
            autoComplete={esRegistro ? 'new-password' : 'current-password'}
            maxLength={72}
            error={errores.password}
            ayuda={esRegistro ? 'De 8 a 72 caracteres.' : null}
          />

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-claro" disabled={enviando}>
            {enviando ? 'Un momento…' : esRegistro ? 'Crear cuenta' : 'Iniciar sesión'}
          </button>
        </form>
      </section>

      <section className="planes" aria-labelledby="planes-titulo">
        <h2 id="planes-titulo">Planes</h2>
        <p className="planes-nota">
          Cada plan incluye todo lo del anterior. Lo que tu plan no incluya lo puedes comprar o rentar por 48 horas.
        </p>
        <ListaPlanes />
      </section>
    </main>
  )
}

export default PaginaSesion
