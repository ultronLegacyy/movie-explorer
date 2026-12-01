import pg from 'pg'

if (!process.env.DATABASE_URL) {
  throw new Error('Falta DATABASE_URL. Copia .env.example como .env y escribe la conexión a PostgreSQL.')
}

// Un solo pool para toda la app: pg abre las conexiones y las reutiliza
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })

// Si la base cierra una conexión inactiva, pg emite 'error'; sin este aviso, Node detendría todo el servidor
pool.on('error', (err) => {
  console.error('Se perdió una conexión con PostgreSQL:', err.message)
})
