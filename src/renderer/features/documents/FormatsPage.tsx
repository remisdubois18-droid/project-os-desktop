/**
 * Écran « Formats pris en charge » (lot FMT-0, lecture seule) : la matrice format × opération × fidélité calculée par
 * la même fonction que `docs/formats/MATRICE.md` (`core/formats/matrix.ts`). Aucun format n'y est affiché pris en
 * charge sans preuve (test automatisé du dépôt) ; aucun format de l'inventaire n'est masqué (R-02, R-20).
 */
import { useMemo, useState } from 'react';
import { buildMatrix, cellLabel, type CellState, type MatrixCell, type MatrixRow } from '../../../core/formats/matrix';
import { FAMILY_LABELS, FIDELITY_LABELS, FORMAT_FAMILIES, FORMAT_MODULES, FORMAT_OPERATIONS, OPERATION_LABELS, type Fidelity, type FormatFamily } from '../../../core/formats/types';
import { Badge, FormField } from '../../components/ui';
import { ConverterStatusBlock } from './ExportPdfAction';

const TONES: Record<CellState, string> = {
  covered: 'success',
  untested: 'warning',
  todo: 'neutral',
  undeclared: 'info',
  na: 'neutral',
};

type StateFilter = 'all' | 'covered' | 'pending';

function Cell({ cell }: { cell: MatrixCell }) {
  if (cell.state === 'na') return <span className="muted small">sans objet</span>;
  return (
    <Badge tone={TONES[cell.state]} title={[cell.detail, cell.fidelity ? `F${cell.fidelity} : ${FIDELITY_LABELS[cell.fidelity]}` : null].filter(Boolean).join(' — ')}>
      {cellLabel(cell)}
    </Badge>
  );
}

const covers = (r: MatrixRow) => FORMAT_OPERATIONS.some((op) => r.cells[op].state === 'covered');

export function FormatsPage() {
  const rows = useMemo(() => buildMatrix(), []);
  const [family, setFamily] = useState<FormatFamily | 'all'>('all');
  const [state, setState] = useState<StateFilter>('all');
  const shown = rows.filter((r) => (family === 'all' || r.format.family === family) && (state === 'all' || (state === 'covered' ? covers(r) : !covers(r))));
  const coveredRows = rows.filter(covers);

  return (
    <div className="page documents-formats">
      <header className="documents-header">
        <div>
          <h1>Formats pris en charge</h1>
          <p className="muted">
            Pour chaque format : ce que Project OS sait faire (importer, prévisualiser, générer, exporter) et avec quelle fidélité. Un format
            n’est indiqué « couvert » que si un test automatisé le prouve ; les autres restent visibles, « à faire » ou « non déclaré par
            son module ». La modification d’un fichier se fait dans l’éditeur de votre poste. L’ouverture réelle dans Word, Excel ou
            LibreOffice reste à vérifier en recette.
          </p>
        </div>
      </header>
      <ConverterStatusBlock />
      <div className="documents-block">
        <p className="small">
          Fidélité : {([1, 2, 3] as Fidelity[]).map((f) => `F${f} ${FIDELITY_LABELS[f]}`).join(' · ')}. {coveredRows.length} format(s) pris en charge sur{' '}
          {new Set(rows.map((r) => r.format.key)).size} inventoriés.
        </p>
        <div className="documents-inline">
          <FormField label="Famille" htmlFor="formats-family">
            <select id="formats-family" value={family} onChange={(e) => setFamily(e.target.value as FormatFamily | 'all')}>
              <option value="all">Toutes les familles</option>
              {FORMAT_FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {FAMILY_LABELS[f]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="État" htmlFor="formats-state">
            <select id="formats-state" value={state} onChange={(e) => setState(e.target.value as StateFilter)}>
              <option value="all">Tous les formats</option>
              <option value="covered">Pris en charge (au moins une opération couverte)</option>
              <option value="pending">Pas encore pris en charge</option>
            </select>
          </FormField>
        </div>
      </div>
      {FORMAT_FAMILIES.map((f) => {
        const familyRows = shown.filter((r) => r.format.family === f);
        if (familyRows.length === 0) return null;
        return (
          <section key={f} className="documents-block" aria-label={FAMILY_LABELS[f]}>
            <h3>{FAMILY_LABELS[f]}</h3>
            <div className="table-wrap">
              <table className="documents-formats-table">
                <thead>
                  <tr>
                    <th>Format</th>
                    <th>Extensions</th>
                    <th>Module</th>
                    {FORMAT_OPERATIONS.map((op) => (
                      <th key={op}>{OPERATION_LABELS[op]}</th>
                    ))}
                    <th>Lot</th>
                  </tr>
                </thead>
                <tbody>
                  {familyRows.map((r) => (
                    <tr key={`${r.format.key}/${r.module}`} data-format={r.format.key} data-module={r.module}>
                      <td>
                        {r.format.label}
                        {r.format.note && r.first && <div className="muted small">{r.format.note}</div>}
                      </td>
                      <td className="small">{r.format.extensions.join(', ')}</td>
                      <td className="small">
                        {FORMAT_MODULES[r.module].label}
                        <div className="muted">{FORMAT_MODULES[r.module].owner}</div>
                      </td>
                      {FORMAT_OPERATIONS.map((op) => (
                        <td key={op} data-operation={op}>
                          <Cell cell={r.cells[op]} />
                        </td>
                      ))}
                      <td className="small">{r.format.lot}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {familyRows
              .filter((r) => r.limits.length > 0)
              .map((r) => (
                <details key={`${r.format.key}/${r.module}/limits`} className="content-review">
                  <summary>
                    {r.format.label} ({r.format.extensions.join(', ')}) : détail et limites
                  </summary>
                  <ul>
                    {FORMAT_OPERATIONS.filter((op) => r.cells[op].detail).map((op) => (
                      <li key={op}>
                        {OPERATION_LABELS[op]} — {cellLabel(r.cells[op])} : {r.cells[op].detail}
                      </li>
                    ))}
                    {r.limits.map((l) => (
                      <li key={l}>Limite : {l}</li>
                    ))}
                  </ul>
                </details>
              ))}
          </section>
        );
      })}
    </div>
  );
}
