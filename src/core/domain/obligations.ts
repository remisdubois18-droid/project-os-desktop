/**
 * Documents attendus d'une méthode (SM-17, UC-20, UC-22 ; D-139 Q-FOURNI, ARB-I-09) : fonctions pures, sans React ni client d'API.
 * Les obligations se **calculent** depuis le modèle interprété et les éléments du projet ; rien n'en est stocké (ARB-R-05).
 */
import type { CheckResult, ExpectedObligationView, FieldValues, Item, LeftBehindDecision, LeftBehindItem, MilestoneDecisionKind, ProjectRoleAbsence } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import type { ConditionalRule, Deliverable, DeliverableEvidence, EvidenceLevel, ExpectedMeeting, MethodRuleCondition, PointState, ReservesRule, VisaTarget } from '../contracts/method-v2';
import { evaluateCondition } from './conditions';
import { formatDateFr, isIsoDate, toIsoDate } from './dates';
import { findState, findWorkflow } from './method-model';
import type { MethodModel, PointModel } from './method-reader';
import type { VisaStanding } from '../doc-reviews';
import { setCheckCoverage } from './phases';
import { absenceCovers, absenceOn, absencePeriodText, isAbsenceHolder } from './role-absence';

/** Où un document est contrôlé : un point de validation, la sortie de l'étape, la clôture, ou un simple rappel (étape sans point). */
export interface Checkpoint {
  kind: 'point' | 'exit' | 'closure' | 'reminder';
  phaseKey: string | null;
  /** Identifiant du point d'étape (`kind: 'point'`) ; sinon `null`. */
  pointId: string | null;
}

/** Ce que les règles de la méthode changent à une obligation (SM-22) ; absent quand aucune règle ne la vise. */
export interface ObligationRule {
  requiredBy: RuleCause[];
  optionalBy: RuleCause[];
  since: string | null;
  /** Née après coup : son point de contrôle d'origine était déjà décidé quand elle est devenue obligatoire (Q-RETROACTIF). */
  late: boolean;
  contradiction: boolean;
}

export interface DeliverableObligation {
  deliverable: Deliverable;
  required: boolean;
  checkpoint: Checkpoint;
  rule?: ObligationRule | undefined;
  /** Libellé de la catégorie, `null` sans catégorie. */
  categoryLabel: string | null;
}

export interface DeliverableStatus {
  obligation: DeliverableObligation;
  provided: boolean;
  /** Éléments qui portent ce document (tous états confondus, hors supprimés) et ceux qui le fournissent. */
  carrierIds: string[];
  providedIds: string[];
  /** Porteurs encore en cours : ni « Abandonné » ni « Annulé » (catégorie « annulé »). Sans eux, le document peut être recréé. */
  openCarrierIds: string[];
  /**
   * Preuve exigée au jalon (mandat D-288, L2.4) : niveau, ce qui manque sur l'élément examiné et la version qui fait preuve. Niveau
   * « déclaration simple » (membre absent) : `gaps` vide, `proof` nul, comme avant.
   */
  evidence: EvidenceStatus;
}

export const DELIVERABLES_CHECK_MESSAGE = 'Documents obligatoires fournis';

/** Où se contrôle un document (ARB-I-08, plan SM-17) : point cité, sinon sortie de l'étape, ou clôture si `phase` vaut `null`. */
function checkpointOf(model: MethodModel, d: { phase: string | null; point?: string | undefined }): Checkpoint {
  if (d.phase === null) return { kind: 'closure', phaseKey: null, pointId: null };
  const step = model.phases.find((p) => p.key === d.phase);
  if (!step) return { kind: 'reminder', phaseKey: d.phase, pointId: null };
  if (d.point !== undefined) {
    if (step.points.some((p) => p.id === d.point)) return { kind: 'point', phaseKey: step.key, pointId: d.point };
    if (step.exit?.id != null && step.exit.id === d.point) return { kind: 'exit', phaseKey: step.key, pointId: null };
  }
  // [P] Une étape sans sortie ni point n'a rien qui contrôle : simple rappel, jamais un refus.
  return step.exit || step.points.length > 0 ? { kind: 'exit', phaseKey: step.key, pointId: null } : { kind: 'reminder', phaseKey: step.key, pointId: null };
}

/** Documents attendus qui s'appliquent, avec leur point de contrôle. Une méthode du format 1 n'en a aucun. Les règles de la méthode (SM-22), si on les donne, ajoutent, retirent et changent l'obligation. */
export function deliverableObligations(model: MethodModel, rules?: RuleResolution): DeliverableObligation[] {
  const categories = new Map(model.deliverableCategories.map((c) => [c.id, c.label]));
  const out: DeliverableObligation[] = [];
  for (const d of model.deliverables) {
    const effective = effectiveObligation(model, rules, 'deliverable', d, d.obligation === 'required');
    if (!effective) continue;
    out.push({ deliverable: d, required: effective.required, checkpoint: effective.checkpoint, categoryLabel: (d.category && categories.get(d.category)) || null, ...(effective.rule ? { rule: effective.rule } : {}) });
  }
  return out;
}

/**
 * Un élément fournit un document quand il le porte et que son état est de catégorie « fait » (D-139 Q-FOURNI, ARB-I-09). « Abandonné »
 * et « Annulé » (catégorie « annulé »), un état en cours, l'absence d'état, un élément supprimé, la coche « Terminé » du Kanban et
 * l'archivage d'une carte ne comptent jamais : rien d'autre que l'état de l'élément n'est lu.
 */
export function providesDeliverable(def: MethodDefinition, deliverable: Deliverable, item: Item): boolean {
  return isCarrier(deliverable, item) && findState(findWorkflow(def, item.typeKey), item.state)?.category === 'done';
}
const isCarrier = (d: Deliverable, item: Item): boolean => !item.deletedAt && item.methodElement === d.id && item.typeKey === d.typeKey;

/**
 * État de chaque document attendu : un seul parcours des éléments, quel que soit le nombre de documents. `sources` (mandat D-288, L2.4) :
 * faits des pièces et des visas, lus seulement pour un document dont la méthode exige plus qu'une déclaration ; sans eux, un tel
 * document n'est jamais fourni (repli fermé : « pièce non vérifiable »).
 */
export function deliverableStatuses(
  model: MethodModel,
  items: readonly Item[],
  rules?: RuleResolution,
  obligations: readonly DeliverableObligation[] = deliverableObligations(model, rules),
  sources?: EvidenceSources,
): DeliverableStatus[] {
  const byDocument = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.methodElement || item.deletedAt) continue;
    const list = byDocument.get(item.methodElement);
    if (list) list.push(item);
    else byDocument.set(item.methodElement, [item]);
  }
  return obligations.map((obligation) => {
    const d = obligation.deliverable;
    const carriers = (byDocument.get(d.id) ?? []).filter((i) => isCarrier(d, i));
    const done = carriers.filter((i) => providesDeliverable(model.definition, d, i));
    const open = carriers.filter((i) => findState(findWorkflow(model.definition, i.typeKey), i.state)?.category !== 'cancelled');
    const level = evidenceOf(d).level;
    if (level === 'state') {
      return { obligation, provided: done.length > 0, carrierIds: carriers.map((i) => i.id), providedIds: done.map((i) => i.id), openCarrierIds: open.map((i) => i.id), evidence: { level, gaps: [], gapsWithoutFacts: [], proof: null } };
    }
    // Niveau plus exigeant : chaque porteur est jugé ; un seul qui remplit tout suffit. Sinon, ce qui manque est dit pour le porteur
    // le plus avancé (un porteur « fait », sinon un porteur en cours) ; aucun porteur : rien à dire de plus que « Créer ce document ».
    // Délégataires prévus du visa (mandat D-288, j4b ; D-297, lecture M1) : ceux du jalon qui contrôle ce document.
    const delegates = (roleKey: string) => visaDelegateRoles(model, obligation.checkpoint, roleKey);
    const verdicts = carriers.map((i) => ({ item: i, v: carrierEvidence(d, done.includes(i), sources?.documents.get(i.id), sources, delegates) }));
    const ok = verdicts.filter((x) => x.v.gaps.length === 0);
    const shown = ok[0] ?? verdicts.find((x) => done.includes(x.item)) ?? verdicts.find((x) => open.includes(x.item));
    const missing = ok.length === 0 && shown !== undefined;
    return {
      obligation,
      provided: ok.length > 0,
      carrierIds: carriers.map((i) => i.id),
      providedIds: ok.map((x) => x.item.id),
      openCarrierIds: open.map((i) => i.id),
      evidence: {
        level,
        gaps: missing ? shown.v.gaps : [],
        // Même porteur, jugé sans ses pièces ni ses visas : ce que dit l'écran à un compte qui ne les lit pas (relecture de j2, D-267).
        gapsWithoutFacts: missing ? carrierEvidence(d, done.includes(shown.item), undefined, sources).gaps : [],
        proof: ok[0] ? { itemId: ok[0].item.id, version: ok[0].v.version } : null,
        // Visa par délégation accepté (j4b) : une note, jamais un manque ; membre présent seulement s'il y en a une.
        ...(ok[0]?.v.notes?.length ? { notes: ok[0].v.notes } : {}),
      },
    };
  });
}

/* ------------------------------------------------------------------ Preuve exigée au jalon (mandat D-288, lot 2 point 4) */

/** Ce que la preuve lit d'un circuit de visa : sa version, son état et le visa en place de chaque relecteur (BAO-21). */
export interface EvidenceCircuit {
  version: number;
  state: 'open' | 'closed' | 'withdrawn';
  reviewers: readonly EvidenceReviewer[];
}
/**
 * Visa en place d'un relecteur. `givenAt` (date du visa en place) et `receivedOn` (date déclarée d'un visa reçu, D-301), mandat D-288
 * j4b : la date qui compte pour une absence est la date déclarée si elle existe, sinon le jour local de `givenAt`. Absentes : le visa
 * ne peut pas valoir par délégation (repli fermé).
 */
