import { useEffect, useRef, useState } from 'react'

// =============================================================================
// useScrolled — ¿la página está desplazada hacia abajo?
// =============================================================================
// La cabecera de página es transparente arriba del todo (se ve el fondo del tema) y gana
// fondo al desplazar, para que el contenido no se lea por detrás (regla 3 de «Reglas de
// layout», pantallas 65 y 66). Para saberlo NO se escucha el evento `scroll` (se dispara en
// cada píxel): se pone un elemento «centinela» de 1 px arriba del contenedor y se observa
// cuándo sale de la pantalla con `IntersectionObserver`, que avisa solo al cruzar el borde.
//
// Devuelve la `ref` que hay que poner en ese centinela y si ya está desplazada.
// -----------------------------------------------------------------------------

export function useScrolled() {
  const sentinel = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const el = sentinel.current
    // jsdom (pruebas) y navegadores muy viejos no tienen IntersectionObserver: sin él la
    // cabecera se queda transparente, que es el estado de reposo.
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return { sentinel, scrolled }
}
