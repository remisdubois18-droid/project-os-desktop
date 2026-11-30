/**
 * Bloc des personnes (RES-PERS), inscrit dans l'emplacement commun (`MergeProposals`, `components/people-context.tsx`) que la charge du
 * projet et la charge partagée posent au-dessus de leur tableau : accès à la « Liste des personnes » et propositions de fusion. La
 * fusion elle-même passe par la fenêtre de confirmation (`merge-dialog.tsx`), seule à appeler le serveur pour fusionner.
 * EQUIPE-DROITS 5b : `access.status` est lu une fois, pour que la fenêtre sache quelle est la personne du compte courant.
 */
import { useCallback, useId, useMemo, useState } from 'react';
import { directoryOf, mergeProposals, type MergeProposal } from '../../../core/people';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeopleChanged, type MergeProposalsProps } from '../../components/people-context';
import { callIfAllowed } from '../../components/permissions';
import { NoRightNote } from '../../components/pilot-rights';
import { Button } from '../../components/ui';
import { MergeDialog, mergeSelfOf, useCanMerge } from './merge-dialog';
import { PEOPLE_NO_RIGHT, PEOPLE_SECTION_LABEL, proposalText } from './people-messages';
import { PeopleListDialog } from './PeopleList';

/**
 * Bloc des personnes posé au-dessus de la charge : le bouton « Liste des personnes… » (toujours), et les propositions de fusion parmi les
 * noms affichés (ressources de la charge) — une ligne par paire d'écritures voisines, avec « Fusionner… » qui ouvre la confirmation.
 * `onMerged` : relire l'écran après une fusion.
 */
export function MergeProposalsBlock({ names, onMerged }: MergeProposalsProps) {
  const titleId = useId();
  // I1 (relance 1) : lue seulement avec le droit (`null` : pas le droit — le bloc ne rend rien, aucun refus inscrit).
  const list = useQuery(() => callIfAllowed('people.list', undefined), [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  usePeopleChanged(list.reload);
  const access = useQuery(() => call('access.status'), [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  const self = useMemo(() => mergeSelfOf(access.data, list.data), [access.data, list.data]);
  const canMerge = useCanMerge();
  const [open, setOpen] = useState<MergeProposal | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const key = names.join('\u0000');
  const proposals = useMemo(
    // RES-PERS2 : `directoryOf`, seule fabrique de la liste lue par un calcul — les paires refusées (« deux personnes différentes ») ne sont plus proposées.
    () => mergeProposals(names, list.data ? directoryOf(list.data) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, list.data],
  );
  const known = useMemo(() => (list.data?.people ?? []).map((p) => p.name), [list.data]);
  const done = useCallback(() => {
    setOpen(null);
    onMerged?.();
  }, [onMerged]);
  const bar = (
    <div className="people-bar small" data-people="barre">
      <span className="muted">Ressources regroupées par personne.</span>
      <button type="button" className="link-button" onClick={() => setListOpen(true)}>
        {PEOPLE_SECTION_LABEL}…
      </button>
      {listOpen && <PeopleListDialog onClose={() => setListOpen(false)} />}
    </div>
  );
  if (list.data === null) return null;
  if (proposals.length === 0) return bar;
  return (
    <>
    {bar}
    <section className="people-proposals" aria-labelledby={titleId} data-people="propositions">
      <h3 id={titleId}>Même personne ? Fusion à confirmer</h3>
      <p className="small muted">Rien n’est rapproché d’office : chaque fusion se confirme, et se défait dans la liste des personnes.</p>
      <ul>
        {proposals.map((p) => (
          <li key={p.names.join('\u0000')} data-people-proposal={p.names.join(' | ')}>
            <span>{proposalText(p)}</span>{' '}
            {canMerge && (
              <Button size="sm" onClick={() => setOpen(p)} aria-label={`Fusionner « ${p.names[0]} » et « ${p.names[1]} »…`}>
                Fusionner…
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canMerge === false && <NoRightNote>{PEOPLE_NO_RIGHT}</NoRightNote>}
      {open && <MergeDialog names={open.names} listed={known} known={known} refusable onDone={done} self={self} onClose={() => setOpen(null)} />}
    </section>
    </>
  );
}