export interface EvidenceReviewer {
  accountId: string | null;
  name: string;
  verdict: string | null;
  givenAt?: string | null | undefined;
  receivedOn?: string | null | undefined;
}
/** Faits d'une pièce (l'élément document qui porte le document attendu), lus par le module Documents et le circuit de visa. */
export interface DocumentEvidenceFacts {
  /** Nombre de versions déposées (0 : aucun fichier). */
  versions: number;
  currentVersion: number | null;
  /** Version validée (version en place au passage à « fait », D-Q6), quel que soit l'état courant ; `null` sans validation. */
  lastValidatedVersion: number | null;
  /** Circuits de visa du document ; absents : non lus (niveau sans visa, ou lecture refusée au compte). */
  circuits?: readonly EvidenceCircuit[] | undefined;
}
/**
 * Personne attribuée à un rôle de projet (ADR-R7) : `person` nul quand le rôle n'est pas attribué. `absences` (mandat D-288, j4a/j4b) :
 * absences datées du titulaire, avec leurs délégataires relevés ; absentes : aucune délégation possible.
 */
export interface EvidenceRole {
  key: string;
  label: string;
  person: string | null;
  accountId: string | null;
  absences?: readonly ProjectRoleAbsence[] | undefined;
}

/** Ce qu'un écran ou le noyau sait d'un rôle du projet (vue `ProjectRoleView`, ou attribution du noyau). */
export interface EvidenceRoleSource {
  key: string;
  label: string;
  person: string | null;
  accountId: string | null;
  absences?: readonly ProjectRoleAbsence[] | undefined;
  /** Faux : rôle encore attribué mais absent de la version de la méthode. */
  inMethod?: boolean | undefined;
}

/**
 * Rôle tel que la preuve le lit (aide unique, mandat D-288 j4b ; fin de la triple construction relevée par s24a) : le noyau
 * (`phases.ts`), « Documents à fournir » et la demande de décision le construisent tous ici. Rôle inconnu : non attribué, libellé
 * de la méthode (`labelOf`) sinon sa clé. Les absences ne sont portées que si le rôle en a.
 */
export function evidenceRoleOf(key: string, roles: readonly EvidenceRoleSource[] | null | undefined, labelOf?: (key: string) => string | undefined): EvidenceRole {
  const r = (roles ?? []).find((x) => x.key === key);
  const label = r?.label ?? labelOf?.(key) ?? key;
  return { key, label, person: r?.person ?? null, accountId: r?.accountId ?? null, ...(r?.absences?.length ? { absences: r.absences } : {}) };
}
/** Sources de la preuve : faits par élément porteur (absent : pièce illisible pour ce compte ou sur ce poste) et rôles du projet. */
export interface EvidenceSources {
  documents: ReadonlyMap<string, DocumentEvidenceFacts>;
  role(key: string): EvidenceRole;
}
/**
 * Ce qui manque, et où le fournir : l'élément (son état), ses versions, ses visas, les rôles du projet, ou rien de lisible.
 * `reserves` (mandat D-288, j2b) : visa « Favorable avec réserves » alors que la méthode demande un visa favorable sans réserve.
 */
export type EvidenceGapKind = 'unreadable' | 'file' | 'state' | 'validation' | 'review' | 'role' | 'visa' | 'reserves' | 'delegation';
export interface EvidenceGap {
  kind: EvidenceGapKind;
  text: string;
}
export interface EvidenceStatus {
  level: EvidenceLevel;
  /** Ce qui manque, d'après les faits des pièces et des visas (vide : la preuve est faite, ou niveau « déclaration »). */
  gaps: EvidenceGap[];
  /**
   * Ce qui se dit du même porteur sans lire ses pièces ni ses visas : texte d'un compte qui ne lit pas le module Documents (le même
   * que celui que l'écran lui donne, ses lectures étant refusées). Le drapeau « fourni » reste calculé sur tous les faits.
   */
  gapsWithoutFacts: EvidenceGap[];
  /** Élément et version qui font preuve (version nulle au niveau « déclaration ») ; nul tant que le document n'est pas fourni. */
  proof: { itemId: string; version: number | null } | null;
  /**
   * Mandat D-288, j4b (D-297) : ce que la preuve faite doit dire — « visé par Luc Petit pour Marie Martin, absence du 10/12 au
   * 20/12 ». Absent sans note (la forme d'avant).
   */
  notes?: EvidenceNote[];
}
export interface EvidenceNote {
  kind: 'delegation';
  text: string;
}

/**
 * Preuve demandée par la méthode : absente = déclaration simple ; visa sans cible = version courante. `reserves` (j2b) : l'option
 * de la méthode au niveau « visas » seulement ; absente (`undefined`), un visa avec réserves est accepté, comme avant.
 */
export function evidenceOf(d: Pick<Deliverable, 'evidence'>): { level: EvidenceLevel; visaRoles: readonly string[]; visaOf: VisaTarget; reserves: ReservesRule | undefined } {
  const e = d.evidence;
  return { level: e?.level ?? 'state', visaRoles: e?.level === 'visa' ? (e.visaRoles ?? []) : [], visaOf: e?.visaOf ?? 'current', reserves: e?.level === 'visa' ? e.reserves : undefined };
}

/**
 * Un visa favorable, ou favorable avec réserves, fait preuve ; « Défavorable » et l'absence de visa, jamais (choix de la session).
 * Mandat D-288, j2b (D-291, Q14) : quand la méthode exclut les réserves, seul « Favorable » fait preuve.
 */
const FAVORABLE = new Set(['favorable', 'favorable_with_reserves']);
const FAVORABLE_WITHOUT_RESERVES = new Set(['favorable']);
const sameName = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');
/**
 * Le relecteur est-il la personne attribuée au rôle ? Attribution avec compte : même compte, jamais le nom (règle de BAO-21 et
 * d'EXT-A-3). Attribution sans compte (poste seul, ou personne sans compte) : relecteur sans compte du même nom (visa reçu inscrit).
 */
export function isRolePerson(role: EvidenceRole, reviewer: { accountId: string | null; name: string }): boolean {
  if (role.accountId) return reviewer.accountId === role.accountId;
  return reviewer.accountId === null && role.person !== null && sameName(reviewer.name, role.person);
}

/* ------------------------------------------------------------------ Visa par délégation (mandat D-288, j4b ; D-297, D-298, D-301) */

/** Jalon (sortie, point ou clôture) qui contrôle un document ; `null` : simple rappel, ou point inconnu. */
function checkpointMilestone(model: MethodModel, c: Checkpoint): PointModel | null {
  if (c.kind === 'closure') return model.closure;
  const step = model.phases.find((p) => p.key === c.phaseKey);
  if (!step) return null;
  if (c.kind === 'exit') return step.exit;
  if (c.kind === 'point') return step.points.find((p) => p.id === c.pointId) ?? null;
  return null;
}

/**
 * Délégataires prévus du visa exigé du rôle (lecture M1 de D-297, « même règle que pour les décisions de jalon ») : les `delegateRoles`
 * du jalon qui contrôle le document, quand ce jalon est à approbation réservée et que le rôle du visa en est le décideur. Aucun sinon
 * (jalon indicatif, rôle de visa qui ne décide pas ce jalon) : la méthode ne prévoit alors aucun délégataire pour ce visa.
 */
export function visaDelegateRoles(model: MethodModel, checkpoint: Checkpoint, roleKey: string): string[] {
  const m = checkpointMilestone(model, checkpoint);
  if (m?.approval !== 'reserved' || m.deciderRole !== roleKey) return [];
  return [...new Set((m.delegateRoles ?? []).filter((k) => k !== roleKey))];
}

/** Jour qui compte pour un visa (D-301) : la date déclarée d'un visa reçu, sinon le jour local de la date du visa en place. */
export const visaDayOf = (r: Pick<EvidenceReviewer, 'givenAt' | 'receivedOn'>): string | null => (r.receivedOn && isIsoDate(r.receivedOn) ? r.receivedOn : dayOfInstant(r.givenAt ?? null));

const asRole = (d: { roleKey: string; label: string; person: string | null; accountId: string | null }): EvidenceRole => ({ key: d.roleKey, label: d.label, person: d.person, accountId: d.accountId });

/**
 * Le visa vaut-il pour le rôle par délégation ? Une absence du titulaire d'aujourd'hui, non retirée, couvre le jour du visa (bornes
 * comprises), et le relecteur est un délégataire **relevé dans cette absence** (variante A+), d'un rôle prévu pour ce visa (M1). Même
 * comparaison de personne que pour le titulaire (`isRolePerson` : le compte, jamais le nom, quand il y en a un).
 */
function delegationOf(role: EvidenceRole, planned: readonly string[], r: EvidenceReviewer): { absence: ProjectRoleAbsence; delegate: string } | null {
  if (planned.length === 0 || role.person === null) return null;
  const day = visaDayOf(r);
  if (!day) return null;
  const absence = absenceOn({ person: role.person, accountId: role.accountId, absences: role.absences }, day);
  const d = absence?.delegates.find((x) => planned.includes(x.roleKey) && x.person !== null && isRolePerson(asRole(x), r));
  return absence && d ? { absence, delegate: d.person! } : null;
}

const dayWords = (day: string, refYear: string): string => (day.slice(0, 4) === refYear ? formatDateFr(day).slice(0, 5) : formatDateFr(day));

/**
 * Pourquoi un visa d'une autre personne ne vaut pas pour le rôle (cadrage J4 § 2.2), dit seulement quand la question se pose : le
 * relecteur tient un rôle délégataire prévu (aujourd'hui, ou relevé dans une absence), ou une absence du titulaire est déclarée. Sinon
 * rien de plus qu'avant. Les titulaires des rôles de visa du document ne sont jamais cités ici.
 */
