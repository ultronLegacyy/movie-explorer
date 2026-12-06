import { useEffect, useState } from 'react'
import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import Fila from './components/Fila.jsx'
import Cuadricula from './components/Cuadricula.jsx'
import SelectorGenero from './components/SelectorGenero.jsx'
import SelectorPlan, { PLANES } from './components/SelectorPlan.jsx'
import ModalDetalle from './components/ModalDetalle.jsx'
import EstadoCarga from './components/EstadoCarga.jsx'
import PaginaSesion from './components/PaginaSesion.jsx'
import ListaPlanes from './components/ListaPlanes.jsx'
import { formatoFecha, getGeneros, getTitulos } from './api.js'
import { useApi } from './useApi.js'
import { useAuth } from './sesion.jsx'

// Título fijo del banner en Series y Películas.
const DESTACADO = { series: 'stranger-things', peliculas: 'dune' }
const CLAVE_FAVORITOS = 'favoritos'
const ESPERA_BUSQUEDA = 300 // ms sin escribir antes de consultar al backend

// Mi lista se guarda en el navegador para que no se pierda al recargar (pasa a la API en F7).
// Se guardan solo los ids; los que ya no existan en el catálogo simplemente no se muestran.
function leerFavoritos() {
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE_FAVORITOS))
    return Array.isArray(guardados) ? guardados.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

function App() {
  // Estado de la aplicación
  const [vista, setVista] = useState('inicio') // inicio | series | peliculas | milista | planes | compras
  const [busqueda, setBusqueda] = useState('')
  const [genero, setGenero] = useState('todos')
  const [plan, setPlan] = useState('todos')
  const [favoritos, setFavoritos] = useState(leerFavoritos)
  const [abierto, setAbierto] = useState(null) // id del título en el detalle

  // Sesión (F3): yo, cargandoSesion y cerrarSesion vienen del contexto global (src/sesion.jsx).
  const { yo, cargandoSesion, cerrarSesion } = useAuth()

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

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_FAVORITOS, JSON.stringify(favoritos))
    } catch {
      // Si el navegador no permite guardar, Mi lista funciona igual mientras la página esté abierta.
    }
  }, [favoritos])

  // Eventos
  const alternarFavorito = (id) =>
    setFavoritos((actuales) => (actuales.includes(id) ? actuales.filter((x) => x !== id) : [...actuales, id]))

  const cambiarVista = (nueva) => {
    setVista(nueva)
    setGenero('todos')
    setPlan('todos')
    setBusqueda('')
    window.scrollTo({ top: 0 })
  }

  const salir = async () => {
    try {
      await cerrarSesion()
      cambiarVista('inicio')
    } catch (e) {
      window.alert(e.message)
    }
  }

  // Sin sesión no se entra al catálogo: primero iniciar sesión o crear cuenta
  if (cargandoSesion) {
    return (
      <div className="vacio" role="status">
        Cargando…
      </div>
    )
  }
  if (!yo) return <PaginaSesion />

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

  if (inicial.cargando || inicial.error) {
    // Mientras llega el catálogo (o si falló), en lugar de la página
    contenido = (
      <section className="vista-cuadricula">
        <EstadoCarga error={inicial.error} onReintentar={inicial.reintentar} />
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
          </>
        }
        {...tarjetas}
      />
    )
  } else if (vista === 'planes') {
    // Planes: precios y plan en curso. Contratar o cambiar de plan llega en F4.
    contenido = (
      <section className="vista-cuadricula planes">
        <div className="encabezado">
          <h2>Planes</h2>
        </div>
        <p className="planes-nota">
          {yo.membresia
            ? `Tu plan en curso es ${yo.membresia.nombre}, vigente hasta el ${formatoFecha(yo.membresia.vigenteHasta)}.`
            : 'Todavía no tienes un plan. Cada plan incluye todo lo del anterior.'}
        </p>
        <ListaPlanes enCurso={yo.membresia?.plan} />
      </section>
    )
  } else if (vista === 'compras') {
    // Mis compras: el historial llega en F8.
    contenido = (
      <Cuadricula
        titulo="Mis compras"
        items={[]}
        vacio={
          <>
            <strong>Muy pronto</strong>
            Aquí verás tus compras, rentas y planes con su fecha, monto y vigencia.
          </>
        }
        {...tarjetas}
      />
    )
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
          </>
        }
        {...tarjetas}
      />
    )
  } else {
    // Inicio, Series o Películas (R1, R4)
    // En Inicio el banner rota por todo el catálogo; en Series y Películas muestra uno fijo.
    const destacados = vista === 'inicio' ? catalogo : [porId(DESTACADO[vista]) ?? base[0]].filter(Boolean)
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
          />
        )}
        <div className="filas">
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
        onSalir={salir}
      />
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
