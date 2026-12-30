/**
 * Section « Report au budget » de l'onglet des changements (BAO-15, étape 4 ; UC-19, UC-18). Pour une demande approuvée dont l'impact sur le coût
 * est positif : aperçu d'une **ligne budgétaire nouvelle** (titre « Changement <réf.> : <titre> », montant prévu = impact, aucun autre montant,
 * aucune date inventée ; champs obligatoires du type demandés ; type choisi par la personne s'il y en a plusieurs) ; la personne confirme ; un seul
 * « Annuler » (ligne à la corbeille, restaurable, trace retirée, enveloppe remise si elle n'a pas changé).
 *
 * Relance 1 (D-274, réponse 14 : « Oui, l'enveloppe monte aussi ») : l'enveloppe du projet est relevée du même montant, dans la même action ; l'aperçu
 * le dit avant (« Enveloppe : 10 000 € → 11 000 € ») ou dit le cas prudent (pas d'enveloppe dans la méthode, enveloppe non saisie). Les autres
 * lignes ne changent jamais. L'approbation reste la transition existante de la demande : cette section ne la fait jamais. Le bouton n'existe que
 * si le projet est modifiable et si les traces des reports sont lues. L'aperçu ne lit pas le budget (D-267) : seulement la demande, la méthode et la valeur du champ
 * d'enveloppe dans la fiche du projet déjà chargée.
 *
 * Mandat D-288, tranche x-d (EXT-D5, S19) : bloc « Écarts au budget et décisions », en lecture : montants initiaux (première référence du
 * projet) et d'aujourd'hui, par `baselines.compare` (même calcul que l'onglet des références), et chaque demande approuvée avec l'effet posé (hausse reportée, ligne et date ; économie libérée ou
 * réaffectée, lignes et date ; économie sans effet : à constater plus tard). Rien n'est écrit par ce bloc ; il attend les traces des effets
 * d'économie, pour ne jamais dire « à constater » d'une économie déjà libérée.
 *
 * Mandat D-288, tranche x-d2 (EXT-D2 ; décision D-290, Q10) : sur la rangée d'une économie approuvée, « Choisir l’effet » ouvre le panneau
 * `SavingEffectPanel` (constater plus tard par défaut ; libérer : l'enveloppe, et le prévu de la ligne choisie si la case est cochée ;
 * réaffecter) ; le bouton n'existe que si le projet est modifiable, si les traces des effets sont lues et si une ligne peut porter la trace ; sinon une phrase dit pourquoi, et l'économie reste à constater plus tard. Un effet
 * déjà posé (trace) : aucun bouton, la phrase le dit ; il refuse aussi le report au budget de la même demande (relecture, R-B). Seul « Confirmer l’effet »
 * écrit ; un seul « Annuler », aussitôt après le geste, comme le report. L'écran n'appelle jamais `finance.budget` (D-267).
 */