function delegationRefusals(role: EvidenceRole, planned: readonly string[], reviewers: readonly EvidenceReviewer[], holders: readonly EvidenceRole[], sources: Pick<EvidenceSources, 'role'> | undefined): EvidenceGap[] {
  if (role.person === null) return [];
  const holding = { person: role.person, accountId: role.accountId };
  const active = (role.absences ?? []).filter((a) => !a.withdrawnAt && isAbsenceHolder(a, holding));
  const people: EvidenceRole[] = [
    ...planned.map((k) => sources?.role(k)).filter((x): x is EvidenceRole => !!x && x.person !== null),
    ...active.flatMap((a) => a.delegates.filter((x) => planned.includes(x.roleKey) && x.person !== null).map(asRole)),
  ];
  const out: EvidenceGap[] = [];
  let unplanned = false;
  const said = new Set<string>();
  const say = (text: string) => {
    if (!said.has(text)) out.push({ kind: 'delegation', text });
    said.add(text);
  };
  for (const r of reviewers) {
    if (holders.some((h) => isRolePerson(h, r))) continue;
    const as = people.find((p) => isRolePerson(p, r));
    if (!as && active.length === 0) continue;
    if (planned.length === 0) {
      unplanned = true;
      continue;
    }
    if (!as) {
      say(`visa de ${r.name} : cette personne ne tient aucun rôle délégataire prévu par la méthode pour « ${role.label} »`);
      continue;
    }
    const day = visaDayOf(r);
    const covering = day ? active.filter((a) => absenceCovers(a, day)) : [];
    if (covering.length > 0) {
      // Délégataire d'aujourd'hui, mais pas celui relevé à la déclaration de l'absence (variante A+).
      const a = covering[0]!;
      const named = a.delegates.filter((x) => planned.includes(x.roleKey) && x.person !== null).map((x) => x.person!);
      say(
        `visa de ${r.name} (« ${as.label} ») : ${
          named.length > 0
            ? `le délégataire relevé pour l’absence de ${role.person} ${absencePeriodText(a)} est ${named.join(' ou ')}`
            : `aucun délégataire n’était nommé quand l’absence de ${role.person} ${absencePeriodText(a)} a été déclarée`
        }`,
      );
    } else if (active.length > 0 && day) {
      const periods = active.map((a) => absencePeriodText(a)).join(' ; ');
      say(`visa de ${r.name} (« ${as.label} ») du ${dayWords(day, active[0]!.from.slice(0, 4))}, hors de l’absence de ${role.person} (${periods}) : il ne vaut pas pour « ${role.label} »`);
    } else {
      say(`visa de ${r.name} (« ${as.label} ») : aucune absence de ${role.person} déclarée à cette date dans « Rôles du projet »`);
    }
  }
  if (unplanned) out.unshift({ kind: 'delegation', text: `la méthode ne prévoit aucun délégataire pour le visa du rôle « ${role.label} » sur ce document` });
  return out;
}

/**
 * Relevé de ce que tient un relecteur au jour donné (D-298 ; D-297) : rôles de la méthode dont il est le titulaire, et délégations
 * (absence du titulaire qui couvre le jour, délégataire relevé dans l'absence). Règle unique : le service la calcule au poste
 * d'origine et contrôle celle que l'écran envoie ; l'encart la relit telle que gardée. Pas de filtre par jalon : le relevé dit ce que
 * la personne tenait, la preuve au jalon juge ensuite (M1).
 */
export function visaStandingOf(reviewer: { accountId: string | null; name: string }, roles: readonly EvidenceRoleSource[], day: string): VisaStanding {
  const inMethod = roles.filter((x) => x.inMethod !== false);
  const held = inMethod.filter((x) => x.person !== null && isRolePerson(x, reviewer)).map((x) => ({ key: x.key, label: x.label }));
  const delegations: VisaStanding['delegations'] = [];
  for (const x of inMethod) {
    if (x.person === null) continue;
    const a = absenceOn({ person: x.person, accountId: x.accountId, absences: x.absences }, day);
    for (const d of a?.delegates ?? []) {
      if (d.person === null || !isRolePerson(asRole(d), reviewer)) continue;
      delegations.push({ roleKey: x.key, label: x.label, holder: a!.holder.person, from: a!.from, to: a!.to, asKey: d.roleKey, asLabel: d.label });
    }
  }
  return { roles: held, delegations };
}

/** Jugement d'un porteur : ce qui manque (vide : la preuve est faite) et la version qui fait preuve. Une seule règle, lue par le noyau et par l'écran. */
export function carrierEvidence(
  d: Pick<Deliverable, 'evidence'>,
  done: boolean,
  facts: DocumentEvidenceFacts | undefined,
  sources: Pick<EvidenceSources, 'role'> | undefined,
  delegateRoles?: (roleKey: string) => readonly string[],
): { gaps: EvidenceGap[]; version: number | null; notes?: EvidenceNote[] } {
  const { level, visaRoles, visaOf, reserves } = evidenceOf(d);
  const gaps: EvidenceGap[] = [];
  const notes: EvidenceNote[] = [];
  if (level === 'state') return { gaps: done ? [] : [{ kind: 'state', text: 'pas encore à un état « fait »' }], version: null };
  if (!facts) {
    gaps.push({ kind: 'unreadable', text: 'pièce non vérifiable avec vos droits ou sur ce poste' });
    if (!done) gaps.push({ kind: 'state', text: 'pas encore à un état « fait »' });
    return { gaps, version: null };
  }
  if (facts.versions === 0) gaps.push({ kind: 'file', text: 'aucun fichier déposé' });
  if (!done) gaps.push({ kind: 'state', text: 'pas encore à un état « fait »' });
  if (level === 'file') return { gaps, version: gaps.length === 0 ? facts.currentVersion : null };
  const validated = facts.lastValidatedVersion;
  // Version identifiée (L2.4-d), exigée aussi au niveau « visas » (L2.4-e : version identifiée + visas ; relecture de j2) : une
  // version validée, et, sauf visas de la version validée, aucune version plus récente à examiner (signal du module Documents). Au
  // niveau « visa de la version validée », c'est la version validée qui fait preuve, quelle que soit la suite (choix de l'auteur, L2.4-g).
  if (done && facts.versions > 0 && validated === null) gaps.push({ kind: 'validation', text: 'aucune version validée : passé à « fait » avant le dépôt du fichier' });
  if ((level === 'version' || visaOf === 'current') && done && validated !== null && facts.currentVersion !== null && facts.currentVersion > validated) {
    gaps.push({ kind: 'review', text: `version ${facts.currentVersion} à examiner, la version validée est la ${validated}` });
  }
  if (level === 'version') return { gaps, version: gaps.length === 0 ? validated : null };
  const target = visaOf === 'validated' ? validated : facts.currentVersion;
  if (target === null) return { gaps, version: null };
  const which = visaOf === 'validated' ? `la version validée ${target}` : `la version ${target}`;
  if (!facts.circuits) {
    gaps.push({ kind: 'unreadable', text: 'visas non vérifiables avec vos droits' });
    return { gaps, version: null };
  }
  const live = facts.circuits.filter((c) => c.state !== 'withdrawn');
  const favorable = reserves === 'excluded' ? FAVORABLE_WITHOUT_RESERVES : FAVORABLE;
  // Titulaires des rôles de visa du document : jamais cités comme délégataires refusés (j4b).
  const holders = visaRoles.map((k) => sources?.role(k)).filter((x): x is EvidenceRole => !!x && x.person !== null);
  const given = live.filter((c) => c.version === target).flatMap((c) => c.reviewers).filter((r) => r.verdict !== null);
  for (const key of visaRoles) {
    const role = sources?.role(key) ?? { key, label: key, person: null, accountId: null };
    if (role.person === null) {
      gaps.push({ kind: 'role', text: `rôle « ${role.label} » non attribué` });
      continue;
    }
    const mine = (c: EvidenceCircuit) => c.reviewers.filter((r) => isRolePerson(role, r));
    const onTarget = live.filter((c) => c.version === target).flatMap(mine);
    if (onTarget.some((r) => r.verdict !== null && favorable.has(r.verdict))) continue;
    if (onTarget.some((r) => r.verdict === 'unfavorable')) {
      gaps.push({ kind: 'visa', text: `visa défavorable de ${role.person} (« ${role.label} ») sur ${which}` });
      continue;
    }
    if (onTarget.some((r) => r.verdict === 'favorable_with_reserves')) {
      gaps.push({ kind: 'reserves', text: `visa de ${role.person} (« ${role.label} ») avec réserves sur ${which} : la méthode demande un visa favorable sans réserve` });
      continue;
    }
    // Sans visa du titulaire sur la version : visa d'un délégataire prévu, daté dans l'absence du titulaire (D-297, j4b).
    const planned = delegateRoles?.(key) ?? [];
    const delegated = given.flatMap((r) => {
      const m = delegationOf(role, planned, r);
      return m ? [{ r, ...m }] : [];
    });
    const accepted = delegated.find((x) => favorable.has(x.r.verdict!));
    if (accepted) {
      notes.push({ kind: 'delegation', text: `visé par ${accepted.delegate} pour ${role.person}, absence ${absencePeriodText(accepted.absence)}` });
      continue;
    }
    const against = delegated.find((x) => x.r.verdict === 'unfavorable');
    if (against) {
      gaps.push({ kind: 'visa', text: `visa défavorable de ${against.delegate} pour ${role.person} (« ${role.label} ») sur ${which}` });
      continue;
    }
    const reserved = delegated.find((x) => x.r.verdict === 'favorable_with_reserves');
    if (reserved) {
      gaps.push({ kind: 'reserves', text: `visa de ${reserved.delegate} pour ${role.person} (« ${role.label} ») avec réserves sur ${which} : la méthode demande un visa favorable sans réserve` });
      continue;
    }
    gaps.push(...delegationRefusals(role, planned, given, holders, sources));
    // Un visa posé sur une autre version reste attaché à elle (L2.4-f) : il est cité, il ne compte pas.
    const elsewhere = live.filter((c) => c.version !== target && c.reviewers.some((r) => isRolePerson(role, r) && r.verdict !== null && favorable.has(r.verdict))).map((c) => c.version);
    const earlier = elsewhere.length > 0 ? `, visé en version ${Math.max(...elsewhere)} seulement` : '';
    gaps.push({ kind: 'visa', text: `visa de ${role.person} (« ${role.label} ») manquant sur ${which}${earlier}` });
  }
  return { gaps, version: gaps.length === 0 ? target : null, ...(notes.length > 0 ? { notes } : {}) };
}

/** Faits d'une pièce tels que la fiche du document (`documents.get`) et ses circuits (`docReview.list`) les donnent : même lecture au noyau et à l'écran. */
export function evidenceFactsOf(
  detail: { versions: readonly unknown[]; currentVersion: number | null; lastValidatedVersion: number | null },
  circuits?: readonly { version: number; state: EvidenceCircuit['state']; reviewers: readonly EvidenceReviewer[] }[],
): DocumentEvidenceFacts {
  // Dates du visa (j4b) : portées seulement si la fiche les donne ; même forme qu'avant sinon.
  const reviewerOf = (r: EvidenceReviewer): EvidenceReviewer => ({
    accountId: r.accountId,
    name: r.name,
    verdict: r.verdict,
    ...(r.givenAt ? { givenAt: r.givenAt } : {}),
    ...(r.receivedOn ? { receivedOn: r.receivedOn } : {}),
  });
  return {
    versions: detail.versions.length,
    currentVersion: detail.currentVersion,
    lastValidatedVersion: detail.lastValidatedVersion,
    ...(circuits ? { circuits: circuits.map((c) => ({ version: c.version, state: c.state, reviewers: c.reviewers.map(reviewerOf) })) } : {}),
  };
}

