/**
 * Couche de l'échéance qui se répète sur le tableau (T11b) : monte l'abonnement à « Terminé » et le message « Échéance avancée… Annuler »
 * (zone `role="status"`, annoncée, fermable). Une seule ligne dans `KanbanView.tsx`. Aucune mise en page déplacée : le message n'occupe de la place
 * que lorsqu'il a quelque chose à dire. Le focus reste là où la personne l'a mis (la case qu'elle vient de cocher) ; fermer le message ne le déplace pas.
 */
import { useRef } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { RunMessage } from './AutomationsDialog';
import { useDueRepeat } from './use-due-repeat';
import './automation.css';

export function DueRepeatLayer({ projectId, viewKey, def, skip, writable }: { projectId: string; viewKey: string; def: MethodDefinition; skip: boolean; writable: boolean }) {
  const ui = useDueRepeat({ projectId, viewKey, def, skip, writable });
  const message = useRef<HTMLDivElement>(null);
  if (skip) return null;
  return (
    <div className="due-repeat-layer" data-testid="due-repeat-layer">
      <RunMessage note={ui.note ? { text: ui.note.text, undo: ui.note.run ? { run: ui.note.run, button: '' } : null } : null} messageRef={message} busy={ui.busy} onClose={ui.close} onUndo={() => void ui.undo()} />
    </div>
  );
}
