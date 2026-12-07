import Tarjeta from './Tarjeta.jsx'
import EstadoCarga from './EstadoCarga.jsx'
import Esqueleto from './Esqueleto.jsx'

// Cuadrícula de tarjetas para resultados de búsqueda, un género o Mi lista.
// "extra" es contenido opcional junto al título (por ejemplo, el selector de género).
// Con "cargando" o "error" muestra ese estado en lugar de las tarjetas.
function Cuadricula({ titulo, items, extra, vacio, cargando, error, onReintentar, favoritos, onFavorito, onAbrir }) {
  let cuerpo
  if (error) {
    cuerpo = <EstadoCarga error={error} onReintentar={onReintentar} />
  } else if (cargando) {
    cuerpo = <Esqueleto />
  } else if (items.length > 0) {
    cuerpo = (
      <div className="cuadricula">
        {items.map((item) => (
          <Tarjeta
            key={item.id}
            item={item}
            esFavorito={favoritos.includes(item.id)}
            onFavorito={onFavorito}
            onAbrir={onAbrir}
          />
        ))}
      </div>
    )
  } else {
    cuerpo = <div className="vacio">{vacio}</div>
  }

  return (
    <section className="vista-cuadricula">
      <div className="encabezado">
        <h2>{titulo}</h2>
        {extra}
      </div>
      {cuerpo}
    </section>
  )
}

export default Cuadricula
