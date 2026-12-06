import { formatoFecha, formatoMoneda, getPlanes } from '../api.js'
import { useApi } from '../useApi.js'

// Lo que ofrece cada plan. Los planes son acumulativos: cada uno incluye los de abajo.
const BENEFICIOS = {
  plata: ['Películas y series seleccionadas del catálogo'],
  oro: ['Todo lo de Plata', 'Más títulos populares y mejor calificados'],
  diamante: ['Todo el catálogo, incluidos los estrenos'],
}

// Periodos de pago: el precio de cada uno viene del backend (semestral = 5 meses, anual = 10 meses).
export const PERIODOS = [
  { clave: 'mensual', nombre: 'Mensual', campo: 'precioMensual', sufijo: 'al mes' },
  { clave: 'semestral', nombre: '6 meses', campo: 'precioSemestral', sufijo: 'cada 6 meses' },
  { clave: 'anual', nombre: 'Anual', campo: 'precioAnual', sufijo: 'al año' },
]
const periodoDe = (clave) => PERIODOS.find((p) => p.clave === clave) ?? PERIODOS[0]
export const precioDe = (plan, periodo) => plan[periodoDe(periodo).campo]
export const nombrePeriodo = (periodo) => periodoDe(periodo).nombre.toLowerCase()

// Tarjetas de los planes (GET /api/planes). Los precios vienen del backend; aquí solo se muestran.
// La usan la página de inicio de sesión y la pantalla Planes (F4).
//   periodo:      'mensual' | 'semestral' | 'anual' para mostrar solo ese precio; sin él, el mensual y los otros dos abajo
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

              <p className="plan-precio">
                <strong>{formatoMoneda(precioDe(plan, periodo))}</strong> {periodoDe(periodo).sufijo}
              </p>
              <p className="plan-anual">
                {periodo === 'semestral'
                  ? `Pagas 5 meses de ${formatoMoneda(plan.precioMensual)}: uno gratis`
                  : periodo === 'anual'
                    ? `Pagas 10 meses de ${formatoMoneda(plan.precioMensual)}: dos gratis`
                    : `o ${formatoMoneda(plan.precioSemestral)} cada 6 meses · ${formatoMoneda(plan.precioAnual)} al año`}
              </p>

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
