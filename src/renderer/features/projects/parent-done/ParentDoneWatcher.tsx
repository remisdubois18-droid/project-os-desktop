/**
 * Le dernier sous-élément vient d'être terminé, dans une liste, au Kanban ou dans sa fiche (D-781) : une notification propose de terminer le
 * parent. Un geste sur plusieurs éléments fait une seule proposition par parent.
 */
import { useEffect, useRef } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { call, toApiError, withBatch } from '../../../api/client';
import { refusalText } from '../../../api/refusal';
import { useToast } from '../../../components/toast';
import { screenOwner } from '../../../components/undo/last-gestures';
import { useNavigation } from '../../../shell/navigation';
import { publishUndoable, subscribeStatusReached } from '../status-repeat/status-events';
import { undoWithGesture } from '../status-repeat/status-repeat-screen';
import { undoGesture, type TaskUndo } from '../tasks/task-gestures';
import { finishParent, isOfferClaimed, parentsReady } from './parent-done';

const GATHER_MS = 400;
/** Au-delà, un lot a fini beaucoup de parents à la fois : une seule phrase. */
const SHOWN_MAX = 2;

export function ParentDoneWatcher({ defOf }: { defOf: (projectId: string) => MethodDefinition | null }) {
  const toast = useToast();
  const { navigate } = useNavigation();
  const latest = useRef({ defOf, toast, navigate });
  latest.current = { defOf, toast, navigate };
  useEffect(() => {
    const waiting = new Map<string, Set<string>>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const say = () => latest.current.toast;
    const open = (projectId: string, itemId: string) => latest.current.navigate({ kind: 'project', projectId, itemId });

    const undo = (projectId: string, step: TaskUndo, next: ReturnType<typeof publishUndoable>, what: string | undefined) =>
      next
        .then((made) =>
          withBatch(async (inBatch) => {
            const r = await undoGesture((fn) => fn(inBatch), step);
            return { ...r, said: await undoWithGesture(inBatch, projectId, r.restored > 0 ? [made] : []) };
          }),
        )
        .then((r) => (r.restored > 0 ? say().success([what ? `C’est annulé : ${what}` : 'C’est annulé.', ...r.said].join(' ')) : say().error('Rien n’a été annulé', r.skipped.map((s) => `${s.ref} : ${s.why}`))))
        .catch((e: unknown) => say().error('Rien n’a été annulé', [refusalText(toApiError(e))]));

    const finish = async (projectId: string, def: MethodDefinition, parent: Item) => {
      try {
        const r = await finishParent(withBatch, def, projectId, parent.id);
        if (r === null) say().info(`« ${parent.title} » a changé depuis : rien n’a été fait.`);
        // Ce statut demande une information : sa fiche la demande.
        else if ('waiting' in r) open(projectId, parent.id);
        else if (r.changed.length === 0) say().error(`« ${parent.title} » n’a pas pu être terminé`, r.skipped.map((s) => s.why));
        else {
          const { state } = r.changed[0]!;
          const next = publishUndoable({ projectId, itemId: parent.id, state: state! });
          say().success(`« ${parent.title} » est terminé.`, { ...(r.undo ? { actions: [{ label: 'Annuler', run: (byKey) => undo(projectId, r.undo!, next, byKey && `« ${parent.title} », terminé.`) }] } : {}), about: [parent.id], owner: screenOwner() });
        }
      } catch (e) {
        const err = toApiError(e);
        say().error(`« ${parent.title} » n’a pas pu être terminé`, err.reasons.length > 0 ? err.reasons : [refusalText(err)]);
      }
    };

    const look = async () => {
      const all = [...waiting];
      waiting.clear();
      for (const [projectId, ids] of all) {
        const def = latest.current.defOf(projectId);
        // Une lecture qui échoue ne dit rien : le geste de la personne est fait, et la fiche du parent propose la même chose.
        const parents = def ? (await parentsReady(call, def, projectId, ids).catch(() => [])).filter((p) => !isOfferClaimed(p.id)) : [];
        if (parents.length > SHOWN_MAX) say().info(`${parents.length} éléments ont tous leurs sous-éléments terminés. Leur fiche propose de les terminer.`);
        else for (const p of parents) say().info(`Tous les sous-éléments de « ${p.title} » sont terminés.`, { actions: [{ label: 'Le terminer aussi', run: () => void finish(projectId, def!, p) }], about: [p.id] });
      }
    };

    const off = subscribeStatusReached(({ projectId, itemId, state }) => {
      const ends = latest.current.defOf(projectId)?.workflows.some((w) => w.states.some((s) => s.key === state && (s.category === 'done' || s.category === 'cancelled')));
      if (!ends) return;
      waiting.set(projectId, (waiting.get(projectId) ?? new Set()).add(itemId));
      clearTimeout(timer);
      timer = setTimeout(() => void look(), GATHER_MS);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);
  return null;
}
