import { useEffect, useRef, useState } from 'react'
import { crearCompra, formatoFecha, formatoMoneda } from '../api.js'
import { useAuth } from '../sesion.jsx'
import ListaPlanes, { PERIODOS, nombrePeriodo, precioDe } from './ListaPlanes.jsx'
import { IconoCerrar } from './Iconos.jsx'

// Pantalla Planes (F4), también en /planes: precio mensual, cada 6 meses o anual, plan en curso,
// próximo plan y suscribirse o cambiar de plan. La compra es simulada: no se pide ningún dato de pago,
// y el precio y las fechas los pone el backend (el frontend solo envía plan y periodo).
//   onSinSesion: qué hacer si alguien sin sesión elige un plan (ir a crear la cuenta)
function PantallaPlanes({ onSinSesion }) {
  const { yo, recargarYo, abrirModalAuth } = useAuth()
  const [periodo, setPeriodo] = useState('mensual')
  const [eleccion, setEleccion] = useState(null) // plan que se está confirmando
  const [exito, setExito] = useState(null) // mensaje después de contratar

  const membresia = yo?.membresia ?? null
  const programadas = yo?.programadas ?? []
  // El plan nuevo empieza cuando termina el último plan contratado (el en curso o el último programado).
  const ultimo = programadas.at(-1) ?? membresia

  const etiquetaBoton = (plan) => {
    if (!membresia) return 'Suscribirme'
    return membresia.plan === plan.clave ? 'Extender plan' : 'Cambiar a este plan'
  }

  const elegir = (plan) => {
    if (!yo) {
      if (onSinSesion) onSinSesion()
      else abrirModalAuth('registro')
      return
    }
    setExito(null)
    setEleccion(plan)
  }

  const contratado = async (plan, compra) => {
    setEleccion(null)
    setExito(
      `¡Listo! Contrataste ${plan.nombre} (${nombrePeriodo(compra.periodo ?? periodo)}) por ${formatoMoneda(compra.monto)}. ` +
        `Empieza el ${formatoFecha(compra.vigenteDesde)} y termina el ${formatoFecha(compra.vigenteHasta)}`,
    )
    await recargarYo() // actualiza la barra y el plan en curso
  }

  return (
    <section className="vista-cuadricula planes pantalla-planes">
      <div className="encabezado">
        <h2>Planes</h2>
        <div className="pestanas periodo" role="group" aria-label="Periodo de pago">
          {PERIODOS.map((p) => (
            <button key={p.clave} type="button" aria-pressed={periodo === p.clave} onClick={() => setPeriodo(p.clave)}>
              {p.nombre}
            </button>
          ))}
        </div>
      </div>

      <p className="planes-nota">
        Cada plan incluye todo lo del anterior. Pagando 6 meses te regalamos uno, y el anual cuesta lo mismo que 10 meses.
        {membresia && ` Tu plan en curso es ${membresia.nombre}, vigente hasta el ${formatoFecha(membresia.vigenteHasta)}`}
      </p>

      {exito && (
        <p className="aviso aviso-exito" role="status">
          {exito}
        </p>
      )}

      {programadas.map((p) => (
        <p key={`${p.plan}-${p.vigenteDesde}`} className="aviso">
          Próximo plan: <strong>{p.nombre}</strong> ({nombrePeriodo(p.periodo)}) — Empieza el {formatoFecha(p.vigenteDesde)}
        </p>
      ))}

      <ListaPlanes
        periodo={periodo}
        membresia={membresia}
        renderAccion={(plan) => (
          <button
            type="button"
            className={`btn ${membresia?.plan === plan.clave ? 'btn-velo' : 'btn-claro'}`}
            onClick={() => elegir(plan)}
          >
            {etiquetaBoton(plan)}
          </button>
        )}
      />

      <ConfirmarPlan
        plan={eleccion}
        periodo={periodo}
        ultimo={ultimo}
        onCerrar={() => setEleccion(null)}
        onContratado={contratado}
      />
    </section>
  )
}

// Confirmación de la compra simulada. Explica cuándo empieza el plan nuevo antes de pagarlo.
function ConfirmarPlan({ plan, periodo, ultimo, onCerrar, onContratado }) {
  const dialogo = useRef(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const el = dialogo.current
    if (plan && !el.open) el.showModal()
    if (!plan && el.open) el.close()
    setError(null)
    setEnviando(false)
  }, [plan])

  const confirmar = async () => {
    setEnviando(true)
    setError(null)
    try {
      // Solo se envía qué plan y qué periodo: el monto y las fechas los calcula el backend.
      const compra = await crearCompra({ tipo: 'membresia', plan: plan.clave, periodo })
      await onContratado(plan, compra)
    } catch (e) {
      setError(e.message)
      setEnviando(false)
    }
  }

  const precio = plan ? precioDe(plan, periodo) : 0

  return (
    <dialog
      ref={dialogo}
      className="detalle sesion confirmar"
      aria-labelledby="confirmar-titulo"
      onClose={onCerrar}
      onClick={(e) => {
        if (e.target === e.currentTarget && !enviando) onCerrar()
      }}
    >
      {plan && (
        <div className="sesion-cuerpo">
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar" disabled={enviando}>
            <IconoCerrar />
          </button>
          <h2 id="confirmar-titulo">Suscribirme a {plan.nombre}</h2>

          <dl className="confirmar-datos">
            <div>
              <dt>Plan</dt>
              <dd>
                {plan.nombre} {nombrePeriodo(periodo)}
              </dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{formatoMoneda(precio)}</dd>
            </div>
          </dl>

          <p className="planes-nota">
            {ultimo
              ? `Ya tienes ${ultimo.nombre} hasta el ${formatoFecha(ultimo.vigenteHasta)}: ${plan.nombre} empezará automáticamente ese día, sin perder los días que ya pagaste.`
              : `${plan.nombre} empieza en cuanto confirmes.`}
          </p>
          <p className="planes-nota">Es una compra simulada: no se pide tarjeta ni ningún dato de pago.</p>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <div className="acciones">
            <button type="button" className="btn btn-claro" onClick={confirmar} disabled={enviando}>
              {enviando ? 'Un momento…' : 'Confirmar compra'}
            </button>
            <button type="button" className="btn btn-velo" onClick={onCerrar} disabled={enviando}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}

export default PantallaPlanes
