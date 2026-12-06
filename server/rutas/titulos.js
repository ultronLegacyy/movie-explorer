import { Router } from 'express'
import { pool } from '../db.js'

export const titulos = Router()

// Un título con el formato que ya usa el frontend (catalogo.js) más los datos del backend
const SELECT_TITULO = `
  SELECT t.id, t.tipo AS "type", t.titulo AS "title",
         coalesce((SELECT array_agg(g.nombre ORDER BY tg.orden)
                     FROM titulo_generos tg JOIN generos g ON g.id = tg.genero_id
                    WHERE tg.titulo_id = t.id), '{}') AS "genres",
         t.anio AS "year", t.duracion_min AS "durationMin", t.temporadas AS "seasons",
         t.sinopsis AS "synopsis", t.imagen, t.trailer,
         t.calificacion::float8 AS "calificacion", t.vistas, t.estreno,
         json_build_object('clave', p.clave, 'nombre', p.nombre, 'nivel', p.nivel) AS "plan",
         t.precio_compra::float8 AS "precioCompra", t.precio_renta::float8 AS "precioRenta"
    FROM titulos t JOIN planes p ON p.id = t.plan_minimo_id`

// Para que «%» y «_» escritos por el usuario se busquen tal cual en LIKE
const escaparLike = (texto) => texto.replace(/[\\%_]/g, '\\$&')

titulos.get('/titulos', async (req, res) => {
  const { q, tipo, genero, plan } = req.query
  for (const valor of [q, tipo, genero, plan]) {
    if (valor !== undefined && typeof valor !== 'string') {
      return res.status(400).json({ error: 'Cada filtro se envía una sola vez y como texto.' })
    }
  }
  if (tipo && tipo !== 'movie' && tipo !== 'series') {
    return res.status(400).json({ error: 'El tipo debe ser movie o series.' })
  }
  if (q && q.length > 100) {
    return res.status(400).json({ error: 'La búsqueda admite hasta 100 caracteres.' })
  }

  const condiciones = []
  const valores = []
  const agregar = (condicion, valor) => {
    valores.push(valor)
    condiciones.push(condicion.replaceAll('$?', `$${valores.length}`))
  }

  if (q?.trim()) {
    agregar(
      `(unaccent(lower(t.titulo)) LIKE '%' || unaccent(lower($?)) || '%'
        OR EXISTS (SELECT 1 FROM titulo_generos tg JOIN generos g ON g.id = tg.genero_id
                    WHERE tg.titulo_id = t.id AND unaccent(lower(g.nombre)) LIKE '%' || unaccent(lower($?)) || '%'))`,
      escaparLike(q.trim()),
    )
  }
  if (tipo) agregar('t.tipo = $?', tipo)
  if (genero) {
    agregar(
      `EXISTS (SELECT 1 FROM titulo_generos tg JOIN generos g ON g.id = tg.genero_id
                WHERE tg.titulo_id = t.id AND g.nombre = $?)`,
      genero,
    )
  }
  if (plan) {
    const { rows } = await pool.query('SELECT nivel FROM planes WHERE clave = $1', [plan])
    if (rows.length === 0) return res.status(400).json({ error: 'Ese plan no existe.' })
    agregar('p.nivel <= $?', rows[0].nivel)
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : ''
  const { rows } = await pool.query(`${SELECT_TITULO} ${where} ORDER BY t.vistas DESC, t.id`, valores)
  res.json(rows)
})

titulos.get('/titulos/:id', async (req, res) => {
  const { rows } = await pool.query(`${SELECT_TITULO} WHERE t.id = $1`, [req.params.id])
  if (rows.length === 0) return res.status(404).json({ error: 'Ese título no existe.' })
  res.json(rows[0])
})

titulos.get('/generos', async (req, res) => {
  const { rows } = await pool.query('SELECT nombre FROM generos ORDER BY nombre')
  res.json(rows.map((g) => g.nombre))
})
