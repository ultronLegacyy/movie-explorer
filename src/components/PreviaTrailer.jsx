import { useEffect, useRef, useState } from 'react'
import { IconoSilencio, IconoSonido } from './Iconos.jsx'
import { mandarComando, urlTrailer, useEmpezo } from '../youtube.js'

const ESPERA = 900 // ms: deja terminar la animación de la ventana antes de cargar el video

// Tráiler sin sonido detrás del título, en el encabezado del detalle. Aparece cuando de verdad
// empieza a reproducirse y trae un botón para activar el sonido. Con «reducir movimiento» no se carga.
//   trailer: id del video de YouTube;  titulo: nombre del título (para el lector de pantalla)
function PreviaTrailer({ trailer, titulo }) {
  const [activo, setActivo] = useState(null) // id del video que ya puede cargarse
  const [conSonido, setConSonido] = useState(false)
  const video = useRef(null)
  const empezo = useEmpezo(video, activo)

  useEffect(() => {
    setActivo(null)
    setConSonido(false)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setTimeout(() => setActivo(trailer), ESPERA)
    return () => clearTimeout(id)
  }, [trailer])

  if (activo !== trailer) return null

  const alternarSonido = () => {
    mandarComando(video.current, conSonido ? 'mute' : 'unMute')
    setConSonido(!conSonido)
  }

  return (
    <>
      <div className={`previa${empezo ? ' lista' : ''}`} aria-hidden="true">
        <iframe ref={video} src={urlTrailer(trailer)} title={`Tráiler de ${titulo}`} allow="autoplay; encrypted-media" tabIndex={-1} />
      </div>
      {empezo && (
        <button
          type="button"
          className="sonido sonido-previa"
          onClick={alternarSonido}
          aria-pressed={conSonido}
          aria-label={conSonido ? 'Quitar el sonido del tráiler' : 'Activar el sonido del tráiler'}
        >
          {conSonido ? <IconoSonido /> : <IconoSilencio />}
        </button>
      )}
    </>
  )
}

export default PreviaTrailer
