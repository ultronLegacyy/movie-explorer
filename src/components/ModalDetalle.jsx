import { useEffect, useRef, useState } from 'react'
import BotonFavorito from './BotonFavorito.jsx'
import AccesoTitulo from './AccesoTitulo.jsx'
import PreviaTrailer from './PreviaTrailer.jsx'
import VerTrailer from './VerTrailer.jsx'
import { IconoCerrar, IconoPlay } from './Iconos.jsx'
import { duracion, tipoTexto } from '../utils.js'
import { getTitulo } from '../api.js'
import { useApi } from '../useApi.js'

// Ventana con el detalle de un título (R5, F5): sinopsis, año, duración o temporadas, géneros,
// calificación, vistas, plan que lo incluye y los botones de acceso (comprar, rentar o ver).
// Usa el elemento <dialog> del navegador, que ya maneja el foco y la tecla Escape.
function ModalDetalle({ item: delCatalogo, parecidos, esFavorito, onFavorito, onAbrir, onCerrar }) {
  const dialogo = useRef(null)
  const id = delCatalogo?.id

  // Al abrir se pide el título al backend para tener las vistas y los precios al día;
  // mientras llega (o si falla) se usa el del catálogo.
  const fresco = useApi((signal) => getTitulo(id, signal), `titulo:${id}`, { activo: Boolean(id) })
  const item = fresco.datos?.id === id ? fresco.datos : delCatalogo
  // Vistas después de «Ver ahora» (POST /api/titulos/:id/ver devuelve el nuevo número)
  const [vistas, setVistas] = useState({ id: null, valor: null })
  const vistasActuales = vistas.id === id ? vistas.valor : item?.vistas
  // Tráiler en pantalla completa (botón «Tráiler»); mientras está abierto, la previa se quita
  const [trailer, setTrailer] = useState(null)

  useEffect(() => {
    const el = dialogo.current
    if (item && !el.open) el.showModal()
    if (!item && el.open) el.close()
    if (item) el.scrollTop = 0
  }, [item])

  return (
    <dialog
      ref={dialogo}
      className="detalle"
      aria-labelledby="detalle-titulo"
      // Las ventanas de dentro (aviso de renta, reproductor) también emiten "close": solo cuenta el de esta.
      onClose={(e) => e.target === e.currentTarget && onCerrar()}
      onClick={(e) => {
        // Un clic en el fondo oscuro (fuera del contenido) cierra la ventana.
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      {item && (
        <>
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">
            <IconoCerrar />
          </button>

          <div className="detalle-portada">
            <img src={item.imagen} alt="" width="1280" height="720" />
            {item.trailer && !trailer && <PreviaTrailer key={item.id} trailer={item.trailer} titulo={item.title} />}
            <div className="detalle-encabezado">
              <h2 id="detalle-titulo">{item.title}</h2>
              <div className="insignias detalle-insignias">
                {item.plan && <span className={`insignia insignia-${item.plan.clave}`}>{item.plan.nombre}</span>}
                {item.estreno && <span className="insignia insignia-estreno">Estreno</span>}
              </div>
            </div>
          </div>

          <div className="detalle-cuerpo">
            <div className="detalle-columnas">
              <div className="detalle-principal">
                <div className="meta">
                  {item.calificacion != null && (
                    <span className="calificacion" aria-label={`Calificación ${item.calificacion} de 10`}>
                      ★ {item.calificacion}
                    </span>
                  )}
                  {vistasActuales != null && <span>{vistasActuales.toLocaleString('es-MX')} vistas</span>}
                  <span>{tipoTexto(item)}</span>
                  <span>{item.year}</span>
                  <span>{duracion(item)}</span>
                </div>
                <p>{item.synopsis}</p>
                {fresco.error && (
                  <p className="acceso-leyenda" role="status">
                    No se pudieron actualizar las vistas y precios ({fresco.error}). Se muestran los del catálogo.
                  </p>
                )}
                <AccesoTitulo titulo={item} onVistas={(valor) => setVistas({ id: item.id, valor })} />
                <div className="acciones">
                  {item.trailer && (
                    <button type="button" className="btn btn-velo" onClick={() => setTrailer(item)}>
                      <IconoPlay /> Tráiler
                    </button>
                  )}
                  <BotonFavorito item={item} esFavorito={esFavorito} onFavorito={onFavorito} conTexto />
                </div>
              </div>
              <dl className="detalle-datos">
                <div>
                  <dt>Géneros</dt>
                  <dd>{item.genres.join(', ')}</dd>
                </div>
                <div>
                  <dt>{item.type === 'movie' ? 'Duración' : 'Temporadas'}</dt>
                  <dd>{duracion(item)}</dd>
                </div>
                <div>
                  <dt>Año</dt>
                  <dd>{item.year}</dd>
                </div>
                {item.plan && (
                  <div>
                    <dt>Incluido en</dt>
                    <dd>Plan {item.plan.nombre}{item.plan.clave !== 'diamante' && ' y superiores'}</dd>
                  </div>
                )}
              </dl>
            </div>

            {parecidos.length > 0 && (
              <div>
                <h3>Títulos parecidos</h3>
                <div className="parecidos">
                  {parecidos.map((otro) => (
                    <button
                      key={otro.id}
                      type="button"
                      className="portada"
                      onClick={() => onAbrir(otro.id)}
                      aria-label={`Ver detalle de ${otro.title}`}
                    >
                      <img src={otro.imagen} alt="" width="1280" height="720" loading="lazy" />
                      <span className="portada-texto" aria-hidden="true">
                        <strong>{otro.title}</strong>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <VerTrailer item={trailer} onCerrar={() => setTrailer(null)} />
        </>
      )}
    </dialog>
  )
}

export default ModalDetalle
