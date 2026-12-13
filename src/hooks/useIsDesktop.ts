import { useSyncExternalStore } from "react";

/** A partir de 1024 px vale o desenho de computador (menu lateral, folha pela direita). */
const CONSULTA = "(min-width: 1024px)";

function assinar(avisar: () => void) {
    const mq = window.matchMedia(CONSULTA);
    mq.addEventListener("change", avisar);
    return () => mq.removeEventListener("change", avisar);
}

/** Verdadeiro no computador (largura de 1024 px ou mais). Acompanha o redimensionamento. */
export function useIsDesktop(): boolean {
    return useSyncExternalStore(assinar, () => window.matchMedia(CONSULTA).matches, () => false);
}
