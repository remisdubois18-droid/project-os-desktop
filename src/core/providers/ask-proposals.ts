/**
 * Changements proposés par l'assistant IA dans une conversation sur un projet (chantier ASSISTANT-IA-ACTIONS, D-324).
 * Fonctions **pures** : consignes envoyées au modèle et lecture de sa réponse.
 *
 * L'assistant ne modifie rien. Il peut seulement proposer, dans sa réponse, au plus `ASK_PROPOSALS_MAX` changements :
 * - **créer** un élément d'un type proposable (action, décision, risque : traits `PROPOSABLE_TRAITS`) avec un titre et,
 *   si le type les prévoit, une description et une échéance ;
 * - **changer l'état** d'un élément envoyé (référence vérifiée) ;
 * - **changer l'échéance** d'un élément envoyé (référence vérifiée, type qui porte le rôle `due`).
 *
 * Chaque changement retenu devient une proposition du noyau (`proposals.create`, source `ai`, D-08) que la personne
 * accepte ou rejette ; rien n'entre dans le projet sans elle. Une référence qui n'a pas été envoyée, un type ou un état
 * inconnu, une date invalide : le changement est écarté et un avertissement le dit (jamais deviné).
 */
import type { FieldValues, Proposal } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, Trait } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { findType, findWorkflow, roleField } from '../domain/method-model';
import { foldText } from '../domain/text';
import { extractJsonObject } from './assistants';

/** Nombre maximal de changements lus dans une réponse (les suivants sont écartés, avec un avertissement). */
export const ASK_PROPOSALS_MAX = 5;
/** Usages des types que l'assistant peut proposer de créer. */
export const PROPOSABLE_TRAITS: readonly Trait[] = ['action', 'decision', 'risk'];
const TITLE_MAX = 200;
const DESCRIPTION_MAX = 2000;
const REASON_MAX = 500;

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

/** Vrai pour une proposition née d'une conversation avec l'assistant IA (validable partout, y compris dans « Propositions »). */
export function isAskProposal(p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>): boolean {
  return p.sourceKind === 'ai' && !!p.sourceExcerpt && p.sourceExcerpt.startsWith(ASK_PROPOSAL_EXCERPT_PREFIX);
}

/** Raison donnée par l'assistant pour une proposition née d'une conversation ; `null` sans raison ou pour une autre source. */
export function askProposalReason(p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>): string | null {
  if (!isAskProposal(p)) return null;
  const rest = p.sourceExcerpt!.slice(ASK_PROPOSAL_EXCERPT_PREFIX.length);
  return rest.startsWith(' : ') && rest.length > 3 ? rest.slice(3) : null;
}

/** Types que l'assistant peut proposer de créer, dans l'ordre de la méthode. */
export function proposableTypes(method: MethodDefinition): ObjectTypeDef[] {
  return method.objectTypes.filter((t) => t.traits.some((x) => PROPOSABLE_TRAITS.includes(x)));
}

/**
 * Consignes envoyées au modèle pour proposer des changements (texte fixe et structure de la méthode, aucune donnée d'un
 * élément). `typeKeys` : types dont des éléments partent dans la demande (états et échéances qu'il peut viser).
 */
