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

// Los usuarios de prueba usan el dominio reservado .test y se borran al final (con sus sesiones y compras)
const correoPrueba = () => `prueba-${Date.now()}-${Math.random().toString(36).slice(2)}@ejemplo.test`

after(async () => {
  servidor?.close()
  await pool?.query(`DELETE FROM usuarios WHERE email LIKE 'prueba-%@ejemplo.test'`)
  await pool?.end()
})

const get = async (ruta) => {
  const r = await fetch(base + ruta)
  return { status: r.status, datos: await r.json() }
}

// Petición con cookie de sesión opcional; devuelve también la cookie que mande el servidor
const pedir = async (metodo, ruta, { cuerpo, cookie } = {}) => {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    body: cuerpo && JSON.stringify(cuerpo),
  })
  const texto = await r.text()
  return {
    status: r.status,
    datos: texto && JSON.parse(texto),
    setCookie: r.headers.getSetCookie()[0] ?? '',
    cookie: r.headers.getSetCookie()[0]?.split(';')[0],
  }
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

test('B3: registro, yo, logout y login', { skip: sinBase }, async () => {
  const email = correoPrueba()
  const registro = await pedir('POST', '/auth/registro', { cuerpo: { nombre: ' Ana ', email, password: 'secreta123' } })
  assert.equal(registro.status, 201)
  assert.deepEqual(Object.keys(registro.datos.usuario).sort(), ['email', 'id', 'nombre'])
  assert.equal(registro.datos.usuario.nombre, 'Ana')
  assert.match(registro.setCookie, /HttpOnly/i)
  assert.match(registro.setCookie, /SameSite=Lax/i)

  const yo = await pedir('GET', '/auth/yo', { cookie: registro.cookie })
  assert.equal(yo.status, 200)
  assert.deepEqual(yo.datos, {
    usuario: registro.datos.usuario, membresia: null, programadas: [], comprados: [], rentas: [],
  })

  // Al cerrar sesión, la cookie anterior ya no sirve
  assert.equal((await pedir('POST', '/auth/logout', { cookie: registro.cookie })).status, 204)
  assert.equal((await pedir('GET', '/auth/yo', { cookie: registro.cookie })).status, 401)

  // El correo no distingue mayúsculas
  const login = await pedir('POST', '/auth/login', { cuerpo: { email: email.toUpperCase(), password: 'secreta123' } })
  assert.equal(login.status, 200)
  assert.equal((await pedir('GET', '/auth/yo', { cookie: login.cookie })).status, 200)

  // La base guarda el hash con sal, nunca la contraseña
  const { rows } = await pool.query('SELECT password_hash FROM usuarios WHERE email = $1', [email])
  assert.match(rows[0].password_hash, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/)
})

test('B3: errores de cuentas', { skip: sinBase }, async () => {
  const email = correoPrueba()
  await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Beto', email, password: 'secreta123' } })
  const repetido = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Beto', email: email.toUpperCase(), password: 'otra12345' } })
  assert.equal(repetido.status, 409)

  // Contraseña incorrecta y correo inexistente dan el mismo mensaje
  const malaClave = await pedir('POST', '/auth/login', { cuerpo: { email, password: 'incorrecta' } })
  const sinCuenta = await pedir('POST', '/auth/login', { cuerpo: { email: correoPrueba(), password: 'incorrecta' } })
  assert.equal(malaClave.status, 401)
  assert.deepEqual(malaClave.datos, sinCuenta.datos)

  for (const cuerpo of [
    { nombre: '', email: correoPrueba(), password: 'secreta123' },
    { nombre: 'Ana', email: 'sin-arroba', password: 'secreta123' },
    { nombre: 'Ana', email: correoPrueba(), password: 'corta' },
    { nombre: 'Ana', email: correoPrueba(), password: 12345678 },
  ]) {
    assert.equal((await pedir('POST', '/auth/registro', { cuerpo })).status, 400, JSON.stringify(cuerpo))
  }
  assert.equal((await pedir('POST', '/auth/registro')).status, 400)
  assert.equal((await pedir('GET', '/auth/yo')).status, 401)
  assert.equal((await pedir('GET', '/auth/yo', { cookie: 'sesion=inventada' })).status, 401)
})

