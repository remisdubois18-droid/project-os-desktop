/**
 * Section « Report au planning » de l'onglet des changements (BAO-15, étape 3 ; UC-19, UC-16). Pour une demande approuvée dont l'impact sur le délai
 * est un nombre entier positif de jours de travail : aperçu des éléments concernés repoussés de ce nombre de jours de travail (calendrier de leur
 * personne en charge, sinon de l'équipe), puis de leurs successeurs (règle de GANTT-LIENS) ; la personne confirme ; un seul « Annuler ».
 *
 * L'approbation reste la transition existante de la demande : cette section ne la fait jamais et ne change ni l'état de la demande ni une référence.
 * Le bouton n'existe que si le projet est modifiable et si les liens du report sont lus. Jalons d'étape jamais
 * déplacés (question 3 au propriétaire). Rien n'est jamais avancé (D-258, appliquée par analogie).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { budgetLineTitle } from '../../../core/changes/report-budget';
import { reportDays, type ReportStep, type OptionApprover, type OptionComparison, type OptionEnd, type OptionMissing, type OptionsComparison, type ReportPlan, type ReportRefusal } from '../../../core/changes/report-plan';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { Item, Link } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { halvesAfterDates } from '../../../core/domain/day-halves';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, notSavedSentence, runAtomically, undoNotSavedSentence, withBatch, atomicWhy, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import * as G from '../projects/gantt/gantt-messages';
import { daysNote, dueDaysRefresh } from '../projects/gantt/gantt-shift';
import { loadDueDays } from '../projects/views/use-automations';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import type { ProjectContext } from '../types';
import { days } from './format';
import { loadDependencyLinks, loadReportedLinks, readFailed } from './load';
import { budgetReportSetup, budgetTraces, envelopePreviewSentence, itemRefOf, money, planningTraces } from './report-budget';
import { applyReport, approveLabelOf, compareOf, loadApproverLinks, reportPlanOf, reportRowDays, reportWrites, planWarnings, undoReport, type ReportCall, type ReportData, type ReportOutcome, type ReportUndo, type ReportUndoResult, type ReportWrite } from './report';

/** Nouvelles dates d'un élément repoussé, demi-journées comprises (D-1368). */
function stepDates(s: Pick<ReportStep, 'start' | 'end' | 'halves'>): string {
  const [first, last] = halvesAfterDates(s, s.halves);
  return s.start === s.end ? `${formatDateFr(s.end)}${first}` : `du ${formatDateFr(s.start)}${first} au ${formatDateFr(s.end)}${last}`;
}
export const REPORT_RULE_NOTE =
  'Une demande approuvée dont l’impact sur le délai est positif peut être reportée : chaque élément concerné, non terminé et non annulé, est repoussé (début et échéance ensemble) de ce nombre de jours de travail de sa personne en charge (sinon de l’équipe), puis ses successeurs juste assez, comme dans le Gantt. Rien n’est avancé ; les jalons d’étape ne bougent pas ; l’état de la demande et les références ne changent pas. Un seul « Annuler » remet tout.';
export const REPORT_READONLY = 'Ce projet n’est pas modifiable : le report n’est pas offert.';
export const REPORT_LINKS_UNREAD = 'Les éléments concernés ou les traces des reports n’ont pas pu être lus : le report n’est pas offert.';
export const REPORT_DEPS_UNREAD = 'Les dépendances n’ont pas pu être lues : le report n’est pas offert, les successeurs ne seraient pas repoussés.';
export const REPORT_NONE = 'Aucune demande approuvée.';
export const REPORT_ALREADY = (refs: readonly string[]) =>
  `Déjà reportée (${refs.join(', ')}) : un seul report par demande.`;
export const REPORT_REFUSAL: Record<ReportRefusal | 'no_calendar', string> = {
  not_approved: 'Demande non approuvée : rien à reporter.',
  unset: 'Impact sur le délai non réglé pour ce type : rien à reporter.',
  unrated: 'Impact sur le délai non chiffré : rien à reporter.',
  zero: 'Impact sur le délai nul : rien ne bouge.',
  negative: 'Impact sur le délai négatif : rien n’est avancé (seulement repousser).',
  not_integer: 'Impact sur le délai décimal : le report compte en jours de travail entiers, rien ne bouge.',
  no_affected: 'Aucun élément concerné : liez d’abord les éléments que la demande concerne.',
  no_calendar: 'Jours de travail de l’équipe non lus : aucun élément n’est repoussé.',
};
/** Phrase sur les traces après « Annuler » : non retirées (refus), ou retirées. */
export const undoLinksSentence = (r: Pick<ReportUndoResult, 'linksKept'>): string =>
  r.linksKept.length > 0
    ? `${r.linksKept.length} trace${r.linksKept.length > 1 ? 's' : ''} du report non retirée${r.linksKept.length > 1 ? 's' : ''} (${r.linksKept[0]!.why}).`
    : 'Traces du report retirées.';
