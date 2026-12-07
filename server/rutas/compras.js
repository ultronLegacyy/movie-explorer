import { Router } from 'express'
import { pool } from '../db.js'
import { requiereSesion } from '../auth.js'

export const compras = Router()

compras.get('/planes', async (req, res) => {
  // titulosIncluidos: los planes son acumulativos, así que cuenta los de su nivel y los de abajo
  const { rows } = await pool.query(`
    SELECT p.clave, p.nombre, p.nivel,
           p.precio_mensual::float8 AS "precioMensual", p.precio_semestral::float8 AS "precioSemestral",
           p.precio_anual::float8 AS "precioAnual",
           (SELECT count(*)::int FROM titulos t JOIN planes pt ON pt.id = t.plan_minimo_id
             WHERE pt.nivel <= p.nivel) AS "titulosIncluidos"
      FROM planes p ORDER BY p.nivel`)
  res.json(rows)
})

const DIAS_PARA_EMPEZAR_RENTA = 30
const HORAS_DE_RENTA = 48
const DIAS_POR_PERIODO = { mensual: 30, semestral: 180, anual: 365 }
const PLANES = ['plata', 'oro', 'diamante']

// Una compra con el formato del historial
const SELECT_COMPRA = `
  SELECT c.id, c.tipo, t.titulo, p.nombre AS plan, c.periodo, c.monto::float8 AS monto,
         c.comprada_en AS "compradaEn", c.vigente_desde AS "vigenteDesde", c.vigente_hasta AS "vigenteHasta",
         c.cancelada_en AS "canceladaEn"
    FROM compras c
    LEFT JOIN titulos t ON t.id = c.titulo_id
    LEFT JOIN planes p ON p.id = c.plan_id`

// Bloquea la fila del usuario: dos clics seguidos se atienden uno tras otro, no al mismo tiempo
async function enTransaccion(usuarioId, trabajo) {
  const cliente = await pool.connect()
  try {
    await cliente.query('BEGIN')
    await cliente.query('SELECT 1 FROM usuarios WHERE id = $1 FOR UPDATE', [usuarioId])
    const resultado = await trabajo(cliente)
    await cliente.query('COMMIT')
    return resultado
  } catch (err) {
    await cliente.query('ROLLBACK')
    throw err
  } finally {
    cliente.release()
  }
}

// El título y por qué vías puede verlo el usuario (sección 6 del diseño)
async function buscarAcceso(cliente, usuarioId, tituloId) {
  const { rows } = await cliente.query(
    `SELECT t.id, t.precio_compra, t.precio_renta, t.vistas,
            EXISTS (SELECT 1 FROM compras c
                     WHERE c.usuario_id = $1 AND c.tipo = 'compra' AND c.titulo_id = t.id) AS comprado,
            EXISTS (SELECT 1 FROM compras c JOIN planes pc ON pc.id = c.plan_id
                     WHERE c.usuario_id = $1 AND c.tipo = 'membresia' AND c.cancelada_en IS NULL
                       AND c.vigente_desde <= now() AND c.vigente_hasta > now() AND pc.nivel >= p.nivel) AS incluido,
            (SELECT c.id FROM compras c
              WHERE c.usuario_id = $1 AND c.tipo = 'renta' AND c.titulo_id = t.id AND c.vigente_hasta > now()
              ORDER BY c.vigente_hasta DESC LIMIT 1) AS renta_id
       FROM titulos t JOIN planes p ON p.id = t.plan_minimo_id
      WHERE t.id = $2`,
    [usuarioId, tituloId],
  )
  return rows[0]
}

function validarCompra(cuerpo) {
  if (!cuerpo || typeof cuerpo !== 'object') return 'Envía los datos de la compra.'
  const { tipo, tituloId, plan, periodo } = cuerpo
  if (tipo === 'compra' || tipo === 'renta') {
    return typeof tituloId === 'string' && tituloId ? null : 'Indica qué título quieres.'
  }
  if (tipo === 'membresia') {
    if (!PLANES.includes(plan)) return 'El plan debe ser plata, oro o diamante.'
    if (!['mensual', 'semestral', 'anual'].includes(periodo)) return 'El periodo debe ser mensual, semestral o anual.'
    return null
  }
  return 'El tipo debe ser compra, renta o membresia.'
}

compras.use(['/compras', '/titulos/:id/ver'], requiereSesion)

compras.get('/compras', async (req, res) => {
  const { rows } = await pool.query(`${SELECT_COMPRA} WHERE c.usuario_id = $1 ORDER BY c.comprada_en DESC, c.id DESC`, [
    req.usuarioId,
  ])
  res.json(rows)
})

