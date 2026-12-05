import { formatoFecha, formatoMoneda, getPlanes } from '../api.js'
import { useApi } from '../useApi.js'

// Lo que ofrece cada plan. Los planes son acumulativos: cada uno incluye los de abajo.
const BENEFICIOS = {
  plata: ['Películas y series seleccionadas del catálogo'],
  oro: ['Todo lo de Plata', 'Más títulos populares y mejor calificados'],
  diamante: ['Todo el catálogo, incluidos los estrenos'],
}

// Tarjetas de los planes (GET /api/planes). Los precios vienen del backend; aquí solo se muestran.
// La usan la página de inicio de sesión y la pantalla Planes (F4).
//   periodo:      'mensual' | 'anual' para mostrar solo ese precio; sin él se muestran los dos
//   membresia:    plan en curso del usuario (yo.membresia), para marcar su tarjeta
//   renderAccion: (plan) => botón de la tarjeta (opcional)
function ListaPlanes({ periodo, membresia, renderAccion }) {
  const planes = useApi(() => getPlanes(), 'planes')

  return (
    <>
      {planes.error && (
        <div className="planes-nota" role="alert">
          No se pudieron cargar los planes. {planes.error}{' '}
          <button type="button" className="enlace" onClick={planes.reintentar}>
            Reintentar
          </button>
        </div>
      )}
      {planes.cargando && (
        <p className="planes-nota" role="status">
          Cargando planes…
        </p>
      )}

      <ul className="planes-lista">
        {(planes.datos ?? []).map((plan) => {
          const enCurso = membresia?.plan === plan.clave
          return (
            <li key={plan.clave} className={`plan plan-${plan.clave}${enCurso ? ' en-curso' : ''}`}>
              <h3>
                {plan.nombre}
                {enCurso && <span className="plan-actual">Plan en curso</span>}
              </h3>

              {periodo ? (
                <>
                  <p className="plan-precio">
                    <strong>{formatoMoneda(periodo === 'anual' ? plan.precioAnual : plan.precioMensual)}</strong>{' '}
                    {periodo === 'anual' ? 'al año' : 'al mes'}
                  </p>
                  <p className="plan-anual">
                    {periodo === 'anual'
                      ? `Lo mismo que 10 meses de ${formatoMoneda(plan.precioMensual)}`
                      : `o ${formatoMoneda(plan.precioAnual)} al año`}
                  </p>
                </>
              ) : (
                <>
                  <p className="plan-precio">
                    <strong>{formatoMoneda(plan.precioMensual)}</strong> al mes
                  </p>
                  <p className="plan-anual">o {formatoMoneda(plan.precioAnual)} al año</p>
                </>
              )}

              <ul className="plan-beneficios">
                {(BENEFICIOS[plan.clave] ?? []).map((texto) => (
                  <li key={texto}>{texto}</li>
                ))}
                <li>Incluye {plan.titulosIncluidos} títulos del catálogo</li>
              </ul>

              {enCurso && <p className="plan-vigencia">Vigente hasta el {formatoFecha(membresia.vigenteHasta)}</p>}
              {renderAccion && <div className="plan-accion">{renderAccion(plan)}</div>}
            </li>
          )
        })}
      </ul>
    </>
  )
}

export default ListaPlanes
