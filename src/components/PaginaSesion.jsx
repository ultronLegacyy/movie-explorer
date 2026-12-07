import { useEffect, useRef, useState } from 'react'
import { login, registro } from '../api.js'
import { useAuth } from '../sesion.jsx'
import { IconoCerrar } from './Iconos.jsx'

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

// Fondo: las miniaturas de todo el catálogo en filas que se desplazan sin parar.
// Cada fila va repetida dos veces para que la animación dé la vuelta sin saltos.
const FILAS_MOSAICO = 4

function Mosaico({ items }) {
  if (items.length === 0) return null
  const filas = Array.from({ length: FILAS_MOSAICO }, (_, f) => items.filter((_, i) => i % FILAS_MOSAICO === f))
  return (
    <div className="mosaico" aria-hidden="true">
      {filas.map((fila, f) => (
        <div key={f} className={`mosaico-fila${f % 2 ? ' inversa' : ''}`} style={{ '--duracion': `${90 + f * 15}s` }}>
          {[...fila, ...fila].map((item, i) => (
            <img key={`${item.id}-${i}`} src={item.imagen} alt="" width="480" height="360" />
          ))}
        </div>
      ))}
    </div>
  )
}

// Primera pantalla sin sesión (F3): arriba a la derecha, Iniciar sesión y Crear cuenta (abren la ventana
// con el formulario); al centro, la invitación a suscribirse que lleva a /planes. De fondo, el mosaico.
//   catalogo:    títulos para el mosaico (GET /api/titulos no pide sesión)
//   onVerPlanes: ir a /planes
function PaginaSesion({ catalogo = [], onVerPlanes }) {
  const { recargarYo, modoAuth: modo, setModoAuth, abrirModalAuth, authAbierto, cerrarModalAuth } = useAuth()
  const dialogo = useRef(null)

  // La ventana se abre desde los botones de arriba o desde /planes (al elegir un plan sin cuenta)
  useEffect(() => {
    const el = dialogo.current
    if (authAbierto && !el.open) {
      el.showModal()
      el.querySelector('input')?.focus()
    }
    if (!authAbierto && el.open) el.close()
  }, [authAbierto, modo])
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
      <Mosaico items={catalogo} />

      <header className="sesion-barra">
        <h1 className="logo">
          Net<b>flis</b>
        </h1>
        <div className="sesion-botones">
          <button type="button" className="btn-cuenta" onClick={() => abrirModalAuth('login')}>
            Iniciar sesión
          </button>
          <button type="button" className="btn btn-rojo" onClick={() => abrirModalAuth('registro')}>
            Crear cuenta
          </button>
        </div>
      </header>

      <section className="bienvenida" aria-labelledby="bienvenida-titulo">
        <h2 id="bienvenida-titulo">Películas y series sin límites</h2>
        <p>
          Elige Plata, Oro o Diamante y paga cada mes, cada 6 meses o cada año. Lo que tu plan no incluya lo puedes
          comprar o rentar.
        </p>
        <button type="button" className="btn btn-rojo btn-grande" onClick={onVerPlanes}>
          Ver planes
        </button>
      </section>

      <dialog
        ref={dialogo}
        className="detalle sesion-ventana"
        aria-labelledby="sesion-titulo"
        onClose={cerrarModalAuth}
        onClick={(e) => {
          if (e.target === e.currentTarget && !enviando) cerrarModalAuth()
        }}
      >
        <div className="sesion-cuerpo">
          <button type="button" className="cerrar" onClick={cerrarModalAuth} aria-label="Cerrar">
            <IconoCerrar />
          </button>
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

            <button type="submit" className="btn btn-rojo" disabled={enviando}>
              {enviando ? 'Un momento…' : esRegistro ? 'Crear cuenta' : 'Iniciar sesión'}
            </button>
          </form>
        </div>
      </dialog>
    </main>
  )
}

export default PaginaSesion
