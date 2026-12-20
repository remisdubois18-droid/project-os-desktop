/**
 * Section « Report au planning » de l'onglet des changements (BAO-15, étape 3 ; UC-19, UC-16). Pour une demande approuvée dont l'impact sur le délai
 * est un nombre entier positif de jours de travail : aperçu des éléments concernés repoussés de ce nombre de jours de travail (calendrier de leur
 * personne en charge, sinon de l'équipe), puis de leurs successeurs (règle de GANTT-LIENS) ; la personne confirme ; un seul « Annuler ».
 *
 * L'approbation reste la transition existante de la demande : cette section ne la fait jamais et ne change ni l'état de la demande ni une référence.
 * Le bouton n'existe que si `items.update` **et** `links.create` sont permis (lus sans trace) et si le projet est modifiable. Jalons d'étape jamais
 * déplacés (question 3 au propriétaire). Rien n'est jamais avancé (D-258, appliquée par analogie).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { budgetLineTitle } from '../../../core/changes/report-budget';
import { reportDays, type OptionApprover, type OptionComparison, type OptionEnd, type OptionMissing, type OptionsComparison, type ReportPlan, type ReportRefusal } from '../../../core/changes/report-plan';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { Item, Link } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, notSavedSentence, runAtomically, undoNotSavedSentence, withBatch, atomicWhy, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import * as G from '../projects/gantt/gantt-messages';
import { daysNote, dueDaysRefresh } from '../projects/gantt/gantt-shift';
import { loadDueDays } from '../projects/views/use-automations';
import { readScreenScope } from '../projects/views/use-current-person';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import type { ProjectContext } from '../types';
import { days } from './format';
import { loadDependencyLinks, loadReportedLinks, loadReportRights } from './load';
import { budgetReportSetup, budgetTraces, envelopePreviewSentence, loadBudgetReportRights, money, planningTraces } from './report-budget';
import { applyReport, approveLabelOf, compareOf, loadApproverLinks, reportPlanOf, reportRowDays, reportWrites, undoReport, type ReportCall, type ReportData, type ReportOutcome, type ReportUndo, type ReportUndoResult, type ReportWrite } from './report';

export const REPORT_RULE_NOTE =
  'Une demande approuvée dont l’impact sur le délai est positif peut être reportée : chaque élément concerné, non terminé et non annulé, est repoussé (début et échéance ensemble) de ce nombre de jours de travail de sa personne en charge (sinon de l’équipe), puis ses successeurs juste assez, comme dans le Gantt. Rien n’est avancé ; les jalons d’étape ne bougent pas ; l’état de la demande et les références ne changent pas. Un seul « Annuler » remet tout.';
export const REPORT_NO_RIGHTS = 'Votre compte ne peut pas changer les dates ou poser de lien dans ce projet : le report n’est pas offert.';
export const REPORT_READONLY = 'Ce projet n’est pas modifiable : le report n’est pas offert.';
export const REPORT_LINKS_UNREAD = 'Les éléments concernés ne sont pas lus pour votre compte : le report n’est pas offert.';
export const REPORT_DEPS_UNREAD = 'Les dépendances ne sont pas lues pour votre compte : les successeurs ne sont pas repoussés.';
export const REPORT_NONE = 'Aucune demande approuvée.';
export const REPORT_ALREADY = (refs: readonly string[]) =>
  `Déjà reportée (${refs.join(', ')}) : un second report est refusé tant que ces traces existent. Limite : deux postes peuvent reporter la même demande avant synchronisation.`;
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
export const REPORT_TRACES_KEPT_NO_RIGHT = 'Traces gardées : votre compte ne peut pas retirer de lien.';
/** Phrase sur les traces après « Annuler » : gardées faute du droit `links.delete`, non retirées (refus), ou retirées. */
export const undoLinksSentence = (r: Pick<ReportUndoResult, 'linksKept' | 'linksNoRight'>): string =>
  r.linksNoRight > 0
    ? REPORT_TRACES_KEPT_NO_RIGHT
    : r.linksKept.length > 0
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
  kept: { ref: string; why: G.KeptWhy | { text: string } }[];
  note: string | null;
}

/** Aperçu du report d'une demande approuvée : plan du noyau, écritures sur les clés réelles, éléments non déplacés, mention des jours. Pur. */
export function buildPreview(data: ReportData, change: ChangeRow, affects: readonly Link[]): Preview {
  const rowDays = reportRowDays(data);
  const affected = affects.filter((l) => l.fromId === change.id).map((l) => l.toId);
  const plan = reportPlanOf(data, { approved: change.status === 'approved', delay: change.delay }, affected, rowDays);
  if (plan.status !== 'ok' || !data.team) return { change, plan, writes: [], kept: [], note: null };
  const byId = new Map<string, Item>(data.items.map((i) => [i.id, i]));
  const refOf = (id: string) => byId.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const w = reportWrites(data.def, plan.steps, (id) => byId.get(id), rowDays, data.team.calendar);
  const kept = [...plan.kept.map((k) => ({ ref: refOf(k.id), why: k.reason })), ...w.kept];
  return {
    change,
    plan,
    writes: w.writes,
    kept,
    note: daysNote(plan.steps),
  };
}

