import { formatoMoneda, getPlanes } from '../api.js'
import { useApi } from '../useApi.js'

// Lo que ofrece cada plan, además del número de títulos que da el backend. Los planes son acumulativos.
const BENEFICIOS = {
  plata: ['Películas y series seleccionadas del catálogo'],
  oro: ['Todo lo de Plata', 'Más títulos populares y mejor calificados'],
  diamante: ['Todo el catálogo', 'Incluye los estrenos'],
}

// Tarjetas de los planes con precio mensual y anual (de GET /api/planes).
// La usan la página de inicio de sesión y la vista «Planes».
//   enCurso: clave del plan en curso del usuario, para marcarlo (opcional)
function ListaPlanes({ enCurso }) {
  const planes = useApi(() => getPlanes(), 'planes')

  return (
    <>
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
            <h3>
              {plan.nombre}
              {enCurso === plan.clave && <span className="plan-actual">Tu plan</span>}
            </h3>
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
    </>
  )
}

export default ListaPlanes
