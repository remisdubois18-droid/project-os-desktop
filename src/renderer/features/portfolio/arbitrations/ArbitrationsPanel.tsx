/**
 * Onglet « Arbitrages » du Portefeuille (audit du 2026-12-11, FUN-08 / US-033) : les décisions de portefeuille enregistrées une fois
 * pour toutes, chacune avec ses projets et ses données d'entrée figées (priorités du jour, simulation de charge jointe). Un arbitrage
 * enregistré ne se modifie ni ne se supprime : une décision qui change s'enregistre comme un nouvel arbitrage.
 * `ArbitrationForm` s'ouvre aussi depuis la simulation de charge (« Enregistrer comme arbitrage »), avec la simulation jointe.
 */
import { useState, type FormEvent } from 'react';
import type { PortfolioOverview, WorkloadScenarioRequest } from '../../../../core/contracts/api/portfolio';
import { ABSENT_PROJECT, type PortfolioArbitration } from '../../../../core/contracts/api/portfolio-demand';
import { formatDateFr, isIsoDate } from '../../../../core/domain/dates';
import { call, toApiError, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useFormDraft } from '../../../components/leave-guard';
import { plural } from '../../../components/text';
import { PageActions } from '../../../components/page-actions';
import { Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../../components/ui';
import { useAnchorFocus } from '../../../components/anchor-focus';
import { arbitrationDecisionAnchor } from '../../../../core/decisions';
import { closeForm } from '../../../components/close-form';
import { SharingNote } from '../SharingNote';
import { todayIso, useOpenProject } from '../shared';
import { FrozenSelection } from '../selection/FrozenSelection';
import '../demand.css';

export interface ArbitrationDraft {
  title?: string;
  decision?: string;
  projectIds?: string[];
  /** Effet proposé pour chaque projet, par identifiant. */
  notes?: Record<string, string>;
  /** Essai de choix joint (D-576), figé à l'enregistrement. */
  selection?: { id: string; label: string };
  workload?: { period: 'week' | 'month'; includeClosed: boolean; scenario: WorkloadScenarioRequest; label: string };
}

export function ArbitrationForm({ draft, onClose, onSaved }: { draft?: ArbitrationDraft; onClose: () => void; onSaved: (a: PortfolioArbitration) => void }) {
  // Simulation qui compte les projets clos : ils restent proposés (et cochés) ici.
  const includeClosed = draft?.workload?.includeClosed === true;
  const overview = useQuery<PortfolioOverview>(() => call('portfolio.overview', { today: todayIso(), includeClosed }), [includeClosed]);
  const { value: v, set, dirty, reset } = useFormDraft({
    title: draft?.title ?? '',
    decidedOn: todayIso(),
    decision: draft?.decision ?? '',
    rationale: '',
    chosen: Object.fromEntries((draft?.projectIds ?? []).map((id) => [id, draft?.notes?.[id] ?? ''])) as Record<string, string>,
    withWorkload: !!draft?.workload,
  });
  const { title, decidedOn, decision, rationale, chosen, withWorkload } = v;
  const put = (patch: Partial<typeof v>) => set((x) => ({ ...x, ...patch }));
  const close = () => closeForm(dirty, onClose);
  // Un champ de date vidé, ou une année à cinq chiffres : la date se dit sous son champ, avant tout envoi.
  const noDate = isIsoDate(decidedOn) ? undefined : 'Une date est attendue.';
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || noDate) return;
    setBusy(true);
    setError(null);
    try {
      // Ordre de la liste affichée, puis tout projet coché absent de la liste : aucun projet choisi n'est perdu.
      const listed = (overview.data?.rows ?? []).map((r) => r.projectId);
      const order = [...listed.filter((id) => id in chosen), ...Object.keys(chosen).filter((id) => !listed.includes(id))];
      const saved = await call('portfolio.recordArbitration', {
        title,
        decidedOn,
        decision,
        rationale,
        projects: order.map((projectId) => ({ projectId, note: chosen[projectId] ?? '' })),
        ...(withWorkload && draft?.workload ? { workload: { period: draft.workload.period, includeClosed: draft.workload.includeClosed, scenario: draft.workload.scenario } } : {}),
        ...(draft?.selection ? { selection: { id: draft.selection.id, today: todayIso() } } : {}),
      });
      // La page des arbitrages s'ouvre aussitôt : plus rien n'est à perdre ici.
      reset();
      onSaved(saved);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id: string, on: boolean) =>
    set((x) => {
      const next = { ...x.chosen };
      if (on) next[id] = '';
      else delete next[id];
      return { ...x, chosen: next };
    });
  return (
    <Modal
      title="Enregistrer un arbitrage"
      onClose={close}
      wide
      footer={
        <>
          <span className="muted small footer-left">Un arbitrage enregistré ne se modifie plus.</span>
          <Button onClick={close}>Annuler</Button>
          <Button variant="primary" type="submit" form="arbitration-form" disabled={busy || !overview.data || !title.trim() || !decision.trim() || !!noDate}>
            Enregistrer l’arbitrage
          </Button>
        </>
      }
    >
      <form id="arbitration-form" className="demand-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        <div className="demand-grid">
          <FormField label="Intitulé" htmlFor="arb-title" required hint="Par exemple : comité de pilotage de décembre.">
            <input id="arb-title" value={title} onChange={(e) => put({ title: e.target.value })} data-autofocus="" />
          </FormField>
          <FormField label="Décidé le" htmlFor="arb-date" required error={noDate}>
            <input id="arb-date" type="date" value={decidedOn} onChange={(e) => put({ decidedOn: e.target.value })} />
          </FormField>
        </div>
        <FormField label="Décision" htmlFor="arb-decision" required>
          <textarea id="arb-decision" rows={3} value={decision} onChange={(e) => put({ decision: e.target.value })} />
        </FormField>
        <FormField label="Motifs" htmlFor="arb-rationale">
          <textarea id="arb-rationale" rows={2} value={rationale} onChange={(e) => put({ rationale: e.target.value })} />
        </FormField>
        {draft?.workload && (
          <label className="demand-choice">
            <input type="checkbox" checked={withWorkload} onChange={(e) => put({ withWorkload: e.target.checked })} /> Joindre la simulation de charge ({draft.workload.label})
          </label>
        )}
        {draft?.selection && <p className="muted">L’essai « {draft.selection.label} » sera gardé avec l’arbitrage, avec tous ses chiffres.</p>}
        <fieldset className="demand-projects">
          <legend>Projets concernés et effet sur chacun</legend>
          {!overview.data ? (
            overview.failed ? null : <Spinner />
          ) : overview.data.rows.length === 0 ? (
            <p className="muted">Aucun projet actif.</p>
          ) : (
            overview.data.rows.map((r) => {
              const on = r.projectId in chosen;
              return (
                <div key={r.projectId} className="demand-project-choice" data-arbitrage-projet={r.name}>
                  <label>
                    <input type="checkbox" checked={on} onChange={(e) => toggle(r.projectId, e.target.checked)} /> {r.code ? `${r.code} — ` : ''}
                    {r.name}
                  </label>
                  {on && (
                    <input
                      aria-label={`Effet sur ${r.name}`}
                      placeholder="Effet (prioritaire, reporté, arrêté…)"
                      value={chosen[r.projectId] ?? ''}
                      onChange={(e) => set((x) => ({ ...x, chosen: { ...x.chosen, [r.projectId]: e.target.value } }))}
                    />
                  )}
                </div>
              );
            })
          )}
        </fieldset>
        <p className="muted small">Les priorités du jour (critères, notes, scores et rangs des projets actifs) sont gardées avec l’arbitrage.</p>
      </form>
    </Modal>
  );
}