import { trackedCurrency, trackedEnvelope, vatOf } from '../../../core/vat';
import { MoreHelp } from '../../components/MoreHelp';
import { useRef, useState, type ReactNode } from 'react';
import { budgetLineParams, budgetReportAmount, budgetVariances, missingAsked, savingAmount, type BudgetDecision, type BudgetRefusal } from '../../../core/changes/report-budget';
import type { ChangeRow } from '../../../core/changes/impacts';
import type { BaselineComparison, FieldValue, FieldValues, Item } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { atomicWhy, call, notSavedSentence, runAtomically, undoNotSavedSentence, withBatch, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Button, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { signed } from './format';
import { loadEnvelopeAlready, loadInitialComparison, loadReportedLinks, loadSavingLinks, readFailed } from './load';
import {
  applyBudgetReport,
  applySavingEffect,
  budgetDecisionsOf,
  budgetDoneSentence,
  budgetPreviewOf,
  budgetReportSetup,
  budgetTraces,
  budgetUndoSentence,
  envelopeAlreadySentence,
  envelopePreviewSentence,
  envelopeValueOf,
  itemRefOf,
  money,
  savingDoneSentence,
  savingOfferOf,
  savingPreviewOf,
  savingSourcesOf,
  savingTraceTextOf,
  savingUndoSentence,
  savingWriteOf,
  undoBudgetReport,
  undoSavingEffect,
  type BudgetCall,
  type BudgetPreviewData,
  type BudgetReportUndo,
  type SavingChoice,
  type SavingPreviewData,
  type SavingUndo,
} from './report-budget';
import { SavingEffectPanel } from './SavingEffectPanel';

export const BUDGET_RULE_NOTE =
  'Une demande approuvée dont l’impact sur le coût est positif peut être reportée au budget : une ligne budgétaire nouvelle est créée, avec le montant prévu égal à l’impact et aucun autre montant, et l’enveloppe du projet est relevée du même montant ; les autres lignes ne changent pas. Une économie (impact négatif) est montrée, jamais reportée. Un seul « Annuler » met la ligne à la corbeille (restaurable) et remet l’enveloppe si elle n’a pas changé depuis. Pour une économie approuvée, « Choisir l’effet » propose de la libérer (l’enveloppe baisse du montant ; le prévu de la ligne choisie aussi, si vous cochez la case), de la réaffecter vers une autre ligne, ou de la constater plus tard (par défaut : rien n’est écrit) ; aucun montant ne devient négatif, chaque écriture est tracée et l’effet s’annule de la même façon.';
export const BUDGET_NOT_PLANNED = 'Le budget de la méthode ne suit pas le prévu : rien à reporter.';
export const BUDGET_READONLY = 'Le report au budget n’est pas offert : vous ne pouvez pas modifier le budget ici.';
export const BUDGET_LINKS_UNREAD = 'Les traces des reports n’ont pas pu être lues : le report au budget n’est pas offert.';
export const BUDGET_NONE = 'Aucune demande approuvée.';
export const BUDGET_ALREADY = (refs: readonly string[]) =>
  `Déjà reportée au budget (${refs.join(', ')}) : pour recommencer, supprimez cette ligne.`;
/** Toutes les lignes du report sont à la corbeille : ce que la personne peut faire. */
export const BUDGET_TRASHED = (refs: readonly string[]) =>
  `Déjà reportée au budget (${refs.join(', ')}) : restaurez cette ligne depuis la corbeille, ou supprimez-la définitivement pour reporter à nouveau.`;
export const BUDGET_SAVING_ALREADY = (what: string) =>
  `Un effet d’économie est déjà posé pour cette demande (${what}) : elle ne se reporte plus au budget.`;
export const BUDGET_REFUSAL: Record<BudgetRefusal, string> = {
  not_approved: 'Demande non approuvée : rien à reporter.',
  unset: 'Impact sur le coût non réglé pour ce type : rien à reporter.',
  unrated: 'Impact sur le coût non chiffré : rien à reporter.',
  zero: 'Impact sur le coût nul : rien à reporter.',
  negative: 'Impact sur le coût négatif (économie) : montré, jamais reporté.',
};

/* ------------------------------------------------ Écarts au budget et décisions (mandat D-288, tranche x-d : EXT-D5, S19) */

export const VARIANCE_INTRO =
  'Montants de la première référence du projet et d’aujourd’hui, avec les demandes approuvées qui expliquent les écarts. Lecture seule : rien n’est écrit ici.';
export const VARIANCE_UNREAD = 'Les références du projet n’ont pas pu être lues : montants initiaux non montrés.';
export const VARIANCE_NONE = 'Aucune référence : prenez une référence du projet pour garder ses montants initiaux.';
export const VARIANCE_NOT_CAPTURED = 'La première référence ne capturait pas le budget : montants initiaux non connus.';
export const VARIANCE_NO_BUDGET = 'Montants non montrés : la méthode ne configure pas de budget.';
export const VARIANCE_CURRENCY = 'La devise du budget, ou son choix HT ou TTC, a changé depuis la référence : montants côte à côte, aucun écart calculé.';
export const DECISION_SAVING = 'économie approuvée : aucun effet au budget, à constater plus tard (par défaut).';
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
  if (e.kind === 'reported') return `reportée au budget (${e.refs.join(', ')})${e.at ? ` le ${dayOf(e.at)}` : ''}${e.gone ? ' : montant non compté' : ''}.`;
  if (e.kind === 'saving') return DECISION_SAVING;
  const on = (at: string | null) => (at ? ` le ${dayOf(at)}` : '');
  if (e.kind === 'released') return `économie libérée (${e.refs.join(', ')})${on(e.at)} : ${e.planned ? 'enveloppe et prévu baissés' : 'enveloppe baissée, prévu inchangé'}${e.gone ? ' ; baisse du prévu non comptée' : ''}.`;
  if (e.kind === 'reallocated') {
    if (e.to.length === 0) return `économie réaffectée de ${e.from.join(', ') || '—'}${on(e.at)} : écriture interrompue, aucune ligne ne l’a reçue.`;
    if (e.from.length === 0) return `économie réaffectée vers ${e.to.join(', ')}${on(e.at)} : écriture interrompue, aucune ligne ne l’a portée.`;
    return `économie réaffectée de ${e.from.join(', ')} vers ${e.to.join(', ')}${on(e.at)}${e.fromGone || e.toGone ? ' : montant non compté sur la ligne supprimée' : ''}.`;
  }
  if (e.kind === 'not_reported') return DECISION_NOT_REPORTED;
  return DECISION_NO_AMOUNT;
}

