import { useState } from 'react'
import { formatoMoneda, getPlanes, login, registro } from '../api.js'
import { useApi } from '../useApi.js'

// Lo que ofrece cada plan, además del número de títulos que da el backend. Los planes son acumulativos.
const BENEFICIOS = {
  plata: ['Películas y series seleccionadas del catálogo'],
  oro: ['Todo lo de Plata', 'Más títulos populares y mejor calificados'],
  diamante: ['Todo el catálogo', 'Incluye los estrenos'],
}

// Primera pantalla sin sesión (F3): iniciar sesión o crear cuenta y, abajo, los planes con su precio.
// Las reglas son las del backend: nombre de 1 a 80 caracteres, correo de hasta 254
// y contraseña de 8 a 72. Si el backend rechaza algo, se muestra su mensaje tal cual.
//   onEntrar: se llama con { usuario } cuando la sesión quedó iniciada
function PaginaSesion({ onEntrar }) {
  const [modo, setModo] = useState('login') // 'login' | 'registro'
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)
  const planes = useApi(() => getPlanes(), 'planes')

  const cambiarModo = (nuevo) => {
    setModo(nuevo)
    setError(null)
  }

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
      setEnviando(false)
    }
  }

  const esRegistro = modo === 'registro'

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
      </section>

      <section className="planes" aria-labelledby="planes-titulo">
        <h2 id="planes-titulo">Planes</h2>
        <p className="planes-nota">
          Cada plan incluye todo lo del anterior. Lo que tu plan no incluya lo puedes comprar o rentar por 48 horas.
        </p>

        {planes.error && (
          <p className="planes-nota" role="alert">
            No se pudieron cargar los planes. {planes.error}
          </p>
        )}
        {planes.cargando && (
          <p className="planes-nota" role="status">
            Cargando planes…
          </p>
        )}

        <ul className="planes-lista">
          {(planes.datos ?? []).map((plan) => (
            <li key={plan.clave} className={`plan plan-${plan.clave}`}>
              <h3>{plan.nombre}</h3>
              <p className="plan-precio">
                <strong>{formatoMoneda(plan.precioMensual)}</strong> al mes
              </p>
              <p className="plan-anual">o {formatoMoneda(plan.precioAnual)} al año</p>
              <ul className="plan-beneficios">
                {(BENEFICIOS[plan.clave] ?? []).map((texto) => (
                  <li key={texto}>{texto}</li>
                ))}
                <li>{plan.titulosIncluidos} títulos incluidos</li>
              </ul>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

export default PaginaSesion
