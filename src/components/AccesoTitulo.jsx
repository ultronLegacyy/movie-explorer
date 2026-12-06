import { useEffect, useRef, useState } from 'react'
import { crearCompra, formatoFecha, formatoMoneda, verTitulo } from '../api.js'
import { obtenerAcceso } from '../acceso.js'
import { useAuth } from '../sesion.jsx'
import { IconoCerrar } from './Iconos.jsx'

// Botones del detalle según la regla de acceso (F5) y la reproducción simulada (F6).
// Los precios los manda el backend en el título; al comprar o rentar solo se envían tipo y tituloId.
//   titulo:   título completo (con plan, precioCompra y precioRenta)
//   onVistas: se llama con el nuevo número de vistas después de «Ver ahora»
function AccesoTitulo({ titulo, onVistas }) {
  const { yo, recargarYo, abrirModalAuth } = useAuth()
  const [enviando, setEnviando] = useState(null) // 'compra' | 'renta' | 'ver' mientras espera al backend
  const [aviso, setAviso] = useState(null) // { tipo: 'exito' | 'error', texto }
  const [confirmando, setConfirmando] = useState(false) // aviso de las 48 horas
  const [reproduciendo, setReproduciendo] = useState(false)

  const acceso = obtenerAcceso(titulo, yo)

  // Al cambiar de título (por ejemplo, desde «Títulos parecidos») se limpian los avisos.
  useEffect(() => {
    setAviso(null)
    setConfirmando(false)
    setReproduciendo(false)
  }, [titulo.id])

  const pagar = async (tipo) => {
    if (!yo) {
      abrirModalAuth('login')
      return
    }
    setEnviando(tipo)
    setAviso(null)
    try {
      const compra = await crearCompra({ tipo, tituloId: titulo.id })
      setAviso({
        tipo: 'exito',
        texto:
          tipo === 'compra'
            ? `Compraste ${titulo.title} por ${formatoMoneda(compra.monto)}. Ya es tuyo.`
            : `Rentaste ${titulo.title} por ${formatoMoneda(compra.monto)}. Tienes hasta el ${formatoFecha(compra.vigenteHasta)} para empezar a verla; al empezar tendrás 48 horas.`,
      })
      await recargarYo()
    } catch (e) {
      setAviso({ tipo: 'error', texto: e.message })
    } finally {
      setEnviando(null)
    }
  }

  // «Ver ahora»: en una renta sin empezar, primero el aviso de las 48 horas.
  const pedirVer = () => {
    setAviso(null)
    if (acceso.estado === 'renta-sin-empezar') setConfirmando(true)
    else ver()
  }

  const ver = async () => {
    setConfirmando(false)
    setEnviando('ver')
    try {
      const { vistas } = await verTitulo(titulo.id)
      onVistas(vistas)
      setReproduciendo(true)
      await recargarYo() // una renta que empieza pasa a «Rentado hasta …»
    } catch (e) {
      setAviso({ tipo: 'error', texto: e.message })
    } finally {
      setEnviando(null)
    }
  }

  const leyenda = {
    comprado: 'Ya es tuyo',
    'renta-sin-empezar': `Rentado: tienes hasta el ${formatoFecha(acceso.vigenteHasta)} para empezar`,
    rentado: `Rentado hasta el ${formatoFecha(acceso.vigenteHasta)}`,
    incluido: `Incluido en tu plan ${yo?.membresia?.nombre}`,
  }[acceso.estado]

  const puedePagar = acceso.estado === 'sin-sesion' || acceso.estado === 'sin-acceso'

  return (
    <div className="acceso">
      {puedePagar ? (
        <>
          <div className="acciones">
            <button type="button" className="btn btn-claro" onClick={() => pagar('compra')} disabled={enviando !== null}>
              {enviando === 'compra' ? 'Comprando…' : `Comprar ${formatoMoneda(titulo.precioCompra)}`}
            </button>
            <button type="button" className="btn btn-velo" onClick={() => pagar('renta')} disabled={enviando !== null}>
              {enviando === 'renta' ? 'Rentando…' : `Rentar ${formatoMoneda(titulo.precioRenta)}`}
            </button>
          </div>
          <p className="acceso-leyenda">
            {acceso.estado === 'sin-sesion'
              ? 'Inicia sesión para comprar o rentar.'
              : yo.membresia
                ? `Tu plan no incluye este título (viene en ${titulo.plan.nombre}). Cómpralo para siempre o réntalo: tienes 48 horas desde que empiezas a verlo.`
                : `Aún no tienes un plan: este título viene desde ${titulo.plan.nombre}. Cómpralo para siempre o réntalo: tienes 48 horas desde que empiezas a verlo.`}
          </p>
        </>
      ) : (
        <>
          <div className="acciones">
            <button type="button" className="btn btn-claro" onClick={pedirVer} disabled={enviando !== null}>
              ▶ {enviando === 'ver' ? 'Un momento…' : 'Ver ahora'}
            </button>
          </div>
          <p className="acceso-leyenda acceso-ok">{leyenda}</p>
        </>
      )}

      {aviso && (
        <p className={`aviso${aviso.tipo === 'exito' ? ' aviso-exito' : ' aviso-error'}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
          {aviso.texto}
        </p>
      )}

      <AvisoRenta abierto={confirmando} onCancelar={() => setConfirmando(false)} onComenzar={ver} />
      <Reproductor titulo={reproduciendo ? titulo : null} onCerrar={() => setReproduciendo(false)} />
    </div>
  )
}

// Abre o cierra un <dialog> según "abierto".
function useDialogo(abierto) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (abierto && !el.open) el.showModal()
    if (!abierto && el.open) el.close()
  }, [abierto])
  return ref
}

// Aviso antes de empezar una renta (F6): al empezar corren las 48 horas.
function AvisoRenta({ abierto, onCancelar, onComenzar }) {
  const dialogo = useDialogo(abierto)
  return (
    <dialog ref={dialogo} className="detalle confirmar" aria-labelledby="aviso-renta-titulo" onClose={onCancelar}>
      <div className="sesion-cuerpo">
        <h2 id="aviso-renta-titulo">Empezar la renta</h2>
        <p className="planes-nota">Al empezar tendrás 48 horas para terminarla. ¿Deseas iniciar la reproducción ahora?</p>
        <div className="acciones">
          <button type="button" className="btn btn-claro" onClick={onComenzar}>
            Comenzar a ver
          </button>
          <button type="button" className="btn btn-velo" onClick={onCancelar}>
            Cancelar
          </button>
        </div>
      </div>
    </dialog>
  )
}

const DURACION_SIMULADA = 20 // segundos que tarda la barra en llenarse

// Reproductor simulado (F6): no hay video, solo el fondo del título y una barra de progreso.
function Reproductor({ titulo, onCerrar }) {
  const dialogo = useDialogo(titulo !== null)
  const [segundos, setSegundos] = useState(0)

  useEffect(() => {
    if (!titulo) return
    setSegundos(0)
    const id = setInterval(() => setSegundos((s) => Math.min(s + 1, DURACION_SIMULADA)), 1000)
    return () => clearInterval(id)
  }, [titulo])

  const avance = Math.round((segundos / DURACION_SIMULADA) * 100)

  return (
    <dialog ref={dialogo} className="reproductor" aria-labelledby="reproductor-titulo" onClose={onCerrar}>
      {titulo && (
        <>
          <img src={titulo.imagen} alt="" width="1280" height="720" />
          <div className="reproductor-capa">
            <button type="button" className="btn btn-velo reproductor-cerrar" onClick={onCerrar}>
              <IconoCerrar /> Cerrar reproductor
            </button>
            <div className="reproductor-info">
              <p className="reproductor-estado" role="status">
                {avance < 100 ? 'Reproduciendo…' : 'Fin de la reproducción simulada'}
              </p>
              <h2 id="reproductor-titulo">{titulo.title}</h2>
              <div
                className="reproductor-barra"
                role="progressbar"
                aria-label="Avance de la reproducción"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={avance}
              >
                <span style={{ width: `${avance}%` }} />
              </div>
              <p className="reproductor-nota">Reproducción simulada: no hay video.</p>
            </div>
          </div>
        </>
      )}
    </dialog>
  )
}

export default AccesoTitulo
