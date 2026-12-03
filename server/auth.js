import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { pool } from './db.js'

const scryptAsync = promisify(scrypt)
const SIETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000

// Se guarda como scrypt$<sal>$<hash>; la contraseña en claro nunca se guarda
export async function hashPassword(password) {
  const sal = randomBytes(16)
  const hash = await scryptAsync(password, sal, 64)
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`
}

export async function verificarPassword(password, guardado) {
  const [, sal, hash] = guardado.split('$')
  const esperado = Buffer.from(hash, 'hex')
  const calculado = await scryptAsync(password, Buffer.from(sal, 'hex'), esperado.length)
  return timingSafeEqual(calculado, esperado)
}

// Si el correo no existe se compara contra este hash, para tardar lo mismo y no revelar qué correos tienen cuenta
export const HASH_FALSO = await hashPassword('nadie-usa-esta-contraseña')

// En la base solo queda el SHA-256 del token: si alguien lee la tabla, no puede usar las sesiones
const hashToken = (token) => createHash('sha256').update(token).digest('hex')

function leerToken(req) {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [nombre, ...valor] = parte.trim().split('=')
    if (nombre === 'sesion') return valor.join('=')
  }
  return null
}

const opcionesCookie = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
})

export async function iniciarSesion(res, usuarioId) {
  const token = randomBytes(32).toString('base64url')
  await pool.query('DELETE FROM sesiones WHERE expira_en < now()')
  await pool.query(
    `INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES ($1, $2, now() + interval '7 days')`,
    [hashToken(token), usuarioId],
  )
  res.cookie('sesion', token, { ...opcionesCookie(), maxAge: SIETE_DIAS_MS })
}

export async function cerrarSesion(req, res) {
  const token = leerToken(req)
  if (token) await pool.query('DELETE FROM sesiones WHERE token_hash = $1', [hashToken(token)])
  res.clearCookie('sesion', opcionesCookie())
}

// Para las rutas 🔒: deja en req.usuarioId el dueño de la sesión, o responde 401
export async function requiereSesion(req, res, next) {
  const token = leerToken(req)
  if (token) {
    const { rows } = await pool.query(
      'SELECT usuario_id FROM sesiones WHERE token_hash = $1 AND expira_en > now()',
      [hashToken(token)],
    )
    if (rows.length > 0) {
      req.usuarioId = rows[0].usuario_id
      return next()
    }
  }
  res.status(401).json({ error: 'Inicia sesión para continuar.' })
}
