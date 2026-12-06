import { useEffect, useRef } from 'react'
import { IconoCerrar } from './Iconos.jsx'
import { urlTrailer } from '../youtube.js'

// Tráiler en pantalla completa, con sonido y los controles de YouTube (botón «Tráiler»).
// Funciona igual en celular. Escape o «Cerrar tráiler» lo cierran y el video se detiene.
//   item: título con trailer, o null para cerrar
function VerTrailer({ item, onCerrar }) {
  const dialogo = useRef(null)

  useEffect(() => {
    const el = dialogo.current
    if (item && !el.open) {
      el.showModal()
      el.querySelector('button')?.focus()
    }
    if (!item && el.open) el.close()
  }, [item])

  return (
    <dialog ref={dialogo} className="reproductor trailer-completo" aria-label={item ? `Tráiler de ${item.title}` : 'Tráiler'} onClose={onCerrar}>
      {item && (
        <>
          <button type="button" className="btn btn-velo reproductor-cerrar" onClick={onCerrar}>
            <IconoCerrar /> Cerrar tráiler
          </button>
          <div className="trailer-marco">
            <iframe
              src={urlTrailer(item.trailer, 'completa')}
              title={`Tráiler de ${item.title}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        </>
      )}
    </dialog>
  )
}

export default VerTrailer
