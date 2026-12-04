// Plan por el que se puede filtrar el catálogo (F2). Las claves son las del contrato de la API.
export const PLANES = [
  { clave: 'plata', nombre: 'Plata' },
  { clave: 'oro', nombre: 'Oro' },
  { clave: 'diamante', nombre: 'Diamante' },
]

// Lista desplegable para ver solo los títulos que incluye un plan.
function SelectorPlan({ valor, onCambio }) {
  return (
    <select className="genero" value={valor} onChange={(e) => onCambio(e.target.value)} aria-label="Filtrar por plan">
      <option value="todos">Todos los planes</option>
      {PLANES.map((plan) => (
        <option key={plan.clave} value={plan.clave}>
          {plan.nombre}
        </option>
      ))}
    </select>
  )
}

export default SelectorPlan
