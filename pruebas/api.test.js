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
  assert.deepEqual(planes.map((p) => [p.clave, p.precioMensual, p.precioSemestral, p.precioAnual, p.titulosIncluidos]), [
    ['plata', 99, 495, 990, 43],
    ['oro', 299, 1495, 2990, 71],
    ['diamante', 499, 2495, 4990, 100],
  ])
})

test('B2: cada título tiene tráiler de YouTube, miniatura y una sinopsis de verdad', { skip: sinBase }, async () => {
  const { datos } = await get('/titulos')
  for (const t of datos) {
    assert.match(t.trailer ?? '', /^[A-Za-z0-9_-]{11}$/, `${t.id}: sin tráiler`)
    assert.equal(t.imagen, `https://i.ytimg.com/vi/${t.trailer}/hqdefault.jpg`, `${t.id}: miniatura`)
    assert.ok(t.synopsis.length >= 60, `${t.id}: sinopsis demasiado corta`)
    assert.ok(t.title && t.year && t.genres.length > 0, t.id)
    assert.ok(t.type === 'movie' ? t.durationMin > 0 : t.seasons > 0, `${t.id}: duración o temporadas`)
  }
  assert.equal(new Set(datos.map((t) => t.trailer)).size, datos.length, 'dos títulos con el mismo tráiler')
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

// Un título cuyo plan mínimo es ese nivel (1 Plata, 2 Oro, 3 Diamante)
const tituloDeNivel = async (nivel, saltar = []) =>
  (await pool.query(
    `SELECT t.id FROM titulos t JOIN planes p ON p.id = t.plan_minimo_id
      WHERE p.nivel = $1 AND NOT (t.id = ANY($2)) ORDER BY t.id LIMIT 1`,
    [nivel, saltar],
  )).rows[0].id

const cercaDe = (fecha, msDesdeAhora) => Math.abs(new Date(fecha) - (Date.now() + msDesdeAhora)) < 60_000
const DIA = 24 * 60 * 60 * 1000

test('B5: datos inválidos y sin sesión', { skip: sinBase }, async () => {
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: 'dune' } })).status, 401)
  assert.equal((await pedir('GET', '/compras')).status, 401)
  assert.equal((await pedir('POST', '/titulos/dune/ver')).status, 401)

  const { cookie } = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Dani', email: correoPrueba(), password: 'secreta123' } })
  for (const cuerpo of [
    undefined,
    { tipo: 'regalo', tituloId: 'dune' },
    { tipo: 'compra' },
    { tipo: 'renta', tituloId: 5 },
    { tipo: 'membresia', plan: 'bronce', periodo: 'mensual' },
    { tipo: 'membresia', plan: 'oro', periodo: 'semanal' },
    { tipo: 'membresia', plan: 'oro', periodo: 'toString' },
    { tipo: 'membresia', plan: 'oro', periodo: ['mensual'] },
  ]) {
    assert.equal((await pedir('POST', '/compras', { cuerpo, cookie })).status, 400, JSON.stringify(cuerpo))
  }
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: 'no-existe' }, cookie })).status, 404)
  assert.equal((await pedir('POST', '/titulos/no-existe/ver', { cookie })).status, 404)
  // El precio lo pone el servidor aunque el navegador mande otro
  const compra = await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: 'dune', monto: 1 }, cookie })
  assert.equal(compra.datos.monto, 99)
})

