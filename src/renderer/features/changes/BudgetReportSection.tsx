/**
 * Section « Report au budget » de l'onglet des changements (BAO-15, étape 4 ; UC-19, UC-18). Pour une demande approuvée dont l'impact sur le coût
 * est positif : aperçu d'une **ligne budgétaire nouvelle** (titre « Changement <réf.> : <titre> », montant prévu = impact, aucun autre montant,
 * aucune date inventée ; champs obligatoires du type demandés ; type choisi par la personne s'il y en a plusieurs) ; la personne confirme ; un seul
 * « Annuler » (ligne à la corbeille, restaurable, trace retirée, enveloppe remise si elle n'a pas changé).
 *
 * Relance 1 (D-274, réponse 14 : « Oui, l'enveloppe monte aussi ») : l'enveloppe du projet est relevée du même montant, dans la même action ; l'aperçu
 * le dit avant (« Enveloppe : 10 000 € → 11 000 € ») ou dit le cas prudent (pas d'enveloppe dans la méthode, enveloppe non saisie, compte sans
 * `projects.update`). Les autres lignes ne changent jamais. L'approbation reste la transition existante de la demande : cette section ne la fait
 * jamais. Le bouton n'existe que si `items.create` **et** `links.create` sont permis (lus sans trace) et si le projet est modifiable ;
 * `projects.update` est lu hors de ce droit. L'aperçu ne lit pas le budget (D-267) : seulement la demande, la méthode et la valeur du champ
 * d'enveloppe dans la fiche du projet déjà chargée.
 *
 * Mandat D-288, tranche x-d (EXT-D5, S19) : bloc « Écarts au budget et décisions », en lecture : montants initiaux (première référence du
 * projet), révisés et réalisés (aujourd'hui), par `baselines.compare` (même calcul que l'onglet des références ; budget retiré par le serveur
 * pour qui ne lit pas tout le budget), et chaque demande approuvée avec l'effet posé (hausse reportée, ligne et date ; économie : aucun effet,
 * le choix de son effet attend une décision). Rien n'est écrit par ce bloc.
 */
import { useRef, useState, type ReactNode } from 'react';
import {
  budgetDecisions,
  budgetLineParams,
  budgetReportAmount,
  budgetVariances,
  missingAsked,
  type BudgetDecision,
  type BudgetRefusal,
  type BudgetTrace,
} from '../../../core/changes/report-budget';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { BaselineComparison, FieldValue, FieldValues, Item, Link } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Button, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { signed } from './format';
import { loadInitialComparison, loadReportedLinks, REPORTED_LINK } from './load';
import {
  applyBudgetReport,
  budgetDoneSentence,
  budgetPreviewOf,
  budgetReportSetup,
  budgetTraces,
  budgetUndoSentence,
  envelopePreviewSentence,
  envelopeValueOf,
  loadBudgetReportRights,
  money,
  undoBudgetReport,
  type BudgetCall,
  type BudgetPreviewData,
  type BudgetReportUndo,
} from './report-budget';

export const BUDGET_RULE_NOTE =
  'Une demande approuvée dont l’impact sur le coût est positif peut être reportée au budget : une ligne budgétaire nouvelle est créée, avec le montant prévu égal à l’impact et aucun autre montant, et l’enveloppe du projet est relevée du même montant ; les autres lignes ne changent pas. Une économie (impact négatif) est montrée, jamais reportée. Un seul « Annuler » met la ligne à la corbeille (restaurable) et remet l’enveloppe si elle n’a pas changé depuis.';
export const BUDGET_NOT_PLANNED = 'Le budget de la méthode ne suit pas le prévu : rien à reporter.';
export const BUDGET_NO_RIGHTS = 'Votre compte ne peut pas créer d’élément ou poser de lien dans ce projet : le report au budget n’est pas offert.';
export const BUDGET_READONLY = 'Ce projet n’est pas modifiable : le report au budget n’est pas offert.';
export const BUDGET_LINKS_UNREAD = 'Les traces des reports ne sont pas lues pour votre compte : le report au budget n’est pas offert.';
export const BUDGET_NONE = 'Aucune demande approuvée.';
export const BUDGET_ALREADY = (refs: readonly string[]) =>
  `Déjà reportée au budget (${refs.join(', ')}) : un second report est refusé tant que cette trace existe. Limite : deux postes peuvent reporter la même demande avant synchronisation.`;
export const BUDGET_REFUSAL: Record<BudgetRefusal, string> = {
  not_approved: 'Demande non approuvée : rien à reporter.',
  unset: 'Impact sur le coût non réglé pour ce type : rien à reporter.',
  unrated: 'Impact sur le coût non chiffré : rien à reporter.',
  zero: 'Impact sur le coût nul : rien à reporter.',
  negative: 'Impact sur le coût négatif (économie) : montré, jamais reporté.',
};

