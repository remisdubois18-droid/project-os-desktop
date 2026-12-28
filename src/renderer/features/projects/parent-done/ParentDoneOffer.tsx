/**
 * Dans la fiche d'un élément dont tous les sous-éléments sont terminés (D-781) : « Terminer », et « Toujours le faire », qui ajoute au projet
 * l'automatisme prêt. Rien ne se termine sans la personne. Un type dont la fin est une validation n'a pas d'automatisme.
 */
import { useEffect, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { PARENT_DONE_NAME, parentDoneFlow } from '../../../../core/domain/flows';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { refusalText } from '../../../api/refusal';
import { useToast } from '../../../components/toast';
import { Button } from '../../../components/ui';
import { useTaskGestures } from '../tasks/use-task-gestures';
import { claimOffer } from './parent-done';

export function ParentDoneOffer({ projectId, item, type, def }: { projectId: string; item: Item; type: ObjectTypeDef; def: MethodDefinition }) {
  const toast = useToast();
  const gestures = useTaskGestures(projectId, def);
  const [busy, setBusy] = useState(false);
  useEffect(() => claimOffer(item.id), [item.id]);
  const spec = parentDoneFlow(def, type);
  // Sans droit sur les automatismes, ou liste illisible : « Terminer » reste, l'automatisme n'est pas proposé.
  const flows = useQuery(() => (spec ? call('flow.list', { projectId }) : Promise.resolve(null)), [projectId, spec === null], (n) => n.some((x) => x.entityKind === 'flow' && x.projectId === projectId));
  const mine = (flows.data?.flows ?? []).filter((f) => f.spec?.when.kind === 'children' && f.spec.typeKey === type.key);
  const offered = spec !== null && !!flows.data && !flows.error && !mine.some((f) => f.enabled && f.problem === null);
  const always = async () => {
    if (!spec || busy) return;
    setBusy(true);
    try {
      const off = mine.find((f) => !f.enabled && f.problem === null);
      if (off) await call('flow.setEnabled', { projectId, id: off.id, rev: off.rev, enabled: true });
      else await call('flow.save', { projectId, name: PARENT_DONE_NAME, spec });
      toast.success(`Automatisme en marche pour « ${type.label} ». Il se règle dans la rubrique « Automatismes ».`);
    } catch (e) {
      const err = toApiError(e);
      toast.error('L’automatisme n’a pas été ajouté', err.reasons.length > 0 ? err.reasons : [refusalText(err)]);
      setBusy(false);
      return;
    }
    // Celui-ci était déjà fini : l'automatisme n'agit que sur la suite.
    await gestures.check([item], true);
    setBusy(false);
  };
  return (
    <div className="banner banner-info parent-done" role="note" data-testid="parent-done">
      <p>Tous ses sous-éléments sont terminés, pas lui.</p>
      <Button size="sm" disabled={busy || gestures.busy} onClick={() => void gestures.check([item], true)}>
        Terminer
      </Button>{' '}
      {offered && (
        <Button size="sm" variant="ghost" disabled={busy || gestures.busy} title={`Ajoute un automatisme à ce projet, pour « ${type.label} »`} onClick={() => void always()}>
          Toujours le faire
        </Button>
      )}
      {gestures.dialog}
    </div>
  );
}
