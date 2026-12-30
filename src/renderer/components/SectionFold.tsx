/**
 * Partie d'une fiche repliée sur son titre tant qu'elle est vide (D-1186). Elle s'ouvre d'elle-même dès qu'elle a un contenu, et ne se
 * referme jamais seule. Le contenu reste dans la page : une saisie commencée n'est pas perdue quand on replie.
 */
import { useState, type ReactNode } from 'react';
import './section-fold.css';

export function SectionFold({ filled, heading, children }: { /** La partie a quelque chose à montrer. */ filled: boolean; /** Titre (`h3`), seul visible quand la partie est repliée. */ heading: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(filled);
  const [was, setWas] = useState(filled);
  if (was !== filled) {
    setWas(filled);
    if (filled) setOpen(true);
  }
  return (
    <details
      className="section-fold"
      open={open}
      onToggle={(e) => {
        if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
      }}
    >
      <summary>{heading}</summary>
      {children}
    </details>
  );
}

/** Déplie les parties repliées qui contiennent un élément, pour qu'un lien ou un repère puisse y mener. */
export function unfoldAround(el: HTMLElement): void {
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
}