/* ------------------------------------------------ Écarts au budget et décisions (mandat D-288, tranche x-d : EXT-D5, S19) */

export const VARIANCE_INTRO =
  'Montants initiaux (première référence du projet), révisés et réalisés (aujourd’hui), et les demandes approuvées qui expliquent les écarts. Lecture seule : rien n’est écrit ici.';
export const VARIANCE_NO_RIGHT = 'Les références du projet ne sont pas lues pour votre compte : montants initiaux non montrés.';
export const VARIANCE_NONE = 'Aucune référence : prenez une référence du projet pour garder ses montants initiaux.';
export const VARIANCE_NOT_CAPTURED = 'La première référence ne capturait pas le budget : montants initiaux non connus.';
export const VARIANCE_NO_BUDGET = 'Montants non montrés : votre compte ne lit pas tout le budget du projet, ou la méthode ne configure pas de budget.';
export const VARIANCE_CURRENCY = 'La devise du budget a changé depuis la référence : montants côte à côte, aucun écart calculé.';
export const DECISION_SAVING =
  'économie approuvée : aucun effet au budget (le choix de son effet, libérer, réaffecter ou constater plus tard, n’est pas encore offert).';
export const DECISION_NOT_REPORTED = 'hausse approuvée, pas encore reportée au budget.';
export const DECISION_NO_AMOUNT = 'aucun montant à reporter.';

/** Jour d'une heure ISO dans le fuseau du poste ; illisible : vide. */
const dayOf = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDateFr(toIsoDate(d));
};
/** Montant signé : « +1 000 € », « −500 € », « 0 € » (règle `signed` de l'onglet). */
const signedMoney = (n: number, currency: string) => signed(n, (x) => money(x, currency));

/** Effet posé d'une décision, en une phrase. */
export function decisionEffectText(d: BudgetDecision): string {
  const e = d.effect;
  if (e.kind === 'reported') return `reportée au budget (${e.refs.join(', ')})${e.at ? ` le ${dayOf(e.at)}` : ''}.`;
  if (e.kind === 'saving') return DECISION_SAVING;
  if (e.kind === 'not_reported') return DECISION_NOT_REPORTED;
  return DECISION_NO_AMOUNT;
}

type InitialComparison = Awaited<ReturnType<typeof loadInitialComparison>>;

