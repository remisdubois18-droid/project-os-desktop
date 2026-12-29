/**
 * Changements proposés par l'assistant IA dans une conversation sur un projet (chantier ASSISTANT-IA-ACTIONS, D-324).
 * Fonctions **pures** : consignes envoyées au modèle et lecture de sa réponse.
 *
 * L'assistant ne modifie rien. Il peut seulement proposer, dans sa réponse, au plus `ASK_PROPOSALS_MAX` changements :
 * - **créer** un élément d'un type proposable (action, décision, risque : traits `PROPOSABLE_TRAITS`) avec un titre et,
 *   si le type les prévoit, une description et une échéance ;
 * - **changer l'état** d'un élément envoyé (référence vérifiée) ;
 * - **changer l'échéance** d'un élément envoyé (référence vérifiée, type qui porte le rôle `due`) ;
 * - **désigner un responsable** (D-332) : à la création, ou pour un élément envoyé (référence vérifiée), dans le champ
 *   « personne » du rôle `assignee`, et seulement parmi les fiches de personnes (D-319) dont la liste est partie avec la
 *   demande (classe « Personnes » cochée). Un nom hors de cette liste n'est jamais repris ni inscrit.
 *
 * Chaque changement retenu devient une proposition du noyau (`proposals.create`, source `ai`, D-08) que la personne
 * accepte ou rejette ; rien n'entre dans le projet sans elle. Une référence qui n'a pas été envoyée, un type ou un état
 * inconnu, une date invalide : le changement est écarté et un avertissement le dit (jamais deviné).
 */
import type { FieldValues, Proposal } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef, Trait } from '../contracts/method';
import { PERSON_NAME_MAX } from '../people';
import { addDays, isIsoDate } from '../domain/dates';
import { findType, findWorkflow, roleField } from '../domain/method-model';
import { dueField as dueFieldOf } from '../domain/work-due';
import { foldText } from '../domain/text';
import { extractJsonObject } from './assistants';
import { READER_APPS, READER_LABELS, type ReaderApp } from './reading/tools';

/** Nombre maximal de changements lus dans une réponse (les suivants sont écartés, avec un avertissement). */
export const ASK_PROPOSALS_MAX = 5;
/** Usages des types que l'assistant peut proposer de créer. */
export const PROPOSABLE_TRAITS: readonly Trait[] = ['action', 'decision', 'risk'];
export const TITLE_MAX = 200;
const DESCRIPTION_MAX = 2000;
export const REASON_MAX = 500;
/** Nombre maximal de personnes nommées dans les consignes (D-332) ; au-delà, la liste est coupée et c'est dit au modèle. */
export const ASK_PEOPLE_MAX = 100;
/** Longueur maximale de la ligne qui nomme les personnes (sous la borne d'une ligne de consigne du paquet, 4 000 signes). */
const PEOPLE_LINE_MAX = 3500;

/**
 * Personne que l'assistant peut désigner comme responsable (D-332) : fiche de la liste des personnes (D-319), avec ses autres
 * écritures (fusions confirmées). Seules partent les fiches dont le nom figure déjà dans un champ « personne » des éléments
 * envoyés (ce que couvre la classe « Personnes ») : jamais toute la liste de l'espace.
 */
export interface AskPersonChoice {
  name: string;
  aliases: readonly string[];
}

/** Champ « responsable » d'un type : le champ du rôle `assignee`, s'il est de type « personne » ; sinon aucun. */
export function assigneeField(type: ObjectTypeDef | undefined): FieldDef | undefined {
  const f = roleField(type, 'assignee');
  return f && f.type === 'person' ? f : undefined;
}

/**
 * Fiche désignée par un nom écrit dans la réponse : nom ou autre écriture identique (espaces de bord retirés, règle `sameName`
 * de D-319) ; à défaut, une seule fiche dont le nom ou une autre écriture se lit pareil sans casse ni accents. Rien d'autre :
 * deux fiches possibles, ou aucune, et le nom n'est pas repris (jamais deviné).
 */
export function matchPerson(people: readonly AskPersonChoice[], written: string): string | null {
  const w = written.trim();
  const exact = people.find((p) => p.name.trim() === w || p.aliases.some((a) => a.trim() === w));
  if (exact) return exact.name;
  const near = people.filter((p) => same(p.name, w) || p.aliases.some((a) => same(a, w)));
  return near.length === 1 ? near[0]!.name : null;
}

