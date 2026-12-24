/**
 * Registre unique des décisions (audit du 2026-12-11, constat FUN-07, story US-032 ; UC-17, UC-20, UC-27, UC-35 en lien) —
 * responsable : chantier REGISTRE-DECISIONS (D-317).
 *
 * Les décisions vivaient en quatre lieux sans vue commune : les éléments de trait `decision` (dont ceux nés d'une proposition de
 * réunion validée, liés à la réunion par `decided_in`), les décisions de jalon et de point de validation (`milestone_decisions`, en
 * ajout seul), les visas de document (`doc_review_reviewers`). Le registre ne recopie rien et n'a aucune table : chaque module
 * qui garde des décisions les **lit** et les rend sous la forme commune `DecisionEntry` (crochet `readDecisions` du module
 * backend) ; le registre les réunit, les trie et les filtre. Les enregistrements restent chez leur module, immuables là où ils
 * l'étaient. Une source future (arbitrage de portefeuille, suite donnée à une demande) s'ajoute par son propre crochet.
 *
 * Calcul pur : aucune horloge, aucun accès disque.
 */
import type { Item, Link, MilestoneDecision, MilestoneDecisionKind, ProjectStatus, Timestamp } from '../contracts/entities';
import type { MethodDefinition, StateCategory, ViewDef } from '../contracts/method';
import { displayValue } from '../domain/fields';
import { findState, findType, findWorkflow, roleDate, roleField, roleValue } from '../domain/method-model';
import { dayOfInstant } from '../domain/obligations';
import { decisionPlace } from '../quality/reserve-follow';
import { DECIDED_IN, computeDecisions, resolveRaidConfig } from '../raid';
import { decisionAlert, decisionFollowUps, type DecisionAlert, type DecisionFollowUp } from './follow-up';
import { VISA_LABELS, type VisaVerdict } from '../doc-reviews';

export * from './follow-up';

/**
 * Issue d'une décision, commune à toutes les sources (filtre du registre). Le libellé exact de la source (état de la méthode,
 * « Validé avec réserves », « Défavorable »…) est dans `DecisionEntry.outcomeLabel`.
 */
export const DECISION_OUTCOMES = ['pending', 'taken', 'reserves', 'refused', 'exception', 'abandoned'] as const;
export type DecisionOutcome = (typeof DECISION_OUTCOMES)[number];

/** Libellés des issues, en toutes lettres (filtre et pastille). */
export const DECISION_OUTCOME_LABELS: Readonly<Record<DecisionOutcome, string>> = {
  pending: 'À prendre',
  taken: 'Prise ou accordée',
  reserves: 'Accordée avec réserves',
  refused: 'Refusée ou défavorable',
  exception: 'Passage par exception',
  abandoned: 'Abandonnée',
};

/** Sources connues du registre (une source future ajoute sa clé et son libellé dans ses lignes). */
export const DECISION_SOURCE_ITEM = 'item';
export const DECISION_SOURCE_MILESTONE = 'milestone';
export const DECISION_SOURCE_VISA = 'visa';
/** Réouverture d'un projet clôturé (audit du 2026-12-16, FUN-N30) : motif et auteur, lus dans l'historique du projet. */
export const DECISION_SOURCE_REOPENING = 'reopening';
/** Portefeuille (D-320) : arbitrage enregistré, suite donnée à une demande. */
export const DECISION_SOURCE_ARBITRATION = 'arbitrage';
export const DECISION_SOURCE_REQUEST = 'demande';

/**
 * Où ouvrir une décision depuis le registre : la fiche d'un élément, un onglet de son projet (le premier de `projectIds`) —
 * « Étapes et jalons » (`phases`) pour un jalon ou un point, « Fiche projet » (`sheet`) pour la clôture —, ou une rubrique de
 * l'espace (`section` : clé de la rubrique du menu). `anchor` : repère de la ligne à montrer à l'arrivée (D-332) — l'écran
 * d'arrivée s'y place, la met en évidence, ou ouvre la fiche qu'il désigne (demande) ; `null` : l'écran s'ouvre en tête.
 */