test('B3: yo separa el plan en curso, los programados, comprados y rentas vigentes', { skip: sinBase }, async () => {
  const { cookie, datos } = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Caro', email: correoPrueba(), password: 'secreta123' } })
  const id = datos.usuario.id
  await pool.query(
    `INSERT INTO compras (usuario_id, tipo, titulo_id, plan_id, periodo, monto, vigente_desde, vigente_hasta) VALUES
       ($1, 'membresia', NULL, (SELECT id FROM planes WHERE clave = 'plata'), 'mensual', 99, now() - interval '5 days', now() + interval '25 days'),
       ($1, 'membresia', NULL, (SELECT id FROM planes WHERE clave = 'oro'), 'anual', 2990, now() + interval '25 days', now() + interval '390 days'),
       ($1, 'membresia', NULL, (SELECT id FROM planes WHERE clave = 'diamante'), 'mensual', 499, now() - interval '60 days', now() - interval '30 days'),
       ($1, 'compra', 'dune', NULL, NULL, 99, NULL, NULL),
       ($1, 'renta', 'arcane', NULL, NULL, 59, NULL, now() + interval '30 days'),
       ($1, 'renta', 'coco', NULL, NULL, 39, now() - interval '3 days', now() - interval '1 day')`,
    [id],
  )
  const yo = (await pedir('GET', '/auth/yo', { cookie })).datos
  assert.equal(yo.membresia.plan, 'plata')
  assert.deepEqual(yo.programadas.map((p) => [p.plan, p.periodo]), [['oro', 'anual']])
  assert.deepEqual(yo.comprados, ['dune'])
  assert.deepEqual(yo.rentas.map((r) => [r.tituloId, r.iniciadaEn]), [['arcane', null]])
})

test('B4: Mi lista es de cada usuario', { skip: sinBase }, async () => {
  const registrar = async (nombre) =>
    (await pedir('POST', '/auth/registro', { cuerpo: { nombre, email: correoPrueba(), password: 'secreta123' } })).cookie
  const ana = await registrar('Ana')
  const beto = await registrar('Beto')

  assert.equal((await pedir('GET', '/favoritos')).status, 401)
  assert.equal((await pedir('PUT', '/favoritos/dune')).status, 401)

  assert.equal((await pedir('PUT', '/favoritos/dune', { cookie: ana })).status, 204)
  assert.equal((await pedir('PUT', '/favoritos/dune', { cookie: ana })).status, 204)
  assert.equal((await pedir('PUT', '/favoritos/coco', { cookie: ana })).status, 204)
  assert.equal((await pedir('PUT', '/favoritos/no-existe', { cookie: ana })).status, 404)
  assert.equal((await pedir('PUT', `/favoritos/${'x'.repeat(61)}`, { cookie: ana })).status, 404)
  assert.deepEqual((await pedir('GET', '/favoritos', { cookie: ana })).datos.sort(), ['coco', 'dune'])

  // Beto no ve ni puede borrar la lista de Ana
  assert.deepEqual((await pedir('GET', '/favoritos', { cookie: beto })).datos, [])
  assert.equal((await pedir('DELETE', '/favoritos/dune', { cookie: beto })).status, 204)
  assert.deepEqual((await pedir('GET', '/favoritos', { cookie: ana })).datos.sort(), ['coco', 'dune'])

  assert.equal((await pedir('DELETE', '/favoritos/dune', { cookie: ana })).status, 204)
  assert.deepEqual((await pedir('GET', '/favoritos', { cookie: ana })).datos, ['coco'])
})
