import { useEffect, useRef, useState } from 'react'
import BotonFavorito from './BotonFavorito.jsx'
import { IconoSilencio, IconoSonido } from './Iconos.jsx'
import { tipoTexto } from '../utils.js'
import { mandarComando, urlTrailer, useEmpezo } from '../youtube.js'

// Espera antes de empezar el tráiler, para que pasar el mouse de largo no cargue videos.
const ESPERA_TRAILER = 600

// Tarjeta de un título (R2): miniatura del tráiler, título, género, sinopsis y «Estreno» cuando aplica.
// Con mouse, al quedarse encima se reproduce el tráiler sin sonido y aparece el botón para activarlo.
// formato "horizontal" (16:9) para las filas y la cuadrícula, "poster" (2:3) para la fila de películas.
function Tarjeta({ item, formato = 'horizontal', esFavorito, onFavorito, onAbrir }) {
  const [reproduciendo, setReproduciendo] = useState(false)
  const [conSonido, setConSonido] = useState(false)
  const espera = useRef(null)
  const video = useRef(null)
  // El video se muestra hasta que de verdad se reproduce (sin pantalla negra ni el título de YouTube)
  const empezo = useEmpezo(video, reproduciendo ? item.trailer : null)

  useEffect(() => () => clearTimeout(espera.current), [])

  const entrar = (e) => {
    // Solo con mouse: un toque con el dedo abre el detalle, no arranca el video
    if (!item.trailer || e.pointerType !== 'mouse') return
    clearTimeout(espera.current)
    espera.current = setTimeout(() => setReproduciendo(true), ESPERA_TRAILER)
  }

  const salir = () => {
    clearTimeout(espera.current)
    setReproduciendo(false)
    setConSonido(false)
  }

  const alternarSonido = () => {
    mandarComando(video.current, conSonido ? 'mute' : 'unMute')
    setConSonido(!conSonido)
  }

  const insignias = item.estreno && (
    <span className="insignias">
      <span className="insignia insignia-estreno">Estreno</span>
    </span>
  )
  const descripcion = [item.title, item.estreno && 'estreno'].filter(Boolean).join(', ')

  return (
    <article
      className={`tarjeta tarjeta-${formato}${esFavorito ? ' guardado' : ''}${reproduciendo ? ' reproduciendo' : ''}`}
      onPointerEnter={entrar}
      onPointerLeave={salir}
    >
      <button type="button" className="portada" onClick={() => onAbrir(item.id)} aria-label={`Ver detalle de ${descripcion}`}>
        <img src={item.imagen} alt="" width="480" height="360" loading="lazy" />
        <span className="portada-texto" aria-hidden="true">
          {formato === 'poster' ? (
            <span className="portada-arriba">
              <small>
                {tipoTexto(item)} · {item.year}
              </small>
              {insignias}
            </span>
          ) : (
            insignias
          )}
          <strong>{item.title}</strong>
        </span>
      </button>

      {reproduciendo && (
        <>
          {/* El video no recibe clics: el clic sigue abriendo el detalle */}
          <div className="trailer" aria-hidden="true">
            <iframe
              ref={video}
              src={urlTrailer(item.trailer)}
              title={`Tráiler de ${item.title}`}
              allow="autoplay; encrypted-media; picture-in-picture"
              tabIndex={-1}
              className={empezo ? 'listo' : undefined}
            />
          </div>
          <button
            type="button"
            className="sonido"
            onClick={alternarSonido}
            aria-pressed={conSonido}
            aria-label={conSonido ? 'Quitar el sonido del tráiler' : 'Activar el sonido del tráiler'}
          >
            {conSonido ? <IconoSonido /> : <IconoSilencio />}
          </button>
        </>
      )}

      <div className="info">
        <div className="info-texto">
          <h3>{item.title}</h3>
          <p>
            {item.year} · {item.genres[0]}
          </p>
          <p className="sinopsis">{item.synopsis}</p>
        </div>
        <BotonFavorito item={item} esFavorito={esFavorito} onFavorito={onFavorito} />
      </div>
    </article>
  )
}

export default Tarjeta
