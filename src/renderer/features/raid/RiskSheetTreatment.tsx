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
import { RiskCell, TreatmentsNote } from './RaidTreatments';

export type RiskSheetProps = Pick<ItemFieldMarksContext, 'projectId' | 'item'> & NonNullable<ItemFieldMarksContext['sheet']>;

export function RiskSheetTreatment({ projectId, item, method, items, writable, openItem }: RiskSheetProps) {
  const def = method.definition;
  const state = useMemo(() => resolveRaidConfig(def), [def]);
  const types = useMemo(() => treatmentTypes(def, state), [def, state]);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  const data = useQuery(() => loadTreatments(projectId, writable), [projectId, writable], concerns);
  const treatments = useMemo(() => (data.data?.links ? computeTreatments(def, state, items, data.data.links) : null), [data.data, def, state, items]);
  if (types.actions.length + types.problems.length === 0) return null;
  const create = writable && data.data?.create === true;
  return (
    <section className="raid" data-testid="risk-sheet-treatment">
      <h3>Traitement</h3>
      {data.error && <ReadFailed what="le traitement du risque" error={data.error} onRetry={data.reload} stale={!!data.data} />}
      <TreatmentsNote data={data.data} />
      {treatments && (
        <RiskCell ctx={{ method, project: { id: projectId }, openItem }} risk={item} t={treatments} types={types} gestures={{ create, undo: create && data.data?.undo === true }} />
      )}
    </section>
  );
}
