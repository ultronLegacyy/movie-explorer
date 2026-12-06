// Pruebas de la lógica del frontend (sin navegador). Se corren con: npm test
// Los datos del catálogo viven en PostgreSQL; sus pruebas están en pruebas/api.test.js.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { duracion, generosDe, normalizar } from '../src/utils.js'

test('R3: la búsqueda ignora mayúsculas y acentos', () => {
  assert.equal(normalizar('  Película '), 'pelicula')
  assert.equal(normalizar('El viaje de CHIHIRO'), normalizar('el viaje de chihiro'))
})

test('R4: los géneros salen sin repetir y en orden alfabético', () => {
  const items = [{ genres: ['Drama', 'Acción'] }, { genres: ['Comedia', 'Drama'] }]
  assert.deepEqual(generosDe(items), ['Acción', 'Comedia', 'Drama'])
})

test('R5: la duración se muestra en horas o en temporadas', () => {
  assert.equal(duracion({ type: 'movie', durationMin: 169 }), '2 h 49 min')
  assert.equal(duracion({ type: 'series', seasons: 1 }), '1 temporada')
  assert.equal(duracion({ type: 'series', seasons: 5 }), '5 temporadas')
})
