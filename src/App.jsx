import { useEffect, useState } from 'react'
import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import Fila from './components/Fila.jsx'
import Cuadricula from './components/Cuadricula.jsx'
import SelectorGenero from './components/SelectorGenero.jsx'
import SelectorPlan, { PLANES } from './components/SelectorPlan.jsx'
import ModalDetalle from './components/ModalDetalle.jsx'
import EstadoCarga from './components/EstadoCarga.jsx'
import Esqueleto from './components/Esqueleto.jsx'
import PaginaSesion from './components/PaginaSesion.jsx'
import PaginaPlanes from './components/PaginaPlanes.jsx'
import PantallaPlanes from './components/PantallaPlanes.jsx'
import PantallaPerfil from './components/PantallaPerfil.jsx'
import { getGeneros, getTitulos } from './api.js'
import { useApi } from './useApi.js'
import { useAuth } from './sesion.jsx'

// Título fijo del banner en Series y Películas.
const DESTACADO = { series: 'stranger-things', peliculas: 'dune' }
const ESPERA_BUSQUEDA = 300 // ms sin escribir antes de consultar al backend

// Planes y Perfil tienen su propia dirección para poder entrar directo o recargar.
const RUTAS = { planes: '/planes', perfil: '/perfil' }
const vistaDeRuta = () => {
  const ruta = window.location.pathname.replace(/\/+$/, '')
  return Object.keys(RUTAS).find((vista) => RUTAS[vista] === ruta) ?? 'inicio'
}

// Luz ambiental: la imagen del título destacado, desenfocada detrás de la página.
// Se guardan las dos últimas para que la nueva aparezca encima de la anterior sin parpadeo.
function Ambiente({ item }) {
  const [capas, setCapas] = useState([])
  useEffect(() => {
    if (item?.imagen) setCapas((antes) => [...antes.filter((c) => c !== item.imagen).slice(-1), item.imagen])
  }, [item?.imagen])
  return (
    <div className="ambiente" aria-hidden="true">
      {capas.map((imagen) => (
        <span key={imagen} style={{ backgroundImage: `url(${imagen})` }} />
      ))}
    </div>
  )
}

