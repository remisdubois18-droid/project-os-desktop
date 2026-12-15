/**
 * Écran « Formats pris en charge » (lot FMT-0, lecture seule) : la matrice format × opération × fidélité calculée par
 * la même fonction que `docs/formats/MATRICE.md` (`core/formats/matrix.ts`). Aucun format n'y est affiché pris en
 * charge sans preuve (test automatisé du dépôt) ; aucun format de l'inventaire n'est masqué (R-02, R-20).
 *
 * Textes (demande U-4 du chantier U, guide du ton `docs/ergonomie/TON.md` ; choix réversible R-42) : le tableau
 * principal montre un état court par opération ; module, responsable, lot et fidélité (« couvert F3 ») sont dans un
 * bloc replié « Détails techniques » par famille.
 */
import { useMemo, useState } from 'react';
import { buildMatrix, cellLabel, cellShortLabel, essentialCells, type CellState, type MatrixCell, type MatrixRow } from '../../../core/formats/matrix';
import { FAMILY_LABELS, FIDELITY_LABELS, FORMAT_FAMILIES, FORMAT_MODULES, FORMAT_OPERATIONS, OPERATION_LABELS, type Fidelity, type FormatFamily } from '../../../core/formats/types';
import { plural } from '../../components/text';
import { Badge, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { ConverterStatusBlock } from './ExportPdfAction';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { OneReaderStatus } from '../../../core/documents/one';

const TONES: Record<CellState, string> = {
  covered: 'success',
  partial: 'warning',
  untested: 'warning',
  todo: 'neutral',
  // Opération indispensable sans voie dans Project OS (tranche Doc-E, L2.3-o).
  blocking: 'danger',
  undeclared: 'info',
  na: 'neutral',
};

type StateFilter = 'all' | 'covered' | 'pending';

/** Case du tableau principal : état court ; libellé complet et détail en infobulle. */
function Cell({ cell }: { cell: MatrixCell }) {
  if (cell.state === 'na') return <span className="muted small">sans objet</span>;
  return (
    <span>
      <Badge tone={TONES[cell.state]} title={[cellLabel(cell), cell.detail].filter(Boolean).join(' — ')}>{cellShortLabel(cell)}</Badge>
      {cell.partial && <span className="small" style={{ display: 'block' }}>{cell.partial}</span>}
    </span>
  );
}

/** Case de « Détails techniques » : libellé complet avec la fidélité. */
function TechCell({ cell }: { cell: MatrixCell }) {
  if (cell.state === 'na') return <span className="muted small">sans objet</span>;
  return <span title={cell.fidelity ? `F${cell.fidelity} : ${FIDELITY_LABELS[cell.fidelity]}` : undefined}>{cellLabel(cell)}</span>;
}

const covers = (r: MatrixRow) => FORMAT_OPERATIONS.some((op) => r.cells[op].state === 'covered');

/** État du lecteur OneNote : disponible, absent (composant ou système non pris en charge) ou refusé (vérification ou confinement), avec la raison courte. */
export function OneReaderStatusView({ status }: { status: OneReaderStatus }) {
  const absent = status.reason === 'COMPONENT_MISSING' || status.reason === 'UNSUPPORTED_PLATFORM';
  const label = status.available ? 'disponible' : absent ? 'absent' : 'refusé';
  return (
    <p className="small" data-one-state={label}>
      <Badge tone={status.available ? 'success' : absent ? 'neutral' : 'warning'}>{label}</Badge> {status.message}
    </p>
  );
}

function OneReaderStatusBlock() {
  const status = useQuery(() => call('documents.oneStatus', {}), []);
  return (
    <div className="documents-block">
      <h3>Lecteur OneNote (import des fichiers .one)</h3>
      {status.error && <ErrorBanner error={status.error} />}
      {!status.data && !status.error && <Spinner />}
      {status.data && <OneReaderStatusView status={status.data} />}
    </div>
  );
}

export function FormatsPage() {
  const rows = useMemo(() => buildMatrix(), []);
  const [family, setFamily] = useState<FormatFamily | 'all'>('all');
  const [state, setState] = useState<StateFilter>('all');
  const shown = rows.filter((r) => (family === 'all' || r.format.family === family) && (state === 'all' || (state === 'covered' ? covers(r) : !covers(r))));
  // Formats distincts (un format peut avoir une ligne par module) ayant au moins une opération couverte (MC73-L-1).
  const coveredFormats = new Set(rows.filter(covers).map((r) => r.format.key)).size;
  // Écarts bloquants : opérations indispensables sans voie dans Project OS (même calcul que MATRICE.md).
  const blocking = essentialCells(rows).filter((e) => e.cell.state === 'blocking');

  return (
    <div className="page documents-formats">
      <header className="documents-header">
        <div>
          <h1>Formats pris en charge</h1>
          <p className="muted">
            Pour chaque format : ce que Project OS sait faire (importer, prévisualiser, générer, exporter, modifier dans Project OS,
            diffuser) et avec quelle fidélité. Un format n’est indiqué « pris en charge » que si un test automatisé le prouve. Les
            autres restent visibles : « à faire » ou « non déclaré ». Une opération indispensable que Project OS ne sait pas encore
            faire est marquée « écart bloquant » : pour elle, il faut encore ouvrir le fichier dans l’éditeur de votre poste.
            L’ouverture réelle dans Word, Excel ou LibreOffice reste à vérifier en recette.
          </p>
        </div>
      </header>
      <ConverterStatusBlock />
      <OneReaderStatusBlock />
      <div className="documents-block">
        <p className="small" data-formats-summary>
          {plural(coveredFormats, 'format pris en charge', 'formats pris en charge', 'Aucun format pris en charge')}.
        </p>
        <p className="small" data-formats-blocking={blocking.length}>
          {blocking.length === 0
            ? 'Aucun écart bloquant parmi les opérations indispensables.'
            : `${plural(blocking.length, 'écart bloquant', 'écarts bloquants')} parmi les opérations indispensables : ${blocking.map((e) => `${e.row.format.label} (${OPERATION_LABELS[e.operation]})`).join(', ')}.`}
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
              <option value="covered">Pris en charge (au moins une opération)</option>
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
            {/* D-336 (RGAA 7.3, WCAG 2.1.1) : tableau qui défile sans contrôle à l'intérieur, donc atteignable au clavier pour défiler. */}
            <div className="table-wrap" tabIndex={0} role="region" aria-label={`Formats : ${FAMILY_LABELS[f]}`}>
              <table className="documents-formats-table">
                <thead>
                  <tr>
                    <th>Format</th>
                    <th>Extensions</th>
                    {FORMAT_OPERATIONS.map((op) => (
                      <th key={op}>{OPERATION_LABELS[op]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {familyRows.map((r) => (
                    <tr key={`${r.format.key}/${r.module}`} data-format={r.format.key} data-module={r.module}>
                      <td>
                        {r.format.label}
                        {r.format.note && r.first && <div className="muted small">{r.format.note}</div>}
                        {rows.filter((o) => o.format.key === r.format.key).length > 1 && <div className="muted small">{FORMAT_MODULES[r.module].label}</div>}
                      </td>
                      <td className="small">{r.format.extensions.join(', ')}</td>
                      {FORMAT_OPERATIONS.map((op) => (
                        <td key={op} data-operation={op}>
                          <Cell cell={r.cells[op]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="content-review documents-formats-details">
              <summary>Détails techniques</summary>
              <p className="small">Fidélité : {([1, 2, 3] as Fidelity[]).map((f) => `F${f} ${FIDELITY_LABELS[f]}`).join(' · ')}.</p>
              <div className="table-wrap" tabIndex={0} role="region" aria-label={`Détails techniques : ${FAMILY_LABELS[f]}`}>
                <table className="documents-formats-tech">
                  <thead>
                    <tr>
                      <th>Format</th>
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
                          {r.format.technicalNote && r.first && <div className="muted small">{r.format.technicalNote}</div>}
                        </td>
                        <td className="small">
                          {FORMAT_MODULES[r.module].label}
                          <div className="muted">{FORMAT_MODULES[r.module].owner}</div>
                        </td>
                        {FORMAT_OPERATIONS.map((op) => (
                          <td key={op} data-operation={op}>
                            <TechCell cell={r.cells[op]} />
                          </td>
                        ))}
                        <td className="small">{r.format.lot}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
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
