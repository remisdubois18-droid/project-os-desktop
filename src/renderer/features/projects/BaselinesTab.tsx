/**
 * Références du projet (UC-19) : instantanés immuables du périmètre et du planning. Une référence de simple constat
 * est permise à tout moment, sans demande de changement ; les suivantes peuvent s'appuyer sur une demande de changement
 * approuvée. Les références précédentes ne sont jamais écrasées et chacune peut être comparée à l'état actuel.
 */
import { useState } from 'react';
import type { Baseline, BaselineBudgetComparison, BaselineComparison } from '../../../core/contracts/entities';
import { formatDateFr, isIsoDate } from '../../../core/domain/dates';
import { workdayGap } from '../../../core/domain/workday-spans';
import type { ResolvedCalendar } from '../../../core/domain/workcal-resolve';
import { approvedChanges } from '../../../core/changes/impacts';
import { formatAmount } from '../../../core/finance/format';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { MoreHelp } from '../../components/MoreHelp';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { NoRightNote, usePilotRights } from '../../components/pilot-rights';
import { projectWritable } from '../../../core/domain/project-writable';
import { loadTeamCalendar } from './views/use-plan-days';
import { useReadsEachItem } from './reads-each-item';

/** Vrai si la méthode du projet porte des demandes de changement (onglet affiché). */
export function hasChangeType(ctx: ProjectContext): boolean {
  return ctx.method.definition.objectTypes.some((t) => t.traits.includes('change'));
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === '') return '(vide)';
  if (isIsoDate(value)) return formatDateFr(value);
  return String(value);
}

/** Écart en jours du calendrier (celui du serveur) : repli quand les jours de travail ne se lisent pas, ou quand une date est hors de 2000 à 2999. */
function calendarGap(days: number | undefined): string {
  if (days === undefined || days === 0) return '';
  return `${days > 0 ? '+' : '−'}${Math.abs(days)} jour${Math.abs(days) > 1 ? 's' : ''}`;
}

export const GAPS_WORKDAYS_NOTE = 'Les écarts sont comptés en jours de travail de l’équipe ; les dates restent celles du calendrier.';
export const GAPS_CALENDAR_NOTE = 'Les jours de travail ne se lisent pas depuis ce poste : les écarts sont comptés en jours du calendrier.';

/**
 * Écart d'une ligne (UC-19, D-132 (2), Q3 (1)) : en jours de travail de l'équipe — l'intervalle ]date de la référence, date actuelle], une demi-journée compte 1 —, calculé à
 * l'écran par `workdayGap` à partir des deux dates déjà rendues (le contrat, le serveur et `core/domain/baselines.ts` ne changent pas). `warn` : l'écart en jours de travail est
 * strictement positif (couleur d'alerte) ; « 0 jour de travail » est écrit sans alerte. Jours non lus, date absente ou hors de 2000 à 2999 : l'écart du serveur, en jours du calendrier.
 */
function gapOf(cal: ResolvedCalendar | null, baseline: unknown, current: unknown, days: number | undefined): { text: string; warn: boolean } {
  const work = cal && typeof baseline === 'string' && typeof current === 'string' ? workdayGap(cal.calendar, baseline, current) : undefined;
  if (work === undefined) return { text: calendarGap(days), warn: !!days && days > 0 };
  return { text: `${work > 0 ? '+' : work < 0 ? '−' : ''}${Math.abs(work)} jour${Math.abs(work) > 1 ? 's' : ''} de travail`, warn: work > 0 };
}

/**
 * Coût prévu (EC-55) : totaux du budget à la référence et aujourd'hui ; aucun montant supposé (mesure absente d'un
 * côté affichée « non configuré »), devises différentes montrées sans écart calculé.
 */