test('B5: planes que se programan al terminar el anterior', { skip: sinBase }, async () => {
  const { cookie } = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Eva', email: correoPrueba(), password: 'secreta123' } })
  const plata = (await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'plata', periodo: 'mensual' }, cookie })).datos
  assert.equal(plata.monto, 99)
  assert.ok(cercaDe(plata.vigenteDesde, 0) && cercaDe(plata.vigenteHasta, 30 * DIA))

  const oro = await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'oro', periodo: 'anual' }, cookie })
  assert.equal(oro.status, 201)
  assert.equal(oro.datos.monto, 2990)
  assert.equal(oro.datos.vigenteDesde, plata.vigenteHasta)
  assert.ok(cercaDe(oro.datos.vigenteHasta, 395 * DIA))

  // 6 meses: precio de 5 meses y 180 días, encadenado después del anual
  const semestral = await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'diamante', periodo: 'semestral' }, cookie })
  assert.equal(semestral.status, 201)
  assert.equal(semestral.datos.monto, 2495)
  assert.equal(semestral.datos.periodo, 'semestral')
  assert.equal(semestral.datos.vigenteDesde, oro.datos.vigenteHasta)
  assert.ok(cercaDe(semestral.datos.vigenteHasta, 575 * DIA))

  const yo = (await pedir('GET', '/auth/yo', { cookie })).datos
  assert.equal(yo.membresia.plan, 'plata')
  assert.deepEqual(yo.programadas.map((p) => p.plan), ['oro', 'diamante'])
})

test('B5: comprar, rentar y «Ver ahora» siguen las reglas de acceso', { skip: sinBase }, async () => {
  const { cookie } = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Fer', email: correoPrueba(), password: 'secreta123' } })
  const deOro = await tituloDeNivel(2)
  const deDiamante = await tituloDeNivel(3, ['dune'])
  const deDiamante2 = await tituloDeNivel(3, ['dune', deDiamante])
  const dePlata = await tituloDeNivel(1)

  // Sin plan ni compra no puede verlo
  assert.equal((await pedir('POST', `/titulos/${deOro}/ver`, { cookie })).status, 403)

  await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'plata', periodo: 'mensual' }, cookie })
  const incluido = await pedir('POST', `/titulos/${dePlata}/ver`, { cookie })
  assert.equal(incluido.status, 200)
  assert.equal(incluido.datos.renta, null)
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: dePlata }, cookie })).status, 409)
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: dePlata }, cookie })).status, 409)
  assert.equal((await pedir('POST', `/titulos/${deOro}/ver`, { cookie })).status, 403)

  // Compra: una sola vez y luego ya no se puede rentar
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: deOro }, cookie })).status, 201)
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: deOro }, cookie })).status, 409)
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: deOro }, cookie })).status, 409)
  assert.equal((await pedir('POST', `/titulos/${deOro}/ver`, { cookie })).status, 200)

  // Renta: 30 días para empezar; las 48 h corren desde el primer «Ver ahora» y no se reinician
  const renta = await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: deDiamante }, cookie })
  assert.equal(renta.status, 201)
  assert.equal(renta.datos.vigenteDesde, null)
  assert.ok(cercaDe(renta.datos.vigenteHasta, 30 * DIA))
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: deDiamante }, cookie })).status, 409)

  const antes = (await get(`/titulos/${deDiamante}`)).datos.vistas
  const primera = await pedir('POST', `/titulos/${deDiamante}/ver`, { cookie })
  assert.equal(primera.status, 200)
  assert.equal(primera.datos.vistas, antes + 1)
  assert.ok(cercaDe(primera.datos.renta.iniciadaEn, 0) && cercaDe(primera.datos.renta.vigenteHasta, 2 * DIA))
  const segunda = await pedir('POST', `/titulos/${deDiamante}/ver`, { cookie })
  assert.deepEqual(segunda.datos.renta, primera.datos.renta)
  await pool.query('UPDATE titulos SET vistas = $2 WHERE id = $1', [deDiamante, antes])

  // Con renta vigente sí se puede comprar
  assert.equal((await pedir('POST', '/compras', { cuerpo: { tipo: 'compra', tituloId: deDiamante }, cookie })).status, 201)

  // Una renta vencida ya no da acceso
  await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: deDiamante2 }, cookie })
  await pool.query(
    `UPDATE compras SET vigente_desde = now() - interval '3 days', vigente_hasta = now() - interval '1 day'
      WHERE titulo_id = $1 AND tipo = 'renta' AND usuario_id = (SELECT id FROM usuarios WHERE email LIKE 'prueba-%' AND nombre = 'Fer')`,
    [deDiamante2],
  )
  assert.equal((await pedir('POST', `/titulos/${deDiamante2}/ver`, { cookie })).status, 403)
  await pool.query(`UPDATE titulos SET vistas = vistas - 1 WHERE id = ANY($1)`, [[dePlata, deOro]])
})