/** Aperçu d'un report : éléments repoussés (concernés, puis successeurs), éléments non déplacés et pourquoi, mention des jours ; rien n'est écrit. */
export function ReportPreview({ preview, busy, onConfirm, onClose }: { preview: Preview; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const refusal = planSentence(preview.plan);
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
                        <td>{w.direct ? 'concerné par la demande' : 'successeur'}</td>
                        <td data-col="jours">{days(w.days)}</td>
                        <td data-col="dates">{step ? (step.start === step.end ? formatDateFr(step.end) : `du ${formatDateFr(step.start)} au ${formatDateFr(step.end)}`) : ''}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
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

export function ReportSection({ ctx, rows, affects }: { ctx: ProjectContext; rows: readonly ChangeRow[]; affects: readonly Link[] | null | undefined }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  const access = (n: { entityKind: string }[]) => n.some((x) => x.entityKind.startsWith('access') || x.entityKind === 'workspace');
  const reported = useQuery(() => loadReportedLinks(projectId), [projectId], concerns);
  const deps = useQuery(() => loadDependencyLinks(projectId), [projectId], concerns);
  const rights = useQuery(() => loadReportRights(projectId), [projectId], access);
  const team = useQuery(
    () => loadTeamCalendar(projectId),
    [projectId],
    (n) => n.some((x) => x.action.startsWith('workcal.') || x.entityKind.startsWith('access')),
  );
  const dueDays = useQuery(
    async () => {
      const scope = await readScreenScope();
      return {
        of: await loadDueDays(scope.me ?? '', toIsoDate(new Date()), projectId),
      };
    },
    [projectId],
    // Comme le Gantt (relance 1) : relus sur toute écriture du projet (personne en charge changée), les jours et les droits.
    dueDaysRefresh(projectId),
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    undo: ReportUndo | null;
  }>({ text: '', undo: null });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const rcall = call as unknown as ReportCall;

  const approved = rows.filter((r) => r.status === 'approved');
  const writable = projectWritable(ctx.project);
  const can = rights.data ?? { report: false, unlink: false };
  const loading = reported.data === undefined || deps.data === undefined || rights.data === undefined || team.data === undefined || affects === undefined;
  const itemById = new Map<string, Item>(ctx.items.map((i) => [i.id, i]));
  const refOf = (id: string) => itemById.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const budgetKeys = budgetReportSetup(def).lineTypeKeys;

  const open = (change: ChangeRow) =>
    setPreview(
      buildPreview(
        {
          def,
          items: ctx.items,
          dependencies: deps.data ?? null,
          team: team.data ?? null,
          dueDays: dueDays.data?.of,
        },
        change,
        affects ?? [],
      ),
    );

  const confirm = async () => {
    if (!preview || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      // Lot (DATA-01, D-314, D-351) : dates et traces écrites en entier ou pas du tout ; un refus ou une coupure n'écrit rien.
      const { result: r, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<ReportCall>,
        rcall,
        (c) => applyReport(c, { projectId, changeId: preview.change.id, writes: preview.writes }),
        (x) => x.failed === null && x.traceFailed.length === 0,
      );
      if (rolledBack) {
        setMessage({ text: reportRolledBack(r, why), undo: null });
        setPreview(null);
        return;
      }
      const parts = [
        r.written.length > 0 ? `${reportDone(r.written.length)} ${G.shiftedSentence(r.written)}` : '',
        r.failed ? G.shiftStopped(r.failed.ref, r.failed.why, r.failed.notWritten) : '',
        r.traceFailed.length > 0 ? `Trace du report non posée pour : ${r.traceFailed.map((t) => `${t.ref} (${t.why})`).join(', ')}.` : '',
      ];
      const nothing = r.undo.shift.steps.length === 0 && r.undo.linkIds.length === 0;
      setMessage({
        text: parts.filter((x) => x !== '').join(' ') || 'Rien n’a été écrit.',
        undo: nothing ? null : r.undo,
      });
      setPreview(null);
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
        r = await withBatch((c) => undoReport(c as unknown as ReportCall, u, { unlink: can.unlink }));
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

  const blocked = !writable ? REPORT_READONLY : rights.data && !can.report ? REPORT_NO_RIGHTS : affects === null || reported.data === null ? REPORT_LINKS_UNREAD : null;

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
      {deps.data === null && (
        <p className="small text-warning" role="note" data-changes="report-dependances">
          {REPORT_DEPS_UNREAD}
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
            // Traces du planning seules : une trace vers une ligne budgétaire est celle du report au budget (étape 4).
            const done = planningTraces(reported.data, row.id, ctx.items, budgetKeys);
            return (
              <li key={row.id} data-report={row.ref}>
                <span className="ref">{row.ref}</span> {row.title} — {n.ok ? `+${days(n.days)}` : <span className="small muted">{REPORT_REFUSAL[n.status]}</span>}
                {done.length > 0 && (
                  <span className="small muted" data-report-done>
                    {' '}
                    {REPORT_ALREADY(done.map(refOf))}
                  </span>
                )}
                {n.ok && done.length === 0 && !blocked && (
                  <Button size="sm" disabled={busy} aria-label={`Aperçu du report de ${row.ref}`} onClick={() => open(row)}>
                    Aperçu du report
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {preview && <ReportPreview preview={preview} busy={busy} onConfirm={() => void confirm()} onClose={() => setPreview(null)} />}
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
export const COMPARE_LINKS_UNREAD = 'Les éléments concernés ne sont pas lus pour votre compte : les options ne sont pas comparées.';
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
  approver: 'personne qui approuve non désignée (« A » du tableau « Qui fait quoi »)',
  approver_unread: 'tableau « Qui fait quoi » non lu : qui approuve n’est pas connu',
};
export const BUDGET_NOT_PLANNED = 'le budget de la méthode ne suit pas le prévu, rien ne serait reporté.';
export const COMPARE_REPORTED = (refs: readonly string[]) => `Déjà reportée au planning (${refs.join(', ')}) : la comparaison ne recalcule pas ce report.`;
export const COMPARE_BUDGET_REPORTED = (refs: readonly string[]) => `Déjà reportée au budget (${refs.join(', ')}) : la comparaison ne recalcule pas ce report.`;
export const ENVELOPE_NO_RIGHT_OPTION = 'L’enveloppe ne serait pas relevée pour votre compte : il ne peut pas modifier la fiche du projet.';
export const NOTHING_MISSING = 'Rien : l’option peut être décidée.';
/** Projet non modifiable (relance 3, R1) : aucune décision n'est offerte, la rangée ne dit donc pas qu'elle « peut être décidée ». */
export const NOTHING_MISSING_READONLY = 'Rien ne manque.';

export function approverText(a: OptionApprover): string {
  if (a.kind === 'named') return `${a.names.join(', ')} (« A » du tableau « Qui fait quoi »)`;
  if (a.kind === 'none') return 'Aucun « A » dans le tableau « Qui fait quoi » pour cette demande.';
  if (a.kind === 'unread') return 'Tableau « Qui fait quoi » non lu.';
  return 'Le tableau « Qui fait quoi » ne couvre pas ce type de demande : personne n’est désigné pour approuver.';
}

export function endText(e: OptionEnd): string {
  if (e.before === null) return 'Inconnue : aucun élément daté.';
  if (e.after === null || e.days === null) return `${formatDateFr(e.before)} aujourd’hui ; après l’option : non calculée.`;
  if (e.after === e.before) return `Inchangée : ${formatDateFr(e.before)}.`;
  if (e.days === 0) return `${formatDateFr(e.before)} → ${formatDateFr(e.after)} (jours hors du calendrier de l’équipe).`;
  return `${formatDateFr(e.before)} → ${formatDateFr(e.after)} (+${days(e.days)}).`;
}

export function planText(o: OptionComparison, refOf: (id: string) => string): string {
  const sentence = planSentence(o.plan);
  if (sentence !== null || o.plan.status !== 'ok') return sentence ?? '';
  const moved = G.shiftedSentence(o.plan.steps.map((s) => ({ ref: refOf(s.id), days: s.days })));
  const kept = G.keptSentence(o.plan.kept.map((k) => ({ ref: refOf(k.id), why: k.reason })));
  return [moved.charAt(0).toUpperCase() + moved.slice(1), kept.charAt(0).toUpperCase() + kept.slice(1)].filter((x) => x !== '').join(' ');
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
  const envelope = b.kind === 'raise' && b.envelope.kind === 'no_right' ? ENVELOPE_NO_RIGHT_OPTION : b.kind === 'raise' ? envelopePreviewSentence(b.envelope, currency) : '';
  if (b.kind === 'raise') return `Prévu du projet : +${money(b.amount, currency)}. ${envelope}`.trim();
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
  writable = true,
}: {
  /** Projet modifiable : sinon aucune invitation à décider. */
  writable?: boolean;
  comparison: OptionsComparison;
  /** Traces d'un report déjà posé (références des éléments) : planning et budget ne sont alors pas recalculés. */
  reported?: (id: string) => { planning: readonly string[]; budget: readonly string[] };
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
    if (o.decision === 'unknown') return <>Statut inconnu du workflow : à vérifier sur sa fiche.</>;
    return (
      <>
        À décider (« {stateOf(o.id)} »){label ? <> : transition « {label} » sur sa fiche</> : null}.{openButton(o)}
      </>
    );
  };
  const rowsOf: { key: string; label: string; cell: (o: OptionComparison) => ReactNode }[] = [
    { key: 'decision', label: 'Décision', cell: decisionCell },
    { key: 'planning', label: 'Effet sur le planning', cell: (o) => (reported(o.id).planning.length > 0 ? COMPARE_REPORTED(reported(o.id).planning) : planText(o, refOf)) },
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
 * dépendances, jours, droits lus sans trace) ; aucun appel d'écriture ; le seul geste ouvre la fiche de la demande, où se fait la décision existante.
 */
export function OptionsCompareSection({
  ctx,
  rows,
  affects,
  initial,
}: {
  ctx: ProjectContext;
  rows: readonly ChangeRow[];
  affects: readonly Link[] | null | undefined;
  /** Options choisies à l'ouverture (par défaut : aucune). */
  initial?: readonly [string, string];
}) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  const access = (n: { entityKind: string }[]) => n.some((x) => x.entityKind.startsWith('access') || x.entityKind === 'workspace');
  const deps = useQuery(() => loadDependencyLinks(projectId), [projectId, 'options'], concerns);
  const approvers = useQuery(() => loadApproverLinks(projectId), [projectId, 'options'], concerns);
  const reportedLinks = useQuery(() => loadReportedLinks(projectId), [projectId, 'options'], concerns);
  const budgetRights = useQuery(() => loadBudgetReportRights(projectId), [projectId, 'options'], access);
  const team = useQuery(
    () => loadTeamCalendar(projectId),
    [projectId, 'options'],
    (n) => n.some((x) => x.action.startsWith('workcal.') || x.entityKind.startsWith('access')),
  );
  const dueDays = useQuery(
    async () => {
      const scope = await readScreenScope();
      return { of: await loadDueDays(scope.me ?? '', toIsoDate(new Date()), projectId) };
    },
    [projectId, 'options'],
    dueDaysRefresh(projectId),
  );
  const [pick, setPick] = useState<[string, string]>(initial ? [initial[0], initial[1]] : ['', '']);
  const { currency, lineTypeKeys: budgetKeys } = budgetReportSetup(def);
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
    budgetRights.data === undefined ||
    reportedLinks.data === undefined ||
    dueDays.data === undefined ||
    affects === undefined;
  // Lecture en échec : dite par le bandeau d'erreur commun, comme les autres sections (jamais une roue sans fin).
  const failed = [deps, team, approvers, budgetRights, reportedLinks, dueDays].map((q) => q.error).find((e) => e) ?? null;
  const ra = rowById.get(pick[0]);
  const rb = rowById.get(pick[1]);
  const comparable = !!ra && !!rb && ra.id !== rb.id && !!affects && !loading && !failed;
  const comparison = useMemo(
    () =>
      comparable
        ? compareOf(
            {
              def,
              items: ctx.items,
              dependencies: deps.data ?? null,
              team: team.data ?? null,
              dueDays: dueDays.data?.of,
              project: ctx.project,
              canRaise: budgetRights.data?.envelope ?? false,
              approvers: approvers.data,
            },
            [ra!, rb!],
            affects ?? [],
          )
        : null,
    [comparable, def, ctx.items, ctx.project, deps.data, team.data, dueDays.data, budgetRights.data, approvers.data, pick[0], pick[1], affects], // `ra` et `rb` viennent des éléments (`ctx.items`) et de la paire.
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
        currency={currency}
        refOf={refOf}
        stateOf={stateOf}
        approveLabel={(id) => approveLabelOf(def, rowById.get(id)?.typeKey ?? '')}
        onOpen={(id) => ctx.openItem(id)}
        writable={projectWritable(ctx.project)}
        reported={(id) => ({
          planning: planningTraces(reportedLinks.data, id, ctx.items, budgetKeys).map(refOf),
          budget: budgetTraces(reportedLinks.data, id, ctx.items, budgetKeys).map(refOf),
        })}
      />
    );
    return { node: view, status: decisionSummary(comparison, stateOf, projectWritable(ctx.project)) };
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
      {deps.data === null && ra && rb && ra.id !== rb.id && (
        <p className="small text-warning" role="note" data-changes="options-dependances">
          {REPORT_DEPS_UNREAD}
        </p>
      )}
      {body.node}
      <p className="sr-only" role="status" aria-live="polite" data-changes="options-etat">
        {body.status}
      </p>
    </section>
  );
}
