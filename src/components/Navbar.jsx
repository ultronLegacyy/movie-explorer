import { useEffect, useRef, useState } from 'react'
import { IconoBuscar } from './Iconos.jsx'
import { formatoFecha } from '../api.js'

const ENLACES = [
  { vista: 'inicio', texto: 'Inicio' },
  { vista: 'series', texto: 'Series' },
  { vista: 'peliculas', texto: 'Películas' },
  { vista: 'milista', texto: 'Mi lista' },
  { vista: 'planes', texto: 'Planes' },
  { vista: 'compras', texto: 'Mis compras' },
]

// Barra superior: logo, enlaces (R4, R7), buscador (R3) y cuenta (F3).
//   usuario: { nombre, email } de la sesión (sin sesión se muestra PaginaSesion, no esta barra).
//   plan:    nombre del plan en curso (yo.membresia.nombre), si tiene.
//   proximo: primer plan programado (yo.programadas[0]), si tiene.
function Navbar({ vista, onVista, busqueda, onBusqueda, usuario, plan, proximo, onSalir }) {
  const [buscadorAbierto, setBuscadorAbierto] = useState(false)
  const [solida, setSolida] = useState(false)
  const campo = useRef(null)
  const barra = useRef(null)

  // La barra puede ocupar uno, dos o tres renglones (celular, nombre largo, buscador abierto).
  // Su altura real se guarda en --alto-nav para que el contenido nunca quede debajo de ella.
  useEffect(() => {
    const el = barra.current
    const medir = () => document.documentElement.style.setProperty('--alto-nav', `${el.offsetHeight}px`)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [])

  // La barra pasa de transparente a sólida al bajar en la página.
  useEffect(() => {
    const alHacerScroll = () => setSolida(window.scrollY > 40)
    window.addEventListener('scroll', alHacerScroll, { passive: true })
    return () => window.removeEventListener('scroll', alHacerScroll)
  }, [])

  const alternarBuscador = () => {
    if (buscadorAbierto) {
      onBusqueda('')
      setBuscadorAbierto(false)
    } else {
      setBuscadorAbierto(true)
      campo.current.focus()
    }
  }

  return (
    <nav ref={barra} className={`nav${solida ? ' solida' : ''}`}>
      <h1 className="logo">
        <button
          type="button"
          onClick={() => {
            setBuscadorAbierto(false)
            onVista('inicio')
          }}
        >
          Net<b>flis</b>
        </button>
      </h1>

      <div className="enlaces">
        {ENLACES.map((enlace) => (
          <button
            key={enlace.vista}
            type="button"
            aria-current={vista === enlace.vista && !busqueda ? 'page' : undefined}
            onClick={() => onVista(enlace.vista)}
          >
            {enlace.texto}
          </button>
        ))}
      </div>

      <div className={`buscador${buscadorAbierto || busqueda ? ' abierto' : ''}`}>
        <button type="button" onClick={alternarBuscador} aria-label={buscadorAbierto ? 'Cerrar búsqueda' : 'Buscar'}>
          <IconoBuscar />
        </button>
        <input
          ref={campo}
          type="search"
          value={busqueda}
          onChange={(e) => onBusqueda(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onBusqueda('')
              setBuscadorAbierto(false)
            }
          }}
          placeholder="Busca un título o género"
          aria-label="Buscar por título o género"
          maxLength={100}
        />
      </div>

      <div className="cuenta">
        <span className="cuenta-nombre" title={usuario.email}>
          {usuario.nombre}
        </span>
        {plan && (
          <span className="cuenta-plan" title="Plan en curso">
            {plan}
          </span>
        )}
        {proximo && (
          <span className="cuenta-proximo" title={`Empieza el ${formatoFecha(proximo.vigenteDesde)}`}>
            Próximo: {proximo.nombre}
          </span>
        )}
        <button type="button" className="btn-cuenta" onClick={onSalir}>
          Cerrar sesión
        </button>
      </div>
    </nav>
  )
}

export default Navbar