/** Le document attendu demande-t-il de lire ses pièces (et ses visas) ? Déclaration simple : non, rien n'est lu de plus qu'avant. */
export const needsDocumentFacts = (d: Pick<Deliverable, 'evidence'>): boolean => evidenceOf(d).level !== 'state';
export const needsVisaFacts = (d: Pick<Deliverable, 'evidence'>): boolean => evidenceOf(d).level === 'visa';

/**
 * « « PV de recette » version 2, « Note » » : preuves faites, avec ou sans le numéro de version (texte des lignes d'historique, L2.4-d).
 * Avec le numéro (ligne `document_proof`, faits des visas) : la note d'un visa par délégation (j4b) entre parenthèses — « « Délibération
 * budgétaire » version 2 (visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12) ». Jamais sans le numéro (ligne de décision).
 */
export function proofWords(proofs: readonly { label: string; version: number | null; notes?: readonly string[] | undefined }[], withVersion: boolean): string {
  return proofs
    .map((e) => `« ${e.label} »${withVersion && e.version !== null ? ` version ${e.version}` : ''}${withVersion && e.notes?.length ? ` (${e.notes.join(' ; ')})` : ''}`)
    .join(', ');
}

/** Mots de l'écran pour chaque niveau de preuve (Studio, fiche de l'étape). */
export const EVIDENCE_LABELS: Record<EvidenceLevel, string> = {
  state: 'Déclaration simple',
  file: 'Pièce obligatoire',
  version: 'Version identifiée',
  visa: 'Visas nominatifs',
};
export const VISA_TARGET_LABELS: Record<VisaTarget, string> = { current: 'sur la version courante', validated: 'sur la version validée' };
/** Option « réserves exclues » (mandat D-288, j2b ; D-291, Q14) : libellé unique, case du Studio et mots de l'écran. */
export const RESERVES_EXCLUDED_LABEL = 'Un visa « Favorable avec réserves » ne suffit pas';

/**
 * Règle la preuve exigée d'un document attendu (Studio, L2.4-a). `null` ou niveau « déclaration » : le membre est retiré (forme
 * minimale, comportement d'avant). Les rôles, la cible et l'option des réserves (j2b) ne sont gardés qu'au niveau « visas ». Rôle inconnu : refus.
 */
export function withDeliverableEvidence(def: MethodDefinition, id: string, evidence: DeliverableEvidence | null): { def: MethodDefinition } | { refused: string } {
  const list = def.deliverables ?? [];
  const current = list.find((d) => d.id === id);
  if (!current) return { refused: 'Ce document n’existe plus.' };
  const next: Deliverable = { ...current };
  if (!evidence || evidence.level === 'state') delete next.evidence;
  else if (evidence.level !== 'visa') next.evidence = { level: evidence.level };
  else {
    const roles = [...new Set(evidence.visaRoles ?? [])];
    const known = new Set((def.projectRoles ?? []).map((r) => r.key));
    // Un rôle déjà cité puis retiré de la méthode reste cité (jamais effacé en silence : la validation le signale) ; un rôle neuf doit exister.
    const before = new Set(evidenceOf(current).visaRoles);
    if (roles.some((r) => !known.has(r) && !before.has(r))) return { refused: 'Ce rôle de projet n’existe pas dans la méthode.' };
    // Forme minimale : la cible et l'option des réserves ne s'écrivent que si elles changent le défaut (j2b : « accepted » = absent).
    next.evidence = { level: 'visa', visaRoles: roles, ...(evidence.visaOf === 'validated' ? { visaOf: 'validated' as const } : {}), ...(evidence.reserves === 'excluded' ? { reserves: 'excluded' as const } : {}) };
  }
  return { def: { ...def, deliverables: list.map((d) => (d.id === id ? next : d)) } };
}

export type CheckpointSelector = { kind: 'point'; phaseKey: string; pointId: string } | { kind: 'exit'; phaseKey: string } | { kind: 'closure' };

/** Documents (obligatoires ou facultatifs) contrôlés à ce point de contrôle. */
export function statusesAt<S extends { obligation: { checkpoint: Checkpoint } }>(statuses: readonly S[], at: CheckpointSelector): S[] {
  return statuses.filter(({ obligation: { checkpoint: c } }) => {
    if (at.kind === 'closure') return c.kind === 'closure';
    if (c.kind !== at.kind || c.phaseKey !== at.phaseKey) return false;
    return at.kind === 'point' ? c.pointId === at.pointId : true;
  });
}

/**
 * Raison donnée pour un document qui exige une preuve (relecture de j2, D-267) : `facts`, ce que disent les pièces et les visas (compte
 * qui lit le module Documents, ou poste seul) ; `withoutFacts`, la raison de l'écran pour un compte qui ne les lit pas (« pièce non
 * vérifiable… ») ; `record`, texte gardé avec une décision et relu par d'autres comptes : la preuve exigée par la méthode, rien des pièces.
 */
export type EvidenceReasons = 'facts' | 'withoutFacts' | 'record';

/**
 * Prérequis de plus à un point de contrôle : les documents obligatoires manquants (`null` quand aucun document obligatoire n'y est
 * contrôlé). Même forme qu'un prérequis de la méthode : refus de passage, exception justifiée si le point la permet, historique.
 * La couverture déclarée permet de recompter le texte pour un compte à lecture partielle (D-60 (14)).
 */
export function deliverablesCheck(statuses: readonly DeliverableStatus[], reasons: EvidenceReasons = 'facts'): CheckResult | null {
  const required = statuses.filter((s) => s.obligation.required);
  if (required.length === 0) return null;
  // Preuve exigée (mandat D-288, L2.4-h) : ce qui manque est dit entre parenthèses ; au niveau « déclaration », rien n'est ajouté (texte d'avant).
  const words = (s: DeliverableStatus): string[] => {
    if (s.evidence.level === 'state') return [];
    if (reasons === 'record') return [`preuve exigée : ${EVIDENCE_LABELS[s.evidence.level].toLowerCase()}`];
    return (reasons === 'facts' ? s.evidence.gaps : s.evidence.gapsWithoutFacts).map((g) => g.text);
  };
  const why = (s: DeliverableStatus) => {
    const w = words(s);
    return w.length > 0 ? ` (${w.join(' ; ')})` : '';
  };
  const missing = required.filter((s) => !s.provided).map((s) => `« ${s.obligation.deliverable.label} »${lateWords(s.obligation.rule, 'manquant', 'devenu')}${why(s)}`);
  const provided = required.length - missing.length;
  const result: CheckResult = {
    message: DELIVERABLES_CHECK_MESSAGE,
    ok: missing.length === 0,
    detail: `${provided} sur ${required.length} ${required.length > 1 ? 'fournis' : 'fourni'}.${missing.length > 0 ? ` ${missing.length > 1 ? 'Manquants' : 'Manquant'} : ${missing.join(', ')}.` : ''}`,
    failing: [],
  };
  setCheckCoverage(result, {
    kind: 'deliverables',
    ids: required.flatMap((s) => s.carrierIds),
    matchingIds: required.flatMap((s) => s.providedIds),
    min: 0,
    docs: required.map((s) => ({ matchingIds: s.providedIds })),
  });
  return result;
}

/* ------------------------------------------------------------------ Réunions attendues (SM-20) */

export interface MeetingObligation {
  meeting: ExpectedMeeting;
  required: boolean;
  checkpoint: Checkpoint;
  rule?: ObligationRule | undefined;
}

export interface MeetingStatus {
  obligation: MeetingObligation;
  /** Au moins une réunion « tenue » (état de catégorie « fait ») la porte. */
  held: boolean;
  carrierIds: string[];
  heldIds: string[];
  /** Porteuses ni « annulée » (catégorie « annulé ») : sans elles, la réunion peut être planifiée de nouveau. */
  openCarrierIds: string[];
}

export const MEETINGS_CHECK_MESSAGE = 'Réunions obligatoires tenues';

/** Réunions attendues qui s'appliquent, avec leur point de contrôle (le même que celui d'un document). Une méthode du format 1 n'en a aucune. Les règles de la méthode (SM-22) jouent comme pour les documents. */
export function meetingObligations(model: MethodModel, rules?: RuleResolution): MeetingObligation[] {
  const out: MeetingObligation[] = [];
  for (const m of model.expectedMeetings) {
    const effective = effectiveObligation(model, rules, 'meeting', m, m.obligation === 'required');
    if (!effective) continue;
    out.push({ meeting: m, required: effective.required, checkpoint: effective.checkpoint, ...(effective.rule ? { rule: effective.rule } : {}) });
  }
  return out;
}

const isMeetingCarrier = (def: MethodDefinition, m: ExpectedMeeting, item: Item): boolean =>
  !item.deletedAt && item.methodElement === m.id && (def.objectTypes.find((t) => t.key === item.typeKey)?.traits.includes('meeting') ?? false);

/**
 * Une réunion attendue est « tenue » quand un élément de sorte « réunion » la porte dans un état de catégorie « fait » (D-139 Q-FOURNI,
 * ARB-I-09). Planifiée, en cours, « Annulée » (catégorie « annulé »), sans état, supprimée, la coche « Terminé » du Kanban et l'archivage
 * d'une carte ne comptent jamais : rien d'autre que l'état de l'élément n'est lu.
 */
export function heldMeeting(def: MethodDefinition, meeting: ExpectedMeeting, item: Item): boolean {
  return isMeetingCarrier(def, meeting, item) && findState(findWorkflow(def, item.typeKey), item.state)?.category === 'done';
}

/** État de chaque réunion attendue : un seul parcours des éléments, quel que soit le nombre de réunions. */
export function meetingStatuses(model: MethodModel, items: readonly Item[], rules?: RuleResolution, obligations: readonly MeetingObligation[] = meetingObligations(model, rules)): MeetingStatus[] {
  const byElement = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.methodElement || item.deletedAt) continue;
    const list = byElement.get(item.methodElement);
    if (list) list.push(item);
    else byElement.set(item.methodElement, [item]);
  }
  return obligations.map((obligation) => {
    const carriers = (byElement.get(obligation.meeting.id) ?? []).filter((i) => isMeetingCarrier(model.definition, obligation.meeting, i));
    const held = carriers.filter((i) => heldMeeting(model.definition, obligation.meeting, i));
    const open = carriers.filter((i) => findState(findWorkflow(model.definition, i.typeKey), i.state)?.category !== 'cancelled');
    return { obligation, held: held.length > 0, carrierIds: carriers.map((i) => i.id), heldIds: held.map((i) => i.id), openCarrierIds: open.map((i) => i.id) };
  });
}

