/**
 * Répétition d'une action terminée hors de sa fiche (D-564, UC-16) : liste, tableau Kanban, sous-tâche, « Ma journée ». La fiche ouverte de
 * l'action s'en occupe elle-même (`claimRepeat`) ; sinon l'action suivante est créée ici et une notification le dit, avec « Annuler ».
 * Rien ne se crée sans le geste d'une personne sur cet écran.
 */
import { useEffect, useRef } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { useToast } from '../../../components/toast';
import { ParentDoneWatcher } from '../parent-done/ParentDoneWatcher';
import { isRepeatClaimed, keepAdvance, subscribeStatusReached } from './status-events';
import { advanceStatus, undoStatus } from './status-repeat-screen';

export function StatusRepeatWatcher({ defOf }: { defOf: (projectId: string) => MethodDefinition | null }) {
  const toast = useToast();
  const latest = useRef({ defOf, toast });
  latest.current = { defOf, toast };
  useEffect(
    () =>
      subscribeStatusReached(({ projectId, itemId, state }) => {
        const def = latest.current.defOf(projectId);
        const ends = def?.workflows.some((w) => w.states.some((s) => s.key === state && s.category === 'done')) ?? false;
        if (!def || !ends || isRepeatClaimed(itemId)) return;
        const made = advanceStatus({ projectId, def }, itemId, () => true);
        const carried = keepAdvance(itemId, made.then((note) => note?.undo ?? null));
        void made.then((note) => {
          const { text } = note ?? {};
          const undo = carried ? null : note?.undo;
          if (!text) return;
          latest.current.toast.info(text, undo ? { actions: [{ label: 'Annuler la suivante', run: () => void undoStatus(projectId, undo).then((t) => latest.current.toast.info(t)) }] } : undefined);
        });
      }),
    [],
  );
  // Même geste, autre suite : un parent dont tout est fini se propose à terminer (D-781).
  return <ParentDoneWatcher defOf={defOf} />;
}
