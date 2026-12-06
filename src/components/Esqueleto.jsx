// Siluetas grises mientras llega el catálogo: se ve la forma de la página y nada salta
// cuando aparecen las tarjetas. El lector de pantalla solo anuncia «mensaje».
//   forma: 'inicio' (banner y dos filas) o 'cuadricula' (resultados, Mi lista)
function Esqueleto({ forma = 'cuadricula', mensaje = 'Cargando catálogo…' }) {
  const tarjetas = (cuantas) => Array.from({ length: cuantas }, (_, i) => <span key={i} className="fantasma" />)

  return (
    <div className={`esqueleto esqueleto-${forma}`} role="status">
      <span className="solo-lector">{mensaje}</span>
      {forma === 'inicio' ? (
        <div aria-hidden="true">
          <div className="esqueleto-hero">
            <span className="fantasma fantasma-titulo" />
            <span className="fantasma fantasma-linea" />
            <span className="fantasma fantasma-linea corta" />
          </div>
          {[0, 1].map((fila) => (
            <div key={fila} className="esqueleto-fila">
              <span className="fantasma fantasma-encabezado" />
              <div className="esqueleto-pista">{tarjetas(6)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="cuadricula" aria-hidden="true">
          {tarjetas(8)}
        </div>
      )}
    </div>
  )
}

export default Esqueleto