/**
 * Prérequis de plus à un point de contrôle : les réunions obligatoires non tenues (`null` quand aucune réunion obligatoire n'y est
 * contrôlée). Même forme que « Documents obligatoires fournis » : refus de passage, exception justifiée si le point la permet,
 * historique ; couverture déclarée pour un compte à lecture partielle (D-60 (14)).
 */
export function meetingsCheck(statuses: readonly MeetingStatus[]): CheckResult | null {
  const required = statuses.filter((s) => s.obligation.required);
  if (required.length === 0) return null;
  const missing = required.filter((s) => !s.held).map((s) => `« ${s.obligation.meeting.label} »${lateWords(s.obligation.rule, 'manquante', 'devenue')}`);
  const held = required.length - missing.length;
  const result: CheckResult = {
    message: MEETINGS_CHECK_MESSAGE,
    ok: missing.length === 0,
    detail: `${held} sur ${required.length} ${required.length > 1 ? 'tenues' : 'tenue'}.${missing.length > 0 ? ` ${missing.length > 1 ? 'Manquantes' : 'Manquante'} : ${missing.join(', ')}.` : ''}`,
    failing: [],
  };
  setCheckCoverage(result, {
    kind: 'meetings',
    ids: required.flatMap((s) => s.carrierIds),
    matchingIds: required.flatMap((s) => s.heldIds),
    min: 0,
    docs: required.map((s) => ({ matchingIds: s.heldIds })),
  });
  return result;
}

/* ------------------------------------------------------------------ Règles de la méthode (SM-22) */

/** Décision enregistrée d'une sortie ou d'un point (seuls ces membres sont lus). La plus récente d'abord. */
export interface RuleDecisionLike {
  phaseKey: string | null;
  pointKey?: string | null | undefined;
  kind: MilestoneDecisionKind;
  decidedAt: string;
}
/** Une valeur de question du projet changée à une date (événement d'historique `fields.<clé>`), du plus ancien au plus récent. */
export interface RuleFieldChange {
  at: string;
  field: string;
  before: unknown;
  after: unknown;
}
export interface RuleVersionChange {
  at: string;
  previous: MethodModel | null;
}
export interface UnevaluableRule {
  ruleId: string;
  label: string;
  reason: string;
}
/** Tout ce qu'une règle de la méthode peut lire : réponses, décisions enregistrées de points. Rien d'autre (ARB-I-07). */
export interface RuleContext {
  fieldDefs: readonly FieldDef[];
  fields: FieldValues;
  decisions: readonly RuleDecisionLike[];
  /** Étape courante du projet ; `null` : projet sans étape courante (clôture). */
  currentPhaseKey: string | null;
  /** Dates connues seulement si l'historique des réponses est donné avec la création du projet ; sinon aucune date n'est affichée. */
  createdAt?: string | undefined;
  fieldChanges?: readonly RuleFieldChange[] | undefined;
  /** Quand chaque étape passée a été quittée (pour une étape sans sortie ni point, qui n'a aucune décision). */
  phasePassedAt?: Readonly<Record<string, string>> | undefined;
  /** Titre du projet : lu par une condition sur « title ». Absent : une règle qui le lit est impossible à évaluer (aucun effet). */
  title?: string | undefined;
  /**
   * Changements de version de la méthode du projet, du plus ancien au plus récent : `previous` est le modèle d'avant le changement
   * (`null` : introuvable). Une règle ou un élément visé absent de la version précédente est né à cet instant (Q-RETROACTIF).
   */
  versionChanges?: readonly RuleVersionChange[] | undefined;
  /** Appelé pour chaque règle impossible à évaluer (la règle n'a alors aucun effet). */
  onUnevaluable?: ((u: UnevaluableRule) => void) | undefined;
  /** Éléments restés derrière le projet au changement de version et tranchés par une personne (SM-26) ; absent : aucun. */
  leftBehind?: ReadonlyMap<string, LeftBehindEffect> | undefined;
}

/** Décision en vigueur sur un élément resté derrière le projet (clé `‹sorte›:‹identifiant›`). */
export interface LeftBehindEffect {
  decision: LeftBehindDecision;
  /** Libellé de l'élément au moment de la décision (le bilan le cite). */
  label: string;
  /** Version sous laquelle le projet était géré avant le changement. */
  version: string;
  /** Date du changement de version qui l'a fait naître (instant ISO). */
  at: string;
  /** Qui a validé la décision, et quand (nom et date à l'historique, D-145). */
  by: string;
  decidedAt: string;
}
export type RuleTargetKind = 'deliverable' | 'meeting' | 'projectField' | 'point';
export interface RuleCause {
  ruleId: string;
  label: string;
}
/** Effet cumulé des règles de la méthode sur un élément visé. */
export interface TargetResolution {
  /** `false` : retiré par une règle ; `true` : ajouté par une règle ; `null` : aucune règle d'ajout ni de retrait. */
  applies: boolean | null;
  /** `true` : rendu obligatoire ; `false` : rendu facultatif ; `null` : inchangé. « Obligatoire » l'emporte sur « facultatif ». */
  required: boolean | null;
  /** Depuis quand l'effet « obligatoire » s'applique (date ISO) ; `null` : inconnue. */
  since: string | null;
  /** Depuis quand l'effet « est ajouté » s'applique (date ISO) ; `null` : inconnue ou pas d'ajout. */
  appliesSince: string | null;
  requiredBy: RuleCause[];
  optionalBy: RuleCause[];
  /** Une règle le rend obligatoire et une autre facultatif (ou ajouté et retiré). */
  contradiction: boolean;
}
/**
 * Point de validation tel que les règles de la méthode le font (SM-29, Demande D2 de SM-23) : un point qu’une règle ajoute (absent par défaut)
 * ou retire (présent par défaut) a son réglage « s’applique par défaut » inversé ; une sortie ou une clôture sans identifiant n’est jamais changée.
 * Fonction unique : le moteur (`PhaseService.stepPoints`) et l’essai (`evaluateScenario`) l’appellent toutes les deux.
 */
export function effectivePoint(point: PointModel, rules: Pick<RuleResolution, 'pointApplies'> | null): PointModel {
  if (!rules || point.id === null) return point;
  return rules.pointApplies(point.id, point.appliesByDefault) === point.appliesByDefault ? point : { ...point, appliesByDefault: !point.appliesByDefault };
}

/** Les points d’une étape selon les règles de la méthode ; sans règle, le même tableau, intact. */
export function effectivePoints(points: readonly PointModel[], rules: Pick<RuleResolution, 'pointApplies'> | null): readonly PointModel[] {
  return rules ? points.map((p) => effectivePoint(p, rules)) : points;
}

export interface RuleResolution {
  of(kind: RuleTargetKind, id: string): TargetResolution | null;
  /** Un point s'applique-t-il ? (`base` : réglage de la méthode.) */
  pointApplies(pointId: string, base: boolean): boolean;
  unevaluable: UnevaluableRule[];
  contradictions: { kind: RuleTargetKind; id: string; text: string }[];
  /** Prochain point de contrôle de l'étape courante pour une obligation née après coup. */
  nextCheckpoint(model: MethodModel): Checkpoint;
  /** Date de la décision qui a satisfait un point de contrôle ; `null` si pas encore décidé. */
  decidedAt(c: Checkpoint): string | null;
  /** Décisions sur les éléments restés derrière le projet (SM-26) ; vide sans changement de version tranché. */
  leftBehind: ReadonlyMap<string, LeftBehindEffect>;
  /** Changements de version du projet, du plus ancien au plus récent (SM-26 Z6 : un élément existant devenu obligatoire à un changement). */
  versionChanges: readonly RuleVersionChange[];
}


/* ---- Évaluation des règles (SM-22) : pure, en lecture seule, calculée à chaque lecture ; rien n'en est stocké. */

const SATISFYING: ReadonlySet<MilestoneDecisionKind> = new Set(['approved', 'approved_with_reserves', 'derogation']);
/** « Accordé » vaut « validé » et « validé avec réserves » (plan SM-22 : « est accordé »). */
const STATE_OF: Record<MilestoneDecisionKind, PointState> = { approved: 'approved', approved_with_reserves: 'approved', rejected: 'refused', derogation: 'derogated' };

/** Champs et points lus par une condition de règle (un seul parcours, partagé par l'évaluation, l'éditeur et les contrôles). */
export function conditionReads(cond: MethodRuleCondition): { fields: string[]; points: string[] } {
  const fields = new Set<string>();
  const points = new Set<string>();
  const walk = (c: MethodRuleCondition): void => {
    switch (c.op) {
      case 'all':
      case 'any':
        c.conditions.forEach(walk);
        return;
      case 'not':
        walk(c.condition);
        return;
      case 'point':
        points.add(c.point);
        return;
      default:
        fields.add(c.field);
        if ('otherField' in c) fields.add(c.otherField);
    }
  };
  walk(cond);
  return { fields: [...fields], points: [...points] };
}

class Unevaluable extends Error {}

interface PointInfo {
  id: string;
  phaseKey: string | null;
  kind: 'point' | 'exit' | 'closure';
  label: string | null;
}
interface PointIndex {
  byId: Map<string, PointInfo>;
  exitOfPhase: Map<string, string>;
  closureId: string | null;
}
const indexes = new WeakMap<MethodModel, PointIndex>();
function pointIndex(model: MethodModel): PointIndex {
  const cached = indexes.get(model);
  if (cached) return cached;
  const byId = new Map<string, PointInfo>();
  const exitOfPhase = new Map<string, string>();
  for (const phase of model.phases) {
    if (phase.exit?.id) {
      byId.set(phase.exit.id, { id: phase.exit.id, phaseKey: phase.key, kind: 'exit', label: phase.exit.label });
      exitOfPhase.set(phase.key, phase.exit.id);
    }
    for (const p of phase.points) if (p.id) byId.set(p.id, { id: p.id, phaseKey: phase.key, kind: 'point', label: p.label });
  }
  const closureId = model.closure?.id ?? null;
  if (closureId) byId.set(closureId, { id: closureId, phaseKey: null, kind: 'closure', label: model.closure?.label ?? null });
  const index = { byId, exitOfPhase, closureId };
  indexes.set(model, index);
  return index;
}

