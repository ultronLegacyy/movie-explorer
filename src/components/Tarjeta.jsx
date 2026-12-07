import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import BotonFavorito from './BotonFavorito.jsx'
import { IconoInfo, IconoSilencio, IconoSonido } from './Iconos.jsx'
import { duracion, tipoTexto } from '../utils.js'
import { mandarComando, urlTrailer, useEmpezo } from '../youtube.js'

// Espera antes de abrir la vista previa, para que pasar el mouse de largo no cargue videos.
const ESPERA_PREVIA = 600
const ESCALA = 1.5 // la vista previa mide 1.5 veces la tarjeta
const MARGEN = 12 // px mínimos entre la vista previa y el borde de la ventana

// Tarjeta de un título (R2): solo la imagen con el título encima, para que las filas se vean limpias.
// Con mouse, al quedarse encima se abre la vista previa: tráiler sin sonido, Mi lista, Más información,
// sonido, datos, géneros y sinopsis. Con el dedo o el teclado, la tarjeta abre el detalle.
// formato "horizontal" (16:9) para las filas y la cuadrícula, "poster" (2:3) para la fila de películas.
function Tarjeta({ item, formato = 'horizontal', esFavorito, onFavorito, onAbrir }) {
  const [previa, setPrevia] = useState(null) // posición de la vista previa en la página, o null
  const espera = useRef(null)
  const tarjeta = useRef(null)

  useEffect(() => () => clearTimeout(espera.current), [])

  const cerrar = () => {
    clearTimeout(espera.current)
    setPrevia(null)
  }

  // Al desplazar la página o una fila, la vista previa se cierra (si no, quedaría fuera de lugar)
  useEffect(() => {
    if (!previa) return
    window.addEventListener('scroll', cerrar, true)
    return () => window.removeEventListener('scroll', cerrar, true)
  }, [previa])

  const entrar = (e) => {
    if (e.pointerType !== 'mouse') return
    clearTimeout(espera.current)
    espera.current = setTimeout(() => {
      const r = tarjeta.current.getBoundingClientRect()
      // Siempre en 16:9, centrada sobre la tarjeta y sin salirse de la ventana
      const ancho = Math.min(r.width * ESCALA, window.innerWidth - MARGEN * 2, 520)
      const alto = (ancho * 9) / 16
      const izquierda = Math.min(Math.max(r.left + r.width / 2 - ancho / 2, MARGEN), window.innerWidth - ancho - MARGEN)
      const arriba = Math.max(r.top + r.height / 2 - alto / 2 - 20, MARGEN)
      setPrevia({ left: izquierda + window.scrollX, top: arriba + window.scrollY, width: ancho })
    }, ESPERA_PREVIA)
  }

  const insignias = item.estreno && (
    <span className="insignias">
      <span className="insignia insignia-estreno">Estreno</span>
    </span>
  )
  const descripcion = [item.title, item.estreno && 'estreno'].filter(Boolean).join(', ')

  return (
    <article
      ref={tarjeta}
      className={`tarjeta tarjeta-${formato}${esFavorito ? ' guardado' : ''}`}
      onPointerEnter={entrar}
      // Si ya se abrió la vista previa, ella decide cuándo cerrarse (queda encima de la tarjeta)
      onPointerLeave={() => !previa && cerrar()}
    >
      <button type="button" className="portada" onClick={() => onAbrir(item.id)} aria-label={`Ver detalle de ${descripcion}`}>
        <img src={item.imagen} alt="" width="480" height="360" loading="lazy" />
        <span className="portada-texto" aria-hidden="true">
          {formato === 'poster' ? (
            <span className="portada-arriba">
              <small>
                {tipoTexto(item)}, {item.year}
              </small>
              {insignias}
            </span>
          ) : (
            insignias
          )}
          <strong>{item.title}</strong>
        </span>
      </button>

      {previa &&
        createPortal(
          <VistaPrevia
            item={item}
            posicion={previa}
            esFavorito={esFavorito}
            onFavorito={onFavorito}
            onAbrir={(id) => {
              cerrar()
              onAbrir(id)
            }}
            onCerrar={cerrar}
          />,
          document.body,
        )}
    </article>
  )
}

// Vista previa flotante: crece desde la tarjeta y reproduce el tráiler sin sonido.
function VistaPrevia({ item, posicion, esFavorito, onFavorito, onAbrir, onCerrar }) {
  const [conSonido, setConSonido] = useState(false)
  const video = useRef(null)
  // El video se muestra hasta que de verdad se reproduce (sin pantalla negra ni los botones de YouTube)
  const empezo = useEmpezo(video, item.trailer)

  const alternarSonido = () => {
    mandarComando(video.current, conSonido ? 'mute' : 'unMute')
    setConSonido(!conSonido)
  }

  return (
    <div className="vista-previa" style={posicion} onPointerLeave={onCerrar}>
      <button type="button" className="vista-previa-media" onClick={() => onAbrir(item.id)} aria-label={`Ver detalle de ${item.title}`}>
        <img src={item.imagen} alt="" />
        {item.trailer && (
          <iframe
            ref={video}
            src={urlTrailer(item.trailer)}
            title={`Tráiler de ${item.title}`}
            allow="autoplay; encrypted-media"
            tabIndex={-1}
            className={empezo ? 'listo' : undefined}
          />
        )}
      </button>

      <div className="vista-previa-cuerpo">
        <div className="vista-previa-acciones">
          <button type="button" className="btn btn-claro" onClick={() => onAbrir(item.id)}>
            <IconoInfo /> Más información
          </button>
          <BotonFavorito item={item} esFavorito={esFavorito} onFavorito={onFavorito} />
          {item.trailer && empezo && (
            <button
              type="button"
              className="fav"
              onClick={alternarSonido}
              aria-pressed={conSonido}
              aria-label={conSonido ? 'Quitar el sonido del tráiler' : 'Activar el sonido del tráiler'}
            >
              {conSonido ? <IconoSonido /> : <IconoSilencio />}
            </button>
          )}
        </div>
        <h3>{item.title}</h3>
        <p className="vista-previa-datos">
          <span>{tipoTexto(item)}</span>
          <span>{item.year}</span>
          <span>{duracion(item)}</span>
          {item.estreno && <span className="insignia insignia-estreno">Estreno</span>}
        </p>
        <ul className="vista-previa-generos">
          {item.genres.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
        <p className="vista-previa-sinopsis">{item.synopsis}</p>
      </div>
    </div>
  )
}

export default Tarjeta