/** Bloc des écarts (lecture seule). `comparison` : `undefined` pendant la lecture. */
export function BudgetVarianceBlock({ comparison, decisions, currency }: { comparison: InitialComparison | undefined; decisions: readonly BudgetDecision[]; currency: string }) {
  let body: ReactNode = null;
  if (comparison === undefined) body = <Spinner />;
  else if (comparison.status === 'no_right') body = <p className="small muted">{VARIANCE_NO_RIGHT}</p>;
  else if (comparison.status === 'none') body = <p className="small muted">{VARIANCE_NONE}</p>;
  else {
    const cmp: BaselineComparison = comparison.comparison;
    const b = cmp.budget;
    if (b === null) body = <p className="small muted">{cmp.budgetCaptured ? VARIANCE_NO_BUDGET : VARIANCE_NOT_CAPTURED}</p>;
    else {
      const cur = b.current?.currency ?? b.baseline?.currency ?? currency;
      const rows = budgetVariances(b, cmp.baseline.capturedAt, decisions);
      const amount = (n: number | null) => (n === null ? '—' : money(n, cur));
      body = (
        <>
          {b.currencyChanged && <p className="small text-warning">{VARIANCE_CURRENCY}</p>}
          <div className="table-wrap">
            <table className="table" data-changes="budget-ecarts-table">
              <caption>{`Référence n° ${cmp.baseline.number} « ${cmp.baseline.label} » du ${dayOf(cmp.baseline.capturedAt)}, comparée à aujourd’hui`}</caption>
              <thead>
                <tr>
                  <th scope="col">Mesure</th>
                  <th scope="col">Initial</th>
                  <th scope="col">Révisé ou réalisé</th>
                  <th scope="col">Écart</th>
                  <th scope="col">Dont hausses reportées depuis</th>
                  <th scope="col">Reste sans décision</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.measure} data-ecart={r.measure}>
                    <th scope="row">{r.label}</th>
                    <td>{amount(r.initial)}</td>
                    <td>{amount(r.revised)}</td>
                    <td>{r.delta === null ? '—' : signedMoney(r.delta, cur)}</td>
                    <td>{r.byDecisions === null ? '—' : signedMoney(r.byDecisions, cur)}</td>
                    <td>{r.unexplained === null ? '—' : signedMoney(r.unexplained, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }
  }
  return (
    <div data-changes="budget-ecarts">
      <h3>Écarts au budget et décisions</h3>
      <p className="small muted">{VARIANCE_INTRO}</p>
      {body}
      {decisions.length > 0 && (
        <ul className="changes-report-list" aria-label="Décisions qui expliquent les écarts">
          {decisions.map((d) => (
            <li key={d.id} data-decision={d.ref}>
              <span className="ref">{d.ref}</span> {d.title} — {d.amount === null ? 'non chiffrée' : signedMoney(d.amount, currency)} : {decisionEffectText(d)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Aperçu de la ligne nouvelle ; rien n'est écrit ni lu. */
export function BudgetPreview({
  preview,
  typeKey,
  answers,
  busy,
  onType,
  onAnswer,
  onConfirm,
  onClose,
}: {
  preview: BudgetPreviewData;
  typeKey: string;
  answers: FieldValues;
  busy: boolean;
  onType: (key: string) => void;
  onAnswer: (key: string, value: FieldValue) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const type = preview.types.find((t) => t.typeKey === typeKey) ?? preview.types[0]!;
  const params = budgetLineParams('', preview.change, type, preview.amount, answers);
  const missing = missingAsked(type, answers);
  const id = `changes-budget-${preview.change.id}`;
  return (
    <div className="changes-report-preview" role="region" aria-label={`Aperçu du report au budget de ${preview.change.ref}`} data-changes="budget-apercu">
      <h3>Aperçu du report au budget de {preview.change.ref}</h3>
      {preview.types.length > 1 && (
        <p>
          <label htmlFor={`${id}-type`}>Type de ligne</label>{' '}
          <select id={`${id}-type`} value={type.typeKey} onChange={(e) => onType(e.target.value)}>
            {preview.types.map((t) => (
              <option key={t.typeKey} value={t.typeKey}>
                {t.label}
              </option>
            ))}
          </select>
        </p>
      )}
      <ul>
        <li data-budget-titre>
          {type.label} : <strong>{params.title}</strong>
        </li>
        <li data-budget-prevu>Montant prévu : {money(preview.amount, preview.currency)}</li>
        <li data-budget-enveloppe>{envelopePreviewSentence(preview.envelope, preview.currency)}</li>
      </ul>
      <p className="small muted">Ni commandé, ni payé, ni devis, ni date : aucun autre montant n’est rempli.</p>
      {type.asked.map((f) => (
        <p key={f.key} className="changes-budget-field">
          <label htmlFor={`${id}-${f.key}`}>{f.label} (obligatoire)</label> <FieldInput def={f} id={`${id}-${f.key}`} value={answers[f.key]} onChange={(v) => onAnswer(f.key, v)} disabled={busy} />
        </p>
      ))}
      {missing.length > 0 && <p className="small text-warning">À remplir avant de confirmer : {missing.map((f) => f.label).join(', ')}.</p>}
      <div className="changes-report-actions">
        <Button size="sm" disabled={busy || missing.length > 0} onClick={onConfirm}>
          Confirmer le report au budget
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>
          Fermer l’aperçu
        </Button>
      </div>
    </div>
  );
}

export function BudgetReportSection({ ctx, rows }: { ctx: ProjectContext; rows: readonly ChangeRow[] }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  const access = (n: { entityKind: string }[]) => n.some((x) => x.entityKind.startsWith('access') || x.entityKind === 'workspace');
  const reported = useQuery(() => loadReportedLinks(projectId), [projectId], concerns);
  const rights = useQuery(() => loadBudgetReportRights(projectId), [projectId], access);
  const initial = useQuery(() => loadInitialComparison(projectId), [projectId, 'ecarts'], concerns);
  const [preview, setPreview] = useState<BudgetPreviewData | null>(null);
  const [typeKey, setTypeKey] = useState('');
  const [answers, setAnswers] = useState<FieldValues>({});
  const [message, setMessage] = useState<{ text: string; undo: BudgetReportUndo | null }>({ text: '', undo: null });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const bcall = call as unknown as BudgetCall;

  const setup = budgetReportSetup(def);
  const approved = rows.filter((r) => r.status === 'approved');
  const writable = projectWritable(ctx.project);
  const can = rights.data ?? { report: false, unlink: false, remove: false, envelope: false };
  const itemById = new Map<string, Item>(ctx.items.map((i) => [i.id, i]));
  const refOf = (id: string) => itemById.get(id)?.ref ?? '(élément non lu)';
  const blocked =
    setup.types.length === 0
      ? BUDGET_NOT_PLANNED
      : !writable
        ? BUDGET_READONLY
        : rights.data && !can.report
          ? BUDGET_NO_RIGHTS
          : reported.data === null
            ? BUDGET_LINKS_UNREAD
            : null;
  const loading = reported.data === undefined || rights.data === undefined;
  const linkAt = new Map<string, string>((reported.data ?? []).map((l: Link) => [`${l.fromId}>${l.toId}`, l.kind === REPORTED_LINK ? l.createdAt : '']));
  const tracesOf = (changeId: string): BudgetTrace[] =>
    budgetTraces(reported.data, changeId, ctx.items, setup.lineTypeKeys).map((id) => ({ ref: refOf(id), at: linkAt.get(`${changeId}>${id}`) ?? '' }));
  const decisions = budgetDecisions(approved, tracesOf);

  const open = (row: ChangeRow) => {
    const p = budgetPreviewOf(def, row, { value: envelopeValueOf(setup, ctx.project), rev: ctx.project.rev, canRaise: can.envelope });
    setPreview(p);
    setTypeKey(p?.types[0]?.typeKey ?? '');
    setAnswers({});
  };

  const confirm = async () => {
    if (!preview || busyRef.current) return;
    const type = preview.types.find((t) => t.typeKey === typeKey) ?? preview.types[0]!;
    busyRef.current = true;
    setBusy(true);
    try {
      const e = preview.envelope;
      const envelope = e.kind === 'raise' ? { field: e.field, before: e.before, after: e.after } : null;
      const r = await applyBudgetReport(bcall, {
        projectId,
        changeId: preview.change.id,
        params: budgetLineParams(projectId, preview.change, type, preview.amount, answers),
        envelope,
        projectRev: preview.projectRev,
      });
      const note = e.kind === 'raise' ? '' : ` ${envelopePreviewSentence(e, preview.currency)}`;
      const text = r.stale
        ? r.why!
        : r.why
          ? r.envelopeRaised
            ? `Enveloppe relevée à ${money(envelope!.after, preview.currency)}, mais la ligne n’a pas été créée (${r.why}).`
            : `Rien n’a été écrit (${r.why}).`
          : `${budgetDoneSentence(preview.amount, preview.currency, r.envelopeRaised ? envelope!.after : null)}${note}${r.traceWhy ? ` Trace du report non posée (${r.traceWhy}).` : ''}`;
      setMessage({ text, undo: r.undo });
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
      const r = await undoBudgetReport(bcall, u, { unlink: can.unlink, remove: can.remove, envelope: can.envelope });
      setMessage({ text: budgetUndoSentence(r, u.line?.ref ?? '', setup.currency), undo: null });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="changes-budget-title" data-changes="budget">
      <h2 id="changes-budget-title">Report au budget</h2>
      <p className="small muted">{BUDGET_RULE_NOTE}</p>
      {blocked && (
        <p className="small muted" role="note" data-changes="budget-bloque">
          {blocked}
        </p>
      )}
      {approved.length === 0 ? (
        <p className="muted">{BUDGET_NONE}</p>
      ) : loading && !blocked ? (
        <Spinner />
      ) : (
        <ul className="changes-report-list">
          {approved.map((row) => {
            const a = budgetReportAmount(true, row.cost);
            const done = budgetTraces(reported.data, row.id, ctx.items, setup.lineTypeKeys);
            return (
              <li key={row.id} data-budget-report={row.ref}>
                <span className="ref">{row.ref}</span> {row.title} — {a.ok ? `+${money(a.amount, setup.currency)}` : <span className="small muted">{BUDGET_REFUSAL[a.status]}</span>}
                {done.length > 0 && (
                  <span className="small muted" data-budget-done>
                    {' '}
                    {BUDGET_ALREADY(done.map(refOf))}
                  </span>
                )}
                {a.ok && done.length === 0 && !blocked && (
                  <Button size="sm" disabled={busy} aria-label={`Aperçu du report au budget de ${row.ref}`} onClick={() => open(row)}>
                    Aperçu du report au budget
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {preview && (
        <BudgetPreview
          preview={preview}
          typeKey={typeKey}
          answers={answers}
          busy={busy}
          onType={(k) => {
            setTypeKey(k);
            setAnswers({});
          }}
          onAnswer={(k, v) => setAnswers((prev) => ({ ...prev, [k]: v }))}
          onConfirm={() => void confirm()}
          onClose={() => setPreview(null)}
        />
      )}
      {approved.length > 0 && Array.isArray(reported.data) && <BudgetVarianceBlock comparison={initial.data} decisions={decisions} currency={setup.currency} />}
      <p role="status" aria-live="polite" data-changes="budget-message">
        {message.text}
        {message.undo && (
          <>
            {' '}
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void undo()} data-testid="changes-budget-undo">
              Annuler
            </Button>
          </>
        )}
      </p>
    </section>
  );
}