/** Ligne des consignes qui nomme les personnes (au plus `ASK_PEOPLE_MAX`, sous `PEOPLE_LINE_MAX` signes). */
function peopleLine(people: readonly AskPersonChoice[]): string {
  const head = 'Personnes que tu peux désigner comme responsable (écris le nom exactement ainsi) : ';
  const names: string[] = [];
  let length = head.length;
  for (const p of people.slice(0, ASK_PEOPLE_MAX)) {
    const n = p.name.replace(/\s+/g, ' ').trim();
    if (length + n.length + 2 > PEOPLE_LINE_MAX) break;
    names.push(n);
    length += n.length + 2;
  }
  const cut = names.length < people.length ? ' Liste coupée : ne désigne personne d’autre.' : '';
  return `${head}${names.join(', ')}.${cut}`;
}

/**
 * Début fixe de l'extrait source d'une proposition née d'une conversation : écrit par Project OS seul, il distingue ces
 * propositions de celles de l'assistant « Réunion — actions » (validées dans leur propre écran) et ne peut jamais être lu
 * comme la ligne de provenance d'une réunion (`readAssistantHeader`).
 */
export const ASK_PROPOSAL_EXCERPT_PREFIX = 'Conversation avec l’assistant IA';

/** Extrait source gardé avec la proposition : début fixe, puis la raison donnée par l'assistant (une ligne). */
export function askProposalExcerpt(reason: string | null): string {
  const r = reason ? reason.replace(/\s+/g, ' ').trim() : '';
  return r ? `${ASK_PROPOSAL_EXCERPT_PREFIX} : ${r}` : ASK_PROPOSAL_EXCERPT_PREFIX;
}

/** Même début fixe, pour une proposition déposée par l'application Claude ou ChatGPT de ce poste (D-1140). */
const appPrefix = (app: ReaderApp): string => `Proposé depuis l’application ${READER_LABELS[app]}`;
export function appProposalExcerpt(app: ReaderApp, reason: string | null): string {
  const r = reason ? reason.replace(/\s+/g, ' ').trim() : '';
  return r ? `${appPrefix(app)} : ${r}` : appPrefix(app);
}
/** Application qui a déposé la proposition ; `null` : elle vient d'ailleurs. */
export function proposingApp(p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>): ReaderApp | null {
  return p.sourceKind === 'ai' && p.sourceExcerpt ? (READER_APPS.find((app) => p.sourceExcerpt!.startsWith(appPrefix(app))) ?? null) : null;
}

/** Début fixe d'une proposition validable partout, y compris dans « Propositions » : née d'une conversation, ou déposée par une application. */
function fixedStart(p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>): string | null {
  const app = proposingApp(p);
  if (app) return appPrefix(app);
  return p.sourceKind === 'ai' && p.sourceExcerpt?.startsWith(ASK_PROPOSAL_EXCERPT_PREFIX) ? ASK_PROPOSAL_EXCERPT_PREFIX : null;
}
export function isAskProposal(p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>): boolean {
  return fixedStart(p) !== null;
}

/** Raison donnée par l'assistant pour une proposition née d'une conversation ; `null` sans raison ou pour une autre source. */
export function askProposalReason(p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>): string | null {
  const start = fixedStart(p);
  if (start === null) return null;
  const rest = p.sourceExcerpt!.slice(start.length);
  return rest.startsWith(' : ') && rest.length > 3 ? rest.slice(3) : null;
}

/** Types que l'assistant peut proposer de créer, dans l'ordre de la méthode. */
export function proposableTypes(method: MethodDefinition): ObjectTypeDef[] {
  return method.objectTypes.filter((t) => t.traits.some((x) => PROPOSABLE_TRAITS.includes(x)));
}

/**
 * Consignes envoyées au modèle pour proposer des changements (texte fixe et structure de la méthode, aucune donnée d'un
 * élément). `typeKeys` : types dont des éléments partent dans la demande (états et échéances qu'il peut viser).
 * `people` (D-332, facultatif) : fiches qu'il peut désigner comme responsable — passées seulement quand la classe
 * « Personnes » part avec la demande ; absentes ou vides, aucune consigne de responsable n'est donnée.
 */