type InitialComparison = Awaited<ReturnType<typeof loadInitialComparison>>;

/** Bloc des écarts (lecture seule). `comparison` : `undefined` pendant la lecture, `null` si elle a échoué. */
export function BudgetVarianceBlock({ comparison, decisions, currency }: { comparison: InitialComparison | null | undefined; decisions: readonly BudgetDecision[]; currency: string }) {
  let body: ReactNode = null;
  if (comparison === undefined) body = <Spinner />;
  else if (comparison === null) body = <p className="small muted">{VARIANCE_UNREAD}</p>;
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
                  <th scope="col">Aujourd’hui</th>
                  <th scope="col">Écart</th>
                  <th scope="col">Dont décisions posées depuis</th>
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
  const already = envelopeAlreadySentence(preview.already, preview.amount, preview.currency);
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
      {already && (
        <p className="text-warning" role="note" data-budget-deja>
          {already}
        </p>
      )}
      <p className="small muted">Ni commandé, ni payé, ni devis, ni date : aucun autre montant n’est rempli.</p>
      {type.asked.map((f) => (
        <p key={f.key} className="changes-budget-field">
          <label htmlFor={`${id}-${f.key}`}>{f.label} (obligatoire)</label> <FieldInput def={f} id={`${id}-${f.key}`} value={answers[f.key]} siblings={answers} onChange={(v) => onAnswer(f.key, v)} disabled={busy} />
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

/** `trashed` : éléments à la corbeille visés par une trace (`loadTrashedTargets`). */
export function BudgetReportSection({ ctx, rows, trashed = [] }: { ctx: ProjectContext; rows: readonly ChangeRow[]; trashed?: readonly Item[] }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  const reported = useQuery(() => loadReportedLinks(projectId), [projectId], concerns);
  const initial = useQuery(() => loadInitialComparison(projectId), [projectId, 'ecarts'], concerns);
  // Effet d'une économie : traces lues à part, une lecture en échec a sa propre phrase.
  const savingLinks = useQuery(() => loadSavingLinks(projectId), [projectId, 'economie'], concerns);
  const [saving, setSaving] = useState<{ preview: SavingPreviewData; choice: SavingChoice; sourceId: string; targetId: string; lowerPlanned: boolean } | null>(null);
  const [savingMessage, setSavingMessage] = useState<{ text: string; undo: SavingUndo | null }>({ text: '', undo: null });
  const [preview, setPreview] = useState<BudgetPreviewData | null>(null);
  const [typeKey, setTypeKey] = useState('');
  const [answers, setAnswers] = useState<FieldValues>({});
  const [message, setMessage] = useState<{ text: string; undo: BudgetReportUndo | null }>({ text: '', undo: null });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const bcall = call as unknown as BudgetCall;

  const setup = budgetReportSetup(def, ctx.project.fields);
  const approved = rows.filter((r) => r.status === 'approved');
  const writable = projectWritable(ctx.project, 'budget');
  const refOf = itemRefOf(ctx.items, trashed);
  const known = [...ctx.items, ...trashed];
  const blocked =
    setup.types.length === 0
      ? BUDGET_NOT_PLANNED
      : !writable
        ? BUDGET_READONLY
        : readFailed(reported)
          ? BUDGET_LINKS_UNREAD
          : null;
  const loading = reported.data === undefined;
  const decisions = budgetDecisionsOf(setup, approved, ctx.items, reported.data, savingLinks.data, trashed);
  const savingPreview = (row: ChangeRow) => savingPreviewOf(def, row, ctx.items, { value: envelopeValueOf(setup, ctx.project), rev: ctx.project.rev, fields: ctx.project.fields });
  const offerOf = (row: ChangeRow) =>
    savingOfferOf({
      setup,
      writable,
      items: ctx.items,
      trashed,
      reported: readFailed(reported) ? null : reported.data,
      saving: readFailed(savingLinks) ? null : savingLinks.data,
      changeId: row.id,
      preview: savingPreview(row),
    });

  const open = async (row: ChangeRow) => {
    const p = budgetPreviewOf(def, row, { value: envelopeValueOf(setup, ctx.project), rev: ctx.project.rev, fields: ctx.project.fields });
    const already = p?.envelope.kind === 'raise' ? await loadEnvelopeAlready(projectId, p.envelope.field, row.id, p.amount) : 'no';
    setPreview(p && { ...p, already });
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
      // Lot (DATA-01, D-351) : enveloppe, ligne et trace en entier ou pas du tout.
      const { result: r, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<BudgetCall>,
        bcall,
        (c) =>
          applyBudgetReport(c, {
            projectId,
            changeId: preview.change.id,
            params: budgetLineParams(projectId, preview.change, type, preview.amount, answers),
            envelope,
            projectRev: preview.projectRev,
          }),
        (x) => x.why === null && x.traceWhy === null,
      );
      if (rolledBack) {
        setMessage({ text: r.stale && r.why ? r.why : r.why || r.traceWhy ? `Rien n’a été écrit (${r.why ?? `trace du report non posée : ${r.traceWhy}`}).` : notSavedSentence(why ?? 'échec inattendu'), undo: null });
        setPreview(null);
        return;
      }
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
    } catch (e) {
      // Lot qui n'a pas pu s'ouvrir (espace fermé…) : rien n'est écrit.
      setMessage({ text: notSavedSentence(atomicWhy(e)), undo: null });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  /** Ligne qui porte l'économie, présélectionnée seulement si une seule ligne convient au choix. */
  const defaultSource = (p: SavingPreviewData, choice: SavingChoice) => {
    const sources = savingSourcesOf(p, choice);
    return sources.length === 1 ? sources[0]!.id : '';
  };
  const openSaving = async (row: ChangeRow) => {
    const p = savingPreview(row);
    if (!p) return;
    const already = p.envelope.kind === 'release' ? await loadEnvelopeAlready(projectId, p.envelope.field, row.id, -p.amount) : 'no';
    setSaving({ preview: { ...p, already }, choice: 'later', sourceId: defaultSource(p, 'release'), targetId: '', lowerPlanned: false });
  };
  const chooseSaving = (choice: SavingChoice) =>
    setSaving((prev) => {
      if (!prev) return prev;
      const keep = savingSourcesOf(prev.preview, choice).some((l) => l.id === prev.sourceId);
      return { ...prev, choice, sourceId: keep ? prev.sourceId : defaultSource(prev.preview, choice), lowerPlanned: false };
    });

  const confirmSaving = async () => {
    if (!saving || busyRef.current) return;
    const w = savingWriteOf(projectId, saving.preview, saving.choice, saving.sourceId, saving.targetId, saving.lowerPlanned);
    // « Constater plus tard » et un choix incomplet n'écrivent rien.
    if (!w.ok) return;
    busyRef.current = true;
    setBusy(true);
    try {
      // Lot (DATA-01, D-351) : l'effet et ses traces en entier ou pas du tout.
      const { result: r, rolledBack, why } = await runAtomically(
        withBatch as unknown as Atomic<BudgetCall>,
        bcall,
        (c) => applySavingEffect(c, w.write),
        (x) => x.why === null && x.partialWhy === null && x.traceWhy === null,
      );
      if (rolledBack) {
        const reason = r.why ?? r.partialWhy ?? (r.traceWhy !== null ? `trace de l’effet non posée : ${r.traceWhy}` : null);
        setSavingMessage({ text: r.stale && r.why ? r.why : reason !== null ? `Rien n’a été écrit (${reason}).` : notSavedSentence(why ?? 'échec inattendu'), undo: null });
        setSaving(null);
        return;
      }
      setSavingMessage({ text: savingDoneSentence(r, w.write, saving.preview.currency), undo: r.undo });
      setSaving(null);
    } catch (e) {
      setSavingMessage({ text: notSavedSentence(atomicWhy(e)), undo: null });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const undoSaving = async () => {
    const u = savingMessage.undo;
    if (!u || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      let r: Awaited<ReturnType<typeof undoSavingEffect>>;
      try {
        r = await withBatch((c) => undoSavingEffect(c as unknown as BudgetCall, u));
      } catch (e) {
        setSavingMessage({ text: undoNotSavedSentence(atomicWhy(e)), undo: u });
        return;
      }
      setSavingMessage({ text: savingUndoSentence(r, setup.currency), undo: null });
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
      let r: Awaited<ReturnType<typeof undoBudgetReport>>;
      try {
        r = await withBatch((c) => undoBudgetReport(c as unknown as BudgetCall, u));
      } catch (e) {
        setMessage({ text: undoNotSavedSentence(atomicWhy(e)), undo: u });
        return;
      }
      setMessage({ text: budgetUndoSentence(r, u.line?.ref ?? '', setup.currency), undo: null });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="changes-budget-title" data-changes="budget">
      <h2 id="changes-budget-title">Report au budget</h2>
      <MoreHelp lead="Une demande approuvée qui coûte plus peut créer une ligne budgétaire.">
        <p>{BUDGET_RULE_NOTE}</p>
      </MoreHelp>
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
            const done = budgetTraces(reported.data, row.id, known, setup.lineTypeKeys);
            // R-B : une trace d'effet d'économie refuse le report de la même demande (lues : sinon le report reste comme avant).
            const savingDone = a.ok ? savingTraceTextOf(savingLinks.data, row.id, refOf) : null;
            return (
              <li key={row.id} data-budget-report={row.ref}>
                <span className="ref">{row.ref}</span> {row.title} — {a.ok ? `+${money(a.amount, setup.currency)}` : <span className="small muted">{BUDGET_REFUSAL[a.status]}</span>}
                {done.length > 0 && (
                  <span className="small muted" data-budget-done>
                    {' '}
                    {(done.every((id) => trashed.some((i) => i.id === id)) ? BUDGET_TRASHED : BUDGET_ALREADY)(done.map(refOf))}
                  </span>
                )}
                {savingDone !== null && done.length === 0 && (
                  <span className="small muted" data-budget-saving-done>
                    {' '}
                    {BUDGET_SAVING_ALREADY(savingDone)}
                  </span>
                )}
                {a.ok && done.length === 0 && savingDone === null && !blocked && (
                  <Button size="sm" disabled={busy} aria-label={`Aperçu du report au budget de ${row.ref}`} onClick={() => void open(row)}>
                    Aperçu du report au budget
                  </Button>
                )}
                {savingAmount(true, row.cost) !== null && <SavingRowAction offer={offerOf(row)} busy={busy} changeRef={row.ref} onOpen={() => void openSaving(row)} />}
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
      {saving && (
        <SavingEffectPanel
          preview={saving.preview}
          choice={saving.choice}
          sourceId={saving.sourceId}
          targetId={saving.targetId}
          lowerPlanned={saving.lowerPlanned}
          busy={busy}
          onChoice={chooseSaving}
          onSource={(sourceId) => setSaving((prev) => (prev ? { ...prev, sourceId, targetId: prev.targetId === sourceId ? '' : prev.targetId, lowerPlanned: false } : prev))}
          onTarget={(targetId) => setSaving((prev) => (prev ? { ...prev, targetId } : prev))}
          onLowerPlanned={(lowerPlanned) => setSaving((prev) => (prev ? { ...prev, lowerPlanned } : prev))}
          onConfirm={() => void confirmSaving()}
          onClose={() => setSaving(null)}
        />
      )}
      {approved.length > 0 && reported.data && savingLinks.data && (
        <BudgetVarianceBlock comparison={readFailed(initial) ? null : initial.data} decisions={decisions.map((d) => ({ ...d, amount: trackedEnvelope(vatOf(ctx.project.fields), d.amount) }))} currency={trackedCurrency(setup.currency, vatOf(ctx.project.fields))} />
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
      <p role="status" aria-live="polite" data-changes="economie-message">
        {savingMessage.text}
        {savingMessage.undo && (
          <>
            {' '}
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void undoSaving()} data-testid="changes-saving-undo">
              Annuler
            </Button>
          </>
        )}
      </p>
    </section>
  );
}

/** Bouton « Choisir l’effet » d'une économie, ou la phrase qui dit pourquoi il n'est pas offert ; rien pendant la lecture des traces. */
function SavingRowAction({ offer, busy, changeRef, onOpen }: { offer: ReturnType<typeof savingOfferOf>; busy: boolean; changeRef: string; onOpen: () => void }) {
  if (offer.kind === 'loading' || offer.kind === 'reported') return null;
  if (offer.kind === 'offered') {
    return (
      <Button size="sm" disabled={busy} aria-label={`Choisir l’effet de l’économie de ${changeRef}`} onClick={onOpen}>
        Choisir l’effet
      </Button>
    );
  }
  return (
    <span className="small muted" data-saving-state={offer.kind}>
      {' '}
      {offer.text}
    </span>
  );
}
