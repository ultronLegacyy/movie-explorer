import { useEffect, useState } from 'react'
import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import Fila from './components/Fila.jsx'
import Cuadricula from './components/Cuadricula.jsx'
import SelectorGenero from './components/SelectorGenero.jsx'
import ModalDetalle from './components/ModalDetalle.jsx'
import EstadoCarga from './components/EstadoCarga.jsx'
import { getGeneros, getTitulos } from './api.js'
import { useApi } from './useApi.js'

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
  const [vista, setVista] = useState('inicio') // inicio | series | peliculas | milista
  const [busqueda, setBusqueda] = useState('')
  const [genero, setGenero] = useState('todos')
  const [favoritos, setFavoritos] = useState(leerFavoritos)
  const [abierto, setAbierto] = useState(null) // id del título en el detalle

  // Catálogo completo y géneros: se piden una vez al abrir la página.
  const inicial = useApi((signal) => Promise.all([getTitulos({}, signal), getGeneros()]), 'catalogo')
  const [catalogo, generos] = inicial.datos ?? [[], []]
  const porId = (id) => catalogo.find((item) => item.id === id)

  const tipo = vista === 'series' ? 'series' : vista === 'peliculas' ? 'movie' : null
  const texto = busqueda.trim()

  // Búsqueda (R3): el backend busca por título o género, sin importar mayúsculas ni acentos.
  const resultados = useApi((signal) => getTitulos({ q: texto }, signal), `q:${texto}`, {
    activo: texto !== '',
    espera: ESPERA_BUSQUEDA,
  })

  // Un género dentro de Series o Películas: también lo filtra el backend.
  const filtrando = tipo !== null && genero !== 'todos' && texto === ''
  const porGenero = useApi((signal) => getTitulos({ tipo, genero }, signal), `g:${tipo}:${genero}`, {
    activo: filtrando,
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
    setBusqueda('')
    window.scrollTo({ top: 0 })
  }

  // Props que comparten todas las tarjetas
  const tarjetas = { favoritos, onFavorito: alternarFavorito, onAbrir: setAbierto }
  const miLista = favoritos.map(porId).filter(Boolean)

  let contenido

  if (inicial.cargando || inicial.error) {
    // Mientras llega el catálogo (o si falló), en lugar de la página
    contenido = (
      <section className="vista-cuadricula">
        <EstadoCarga error={inicial.error} onReintentar={inicial.reintentar} />
      </section>
    )
  } else if (texto) {
    contenido = (
      <Cuadricula
        titulo={`Resultados para «${texto}»`}
        items={resultados.datos ?? []}
        cargando={resultados.cargando}
        error={resultados.error}
        onReintentar={resultados.reintentar}
        vacio={
          <>
            <strong>Sin resultados</strong>
            Prueba con otro título o con un género, como “comedia”.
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
    const base = tipo ? catalogo.filter((item) => item.type === tipo) : catalogo
    const nombreTipo = tipo === 'movie' ? 'Películas' : 'Series'
    // Géneros de /api/generos que tienen al menos un título de este tipo
    const generosBase = generos.filter((g) => base.some((item) => item.genres.includes(g)))
    const selector = <SelectorGenero generos={generosBase} valor={genero} onCambio={setGenero} />

    if (filtrando) {
      contenido = (
        <Cuadricula
          titulo={`${nombreTipo} de ${genero.toLowerCase()}`}
          items={porGenero.datos ?? []}
          cargando={porGenero.cargando}
          error={porGenero.error}
          onReintentar={porGenero.reintentar}
          extra={selector}
          vacio={
            <>
              <strong>Sin resultados</strong>
              No hay {nombreTipo.toLowerCase()} de este género por ahora.
            </>
          }
          {...tarjetas}
        />
      )
    } else {
      // En Inicio el banner rota por todo el catálogo; en Series y Películas muestra uno fijo.
      const destacados = vista === 'inicio' ? catalogo : [porId(DESTACADO[vista]) ?? base[0]].filter(Boolean)
      // Una fila por género, solo si tiene al menos 3 títulos
      const filasGenero = generosBase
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
                {selector}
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
  }

  // Detalle (R5) y títulos que comparten algún género
  const itemAbierto = abierto ? porId(abierto) ?? null : null
  const parecidos = itemAbierto
    ? catalogo.filter((x) => x.id !== itemAbierto.id && x.genres.some((g) => itemAbierto.genres.includes(g))).slice(0, 6)
    : []

  return (
    <>
      <Navbar vista={vista} onVista={cambiarVista} busqueda={busqueda} onBusqueda={setBusqueda} />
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
