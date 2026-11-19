/**
 * Onglet « Priorités » du Portefeuille (BAO-17, D-259 ; UC-21) : critères communs à l'espace (nom, poids, sens), une note
 * par projet et par critère (saisie au clavier), score pondéré, rang proposé et détail, graphique en barres du score
 * (`Chart` de BAO-6, pour cent du score maximal). **Le score est une aide, jamais une décision** : la phrase
 * « Aide à la décision : ce classement ne change rien aux projets. » reste toujours visible.
 * Droits : lecture par `callIfAllowed` (sans le droit : aucun appel, aucun refus inscrit) ; critères modifiables si
 * `portfolio.saveCriterion` est accordé ; une note modifiable seulement si `permissionFor('portfolio.setScore', projet)`
 * vaut `yes` et que le projet est actif. Sinon lecture seule, dite.
 */
import { useState } from 'react';
import type { PortfolioCriterion, PortfolioCriterionDirection, PortfolioPriorities, PortfolioPriorityRow } from '../../../../core/contracts/api/portfolio';
import { call, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Chart } from '../../../components/chart/Chart';
import { callIfAllowed, permissionFor } from '../../../components/permissions';
import { plural } from '../../../components/text';
import { ErrorBanner, Spinner } from '../../../components/ui';
import { Rules, useOpenProject } from '../shared';
import { activeCriteria, DECISION_NOTICE, DIRECTION_LABEL, orderedRows, projectLabel, rankText, runForm, scoreChartModel, scoreText } from './model';
import './priorities.css';

export interface PrioritiesData {
  data: PortfolioPriorities;
  /** Critères modifiables (`portfolio.saveCriterion` accordé). */
  canEditCriteria: boolean;
  /** Projets dont la note est modifiable (`portfolio.setScore` accordé, projet actif, notes lues). */
  writable: ReadonlySet<string>;
}

export type PrioritiesState = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'refused' } | { kind: 'data'; value: PrioritiesData };

export interface PrioritiesActions {
  onOpen: (row: PortfolioPriorityRow) => void;
  onSaveCriterion: (input: { id?: string; name: string; weight: number; direction: PortfolioCriterionDirection; position?: number }) => Promise<void>;
  onArchive: (id: string, archived: boolean) => Promise<void>;
  onScore: (projectId: string, criterionId: string, score: number | null) => Promise<void>;
}

const range = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);

function CriterionForm({
  initial,
  weights,
  submitLabel,
  onSubmit,
  onCancel,
  idPrefix,
}: {
  initial: { name: string; weight: number; direction: PortfolioCriterionDirection };
  weights: number[];
  submitLabel: string;
  onSubmit: (v: { name: string; weight: number; direction: PortfolioCriterionDirection }) => Promise<void>;
  onCancel?: () => void;
  idPrefix: string;
}) {
  const [name, setName] = useState(initial.name);
  const [weight, setWeight] = useState(initial.weight);
  const [direction, setDirection] = useState<PortfolioCriterionDirection>(initial.direction);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="priorities-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || !name.trim()) return;
        setBusy(true);
        void runForm(
          () => onSubmit({ name: name.trim(), weight, direction }),
          () => {
            if (!onCancel) setName('');
          },
        ).finally(() => setBusy(false));
      }}
    >
      <label htmlFor={`${idPrefix}-nom`}>Nom du critère</label>
      <input id={`${idPrefix}-nom`} type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value.replace(/[\r\n]/g, ' '))} />
      <label htmlFor={`${idPrefix}-poids`}>Poids</label>
      <select id={`${idPrefix}-poids`} value={weight} onChange={(e) => setWeight(Number(e.target.value))}>
        {weights.map((w) => (
          <option key={w} value={w}>
            {w}
          </option>
        ))}
      </select>
      <label htmlFor={`${idPrefix}-sens`}>Sens</label>
      <select id={`${idPrefix}-sens`} value={direction} onChange={(e) => setDirection(e.target.value as PortfolioCriterionDirection)}>
        <option value="higher_better">{DIRECTION_LABEL.higher_better}</option>
        <option value="higher_worse">{DIRECTION_LABEL.higher_worse}</option>
      </select>
      <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="btn" onClick={onCancel}>
          Annuler
        </button>
      )}
    </form>
  );
}