export type DecisionTarget =
  | { kind: 'item'; itemId: string }
  | { kind: 'tab'; tab: 'phases' | 'sheet'; anchor: string | null }
  | { kind: 'section'; section: string; anchor: string | null };

/** Repère d'un arbitrage de portefeuille dans l'onglet « Arbitrages » de la rubrique « Portefeuille » (D-320, D-332). */
export const arbitrationDecisionAnchor = (arbitrationId: string): string => `arbitrage:${arbitrationId}`;
/** Vrai pour le repère d'un arbitrage. */
export const isArbitrationAnchor = (anchor: string | null): boolean => !!anchor && anchor.startsWith('arbitrage:');

/** Repère d'une décision de jalon, de point ou de clôture dans l'historique des décisions (`DecisionHistory`). */
export const milestoneDecisionAnchor = (decisionId: string): string => `${DECISION_SOURCE_MILESTONE}:${decisionId}`;

/** Réunion (ou instance : comité de pilotage, comité de projet…) où la décision a été prise. */
export interface DecisionMeeting {
  id: string;
  ref: string;
  title: string;
}

/** Une ligne du registre. */
export interface DecisionEntry {
  /** Clé unique dans le registre : `<source>:<identifiant>`. */
  key: string;
  /** Clé de la source (`item`, `milestone`, `visa`, ou celle d'un module qui en ajoute une). */
  source: string;
  /** Nom de la source en toutes lettres (« Décision », « Jalon », « Visa de document »…). */
  sourceLabel: string;
  /** Projets concernés : un seul en général ; aucun ou plusieurs pour une décision de portefeuille. */
  projectIds: string[];
  /** Jour de la décision (AAAA-MM-JJ) ; `null` : pas encore datée (décision à prendre, ou date non saisie). */
  date: string | null;
  /** Horodatage d'enregistrement (tri à jour égal) ; `null` s'il n'est pas connu. */
  at: Timestamp | null;
  /** Référence de l'élément concerné (D-12, DOC-3…) ; `null` sans élément. */
  ref: string | null;
  title: string;
  outcome: DecisionOutcome;
  /** Issue dans les mots de la source. */
  outcomeLabel: string;
  /** Qui a décidé (décideur, personne qui a prononcé le jalon, relecteur) ; `null` s'il n'est pas dit. */
  decidedBy: string | null;
  /** Pourquoi, motif ou commentaire ; `null` s'il est vide. */
  reason: string | null;
  /** Réserves (jalon ou visa avec réserves) ; `null` sinon. */
  reserves: string | null;
  /** Réunions où la décision a été prise (lien `decided_in`) ; vide sinon. */
  meetings: DecisionMeeting[];
  target: DecisionTarget | null;
  /** D-572 : échéance, relecture, options, remplacement, actions ; absent quand il n'y a rien à en dire. */
  followUp?: DecisionFollowUp;
  /** Tous les projets cités sont clôturés ou archivés : ni comptée, ni en retard. */
  closed?: true;
}

/** Projet nommé dans le registre (vue de l'espace : colonne et filtre « Projet »). */
export interface DecisionProject {
  id: string;
  name: string;
  /** Code du projet, écrit devant les références dans le registre de tous les projets (RCD-19). */
  code?: string | null;
  /** Clôturé ou archivé ; absent : projet en cours. */
  status?: Exclude<ProjectStatus, 'active'>;
}

/** Réponse de `decisions.register`. */
export interface DecisionRegister {
  /** Projet demandé ; `null` : tout l'espace. */
  projectId: string | null;
  projects: DecisionProject[];
  /** Lignes triées par `sortDecisions`. */
  entries: DecisionEntry[];
}

const clean = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
};

/** Issue d'un élément décision d'après la catégorie de son état. */
export function itemOutcome(category: StateCategory | null): DecisionOutcome {
  if (category === 'done') return 'taken';
  if (category === 'cancelled') return 'abandoned';
  return 'pending';
}

