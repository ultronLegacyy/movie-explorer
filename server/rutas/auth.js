import { Router } from 'express'
import { pool } from '../db.js'
import { HASH_FALSO, cerrarSesion, hashPassword, iniciarSesion, requiereSesion, verificarPassword } from '../auth.js'
import { validarCorreo, validarNombre, validarPassword } from '../validar.js'

export const auth = Router()

auth.post('/auth/registro', async (req, res) => {
  const { nombre, email, password } = req.body ?? {}
  const error = validarNombre(nombre) ?? validarCorreo(email) ?? validarPassword(password)
  if (error) return res.status(400).json({ error })

  let usuario
  try {
    const { rows } = await pool.query(
      'INSERT INTO usuarios (nombre, email, password_hash) VALUES ($1, $2, $3) RETURNING id, nombre, email',
      [nombre.trim(), email.trim().toLowerCase(), await hashPassword(password)],
    )
    usuario = rows[0]
  } catch (err) {
    // 23505 = el índice único del correo ya tiene ese valor
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' })
    throw err
  }
  await iniciarSesion(res, usuario.id)
  res.status(201).json({ usuario })
})

auth.post('/auth/login', async (req, res) => {
  const { email, password } = req.body ?? {}
  if (validarCorreo(email) || typeof password !== 'string' || password.length > 72) {
    return res.status(400).json({ error: 'Escribe tu correo y tu contraseña.' })
  }
  const { rows } = await pool.query(
    'SELECT id, nombre, email, password_hash FROM usuarios WHERE lower(email) = lower($1)',
    [email.trim()],
  )
  const correcta = await verificarPassword(password, rows[0]?.password_hash ?? HASH_FALSO)
  if (!rows[0] || !correcta) return res.status(401).json({ error: 'Correo o contraseña incorrectos.' })

  const { password_hash, ...usuario } = rows[0]
  await iniciarSesion(res, usuario.id)
  res.json({ usuario })
})

auth.post('/auth/logout', async (req, res) => {
  await cerrarSesion(req, res)
  res.status(204).end()
})

auth.get('/auth/yo', requiereSesion, async (req, res) => {
  const id = req.usuarioId
  const [usuario, planes, comprados, rentas] = await Promise.all([
    pool.query('SELECT id, nombre, email FROM usuarios WHERE id = $1', [id]),
    // Planes pagados que no han terminado: el que está en curso y los programados
    pool.query(
      `SELECT p.clave AS plan, p.nombre, p.nivel, c.periodo,
              c.vigente_desde AS "vigenteDesde", c.vigente_hasta AS "vigenteHasta"
         FROM compras c JOIN planes p ON p.id = c.plan_id
        WHERE c.usuario_id = $1 AND c.tipo = 'membresia' AND c.cancelada_en IS NULL AND c.vigente_hasta > now()
        ORDER BY c.vigente_desde`,
      [id],
    ),
    pool.query(`SELECT titulo_id FROM compras WHERE usuario_id = $1 AND tipo = 'compra' ORDER BY titulo_id`, [id]),
    // Sin empezar, vigente_hasta es el límite para empezarla; empezada, el fin de las 48 h
    pool.query(
      `SELECT titulo_id AS "tituloId", vigente_desde AS "iniciadaEn", vigente_hasta AS "vigenteHasta"
         FROM compras WHERE usuario_id = $1 AND tipo = 'renta' AND vigente_hasta > now()
        ORDER BY vigente_hasta`,
      [id],
    ),
  ])

  const ahora = new Date()
  res.json({
    usuario: usuario.rows[0],
    membresia: planes.rows.find((p) => p.vigenteDesde <= ahora) ?? null,
    programadas: planes.rows.filter((p) => p.vigenteDesde > ahora),
    comprados: comprados.rows.map((c) => c.titulo_id),
    rentas: rentas.rows,
  })
})
