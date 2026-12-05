// Aviso de «Cargando…» o, si la petición falló, el mensaje del error con el botón «Reintentar».
//   mensaje: texto mientras carga (por defecto «Cargando catálogo…»)
function EstadoCarga({ error, onReintentar, mensaje = 'Cargando catálogo…' }) {
  if (!error) {
    return (
      <div className="vacio" role="status">
        {mensaje}
      </div>
    )
  }
  return (
    <div className="vacio" role="alert">
      <strong>Algo salió mal</strong>
      {error}
      <div className="vacio-acciones">
        <button type="button" className="btn btn-claro" onClick={onReintentar}>
          Reintentar
        </button>
      </div>
    </div>
  )
}

export default EstadoCarga
