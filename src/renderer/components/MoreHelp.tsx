/**
 * Aide dépliable (F1, constat UX-R01 de l'audit du 2026-12-17) : règle d'écriture des écrans, sur le modèle du « Pourquoi ? » du tableau
 * Kanban. Une phrase reste visible (`lead`, facultative) ; le reste de l'explication est replié derrière un bouton qui le déplie, pour que
 * le geste principal de l'écran reste dans le premier écran. Le texte replié reste dans la page (`hidden`) : une description qui le cite
 * (`aria-describedby`) le lit toujours.
 */
import { useId, useState, type ReactNode } from 'react';

export function MoreHelp({
  lead,
  label = 'En savoir plus',
  children,
  testId,
}: {
  /** Phrase toujours visible, avant le bouton. */
  lead?: ReactNode;
  /** Texte du bouton. */
  label?: string;
  /** Explication repliée. */
  children: ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="more-help muted small" {...(testId ? { 'data-testid': testId } : {})}>
      <p className="more-help-lead">
        {lead}
        {lead ? ' ' : null}
        <button type="button" className="link-button more-help-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
          {label}
        </button>
      </p>
      <div id={id} className="more-help-body" hidden={!open}>
        {children}
      </div>
    </div>
  );
}
