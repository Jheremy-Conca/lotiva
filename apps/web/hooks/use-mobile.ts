import * as React from 'react';

const MOBILE_BREAKPOINT = 768;
const CONSULTA = `(max-width: ${String(MOBILE_BREAKPOINT - 1)}px)`;

function suscribir(avisar: () => void) {
  const mql = window.matchMedia(CONSULTA);
  mql.addEventListener('change', avisar);
  return () => {
    mql.removeEventListener('change', avisar);
  };
}

/** true si la pantalla es de celular. En el servidor se asume computadora. */
export function useIsMobile() {
  return React.useSyncExternalStore(
    suscribir,
    () => window.matchMedia(CONSULTA).matches,
    () => false,
  );
}