/** Report annulé en entier (lot, D-351) : l'élément ou la trace refusés, et rien n'est écrit. */
export const reportRolledBack = (r: Pick<ReportOutcome, 'failed' | 'traceFailed'>, why: string | undefined): string =>
  r.failed
    ? G.shiftRefused(r.failed.ref, r.failed.why)
    : r.traceFailed.length > 0
      ? `Trace du report non posée pour : ${r.traceFailed.map((t) => `${t.ref} (${t.why})`).join(', ')}. Rien n’a été écrit.`
      : notSavedSentence(why ?? 'échec inattendu');
export const reportDone = (n: number) => `${n} ${n > 1 ? 'éléments repoussés' : 'élément repoussé'}.`;

function planSentence(plan: ReportPlan): string | null {
  if (plan.status === 'ok') return plan.steps.length === 0 ? 'Aucun élément à repousser.' : null;
  if (plan.status === 'cycle') return G.SHIFT_CYCLE;
  if (plan.status === 'too_many') return `Trop d’éléments à repousser sur le total du report (plus de ${plan.max}) : rien n’est écrit.`;
  return REPORT_REFUSAL[plan.status];
}

export interface Preview {
  change: ChangeRow;
  plan: ReportPlan;
  writes: ReportWrite[];
  /** Référence de l'élément découpé que la demande concerne, pour chacun de ses sous-éléments repoussés. */
  splitRefs: ReadonlyMap<string, string>;
  kept: { ref: string; why: G.KeptWhy | { text: string } }[];
  /** Dates imposées et dates limites que le report ferait dépasser, par élément. */
  broken: { id: string; text: string }[];
  note: string | null;
}

/** Éléments que le plan ne déplace pas ; celui qui n'est plus dans le projet n'a pas de référence à écrire. */
const keptOf = (plan: Extract<ReportPlan, { status: 'ok' }>, refOf: (id: string) => string) => plan.kept.map((k) => ({ ref: k.reason === 'absent' ? 'un élément' : refOf(k.id), why: k.reason }));

/** Aperçu du report d'une demande approuvée : plan du noyau, écritures sur les clés réelles, éléments non déplacés, mention des jours. Pur. */
export function buildPreview(data: ReportData, change: ChangeRow, affects: readonly Link[]): Preview {
  const rowDays = reportRowDays(data);
  const affected = affects.filter((l) => l.fromId === change.id).map((l) => l.toId);
  const plan = reportPlanOf(data, { approved: change.status === 'approved', delay: change.delay }, affected, rowDays);
  if (plan.status !== 'ok' || !data.team) return { change, plan, writes: [], splitRefs: new Map(), kept: [], broken: [], note: null };
  const byId = new Map<string, Item>(data.items.map((i) => [i.id, i]));
  const refOf = (id: string) => byId.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const w = reportWrites(data.def, plan.steps, (id) => byId.get(id), rowDays, data.team.calendar);
  const kept = [...keptOf(plan, refOf), ...w.kept];
  return {
    change,
    plan,
    writes: w.writes,
    splitRefs: new Map(plan.steps.flatMap((s) => (s.within === undefined ? [] : [[s.id, refOf(s.within)] as const]))),
    kept,
    broken: planWarnings(data, plan),
    note: daysNote(plan.steps),
  };
}