function BudgetComparison({ budgetCaptured, budget, hasBudget }: { budgetCaptured: boolean; budget: BaselineBudgetComparison | null; hasBudget: boolean }) {
  if (!budgetCaptured) {
    if (!hasBudget) return null;
    return (
      <p className="small muted" data-baseline="budget-non-capture">
        Cette référence est antérieure à la capture du coût prévu : l’écart de budget ne peut pas être calculé.
      </p>
    );
  }
  if (!budget) return null;
  const money = (v: number | null, currency: string | undefined) => (v === null || currency === undefined ? 'non configuré' : `${formatAmount(v)} ${currency}`);
  const delta = (d: number | undefined, currency: string | undefined) => (d === undefined || d === 0 || !currency ? '' : `${d > 0 ? '+' : '−'}${formatAmount(Math.abs(d))} ${currency}`);
  const rows = (['planned', 'committed', 'actual'] as const).map((m) => ({ key: m, label: m === 'planned' ? 'Total prévu' : m === 'committed' ? 'Total commandé' : 'Total payé' }));
  const envelopeLabel = budget.current?.envelope?.label ?? budget.baseline?.envelope?.label ?? null;
  const change = (m: string) => budget.changes.find((c) => c.measure === m);
  return (
    <div className="table-wrap" data-baseline="budget">
      {!budget.baseline && <p className="small muted">Aucun budget n’était configuré lors de cette référence.</p>}
      {!budget.current && <p className="small muted">La méthode du projet ne configure plus de budget.</p>}
      {budget.currencyChanged && <p className="small text-warning">La devise a changé depuis la référence : aucun écart n’est calculé.</p>}
      <table className="table baseline-compare">
        <caption>Coût prévu (budget)</caption>
        <thead>
          <tr>
            <th scope="col">Mesure</th>
            <th scope="col">Référence</th>
            <th scope="col">Actuel</th>
            <th scope="col">Écart</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-measure={r.key}>
              <td>{r.label}</td>
              <td>{money(budget.baseline?.[r.key] ?? null, budget.baseline?.currency)}</td>
              <td>{money(budget.current?.[r.key] ?? null, budget.current?.currency)}</td>
              <td className={(change(r.key)?.delta ?? 0) > 0 ? 'text-warning' : undefined}>{delta(change(r.key)?.delta, budget.current?.currency)}</td>
            </tr>
          ))}
          {envelopeLabel && (
            <tr data-measure="envelope">
              <td>{envelopeLabel}</td>
              <td>{money(budget.baseline?.envelope?.value ?? null, budget.baseline?.currency)}</td>
              <td>{money(budget.current?.envelope?.value ?? null, budget.current?.currency)}</td>
              <td>{delta(change('envelope')?.delta, budget.current?.currency)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Comparison({ comparison, ctx, calendar }: { comparison: BaselineComparison; ctx: ProjectContext; calendar: ResolvedCalendar | null }) {
  const { baseline, added, removed, changed, milestones, milestonesCaptured, budgetCaptured, budget } = comparison;
  const hasPhases = ctx.method.definition.phases.length > 0;
  const open = (id: string, ref: string, title: string) =>
    ctx.items.some((i) => i.id === id) ? (
      <button type="button" className="link-button" onClick={() => ctx.openItem(id)}>
        <span className="ref">{ref}</span> {title}
      </button>
    ) : (
      <span>
        <span className="ref">{ref}</span> {title}
      </span>
    );
  const none = added.length === 0 && removed.length === 0 && changed.length === 0 && milestones.length === 0 && (budget?.changes.length ?? 0) === 0;
  return (
    <section className="card" aria-labelledby="baseline-compare-title">
      <h2 id="baseline-compare-title">
        Écarts avec la référence n° {baseline.number} « {baseline.label} »
      </h2>
      <p className="small muted">
        {plural(changed.length, 'élément modifié', 'éléments modifiés')}, {plural(added.length, 'ajouté', 'ajoutés')}, {plural(removed.length, 'retiré', 'retirés')} depuis le {formatDateTime(baseline.capturedAt)}.
      </p>
      {hasPhases && !milestonesCaptured && (
        <p className="small muted" data-baseline="jalons-non-captures">
          Cette référence est antérieure à la capture des dates prévues des jalons : leurs écarts ne peuvent pas être calculés.
        </p>
      )}
      <p className="small muted" data-baseline="ecarts-jours">
        {calendar ? GAPS_WORKDAYS_NOTE : GAPS_CALENDAR_NOTE}
      </p>
      <BudgetComparison budgetCaptured={budgetCaptured} budget={budget} hasBudget={!!resolveFinanceConfig(ctx.method.definition).config?.budget} />
      {none ? (
        <p className="muted">L’état actuel du projet est identique à cette référence.</p>
      ) : (
        <>
          {milestones.length > 0 && (
            <div className="table-wrap">
              <table className="table baseline-compare" data-baseline="jalons">
                <caption>Dates prévues des jalons d’étape</caption>
                <thead>
                  <tr>
                    <th scope="col">Étape</th>
                    <th scope="col">Référence</th>
                    <th scope="col">Actuel</th>
                    <th scope="col">Écart</th>
                  </tr>
                </thead>
                <tbody>
                  {milestones.map((m) => {
                    const g = gapOf(calendar, m.baseline, m.current, m.days);
                    return (
                      <tr key={m.phaseKey} data-phase={m.phaseKey}>
                        <td>{m.label}</td>
                        <td>{show(m.baseline)}</td>
                        <td>{show(m.current)}</td>
                        <td className={g.warn ? 'text-warning' : undefined}>{g.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {changed.length > 0 && (
            <div className="table-wrap">
              <table className="table baseline-compare">
                <caption className="sr-only">Éléments modifiés depuis la référence</caption>
                <thead>
                  <tr>
                    <th scope="col">Élément</th>
                    <th scope="col">Donnée</th>
                    <th scope="col">Référence</th>
                    <th scope="col">Actuel</th>
                    <th scope="col">Écart</th>
                  </tr>
                </thead>
                <tbody>
                  {changed.flatMap((c) =>
                    c.changes.map((ch, i) => {
                      const g = ch.days === undefined ? { text: '', warn: false } : gapOf(calendar, ch.baseline, ch.current, ch.days);
                      return (
                        <tr key={`${c.id}:${ch.field}`} data-item-ref={c.ref} data-field={ch.field}>
                          <td>{i === 0 ? open(c.id, c.ref, c.title) : ''}</td>
                          <td>{ch.label}</td>
                          <td>{show(ch.baseline)}</td>
                          <td>{show(ch.current)}</td>
                          <td className={g.warn ? 'text-warning' : undefined}>{g.text}</td>
                        </tr>
                      );
                    }),
                  )}
                </tbody>
              </table>
            </div>
          )}
          {added.length > 0 && (
            <>
              <h3>Ajoutés au périmètre</h3>
              <ul className="cockpit-list" aria-label="Éléments ajoutés depuis la référence">
                {added.map((a) => (
                  <li key={a.id}>{open(a.id, a.ref, a.title)}</li>
                ))}
              </ul>
            </>
          )}
          {removed.length > 0 && (
            <>
              <h3>Retirés du périmètre</h3>
              <ul className="cockpit-list" aria-label="Éléments retirés depuis la référence">
                {removed.map((r) => (
                  <li key={r.id}>{open(r.id, r.ref, r.title)}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

function CaptureDialog({ ctx, baselines, onClose }: { ctx: ProjectContext; baselines: Baseline[]; onClose: () => void }) {
  const toast = useToast();
  const used = new Set(baselines.map((b) => b.changeId).filter(Boolean));
  const candidates = approvedChanges(ctx.method.definition, ctx.items).filter((c) => !used.has(c.id));
  const [changeId, setChangeId] = useState(candidates[0]?.id ?? '');
  const initialLabel = (id: string) => {
    const c = candidates.find((x) => x.id === id);
    return c ? `Après ${c.ref} — ${c.title}` : baselines.length === 0 ? 'Référence initiale' : '';
  };
  const [label, setLabel] = useState(initialLabel(changeId));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const b = await call('baselines.capture', { projectId: ctx.project.id, label: label.trim(), ...(changeId ? { changeId } : {}) });
      toast.success(`Référence n° ${b.number} enregistrée`);
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Créer une référence"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !label.trim()} onClick={() => void submit()}>
            Enregistrer la référence
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p className="small muted">
        La référence fige le périmètre ({plural(ctx.items.length, 'élément', 'éléments')}), les dates et les statuts actuels. Elle ne pourra plus être modifiée ni supprimée.
      </p>
      <FormField
        label="Demande de changement approuvée"
        htmlFor="baseline-change"
        hint={candidates.length === 0 ? 'Aucune demande approuvée sans référence : la référence ne sera liée à aucun changement.' : 'Choisissez « Aucune » pour une référence initiale ou de simple constat.'}
      >
        <select
          id="baseline-change"
          value={changeId}
          onChange={(e) => {
            setChangeId(e.target.value);
            setLabel(initialLabel(e.target.value));
          }}
        >
          <option value="">Aucune</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ref} — {c.title}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Libellé" htmlFor="baseline-label" required>
        <input id="baseline-label" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
    </Modal>
  );
}

export function BaselinesTab({ ctx }: { ctx: ProjectContext }) {
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  const baselines = useQuery(() => call('baselines.list', { projectId: ctx.project.id }), [ctx.project.id], concerns);
  // EQUIPE-DROITS, relance 1 de 1b, décisions (f) et (h) : le nombre d'une référence est celui des éléments que le compte lit ; il n'est dit
  // sans mention qu'à un compte qui lit chaque élément du projet (aide commune, sans trace).
  const readsEach = useReadsEachItem(ctx.project);
  const [selected, setSelected] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  // Bouton absent quand le refus est certain (PIL-B, D-UC08-3) ; une référence de simple constat reste permise à qui a le droit.
  const can = usePilotRights(ctx.project);
  const list = baselines.data;
  const current = list && list.length > 0 ? (list.find((b) => b.id === selected) ?? list[0]!) : null;
  const comparison = useQuery(
    () => (current ? call('baselines.compare', { projectId: ctx.project.id, baselineId: current.id }) : Promise.resolve(null)),
    [ctx.project.id, current?.id],
    concerns,
  );
  // Jours de l'équipe (UC-19, CAL-h) : le droit est lu sans trace, puis la lecture pour ce projet (reprise H1 : un projet emprunté compte avec les jours portés) ;
  // relue quand les jours de travail ou les droits changent.
  const teamDays = useQuery(() => loadTeamCalendar(ctx.project.id), [ctx.project.id], (n) => n.some((x) => x.action.startsWith('workcal.') || x.entityKind.startsWith('access')));
  if (!list) return baselines.error ? <ErrorBanner error={baselines.error} /> : <Spinner />;
  const itemsById = new Map(ctx.items.map((i) => [i.id, i]));
  const used = new Set(list.map((b) => b.changeId).filter(Boolean));
  const pending = approvedChanges(ctx.method.definition, ctx.items).filter((c) => !used.has(c.id));

  return (
    <div className="baselines-tab">
      <section className="card" aria-labelledby="baselines-title">
        <div className="section-header">
          <h2 id="baselines-title">Références du projet</h2>
          {projectWritable(ctx.project) && can?.('baselines.capture') && (
            <Button variant="primary" onClick={() => setCapturing(true)}>
              Créer une référence…
            </Button>
          )}
        </div>
        {projectWritable(ctx.project) && can && !can('baselines.capture') && <NoRightNote>Vous pouvez consulter et comparer les références ; vous n’avez pas le droit d’en créer.</NoRightNote>}
        {/* Audit du 18/12/2026 (MOT-09, MOT-16) : une phrase visible qui dit ce qu'est une référence, le reste replié. */}
        <MoreHelp lead="Une référence garde une photo du planning pour le comparer plus tard.">
          <p>
            Elle fige le périmètre et le planning à un instant donné. Une demande de changement approuvée fonde une nouvelle référence
            {projectWritable(ctx.project) ? ' ; une référence de simple constat, sans demande de changement, est aussi possible à tout moment' : ''}.
            Les précédentes restent consultables et comparables.
          </p>
        </MoreHelp>
        {pending.length > 0 && (
          <div className="banner banner-info" role="status">
            {pending.length === 1 ? '1 demande de changement approuvée n’a' : `${pending.length} demandes de changement approuvées n’ont`} pas encore donné lieu
            à une nouvelle référence : {pending.map((c) => c.ref).join(', ')}.
          </div>
        )}
        {list.length === 0 ? (
          <EmptyState title="Aucune référence enregistrée">Capturez la référence initiale une fois le périmètre et le planning arrêtés.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table baselines-list">
              <caption className="sr-only">Références enregistrées</caption>
              <thead>
                <tr>
                  <th scope="col">N°</th>
                  <th scope="col">Libellé</th>
                  <th scope="col">Changement lié</th>
                  <th scope="col">Enregistrée</th>
                  <th scope="col">Éléments</th>
                  <th scope="col">
                    <span className="sr-only">Comparaison</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((b) => {
                  const change = b.changeId ? itemsById.get(b.changeId) : undefined;
                  return (
                    <tr key={b.id} data-baseline={b.number} aria-current={current?.id === b.id ? 'true' : undefined}>
                      <td>{b.number}</td>
                      <td>{b.label}</td>
                      <td>
                        {change ? (
                          <button type="button" className="link-button" onClick={() => ctx.openItem(change.id)}>
                            <span className="ref">{change.ref}</span> {change.title}
                          </button>
                        ) : b.changeId ? (
                          '(élément supprimé)'
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {formatDateTime(b.capturedAt)} · {b.capturedBy}
                      </td>
                      <td>{readsEach === null ? '' : readsEach ? b.itemCount : `${b.itemCount} (que vous lisez)`}</td>
                      <td>
                        <Button size="sm" disabled={current?.id === b.id} onClick={() => setSelected(b.id)} aria-label={`Comparer à la référence n° ${b.number}`}>
                          {current?.id === b.id ? 'Comparée' : 'Comparer'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {current &&
        (comparison.data && teamDays.data !== undefined ? (
          <Comparison comparison={comparison.data} ctx={ctx} calendar={teamDays.data} />
        ) : comparison.error ? (
          <ErrorBanner error={comparison.error} />
        ) : (
          <Spinner />
        ))}
      {capturing && <CaptureDialog ctx={ctx} baselines={list} onClose={() => setCapturing(false)} />}
    </div>
  );
}
