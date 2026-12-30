/** Pied d'une liste (D-1093) : sous chaque colonne de nombres, le calcul se choisit sur place et porte sur toutes les lignes, filtre compris. */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { listTotal, totalField, TOTAL_LABELS, TOTALS } from '../../../../core/domain/list-totals';
import type { ListTotal } from '../../../../core/ui/layout';
import { plural } from '../../../components/text';
import '../colors/item-colors.css';

type Totals = Readonly<Record<string, ListTotal>>;
interface Place {
  def: MethodDefinition;
  view: ViewDef;
  columns: readonly string[];
  totals: Totals;
  items: readonly Item[];
}

export function ListTotals({ def, view, columns, totals, items, extra, onChange }: Place & { /** Colonnes d'écran après celles-ci. */ extra: number; onChange: (totals: Record<string, ListTotal>) => void }) {
  const fields = columns.map((c) => totalField(def, view, c));
  if (fields.every((f) => f === null)) return null;
  const choose = (column: string, op: string) => {
    const { [column]: _old, ...rest } = totals;
    onChange(op === '' ? rest : { ...rest, [column]: op as ListTotal });
  };
  return (
    <tfoot>
      <tr className="list-totals" data-testid="list-totals">
        {columns.map((c, at) => {
          const field = fields[at];
          if (!field) return <td key={c} />;
          const op = totals[c];
          const total = op && listTotal(field, op, items);
          return (
            <td key={c}>
              <span className="list-total">
                <select aria-label={`Total de ${field.label}`} value={op ?? ''} onChange={(e) => choose(c, e.target.value)}>
                  <option value="">{op ? 'Aucun total' : 'Calculer…'}</option>
                  {TOTALS.map((t) => (
                    <option key={t} value={t}>
                      {TOTAL_LABELS[t]}
                    </option>
                  ))}
                </select>
                {op && <strong title={total && total.used < items.length ? `Sur ${plural(total.used, 'ligne remplie', 'lignes remplies')}` : undefined}>{total ? total.text : 'Rien à calculer'}</strong>}
              </span>
            </td>
          );
        })}
        {Array.from({ length: extra }, (_, i) => (
          <td key={`+${i}`} />
        ))}
      </tr>
    </tfoot>
  );
}

/** Les mêmes calculs pour un groupe, dans sa ligne de titre. */
export function GroupTotals({ def, view, columns, totals, items }: Place) {
  return columns.map((c) => {
    const op = totals[c];
    const field = op ? totalField(def, view, c) : null;
    const total = field && listTotal(field, op!, items);
    return total ? (
      <span key={c} className="list-group-total">
        {field.label}, {TOTAL_LABELS[op!].toLowerCase()} : <strong>{total.text}</strong>
      </span>
    ) : null;
  });
}
