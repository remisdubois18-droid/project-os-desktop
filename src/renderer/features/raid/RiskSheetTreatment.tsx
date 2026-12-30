/**
 * Traitement d'un risque dans sa fiche (ERG-12, audit du 21/12/2026) : actions et problèmes reliés, et les gestes « Créer une action de
 * traitement » et « Le risque s'est réalisé ». Même cellule, mêmes liens et mêmes règles que le tableau de l'onglet « RAID »
 * (`RiskCell`, `computeTreatments`) : la fiche n'ajoute aucune règle.
 */
import { useMemo } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { resolveRaidConfig } from '../../../core/raid';
import { computeTreatments, treatmentTypes } from '../../../core/raid/treatments';
import { useQuery } from '../../api/hooks';
import { ReadFailed } from '../../components/query-state';
import type { ItemFieldMarksContext } from '../types';
import { loadTreatments } from './raid-data';
import { RiskCell } from './RaidTreatments';

export type RiskSheetProps = Pick<ItemFieldMarksContext, 'projectId' | 'item'> & NonNullable<ItemFieldMarksContext['sheet']>;

export function RiskSheetTreatment({ projectId, item, method, items, writable, teamRights, openItem }: RiskSheetProps) {
  const def = method.definition;
  const state = useMemo(() => resolveRaidConfig(def), [def]);
  const types = useMemo(() => treatmentTypes(def, state), [def, state]);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  const data = useQuery(() => loadTreatments(projectId), [projectId], concerns);
  const treatments = useMemo(() => (data.data ? computeTreatments(def, state, items, data.data) : null), [data.data, def, state, items]);
  if (types.actions.length + types.problems.length === 0) return null;
  return (
    <section className="raid raid-sheet" data-testid="risk-sheet-treatment">
      <h3>Traitement</h3>
      {data.error && <ReadFailed what="le traitement du risque" error={data.error} onRetry={data.reload} stale={!!data.data} />}
      {treatments && (
        <RiskCell ctx={{ method, project: { id: projectId, teamRights }, openItem }} risk={item} t={treatments} types={types} writable={writable} />
      )}
    </section>
  );
}
