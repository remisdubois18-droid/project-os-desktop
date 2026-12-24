/** Totaux de la fiche (D-611) : ce que la méthode additionne ou compte sur les éléments liés. En lecture : le calcul se règle dans la méthode. */
import type { Item } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { rollupColumn } from '../../../core/domain/rollups';
import { ReadFailed } from '../../components/query-state';
import { useModuleColumnValues } from './views/module-columns';

export function ItemRollups({ item, type, projectId }: { item: Item; type: ObjectTypeDef; projectId: string }) {
  const rollups = type.rollups ?? [];
  const q = useModuleColumnValues({ project: { id: projectId } }, item.deletedAt ? [] : rollups.map((r) => rollupColumn(r.key)));
  if (rollups.length === 0 || item.deletedAt) return null;
  return (
    <section data-testid="item-rollups" aria-label="Totaux">
      <h3>Totaux</h3>
      {q.error && <ReadFailed what="les totaux de l’élément" error={q.error} onRetry={q.reload} stale={!!q.data} testId="totaux-non-lus" />}
      {q.data && (
        <dl className="item-rollups">
          {rollups.map((r) => {
            const cell = q.data?.[rollupColumn(r.key)]?.[item.id];
            return (
              <div key={r.key}>
                <dt>{r.label}</dt>
                <dd>{cell ? cell.text || 'Aucune valeur' : 'Aucun élément relié'}</dd>
                {cell?.detail && cell.sort !== 0 && <dd className="small muted item-rollups-detail">{cell.detail}</dd>}
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}