function App() {
  // Estado de la aplicación
  const [vista, setVista] = useState(vistaDeRuta) // inicio | series | peliculas | milista | planes | perfil
  const [volverAPlanes, setVolverAPlanes] = useState(false) // eligió un plan sin sesión: regresar después de entrar
  const [busqueda, setBusqueda] = useState('')
  const [genero, setGenero] = useState('todos')
  const [plan, setPlan] = useState('todos')
  const [abierto, setAbierto] = useState(null) // id del título en el detalle
  const [ambiente, setAmbiente] = useState(null) // título que tiñe el fondo (el del banner)

  // Sesión (F3): yo, cargandoSesion y cerrarSesion vienen del contexto global (src/sesion.jsx).
  // Mi lista (F7) también vive ahí: viene de /api/favoritos, ya no de localStorage.
  const { yo, cargandoSesion, cerrarSesion, favoritos, alternarFavorito, mostrarAviso, abrirModalAuth } = useAuth()

  // Catálogo completo y géneros: se piden una vez al abrir la página.
  const inicial = useApi((signal) => Promise.all([getTitulos({}, signal), getGeneros()]), 'catalogo')
  const [catalogo, generos] = inicial.datos ?? [[], []]
  const porId = (id) => catalogo.find((item) => item.id === id)

  const tipo = vista === 'series' ? 'series' : vista === 'peliculas' ? 'movie' : null
  const texto = busqueda.trim()

  // Búsqueda (R3) y filtros: el backend busca por título o género, sin importar mayúsculas ni acentos,
  // y aplica los filtros activos (tipo de la vista, género y plan). Solo se envían los que tienen valor.
  const filtros = {
    q: texto || undefined,
    tipo: tipo ?? undefined,
    genero: genero === 'todos' ? undefined : genero,
    plan: plan === 'todos' ? undefined : plan,
  }
  const hayFiltro = filtros.genero !== undefined || filtros.plan !== undefined
  const consultando = texto !== '' || (tipo !== null && hayFiltro)
  const filtrados = useApi((signal) => getTitulos(filtros, signal), JSON.stringify(filtros), {
    activo: consultando,
    espera: texto ? ESPERA_BUSQUEDA : 0,
  })


  // Los botones Atrás y Adelante del navegador cambian entre /planes y el inicio
  useEffect(() => {
    const alNavegar = () => setVista(vistaDeRuta())
    window.addEventListener('popstate', alNavegar)
    return () => window.removeEventListener('popstate', alNavegar)
  }, [])

  // Eventos
  const cambiarVista = (nueva) => {
    const ruta = RUTAS[nueva] ?? '/'
    if (window.location.pathname !== ruta) window.history.pushState(null, '', ruta)
    setVista(nueva)
    setGenero('todos')
    setPlan('todos')
    setBusqueda('')
    window.scrollTo({ top: 0 })
  }

  // Sin sesión: ir al formulario de cuenta; con volver, al entrar se regresa a /planes
  const irACuenta = (modo, volver = false) => {
    abrirModalAuth(modo)
    setVolverAPlanes(volver)
    cambiarVista('inicio')
  }

  useEffect(() => {
    if (yo && volverAPlanes) {
      setVolverAPlanes(false)
      cambiarVista('planes')
    }
    // cambiarVista es estable en lo que importa aquí: solo depende de yo y de volverAPlanes
  }, [yo, volverAPlanes])

  const salir = async () => {
    try {
      await cerrarSesion()
      cambiarVista('inicio')
    } catch (e) {
      mostrarAviso(`No se pudo cerrar la sesión. ${e.message}`)
    }
  }

  const limpiarBusqueda = () => {
    setBusqueda('')
    setGenero('todos')
    setPlan('todos')
  }

  // Sin sesión no se entra al catálogo: primero iniciar sesión o crear cuenta
  if (cargandoSesion) {
    return (
      <div className="arranque" role="status">
        <p className="logo" aria-hidden="true">
          Net<b>flis</b>
        </p>
        <span className="solo-lector">Cargando…</span>
      </div>
    )
  }
  if (!yo) {
    return vista === 'planes' ? (
      <PaginaPlanes onIniciarSesion={() => irACuenta('login')} onSinSesion={() => irACuenta('registro', true)} />
    ) : (
      <PaginaSesion catalogo={catalogo} onVerPlanes={() => cambiarVista('planes')} />
    )
  }

  // Props que comparten todas las tarjetas
  const tarjetas = { favoritos, onFavorito: alternarFavorito, onAbrir: setAbierto }
  const miLista = favoritos.map(porId).filter(Boolean)
  const base = tipo ? catalogo.filter((item) => item.type === tipo) : catalogo
  const nombreTipo = tipo === 'movie' ? 'Películas' : 'Series'
  const nombrePlan = PLANES.find((p) => p.clave === plan)?.nombre

  // Selectores de género (de /api/generos) y de plan. En Series y Películas solo aparecen
  // los géneros que tienen al menos un título de ese tipo.
  const generosVista = tipo ? generos.filter((g) => base.some((item) => item.genres.includes(g))) : generos
  const selectores = (
    <span className="filtros">
      <SelectorGenero generos={generosVista} valor={genero} onCambio={setGenero} />
      <SelectorPlan valor={plan} onCambio={setPlan} />
    </span>
  )

  let contenido

  if (inicial.error) {
    // Si no llegó el catálogo: el mensaje y «Reintentar», en lugar de la página
    contenido = (
      <section className="vista-cuadricula">
        <EstadoCarga error={inicial.error} onReintentar={inicial.reintentar} />
      </section>
    )
  } else if (inicial.cargando) {
    // Mientras llega: la silueta de la página (banner y filas, o una cuadrícula)
    contenido = ['inicio', 'series', 'peliculas'].includes(vista) ? (
      <Esqueleto forma="inicio" />
    ) : (
      <section className="vista-cuadricula">
        <Esqueleto />
      </section>
    )
  } else if (consultando) {
    // Resultados de la búsqueda o de los filtros, ya filtrados por el backend
    const titulo = texto
      ? `Resultados para «${texto}»`
      : [nombreTipo, genero !== 'todos' && `de ${genero.toLowerCase()}`, nombrePlan && `en el plan ${nombrePlan}`]
          .filter(Boolean)
          .join(' ')
    contenido = (
      <Cuadricula
        titulo={titulo}
        items={filtrados.datos ?? []}
        cargando={filtrados.cargando}
        error={filtrados.error}
        onReintentar={filtrados.reintentar}
        extra={selectores}
        vacio={
          <>
            <strong>Sin resultados</strong>
            {texto
              ? 'Prueba con otro título, con un género como “comedia” o quita los filtros.'
              : 'No hay títulos con estos filtros. Prueba con otros.'}
            <span className="vacio-acciones">
              <button type="button" className="btn btn-claro" onClick={limpiarBusqueda}>
                {texto ? 'Borrar búsqueda' : 'Quitar filtros'}
              </button>
            </span>
          </>
        }
        {...tarjetas}
      />
    )
  } else if (vista === 'planes') {
    // Planes (F4): precios, plan en curso, próximo plan y contratar o cambiar de plan
    contenido = <PantallaPlanes />
  } else if (vista === 'perfil') {
    // Perfil: datos de la cuenta, plan (cambiar o cancelar), títulos e historial de compras
    contenido = <PantallaPerfil catalogo={catalogo} onVerPlanes={() => cambiarVista('planes')} />
  } else if (vista === 'milista') {
    // Mi lista (R7)
    contenido = (
      <Cuadricula
        titulo="Mi lista"
        items={miLista}
        vacio={
          <>
            <strong>Tu lista está vacía</strong>
            Usa el botón + de cualquier título para guardarlo aquí.
            <span className="vacio-acciones">
              <button type="button" className="btn btn-claro" onClick={() => cambiarVista('inicio')}>
                Explorar el catálogo
              </button>
            </span>
          </>
        }
        {...tarjetas}
      />
    )
  } else {
    // Inicio, Series o Películas (R1, R4)
    // En Inicio el banner rota por todo el catálogo; en Series y Películas muestra uno fijo.
    // En Inicio el banner gira entre los 8 más vistos (el catálogo ya viene ordenado por vistas)
    const destacados = vista === 'inicio' ? catalogo.slice(0, 8) : [porId(DESTACADO[vista]) ?? base[0]].filter(Boolean)
    // Una fila por género, solo si tiene al menos 3 títulos
    const filasGenero = generosVista
      .map((g) => ({ genero: g, items: base.filter((item) => item.genres.includes(g)) }))
      .filter((fila) => fila.items.length >= 3)

    contenido = (
      <>
        {destacados.length > 0 && (
          <Hero
            key={vista}
            items={destacados}
            pausado={abierto !== null}
            favoritos={favoritos}
            onFavorito={alternarFavorito}
            onAbrir={setAbierto}
            onCambio={setAmbiente}
          />
        )}
        <div className="filas">
          {!yo.membresia && (
            // Sin plan todo se compra o se renta: se invita a ver los planes
            <div className="sin-plan">
              <p>
                <strong>Aún no tienes un plan.</strong> Contrata uno y ve sin pagar por cada título todo lo que incluye.
              </p>
              <button type="button" className="btn btn-claro" onClick={() => cambiarVista('planes')}>
                Ver planes
              </button>
            </div>
          )}
          {tipo && (
            <div className="barra-genero">
              <h2>{nombreTipo}</h2>
              {selectores}
            </div>
          )}
          {!tipo && <Fila titulo="Mi lista" items={miLista} {...tarjetas} />}
          {!tipo && <Fila titulo="Series" items={catalogo.filter((item) => item.type === 'series')} {...tarjetas} />}
          {!tipo && (
            <Fila
              titulo="Películas"
              items={catalogo.filter((item) => item.type === 'movie')}
              formato="poster"
              {...tarjetas}
            />
          )}
          {filasGenero.map((fila) => (
            <Fila
              key={fila.genero}
              titulo={fila.genero}
              items={fila.items}
              formato={tipo === 'movie' ? 'poster' : 'horizontal'}
              {...tarjetas}
            />
          ))}
        </div>
      </>
    )
  }

  // Detalle (R5) y títulos que comparten algún género
  const itemAbierto = abierto ? porId(abierto) ?? null : null
  const parecidos = itemAbierto
    ? catalogo.filter((x) => x.id !== itemAbierto.id && x.genres.some((g) => itemAbierto.genres.includes(g))).slice(0, 6)
    : []

  return (
    <>
      <Navbar
        vista={vista}
        onVista={cambiarVista}
        busqueda={busqueda}
        onBusqueda={setBusqueda}
        usuario={yo.usuario}
        plan={yo.membresia?.nombre}
        proximo={yo.programadas?.[0]}
        onSalir={salir}
      />
      <Ambiente item={ambiente ?? catalogo[0]} />
      <main>{contenido}</main>
      <ModalDetalle
        item={itemAbierto}
        parecidos={parecidos}
        esFavorito={itemAbierto ? favoritos.includes(itemAbierto.id) : false}
        onFavorito={alternarFavorito}
        onAbrir={setAbierto}
        onCerrar={() => setAbierto(null)}
      />
    </>
  )
}

export default App
