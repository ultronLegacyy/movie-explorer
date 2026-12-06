import express from 'express'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'
import { titulos } from './rutas/titulos.js'
import { compras } from './rutas/compras.js'
import { auth } from './rutas/auth.js'
import { favoritos } from './rutas/favoritos.js'

export const app = express()

app.disable('x-powered-by')
app.use(express.json({ limit: '10kb' }))

// Revisa que el servidor y la base de datos respondan (también lo usará Render)
app.get('/api/salud', async (req, res) => {
  await pool.query('SELECT 1')
  res.json({ ok: true })
})

app.use('/api', auth, titulos, compras, favoritos)

// Cualquier ruta de /api que no exista responde en JSON, no con la página del frontend
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' })
})

// Publicada, la misma app sirve el frontend compilado (dist/): un solo dominio, sin CORS
if (process.env.NODE_ENV === 'production') {
  const dist = fileURLToPath(new URL('../dist', import.meta.url))
  app.use(express.static(dist))
  // Rutas del frontend como /planes: entrar directo o recargar devuelve la misma página de React
  app.get('/{*ruta}', (req, res) => res.sendFile('index.html', { root: dist }))
}

// Errores: mensaje en español para el cliente; el detalle solo en la terminal del servidor
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Los datos enviados no son JSON válido.' })
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Los datos enviados son demasiado grandes.' })
  }
  console.error(err)
  res.status(500).json({ error: 'Ocurrió un error en el servidor. Intenta de nuevo.' })
})
