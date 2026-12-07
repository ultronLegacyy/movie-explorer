import { useEffect, useState } from 'react'
import BotonFavorito from './BotonFavorito.jsx'
import VerTrailer from './VerTrailer.jsx'
import { IconoInfo, IconoPlay } from './Iconos.jsx'
import { duracion, tipoTexto } from '../utils.js'

const INTERVALO = 5000

// Banner grande. Con varios títulos funciona como carrusel: cambia cada 5 s
// y se detiene mientras el teclado está sobre el banner o hay un detalle abierto.
//   onCambio(item): avisa qué título se muestra, para teñir la página con su luz
function Hero({ items, pausado, favoritos, onFavorito, onAbrir, onCambio }) {
  const [indice, setIndice] = useState(0)
  const [enfocado, setEnfocado] = useState(false)
  const [trailer, setTrailer] = useState(null) // título cuyo tráiler está abierto
  const actual = indice % items.length
  const item = items[actual]

  useEffect(() => {
    onCambio?.(item)
    // Solo cuando cambia el título; onCambio es un setState estable
  }, [item.id])

  useEffect(() => {
    if (items.length < 2 || pausado || enfocado || trailer) return
    const id = setInterval(() => setIndice((i) => (i + 1) % items.length), INTERVALO)
    return () => clearInterval(id)
  }, [items.length, pausado, enfocado, trailer, indice])

  return (
    <header
      className="hero"
      // Solo el foco con teclado pausa; un clic con el mouse no lo deja detenido.
      onFocus={(e) => setEnfocado(e.target.matches(':focus-visible'))}
      onBlur={() => setEnfocado(false)}
    >
      {/* key hace que la imagen y el texto se vuelvan a animar en cada cambio */}
      <img
        key={`img-${item.id}`}
        src={item.trailer ? `https://i.ytimg.com/vi/${item.trailer}/maxresdefault.jpg` : item.imagen}
        alt=""
        width="1280"
        height="720"
        // Si el video no tiene miniatura grande, YouTube manda una gris de 120 px: se usa la normal
        onLoad={(e) => e.currentTarget.naturalWidth <= 120 && (e.currentTarget.src = item.imagen)}
        onError={(e) => e.currentTarget.src !== item.imagen && (e.currentTarget.src = item.imagen)}
      />
      <div className="hero-texto" key={item.id}>
        <h2>{item.title}</h2>
        <div className="meta">
          <span>{tipoTexto(item)}</span>
          <span>{item.year}</span>
          <span>{duracion(item)}</span>
          <span className="etiqueta">{item.genres[0]}</span>
        </div>
        <p>{item.synopsis}</p>
        <div className="acciones">
          <button type="button" className="btn btn-claro" onClick={() => onAbrir(item.id)}>
            <IconoInfo /> Más información
          </button>
          {item.trailer && (
            <button type="button" className="btn btn-velo" onClick={() => setTrailer(item)}>
              <IconoPlay /> Tráiler
            </button>
          )}
          <BotonFavorito item={item} esFavorito={favoritos.includes(item.id)} onFavorito={onFavorito} conTexto />
        </div>
      </div>

      <VerTrailer item={trailer} onCerrar={() => setTrailer(null)} />

      {items.length > 1 && (
        <div className="puntos">
          {items.map((otro, i) => (
            <button
              key={otro.id}
              type="button"
              aria-label={`Mostrar ${otro.title}`}
              aria-current={i === actual ? 'true' : undefined}
              onClick={() => setIndice(i)}
            />
          ))}
        </div>
      )}
    </header>
  )
}

export default Hero
