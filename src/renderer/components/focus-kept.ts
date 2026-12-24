/** Clavier : un geste fait dans une section laisse la personne dans cette section, même si son bouton se désactive ou disparaît (relecture, acces-4). */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { focusLost } from './focus-back';
import { focusOrigin } from './ui';

/** `opener` : bouton qui ouvre le formulaire de la section, où revenir quand celui-ci se referme. À appeler à chaque rendu de la section. */
export function useFocusKept(section: RefObject<HTMLElement | null>, opener?: string): void {
  const last = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const zone = section.current;
    if (!zone) return;
    const origin = focusOrigin();
    if (origin && zone.contains(origin)) last.current = origin;
    // Le focus est ailleurs, ou la dernière place n'était pas ici : rien à rendre.
    if (!focusLost() || origin === null || origin !== last.current) return;
    const target = origin.isConnected ? origin : opener ? zone.querySelector<HTMLElement>(opener) : null;
    if (target && !target.matches(':disabled')) target.focus();
  });
}