function ArbitrationCard({ a }: { a: PortfolioArbitration }) {
  const open = useOpenProject();
  const [shown, setShown] = useState(false);
  const w = a.inputs.workload;
  return (
    <article className="demand-arbitration" data-arbitrage={a.ref} data-anchor={arbitrationDecisionAnchor(a.id)} aria-label={`${a.ref} — ${a.title}`}>
      <header>
        <h3>
          {a.ref} — {a.title}
        </h3>
        <span className="muted small">
          Décidé le {formatDateFr(a.decidedOn)} · enregistré le {formatDateTime(a.createdAt)} ({a.createdBy})
        </span>
      </header>
      <p className="demand-pre">{a.decision}</p>
      {a.rationale && (
        <p className="demand-pre">
          <span className="muted">Motifs : </span>
          {a.rationale}
        </p>
      )}
      {a.projects.length > 0 && (
        <ul>
          {a.projects.map((p) => (
            <li key={p.projectId}>
              {p.here ? (
                <button type="button" className="link-button" onClick={() => open(p.projectId, 'history')}>
                  {p.name}
                </button>
              ) : (
                <>
                  {p.name}
                  {p.name !== ABSENT_PROJECT && <span className="muted"> (absent de cet ordinateur)</span>}
                </>
              )}
              {p.note ? ` : ${p.note}` : ''}
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" aria-expanded={shown} onClick={() => setShown((x) => !x)}>
        {shown ? 'Masquer les données d’entrée' : 'Voir les données d’entrée'}
      </Button>
      {shown && (
        <div className="demand-inputs" data-arbitrage-entrees="">
          <p className="muted small">Relevées le {formatDateTime(a.inputs.at)}.</p>
          {a.inputs.criteria.length === 0 ? (
            <p className="muted">Aucun critère de priorité n’était défini.</p>
          ) : (
            <div className="table-wrap">
              <table className="table" aria-label={`Priorités au moment de ${a.ref}`}>
                <thead>
                  <tr>
                    <th scope="col">Rang</th>
                    <th scope="col">Projet</th>
                    <th scope="col">Programme</th>
                    <th scope="col">Direction</th>
                    {a.inputs.criteria.map((c) => (
                      <th key={c.id} scope="col">
                        {c.name} (×{c.weight})
                      </th>
                    ))}
                    <th scope="col">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {a.inputs.priorities.map((r) => (
                    <tr key={r.projectId}>
                      <td className="portfolio-num">{r.rank ?? '—'}</td>
                      <th scope="row">{r.name}</th>
                      <td>{r.program ?? '—'}</td>
                      <td>{r.direction ?? '—'}</td>
                      {a.inputs.criteria.map((c) => (
                        <td key={c.id} className="portfolio-num">
                          {r.scores[c.id] ?? '—'}
                        </td>
                      ))}
                      <td className="portfolio-num">{r.score === null ? '—' : `${Math.round(r.score)} %`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {a.inputs.selection && <FrozenSelection selection={a.inputs.selection} />}
          {w && (
            <div>
              <p>
                Simulation de charge jointe : {w.result.resource} ({w.result.unit}, par {w.period === 'week' ? 'semaine' : 'mois'}) — {plural(w.result.alerts, 'surcharge', 'surcharges')}{' '}
                actuellement.
              </p>
              <ul>
                {w.result.options.map((o, i) => (
                  <li key={i}>
                    Scénario {String.fromCharCode(65 + i)} : {plural(o.alerts, 'surcharge', 'surcharges')}
                    {o.applied.length > 0 && ` — ${o.applied.map((x) => x.text).join(' ; ')}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * `anchor` (D-332, facultatif) : demande d'ouverture de l'arbitrage choisi dans le registre des décisions (repère
 * `arbitrationDecisionAnchor`), montré une fois à l'arrivée, pas à chaque retour sur l'onglet.
 */
export function ArbitrationsPanel({ anchor = null }: { anchor?: { anchor: string } | null } = {}) {
  const list = useQuery<PortfolioArbitration[]>(() => call('portfolio.arbitrations', {}), []);
  useAnchorFocus(anchor?.anchor, (list.data?.length ?? 0) > 0, anchor);
  const [creating, setCreating] = useState(false);
  return (
    <div className="portfolio-panel demand-arbitrations">
      <PageActions>
        <Button variant="primary" onClick={() => setCreating(true)}>
          Enregistrer un arbitrage
        </Button>
      </PageActions>
      <SharingNote />
      <ErrorBanner error={list.error} />
      {!list.data ? !list.error && <Spinner /> : list.data.length === 0 ? <p className="muted">Aucun arbitrage enregistré.</p> : list.data.map((a) => <ArbitrationCard key={a.id} a={a} />)}
      {creating && <ArbitrationForm onClose={() => setCreating(false)} onSaved={() => setCreating(false)} />}
    </div>
  );
}