/**
 * Éléments de trait `decision` d'un projet (copies partielles et éléments supprimés exclus), avec leur « pourquoi » (champ désigné
 * par `modules.raid.decisions`, sinon le rôle `description`) et les réunions où ils ont été pris (`decided_in`, posé par le module
 * Réunions quand une proposition de décision est validée). Même règle que la section « Décisions » de RAID (`computeDecisions`).
 */
export function itemDecisionEntries(def: MethodDefinition, projectId: string, items: readonly Item[], links: readonly Link[]): DecisionEntry[] {
  const raid = resolveRaidConfig(def).config;
  const rows = new Map(computeDecisions(def, raid, items, links.filter((l) => l.kind === DECIDED_IN)).rows.map((r) => [r.id, r]));
  const followUps = decisionFollowUps(def, raid, items, links);
  const out: DecisionEntry[] = [];
  for (const it of items) {
    const followUp = followUps.get(it.id);
    const row = rows.get(it.id);
    if (!row || it.projectId !== projectId) continue;
    const type = findType(def, it.typeKey);
    const state = findState(findWorkflow(def, it.typeKey), it.state);
    const who = roleValue(type, 'assignee', it.fields);
    const whoField = roleField(type, 'assignee');
    const description = roleField(type, 'description');
    // Champ du « pourquoi » vide (décision écrite avant ce réglage) : la description, comme avant, plutôt qu'une raison perdue.
    const reason = row.reason ?? (description ? clean(displayValue(description, it.fields[description.key])) : null);
    out.push({
      key: `${DECISION_SOURCE_ITEM}:${it.id}`,
      source: DECISION_SOURCE_ITEM,
      sourceLabel: type?.label ?? 'Décision',
      projectIds: [projectId],
      // Jour de la décision : sa date ; à défaut, pour une décision prise, le jour de la réunion où elle a été prise. Une échéance
      // (rôle `due`) n'est pas un jour de décision : jamais lue ici.
      date: roleDate(type, it.fields, 'date') ?? (state?.category === 'done' ? (row.meetings.map((m) => m.date).find((d) => d !== null) ?? null) : null),
      at: it.updatedAt,
      ref: it.ref,
      title: it.title,
      outcome: itemOutcome(state?.category ?? null),
      outcomeLabel: state?.label ?? 'Sans état',
      decidedBy: whoField && who !== undefined ? clean(displayValue(whoField, who as never)) : null,
      reason,
      reserves: null,
      meetings: row.meetings.map((m) => ({ id: m.meetingId, ref: m.ref, title: m.title })),
      target: { kind: 'item', itemId: it.id },
      ...(followUp ? { followUp } : {}),
    });
  }
  return out;
}

const MILESTONE_OUTCOMES: Readonly<Record<MilestoneDecisionKind, DecisionOutcome>> = {
  approved: 'taken',
  approved_with_reserves: 'reserves',
  rejected: 'refused',
  derogation: 'exception',
};

/** Libellés des décisions de jalon (mêmes mots que l'onglet « Étapes et jalons »). */
export const MILESTONE_DECISION_LABELS: Readonly<Record<MilestoneDecisionKind, string>> = {
  approved: 'Validé',
  approved_with_reserves: 'Validé avec réserves',
  rejected: 'Refusé',
  derogation: 'Passage par exception justifiée',
};

/** Décisions de jalon, de point de validation et de clôture d'un projet (enregistrements immuables du noyau). */
export function milestoneDecisionEntries(def: MethodDefinition, projectId: string, decisions: readonly MilestoneDecision[]): DecisionEntry[] {
  return decisions.map((d) => {
    const place = decisionPlace(def, d);
    return {
      key: `${DECISION_SOURCE_MILESTONE}:${d.id}`,
      source: DECISION_SOURCE_MILESTONE,
      sourceLabel: d.pointKey ? 'Point de validation' : d.phaseKey === null ? 'Clôture' : 'Jalon',
      projectIds: [projectId],
      date: dayOfInstant(d.decidedAt),
      at: d.decidedAt,
      ref: null,
      title: place.charAt(0).toUpperCase() + place.slice(1),
      outcome: MILESTONE_OUTCOMES[d.kind],
      outcomeLabel: MILESTONE_DECISION_LABELS[d.kind],
      decidedBy: clean(d.decidedBy),
      reason: clean(d.comment),
      reserves: clean(d.reserves),
      meetings: [],
      target: { kind: 'tab', tab: d.phaseKey === null ? 'sheet' : 'phases', anchor: milestoneDecisionAnchor(d.id) },
    };
  });
}

