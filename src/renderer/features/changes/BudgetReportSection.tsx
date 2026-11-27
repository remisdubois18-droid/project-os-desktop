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
 */
import { useRef, useState } from 'react';
import { budgetLineParams, budgetReportAmount, missingAsked, type BudgetRefusal } from '../../../core/changes/report-budget';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { FieldValue, FieldValues, Item } from '../../../core/contracts/entities';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Button, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { loadReportedLinks } from './load';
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
