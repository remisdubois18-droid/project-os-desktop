/**
 * Écran « Types de fichiers lus » (lot FMT-0, lecture seule) : la matrice format × opération × fidélité calculée par
 * la même fonction que `docs/formats/MATRICE.md` (`core/formats/matrix.ts`). Aucun format n'y est affiché pris en
 * charge sans preuve (test automatisé du dépôt) ; aucun format de l'inventaire n'est masqué (R-02, R-20).
 *
 * Textes (demande U-4 du chantier U, guide du ton `docs/ergonomie/TON.md` ; choix réversible R-42) : le tableau
 * principal montre un état court par opération ; la partie de l'application et la fidélité (« structure conservée ») sont dans un
 * bloc replié « Détails techniques » par famille. Responsable, lot, essais et références de décision restent dans
 * `MATRICE.md` : ils ne servent pas à la personne (G-documents-17).
 */
import { useMemo, useState } from 'react';
import { buildMatrix, cellFullLabel, cellShortLabel, essentialCells, type CellState, type MatrixCell, type MatrixRow } from '../../../core/formats/matrix';
import { FAMILY_LABELS, FIDELITY_LABELS, FORMAT_FAMILIES, FORMAT_MODULES, FORMAT_OPERATIONS, OPERATION_LABELS, type Fidelity, type FormatFamily } from '../../../core/formats/types';
import { plural } from '../../components/text';
import { Badge, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { ConverterStatusBlock } from './ExportPdfAction';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import type { OneReaderStatus } from '../../../core/documents/one';
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';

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

/** Case du tableau principal : état court ; le détail est écrit sous le tableau (« détail et limites »). */
function Cell({ cell }: { cell: MatrixCell }) {
  if (cell.state === 'na') return <span className="muted small">sans objet</span>;
  return (
    <span>
      <Badge tone={TONES[cell.state]}>{cellShortLabel(cell)}</Badge>
      {cell.partial && <span className="small" style={{ display: 'block' }}>{cell.partial}</span>}
    </span>
  );
}

/** Case de « Détails techniques » : libellé complet avec la fidélité. */
function TechCell({ cell }: { cell: MatrixCell }) {
  if (cell.state === 'na') return <span className="muted small">sans objet</span>;
  return <span>{cellFullLabel(cell)}</span>;
}

/** Mentions de fabrication : fichiers et essais du dépôt, recette, références de décision, d'écart et de chantier. */
const MAKING = /`|\bF[1-3]\b|\bde R\b|\bprimitives des connecteurs\b|npm run|\.(?:test|spec)\.ts|tests\/|\be2e\b|\brecette\b|\b(?:ADR|D|EC|FMT|L|LIV|R)-[A-Z0-9]|\bmission \d|\bchantier\b|\bcoordination\b|convertisseur simulé|\bqualification\b|qualifié|témoin|\btests? de\b|\bDebian\b|épinglé/iu;

/**
 * Détail ou limite d'un format, sans ses mentions de fabrication : une parenthèse qui en porte une est retirée, puis chaque
 * phrase, ou chaque partie de phrase entre points-virgules, qui en porte une. Une extension (« .eml ») reste, sans ses accents graves ;
 * tout autre nom entre accents graves est un nom de code. Texte vide : rien pour la personne.
 */
export function personText(source: string): string {
  // Un code de fidélité collé à un nom (« Normalisation F3 des classeurs ») s'en va seul ; ailleurs, il emporte sa parenthèse ou sa phrase.
  const text = source.replace(/`(\.[a-z0-9]{1,8})`/giu, '$1').replace(/(\p{L}) F[1-3]\b/gu, '$1');
  let out = '';
  let inside = '';
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth += 1;
    if (depth === 0) out += c;
    else inside += c;
    if (c !== ')' || depth === 0) continue;
    depth -= 1;
    if (depth > 0) continue;
    out = MAKING.test(inside) ? out.trimEnd() : out + inside;
    inside = '';
  }
  const kept = (out + inside).split(/(?<=\.) (?=[\p{Lu}«])/u).map(withoutMaking).filter(Boolean).join(' ').trim();
  return kept.charAt(0).toUpperCase() + kept.slice(1);
}

/** Une phrase sans ses parties de fabrication ; sa tête retirée (« Contenu actif : … »), le reste n'aurait plus de sujet. */
function withoutMaking(sentence: string): string {
  const parts = sentence.split(' ; ');
  if (MAKING.test(parts[0]!)) return '';
  const kept = parts.filter((p) => !MAKING.test(p)).join(' ; ');
  return kept === sentence || /[.!?…]$/.test(kept) ? kept : `${kept}${sentence.endsWith('.') ? '.' : ''}`;
}

const covers = (r: MatrixRow) => FORMAT_OPERATIONS.some((op) => r.cells[op].state === 'covered');

/** Recherche « Quel fichier ? » : minuscules, sans accents ; « rapport.mpp » ou « mpp » cherchent l'extension. */
export function normalizeQuery(text: string): string {
  return text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function matchesQuery(r: MatrixRow, q: string): boolean {
  const ext = q.includes('.') ? q.slice(q.lastIndexOf('.')) : `.${q}`;
  if (r.format.extensions.some((e) => e.toLowerCase() === ext)) return true;
  return normalizeQuery(r.format.label).includes(q);
}

/** Réponse courte par format trouvé : les opérations prises en charge (entièrement ou en partie), sans le détail technique. */
export function formatAnswers(found: MatrixRow[]): { key: string; label: string; extensions: string; ops: string[] }[] {
  const byFormat = new Map<string, { key: string; label: string; extensions: string; ops: string[] }>();
  for (const r of found) {
    const entry = byFormat.get(r.format.key) ?? { key: r.format.key, label: r.format.label, extensions: r.format.extensions.join(', '), ops: [] };
    for (const op of FORMAT_OPERATIONS) {
      const st = r.cells[op].state;
      if (st !== 'covered' && st !== 'partial') continue;
      const label = OPERATION_LABELS[op];
      const text = `${label.charAt(0).toLowerCase()}${label.slice(1)}${st === 'partial' ? ' (en partie)' : ''}`;
      if (!entry.ops.includes(text)) entry.ops.push(text);
    }
    byFormat.set(r.format.key, entry);
  }
  return [...byFormat.values()];
}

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
  const status = useQuery(() => call('documents.oneStatus', {}), [], exceptProjectContent);
  return (
    <div className="documents-block">
      <h3 aria-level={2}>Lecteur OneNote (import des fichiers .one)</h3>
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
  const [query, setQuery] = useState('');
  const q = normalizeQuery(query);
  const shown = rows.filter((r) => (family === 'all' || r.format.family === family) && (state === 'all' || (state === 'covered' ? covers(r) : !covers(r))) && (!q || matchesQuery(r, q)));
  const answer = q ? formatAnswers(rows.filter((r) => matchesQuery(r, q))) : [];
  // Formats distincts (un format peut avoir une ligne par module) ayant au moins une opération couverte (MC73-L-1).
  const coveredFormats = new Set(rows.filter(covers).map((r) => r.format.key)).size;
  // Écarts bloquants : opérations indispensables sans voie dans Project OS (même calcul que MATRICE.md).
  const blocking = essentialCells(rows).filter((e) => e.cell.state === 'blocking');

  return (
    <div className="page documents-formats">
      <header className="documents-header">
        <div>
          <h1>Types de fichiers lus</h1>
          <MoreHelp lead="Tapez un nom de fichier ou une extension pour savoir ce que Project OS en fait.">
            <p>
              Pour chaque format : ce que Project OS sait faire (importer, prévisualiser, générer, exporter, modifier dans Project OS,
              diffuser). Un format que Project OS ne sait pas encore traiter reste visible : « à faire » ou « non déclaré ». Une opération
              indispensable qui manque encore est marquée « écart bloquant » : pour elle, ouvrez le fichier dans l’éditeur de votre
              poste. Avant de diffuser un fichier produit ici, ouvrez-le une fois dans Word, Excel ou LibreOffice.
            </p>
          </MoreHelp>
        </div>
      </header>
      {/* Audit de simplicité (S5) : la page répond d'abord à « Quel fichier ? » ; le tableau complet est replié. */}
      <div className="documents-block">
        <FormField label="Quel fichier ?" htmlFor="formats-query">
          <input id="formats-query" type="search" value={query} placeholder="Exemple : .mpp, Excel, PDF" onChange={(e) => setQuery(e.target.value)} />
        </FormField>
        {q && (
          <ul className="small" data-formats-answer>
            {answer.length === 0 ? (
              <li>Aucun format connu ne correspond à « {query.trim()} ».</li>
            ) : (
              answer.map((a) => (
                <li key={a.key}>
                  <strong>{a.label}</strong> ({a.extensions}) : {a.ops.length > 0 ? a.ops.join(', ') : 'pas encore pris en charge'}.
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      <ConverterStatusBlock />
      <OneReaderStatusBlock />
      <OtherActions label="Tous les formats et leur détail" openWhen={!!q} testId="formats-all">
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
            <h3 aria-level={2}>{FAMILY_LABELS[f]}</h3>
            {/* D-336 (RGAA 7.3, WCAG 2.1.1) : tableau qui défile sans contrôle à l'intérieur, donc atteignable au clavier pour défiler. */}
            <div className="table-wrap" tabIndex={0} role="region" aria-label={`Formats : ${FAMILY_LABELS[f]}`}>
              <table aria-label={`Formats : ${FAMILY_LABELS[f]}`} className="documents-formats-table">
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
              <p className="small">Fidélité : {([1, 2, 3] as Fidelity[]).map((f) => FIDELITY_LABELS[f]).join(', ')}, du moins au plus complet.</p>
              <div className="table-wrap" tabIndex={0} role="region" aria-label={`Détails techniques : ${FAMILY_LABELS[f]}`}>
                <table aria-label={`Détails techniques : ${FAMILY_LABELS[f]}`} className="documents-formats-tech">
                  <thead>
                    <tr>
                      <th>Format</th>
                      <th>Partie de l’application</th>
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
                        </td>
                        <td className="small">{FORMAT_MODULES[r.module].label}</td>
                        {FORMAT_OPERATIONS.map((op) => (
                          <td key={op} data-operation={op}>
                            <TechCell cell={r.cells[op]} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            {familyRows
              .map((r) => ({
                r,
                details: FORMAT_OPERATIONS.map((op) => ({ op, text: personText(r.cells[op].detail ?? '') })).filter((d) => d.text),
                limits: r.limits.map(personText).filter(Boolean),
              }))
              .filter(({ limits }) => limits.length > 0)
              .map(({ r, details, limits }) => (
                <details key={`${r.format.key}/${r.module}/limits`} className="content-review">
                  <summary>
                    {r.format.label} ({r.format.extensions.join(', ')}) : détail et limites
                  </summary>
                  <ul>
                    {details.map(({ op, text }) => (
                      <li key={op}>
                        {OPERATION_LABELS[op]} ({cellShortLabel(r.cells[op])}) : {text}
                      </li>
                    ))}
                    {limits.map((l) => (
                      <li key={l}>Limite : {l}</li>
                    ))}
                  </ul>
                </details>
              ))}
          </section>
        );
      })}
      </OtherActions>
    </div>
  );
}