/** Réouverture d'un projet, telle que l'historique la garde (événement `reopened` du projet). */
export interface ReopeningFact {
  eventId: string;
  projectId: string;
  at: Timestamp;
  actorName: string;
  reason: string | null;
}

/**
 * Une réouverture comme ligne du registre (FUN-N30) : entre deux clôtures, le registre montre qu'une décision a rouvert le projet,
 * avec son motif. Ouverte depuis le registre : la « Fiche projet » (clôture et réouverture y sont tracées).
 */
export function reopeningDecisionEntry(f: ReopeningFact): DecisionEntry {
  return {
    key: `${DECISION_SOURCE_REOPENING}:${f.eventId}`,
    source: DECISION_SOURCE_REOPENING,
    sourceLabel: 'Réouverture',
    projectIds: [f.projectId],
    date: dayOfInstant(f.at),
    at: f.at,
    ref: null,
    title: 'Réouverture du projet',
    outcome: 'taken',
    outcomeLabel: 'Projet rouvert',
    decidedBy: clean(f.actorName),
    reason: clean(f.reason),
    reserves: null,
    meetings: [],
    target: { kind: 'tab', tab: 'sheet', anchor: null },
  };
}

const VISA_OUTCOMES: Readonly<Record<VisaVerdict, DecisionOutcome>> = {
  favorable: 'taken',
  favorable_with_reserves: 'reserves',
  unfavorable: 'refused',
};

/** Visa posé (ou reçu et inscrit) sur une version d'un document. */
export interface VisaFact {
  reviewerId: string;
  projectId: string;
  documentId: string;
  documentRef: string;
  documentTitle: string;
  version: number;
  reviewerName: string;
  verdict: VisaVerdict;
  reason: string | null;
  givenAt: Timestamp | null;
  /** Date déclarée d'un visa reçu (AAAA-MM-JJ), prioritaire sur la date d'inscription. */
  receivedOn: string | null;
}

/** Un visa de document comme ligne du registre (l'avis « avec réserves » garde son motif comme réserves). */
export function visaDecisionEntry(v: VisaFact): DecisionEntry {
  const reason = clean(v.reason);
  return {
    key: `${DECISION_SOURCE_VISA}:${v.reviewerId}`,
    source: DECISION_SOURCE_VISA,
    sourceLabel: 'Visa de document',
    projectIds: [v.projectId],
    date: v.receivedOn ?? dayOfInstant(v.givenAt),
    at: v.givenAt,
    ref: v.documentRef,
    title: `Visa de « ${v.documentTitle} » (version ${v.version})`,
    outcome: VISA_OUTCOMES[v.verdict],
    outcomeLabel: VISA_LABELS[v.verdict],
    decidedBy: clean(v.reviewerName),
    reason: v.verdict === 'favorable_with_reserves' ? null : reason,
    reserves: v.verdict === 'favorable_with_reserves' ? reason : null,
    meetings: [],
    target: { kind: 'item', itemId: v.documentId },
  };
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

/** Rang de tri : 0 décision à prendre sans date ou avec une date limite, 1 décision datée, 2 décision prise (ou close, ou d'un projet clos) sans date. */
const rank = (e: DecisionEntry): number => (e.outcome === 'pending' && !e.closed && e.followUp?.due ? 0 : e.date !== null ? 1 : e.outcome === 'pending' && !e.closed ? 0 : 2);

/**
 * Ordre du registre : d'abord les décisions à prendre sans date, puis les décisions datées de la plus récente à la plus ancienne
 * (jour, puis horodatage), enfin les décisions prises sans date ; à égalité, par référence puis par clé (ordre stable).
 */
export function sortDecisions(entries: readonly DecisionEntry[]): DecisionEntry[] {
  return [...entries].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    // D-572 : à prendre, la date limite la plus proche d'abord ; sans date limite, à la suite.
    const byDue = rank(a) === 0 ? (a.followUp?.due ?? '9999').localeCompare(b.followUp?.due ?? '9999') : 0;
    if (byDue !== 0) return byDue;
    const byDay = (b.date ?? '').localeCompare(a.date ?? '');
    if (byDay !== 0) return byDay;
    const byAt = (b.at ?? '').localeCompare(a.at ?? '');
    if (byAt !== 0) return byAt;
    return REF_ORDER.compare(a.ref ?? '', b.ref ?? '') || a.key.localeCompare(b.key);
  });
}

