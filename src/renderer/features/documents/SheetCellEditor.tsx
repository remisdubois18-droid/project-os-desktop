/**
 * D-288, tranche Doc-G (T-XLSX) — cellules d'un classeur Excel reçu, lues par `documents.readNative` : une grille par feuille
 * (lignes et colonnes du tableur), nombres et dates écrits à la française. Une cellule verrouillée (calculée, fusionnée, en-tête
 * de tableau, texte enrichi…) est montrée avec son motif et jamais envoyée ; une feuille non modifiable ici est dite avec son
 * motif. Seules les cellules modifiées sont envoyées à `documents.saveNativeVersion` (`cellEdits`) ; l'enchaînement
 * d'enregistrement, de refus et de reprise reste celui de `NativeEditor`.
 */
import type { NativeSheet, NativeSheetCell } from '../../../core/contracts/api/documents';
import { columnLetters } from '../../../core/connectors/xlsx-sheet';
import { plural } from '../../components/text';
import './native-office.css';

/** Brouillon : valeur saisie par cellule (`feuille!référence`). */
export type CellDraft = Readonly<Record<string, string>>;

export const cellKey = (sheet: string, ref: string) => `${sheet}!${ref}`;

/** Cellules modifiées du brouillon (valeur différente de la valeur lue), dans l'ordre des feuilles ; jamais une verrouillée. */
export function cellEdits(sheets: readonly NativeSheet[], draft: CellDraft): { sheet: string; ref: string; value: string }[] {
  return sheets.flatMap((s) =>
    s.rows
      .flatMap((r) => r.cells)
      .filter((c) => c.locked === null && draft[cellKey(s.name, c.ref)] !== undefined && draft[cellKey(s.name, c.ref)] !== c.text)
      .map((c) => ({ sheet: s.name, ref: c.ref, value: draft[cellKey(s.name, c.ref)]! })),
  );
}

const HINT: Record<NativeSheetCell['kind'], string> = {
  number: 'Nombre écrit à la française (par exemple 1 234,5)',
  date: 'Date au format JJ/MM/AAAA',
  text: 'Texte',
  empty: 'Cellule vide : un nombre à la française est enregistré comme nombre, sinon comme texte',
};

interface Props {
  sheets: readonly NativeSheet[];
  draft: CellDraft;
  editing: boolean;
  onChange: (key: string, value: string) => void;
}

/** Lettres d'une colonne : fonction de l'écrivain des classeurs (CH-12). */
const letters = columnLetters;

export function SheetCellEditor({ sheets, draft, editing, onChange }: Props) {
  return (
    <div className="native-sheets" data-testid="native-sheets">
      {sheets.map((s) => {
        const locked = s.rows.flatMap((r) => r.cells).filter((c) => c.locked !== null);
        return (
          <section key={s.name} className="native-sheet" data-native-sheet={s.name} aria-label={`Feuille « ${s.name} »`}>
            <h4>Feuille « {s.name} »</h4>
            {s.locked !== null ? (
              <p className="banner banner-info small" role="note" data-native-sheet-locked="true">
                Non modifiable ici : {s.locked}. Elle est gardée à l’identique ; pour la modifier, ouvrez le classeur dans l’éditeur du poste.
              </p>
            ) : (
              <>
                <div className="table-wrap native-sheet-grid">
                  <table aria-label={`Feuille « ${s.name} »`} className="table">
                    <thead>
                      <tr>
                        <th scope="col"><span className="sr-only">Ligne</span></th>
                        {Array.from({ length: s.columns }, (_, c) => <th key={c} scope="col">{letters(c)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {s.rows.map((r) => (
                        <tr key={r.line}>
                          <th scope="row">{r.line}</th>
                          {r.cells.map((c) => {
                            const key = cellKey(s.name, c.ref);
                            if (c.locked !== null) {
                              return (
                                <td key={c.ref} className="native-cell-locked" data-native-cell={c.ref} data-native-locked="true" title={`Cellule ${c.ref} verrouillée : ${c.locked}`}>
                                  {c.text}
                                </td>
                              );
                            }
                            if (!editing) return <td key={c.ref} data-native-cell={c.ref}>{c.text}</td>;
                            return (
                              <td key={c.ref} data-native-cell={c.ref}>
                                <input aria-label={`Feuille « ${s.name} », cellule ${c.ref}`} title={HINT[c.kind]} inputMode={c.kind === 'number' ? 'decimal' : undefined} value={draft[key] ?? c.text} onChange={(e) => onChange(key, e.target.value)} />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {locked.length > 0 && (
                  <details className="native-sheet-locked-list" data-native-locked-list={s.name}>
                    <summary className="small">{plural(locked.length, 'cellule verrouillée', 'cellules verrouillées')} ({locked.length > 1 ? 'gardées telles quelles' : 'gardée telle quelle'})</summary>
                    <ul className="small">
                      {locked.map((c) => (
                        <li key={c.ref} data-native-locked-cell={c.ref}>
                          {c.ref} : {c.locked}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
