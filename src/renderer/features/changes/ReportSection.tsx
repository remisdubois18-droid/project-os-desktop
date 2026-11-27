/**
 * Section « Report au planning » de l'onglet des changements (BAO-15, étape 3 ; UC-19, UC-16). Pour une demande approuvée dont l'impact sur le délai
 * est un nombre entier positif de jours de travail : aperçu des éléments concernés repoussés de ce nombre de jours de travail (calendrier de leur
 * personne en charge, sinon de l'équipe), puis de leurs successeurs (règle de GANTT-LIENS) ; la personne confirme ; un seul « Annuler ».
 *
 * L'approbation reste la transition existante de la demande : cette section ne la fait jamais et ne change ni l'état de la demande ni une référence.
 * Le bouton n'existe que si `items.update` **et** `links.create` sont permis (lus sans trace) et si le projet est modifiable. Jalons d'étape jamais
 * déplacés (question 3 au propriétaire). Rien n'est jamais avancé (D-258, appliquée par analogie).
 */
import { useRef, useState } from 'react';
import { reportDays, type ReportPlan, type ReportRefusal } from '../../../core/changes/report-plan';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { Item, Link } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, Spinner } from '../../components/ui';
import * as G from '../projects/gantt/gantt-messages';
import { dueDaysRefresh } from '../projects/gantt/gantt-shift';
import { loadDueDays } from '../projects/views/use-automations';
import { readScreenScope } from '../projects/views/use-current-person';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import type { ProjectContext } from '../types';
import { days } from './format';
import { loadDependencyLinks, loadReportedLinks, loadReportRights } from './load';
import { budgetReportSetup, planningTraces } from './report-budget';
import { applyReport, reportPlanOf, reportRowDays, reportWrites, undoReport, type ReportCall, type ReportData, type ReportUndo, type ReportUndoResult, type ReportWrite } from './report';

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
  const mentions = [...new Set(plan.steps.map((s) => s.mention).filter((m): m is string => !!m))];
  return {
    change,
    plan,
    writes: w.writes,
    kept,
    note: mentions.length > 0 ? `Jours comptés : ${mentions.join(' ; ')}.` : null,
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
      const r = await applyReport(rcall, {
        projectId,
        changeId: preview.change.id,
        writes: preview.writes,
      });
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
      const r = await undoReport(rcall, u, { unlink: can.unlink });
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
      <p className="small muted">{REPORT_RULE_NOTE}</p>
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
