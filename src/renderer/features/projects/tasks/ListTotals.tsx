/** Pied d'une liste (D-1093, D-1166) : sous chaque colonne de nombres, le calcul se choisit sur place et porte sur toutes les lignes, filtre compris. */
import { useMemo } from 'react';
import { listTotal, TOTAL_LABELS, TOTALS, type TotalCell, type TotalRead } from '../../../../core/domain/list-totals';
import type { ListTotal } from '../../../../core/ui/layout';
import { plural } from '../../../components/text';
import '../colors/item-colors.css';

type Totals = Readonly<Record<string, ListTotal>>;
interface Place<T> {
  /** Colonnes montrées ; `total` : le nom d'une colonne de nombres, `null` pour une autre. */
  columns: readonly { key: string; total: string | null }[];
  totals: Totals;
  rows: readonly T[];
  read: (row: T, column: string) => TotalRead | null;
}

/** Ce que le calcul ne dit pas de lui-même. */
function noteOf(total: TotalCell, rows: number): string | undefined {
  const notes = [total.used < rows ? `Sur ${plural(total.used, 'ligne remplie', 'lignes remplies')}` : '', total.converted ? 'Montants convertis selon la TVA du projet' : ''].filter(Boolean);
  return notes.length > 0 ? notes.join('. ') : undefined;
}

export function ListTotals<T>({ columns, totals, rows, read, extra, onChange }: Place<T> & { /** Colonnes d'écran après celles-ci. */ extra: number; onChange: (totals: Record<string, ListTotal>) => void }) {
  if (columns.every((c) => c.total === null)) return null;
  const choose = (column: string, op: string) => {
    const { [column]: _old, ...rest } = totals;
    onChange(op === '' ? rest : { ...rest, [column]: op as ListTotal });
  };
  return (
    <tfoot>
      <tr className="list-totals" data-testid="list-totals">
        {columns.map(({ key, total: label }) => {
          if (label === null) return <td key={key} />;
          const op = totals[key];
          return (
            <td key={key}>
              <span className="list-total">
                <select aria-label={`Total de ${label}`} value={op ?? ''} onChange={(e) => choose(key, e.target.value)}>
                  <option value="">{op ? 'Aucun total' : 'Calculer…'}</option>
                  {TOTALS.map((t) => (
                    <option key={t} value={t}>
                      {TOTAL_LABELS[t]}
                    </option>
                  ))}
                </select>
                {op && <Total op={op} column={key} rows={rows} read={read} />}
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

function Total<T>({ op, column, rows, read }: Pick<Place<T>, 'rows' | 'read'> & { op: ListTotal; column: string }) {
  const total = useMemo(() => listTotal(op, rows.map((r) => read(r, column))), [op, column, rows, read]);
  return <strong title={total ? noteOf(total, rows.length) : undefined}>{total ? total.text : 'Rien à calculer'}</strong>;
}

/** Les mêmes calculs pour un groupe, dans sa ligne de titre. */
export function GroupTotals<T>({ columns, totals, rows, read }: Place<T>) {
  return columns.map(({ key, total: label }) => {
    const op = totals[key];
    const total = op && label !== null ? listTotal(op, rows.map((r) => read(r, key))) : null;
    return total ? (
      <span key={key} className="list-group-total" title={noteOf(total, rows.length)}>
        {label}, {TOTAL_LABELS[op!].toLowerCase()} : <strong>{total.text}</strong>
      </span>
    ) : null;
  });
}