/** Aperçu d'un report : éléments repoussés (concernés, puis successeurs), éléments non déplacés et pourquoi, mention des jours ; rien n'est écrit. */
export function ReportPreview({ preview, busy, onConfirm, onClose }: { preview: Preview; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const refusal = planSentence(preview.plan);
  const warning = (id: string) => preview.broken.filter((b) => b.id === id).map((b) => <div key={b.text} className="small text-warning">{b.text}</div>);
  // Un parent n'a pas de ligne : sa barre suit ses sous-éléments.
  const elsewhere = [...new Set(preview.broken.map((b) => b.id))].filter((id) => !preview.writes.some((w) => w.item.id === id));
  return (
    <div className="changes-report-preview" role="region" aria-label={`Aperçu du report de ${preview.change.ref}`} data-changes="report-apercu">
      <h3>Aperçu du report de {preview.change.ref}</h3>
      {refusal !== null ? (
        <p data-report-refus>{refusal}</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Éléments repoussés par le report</caption>
              <thead>
                <tr>
                  <th scope="col">Élément</th>
                  <th scope="col">Pourquoi</th>
                  <th scope="col">Repoussé de</th>
                  <th scope="col">Nouvelles dates</th>
                </tr>
              </thead>
              <tbody>
                {preview.plan.status === 'ok' &&
                  preview.writes.map((w) => {
                    const step = preview.plan.status === 'ok' ? preview.plan.steps.find((s) => s.id === w.item.id) : undefined;
                    return (
                      <tr key={w.item.id} data-report-step={w.ref}>
                        <td>
                          <span className="ref">{w.ref}</span> {w.title}
                        </td>
                        <td>{!w.direct ? 'successeur' : preview.splitRefs.has(w.item.id) ? `sous-élément de ${preview.splitRefs.get(w.item.id)}, concerné par la demande` : 'concerné par la demande'}</td>
                        <td data-col="jours">{days(w.days)}</td>
                        <td data-col="dates">
                          {step ? stepDates(step) : ''}
                          {warning(w.item.id)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          {elsewhere.map(warning)}
          {preview.kept.length > 0 && <p className="small">{G.keptSentence(preview.kept)}</p>}
          {preview.note && <p className="small muted">{preview.note}</p>}
        </>
      )}
      <div className="changes-report-actions">
        {preview.writes.length > 0 && (
          <Button size="sm" disabled={busy} onClick={onConfirm}>
            {busy ? G.WORKING : 'Confirmer le report'}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>
          Fermer l’aperçu
        </Button>
      </div>
    </div>
  );
}

/** `affects` : liens « concerne » (`null` : lecture en échec ; `undefined` : pas encore lus) ; `trashed` : éléments à la corbeille visés par une trace. */
export function ReportSection({ ctx, rows, affects, trashed = [] }: { ctx: ProjectContext; rows: readonly ChangeRow[]; affects: readonly Link[] | null | undefined; trashed?: readonly Item[] }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  const reported = useQuery(() => loadReportedLinks(projectId), [projectId], concerns);
  const deps = useQuery(() => loadDependencyLinks(projectId), [projectId], concerns);
  const team = useQuery(
    () => loadTeamCalendar(projectId),
    [projectId],
    (n) => n.some((x) => x.action.startsWith('workcal.')),
  );
  const dueDays = useQuery(
    async () => ({ of: await loadDueDays(toIsoDate(new Date()), projectId) }),
    [projectId],
    // Comme le Gantt (relance 1) : relus sur toute écriture du projet (personne en charge changée) et les jours.
    dueDaysRefresh(projectId),
  );
  /** Demande dont l'aperçu est ouvert. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    undo: ReportUndo | null;
  }>({ text: '', undo: null });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const rcall = call as unknown as ReportCall;

  const approved = rows.filter((r) => r.status === 'approved');
  const writable = projectWritable(ctx.project, 'taches');
  const loading = reported.data === undefined || deps.data === undefined || team.data === undefined || affects === undefined;
  const itemById = new Map<string, Item>(ctx.items.map((i) => [i.id, i]));
  // Éléments déjà reportés, toujours du projet : absents, ils sont supprimés ou hors de la copie tenue sur ce poste.
  const refOf = (id: string) => itemById.get(id)?.ref ?? G.ABSENT_END;
  const traceRefOf = itemRefOf(ctx.items, trashed, 'élément');
  const budgetKeys = budgetReportSetup(def).lineTypeKeys;

  const blocked = !writable ? REPORT_READONLY : affects === null || readFailed(reported) ? REPORT_LINKS_UNREAD : readFailed(deps) ? REPORT_DEPS_UNREAD : null;
  /** Éléments déjà reportés : une trace vers une ligne budgétaire est celle du report au budget (étape 4). */
  const doneOf = (id: string, links = reported.data) => planningTraces(links, id, [...ctx.items, ...trashed], budgetKeys);

  // L'aperçu se calcule sur ce que l'écran sait maintenant, jamais sur une copie prise au clic : un élément lié juste avant y paraît dès que son lien est lu.
  const asked = blocked ? undefined : approved.find((r) => r.id === openId && doneOf(r.id).length === 0);
  const current = useMemo(
    () => (asked ? buildPreview({ def, items: ctx.items, dependencies: deps.data ?? [], team: team.data ?? null, dueDays: dueDays.data?.of }, asked, affects ?? []) : null),
    [asked, def, ctx.items, deps.data, team.data, dueDays.data, affects],
  );
  // Pendant l'écriture, il reste celui que la personne a confirmé : les dates déjà écrites ne s'y repoussent pas une seconde fois.
  const kept = useRef(current);
  if (!busy) kept.current = current;
  const preview = kept.current;
  // Demande qui n'est plus à reporter : l'aperçu se ferme, et ne se rouvrirait que par un nouveau clic.
  if (openId !== null && !asked && !busy) setOpenId(null);

  const confirm = async () => {
    if (!preview || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      // Traces relues au moment d'écrire : reportée entre-temps ailleurs, la demande a déjà ses nouvelles dates à l'écran et serait repoussée deux fois.
      const already = doneOf(preview.change.id, await loadReportedLinks(projectId));
      if (already.length > 0) {
        setMessage({ text: REPORT_ALREADY(already.map(traceRefOf)), undo: null });
        setOpenId(null);
        return;
      }
      // Lot (DATA-01, D-314, D-351) : dates et traces écrites en entier ou pas du tout ; un refus ou une coupure n'écrit rien.
      const { result: r, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<ReportCall>,
        rcall,
        (c) => applyReport(c, { projectId, changeId: preview.change.id, writes: preview.writes }),
        (x) => x.failed === null && x.traceFailed.length === 0,
      );
      if (rolledBack) {
        setMessage({ text: reportRolledBack(r, why), undo: null });
        setOpenId(null);
        return;
      }
      const parts = [
        r.written.length > 0 ? `${reportDone(r.written.length)} ${G.shiftedSentence(r.written)}` : '',
        r.failed ? G.shiftStopped(r.failed.ref, r.failed.why, r.failed.notWritten) : '',
        r.traceFailed.length > 0 ? `Trace du report non posée pour : ${r.traceFailed.map((t) => `${t.ref} (${t.why})`).join(', ')}.` : '',
        ...preview.broken.map((b) => b.text),
      ];
      const nothing = r.undo.shift.steps.length === 0 && r.undo.linkIds.length === 0;
      setMessage({
        text: parts.filter((x) => x !== '').join(' ') || 'Rien n’a été écrit.',
        undo: nothing ? null : r.undo,
      });
      setOpenId(null);
    } catch (e) {
      // Lot qui n'a pas pu s'ouvrir (espace fermé…) : rien n'est écrit.
      setMessage({ text: notSavedSentence(atomicWhy(e)), undo: null });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const undo = async () => {
    const u = message.undo;
    if (!u || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      let r: ReportUndoResult;
      try {
        // « Annuler » aussi en un lot : une coupure en cours d'annulation ne remet rien à moitié.
        r = await withBatch((c) => undoReport(c as unknown as ReportCall, u));
      } catch (e) {
        setMessage({ text: undoNotSavedSentence(atomicWhy(e)), undo: u });
        return;
      }
      const dates = r.datesWhy
        ? G.undoRefused(r.datesWhy)
        : u.shift.steps.length > 0
          ? G.undoReport(
              r.restored,
              r.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why })),
            )
          : '';
      const links = undoLinksSentence(r);
      setMessage({
        text: `Report annulé. ${dates} ${links}`.replace(/\s+/g, ' ').trim(),
        undo: null,
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="changes-report-title" data-changes="report">
      <h2 id="changes-report-title">Report au planning</h2>
      <MoreHelp lead="Une demande approuvée qui allonge le délai peut repousser les éléments concernés.">
        <p>{REPORT_RULE_NOTE}</p>
      </MoreHelp>
      {blocked && (
        <p className="small muted" role="note" data-changes="report-bloque">
          {blocked}
        </p>
      )}
      {approved.length === 0 ? (
        <p className="muted">{REPORT_NONE}</p>
      ) : loading && !blocked ? (
        <Spinner />
      ) : (
        <ul className="changes-report-list">
          {approved.map((row) => {
            const n = reportDays(true, row.delay);
            const done = doneOf(row.id);
            return (
              <li key={row.id} data-report={row.ref}>
                <span className="ref">{row.ref}</span> {row.title} — {n.ok ? `+${days(n.days)}` : <span className="small muted">{REPORT_REFUSAL[n.status]}</span>}
                {done.length > 0 && (
                  <span className="small muted" data-report-done>
                    {' '}
                    {REPORT_ALREADY(done.map(traceRefOf))}
                  </span>
                )}
                {n.ok && done.length === 0 && !blocked && (
                  <Button size="sm" disabled={busy} aria-label={`Aperçu du report de ${row.ref}`} onClick={() => setOpenId(row.id)}>
                    Aperçu du report
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {preview && <ReportPreview preview={preview} busy={busy} onConfirm={() => void confirm()} onClose={() => setOpenId(null)} />}
      <p role="status" aria-live="polite" data-changes="report-message">
        {message.text}
        {message.undo && (
          <>
            {' '}
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void undo()} data-testid="changes-report-undo">
              {busy ? G.WORKING : G.UNDO}
            </Button>
          </>
        )}
      </p>
    </section>
  );
}

/* ------------------------------------------------ Comparer deux options d'une demande urgente (mandat D-288, tranche s21-options : S21 ; UC-15, UC-16) */

export const COMPARE_TITLE = 'Comparer deux options';
export const COMPARE_RULE_NOTE =
  'Choisissez deux demandes de changement : Project OS montre côte à côte, comme si chacune était approuvée, les éléments et les jalons repoussés, la fin du projet, l’effet au budget, qui approuve et ce qui manque pour décider. Rien n’est écrit ici. La décision reste la transition de la demande, sur sa fiche ; l’option approuvée suit ensuite « Aperçu du report » et « Aperçu du report au budget » ci-dessous. Les jalons d’étape ne bougent pas. La paire choisie n’est pas gardée : rechoisissez-la après un changement d’onglet ou une relance.';
export const COMPARE_TOO_FEW = 'Il faut au moins deux demandes de changement pour comparer des options.';
export const COMPARE_SAME = 'Choisissez deux demandes différentes.';
export const COMPARE_PICK = 'Choisissez les deux options à comparer.';
export const COMPARE_LINKS_UNREAD = 'Les éléments concernés n’ont pas pu être lus : les options ne sont pas comparées.';
export const COMPARE_OPEN = 'Rien n’est écrit tant qu’aucune option n’est approuvée. Décidez sur la fiche de la demande ; l’option approuvée suit ensuite le report existant.';
export const COMPARE_BOTH =
  'Les deux demandes sont approuvées. Si elles étaient deux options de la même demande, vérifiez la décision sur leurs fiches ; rien n’est choisi à votre place.';
export const COMPARE_READONLY = 'Ce projet n’est pas modifiable : aucune décision n’est offerte.';
export const COMPARE_NEITHER = 'Aucune option retenue : les deux demandes sont rejetées ou annulées.';
export const compareRetained = (retained: string, other: string, traced: boolean, otherState: string) =>
  traced
    ? `${retained} retenue ; ${other} non retenue (trace : son statut « ${otherState} »).`
    : `${retained} est approuvée ; ${other} reste « ${otherState} ». Si ${other} était une autre option de la même demande, rejetez-la sur sa fiche pour garder la trace « non retenue ».`;

export const MISSING_TEXT: Record<OptionMissing, string> = {
  delay_unset: 'impact sur le délai non réglé pour ce type',
  delay_unrated: 'impact sur le délai non chiffré',
  delay_not_integer: 'impact sur le délai à donner en jours de travail entiers',
  no_affected: 'éléments concernés à lier à la demande',
  no_calendar: 'jours de travail de l’équipe non lus',
  plan_refused: 'planning non calculé (dépendances en boucle ou trop d’éléments à repousser)',
  cost_unset: 'impact sur le coût non réglé pour ce type',
  cost_unrated: 'impact sur le coût non chiffré',
  no_line_type: 'le budget de la méthode ne suit pas le prévu',
  approver: 'personne qui décide non désignée (« Qui décide » de la demande, ou « A » de la matrice RACI)',
  approver_unread: 'matrice RACI non lue : qui approuve n’est pas connu',
};
export const BUDGET_NOT_PLANNED = 'le budget de la méthode ne suit pas le prévu, rien ne serait reporté.';
export const COMPARE_REPORTED = (refs: readonly string[]) => `Déjà reportée au planning (${refs.join(', ')}) : la comparaison ne recalcule pas ce report.`;
export const COMPARE_BUDGET_REPORTED = (refs: readonly string[]) => `Déjà reportée au budget (${refs.join(', ')}) : la comparaison ne recalcule pas ce report.`;
export const NOTHING_MISSING = 'Rien : l’option peut être décidée.';
/** Projet non modifiable (relance 3, R1) : aucune décision n'est offerte, la rangée ne dit donc pas qu'elle « peut être décidée ». */
export const NOTHING_MISSING_READONLY = 'Rien ne manque.';

export function approverText(a: OptionApprover): string {
  if (a.kind === 'decider') return a.name;
  if (a.kind === 'named') return `${a.names.join(', ')} (« A » de la matrice RACI)`;
  if (a.kind === 'none') return 'Aucun « A » à la matrice RACI pour cette demande.';
  if (a.kind === 'unread') return 'Matrice RACI non lue.';
  return 'La matrice RACI ne couvre pas ce type de demande : personne n’est désigné pour approuver.';
}

export function endText(e: OptionEnd): string {
  if (e.before === null) return 'Inconnue : aucun élément daté.';
  if (e.after === null || e.days === null) return `${formatDateFr(e.before)} aujourd’hui ; après l’option : non calculée.`;
  if (e.after === e.before) return `Inchangée : ${formatDateFr(e.before)}.`;
  if (e.days === 0) return `${formatDateFr(e.before)} → ${formatDateFr(e.after)} (jours hors du calendrier de l’équipe).`;
  return `${formatDateFr(e.before)} → ${formatDateFr(e.after)} (+${days(e.days)}).`;
}

export function planText(o: OptionComparison, refOf: (id: string) => string, broken: readonly { text: string }[] = []): string {
  const sentence = planSentence(o.plan);
  if (sentence !== null || o.plan.status !== 'ok') return sentence ?? '';
  const moved = G.shiftedSentence(o.plan.steps.map((s) => ({ ref: refOf(s.id), days: s.days })));
  const kept = G.keptSentence(keptOf(o.plan, refOf));
  return [moved.charAt(0).toUpperCase() + moved.slice(1), kept.charAt(0).toUpperCase() + kept.slice(1), ...broken.map((b) => b.text)].filter((x) => x !== '').join(' ');
}

export function budgetText(o: OptionComparison, currency: string): string {
  const b = o.budget;
  if (b.kind === 'raise' && b.lineTypes === 0) return `+${money(b.amount, currency)} : ${BUDGET_NOT_PLANNED}`;
  if (b.kind === 'raise') {
    const type = b.lineTypes > 1 ? ' (type de ligne à choisir à l’aperçu)' : '';
    return `+${money(b.amount, currency)} : ligne nouvelle « ${budgetLineTitle(o)} »${type}.`;
  }
  if (b.kind === 'saving') return `Économie de ${money(b.amount, currency)} : son effet se choisit après la décision (par défaut, à constater plus tard).`;
  if (b.status === 'unset') return 'Impact sur le coût non réglé pour ce type.';
  if (b.status === 'unrated') return 'Impact sur le coût non chiffré.';
  return 'Aucun effet sur le budget.';
}

export function gapText(o: OptionComparison, currency: string): string {
  const b = o.budget;
  if (b.kind === 'raise' && b.lineTypes === 0) return 'Aucun écart : rien ne serait reporté.';
  if (b.kind === 'raise') return `Prévu du projet : +${money(b.amount, currency)}. ${envelopePreviewSentence(b.envelope, currency)}`.trim();
  if (b.kind === 'saving') return 'Prévu et enveloppe inchangés tant que l’effet de l’économie n’est pas choisi.';
  return 'Aucun écart.';
}

/** Phrase de la décision, lue du statut des deux demandes. */
export function decisionSummary(comparison: OptionsComparison, stateOf: (id: string) => string, writable = true): string {
  const d = comparison.decision;
  const refOfOption = (id: string) => comparison.options.find((o) => o.id === id)?.ref ?? id;
  // Projet non modifiable (relance 2, R1) : aucune invitation à décider ni à rejeter ; une seule phrase dit pourquoi.
  if (!writable) {
    if (d.kind === 'open') return COMPARE_READONLY;
    if (d.kind === 'both') return `Les deux demandes sont approuvées. ${COMPARE_READONLY}`;
    if (d.kind === 'retained' && !d.otherTraced) return `${refOfOption(d.retained)} est approuvée ; ${refOfOption(d.other)} reste « ${stateOf(d.other)} ». ${COMPARE_READONLY}`;
  }
  if (d.kind === 'open') return COMPARE_OPEN;
  if (d.kind === 'both') return COMPARE_BOTH;
  if (d.kind === 'neither') return COMPARE_NEITHER;
  return compareRetained(refOfOption(d.retained), refOfOption(d.other), d.otherTraced, stateOf(d.other));
}

/** Vue côte à côte de deux options (pure) : un tableau, une colonne par option, une rangée par question ; texte seul, jamais une couleur seule. */
export function OptionsCompareView({
  comparison,
  currency,
  refOf,
  stateOf,
  approveLabel,
  onOpen,
  reported = () => ({ planning: [], budget: [] }),
  broken = () => [],
  writable = true,
}: {
  /** Projet modifiable : sinon aucune invitation à décider. */
  writable?: boolean;
  comparison: OptionsComparison;
  /** Traces d'un report déjà posé (références des éléments) : planning et budget ne sont alors pas recalculés. */
  reported?: (id: string) => { planning: readonly string[]; budget: readonly string[] };
  /** Dates imposées et dates limites que l'option ferait dépasser (`planWarnings`), comme l'aperçu seul. */
  broken?: (o: OptionComparison) => readonly { text: string }[];
  currency: string;
  refOf: (id: string) => string;
  stateOf: (id: string) => string;
  approveLabel: (id: string) => string | null;
  onOpen: (id: string) => void;
}) {
  const [a, b] = comparison.options;
  const d = comparison.decision;
  const summary = decisionSummary(comparison, stateOf, writable);
  const openButton = (o: OptionComparison) =>
    !writable ? null : (
    <>
      {' '}
      <Button size="sm" variant="secondary" onClick={() => onOpen(o.id)} aria-label={`Ouvrir ${o.ref} pour décider`}>
        Ouvrir {o.ref} pour décider
      </Button>
    </>
    );
  const decisionCell = (o: OptionComparison) => {
    const label = approveLabel(o.id);
    if (!writable) {
      // Projet non modifiable : le statut seul ; la phrase du haut dit pourquoi aucune décision n'est offerte.
      if (o.decision === 'retained') return <>Retenue (« {stateOf(o.id)} »).</>;
      if (o.decision === 'not_retained') return <>Non retenue (« {stateOf(o.id)} »).</>;
      return <>« {stateOf(o.id)} ».</>;
    }
    if (o.decision === 'retained') return <>Retenue (« {stateOf(o.id)} ») : son report suit « Aperçu du report » et « Aperçu du report au budget » ci-dessous.</>;
    if (o.decision === 'not_retained') return <>Non retenue (« {stateOf(o.id)} »).</>;
    if (o.decision === 'other_approved') {
      const other = comparison.options.find((x) => x.id !== o.id)!;
      return (
        <>
          « {stateOf(o.id)} » : si c’est une autre option de la même demande que {other.ref}, rejetez-la sur sa fiche pour garder la trace « non retenue ».
          {openButton(o)}
        </>
      );
    }
    if (o.decision === 'unknown') return <>Statut inconnu de la méthode : à vérifier sur sa fiche.</>;
    return (
      <>
        À décider (« {stateOf(o.id)} »){label ? <> : transition « {label} » sur sa fiche</> : null}.{openButton(o)}
      </>
    );
  };
  const rowsOf: { key: string; label: string; cell: (o: OptionComparison) => ReactNode }[] = [
    { key: 'decision', label: 'Décision', cell: decisionCell },
    { key: 'planning', label: 'Effet sur le planning', cell: (o) => (reported(o.id).planning.length > 0 ? COMPARE_REPORTED(reported(o.id).planning) : planText(o, refOf, broken(o))) },
    {
      key: 'jalons',
      label: 'Jalons repoussés',
      cell: (o) => (reported(o.id).planning.length > 0 ? '—' : o.milestones.length === 0 ? 'Aucun.' : `${o.milestones.map((m) => `${refOf(m.id)} au ${formatDateFr(m.end)} (+${days(m.days)})`).join(', ')}.`),
    },
    { key: 'fin', label: 'Fin du projet', cell: (o) => (reported(o.id).planning.length > 0 ? '—' : endText(o.end)) },
    { key: 'budget', label: 'Effet sur le budget', cell: (o) => (reported(o.id).budget.length > 0 ? COMPARE_BUDGET_REPORTED(reported(o.id).budget) : budgetText(o, currency)) },
    { key: 'ecart', label: 'Prévu et enveloppe', cell: (o) => (reported(o.id).budget.length > 0 ? '—' : gapText(o, currency)) },
    { key: 'approuve', label: 'Qui approuve', cell: (o) => approverText(o.approver) },
    {
      key: 'manque',
      label: 'Ce qui manque pour décider',
      cell: (o) =>
        o.missing.length === 0 ? (
          writable ? NOTHING_MISSING : NOTHING_MISSING_READONLY
        ) : (
          <ul className="changes-affects">
            {o.missing.map((m) => (
              <li key={m}>{MISSING_TEXT[m]}</li>
            ))}
          </ul>
        ),
    },
  ];
  return (
    <div data-changes="options-comparaison">
      <p data-options-decision={d.kind}>{summary}</p>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">
            Comparaison des options {a.ref} et {b.ref}
          </caption>
          <thead>
            <tr>
              <th scope="col">Question</th>
              {[a, b].map((o, i) => (
                <th scope="col" key={o.id} data-option={o.ref}>
                  Option {i === 0 ? 'A' : 'B'} : <span className="ref">{o.ref}</span> {o.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowsOf.map((r) => (
              <tr key={r.key} data-option-row={r.key}>
                <th scope="row">{r.label}</th>
                {[a, b].map((o) => (
                  <td key={o.id} data-option-cell={o.ref}>
                    {r.cell(o)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Section « Comparer deux options » : deux listes (option A, option B), puis la vue côte à côte. **Lecture seule** : seules des lectures (liens,
 * dépendances, jours) ; aucun appel d'écriture ; le seul geste ouvre la fiche de la demande, où se fait la décision existante.
 */
export function OptionsCompareSection({
  ctx,
  rows,
  affects,
  trashed = [],
  initial,
}: {
  ctx: ProjectContext;
  rows: readonly ChangeRow[];
  /** Liens « concerne » (`null` : lecture en échec ; `undefined` : pas encore lus). */
  affects: readonly Link[] | null | undefined;
  /** Éléments à la corbeille visés par une trace. */
  trashed?: readonly Item[];
  /** Options choisies à l'ouverture (par défaut : aucune). */
  initial?: readonly [string, string];
}) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  const deps = useQuery(() => loadDependencyLinks(projectId), [projectId, 'options'], concerns);
  const approvers = useQuery(() => loadApproverLinks(projectId), [projectId, 'options'], concerns);
  const reportedLinks = useQuery(() => loadReportedLinks(projectId), [projectId, 'options'], concerns);
  const team = useQuery(
    () => loadTeamCalendar(projectId),
    [projectId, 'options'],
    (n) => n.some((x) => x.action.startsWith('workcal.')),
  );
  const dueDays = useQuery(
    async () => ({ of: await loadDueDays(toIsoDate(new Date()), projectId) }),
    [projectId, 'options'],
    dueDaysRefresh(projectId),
  );
  const [pick, setPick] = useState<[string, string]>(initial ? [initial[0], initial[1]] : ['', '']);
  const { currency, lineTypeKeys: budgetKeys } = budgetReportSetup(def, ctx.project.fields);
  const byId = new Map<string, Item>(ctx.items.map((i) => [i.id, i]));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const refOf = (id: string) => byId.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const stateOf = (id: string) => {
    const r = rowById.get(id);
    return r ? (findState(findWorkflow(def, r.typeKey), r.state)?.label ?? r.state ?? '(sans état)') : '';
  };
  const loading =
    deps.data === undefined ||
    team.data === undefined ||
    approvers.data === undefined ||
    reportedLinks.data === undefined ||
    dueDays.data === undefined ||
    affects === undefined;
  // Lecture en échec : dite par le bandeau d'erreur commun, comme les autres sections (jamais une roue sans fin).
  const failed = [deps, team, approvers, reportedLinks, dueDays].map((q) => q.error).find((e) => e) ?? null;
  const ra = rowById.get(pick[0]);
  const rb = rowById.get(pick[1]);
  const comparable = !!ra && !!rb && ra.id !== rb.id && !!affects && !loading && !failed;
  const { comparison, broken } = useMemo(
    () => {
      if (!comparable) return { comparison: null, broken: new Map() };
      const data = { def, items: ctx.items, dependencies: deps.data ?? [], team: team.data ?? null, dueDays: dueDays.data?.of, project: ctx.project, approvers: approvers.data ?? [] };
      const compared = compareOf(data, [ra!, rb!], affects ?? []);
      return { comparison: compared, broken: new Map(compared.options.map((o) => [o.id, planWarnings(data, o.plan)])) };
    },
    [comparable, def, ctx.items, ctx.project, deps.data, team.data, dueDays.data, approvers.data, pick[0], pick[1], affects], // `ra` et `rb` viennent des éléments (`ctx.items`) et de la paire.
  );
  const body = (() => {
    if (rows.length < 2) return { node: <p className="muted">{COMPARE_TOO_FEW}</p>, status: COMPARE_TOO_FEW };
    if (!ra || !rb) return { node: <p className="small muted">{COMPARE_PICK}</p>, status: COMPARE_PICK };
    if (ra.id === rb.id) return { node: <p className="small text-warning">{COMPARE_SAME}</p>, status: COMPARE_SAME };
    if (affects === null) return { node: <p className="small muted">{COMPARE_LINKS_UNREAD}</p>, status: COMPARE_LINKS_UNREAD };
    // L'échec est annoncé par le bandeau (zone d'alerte) seulement, pas une seconde fois par la zone d'état (relance 2, R3).
    if (failed) return { node: <ErrorBanner error={failed} />, status: '' };
    if (loading || !comparison) return { node: <Spinner />, status: '' };
    const view = (
      <OptionsCompareView
        comparison={comparison}
        broken={(o) => broken.get(o.id) ?? []}
        currency={currency}
        refOf={refOf}
        stateOf={stateOf}
        approveLabel={(id) => approveLabelOf(def, rowById.get(id)?.typeKey ?? '')}
        onOpen={(id) => ctx.openItem(id)}
        writable={projectWritable(ctx.project, 'taches')}
        reported={(id) => ({
          planning: planningTraces(reportedLinks.data, id, [...ctx.items, ...trashed], budgetKeys).map(itemRefOf(ctx.items, trashed, 'élément')),
          budget: budgetTraces(reportedLinks.data, id, [...ctx.items, ...trashed], budgetKeys).map(itemRefOf(ctx.items, trashed)),
        })}
      />
    );
    return { node: view, status: decisionSummary(comparison, stateOf, projectWritable(ctx.project, 'taches')) };
  })();
  return (
    <section className="card" aria-labelledby="changes-options-title" data-changes="options">
      <h2 id="changes-options-title">{COMPARE_TITLE}</h2>
      <MoreHelp lead="Deux demandes côte à côte, comme si chacune était approuvée.">
        <p>{COMPARE_RULE_NOTE}</p>
      </MoreHelp>
      {rows.length >= 2 && (
        <div className="changes-link-form" data-options-pick>
          {(['A', 'B'] as const).map((side, i) => (
            <span key={side}>
              <label htmlFor={`changes-option-${side}`}>Option {side}</label>{' '}
              <select
                id={`changes-option-${side}`}
                value={pick[i]}
                onChange={(e) => setPick((p) => (i === 0 ? [e.target.value, p[1]] : [p[0], e.target.value]))}
              >
                <option value="">— demande —</option>
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.ref} — {r.title} ({stateOf(r.id)})
                  </option>
                ))}
              </select>{' '}
            </span>
          ))}
        </div>
      )}
      {body.node}
      <p className="sr-only" role="status" aria-live="polite" data-changes="options-etat">
        {body.status}
      </p>
    </section>
  );
}
