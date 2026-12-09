/**
 * Ligne « prêt / à faire / inconnu » d'une liste de vérifications (mandat D-288, tranche r3-avant, relance 2, R1 ; CH-12 : une seule
 * implémentation). Employée par le bloc « Avant la séance » (module « meetings ») et par l'encart du module « recordings »
 * (`MeetingPreparationChecks.tsx`). L'état est toujours écrit (« Prêt », « À faire », « Inconnu »), jamais la couleur seule.
 */
import type { ReactNode } from 'react';
import { Badge } from './ui';
import './ready-line.css';

/** `ok` : vrai (prêt), faux (à faire), `null` (inconnu : le compte ne peut pas lire l'état). */
export function ReadyLine({ ok, label, detail, testId }: { ok: boolean | null; label: string; detail: string; testId: string }) {
  return (
    <li data-before-ready={testId} data-ready={ok === null ? 'inconnu' : ok ? 'oui' : 'non'}>
      <Badge tone={ok === null ? 'neutral' : ok ? 'success' : 'warning'}>{ok === null ? 'Inconnu' : ok ? 'Prêt' : 'À faire'}</Badge> <strong>{label}</strong>
      <span className="small muted"> — {detail}</span>
    </li>
  );
}

/** Liste de lignes « prêt / à faire ». */
export function ReadyList({ children }: { children: ReactNode }) {
  return <ul className="ready-line-list">{children}</ul>;
}
