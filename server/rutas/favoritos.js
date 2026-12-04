import { Router } from 'express'
import { pool } from '../db.js'
import { requiereSesion } from '../auth.js'

export const favoritos = Router()

// Todas las rutas de Mi lista usan solo el usuario de la sesión
favoritos.use('/favoritos', requiereSesion)

favoritos.get('/favoritos', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT titulo_id FROM favoritos WHERE usuario_id = $1 ORDER BY agregado_en DESC, titulo_id',
    [req.usuarioId],
  )
  res.json(rows.map((f) => f.titulo_id))
})

favoritos.put('/favoritos/:tituloId', async (req, res) => {
  try {
    // Si ya estaba, no pasa nada: agregar dos veces da el mismo resultado
    await pool.query(
      'INSERT INTO favoritos (usuario_id, titulo_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.usuarioId, req.params.tituloId],
    )
  } catch (err) {
    // 23503 = el título no existe (llave foránea); 22001 = id más largo que la columna, tampoco existe
    if (err.code === '23503' || err.code === '22001') return res.status(404).json({ error: 'Ese título no existe.' })
    throw err
  }
  res.status(204).end()
})

favoritos.delete('/favoritos/:tituloId', async (req, res) => {
  await pool.query('DELETE FROM favoritos WHERE usuario_id = $1 AND titulo_id = $2', [req.usuarioId, req.params.tituloId])
  res.status(204).end()
})