/** Filtre du registre ; un critère vide ne filtre pas. */
export interface DecisionFilter {
  /** Mots cherchés dans le titre, la référence, le pourquoi, les réserves, le décideur et les réunions (sans accents ni casse). */
  text?: string;
  sources?: readonly string[];
  outcomes?: readonly DecisionOutcome[];
  projectId?: string | null;
  /** Bornes de jour comprises (AAAA-MM-JJ) ; une décision sans date sort dès qu'une borne est posée. */
  from?: string | null;
  to?: string | null;
  /** Seulement les décisions prises en réunion. */
  inMeeting?: boolean;
  /** D-572 : seulement les décisions en retard, ou à relire, au jour `today`. */
  alert?: DecisionAlert['kind'] | null;
  today?: string;
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr');

export function filterDecisions(entries: readonly DecisionEntry[], f: DecisionFilter): DecisionEntry[] {
  const words = fold(f.text ?? '')
    .split(/\s+/)
    .filter((w) => w !== '');
  return entries.filter((e) => {
    if (f.sources?.length && !f.sources.includes(e.source)) return false;
    if (f.outcomes?.length && !f.outcomes.includes(e.outcome)) return false;
    if (f.projectId && !e.projectIds.includes(f.projectId)) return false;
    if (f.inMeeting && e.meetings.length === 0) return false;
    if (f.from && (e.date === null || e.date < f.from)) return false;
    if (f.to && (e.date === null || e.date > f.to)) return false;
    if (f.alert && f.today && decisionAlert(e, f.today)?.kind !== f.alert) return false;
    if (words.length) {
      const hay = fold([e.ref, e.title, e.reason, e.reserves, e.decidedBy, e.outcomeLabel, e.followUp?.options, e.followUp?.consequences, ...e.meetings.flatMap((m) => [m.ref, m.title])].filter(Boolean).join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/** Sources présentes dans des lignes (clé et libellé, dans l'ordre d'apparition) : choix du filtre « Source ». */
export function decisionSources(entries: readonly DecisionEntry[]): { key: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const e of entries) {
    const key = e.source;
    if (!seen.has(key)) seen.set(key, e.source === DECISION_SOURCE_ITEM ? 'Décisions' : e.source === DECISION_SOURCE_MILESTONE ? 'Jalons et points de validation' : e.sourceLabel);
  }
  return [...seen].map(([key, label]) => ({ key, label }));
}

/** Types de la méthode qui portent le trait `decision` : création d'une décision depuis le registre. */
export function decisionTypes(def: MethodDefinition): { key: string; label: string }[] {
  return def.objectTypes.filter((t) => t.traits.includes('decision')).map((t) => ({ key: t.key, label: t.label }));
}

/**
 * Vrai pour une vue de liste de la méthode qui ne montre que des types de trait `decision` : le registre la remplace (écran en
 * double, retiré de la barre d'onglets du projet quand l'onglet du registre est présent).
 */
export function isDecisionListView(def: MethodDefinition, view: ViewDef): boolean {
  return view.kind === 'list' && view.typeKeys.length > 0 && view.typeKeys.every((k) => !!findType(def, k)?.traits.includes('decision'));
}
