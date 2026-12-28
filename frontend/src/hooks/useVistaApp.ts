import { useCallback, useEffect, useState } from 'react';
import type { VistaApp } from '../types';

const HASH_POR_VISTA: Record<VistaApp, string> = {
  inicio: '#/inicio',
  resultados: '#/resultados',
  captura: '#/captura',
  urnas: '#/urnas',
};

function vistaDesdeHash(hash: string): VistaApp {
  const limpio = hash.replace(/^#\/?/, '').toLowerCase();
  if (limpio === 'resultados') return 'resultados';
  if (limpio === 'captura') return 'captura';
  if (limpio === 'urnas') return 'urnas';
  return 'inicio';
}

/**
 * Navegación mínima por pantallas usando el hash de la URL:
 * permite botones, recarga y los botones atrás/adelante del navegador
 * sin agregar dependencias de ruteo.
 */
export function useVistaApp(): {
  vista: VistaApp;
  navegar: (destino: VistaApp) => void;
} {
  const [vista, setVista] = useState<VistaApp>(() =>
    vistaDesdeHash(window.location.hash),
  );

  useEffect(() => {
    const alCambiarHash = () => {
      setVista(vistaDesdeHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', alCambiarHash);
    return () => window.removeEventListener('hashchange', alCambiarHash);
  }, []);

  const navegar = useCallback((destino: VistaApp) => {
    if (vistaDesdeHash(window.location.hash) === destino) {
      setVista(destino);
      window.scrollTo({ top: 0 });
      return;
    }
    window.location.hash = HASH_POR_VISTA[destino];
  }, []);

  return { vista, navegar };
}
