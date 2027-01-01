/**
 * Vue « Choix selon le budget » du Portefeuille (D-576) : quels projets et quelles demandes tiennent dans le budget et les jours
 * disponibles, en gardant le plus fort total de scores. On essaie plusieurs limites, on impose ou on écarte, on compare les essais,
 * puis on enregistre la décision comme arbitrage. Rien n'est modifié dans les projets ni dans les demandes.
 */
import type { SortColumns } from '../../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../../components/table-sort/TableSort';
import { useMemo, useState } from 'react';
import type { PortfolioSelection, SelectionCandidate, SelectionEntry, SelectionMode } from '../../../../core/contracts/api/portfolio-selection';
import { nameTaken } from '../../../../core/portfolio/names';
import { formatAmount, formatMoney } from '../../../../core/finance/format';
import { usualCurrency } from '../../../../core/portfolio/currency';
import { asIsText, budgetCurve, decisionText, displayOrder, scoreShare, SELECTION_MODE_LABELS, SELECTION_REASON_LABELS, selectionKey, solveSelection, uncountedProjects, uncountedText, type SelectionOutcome, type SelectionRow } from '../../../../core/portfolio/selection';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Chart } from '../../../components/chart/Chart';
import { useCommitField } from '../../../components/commit-field';
import { Sign } from '../../../components/icons';
import { afterLeaveGuards } from '../../../components/leave-guard';
import { OtherActions } from '../../../components/OtherActions';
import { ScreenExportButton } from '../../../components/print/ScreenExportDialog';
import { ProgressBar } from '../../../components/progress-bar';
import { plural } from '../../../components/text';
import { useSaveQueue } from '../../../components/use-save-queue';
import { PageExport } from '../../../components/page-actions';
import { Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { useNavigation } from '../../../shell/navigation';
import { ArbitrationForm, type ArbitrationDraft } from '../arbitrations/ArbitrationsPanel';
import { optionalNumber } from '../requests/RequestForm';
import { Rules, useOpenProject } from '../shared';
import { SharingNote, usePortfolioSharing } from '../SharingNote';
import { CompareSelections } from './CompareSelections';
import { percentText, withUnit } from '../../../../core/domain/spacing';
import './selection.css';

/** Nombre facultatif, enregistré en quittant le champ ou par Entrée ; illisible : la phrase sous le champ, rien n'est enregistré. */
function NumberField({ id, label, hint, value, onCommit, compact = false }: { id: string; label: string; hint?: string; value: number | null; onCommit: (n: number | null) => void; compact?: boolean }) {
  const shown = value === null ? '' : formatAmount(value);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const typed = optionalNumber(text ?? '');
  const commit = () => {
    if (text === null) return;
    setError(typed.error);
    if (typed.error) return;
    setText(null);
    if (typed.value !== value) onCommit(typed.value);
  };
  const leave = useCommitField({ pending: text !== null && text !== shown, valid: !typed.error, commit });
  const input = (
    <input
      id={id}
      inputMode="decimal"
      value={text ?? shown}
      placeholder={compact ? 'À saisir' : 'Sans limite'}
      aria-label={compact ? label : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={compact && error ? `${id}-error` : undefined}
      onChange={(e) => setText(e.target.value)}
      onBlur={leave}
      onKeyDown={(e) => {
        if (e.key === 'Enter') leave();
      }}
    />
  );
  if (compact)
    return (
      <>
        {input}
        {error && (
          <span id={`${id}-error`} role="alert" className="selection-error">
            {error}
          </span>
        )}
      </>
    );
  return (
    <FormField label={label} htmlFor={id} hint={hint} error={error}>
      {input}
    </FormField>
  );
}

function TextField({ id, label, value, refuse, onCommit }: { id: string; label: string; value: string; refuse?: (v: string) => string | undefined; onCommit: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const next = text?.trim() || value;
  const problem = next === value ? undefined : refuse?.(next);
  const commit = () => {
    setError(problem);
    if (problem) return;
    setText(null);
    if (next !== value) onCommit(next);
  };
  const leave = useCommitField({ pending: next !== value, valid: !problem, commit });
  return (
    <FormField label={label} htmlFor={id} error={error}>
      <input id={id} value={text ?? value} maxLength={id.endsWith('currency') ? 16 : 120} aria-invalid={error ? true : undefined} onChange={(e) => setText(e.target.value)} onBlur={leave} onKeyDown={(e) => e.key === 'Enter' && leave()} />
    </FormField>
  );
}

/** Trois nombres à lire d'abord : combien, à quel coût, pour quelle part du score. */
function Summary({ selection: s, outcome: o, showLoad }: { selection: PortfolioSelection; outcome: SelectionOutcome; showLoad: boolean }) {
  const share = scoreShare(o);
  return (
    <div className="selection-summary" role="status" data-essai-resultat="">
      <p>
        <strong>{o.kept}</strong> {o.kept > 1 ? 'retenus' : 'retenu'} sur {o.rows.length}
      </p>
      <div className={o.overBudget ? 'is-over' : undefined}>
        <p>
          <strong>
            {formatMoney(o.cost)} {s.currency}
          </strong>
          {s.budget !== null && ` sur ${formatMoney(s.budget)}`}
        </p>
        {s.budget !== null && <ProgressBar done={o.cost} counted={s.budget} />}
        {o.overBudget && s.budget !== null && (
          <p className="selection-over">
            <Sign kind="warning" /> Dépasse de {formatMoney(o.cost - s.budget)} {s.currency}
          </p>
        )}
        {asIsText(s.currency, o.rows) && <p className="muted small">{asIsText(s.currency, o.rows)}</p>}
        {o.keptWithoutCost > 0 && <p className="muted small">{plural(o.keptWithoutCost, 'élément retenu sans coût', 'éléments retenus sans coût')}</p>}
      </div>
      {showLoad && (
        <div className={o.overLoad ? 'is-over' : undefined}>
          <p>
            <strong>{formatAmount(o.loadDays)} j</strong>
            {s.loadDays !== null && ` sur ${formatAmount(s.loadDays)}`}
          </p>
          {s.loadDays !== null && <ProgressBar done={o.loadDays} counted={s.loadDays} />}
          {o.overLoad && s.loadDays !== null && (
            <p className="selection-over">
              <Sign kind="warning" /> Dépasse de {formatAmount(o.loadDays - s.loadDays)} j
            </p>
          )}
          {o.keptWithoutLoad > 0 && <p className="muted small">{plural(o.keptWithoutLoad, 'élément retenu sans charge', 'éléments retenus sans charge')}</p>}
        </div>
      )}
      {share !== null && (
        <p>
          <strong>{percentText(share * 100)}</strong> du score total
        </p>
      )}
    </div>
  );
}

function CandidateRow({ row: r, candidate, currency, showLoad, onEntry, onOpen }: { row: SelectionRow; candidate: SelectionCandidate | undefined; currency: string; showLoad: boolean; onEntry: (patch: Partial<SelectionEntry>) => void; onOpen: () => void }) {
  const cost = candidate?.cost ?? null;
  // Un coût connu se lit ; un coût absent, d'une autre devise ou déjà saisi ici se saisit dans l'essai.
  const typeCost = r.costTyped || cost === null || r.foreign !== null;
  const id = `sel-${r.kind}-${r.id}`;
  return (
    <tr data-choix={r.name} data-retenu={r.kept}>
      <td>{r.kept ? <span className="selection-kept"><Sign kind="yes" /> Retenu</span> : <span className="muted">Non</span>}</td>
      <th scope="row">
        <button type="button" className="link-button" onClick={onOpen}>
          {r.name}
        </button>
        <span className="demand-from">{[r.kind === 'request' ? 'Demande' : 'Projet', r.ref, candidate?.program ?? candidate?.direction].filter(Boolean).join(' · ')}</span>
      </th>
      <td>{r.score === null ? '—' : percentText(r.score)}</td>
      <td className="selection-number">
        {typeCost ? (
          <>
            <NumberField compact id={`${id}-cost`} label={`Coût de ${r.name} (${currency})`} value={r.costTyped ? r.cost : null} onCommit={(n) => onEntry({ cost: n })} />
            {r.foreign && <span className="muted small">{`${r.cost === null ? 'Non compté : ' : 'Compté : '}${withUnit(formatMoney(r.foreign.cost), r.foreign.currency)}`}</span>}
          </>
        ) : (
          <>
            {withUnit(formatMoney(cost), currency)}
            {r.costFrom && <span className="muted small">{` d’après ${r.costFrom}`}</span>}
          </>
        )}
      </td>
      {showLoad && (
        <td className="selection-number">
          <NumberField compact id={`${id}-load`} label={`Charge de ${r.name} (jours)`} value={r.loadDays} onCommit={(n) => onEntry({ loadDays: n })} />
        </td>
      )}
      <td className="muted">{SELECTION_REASON_LABELS[r.reason]}</td>
      <td>
        <select aria-label={`Votre choix pour ${r.name}`} value={r.mode} onChange={(e) => onEntry({ mode: e.target.value as SelectionMode })}>
          {(Object.keys(SELECTION_MODE_LABELS) as SelectionMode[]).map((m) => (
            <option key={m} value={m}>
              {SELECTION_MODE_LABELS[m]}
            </option>
          ))}
        </select>
      </td>
    </tr>
  );
}

const NO_ROWS: readonly SelectionRow[] = [];
/** Ce que compare chaque titre (D-1544). */
const SORTS: SortColumns<SelectionRow> = {
  kept: { value: (r) => Number(!r.kept) },
  name: { value: (r) => r.name },
  score: { value: (r) => r.score, first: -1 },
  cost: { value: (r) => r.cost, first: -1 },
  load: { value: (r) => r.loadDays, first: -1 },
  why: { value: (r) => SELECTION_REASON_LABELS[r.reason] },
};

const ARBITRATION_PROJECTS_MAX = 200;

/** Arbitrage proposé : chaque projet avec son effet ; les demandes sont nommées, leur décision reste à prendre dans leur fiche. */
function arbitrationDraft(s: PortfolioSelection, o: SelectionOutcome): ArbitrationDraft {
  const all = o.rows.filter((r) => r.kind === 'project');
  // Un arbitrage cite 200 projets au plus ; au-delà, seulement ceux qui sont retenus. L'essai joint les a tous.
  const projects = all.length <= ARBITRATION_PROJECTS_MAX ? all : all.filter((r) => r.kept).slice(0, ARBITRATION_PROJECTS_MAX);
  return {
    title: s.name,
    decision: decisionText(s, o),
    projectIds: projects.map((r) => r.id),
    notes: Object.fromEntries(projects.map((r) => [r.id, r.kept ? 'Retenu' : 'Non retenu'])),
    selection: { id: s.id, label: s.name },
  };
}

export function SelectionPanel({ today, onRecorded, onShowPriorities }: { today: string; onRecorded: () => void; onShowPriorities: () => void }) {
  const q = useQuery(() => call('portfolio.selections', { today }), [today]);
  const edits = useSaveQueue<PortfolioSelection>(
    (s) => call('portfolio.saveSelection', { id: s.id, rev: s.rev, name: s.name, budget: s.budget, currency: s.currency, loadDays: s.loadDays, note: s.note, entries: s.entries }),
    q.reload,
  );
  const sharing = usePortfolioSharing();
  const actions = useRunner({ once: true });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const [deciding, setDeciding] = useState<ArbitrationDraft | null>(null);
  const openProject = useOpenProject();
  const nav = useNavigation();
  const active = (q.data?.selections ?? []).filter((s) => s.archivedAt === null);
  const saved = active.find((s) => s.id === chosenId) ?? active[0] ?? null;
  const current = saved ? edits.shown(saved) : null;
  const candidates = q.data?.candidates;
  const outcome = useMemo(() => (current && candidates ? solveSelection(current, candidates) : null), [current, candidates]);
  const listed = useMemo(() => (outcome ? displayOrder(outcome.rows) : NO_ROWS), [outcome]);
  const sort = useTableSort('selection', listed, SORTS);
  const curve = useMemo(() => (current && candidates ? budgetCurve(current, candidates) : []), [current, candidates]);

  if (q.error) return <ErrorBanner error={q.error} />;
  if (!q.data || !candidates) return <Spinner />;
  const archived = q.data.selections.filter((s) => s.archivedAt !== null);

  const create = (from: PortfolioSelection | null) =>
    actions.run(async () => {
      await edits.settled();
      let n = active.length + 1;
      while (nameTaken('Un essai', `Essai ${n}`, q.data!.selections, null)) n += 1;
      const s = await call('portfolio.saveSelection', {
        name: `Essai ${n}`,
        budget: from?.budget ?? null,
        currency: from?.currency ?? usualCurrency(candidates.flatMap((c) => (c.cost === null ? [] : [c.currency])), '€'),
        loadDays: from?.loadDays ?? null,
        entries: from?.entries ?? [],
      });
      setChosenId(s.id);
      setComparing(false);
    });
  const archive = (id: string, value: boolean) => actions.run(() => call('portfolio.archiveSelection', { id, archived: value }));

  if (!saved || !current || !outcome)
    return (
      <div className="portfolio-panel">
        <ErrorBanner error={actions.error} />
        <EmptyState
          title="Quels projets tiennent dans votre budget ?"
          action={
            candidates.length > 0 ? (
              <Button variant="primary" disabled={actions.busy} onClick={() => void create(null)}>
                Créer un essai
              </Button>
            ) : undefined
          }
        >
          {candidates.length > 0
            ? 'Donnez un budget : l’essai retient les projets et les demandes qui rapportent le plus sans le dépasser.'
            : 'Il faut au moins un projet actif ou une demande à traiter.'}
        </EmptyState>
        <ArchivedList list={archived} busy={actions.busy} onRestore={(id) => void archive(id, false)} />
      </div>
    );

  const setEntry = (row: SelectionRow, patch: Partial<SelectionEntry>) => {
    const key = selectionKey(row);
    const before = current.entries.find((e) => selectionKey(e) === key) ?? { kind: row.kind, id: row.id, mode: 'auto' as const, cost: null, loadDays: null };
    edits.change(saved, { entries: [...current.entries.filter((e) => selectionKey(e) !== key), { ...before, ...patch }] });
  };
  const unrated = outcome.rows.filter((r) => r.score === null).length;
  // Les jours ne se montrent que lorsqu'ils comptent : une limite donnée, ou une charge saisie dans l'essai.
  const showLoad = current.loadDays !== null || current.entries.some((e) => e.loadDays !== null);
  const byKey = new Map(candidates.map((c) => [selectionKey(c), c]));
  const uncounted = sharing === 'none' ? 0 : uncountedProjects(current.entries, candidates);

  return (
    <div className="portfolio-panel selection">
      <SharingNote />
      <div className="selection-tabs">
        <span role="group" aria-label="Essais" className="selection-trials">
          {active.map((s) => (
            <Button
              key={s.id}
              size="sm"
              aria-pressed={!comparing && s.id === saved.id}
              onClick={() =>
                // Un nombre illisible n'est pas enregistré : changer d'essai ne l'efface pas sans question.
                afterLeaveGuards(() => {
                  setChosenId(s.id);
                  setComparing(false);
                })
              }
            >
              {edits.shown(s).name}
            </Button>
          ))}
          {active.length > 1 && (
            <Button size="sm" aria-pressed={comparing} onClick={() => afterLeaveGuards(() => setComparing(!comparing))}>
              Comparer les essais
            </Button>
          )}
        </span>
        <Button size="sm" variant="ghost" disabled={actions.busy} onClick={() => afterLeaveGuards(() => void create(current))}>
          Copier dans un nouvel essai
        </Button>
        {!comparing && (
          <span className="selection-end">
            <PageExport>
              <ScreenExportButton
                testId="choix"
                title="Exporter l’essai"
                intro={`L’essai « ${current.name} » : ses limites, son résultat et la raison de chaque ligne.`}
                fileStem={`${current.name} ${today}`}
                onExport={async (format, target) => {
                  const { refused } = await edits.settled(saved.id);
                  if (refused) throw refused;
                  return call('documents.exportSheet', { sheet: { kind: 'selection', id: saved.id }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed });
                }}
              />
            </PageExport>
            <Button
              variant="primary"
              onClick={() => {
                // L'essai joint est celui qui est enregistré : après un refus, on relit d'abord ce qui l'est vraiment.
                void edits.settled(saved.id).then(({ refused }) => {
                  if (refused) return;
                  const last = edits.shown(saved);
                  setDeciding(arbitrationDraft(last, solveSelection(last, candidates)));
                });
              }}
            >
              Enregistrer la décision…
            </Button>
          </span>
        )}
      </div>
      <ErrorBanner error={edits.error} />
      <ErrorBanner error={actions.error} />
      {comparing ? (
        <CompareSelections selections={active.map(edits.shown)} candidates={candidates} isShared={sharing !== 'none'} />
      ) : (
        <div key={saved.id}>
          <div className="selection-limits">
            <TextField id="sel-name" label="Nom de l’essai" value={current.name} refuse={(name) => nameTaken('Un essai', name, active.map(edits.shown), saved.id)} onCommit={(name) => edits.change(saved, { name })} />
            <NumberField id="sel-budget" label="Budget" value={current.budget} onCommit={(budget) => edits.change(saved, { budget })} />
            <TextField id="sel-currency" label="Devise" value={current.currency} onCommit={(currency) => edits.change(saved, { currency })} />
            <NumberField id="sel-load" label="Jours disponibles" value={current.loadDays} onCommit={(loadDays) => edits.change(saved, { loadDays })} />
          </div>
          <Summary selection={current} outcome={outcome} showLoad={showLoad} />
          {!outcome.exact && <p className="muted small">Bon ensemble trouvé ; toutes les combinaisons n’ont pas été examinées.</p>}
          {uncounted > 0 && (
            <p className="selection-hint" data-essai-non-comptes="">
              {uncountedText(uncounted)}
            </p>
          )}
          {unrated > 0 && (
            <p className="selection-hint">
              {plural(unrated, 'projet ou demande n’a pas toutes ses notes : le calcul ne peut pas le choisir', 'projets ou demandes n’ont pas toutes leurs notes : le calcul ne peut pas les choisir')}.{' '}
              <button type="button" className="link-button" onClick={onShowPriorities}>
                Les noter
              </button>
            </p>
          )}
          <div className="table-wrap">
            <table className="table selection-table" aria-label="Projets et demandes de l’essai">
              <thead>
                <tr>
                  <SortTh by={sort} id="kept">Résultat</SortTh>
                  <SortTh by={sort} id="name">Projet ou demande</SortTh>
                  <SortTh by={sort} id="score">Score</SortTh>
                  <SortTh by={sort} id="cost" className="selection-number">Coût</SortTh>
                  {showLoad && <SortTh by={sort} id="load" className="selection-number">Jours</SortTh>}
                  <SortTh by={sort} id="why">Pourquoi</SortTh>
                  <th scope="col">Votre choix</th>
                </tr>
              </thead>
              <tbody>
                {sort.rows.map((r) => (
                  <CandidateRow
                    key={selectionKey(r)}
                    row={r}
                    candidate={byKey.get(selectionKey(r))}
                    currency={current.currency}
                    showLoad={showLoad}
                    onEntry={(patch) => setEntry(r, patch)}
                    onOpen={() => (r.kind === 'project' ? openProject(r.id, 'cockpit') : nav.navigate({ kind: 'section', key: 'requests', anchor: r.id }))}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {curve.length > 2 && (
            <section className="selection-curve" aria-label="Ce que rapporte chaque budget">
              <h3>Ce que rapporte chaque budget</h3>
              <Chart
                name="choix-budget"
                height={240}
                model={{
                  title: 'Part du score total selon le budget',
                  categoryHeader: 'Budget',
                  categoryNoun: ['budget', 'budgets'],
                  categories: curve.map((p) => `${formatAmount(p.budget)} ${current.currency}`),
                  series: [{ key: 'score', label: 'Part du score total', tone: 'progress', values: curve.map((p) => p.score), shape: 'line' }],
                  unit: { kind: 'percent' },
                  notes: curve.map((p) => `${plural(p.kept, 'retenu', 'retenus')}${p.budget === current.budget ? ', budget de l’essai' : ''}`),
                }}
              />
            </section>
          )}
          <OtherActions what="Mettre de côté" testId="essai-gestes">
            <Button size="sm" disabled={actions.busy} onClick={() => afterLeaveGuards(() => void archive(saved.id, true))}>
              Mettre cet essai de côté
            </Button>
          </OtherActions>
        </div>
      )}
      <ArchivedList list={archived} busy={actions.busy} onRestore={(id) => void archive(id, false)} />
      <Rules rules={q.data.rules} />
      {deciding && (
        <ArbitrationForm
          draft={deciding}
          onClose={() => setDeciding(null)}
          onSaved={() => {
            setDeciding(null);
            onRecorded();
          }}
        />
      )}
    </div>
  );
}

function ArchivedList({ list, busy, onRestore }: { list: readonly PortfolioSelection[]; busy: boolean; onRestore: (id: string) => void }) {
  if (list.length === 0) return null;
  return (
    <OtherActions label={`Essais mis de côté (${list.length})`} testId="essais-de-cote">
      <ul className="demand-program-list">
        {list.map((s) => (
          <li key={s.id}>
            {s.name}{' '}
            <Button size="sm" disabled={busy} onClick={() => onRestore(s.id)} aria-label={`Remettre ${s.name}`}>
              Remettre
            </Button>
          </li>
        ))}
      </ul>
    </OtherActions>
  );
}