export function proposalInstructions(method: MethodDefinition, typeKeys: readonly string[], people: readonly AskPersonChoice[] = []): string[] {
  const creatable = proposableTypes(method);
  const withStates = typeKeys
    .map((k) => findType(method, k))
    .filter((t): t is ObjectTypeDef => !!t)
    .map((t) => ({ t, states: findWorkflow(method, t.key)?.states ?? [] }))
    .filter((x) => x.states.length > 0);
  const withDue = typeKeys.map((k) => findType(method, k)).filter((t): t is ObjectTypeDef => !!t && !!dueFieldOf(method, t.key));
  // Responsable (D-332) : seulement avec une liste de personnes, sur les types dont le rôle `assignee` est un champ « personne ».
  const assignable = people.length > 0;
  const createWithAssignee = assignable ? creatable.filter((t) => !!assigneeField(t)) : [];
  const withAssignee = assignable ? typeKeys.map((k) => findType(method, k)).filter((t): t is ObjectTypeDef => !!t && !!assigneeField(t)) : [];
  if (!creatable.length && !withStates.length && !withDue.length && !withAssignee.length) return [];
  const createResponsible = createWithAssignee.length ? ', "responsable": "nom d’une personne de la liste (facultatif)"' : '';
  const natures = [
    ...(creatable.length ? [`{"nature": "creer", "type": "libellé du type", "titre": "…", "description": "… (facultatif)", "echeance": "AAAA-MM-JJ (facultatif)"${createResponsible}, "pourquoi": "…"}`] : []),
    ...(withStates.length ? ['{"nature": "etat", "reference": "A-12", "etat": "libellé de l’état visé", "pourquoi": "…"}'] : []),
    ...(withDue.length ? ['{"nature": "echeance", "reference": "A-12", "echeance": "AAAA-MM-JJ", "pourquoi": "…"}'] : []),
    ...(withAssignee.length ? ['{"nature": "responsable", "reference": "A-12", "responsable": "nom d’une personne de la liste", "pourquoi": "…"}'] : []),
  ];
  const responsibleTypes = [...new Set([...createWithAssignee, ...withAssignee].map((t) => t.label))];
  return [
    `Tu ne modifies rien toi-même. Si la question le demande, ou si un changement découle directement de ta réponse, tu peux proposer au plus ${ASK_PROPOSALS_MAX} changements ; la personne les validera un par un. Sinon, n’en propose aucun.`,
    `Pour cela, ajoute au JSON une clé "changements" : une liste dont chaque entrée est l’une de : ${natures.join(' ; ')}.`,
    ...(creatable.length ? [`Types que tu peux créer : ${creatable.map((t) => t.label).join(', ')}.`] : []),
    ...withStates.map((x) => `États possibles pour « ${x.t.label} » : ${x.states.map((s) => s.label).join(', ')}.`),
    ...(withDue.length ? [`Types qui ont une échéance : ${withDue.map((t) => t.label).join(', ')}.`] : []),
    ...(responsibleTypes.length
      ? [
          `Types qui ont un responsable : ${responsibleTypes.join(', ')}.`,
          peopleLine(people),
          'Ne propose un responsable que parmi ces personnes, et seulement si les données ou la question le justifient ; sinon, n’en propose pas.',
        ]
      : []),
    'Une référence doit être l’une de celles des données. N’invente ni type, ni état, ni référence, ni personne.',
  ];
}

/** Changement lu dans la réponse, prêt à devenir une proposition du noyau. */
export type AskProposalDraft =
  | { kind: 'create'; typeKey: string; title: string; fields: FieldValues; reason: string | null }
  | { kind: 'transition'; ref: string; itemId: string; typeKey: string; to: string; reason: string | null }
  | { kind: 'update'; ref: string; itemId: string; typeKey: string; fields: FieldValues; reason: string | null };

export interface ReadAskProposalsOptions {
  method: MethodDefinition;
  /** Jour du poste (AAAA-MM-JJ) : une échéance trop loin de lui est une erreur d'année, jamais reprise. */
  today: string;
  /** Éléments envoyés : seule une de ces références peut être visée. */
  entries: readonly { ref: string; itemId: string | null; typeKey?: string | undefined }[];
  /** Fiches nommées dans les consignes (D-332) : seul un de ces noms peut devenir responsable ; absentes, aucun responsable n'est repris. */
  people?: readonly AskPersonChoice[] | undefined;
}

export interface ReadAskProposals {
  drafts: AskProposalDraft[];
  /** Avertissements rendus à la personne (ils peuvent citer un titre ou une référence de la réponse). */
  warnings: string[];
  /** Nombre de changements écartés (forme gardée dans la trace, sans contenu). */
  dropped: number;
}

