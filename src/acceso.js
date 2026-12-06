// Regla de acceso a un título (F5), con los datos de GET /api/auth/yo.
// Un usuario puede ver un título si lo compró, si tiene una renta vigente (sin empezar o
// dentro de sus 48 horas) o si su plan en curso es de nivel mayor o igual al del título.
// El backend aplica la misma regla en POST /api/titulos/:id/ver (403 si no hay acceso).
export function obtenerAcceso(titulo, yo) {
  if (!yo) return { estado: 'sin-sesion' }
  if (yo.comprados.includes(titulo.id)) return { estado: 'comprado' }
  const renta = yo.rentas.find((r) => r.tituloId === titulo.id)
  if (renta && !renta.iniciadaEn) return { estado: 'renta-sin-empezar', vigenteHasta: renta.vigenteHasta }
  if (renta) return { estado: 'rentado', vigenteHasta: renta.vigenteHasta }
  if (yo.membresia && yo.membresia.nivel >= titulo.plan.nivel) return { estado: 'incluido' }
  return { estado: 'sin-acceso' }
}
