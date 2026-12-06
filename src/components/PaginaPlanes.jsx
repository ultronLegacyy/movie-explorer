import PantallaPlanes from './PantallaPlanes.jsx'

// /planes sin sesión: los planes con sus precios y, al elegir uno, a crear la cuenta.
//   onIniciarSesion: ir al formulario para quien ya tiene cuenta
//   onSinSesion:     eligió un plan; después de crear la cuenta regresa aquí para confirmarlo
function PaginaPlanes({ onIniciarSesion, onSinSesion }) {
  return (
    <div className="pagina-planes">
      <header className="pagina-planes-barra">
        <h1 className="logo">
          Net<b>flis</b>
        </h1>
        <button type="button" className="btn-cuenta" onClick={onIniciarSesion}>
          Iniciar sesión
        </button>
      </header>
      <main>
        <PantallaPlanes onSinSesion={onSinSesion} />
      </main>
    </div>
  )
}

export default PaginaPlanes
