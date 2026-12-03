import { Router } from 'express'
import { pool } from '../db.js'

export const compras = Router()

compras.get('/planes', async (req, res) => {
  // titulosIncluidos: los planes son acumulativos, así que cuenta los de su nivel y los de abajo
  const { rows } = await pool.query(`
    SELECT p.clave, p.nombre, p.nivel,
           p.precio_mensual::float8 AS "precioMensual", p.precio_anual::float8 AS "precioAnual",
           (SELECT count(*)::int FROM titulos t JOIN planes pt ON pt.id = t.plan_minimo_id
             WHERE pt.nivel <= p.nivel) AS "titulosIncluidos"
      FROM planes p ORDER BY p.nivel`)
  res.json(rows)
})
