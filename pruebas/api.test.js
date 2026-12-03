// Pruebas de la API contra la base de .env (con db/schema.sql y db/datos.sql cargados).
// Sin DATABASE_URL se saltan, para que npm test funcione también sin base.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

const sinBase = !process.env.DATABASE_URL
let servidor, base, pool

before(async () => {
  if (sinBase) return
  const { app } = await import('../server/app.js')
  ;({ pool } = await import('../server/db.js'))
  servidor = app.listen(0)
  base = `http://localhost:${servidor.address().port}/api`
})

after(async () => {
  servidor?.close()
  await pool?.end()
})

const get = async (ruta) => {
  const r = await fetch(base + ruta)
  return { status: r.status, datos: await r.json() }
}

test('B2: el catálogo trae 50 películas y 50 series con el formato acordado', { skip: sinBase }, async () => {
  const { status, datos } = await get('/titulos')
  assert.equal(status, 200)
  assert.equal(datos.filter((t) => t.type === 'movie').length, 50)
  assert.equal(datos.filter((t) => t.type === 'series').length, 50)
  const dune = datos.find((t) => t.id === 'dune')
  assert.equal(typeof dune.calificacion, 'number')
  assert.equal(typeof dune.precioCompra, 'number')
  assert.deepEqual(dune.plan, { clave: 'diamante', nombre: 'Diamante', nivel: 3 })
  assert.ok(dune.genres.length > 0 && dune.estreno === true)
})

test('B2: la búsqueda ignora acentos y mayúsculas, y «%» no es comodín', { skip: sinBase }, async () => {
  const { datos } = await get('/titulos?q=CHIHIRO')
  assert.deepEqual(datos.map((t) => t.id), ['spirited-away'])
  assert.ok((await get('/titulos?q=animacion')).datos.length > 0)
  assert.equal((await get('/titulos?q=%25')).datos.length, 0)
})

test('B2: filtros por tipo, género y plan', { skip: sinBase }, async () => {
  const series = (await get('/titulos?tipo=series&genero=Drama')).datos
  assert.ok(series.length > 0 && series.every((t) => t.type === 'series' && t.genres.includes('Drama')))
  assert.equal((await get('/titulos?plan=plata')).datos.length, 43)
  assert.equal((await get('/titulos?plan=oro')).datos.length, 71)
  assert.equal((await get('/titulos?plan=diamante')).datos.length, 100)
})

test('B2: datos inválidos responden 400 y un título inexistente 404', { skip: sinBase }, async () => {
  assert.equal((await get('/titulos?tipo=libro')).status, 400)
  assert.equal((await get('/titulos?plan=bronce')).status, 400)
  assert.equal((await get('/titulos?tipo=movie&tipo=series')).status, 400)
  assert.equal((await get('/titulos/no-existe')).status, 404)
  assert.equal((await get('/titulos/dune')).datos.title, 'Dune')
})

test('B2: géneros y planes', { skip: sinBase }, async () => {
  assert.equal((await get('/generos')).datos.length, 14)
  const planes = (await get('/planes')).datos
  assert.deepEqual(planes.map((p) => [p.clave, p.precioMensual, p.precioAnual, p.titulosIncluidos]), [
    ['plata', 99, 990, 43],
    ['oro', 299, 2990, 71],
    ['diamante', 499, 4990, 100],
  ])
})