/** Clé du point qu'une décision enregistrée concerne : le point d'étape, sinon la sortie de l'étape, sinon la clôture. */
function decisionKey(d: RuleDecisionLike, index: PointIndex): string | null {
  if (d.pointKey) return d.pointKey;
  return d.phaseKey === null ? index.closureId : (index.exitOfPhase.get(d.phaseKey) ?? null);
}

type States = ReadonlyMap<string, PointState>;
interface Snapshot {
  at: string;
  fields: FieldValues;
  states: States;
}

function latestStates(decisions: readonly RuleDecisionLike[], index: PointIndex): Map<string, PointState> {
  const out = new Map<string, PointState>();
  for (const d of decisions) {
    const key = decisionKey(d, index);
    if (key !== null && !out.has(key)) out.set(key, STATE_OF[d.kind]);
  }
  return out;
}

const fieldKey = (name: string): string => (name.startsWith('fields.') ? name.slice(7) : name);
const day = (at: string): string => at.slice(0, 10);

/** L'historique du projet, du plus ancien au plus récent : la création, puis chaque réponse changée et chaque décision. `null` : dates inconnues. */
function buildTimeline(ctx: RuleContext, index: PointIndex): Snapshot[] | null {
  if (!ctx.createdAt || !ctx.fieldChanges) return null;
  const changes = ctx.fieldChanges;
  const initial: Record<string, unknown> = { ...ctx.fields };
  for (let i = changes.length - 1; i >= 0; i--) {
    const c = changes[i]!;
    if (c.before === undefined || c.before === null) delete initial[fieldKey(c.field)];
    else initial[fieldKey(c.field)] = c.before;
  }
  type Event = { at: string; change?: RuleFieldChange; decision?: RuleDecisionLike };
  const events: Event[] = [
    ...changes.map((change) => ({ at: change.at, change })),
    ...[...ctx.decisions].reverse().map((decision) => ({ at: decision.decidedAt, decision })),
  ];
  events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const out: Snapshot[] = [{ at: ctx.createdAt, fields: initial as FieldValues, states: new Map() }];
  let fields = initial;
  let states = new Map<string, PointState>();
  for (const e of events) {
    if (e.change) {
      fields = { ...fields };
      if (e.change.after === undefined || e.change.after === null) delete fields[fieldKey(e.change.field)];
      else fields[fieldKey(e.change.field)] = e.change.after;
    }
    if (e.decision) {
      const key = decisionKey(e.decision, index);
      if (key !== null) states = new Map(states).set(key, STATE_OF[e.decision.kind]);
    }
    out.push({ at: e.at, fields: fields as FieldValues, states });
  }
  return out;
}

interface RuleEnv {
  defs: Map<string, FieldDef>;
  index: PointIndex;
  title: string | undefined;
}

/** Valeur d'une réponse selon le type de la question : « 5000 » pour un nombre, « true » pour une case ; sinon inchangée (ruleProblems le signale). */
export function coerceAnswer(def: FieldDef | undefined, value: unknown): unknown {
  if (!def || typeof value !== 'string') return value;
  if (def.type === 'number') return value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : value;
  if (def.type === 'boolean') return value === 'true' ? true : value === 'false' ? false : value;
  return value;
}
/** Une condition simple dont la valeur est rendue au type de la question. */
function coerceLeaf(cond: MethodRuleCondition, defs: ReadonlyMap<string, FieldDef>): MethodRuleCondition {
  if ('value' in cond && 'field' in cond && cond.op !== 'at_least') return { ...cond, value: coerceAnswer(defs.get(cond.field), cond.value) } as MethodRuleCondition;
  if (cond.op === 'in') return { ...cond, values: cond.values.map((v) => coerceAnswer(defs.get(cond.field), v)) } as MethodRuleCondition;
  return cond;
}

/** Une condition de règle sur un état du projet. Lève `Unevaluable` quand elle ne peut pas se juger (question ou point disparus, choix absent). */
function holds(cond: MethodRuleCondition, at: { fields: FieldValues; states: States }, env: RuleEnv): boolean {
  switch (cond.op) {
    case 'all':
      return cond.conditions.every((c) => holds(c, at, env));
    case 'any':
      return cond.conditions.some((c) => holds(c, at, env));
    case 'not':
      return !holds(cond.condition, at, env);
    case 'point': {
      if (!env.index.byId.has(cond.point)) throw new Unevaluable('Le point lu par cette règle de la méthode n’existe plus.');
      return (at.states.get(cond.point) ?? 'undecided') === cond.is;
    }
    case 'at_least': {
      const def = env.defs.get(cond.field);
      if (!def) throw new Unevaluable(`La question « ${cond.field} » n’existe plus dans la méthode.`);
      const options = def.type === 'enum' ? (def.options ?? []) : [];
      const wanted = options.findIndex((o) => o.key === cond.value);
      if (wanted < 0) throw new Unevaluable(`« ${def.label} » n’a pas de choix « ${cond.value} ».`);
      const value = at.fields[cond.field];
      const rank = typeof value === 'string' ? options.findIndex((o) => o.key === value) : -1;
      return rank >= wanted;
    }
    default: {
      for (const field of conditionReads(cond).fields) {
        if (field === 'title') {
          if (env.title === undefined) throw new Unevaluable('Le titre du projet n’est pas connu : la règle de la méthode qui le lit ne peut pas être évaluée.');
        } else if (!env.defs.has(field)) throw new Unevaluable(`La question « ${field} » n’existe plus dans la méthode.`);
      }
      return evaluateCondition(coerceLeaf(cond, env.defs) as never, { title: env.title ?? '', state: null, fields: at.fields, category: null }).ok;
    }
  }
}

const KIND_LABEL = (model: MethodModel, def: readonly FieldDef[], kind: RuleTargetKind, id: string): string => {
  if (kind === 'deliverable') return model.deliverables.find((d) => d.id === id)?.label ?? id;
  if (kind === 'meeting') return model.expectedMeetings.find((m) => m.id === id)?.label ?? id;
  if (kind === 'projectField') return def.find((f) => f.key === id)?.label ?? id;
  return pointIndex(model).byId.get(id)?.label ?? id;
};

/** Phrase de contradiction (ARB-I-25) : « obligatoire » l'emporte ; pour « ajouté » contre « retiré », [P] « ajouté » l'emporte. */
export function contradictionText(ruleLabels: readonly string[], targetLabel: string, winner: 'required' | 'include'): string {
  const names = ruleLabels.map((l) => `« ${l} »`);
  const joined = names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : (names[0] ?? '');
  return `Les règles de la méthode ${joined} se contredisent pour « ${targetLabel} » : « ${winner === 'required' ? 'obligatoire' : 'est ajouté'} » l’emporte.`;
}

interface Accumulator {
  requiredBy: RuleCause[];
  optionalBy: RuleCause[];
  includeBy: RuleCause[];
  excludeBy: RuleCause[];
  sinces: (string | null)[];
  includeSinces: (string | null)[];
}

/**
 * Ce que plusieurs règles de la méthode font ensemble à un même élément (ARB-I-25) : « obligatoire » l'emporte sur « facultatif » ;
 * [P] « ajouté » l'emporte sur « retiré », et un élément rendu obligatoire par une règle n'est jamais retiré par une autre.
 * Partagé par l'évaluation et par l'éditeur, qui annonce les contradictions possibles.
 */
export function foldEffects(a: Pick<Accumulator, 'requiredBy' | 'optionalBy' | 'includeBy' | 'excludeBy'>): { required: boolean | null; applies: boolean | null; requiredConflict: boolean; contradiction: boolean } {
  const required = a.requiredBy.length > 0 ? true : a.optionalBy.length > 0 ? false : null;
  const applies = a.includeBy.length > 0 ? true : a.excludeBy.length > 0 && a.requiredBy.length === 0 ? false : null;
  const requiredConflict = a.requiredBy.length > 0 && (a.optionalBy.length > 0 || a.excludeBy.length > 0);
  const includeConflict = a.includeBy.length > 0 && a.excludeBy.length > 0;
  return { required, applies, requiredConflict, contradiction: requiredConflict || includeConflict };
}

/** La règle et l'élément qu'elle vise existaient-ils dans cette version de la méthode ? */
function existedIn(model: MethodModel, rule: ConditionalRule, target: { kind: RuleTargetKind; id: string }): boolean {
  if (!model.conditionalRules.some((r) => r.id === rule.id)) return false;
  if (target.kind === 'deliverable') return model.deliverables.some((d) => d.id === target.id);
  if (target.kind === 'meeting') return model.expectedMeetings.some((m) => m.id === target.id);
  if (target.kind === 'projectField') return model.definition.projectFields.some((f) => f.key === target.id);
  return pointIndex(model).byId.has(target.id);
}

