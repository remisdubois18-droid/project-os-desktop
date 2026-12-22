/**
 * Bandeau d'ouverture des cartes qui se répètent (T11c) : « 2 cartes ont été créées à l'ouverture : Point hebdo, Rapport du mois. Annuler », « 3 dates
 * passées n'ont pas donné de carte : 2, 9 et 16 novembre. Créer aussi les cartes manquées », « Projet prêté : 1 carte devait être créée, elle ne l'a pas
 * été. » Zone `role="status"` (annoncée), fermable ; le focus reste où la personne l'a mis et un bandeau fermé ne le déplace pas (la zone reste dans la
 * page, vide). Une seule ligne dans `KanbanView.tsx`. Aucune mise en page déplacée : le bandeau n'occupe de place que lorsqu'il a quelque chose à dire.
 * Il n'y a **pas** de bandeau « créées par un autre poste » : on ne dit rien de ce qu'un autre poste a fait. Les titres sont rendus par React, sans interprétation.
 */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { Sign } from '../../../components/icons';
import { Button } from '../../../components/ui';
import { BANNER_CLOSE, BANNER_MISSED_BUTTON, BANNER_UNDO } from './automation-repeat-messages';
import { useOpenRepeats } from './use-open-repeats';
import './automation.css';

export function AutomationOpenBanner({ projectId, viewKey, def, skip, writable }: { projectId: string; viewKey: string; def: MethodDefinition; skip: boolean; writable: boolean }) {
  const ui = useOpenRepeats({ projectId, viewKey, def, skip, writable });
  if (skip) return null;
  const note = ui.note;
  return (
    <div className="automation-open-layer" data-testid="automation-open-layer">
      <div className="automation-message" role="status" aria-live="polite" tabIndex={-1} data-testid="automation-open-banner">
        {note && (
          <>
            <span data-testid="automation-open-text">
              {note.lines.map((l, i) => (
                <span key={i} className="automation-open-line">
                  {l}{' '}
                </span>
              ))}
            </span>
            {note.created.length > 0 && (
              <Button size="sm" disabled={ui.busy} onClick={() => void ui.undo()} data-testid="automation-open-undo">
                {BANNER_UNDO}
              </Button>
            )}
            {note.missed.length > 0 && (
              <Button size="sm" disabled={ui.busy} onClick={() => void ui.createMissed()} data-testid="automation-open-missed">
                {BANNER_MISSED_BUTTON}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={ui.close} aria-label={BANNER_CLOSE} data-testid="automation-open-close">
              <Sign kind="no" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
