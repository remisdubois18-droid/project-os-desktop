/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — budget du projet → document imprimable. Fonction pure : à partir du
 * `BudgetSummary` (et des registres des risques) lus par le serveur, elle rend **un seul** `PrintDocument`, qui sert au PDF (`printHtml` : texte mis en forme) et au classeur
 * (`printWorkbook` : même document, avec la valeur typée de chaque cellule, option CH-160). Aucun calcul du budget ici :
 * tout vient de `computeBudget` (chiffres, prévision, ventilations, explications).
 *
 * Forme (proposition appliquée en attendant, question 3 de la fiche) : une seule feuille par blocs titrés — chiffres du
 * budget, prévision, alertes, par année, par nature, par catégorie, par état, lignes, explications, puis un tableau de
 * risques par registre fourni. Valeur absente : « — », jamais 0. Coût final estimé (étape 4, D-269 et D-270) : valeur saisie,
 * sinon commandé, sinon devis, sinon prévu, jamais moins que le payé, avec son origine par ligne ; reste à commander et
 * reste à payer toujours montrés côte à côte (« — » quand aucun type ne les suit, raison dite) ; dépassement du payé au-delà
 * du commandé dit sur la ligne ; ventilation par année civile, sans enveloppe par année (question 2).
 *
 * Chaque cellule garde son type (D-267, réponse 2 ; relance 1 de l'étape 2, m2) : un montant est une valeur `amount`
 * (nombre au format de la devise du budget dans le classeur), une date une valeur `date`, un nombre de lignes, une année et
 * une criticité une valeur `number` (nombre entier ou non, style général). Colonnes de traitement des risques : typées
 * selon le champ de la méthode (`method`) — champ `date` en date (l'« Échéance du traitement »), champ `number` en nombre ;
 * tout autre champ, et tout libellé, reste du texte (une formule saisie aussi). Sans `method` : le traitement reste du texte.
 * Une valeur absente (« — ») n'est jamais typée.
 *
 * `outlookColumns` et `hasLineDates` : règle unique des colonnes de prévision, partagée avec l'écran
 * (`BudgetOutlookSection.tsx` la réexporte).
 */
import type { BudgetAlert, BudgetAmounts, BudgetGroup, BudgetLine, BudgetOutlookGroup, BudgetSummary, BudgetTransferStatus } from '../contracts/api/finance';
import type { RiskRegister } from '../contracts/api/risks';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { parseNumber } from '../domain/values';
import { findType } from '../domain/method-model';
import type { PrintDocument, PrintTable } from '../documents/print-html';
import type { PrintWorkbookCell, PrintWorkbookTyped } from '../documents/print-workbook';
import { linkedPiecesText } from './budget';
import { lineAlertText } from './budget-transfers';
import { budgetPlannedDate, elsewhereText, paidOverrunAlertKind, plannedSplitSignal } from './budget-outlook';
import { BUDGET_OVERRUN_END_LABEL, BUDGET_OVERRUN_GESTURE_LABEL, BUDGET_OVERRUN_LOOSE, overrunActor, overrunDay, overrunGestureLabel, overrunPresentText, overrunStepText, type BudgetOverrunEpisode, type BudgetOverrunSection } from './budget-overruns';
import { riskLevelText } from '../risks/register';
import { formatMoney, roundAmount } from './format';

/** Valeur absente écrite dans le document (jamais 0 ni une case vide qui se lirait comme une valeur). */
export const BUDGET_EXPORT_NO_VALUE = '—';

/** D-571 : prise en compte d'un virement, mêmes mots à l'écran et dans l'export. */
export const BUDGET_TRANSFER_STATUS_LABELS: Record<BudgetTransferStatus, string> = { pending: 'À valider', counted: 'Compté', refused: 'Refusé', invalid: 'Non compté' };

/** Raison écrite d'un montant que la méthode ne suit pas (jamais une colonne cachée ni 0 : D-269). */
export const BUDGET_NOT_TRACKED = 'Non suivi par la méthode';
/** Sous-étape 4c-3 : colonnes des pièces d'achat liées du tableau « Lignes » (présentes seulement si une ligne en porte). */
export const LINKED_PIECES_COLUMNS = ['Pièces d’achat', 'Écart avec les pièces'];

/**
 * Colonnes de prévision montrées, choisies une seule fois pour les tableaux par année et par nature (`key`) et pour les
 * lignes (`lineKey`). Reste à commander et reste à payer toujours montrés (D-269 : « — » quand aucun type ne les suit) ;
 * l'écart au coût final estimé, seulement si un type suit le prévu.
 */
export function outlookColumns(summary: BudgetSummary) {
  const t = summary.outlook?.totals;
  if (!t) return [];
  return [
    { key: 'forecast' as const, lineKey: 'forecast' as const, label: 'Coût final estimé', shown: true },
    { key: 'toCommit' as const, lineKey: 'toCommit' as const, label: 'Reste à commander', shown: true },
    { key: 'toPay' as const, lineKey: 'toPay' as const, label: 'Reste à payer', shown: true },
    { key: 'variance' as const, lineKey: 'forecastVariance' as const, label: 'Écart au coût final estimé', shown: t.variance !== null },
  ].filter((c) => c.shown);
}

/**
 * Montants des lignes (prévu, commandé, payé) : toujours les trois, avec la prévision (D-269 : payé, commandé et reste à
 * commander toujours montrés) ; `available` faux : « — », non suivi par la méthode. Sans prévision : ceux que la méthode suit.
 */
export function lineMeasures(summary: BudgetSummary) {
  return summary.outlook ? summary.measures : summary.measures.filter((m) => m.available);
}

const SOURCE_LABEL: Record<NonNullable<BudgetLine['estimateSource']>, string> = {
  entered: 'Valeur saisie',
  committed: 'Commandé',
  quote: 'Devis',
  planned: 'Prévu',
  actual: 'Payé',
};

/** Origine du coût final estimé d'une ligne ; « valeur saisie relevée au payé » quand le payé l'a relevée (D-270, réponse 10). */
export function estimateSourceLabel(l: BudgetLine): string | null {
  if (l.forecastRaised) return 'Valeur saisie relevée au payé';
  if (l.estimateSource === 'committed' && l.credited) return 'Commandé moins avoirs';
  return l.estimateSource ? SOURCE_LABEL[l.estimateSource] : null;
}

/**
 * État du dépassement du payé au-delà du commandé d'une ligne (montré à côté, jamais compté ; D-271) : « Dépassement à
 * expliquer (N) » (cause obligatoire) ou « Dépassement de N » (facultative) tant qu'il n'est pas traité, suivi de « revenu :
 * traité pour M » s'il a grandi depuis le geste, ou de « nouveau : le précédent, traité pour M, a disparu ; sa trace reste dans
 * l'historique de la ligne » après la marque « dépassement disparu » (relance 2) ; sinon « Dépassement expliqué » ou
 * « Dépassement vu ». N = dépassement calculé.
 */
export function paidOverrunLabel(l: BudgetLine, money: (n: number) => string): string | null {
  const o = l.paidOverrun;
  if (!o) return null;
  const kind = paidOverrunAlertKind(o);
  if (kind) {
    const head = kind === 'paid_overrun' ? `Dépassement à expliquer (${money(o.computed)})` : `Dépassement de ${money(o.computed)}`;
    if (o.lapsed && o.treatedFor !== null) return `${head} — nouveau : le précédent, traité pour ${money(o.treatedFor)}, a disparu ; sa trace reste dans l’historique de la ligne`;
    return o.returned && o.treatedFor !== null ? `${head} — revenu : traité pour ${money(o.treatedFor)}` : head;
  }
  return o.causeSource === 'tool' ? 'Dépassement expliqué' : 'Dépassement vu';
}

/** Origine du coût du dépassement (colonne texte de l'export, info de l'écran). */
export const PAID_OVERRUN_COST_SOURCE: Record<NonNullable<BudgetLine['paidOverrun']>['costSource'], string> = {
  tool: 'Saisi dans l’outil',
  method: 'Ancien champ',
  computed: 'Calculé',
};

/** Info-bulle d'une cause lue dans l'ancien champ de la méthode (D-271, réponse 8). */
export const PAID_OVERRUN_OLD_CAUSE_HINT = 'cause d’un ancien champ, à confirmer dans l’outil';

/**
 * Libellé d'une alerte de dépassement du payé, par `kind` (jamais par le texte) : « Dépassement à expliquer » (cause
 * obligatoire), « Dépassement du commandé » (facultative) ; `null` pour toute autre alerte. Partagé avec l'export du tableau de bord.
 */
export function paidOverrunAlertLabel(kind: BudgetAlert['kind']): string | null {
  return kind === 'paid_overrun' ? 'Dépassement à expliquer' : kind === 'paid_overrun_optional' ? 'Dépassement du commandé' : null;
}

/** Libellé du niveau d'une alerte du budget dans l'export ; dépassement du payé reconnu par `kind`, jamais par le texte. */
export function budgetAlertLabel(a: BudgetAlert): string {
  return paidOverrunAlertLabel(a.kind) ?? (a.level === 'danger' ? 'Dépassement' : 'Attention');
}

/** La colonne « Année » (écran) ou « Date » (export) des lignes n'a de sens que si une ligne porte une date. */
export function hasLineDates(summary: BudgetSummary): boolean {
  return !!summary.outlook && summary.lines.some((l) => budgetPlannedDate(l) !== null);
}

export interface BudgetExportInput {
  summary: BudgetSummary;
  /** Registres des risques lus (un par type de risque) ; absent : non demandés. */
  risks?: RiskRegister[] | undefined;
  projectName: string;
  projectCode: string | null;
  /** Date de situation (AAAA-MM-JJ), écrite en tête. */
  today: string;
  /** Mention de production (« Produit par Project OS le … »). */
  footer: string;
  /** Méthode du projet : type des champs de traitement des risques (date, nombre) ; absente, le traitement reste du texte. */
  method?: MethodDefinition | undefined;
  /**
   * Dépassements passés et présents des lignes de `summary` (`budgetOverrunSection`) ; sans historique, l’état présent et la phrase.
   * Absent : aucun tableau.
   */
  overruns?: BudgetOverrunSection | undefined;
}

export interface BudgetExportDocument {
  doc: PrintDocument;
  /** Valeurs typées des cellules, même forme que `doc.tables` (option du classeur). */
  typed: PrintWorkbookTyped;
}

/** Cellule : texte du document et valeur typée (ou `null` : le texte reste du texte). */
type Cell = { text: string; typed: PrintWorkbookCell | null };
const text = (v: string | number | null | undefined): Cell => ({ text: v === null || v === undefined || v === '' ? BUDGET_EXPORT_NO_VALUE : String(v), typed: null });

/** Tableau en construction : texte et valeurs typées ensemble (jamais deux listes qui divergent). */
interface Block {
  heading: string;
  columns: string[];
  rows: Cell[][];
  /** Rangs des colonnes qui n'apprennent rien : écrites dans le classeur, pas dans le PDF. */
  skip?: number[];
}

/** Nombre (nombre de lignes, année, criticité) : texte du document, nombre dans le classeur ; absent : « — » en texte. */
const numeric = (v: number | null | undefined): Cell => (v === null || v === undefined || !Number.isFinite(v) ? text(null) : { text: String(v), typed: { kind: 'number', value: v } });

/**
 * Valeur de traitement d'un risque (texte de `displayValue`) typée selon son champ : date (`JJ/MM/AAAA`, forme écrite par
 * `displayValue` pour un champ `date`) en date, nombre en nombre ; tout autre champ, ou texte qui ne se relit pas : texte.
 */
function treatmentCell(type: string | undefined, value: string | undefined): Cell {
  if (value === undefined || value === '') return text(null);
  if (type === 'date') {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    if (m) return { text: value, typed: { kind: 'date', value: `${m[3]}-${m[2]}-${m[1]}` } };
  }
  // Écrit à la française par `displayValue` (« 12,5 »).
  const n = type === 'number' ? parseNumber(value) : null;
  if (n?.ok) return { text: value, typed: { kind: 'number', value: n.value } };
  return text(value);
}

const counted = (heading: string, n: number) => `${heading} (${n})`;

/** Colonnes du tableau « Dépassements » (étape 4d) : une ligne par geste, une ligne pour un dépassement sans geste. */
export const OVERRUN_HISTORY_COLUMNS = ['Réf.', 'Objet', 'Apparu le', 'Payé à l’apparition', 'Commandé à l’apparition', 'Dépassement le plus haut', 'Geste', 'Cause', 'Coût du dépassement', 'Somme gardée', 'Geste par', 'Geste le', 'Disparu le', 'Raison'];

/**
 * « Disparu le » et « Raison » d'un dépassement : clos, la date de la fin et sa raison ; sinon, pour une étape « disparu puis
 * revenu aux montants du geste », la date de la pose de la marque et « revenu aux montants du geste le JJ/MM/AAAA » (le
 * dépassement reste le même) ; les autres étapes et l'état présent suivent dans « Raison ».
 */
export function overrunEndCells(ep: BudgetOverrunEpisode, presentLabel: string | null): { goneAt: string | null; reason: string } {
  const fr = (at: string | null) => formatDateFr(overrunDay(at)) || 'date non connue';
  const steps = ep.steps.map((s) => (s.kind === 'gone_returned' && s.to !== null ? `revenu aux montants du geste le ${fr(s.to)}` : overrunStepText(s)));
  if (ep.endedAt !== null) return { goneAt: ep.endedAt, reason: [...steps, BUDGET_OVERRUN_END_LABEL[ep.endReason ?? 'mark']].join(' ; ') };
  const back = [...ep.steps].reverse().find((s) => s.kind === 'gone_returned' || s.kind === 'mark_removed');
  return { goneAt: back?.from ?? null, reason: [...steps, ...(ep.present ? [overrunPresentText(presentLabel)] : [])].join(' ; ') };
}

/** Colonnes du dépassement du payé dans le tableau des lignes (D-271). */
const OVERRUN_COLUMNS = ['Dépassement du commandé', 'Cause du dépassement', 'Coût du dépassement', 'Origine du coût du dépassement', 'Dépassement vu'];

export function budgetExportDocument(input: BudgetExportInput): BudgetExportDocument {
  const s = input.summary;
  const currency = s.currency;
  const money = (v: number | null | undefined): Cell =>
    v === null || v === undefined || !Number.isFinite(v) ? text(null) : { text: `${formatMoney(v)} ${currency}`, typed: { kind: 'amount', value: roundAmount(v) } };
  const day = (v: string | null | undefined): Cell => {
    const fr = formatDateFr(v);
    return fr ? { text: fr, typed: { kind: 'date', value: v! } } : text(null);
  };

  const blocks: Block[] = [];
  if (!s.configured) {
    blocks.push({ heading: 'Budget', columns: ['Message'], rows: [[text(s.explanations[0]?.text ?? 'Le budget n’est pas configuré pour ce projet.')]] });
  } else {
    const measures = s.measures.filter((m) => m.available);
    const explanation = (key: string) => s.explanations.find((e) => e.key === key);

    // Chiffres du budget : les mêmes que les chiffres de l'onglet (totaux, écarts expliqués, enveloppe).
    const figures: Cell[][] = measures.map((m) => [text(`Total ${m.label.toLowerCase()}`), money(s.totals[m.key]), text(explanation(m.key)?.text)]);
    for (const m of ['committed', 'actual'] as const) {
      const e = explanation(`variance_${m}`);
      if (e) figures.push([text(e.label), money(s.variances[m]), text(e.text)]);
    }
    if (s.outlook) {
      for (const m of s.measures.filter((x) => !x.available)) figures.push([text(`Total ${m.label.toLowerCase()}`), text(null), text(`${BUDGET_NOT_TRACKED} : aucun type de ligne ne désigne ce montant.`)]);
    }
    if (s.reserve) {
      figures.push([text('Réserve pour imprévus'), money(s.reserve.planned), text('Prévu des lignes de réserve, virements compris.')]);
      figures.push([text('Réserve restante'), money(s.reserve.remaining), text('Ce qui n’est ni commandé ni payé sur ces lignes.')]);
    }
    if (s.envelope) figures.push([text(s.envelope.label), money(s.envelope.value), text(explanation('envelope')?.text)]);
    blocks.push({ heading: 'Chiffres du budget', columns: ['Mesure', 'Montant', 'Explication'], rows: figures });

    const o = s.outlook;
    const cols = outlookColumns(s);
    if (o) {
      const oExplain = (key: string) => o.explanations.find((e) => e.key === key)?.text;
      const keyOf: Record<string, string> = { forecast: 'forecast', toCommit: 'to_commit', toPay: 'to_pay', variance: 'forecast_variance' };
      blocks.push({
        heading: 'Prévision',
        columns: ['Mesure', 'Montant', 'Explication'],
        rows: cols.map((c) => [text(c.label), money(o.totals[c.key]), text(oExplain(keyOf[c.key]!))]),
      });
    }

    // Étape 3 : coût des ressources, totaux seulement ; hors de
    // l'état « montré », la phrase et « — », jamais un montant ; réalisé valorisé sans montant tant qu'il n'est pas relié.
    const res = o?.resources;
    if (res) {
      const rExplain = (key: string) => res.explanations.find((e) => e.key === key)?.text;
      blocks.push({
        heading: 'Coût des ressources',
        columns: ['Mesure', 'Montant', 'Explication'],
        rows: [
          ...(res.status === 'shown'
            ? [
                [text('Coût prévu des ressources'), money(res.total?.cost), text(rExplain('resources_cost'))],
                [text('Coût restant des ressources'), money(res.remaining?.cost), text(rExplain('resources_remaining'))],
                [text('Budget complet (lignes + ressources)'), money(res.complete), text(rExplain('budget_complete'))],
                // Sous-étape 4b : alerte du budget complet, écrite ici seulement (elle se calcule avec les taux : jamais au bloc « Alertes »).
                ...(res.alerts ?? []).map((a) => [text('Alerte du budget complet'), text(null), text(a.message)]),
              ]
            : [[text('Coût des ressources'), text(null), text(`${res.message} ${rExplain('resources_cost') ?? ''}`.trim())]]),
          [text('Coût des temps passés'), money(res.valuedActual.value), text(rExplain('valued_actual') ?? res.valuedActual.message)],
        ],
      });
    }

    const alerts: Cell[][] = [
      ...s.alerts.map((a) => [text(budgetAlertLabel(a)), text(a.message)]),
      ...(o?.alerts ?? []).map((a) => [text(a.level === 'danger' ? 'Prévision : dépassement' : 'Prévision : attention'), text(a.message)]),
    ];
    blocks.push({ heading: counted('Alertes', alerts.length), columns: ['Niveau', 'Message'], rows: alerts });

    // Année : clé d'un groupe d'année (`String(année)`) écrite en nombre entier ; « Sans année » reste du texte.
    const outlookGroup = (heading: string, header: string, groups: BudgetOutlookGroup[], years = false): Block => {
      const away = groups.map((g) => measures.flatMap((m) => {
          const t = elsewhereText(g, m.key, (n) => `${formatMoney(n)} ${currency}`);
          return t ? [`${m.label} : ${t}`] : [];
        }).join(' ; '));
      const told = away.some((t) => t !== '');
      return {
        heading,
        columns: [header, 'Lignes', ...measures.map((m) => m.label), ...cols.map((c) => c.label), ...(told ? ['Lignes d’une autre année'] : [])],
        rows: groups.map((g, i) => [
          years && /^\d+$/.test(g.key) ? numeric(Number(g.key)) : text(g.label),
          numeric(g.count),
          ...measures.map((m) => money(g.totals[m.key as keyof BudgetAmounts])),
          ...cols.map((c) => money(g[c.key])),
          ...(told ? [text(away[i] || null)] : []),
        ]),
      };
    };
    if (o) {
      blocks.push(outlookGroup('Par année', 'Année', o.byYear, true));
      if (o.natureConfigured) blocks.push(outlookGroup('Par nature', 'Nature', o.byNature));
    }

    const group = (heading: string, header: string, groups: BudgetGroup[]): Block => ({
      heading,
      columns: [header, 'Lignes', ...measures.map((m) => m.label), 'Alerte'],
      rows: groups.map((g) => [text(g.label), numeric(g.count), ...measures.map((m) => money(g.totals[m.key as keyof BudgetAmounts])), text(g.overrun ? 'Dépassement' : null)]),
    });
    if (s.byCategory.length > 0) blocks.push(group('Par catégorie', 'Catégorie', s.byCategory));
    blocks.push(group('Par statut', 'Statut', s.byState));

    const showDate = hasLineDates(s);
    // Sous-étape 4c-2 : « Fin de la ligne » seulement si une ligne en porte une ; signal de la répartition dans « Alerte » (mêmes mots qu'à l'écran).
    // D-571 : sans cette colonne, « Date » 2026 à côté d'« Année » 2027 se lirait comme une erreur.
    const showPayDate = s.lines.some((l) => l.plannedDate);
    const showEnd = showDate && s.lines.some((l) => l.endDate != null);
    const natures = !!o?.natureConfigured;
    const lineCols = lineMeasures(s);
    const plain = (n: number) => `${formatMoney(n)} ${currency}`;
    // Sous-étape 4c-3 (D-274) : pièces d'achat liées, seulement si une ligne rendue en porte ; mêmes mots qu'à l'écran, jamais une alerte.
    const showPieces = s.lines.some((l) => l.linked);
    // Relance 1 de 4a (D-271, m1, m7) : état, cause, coût (cellule montant), origine du coût et « vu » ; « — » sur une ligne annulée.
    const overrunCells = (l: BudgetLine): Cell[] => {
      const p = l.excluded ? null : l.paidOverrun;
      if (!p) return OVERRUN_COLUMNS.map(() => text(null));
      return [text(paidOverrunLabel(l, plain)), text(p.causeText), money(p.cost), text(PAID_OVERRUN_COST_SOURCE[p.costSource]), text(p.seen ? 'Oui' : null)];
    };
    const lineBlock: Block = {
      heading: counted('Lignes', s.lines.length),
      columns: ['Réf.', 'Objet', 'Type', 'Statut', 'Catégorie', ...(showDate ? ['Date', ...(showPayDate ? ['Paiement prévu le'] : []), 'Année'] : []), ...(showEnd ? ['Fin de la ligne'] : []), ...(natures ? ['Nature'] : []), ...lineCols.map((m) => m.label), ...cols.map((c) => c.label), ...(o ? ['Origine du coût final estimé', ...OVERRUN_COLUMNS] : []), 'Alerte', ...(showPieces ? LINKED_PIECES_COLUMNS : [])],
      rows: s.lines.map((l) => [
        text(l.ref),
        text(l.title),
        text(l.typeLabel),
        text(l.stateLabel),
        text(l.budgetCategoryLabel),
        ...(showDate ? [day(l.date), ...(showPayDate ? [day(l.plannedDate)] : []), numeric(l.year)] : []),
        ...(showEnd ? [day(l.endDate ?? null)] : []),
        ...(natures ? [text(l.natureLabel)] : []),
        ...lineCols.map((m) => money(l[m.key])),
        ...cols.map((c) => money(l[c.lineKey])),
        ...(o ? [text(estimateSourceLabel(l)), ...overrunCells(l)] : []),
        text(
          l.excluded
            ? 'Exclue des totaux (annulée)'
            : [plannedSplitSignal(l, plain), lineAlertText(l)].filter((x) => x !== null).join(' ; ') || null,
        ),
        ...(showPieces ? [text(linkedPiecesText(l, plain)?.explanation ?? null), text(linkedPiecesText(l, plain)?.gap ?? null)] : []),
      ]),
    };
    // Une vingtaine de colonnes sur une page : au PDF, ni colonne vide pour toutes les lignes, ni « Type » s'il n'y en a qu'un. Les montants
    // restent, même vides (D-269).
    const amounts = new Set([...lineCols, ...cols].map((c) => c.label));
    lineBlock.skip = lineBlock.columns.flatMap((c, i) => (!amounts.has(c) && lineBlock.rows.every((r) => r[i]!.text === BUDGET_EXPORT_NO_VALUE)) || (c === 'Type' && s.types.length === 1) ? [i] : []);
    blocks.push(lineBlock);

    // D-571 : virements entre lignes ; le prévu des lignes ci-dessus les compte déjà.
    const moves = s.transfers?.rows ?? [];
    if (moves.length > 0) {
      const lineText = (l: { ref: string; title: string } | null) => text(l ? `${l.ref} ${l.title}` : 'Ligne absente');
      blocks.push({
        heading: counted('Virements entre lignes', moves.length),
        columns: ['Réf.', 'Motif', 'Montant', 'De', 'Vers', 'Prise en compte', 'Remarque'],
        rows: moves.map((t) => [text(t.ref), text(t.title), money(t.amount), lineText(t.from), lineText(t.to), text(BUDGET_TRANSFER_STATUS_LABELS[t.status]), text(t.status === 'refused' ? null : t.issue)]),
      });
      const moved = s.lines.filter((l) => l.transferred);
      if (moved.length > 0)
        blocks.push({
          heading: 'Prévu avant et après virements',
          columns: ['Réf.', 'Objet', 'Prévu au départ', 'Virements', 'Prévu actuel'],
          rows: moved.map((l) => [text(l.ref), text(l.title), money(l.initialPlanned ?? 0), money(l.transferred), money(l.planned)]),
        });
    }

    // Étape 4d (D-271, réponse 14) : dépassements passés et présents des lignes lues ; sans historique, l'état présent et la phrase.
    const ov = input.overruns;
    if (ov) {
      const lineOf = new Map(s.lines.map((l) => [l.id, l]));
      const at = (v: string | null): Cell => day(overrunDay(v));
      const rows: Cell[][] = [];
      const said = new Set<string>();
      const none = (n: number): Cell[] => Array.from({ length: n }, () => text(null));
      /** Gestes sans dépassement (m3) d'une ligne du budget, après ses dépassements. */
      const closeLine = (lineId: string | null) => {
        for (const x of lineId === null ? ov.loose : ov.loose.filter((y) => y.lineId === lineId)) {
          if (!lineOf.has(x.lineId) || said.has(x.lineId)) continue;
          said.add(x.lineId);
          for (const g of x.gestures) rows.push([text(x.ref), text(x.title), ...none(4), text(overrunGestureLabel(g)), text(g.cause), money(g.cost), money(g.treatedFor), text(overrunActor(g.by)), at(g.at), text(null), text(BUDGET_OVERRUN_LOOSE)]);
        }
      };
      let last: string | null = null;
      for (const ep of ov.episodes) {
        const l = lineOf.get(ep.lineId);
        if (!l) continue;
        if (last !== null && last !== ep.lineId) closeLine(last);
        last = ep.lineId;
        const end = overrunEndCells(ep, ep.present ? paidOverrunLabel(l, plain) : null);
        const tail = [at(end.goneAt), text(end.reason)];
        if (!ep.historyRead) {
          // État présent seulement : cause, coût saisi, « vu » et somme gardée de la ligne lue ; ni date ni auteur.
          const p = l.paidOverrun!;
          const gesture = p.causeSource === 'tool' ? BUDGET_OVERRUN_GESTURE_LABEL.cause : p.seen ? BUDGET_OVERRUN_GESTURE_LABEL.seen : null;
          rows.push([text(ep.ref), text(ep.title), text(null), text(null), text(null), text(null), text(gesture), text(p.causeText), p.entered ? money(p.cost) : text(null), p.lapsed ? text(null) : money(p.treatedFor), text(null), text(null), ...tail]);
          continue;
        }
        const head = [text(ep.ref), text(ep.title), at(ep.appearedAt), money(ep.paidAtAppearance), money(ep.committedAtAppearance), money(ep.highest)];
        if (ep.gestures.length === 0) rows.push([...head, text(null), text(null), text(null), text(null), text(null), text(null), ...tail]);
        for (const g of ep.gestures) rows.push([...head, text(overrunGestureLabel(g)), text(g.cause), money(g.cost), money(g.treatedFor), text(overrunActor(g.by)), at(g.at), ...tail]);
      }
      if (last !== null) closeLine(last);
      closeLine(null);
      blocks.push({ heading: counted('Payé au-delà du commandé', ov.episodes.filter((e) => lineOf.has(e.lineId)).length), columns: OVERRUN_HISTORY_COLUMNS, rows });
      if (ov.notice) blocks.push({ heading: 'Payé au-delà du commandé — historique', columns: ['Message'], rows: [[text(ov.notice)]] });
    }

    const shownKeys = new Set([...measures.map((m) => m.key as string), 'variance_committed', 'variance_actual']);
    const explanations = [...s.explanations.filter((e) => !shownKeys.has(e.key)), ...(o?.explanations ?? [])];
    blocks.push({ heading: 'Comment ces résultats sont calculés', columns: ['Calcul', 'Explication'], rows: explanations.map((e) => [text(e.label), text(e.text)]) });
  }

  for (const r of input.risks ?? []) {
    const typeLabel = r.types.find((t) => t.typeKey === r.typeKey)?.label ?? 'Risques';
    const fields = input.method && r.typeKey ? (findType(input.method, r.typeKey)?.fields ?? []) : [];
    const fieldType = (key: string) => fields.find((f) => f.key === key)?.type;
    if (!r.configured) {
      blocks.push({ heading: 'Risques', columns: ['Message'], rows: [[text(r.explanations[0] ?? 'Les risques ne sont pas configurés pour ce projet.')]] });
      continue;
    }
    blocks.push({
      heading: counted(`Risques — ${typeLabel}`, r.rows.length),
      columns: ['Réf.', 'Titre', 'Niveau', r.scoreLabel, r.ownerLabel ?? 'Responsable', 'Statut', ...r.treatmentColumns.map((c) => c.label)],
      rows: r.rows.map((row) => [
        text(row.ref),
        text(row.title),
        text(riskLevelText(row)),
        numeric(row.score),
        text(row.owner),
        text(row.stateLabel),
        ...r.treatmentColumns.map((c) => treatmentCell(fieldType(c.key), row.treatment.find((t) => t.key === c.key)?.value)),
      ]),
    });
  }

  const tables: PrintTable[] = blocks.map((b) => ({ heading: b.heading, columns: b.columns, rows: b.rows.map((r) => r.map((c) => c.text)), ...(b.skip?.length ? { skip: b.skip } : {}) }));
  const doc: PrintDocument = {
    title: `Budget — ${input.projectCode ? `${input.projectCode} — ` : ''}${input.projectName}`,
    subtitle: `Situation au ${formatDateFr(input.today) || input.today}`,
    tables,
    footer: input.footer,
    orientation: 'landscape',
  };
  return { doc, typed: { currency, tables: blocks.map((b) => b.rows.map((r) => r.map((c) => c.typed))) } };
}