function Criteria({ value, actions }: { value: PrioritiesData; actions: PrioritiesActions }) {
  const { data, canEditCriteria } = value;
  const [editing, setEditing] = useState<string | null>(null);
  const active = activeCriteria(data);
  const archived = data.criteria.filter((c) => c.archivedAt !== null);
  const weights = range(data.bounds.weight.min, data.bounds.weight.max);
  const nextPosition = data.criteria.reduce((m, c) => Math.max(m, c.position + 1), 0);
  const row = (c: PortfolioCriterion) =>
    editing === c.id ? (
      <li key={c.id} data-criterion={c.name}>
        <CriterionForm
          idPrefix={`critere-${c.id}`}
          initial={{ name: c.name, weight: c.weight, direction: c.direction }}
          weights={weights}
          submitLabel="Enregistrer"
          onSubmit={(v) => runForm(() => actions.onSaveCriterion({ id: c.id, ...v }), () => setEditing(null))}
          onCancel={() => setEditing(null)}
        />
      </li>
    ) : (
      <li key={c.id} data-criterion={c.name}>
        <strong>{c.name}</strong> <span className="muted">· poids {c.weight} · {DIRECTION_LABEL[c.direction].toLocaleLowerCase('fr')}</span>
        {canEditCriteria && (
          <>
            {' '}
            <button type="button" className="link-button" onClick={() => setEditing(c.id)} aria-label={`Modifier le critère ${c.name}`}>
              Modifier
            </button>{' '}
            <button type="button" className="link-button" onClick={() => void actions.onArchive(c.id, true)} aria-label={`Mettre de côté le critère ${c.name}`}>
              Mettre de côté
            </button>
          </>
        )}
      </li>
    );
  return (
    <section className="portfolio-block" aria-labelledby="priorites-criteres">
      <h3 id="priorites-criteres">Critères</h3>
      {active.length === 0 ? (
        <p className="muted" data-priorities="sans-critere">
          Aucun critère. {canEditCriteria ? 'Ajoutez un critère ci-dessous : un nom, un poids de 1 à 10 et un sens (« plus haut = mieux » ou « plus haut = moins bien »). Les notes vont de 1 à 5.' : 'Une personne qui peut modifier le portefeuille peut en ajouter.'}
        </p>
      ) : (
        <ul className="priorities-criteria">{active.map(row)}</ul>
      )}
      {canEditCriteria &&
        (active.length < data.maxActiveCriteria ? (
          <CriterionForm idPrefix="critere-nouveau" initial={{ name: '', weight: 1, direction: 'higher_better' }} weights={weights} submitLabel="Ajouter le critère" onSubmit={(v) => actions.onSaveCriterion({ ...v, position: nextPosition })} />
        ) : (
          <p className="muted">{data.maxActiveCriteria} critères actifs au plus : mettez-en un de côté pour en ajouter un.</p>
        ))}
      {archived.length > 0 && (
        <details className="priorities-archived">
          <summary>{plural(archived.length, 'critère mis de côté', 'critères mis de côté')}</summary>
          <ul>
            {archived.map((c) => (
              <li key={c.id} data-criterion-archived={c.name}>
                {c.name} <span className="muted">· poids {c.weight}</span>
                {canEditCriteria && (
                  <>
                    {' '}
                    <button type="button" className="link-button" onClick={() => void actions.onArchive(c.id, false)} aria-label={`Remettre le critère ${c.name}`}>
                      Remettre
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ScoreCell({ row, criterion, editable, bounds, onScore }: { row: PortfolioPriorityRow; criterion: PortfolioCriterion; editable: boolean; bounds: { min: number; max: number }; onScore: PrioritiesActions['onScore'] }) {
  if (row.state === 'not_read') return <span className="muted">—</span>;
  const current = row.scores[criterion.id];
  if (!editable) return <span>{current ?? '—'}</span>;
  return (
    <select
      aria-label={`Note de ${row.name} pour « ${criterion.name} »`}
      value={current === undefined ? '' : String(current)}
      onChange={(e) => void onScore(row.projectId, criterion.id, e.target.value === '' ? null : Number(e.target.value))}
    >
      <option value="">—</option>
      {range(bounds.min, bounds.max).map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}

function Detail({ row, criteria }: { row: PortfolioPriorityRow; criteria: PortfolioCriterion[] }) {
  if (row.detail.length === 0) return null;
  const names = new Map(criteria.map((c) => [c.id, c.name]));
  return (
    <details className="priorities-detail">
      <summary>Détail</summary>
      <ul>
        {row.detail.map((d) => (
          <li key={d.criterionId}>
            {names.get(d.criterionId) ?? 'Critère'} : {d.score === null ? 'non noté' : `note ${d.score}`}
            {d.contribution !== null ? `, ${Math.round(d.contribution * 10) / 10} % du score maximal` : ''}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Contenu de l'onglet selon l'état (rendu pur, essayé seul). */
export function PrioritiesBody({ state, actions, error }: { state: PrioritiesState; actions: PrioritiesActions; error?: ApiError | null }) {
  const notice = (
    <p className="priorities-notice" data-priorities="avertissement" role="note">
      {DECISION_NOTICE}
    </p>
  );
  if (state.kind === 'loading')
    return (
      <>
        {notice}
        <Spinner />
      </>
    );
  if (state.kind === 'error')
    return (
      <>
        {notice}
        <ErrorBanner error={state.error} />
      </>
    );
  if (state.kind === 'refused')
    return (
      <>
        {notice}
        <p className="muted" data-priorities="refus">
          Votre rôle ne permet pas de lire les priorités du portefeuille.
        </p>
      </>
    );
  const { data, writable, canEditCriteria } = state.value;
  const criteria = activeCriteria(data);
  const rows = orderedRows(data.rows);
  const readOnly = !canEditCriteria && writable.size === 0;
  return (
    <div className="portfolio-panel priorities" data-priorities="onglet">
      {notice}
      {readOnly && (
        <p className="muted" data-priorities="lecture-seule">
          Lecture seule : votre rôle ne permet pas de modifier les critères ni les notes.
        </p>
      )}
      <ErrorBanner error={error ?? null} />
      <Criteria value={state.value} actions={actions} />
      {rows.length === 0 ? (
        <p className="muted" data-priorities="vide">
          Aucun projet à classer. Créez un projet, ou cochez « Inclure les projets clôturés et archivés ».
        </p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table priorities-table" data-priorities="tableau">
              <caption className="sr-only">Notes, score et rang proposé par projet</caption>
              <thead>
                <tr>
                  <th scope="col">Rang proposé</th>
                  <th scope="col">Projet</th>
                  {criteria.map((c) => (
                    <th scope="col" key={c.id}>
                      {c.name}
                      <span className="muted small"> (poids {c.weight}, {DIRECTION_LABEL[c.direction].toLocaleLowerCase('fr')})</span>
                    </th>
                  ))}
                  <th scope="col">Score</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.projectId} data-priority-row={r.name}>
                    <td className="portfolio-num">{rankText(r)}</td>
                    <th scope="row">
                      <button type="button" className="link-button portfolio-link" onClick={() => actions.onOpen(r)}>
                        {projectLabel(r)}
                      </button>
                      {r.status !== 'active' && <span className="portfolio-flag">{r.status === 'closed' ? 'clôturé' : 'archivé'}</span>}
                    </th>
                    {criteria.map((c) => (
                      <td key={c.id}>
                        <ScoreCell row={r} criterion={c} editable={writable.has(r.projectId)} bounds={data.bounds.score} onScore={actions.onScore} />
                      </td>
                    ))}
                    <td>
                      <span data-priority-score="">{scoreText(r)}</span>
                      <Detail row={r} criteria={criteria} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {criteria.length > 0 && (
            <section aria-labelledby="priorites-graphique">
              <h3 id="priorites-graphique">Score par projet</h3>
              <Chart model={scoreChartModel(rows)} name="priorites" height={Math.max(140, 48 + rows.length * 30)} onSelect={(i) => rows[i] && actions.onOpen(rows[i])} />
            </section>
          )}
        </>
      )}
      <Rules rules={data.rules} />
    </div>
  );
}

export async function loadPriorities(includeClosed: boolean): Promise<PrioritiesData | null> {
  const data = await callIfAllowed('portfolio.priorities', { includeClosed });
  if (!data) return null;
  const canEditCriteria = (await permissionFor('portfolio.saveCriterion')) === 'yes';
  const candidates = data.rows.filter((r) => r.state !== 'not_read' && r.status === 'active');
  const decisions = await Promise.all(candidates.map(async (r) => [r.projectId, await permissionFor('portfolio.setScore', r.projectId)] as const));
  return { data, canEditCriteria, writable: new Set(decisions.filter(([, p]) => p === 'yes').map(([id]) => id)) };
}

export function PrioritiesPanel({ includeClosed }: { includeClosed: boolean }) {
  const open = useOpenProject();
  const [error, setError] = useState<ApiError | null>(null);
  const q = useQuery(() => loadPriorities(includeClosed), [includeClosed]);
  const state: PrioritiesState = q.error ? { kind: 'error', error: q.error } : q.data === undefined ? { kind: 'loading' } : q.data === null ? { kind: 'refused' } : { kind: 'data', value: q.data };
  const run = (p: Promise<unknown>): Promise<void> =>
    p.then(
      () => {
        setError(null);
        q.reload();
      },
      (e: ApiError) => {
        setError(e);
        throw e;
      },
    );
  const actions: PrioritiesActions = {
    onOpen: (r) => open(r.projectId, 'cockpit'),
    onSaveCriterion: (input) => run(call('portfolio.saveCriterion', input)),
    onArchive: (id, archived) => run(call('portfolio.archiveCriterion', { id, archived })).catch(() => undefined),
    onScore: (projectId, criterionId, score) => run(call('portfolio.setScore', { projectId, criterionId, score })).catch(() => undefined),
  };
  return <PrioritiesBody state={state} actions={actions} error={error} />;
}
