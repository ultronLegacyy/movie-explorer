import { formatoFecha, formatoMoneda, getCompras } from '../api.js'
import { useAuth } from '../sesion.jsx'
import { useApi } from '../useApi.js'
import EstadoCarga from './EstadoCarga.jsx'

// Concepto y vigencia de cada movimiento del historial (F8). Las fechas y montos vienen del backend.
//   catalogo: para saber si un título comprado es película o serie (la compra solo trae el nombre)
function describir(compra, catalogo) {
  const ahora = new Date()
  const periodo = (desde, hasta) => `Del ${formatoFecha(desde)} al ${formatoFecha(hasta)}`

  if (compra.tipo === 'compra') {
    const tipo = catalogo.find((t) => t.title === compra.titulo)?.type
    const clase = tipo === 'movie' ? 'película' : tipo === 'series' ? 'serie' : 'título'
    return { concepto: `Compra de ${clase}: ${compra.titulo}`, vigencia: 'Para siempre' }
  }

  if (compra.tipo === 'renta') {
    const sinEmpezar = !compra.vigenteDesde || new Date(compra.vigenteDesde) > ahora
    return {
      concepto: `Renta: ${compra.titulo}`,
      vigencia: sinEmpezar
        ? `Sin empezar (hasta ${formatoFecha(compra.vigenteHasta)})`
        : periodo(compra.vigenteDesde, compra.vigenteHasta),
    }
  }

  // Membresía: si todavía no empieza, se destaca la fecha de inicio.
  const programada = new Date(compra.vigenteDesde) > ahora
  return {
    concepto: `Plan ${compra.plan} (${compra.periodo})`,
    vigencia: programada
      ? `Empieza el ${formatoFecha(compra.vigenteDesde)} (hasta ${formatoFecha(compra.vigenteHasta)})`
      : periodo(compra.vigenteDesde, compra.vigenteHasta),
    destacada: programada,
  }
}

// Pantalla «Mis compras» (F8): historial del usuario, del más reciente al más antiguo.
//   onVerPlanes: lleva a Planes desde el historial vacío
function PantallaCompras({ catalogo, onVerPlanes }) {
  const { yo, abrirModalAuth } = useAuth()
  const compras = useApi(() => getCompras(), `compras:${yo?.usuario?.id}`, { activo: Boolean(yo) })

  let cuerpo
  if (!yo) {
    cuerpo = (
      <div className="vacio">
        <strong>Inicia sesión</strong>
        Para ver tus compras, rentas y planes necesitas iniciar sesión.
        <div className="vacio-acciones">
          <button type="button" className="btn btn-claro" onClick={() => abrirModalAuth('login')}>
            Iniciar sesión
          </button>
        </div>
      </div>
    )
  } else if (compras.cargando || compras.error) {
    cuerpo = <EstadoCarga error={compras.error} onReintentar={compras.reintentar} mensaje="Cargando tus compras…" />
  } else if (compras.datos.length === 0) {
    cuerpo = (
      <div className="vacio">
        <strong>Todavía no tienes compras</strong>
        Cuando contrates un plan, compres o rentes un título, aparecerá aquí.
        <div className="vacio-acciones">
          <button type="button" className="btn btn-claro" onClick={onVerPlanes}>
            Ver planes
          </button>
        </div>
      </div>
    )
  } else {
    cuerpo = (
      <table className="historial">
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Concepto</th>
            <th scope="col">Vigencia</th>
            <th scope="col" className="monto">
              Monto
            </th>
          </tr>
        </thead>
        <tbody>
          {compras.datos.map((compra) => {
            const { concepto, vigencia, destacada } = describir(compra, catalogo)
            return (
              <tr key={compra.id}>
                <td data-etiqueta="Fecha">{formatoFecha(compra.compradaEn)}</td>
                <td data-etiqueta="Concepto">{concepto}</td>
                <td data-etiqueta="Vigencia" className={destacada ? 'vigencia-destacada' : undefined}>
                  {vigencia}
                </td>
                <td data-etiqueta="Monto" className="monto">
                  {formatoMoneda(compra.monto)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  return (
    <section className="vista-cuadricula">
      <div className="encabezado">
        <h2>Mis compras</h2>
      </div>
      {cuerpo}
    </section>
  )
}

export default PantallaCompras