export function proposalInstructions(method: MethodDefinition, typeKeys: readonly string[]): string[] {
  const creatable = proposableTypes(method);
  const withStates = typeKeys
    .map((k) => findType(method, k))
    .filter((t): t is ObjectTypeDef => !!t)
    .map((t) => ({ t, states: findWorkflow(method, t.key)?.states ?? [] }))
    .filter((x) => x.states.length > 0);
  const withDue = typeKeys.map((k) => findType(method, k)).filter((t): t is ObjectTypeDef => !!t && !!roleField(t, 'due'));
  if (!creatable.length && !withStates.length && !withDue.length) return [];
  const natures = [
    ...(creatable.length ? ['{"nature": "creer", "type": "libellé du type", "titre": "…", "description": "… (facultatif)", "echeance": "AAAA-MM-JJ (facultatif)", "pourquoi": "…"}'] : []),
    ...(withStates.length ? ['{"nature": "etat", "reference": "A-12", "etat": "libellé de l’état visé", "pourquoi": "…"}'] : []),
    ...(withDue.length ? ['{"nature": "echeance", "reference": "A-12", "echeance": "AAAA-MM-JJ", "pourquoi": "…"}'] : []),
  ];
  return [
    `Tu ne modifies rien toi-même. Si la question le demande, ou si un changement découle directement de ta réponse, tu peux proposer au plus ${ASK_PROPOSALS_MAX} changements ; la personne les validera un par un. Sinon, n’en propose aucun.`,
    `Pour cela, ajoute au JSON une clé "changements" : une liste dont chaque entrée est l’une de : ${natures.join(' ; ')}.`,
    ...(creatable.length ? [`Types que tu peux créer : ${creatable.map((t) => t.label).join(', ')}.`] : []),
    ...withStates.map((x) => `États possibles pour « ${x.t.label} » : ${x.states.map((s) => s.label).join(', ')}.`),
    ...(withDue.length ? [`Types qui ont une échéance : ${withDue.map((t) => t.label).join(', ')}.`] : []),
    'Une référence doit être l’une de celles des données. N’invente ni type, ni état, ni référence.',
  ];
}

/** Changement lu dans la réponse, prêt à devenir une proposition du noyau. */
export type AskProposalDraft =
  | { kind: 'create'; typeKey: string; title: string; fields: FieldValues; reason: string | null }
  | { kind: 'transition'; ref: string; itemId: string; typeKey: string; to: string; reason: string | null }
  | { kind: 'update'; ref: string; itemId: string; typeKey: string; fields: FieldValues; reason: string | null };

export interface ReadAskProposalsOptions {
  method: MethodDefinition;
  /** Éléments envoyés : seule une de ces références peut être visée. */
  entries: readonly { ref: string; itemId: string | null; typeKey?: string | undefined }[];
}

export interface ReadAskProposals {
  drafts: AskProposalDraft[];
  /** Avertissements rendus à la personne (ils peuvent citer un titre ou une référence de la réponse). */
  warnings: string[];
  /** Nombre de changements écartés (forme gardée dans la trace, sans contenu). */
  dropped: number;
}

const text = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u0008\u000B-\u001F\u007F‪-‮⁦-⁩]/g, '').trim();
  return s ? s.slice(0, max) : null;
};
const oneLine = (v: unknown, max: number): string | null => {
  const s = text(v, max);
  return s ? s.replace(/\s+/g, ' ') : null;
};
const bareRef = (v: unknown): string | null => {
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
      const dueField = roleField(type, 'due');
      if (due) {
        if (!isIsoDate(due)) warnings.push(`« ${title} » : échéance « ${due} » illisible, non reprise.`);
        else if (dueField) fields[dueField.key] = due;
      }
      drafts.push({ kind: 'create', typeKey: type.key, title, fields, reason });
      continue;
    }
    if (nature && (same(nature, 'etat') || same(nature, 'echeance'))) {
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
      } else {
        const due = oneLine(e.echeance, 20);
        const dueField = roleField(type, 'due');
        if (!dueField) {
          drop(`Changement n° ${n} : [${ref}] n’a pas d’échéance, écarté.`);
          continue;
        }
        if (!due || !isIsoDate(due)) {
          drop(`Changement n° ${n} : échéance « ${due ?? '—'} » illisible pour [${ref}], écarté.`);
          continue;
        }
        drafts.push({ kind: 'update', ref, itemId: target.itemId, typeKey: target.typeKey, fields: { [dueField.key]: due }, reason });
      }
      continue;
    }
    drop(`Changement n° ${n} : nature « ${nature ?? '—'} » inconnue, écarté.`);
  }
  return { drafts, warnings, dropped };
}
