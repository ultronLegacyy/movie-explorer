import { useEffect, useState } from 'react'

// Hook para leer datos del backend con estados de carga y error.
//   pedir(signal): función que llama a src/api.js y devuelve una promesa.
//   clave:         texto que identifica la consulta; si cambia, se vuelve a pedir.
//   activo:        si es false no se pide nada (por ejemplo, sin texto de búsqueda).
//   espera:        milisegundos antes de pedir; sirve para no consultar en cada tecla.
// Devuelve { datos, cargando, error, reintentar }. Al cambiar la clave se cancela la petición anterior.
export function useApi(pedir, clave, { activo = true, espera = 0 } = {}) {
  // "clave" guarda a qué consulta pertenecen los datos o el error.
  const [estado, setEstado] = useState({ clave: null, datos: null, error: null })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (!activo) return
    const control = new AbortController()

    const temporizador = setTimeout(() => {
      pedir(control.signal)
        .then((datos) => setEstado({ clave, datos, error: null }))
        .catch((e) => {
          if (e.name !== 'AbortError') setEstado({ clave, datos: null, error: e.message })
        })
    }, espera)

    return () => {
      clearTimeout(temporizador)
      control.abort()
    }
    // pedir cambia en cada render; la clave es la que dice si la consulta es otra.
  }, [clave, activo, espera, intento])

  // Si la respuesta guardada es de otra consulta, la actual sigue cargando.
  const vigente = estado.clave === clave
  return {
    datos: vigente ? estado.datos : null,
    error: vigente ? estado.error : null,
    cargando: activo && !vigente,
    reintentar: () => {
      setEstado({ clave: null, datos: null, error: null })
      setIntento((n) => n + 1)
    },
  }
}