test('B5: el historial es solo del dueño y va del más reciente al más antiguo', { skip: sinBase }, async () => {
  const registrar = async (nombre) =>
    (await pedir('POST', '/auth/registro', { cuerpo: { nombre, email: correoPrueba(), password: 'secreta123' } })).cookie
  const gaby = await registrar('Gaby')
  const hugo = await registrar('Hugo')
  await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'oro', periodo: 'mensual' }, cookie: gaby })
  await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: 'dune' }, cookie: gaby })

  const historial = (await pedir('GET', '/compras', { cookie: gaby })).datos
  assert.deepEqual(historial.map((c) => [c.tipo, c.titulo, c.plan]), [
    ['renta', 'Dune', null],
    ['membresia', null, 'Oro'],
  ])
  assert.deepEqual((await pedir('GET', '/compras', { cookie: hugo })).datos, [])
})

test('B5: dos clics al mismo tiempo no crean dos compras ni dos planes encimados', { skip: sinBase }, async () => {
  const { cookie } = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Iris', email: correoPrueba(), password: 'secreta123' } })
  const compra = { cuerpo: { tipo: 'compra', tituloId: 'dune' }, cookie }
  const estados = (await Promise.all([pedir('POST', '/compras', compra), pedir('POST', '/compras', compra)])).map((r) => r.status)
  assert.deepEqual(estados.sort(), [201, 409])

  const plan = { cuerpo: { tipo: 'membresia', plan: 'oro', periodo: 'mensual' }, cookie }
  const [a, b] = (await Promise.all([pedir('POST', '/compras', plan), pedir('POST', '/compras', plan)])).map((r) => r.datos)
  const [primero, segundo] = [a, b].sort((x, y) => new Date(x.vigenteDesde) - new Date(y.vigenteDesde))
  assert.equal(segundo.vigenteDesde, primero.vigenteHasta)
})

test('B5: cancelar el plan quita el acceso y los planes programados, y queda en el historial', { skip: sinBase }, async () => {
  const { cookie } = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Juli', email: correoPrueba(), password: 'secreta123' } })
  assert.equal((await pedir('POST', '/compras/cancelar-plan')).status, 401)
  assert.equal((await pedir('POST', '/compras/cancelar-plan', { cookie })).status, 409)

  const dePlata = await tituloDeNivel(1)
  await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'plata', periodo: 'mensual' }, cookie })
  await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'oro', periodo: 'anual' }, cookie })
  await pedir('POST', '/compras', { cuerpo: { tipo: 'renta', tituloId: 'dune' }, cookie })
  assert.equal((await pedir('POST', `/titulos/${dePlata}/ver`, { cookie })).status, 200)

  const cancelar = await pedir('POST', '/compras/cancelar-plan', { cookie })
  assert.equal(cancelar.status, 200)
  assert.equal(cancelar.datos.cancelados, 2)

  const yo = (await pedir('GET', '/auth/yo', { cookie })).datos
  assert.equal(yo.membresia, null)
  assert.deepEqual(yo.programadas, [])
  assert.equal(yo.rentas.length, 1, 'la renta no se cancela')
  assert.equal((await pedir('POST', `/titulos/${dePlata}/ver`, { cookie })).status, 403)
  assert.equal((await pedir('POST', '/compras/cancelar-plan', { cookie })).status, 409)

  const historial = (await pedir('GET', '/compras', { cookie })).datos
  assert.equal(historial.filter((c) => c.tipo === 'membresia' && c.canceladaEn).length, 2)

  // Un plan nuevo empieza ya, sin esperar a los cancelados
  const nuevo = (await pedir('POST', '/compras', { cuerpo: { tipo: 'membresia', plan: 'diamante', periodo: 'mensual' }, cookie })).datos
  assert.ok(cercaDe(nuevo.vigenteDesde, 0))
  await pool.query('UPDATE titulos SET vistas = vistas - 1 WHERE id = $1', [dePlata])
})
