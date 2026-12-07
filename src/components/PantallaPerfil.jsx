import { useEffect, useRef, useState } from 'react'
import { cancelarPlan, formatoFecha } from '../api.js'
import { useAuth } from '../sesion.jsx'
import HistorialCompras from './HistorialCompras.jsx'
import { nombrePeriodo } from './ListaPlanes.jsx'
import { IconoCerrar } from './Iconos.jsx'

// Perfil: datos de la cuenta, plan (cambiar o cancelar), títulos comprados y rentados, e historial.
//   catalogo:    para mostrar el nombre de los títulos comprados y rentados
//   onVerPlanes: ir a Planes para contratar, cambiar o extender
function PantallaPerfil({ catalogo, onVerPlanes }) {
  const { yo, recargarYo } = useAuth()
  const [cancelando, setCancelando] = useState(false)
  const [version, setVersion] = useState(0) // vuelve a pedir el historial después de cancelar
  const [aviso, setAviso] = useState(null)

  const { usuario, membresia, programadas = [], comprados = [], rentas = [] } = yo
  const nombre = (id) => catalogo.find((t) => t.id === id)?.title ?? id
  const tienePlan = Boolean(membresia) || programadas.length > 0

  const cancelado = async () => {
    setCancelando(false)
    setAviso('Cancelaste tu plan. Puedes contratar otro cuando quieras.')
    setVersion((v) => v + 1)
    await recargarYo()
  }

  return (
    <section className="vista-cuadricula perfil">
      <div className="perfil-cabecera">
        <span className="avatar" aria-hidden="true">
          {usuario.nombre.trim()[0]?.toUpperCase()}
        </span>
        <div>
          <h2>{usuario.nombre}</h2>
          <p>{usuario.email}</p>
        </div>
      </div>

      {aviso && (
        <p className="aviso aviso-exito" role="status">
          {aviso}
        </p>
      )}

      <div className={`perfil-bloque bloque-${membresia?.plan ?? 'sin-plan'}`}>
        <h3>Mi plan</h3>
        {membresia ? (
          <p>
            Tienes <strong className={`texto-plan texto-${membresia.plan}`}>{membresia.nombre}</strong> (
            {nombrePeriodo(membresia.periodo)}), vigente hasta el {formatoFecha(membresia.vigenteHasta)}
          </p>
        ) : (
          <p>No tienes un plan en curso. Sin plan, cada título se compra o se renta.</p>
        )}
        {programadas.map((p) => (
          <p key={`${p.plan}-${p.vigenteDesde}`} className="aviso">
            Próximo plan: <strong>{p.nombre}</strong> ({nombrePeriodo(p.periodo)}), del {formatoFecha(p.vigenteDesde)} al{' '}
            {formatoFecha(p.vigenteHasta)}
          </p>
        ))}
        <div className="acciones">
          <button type="button" className="btn btn-rojo" onClick={onVerPlanes}>
            {tienePlan ? 'Cambiar o extender plan' : 'Ver planes'}
          </button>
          {tienePlan && (
            <button type="button" className="btn btn-velo" onClick={() => setCancelando(true)}>
              Cancelar plan
            </button>
          )}
        </div>
      </div>

      <div className="perfil-bloque">
        <h3>Mis títulos</h3>
        {comprados.length === 0 && rentas.length === 0 ? (
          <p className="planes-nota">Aún no has comprado ni rentado títulos.</p>
        ) : (
          <ul className="perfil-titulos">
            {comprados.map((id) => (
              <li key={`c-${id}`}>
                <strong>{nombre(id)}</strong> <span>Comprado · para siempre</span>
              </li>
            ))}
            {rentas.map((r) => (
              <li key={`r-${r.tituloId}`}>
                <strong>{nombre(r.tituloId)}</strong>{' '}
                <span>
                  {r.iniciadaEn
                    ? `Rentado hasta el ${formatoFecha(r.vigenteHasta)}`
                    : `Rentado · tienes hasta el ${formatoFecha(r.vigenteHasta)} para empezar`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="perfil-bloque">
        <h3>Historial de compras</h3>
        <HistorialCompras catalogo={catalogo} onVerPlanes={onVerPlanes} version={version} />
      </div>

      <ConfirmarCancelacion
        abierto={cancelando}
        membresia={membresia}
        programadas={programadas}
        onCerrar={() => setCancelando(false)}
        onCancelado={cancelado}
      />
    </section>
  )
}

// Confirmación antes de cancelar: explica qué pasa con el plan en curso y con los programados.
function ConfirmarCancelacion({ abierto, membresia, programadas, onCerrar, onCancelado }) {
  const dialogo = useRef(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const el = dialogo.current
    if (abierto && !el.open) el.showModal()
    if (!abierto && el.open) el.close()
    setError(null)
    setEnviando(false)
  }, [abierto])

  const confirmar = async () => {
    setEnviando(true)
    setError(null)
    try {
      await cancelarPlan()
      await onCancelado()
    } catch (e) {
      setError(e.message)
      setEnviando(false)
    }
  }

  return (
    <dialog
      ref={dialogo}
      className="detalle confirmar"
      aria-labelledby="cancelar-titulo"
      onClose={onCerrar}
      onClick={(e) => {
        if (e.target === e.currentTarget && !enviando) onCerrar()
      }}
    >
      {abierto && (
        <div className="sesion-cuerpo">
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar" disabled={enviando}>
            <IconoCerrar />
          </button>
          <h2 id="cancelar-titulo">Cancelar plan</h2>
          <p className="planes-nota">
            {membresia
              ? `Tu plan ${membresia.nombre} termina en este momento y dejarás de ver lo que incluye.`
              : 'Tu plan todavía no empieza: ya no se activará.'}
            {programadas.length > 0 && ' Los planes programados también se cancelan.'} Lo que compraste o rentaste se
            queda contigo.
          </p>
          <p className="planes-nota">Es una compra simulada: no hay reembolso.</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="acciones">
            <button type="button" className="btn btn-rojo" onClick={confirmar} disabled={enviando}>
              {enviando ? 'Un momento…' : 'Sí, cancelar plan'}
            </button>
            <button type="button" className="btn btn-velo" onClick={onCerrar} disabled={enviando}>
              Volver
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}

export default PantallaPerfil