compras.post('/compras', async (req, res) => {
  const error = validarCompra(req.body)
  if (error) return res.status(400).json({ error })
  const { tipo, tituloId, plan, periodo } = req.body
  const usuarioId = req.usuarioId

  // Cada caso devuelve [status, cuerpo]; los precios siempre salen de la base, nunca del navegador
  const [status, cuerpo] = await enTransaccion(usuarioId, async (cliente) => {
    let id
    if (tipo === 'membresia') {
      // El plan nuevo empieza ahora o, si hay planes pagados, cuando termina el último
      const { rows } = await cliente.query(
        `WITH inicio AS (
           SELECT greatest(now(), max(vigente_hasta)) AS desde
             FROM compras WHERE usuario_id = $1 AND tipo = 'membresia' AND cancelada_en IS NULL)
         INSERT INTO compras (usuario_id, tipo, plan_id, periodo, monto, vigente_desde, vigente_hasta)
         SELECT $1, 'membresia', p.id, $3::varchar,
                CASE $3::varchar WHEN 'anual' THEN p.precio_anual WHEN 'semestral' THEN p.precio_semestral ELSE p.precio_mensual END,
                i.desde, i.desde + make_interval(days => $4)
           FROM planes p, inicio i WHERE p.clave = $2
         RETURNING id`,
        [usuarioId, plan, periodo, DIAS_POR_PERIODO[periodo]],
      )
      if (rows.length === 0) return [400, { error: 'Ese plan no existe.' }]
      id = rows[0].id
    } else {
      const titulo = await buscarAcceso(cliente, usuarioId, tituloId)
      if (!titulo) return [404, { error: 'Ese título no existe.' }]
      if (titulo.comprado) return [409, { error: 'Ya compraste este título.' }]
      if (titulo.incluido) return [409, { error: 'Tu plan ya incluye este título.' }]
      if (tipo === 'renta' && titulo.renta_id) return [409, { error: 'Ya lo tienes rentado.' }]

      // Una renta sin empezar guarda en vigente_hasta el límite para empezarla
      const { rows } = await cliente.query(
        `INSERT INTO compras (usuario_id, tipo, titulo_id, monto, vigente_hasta)
         VALUES ($1, $2::varchar, $3, $4, CASE WHEN $2::varchar = 'renta' THEN now() + make_interval(days => $5) END)
         RETURNING id`,
        [usuarioId, tipo, titulo.id, tipo === 'renta' ? titulo.precio_renta : titulo.precio_compra, DIAS_PARA_EMPEZAR_RENTA],
      )
      id = rows[0].id
    }
    const { rows } = await cliente.query(`${SELECT_COMPRA} WHERE c.id = $1`, [id])
    return [201, rows[0]]
  })
  res.status(status).json(cuerpo)
})

// «Ver ahora» simulado: suma una vista y, si el acceso viene de una renta sin empezar, arranca sus 48 h
compras.post('/titulos/:id/ver', async (req, res) => {
  const [status, cuerpo] = await enTransaccion(req.usuarioId, async (cliente) => {
    const titulo = await buscarAcceso(cliente, req.usuarioId, req.params.id)
    if (!titulo) return [404, { error: 'Ese título no existe.' }]
    if (!titulo.comprado && !titulo.incluido && !titulo.renta_id) {
      return [403, { error: 'Compra o renta este título, o contrata un plan que lo incluya.' }]
    }

    let renta = null
    // Si ya es suyo o lo incluye su plan, la renta no se gasta
    if (!titulo.comprado && !titulo.incluido) {
      const { rows } = await cliente.query(
        `UPDATE compras
            SET vigente_desde = coalesce(vigente_desde, now()),
                vigente_hasta = CASE WHEN vigente_desde IS NULL THEN now() + make_interval(hours => $2) ELSE vigente_hasta END
          WHERE id = $1
          RETURNING vigente_desde AS "iniciadaEn", vigente_hasta AS "vigenteHasta"`,
        [titulo.renta_id, HORAS_DE_RENTA],
      )
      renta = rows[0]
    }
    const { rows } = await cliente.query('UPDATE titulos SET vistas = vistas + 1 WHERE id = $1 RETURNING vistas', [titulo.id])
    return [200, { vistas: rows[0].vistas, renta }]
  })
  res.status(status).json(cuerpo)
})

// Cancelar el plan: el que está en curso termina en este momento y los programados ya no empiezan.
// Siguen en el historial, marcados como cancelados. Es simulado: no hay reembolso.
compras.post('/compras/cancelar-plan', async (req, res) => {
  const [status, cuerpo] = await enTransaccion(req.usuarioId, async (cliente) => {
    const { rowCount } = await cliente.query(
      `UPDATE compras SET cancelada_en = now()
        WHERE usuario_id = $1 AND tipo = 'membresia' AND cancelada_en IS NULL AND vigente_hasta > now()`,
      [req.usuarioId],
    )
    if (rowCount === 0) return [409, { error: 'No tienes un plan en curso ni programado.' }]
    return [200, { cancelados: rowCount }]
  })
  res.status(status).json(cuerpo)
})