/** Résout les règles de la méthode sur l'état courant du projet. Pure, en lecture : n'écrit rien (critère 4). */
export function resolveRules(model: MethodModel, ctx: RuleContext): RuleResolution {
  const index = pointIndex(model);
  const env: RuleEnv = { defs: new Map(ctx.fieldDefs.map((f) => [f.key, f])), index, title: ctx.title };
  const states = latestStates(ctx.decisions, index);
  const now = { fields: ctx.fields, states };
  const unevaluable: UnevaluableRule[] = [];
  const acc = new Map<string, Accumulator>();
  let timeline: Snapshot[] | null | undefined;

  // Un point lu par une condition n'est jamais visé (ARB-I-07) : défense en profondeur si un fichier le porte quand même (aucune cascade).
  const readPoints = new Set(model.conditionalRules.flatMap((r) => conditionReads(r.when).points));

  /** Depuis quand la condition est vraie sans interruption ; `null` : inconnu. */
  const sinceOf = (rule: ConditionalRule): string | null => {
    if (timeline === undefined) timeline = buildTimeline(ctx, index);
    if (!timeline) return null;
    try {
      let at: string | null = null;
      for (let i = timeline.length - 1; i >= 0; i--) {
        if (!holds(rule.when, timeline[i]!, env)) break;
        at = timeline[i]!.at;
      }
      // Historique et état courant ne se recoupent pas : on ne devine pas une date.
      return at !== null && holds(rule.when, timeline.at(-1)!, env) ? at : null;
    } catch {
      return null;
    }
  };

  /** Instant où la règle ou l'élément visé est apparu par un changement de version de la méthode du projet ; `null` : présent depuis toujours. */
  const introducedAt = (rule: ConditionalRule, target: { kind: RuleTargetKind; id: string }): string | null => {
    const changes = ctx.versionChanges ?? [];
    for (let i = changes.length - 1; i >= 0; i--) {
      const previous = changes[i]!.previous;
      if (previous === null || !existedIn(previous, rule, target)) return changes[i]!.at;
    }
    return null;
  };
  /** La date la plus récente entre l'historique des réponses et l'apparition par changement de version. */
  const later = (a: string | null, b: string | null): string | null => (a === null ? b : b === null ? a : a > b ? a : b);

  for (const rule of model.conditionalRules) {
    let fires: boolean;
    try {
      fires = holds(rule.when, now, env);
    } catch (e) {
      if (!(e instanceof Unevaluable)) throw e;
      const u: UnevaluableRule = { ruleId: rule.id, label: rule.label ?? 'sans nom', reason: e.message };
      unevaluable.push(u);
      ctx.onUnevaluable?.(u);
      continue;
    }
    if (!fires) continue;
    const cause: RuleCause = { ruleId: rule.id, label: rule.label ?? 'sans nom' };
    let since: string | null | undefined;
    for (const effect of rule.then) {
      const { kind, id } = effect.target;
      if (kind === 'point' && readPoints.has(id)) continue;
      const key = `${kind}:${id}`;
      let a = acc.get(key);
      if (!a) acc.set(key, (a = { requiredBy: [], optionalBy: [], includeBy: [], excludeBy: [], sinces: [], includeSinces: [] }));
      if (effect.do === 'require' || effect.do === 'include') {
        since ??= sinceOf(rule);
        const born = later(since, introducedAt(rule, effect.target));
        if (effect.do === 'require') {
          a.requiredBy.push(cause);
          a.sinces.push(born);
        } else {
          a.includeBy.push(cause);
          a.includeSinces.push(born);
        }
      } else if (effect.do === 'make_optional') a.optionalBy.push(cause);
      else a.excludeBy.push(cause);
    }
  }

  const resolved = new Map<string, TargetResolution>();
  const contradictions: RuleResolution['contradictions'] = [];
  for (const [key, a] of acc) {
    const [kind, ...rest] = key.split(':') as [RuleTargetKind, ...string[]];
    const id = rest.join(':');
    const { required, applies, requiredConflict, contradiction } = foldEffects(a);
    const earliest = (list: (string | null)[]): string | null => (list.length === 0 || list.some((s) => s === null) ? null : list.reduce((min, s) => (s! < min! ? s : min))!);
    const since = earliest(a.sinces);
    const appliesSince = earliest(a.includeSinces);
    resolved.set(key, { applies, required, since, appliesSince, requiredBy: a.requiredBy, optionalBy: a.optionalBy, contradiction });
    if (contradiction) {
      const involved = new Set([...a.requiredBy, ...a.optionalBy, ...a.includeBy, ...a.excludeBy].map((c) => c.ruleId));
      const names = model.conditionalRules.filter((r) => involved.has(r.id)).map((r) => r.label ?? 'sans nom');
      contradictions.push({ kind, id, text: contradictionText(names, KIND_LABEL(model, ctx.fieldDefs, kind, id), requiredConflict ? 'required' : 'include') });
    }
  }

  const decidedAt = (c: Checkpoint): string | null => {
    if (c.kind === 'closure') return null;
    if (c.kind === 'reminder') return (c.phaseKey && ctx.phasePassedAt?.[c.phaseKey]) || null;
    const d = ctx.decisions.find((x) => SATISFYING.has(x.kind) && (c.kind === 'point' ? x.pointKey === c.pointId : x.phaseKey === c.phaseKey && !x.pointKey));
    return d?.decidedAt ?? null;
  };

  const pointApplies = (pointId: string, base: boolean): boolean => resolved.get(`point:${pointId}`)?.applies ?? base;

  return {
    of: (kind, id) => resolved.get(`${kind}:${id}`) ?? null,
    pointApplies,
    unevaluable,
    contradictions,
    decidedAt,
    leftBehind: ctx.leftBehind ?? new Map(),
    versionChanges: ctx.versionChanges ?? [],
    nextCheckpoint(m) {
      const step = m.phases.find((p) => p.key === ctx.currentPhaseKey);
      if (!step) return { kind: 'closure', phaseKey: null, pointId: null };
      for (const p of step.points) {
        const satisfied = p.id !== null && (states.get(p.id) === 'approved' || states.get(p.id) === 'derogated');
        if (p.id !== null && p.level === 'required' && pointApplies(p.id, p.appliesByDefault) && !satisfied) return { kind: 'point', phaseKey: step.key, pointId: p.id };
      }
      return step.exit || step.points.length > 0 ? { kind: 'exit', phaseKey: step.key, pointId: null } : { kind: 'closure', phaseKey: null, pointId: null };
    },
  };
}

/** Obligation effective d'un document ou d'une réunion attendus : la méthode, puis les règles ; `null` : l'élément ne s'applique pas. */
function effectiveObligation(
  model: MethodModel,
  rules: RuleResolution | undefined,
  kind: 'deliverable' | 'meeting',
  element: { id: string; phase: string | null; point?: string | undefined; appliesByDefault?: boolean | undefined },
  baseRequired: boolean,
): { required: boolean; checkpoint: Checkpoint; rule?: ObligationRule } | null {
  const baseApplies = element.appliesByDefault !== false;
  const res = rules?.of(kind, element.id) ?? null;
  const applies = res?.applies ?? baseApplies;
  if (!applies) return null;
  // Élément resté derrière le projet au changement de version (SM-26, D-145) : l'élément lui-même, ou l'étape qui le porte quand elle est restée derrière.
  const left = rules?.leftBehind;
  const lb = left && (left.get(`${kind}:${element.id}`) ?? (element.phase ? left.get(`phase:${element.phase}`) : undefined));
  // « Non applicable : projet géré sous la version … » : ne s'applique pas à ce projet ; il compte comme fait, le bilan le dit (`notApplicableLines`).
  if (lb?.decision === 'not_applicable') return null;
  const required = res?.required ?? baseRequired;
  let checkpoint = checkpointOf(model, element);
  // Intégration g39 (ARB-I-08 « point cité, sinon sortie de l'étape ») : un point cité qui ne s'applique pas à ce projet (pas d'office et
  // non ajouté, ou retiré par une règle de la méthode) ne contrôle rien ; l'élément se contrôle alors à la sortie de l'étape, comme un
  // élément détaché d'un point retiré (SM-24). Le moteur, l'écran du projet et l'essai lisent tous ce point de contrôle.
  if (checkpoint.kind === 'point' && checkpoint.pointId !== null) {
    const pt = model.phases.find((p) => p.key === checkpoint.phaseKey)?.points.find((p) => p.id === checkpoint.pointId);
    const ptApplies = pt ? (rules ? rules.pointApplies(checkpoint.pointId, pt.appliesByDefault) : pt.appliesByDefault) : true;
    if (!ptApplies) checkpoint = checkpointOf(model, { phase: element.phase });
  }
  // « À compléter » : attendu au PROCHAIN point (comme une obligation née après coup), rien n'est rouvert ; daté de la décision en vigueur (la reprise, Z13).
  if (lb?.decision === 'complete' && rules) {
    return { required, checkpoint: rules.nextCheckpoint(model), rule: { requiredBy: res?.requiredBy ?? [], optionalBy: res?.optionalBy ?? [], since: lb.decidedAt, late: true, contradiction: res?.contradiction ?? false } };
  }
  // Élément existant devenu obligatoire au changement de version alors que son point de contrôle d'origine est déjà décidé : obligation née après
  // coup, datée du changement, demandée au prochain point ; rien n'est rouvert (décision d'ORCH, réversible, par analogie avec Q-RETROACTIF).
  if (rules && required) {
    const born = becameRequiredByVersion(rules.versionChanges, kind, element.id);
    const decided = born === null ? null : rules.decidedAt(checkpoint);
    if (born !== null && decided !== null && decided < born) {
      return { required, checkpoint: rules.nextCheckpoint(model), rule: { requiredBy: res?.requiredBy ?? [], optionalBy: res?.optionalBy ?? [], since: born, late: true, contradiction: res?.contradiction ?? false } };
    }
  }
  if (!rules || !res) return { required, checkpoint };
  // Née après coup (Q-RETROACTIF) : elle devient obligatoire ALORS que son point de contrôle d'origine était déjà décidé. Le passé est gardé,
  // rien n'est rouvert ; elle s'ajoute au prochain point.
  let late = false;
  // Obligatoire par une règle qui la rend obligatoire, ou parce qu'une règle ajoute un élément obligatoire qui ne s'appliquait pas d'office.
  const byRequire = res.required === true && !(baseApplies && baseRequired);
  const byInclude = res.applies === true && !baseApplies && required;
  let since: string | null = res.since;
  if (byInclude) since = byRequire && res.since !== null && res.appliesSince !== null ? (res.since > res.appliesSince ? res.since : res.appliesSince) : res.appliesSince;
  if ((byRequire || byInclude) && since !== null) {
    const decided = rules.decidedAt(checkpoint);
    if (decided !== null && decided < since) {
      checkpoint = rules.nextCheckpoint(model);
      late = true;
    }
  }
  return { required, checkpoint, rule: { requiredBy: res.requiredBy, optionalBy: res.optionalBy, since, late, contradiction: res.contradiction } };
}

/**
 * Instant du changement de version qui a rendu obligatoire (ou applicable et obligatoire) un élément DÉJÀ présent dans la version précédente
 * (SM-26, relance 1 Z6, par analogie avec Q-RETROACTIF) ; `null` : aucun, ou l'élément est nouveau (il relève alors des éléments restés derrière).
 */
function becameRequiredByVersion(changes: readonly RuleVersionChange[], kind: 'deliverable' | 'meeting', id: string): string | null {
  for (let i = changes.length - 1; i >= 0; i--) {
    const previous = changes[i]!.previous;
    if (previous === null) return null;
    const before = (kind === 'deliverable' ? previous.deliverables : previous.expectedMeetings).find((e) => e.id === id);
    if (!before) return null;
    if (!(before.appliesByDefault !== false && before.obligation === 'required')) return changes[i]!.at;
  }
  return null;
}

