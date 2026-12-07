import { useEffect, useState } from 'react'

// Tráileres de YouTube (sin cookies). No es una petición al backend: el navegador carga el video
// en un <iframe> y nos comunicamos con él por mensajes (la API de iframes de YouTube).

export const ORIGEN_YOUTUBE = 'https://www.youtube-nocookie.com'

// forma 'previa':   sin sonido, en bucle y sin controles (tarjetas y encabezado del detalle)
// forma 'completa': con sonido y controles (botón «Tráiler»)
export function urlTrailer(id, forma = 'previa') {
  const comun = `playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`
  return forma === 'completa'
    ? `${ORIGEN_YOUTUBE}/embed/${id}?autoplay=1&controls=1&${comun}`
    : `${ORIGEN_YOUTUBE}/embed/${id}?autoplay=1&mute=1&controls=0&disablekb=1&loop=1&playlist=${id}&${comun}`
}

// Manda una orden al reproductor: 'mute', 'unMute', 'pauseVideo'…
export function mandarComando(iframe, func) {
  iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), ORIGEN_YOUTUBE)
}

const RESPALDO = 3500 // ms después de cargar: si YouTube no avisa, se muestra de todos modos
// Al empezar, YouTube dibuja unos segundos sus botones (pausa, anterior, siguiente) encima del video:
// se espera a que se quiten antes de mostrarlo.
const SIN_BOTONES = 1200

// true poco después de que el video de verdad empezó a reproducirse. El iframe «carga» antes, con
// pantalla negra, el título y los botones de YouTube: mostrarlo hasta este momento evita ese parpadeo.
//   ref:   el <iframe>;  clave: cambia cuando cambia el video (vuelve a esperar)
export function useEmpezo(ref, clave) {
  const [empezo, setEmpezo] = useState({ clave: null, valor: false })

  useEffect(() => {
    const iframe = ref.current
    if (!clave || !iframe) return
    let respaldo
    let arranco = false
    const listo = () => {
      clearTimeout(respaldo)
      setEmpezo({ clave, valor: true })
    }
    // Pide al reproductor que avise de sus cambios de estado (1 = reproduciendo)
    const escuchar = () => {
      iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), ORIGEN_YOUTUBE)
      clearTimeout(respaldo)
      respaldo = setTimeout(listo, RESPALDO)
    }
    const alMensaje = (e) => {
      if (e.source !== iframe.contentWindow) return
      let datos
      try {
        datos = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
      } catch {
        return
      }
      const estado = datos?.event === 'onStateChange' ? datos.info : datos?.info?.playerState
      if (estado === 1 && !arranco) {
        arranco = true
        clearTimeout(respaldo)
        respaldo = setTimeout(listo, SIN_BOTONES)
      }
    }
    window.addEventListener('message', alMensaje)
    iframe.addEventListener('load', escuchar)
    return () => {
      clearTimeout(respaldo)
      window.removeEventListener('message', alMensaje)
      iframe.removeEventListener('load', escuchar)
    }
  }, [ref, clave])

  return empezo.clave === clave && empezo.valor
}