/** Échéances reprises : de cinq ans avant à dix ans après le jour du poste. */
const DUE_YEARS = { before: 5, after: 10 };
export const likelyDue = (due: string, today: string): boolean => due >= addDays(today, -366 * DUE_YEARS.before) && due <= addDays(today, 366 * DUE_YEARS.after);

/** Ce qu'un changement règle, et la valeur qu'il lui donne : deux valeurs pour la même chose se contredisent. */
function aimOf(d: AskProposalDraft): { what: string; value: string; about: string } {
  if (d.kind === 'create') return { what: JSON.stringify(['create', d.typeKey, foldText(d.title), d.fields]), value: '', about: '' };
  if (d.kind === 'transition') return { what: JSON.stringify([d.itemId, 'état']), value: d.to, about: `[${d.ref}] : deux états différents proposés` };
  const [field, value] = Object.entries(d.fields)[0] ?? ['', null];
  return { what: JSON.stringify([d.itemId, field]), value: JSON.stringify(value), about: `[${d.ref}] : deux ${typeof value === 'string' && isIsoDate(value) ? 'échéances différentes proposées' : 'responsables différents proposés'}` };
}

/** Un même changement écrit deux fois compte une fois ; ceux qui se contredisent sont tous écartés : la personne n'a pas à deviner lequel est bon. */
function withoutContradictions(all: readonly AskProposalDraft[], drop: (why: string) => void): AskProposalDraft[] {
  const values = new Map<string, Set<string>>();
  for (const d of all) {
    const { what, value } = aimOf(d);
    values.set(what, (values.get(what) ?? new Set<string>()).add(value));
  }
  const seen = new Set<string>();
  return all.filter((d) => {
    const { what, about } = aimOf(d);
    const first = !seen.has(what);
    seen.add(what);
    const against = values.get(what)!.size > 1;
    if (against && first) drop(`${about}, changement écarté.`);
    return first && !against;
  });
}

export const text = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u0008\u000B-\u001F\u007F‪-‮⁦-⁩]/g, '').trim();
  return s ? s.slice(0, max) : null;
};
export const oneLine = (v: unknown, max: number): string | null => {
  const s = text(v, max);
  return s ? s.replace(/\s+/g, ' ') : null;
};
export const bareRef = (v: unknown): string | null => {
  const s = oneLine(v, 80);
  if (!s) return null;
  const m = /^\[(.*)\]$/.exec(s);
  return (m ? m[1]! : s).trim() || null;
};
const same = (a: string, b: string) => foldText(a.trim()) === foldText(b.trim());