/** « (manquant, devenu obligatoire le ‹date›) » pour une obligation née après coup ; rien sinon. */
function lateWords(rule: ObligationRule | undefined, missing: string, became: string): string {
  if (!rule?.late || !rule.since) return '';
  const when = new Date(rule.since);
  // Le jour local de la personne (et non le jour UTC de l'instant).
  const dayText = Number.isNaN(when.getTime()) ? rule.since.slice(0, 10) : toIsoDate(when);
  return isIsoDate(dayText) ? ` (${missing}, ${became} obligatoire le ${formatDateFr(dayText)})` : '';
}


/* ------------------------------------------------------------------ Éléments restés derrière le projet (SM-26, D-145) */

/** État du projet utile pour savoir ce qui est resté derrière lui. */
export interface ProjectProgress {
  /** Statut de chaque étape du projet (`passed`, `active`, `pending`) ; une étape inconnue est à venir. */
  statusOf(phaseKey: string): string;
  /** Étape en cours ; `null` : plus aucune (tout est passé). */
  currentPhase: string | null;
  /** Clés (`‹sorte›:‹identifiant›`) déjà tranchées par une décision en vigueur : jamais redemandées, la décision est reportée telle quelle (D-145, relance 1 Z4/Z7). */
  decided?: ReadonlySet<string> | undefined;
}

const ids = (list: readonly { id: string }[]) => new Set(list.map((x) => x.id));

/**
 * Éléments NOUVEAUX de la version cible restés derrière le projet (Q-MIGRATION, D-145) : une étape non passée placée avant l'étape en cours (ou, quand
 * plus aucune n'est en cours, à la suite), un document, une réunion ou un point de validation neuf dans une étape déjà passée. Ce qui est devant le
 * projet n'en fait pas partie : il le rencontrera. Un élément déjà tranché (décision en vigueur, `progress.decided`) n'est jamais redemandé : sans
 * cela un « non applicable » serait repris par une autre personne au changement suivant (D-145 « la même personne »). Fonction pure ; ne décide rien.
 */
export function leftBehindOf(from: MethodModel, to: MethodModel, progress: ProjectProgress): Omit<LeftBehindItem, 'decision'>[] {
  if (from.phases.length === 0 || to.phases.length === 0) return [];
  const out: Omit<LeftBehindItem, 'decision'>[] = [];
  const decided = progress.decided ?? new Set<string>();
  const index = progress.currentPhase ? to.phases.findIndex((p) => p.key === progress.currentPhase) : -1;
  const before = progress.currentPhase ? (index >= 0 ? to.phases.slice(0, index) : []) : to.phases;
  for (const p of before) {
    if (progress.statusOf(p.key) === 'passed' || decided.has(`phase:${p.key}`)) continue;
    const isNew = !from.phases.some((f) => f.key === p.key);
    const label = p.phase.label;
    const text = progress.currentPhase
      ? `1 étape ${isNew ? 'ajoutée' : 'déplacée'} avant l’étape en cours : ${label}`
      : `1 étape ajoutée après la dernière étape : ${label}`;
    out.push({ key: `phase:${p.key}`, kind: 'phase', label, phaseLabel: null, text });
  }
  const passed = (key: string | null): string | null => {
    const step = key === null ? undefined : to.phases.find((p) => p.key === key);
    return step && progress.statusOf(step.key) === 'passed' ? step.phase.label : null;
  };
  const knownDocs = ids(from.deliverables);
  for (const d of to.deliverables) {
    const where = passed(d.phase);
    if (where !== null && !knownDocs.has(d.id) && d.appliesByDefault !== false && !decided.has(`deliverable:${d.id}`)) out.push({ key: `deliverable:${d.id}`, kind: 'deliverable', label: d.label, phaseLabel: where, text: `Document ajouté à l’étape déjà passée « ${where} » : ${d.label}` });
  }
  const knownMeetings = ids(from.expectedMeetings);
  for (const m of to.expectedMeetings) {
    const where = passed(m.phase);
    if (where !== null && !knownMeetings.has(m.id) && m.appliesByDefault !== false && !decided.has(`meeting:${m.id}`)) out.push({ key: `meeting:${m.id}`, kind: 'meeting', label: m.label, phaseLabel: where, text: `Réunion ajoutée à l’étape déjà passée « ${where} » : ${m.label}` });
  }
  const knownPoints = new Set(from.phases.flatMap((p) => p.points.flatMap((x) => (x.id ? [x.id] : []))));
  for (const step of to.phases) {
    const where = passed(step.key);
    if (where === null) continue;
    for (const pt of step.points) {
      if (pt.id && !knownPoints.has(pt.id) && pt.appliesByDefault && !decided.has(`point:${pt.id}`)) out.push({ key: `point:${pt.id}`, kind: 'point', label: pt.label ?? pt.id, phaseLabel: where, text: `Point de validation ajouté à l’étape déjà passée « ${where} » : ${pt.label ?? pt.id}` });
    }
  }
  return out;
}

/**
 * Décision en vigueur de chaque élément : la dernière ligne de chaque clé. Les lignes d'une migration annulée ne comptent plus (elles restent gardées).
 * `rows` du plus ancien au plus récent.
 */
export function currentLeftBehind<T extends { key: string; migrationReverted?: boolean }>(rows: readonly T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) if (!r.migrationReverted) out.set(r.key, r);
  return out;
}

/** Jour local d'un instant ISO (AAAA-MM-JJ) ; `null` si illisible. */
export function dayOfInstant(at: string | null): string | null {
  if (!at) return null;
  const when = new Date(at);
  const day = Number.isNaN(when.getTime()) ? at.slice(0, 10) : toIsoDate(when);
  return isIsoDate(day) ? day : null;
}

/** Instant du changement de version qui a fait naître un élément absent de la version précédente ; `null` : présent depuis toujours. */
function bornAtVersionChange(changes: readonly RuleVersionChange[], present: (m: MethodModel) => boolean): string | null {
  for (let i = changes.length - 1; i >= 0; i--) {
    const previous = changes[i]!.previous;
    if (previous === null || !present(previous)) return changes[i]!.at;
  }
  return null;
}

/**
 * Obligation effective des documents et réunions attendus, telle que le passage d'étape la lit (SM-26, D4 de SM-22) : un seul calcul, celui des
 * obligations, que l'écran du projet affiche. Une obligation née d'un changement de version est datée de ce changement (relance 1 de SM-22).
 */
export function expectedObligationViews(model: MethodModel, rules: RuleResolution, changes: readonly RuleVersionChange[]): { documents: ExpectedObligationView[]; meetings: ExpectedObligationView[] } {
  const view = (id: string, label: string, phase: string | null, o: { required: boolean; checkpoint: Checkpoint; rule?: ObligationRule | undefined }, present: (m: MethodModel) => boolean): ExpectedObligationView => ({
    id,
    label,
    phase,
    required: o.required,
    checkpoint: { kind: o.checkpoint.kind, phaseKey: o.checkpoint.phaseKey, pointId: o.checkpoint.pointId },
    becameRequiredOn: o.required ? (o.rule?.since ?? bornAtVersionChange(changes, present)) : null,
    late: o.rule?.late === true,
  });
  return {
    documents: deliverableObligations(model, rules).map((o) => view(o.deliverable.id, o.deliverable.label, o.deliverable.phase, o, (m) => m.deliverables.some((d) => d.id === o.deliverable.id))),
    meetings: meetingObligations(model, rules).map((o) => view(o.meeting.id, o.meeting.label, o.meeting.phase, o, (m) => m.expectedMeetings.some((e) => e.id === o.meeting.id))),
  };
}

/** Lignes du bilan pour les éléments « non applicables » validés (D-145) : ils comptent comme faits ; la décision en est la preuve, avec la version. */
export function notApplicableLines(effects: ReadonlyMap<string, LeftBehindEffect>, labelOf: (key: string) => string): CheckResult[] {
  return [...effects.entries()]
    .filter(([, e]) => e.decision === 'not_applicable')
    .map(([key, e]) => ({
      message: `Non applicable : projet géré sous la version ${e.version}`,
      ok: true,
      detail: `${labelOf(key) || e.label} — validé par ${e.by} le ${formatDateFr(dayOfInstant(e.decidedAt) ?? e.decidedAt.slice(0, 10))}.`,
      failing: [],
    }));
}

/**
 * Obligations reconstruites depuis la vue du noyau (`phases.overview.expected`) : l'écran du projet montre ce que le passage d'étape lit, sans
 * recalculer les règles de la méthode (D4 de SM-22). Un élément que la vue ne cite pas ne s'applique pas à ce projet. Fonctions pures.
 */
const ruleOf = (v: ExpectedObligationView): ObligationRule | undefined => (v.becameRequiredOn || v.late ? { requiredBy: [], optionalBy: [], since: v.becameRequiredOn, late: v.late, contradiction: false } : undefined);

export function deliverableObligationsFromViews(model: MethodModel, views: readonly ExpectedObligationView[]): DeliverableObligation[] {
  const categories = new Map(model.deliverableCategories.map((c) => [c.id, c.label]));
  return views.flatMap((v) => {
    const d = model.deliverables.find((x) => x.id === v.id);
    if (!d) return [];
    const rule = ruleOf(v);
    return [{ deliverable: d, required: v.required, checkpoint: { ...v.checkpoint }, categoryLabel: (d.category && categories.get(d.category)) || null, ...(rule ? { rule } : {}) }];
  });
}

export function meetingObligationsFromViews(model: MethodModel, views: readonly ExpectedObligationView[]): MeetingObligation[] {
  return views.flatMap((v) => {
    const m = model.expectedMeetings.find((x) => x.id === v.id);
    if (!m) return [];
    const rule = ruleOf(v);
    return [{ meeting: m, required: v.required, checkpoint: { ...v.checkpoint }, ...(rule ? { rule } : {}) }];
  });
}

/** « devenu obligatoire le ‹date› » (jour local) pour une obligation qui a une date de naissance ; texte vide sinon. */
export function becameRequiredText(view: Pick<ExpectedObligationView, 'required' | 'becameRequiredOn'>, became: string): string {
  const day = view.required ? dayOfInstant(view.becameRequiredOn) : null;
  return day ? `${became} obligatoire le ${formatDateFr(day)}` : '';
}