/** Lit la clé `changements` de la réponse du modèle (texte déjà retraduit sur le poste). Aucune clé : aucun changement. */
export function readAskProposals(raw: string, options: ReadAskProposalsOptions): ReadAskProposals {
  const json = extractJsonObject(raw);
  const list = json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, unknown>).changements : undefined;
  if (list === undefined || list === null) return { drafts: [], warnings: [], dropped: 0 };
  if (!Array.isArray(list)) return { drafts: [], warnings: ['Changements proposés illisibles : aucun n’a été retenu.'], dropped: 1 };
  const { method } = options;
  const people = options.people ?? [];
  const known = new Map(options.entries.filter((e) => e.itemId).map((e) => [e.ref, e]));
  const creatable = proposableTypes(method);
  const drafts: AskProposalDraft[] = [];
  const warnings: string[] = [];
  let dropped = 0;
  const drop = (why: string) => {
    dropped++;
    warnings.push(why);
  };
  if (list.length > ASK_PROPOSALS_MAX) {
    dropped += list.length - ASK_PROPOSALS_MAX;
    warnings.push(`Seuls les ${ASK_PROPOSALS_MAX} premiers changements proposés ont été retenus.`);
  }
  for (const [i, entry] of list.slice(0, ASK_PROPOSALS_MAX).entries()) {
    const n = i + 1;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      drop(`Changement n° ${n} illisible : écarté.`);
      continue;
    }
    const e = entry as Record<string, unknown>;
    const nature = oneLine(e.nature, 20);
    const reason = oneLine(e.pourquoi, REASON_MAX);
    if (nature && same(nature, 'creer')) {
      const typeName = oneLine(e.type, 120);
      const type = typeName ? creatable.find((t) => same(t.label, typeName) || t.key === typeName) : undefined;
      if (!type) {
        drop(`Changement n° ${n} : type « ${typeName ?? '—'} » qu’on ne peut pas proposer de créer, écarté.`);
        continue;
      }
      const title = oneLine(e.titre, TITLE_MAX);
      if (!title) {
        drop(`Changement n° ${n} : création sans titre, écartée.`);
        continue;
      }
      const fields: FieldValues = {};
      const description = text(e.description, DESCRIPTION_MAX);
      const descField = roleField(type, 'description');
      if (description && descField && (descField.type === 'longtext' || descField.type === 'text')) fields[descField.key] = descField.type === 'text' ? description.replace(/\s+/g, ' ') : description;
      const due = oneLine(e.echeance, 20);
      const dueField = dueFieldOf(method, type.key);
      if (due) {
        if (!isIsoDate(due)) warnings.push(`« ${title} » : échéance « ${due} » illisible, non reprise.`);
        else if (!likelyDue(due, options.today)) warnings.push(`« ${title} » : échéance « ${due} » trop éloignée, non reprise.`);
        else if (dueField) fields[dueField.key] = due;
      }
      const who = oneLine(e.responsable, PERSON_NAME_MAX);
      const whoField = assigneeField(type);
      if (who && whoField && people.length) {
        const name = matchPerson(people, who);
        if (name) fields[whoField.key] = name;
        else warnings.push(`« ${title} » : responsable « ${who} » absent de la liste des personnes, non repris.`);
      } else if (who) warnings.push(`« ${title} » : responsable « ${who} » non repris.`);
      drafts.push({ kind: 'create', typeKey: type.key, title, fields, reason });
      continue;
    }
    if (nature && (same(nature, 'etat') || same(nature, 'echeance') || same(nature, 'responsable'))) {
      const ref = bareRef(e.reference);
      const target = ref ? known.get(ref) : undefined;
      if (!ref || !target?.itemId || !target.typeKey) {
        drop(`Changement n° ${n} : référence « ${ref ?? '—'} » absente des données envoyées, écarté.`);
        continue;
      }
      const type = findType(method, target.typeKey);
      if (same(nature, 'etat')) {
        const wanted = oneLine(e.etat, 120);
        const state = wanted ? findWorkflow(method, target.typeKey)?.states.find((s) => same(s.label, wanted) || s.key === wanted) : undefined;
        if (!state) {
          drop(`Changement n° ${n} : état « ${wanted ?? '—'} » inconnu pour [${ref}], écarté.`);
          continue;
        }
        drafts.push({ kind: 'transition', ref, itemId: target.itemId, typeKey: target.typeKey, to: state.key, reason });
      } else if (same(nature, 'responsable')) {
        const whoField = assigneeField(type);
        if (!whoField || !people.length) {
          drop(`Changement n° ${n} : [${ref}] : aucun responsable ne peut être proposé, écarté.`);
          continue;
        }
        const who = oneLine(e.responsable, PERSON_NAME_MAX);
        const name = who ? matchPerson(people, who) : null;
        if (!name) {
          drop(`Changement n° ${n} : responsable « ${who ?? '—'} » absent de la liste des personnes pour [${ref}], écarté.`);
          continue;
        }
        drafts.push({ kind: 'update', ref, itemId: target.itemId, typeKey: target.typeKey, fields: { [whoField.key]: name }, reason });
      } else {
        const due = oneLine(e.echeance, 20);
        const dueField = dueFieldOf(method, target.typeKey);
        if (!dueField) {
          drop(`Changement n° ${n} : [${ref}] n’a pas d’échéance, écarté.`);
          continue;
        }
        if (!due || !isIsoDate(due)) {
          drop(`Changement n° ${n} : échéance « ${due ?? '—'} » illisible pour [${ref}], écarté.`);
          continue;
        }
        if (!likelyDue(due, options.today)) {
          drop(`Changement n° ${n} : échéance « ${due} » trop éloignée pour [${ref}], écarté.`);
          continue;
        }
        drafts.push({ kind: 'update', ref, itemId: target.itemId, typeKey: target.typeKey, fields: { [dueField.key]: due }, reason });
      }
      continue;
    }
    drop(`Changement n° ${n} : nature « ${nature ?? '—'} » inconnue, écarté.`);
  }
  const kept = withoutContradictions(drafts, drop);
  return { drafts: kept, warnings, dropped };
}
