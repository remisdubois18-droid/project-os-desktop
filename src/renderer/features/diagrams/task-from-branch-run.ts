/**
 * Suite « Créer une tâche depuis une branche » (chantier SCHEMAS, **T2b : ajout de la coordination, retirable sans reprise du
 * reste**), sans React. Modèle : `features/projects/views/case-convert-run.ts` — `call` injecté, ne lève jamais, tout échec est
 * dans `failures`. Deux opérations existantes, écrites **en un seul lot** par l'écran (DATA-01, D-351 : `runAtomically` dans `TaskFromBranch.tsx`) :
 *   (a) `items.create` : un seul chemin de création d'une tâche ; type choisi par la personne, titre = libellé de la branche ;
 *   (b) `documents.saveDiagramVersion` : nouvelle version du schéma, la branche portant l'identifiant de la tâche.
 * Si (b) échoue, le lot est annulé : la tâche n'est pas créée et le schéma ne change pas. Sans lot (essais), la tâche existe quand même : le
 * modèle relié est rendu à l'écran, qui peut encore l'enregistrer.
 * Aucune hiérarchie : une branche « fille » ne crée pas de sous-tâche.
 *
 * Pour retirer T2b : supprimer ce fichier, `TaskFromBranch.tsx`, la ligne `nodeActions` de `extras.tsx`, leurs essais
 * (`schemas-t2b-*`), « items.create » dans la liste fermée de `schemas-t2-garde-paquets`, et le paragraphe du guide.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import type { DiagramModel } from '../../../core/diagrams';
import { setNodeItem, type OpResult } from './model-ops';

export type BranchCall = (method: string, params: unknown) => Promise<unknown>;

export interface BranchFailure {
  stage: 'create' | 'save';
  message: string;
  code: string | null;
}

export interface TaskFromBranchResult {
  /** La tâche créée ; `null` si la création n'a pas eu lieu (rien n'est écrit). */
  item: { id: string; ref: string; title: string } | null;
  /** `true` : la version enregistrée du schéma porte le lien. */
  linked: boolean;
  /** Numéro et identifiant de la version enregistrée, ou `null`. */
  version: number | null;
  versionId: string | null;
  /** Schéma avec la branche reliée (tâche créée), enregistré ou non ; `null` si la tâche n'a pas été créée. */
  model: DiagramModel | null;
  failures: BranchFailure[];
}

export interface TaskFromBranchParams {
  projectId: string;
  documentId: string;
  baseVersion: number;
  baseVersionId: string;
  model: DiagramModel;
  nodeId: string;
  typeKey: string;
}

function failureOf(stage: BranchFailure['stage'], e: unknown): BranchFailure {
  const err = e as { message?: unknown; code?: unknown } | null;
  return { stage, message: typeof err?.message === 'string' && err.message !== '' ? err.message : 'Échec inattendu.', code: typeof err?.code === 'string' ? err.code : null };
}

/** Types proposés pour la tâche : ceux de la méthode du projet, hors documents et réunions. Aucun type n'est écrit en dur. */
export function branchTaskTypes(method: MethodDefinition): { key: string; label: string }[] {
  return method.objectTypes.filter((t) => !t.traits.includes('document') && !t.traits.includes('meeting')).map((t) => ({ key: t.key, label: t.label }));
}

/** Mot de la personne pour un nœud : une étape dans une procédure, une branche dans une carte d'idées. */
export type NodeWord = 'branche' | 'étape';
export const nodeWord = (model: Pick<DiagramModel, 'kind'>): NodeWord => (model.kind === 'procedure' ? 'étape' : 'branche');
export const theNode = (word: NodeWord) => (word === 'étape' ? 'l’étape' : 'la branche');

export async function runTaskFromBranch(call: BranchCall, p: TaskFromBranchParams): Promise<TaskFromBranchResult> {
  const result: TaskFromBranchResult = { item: null, linked: false, version: null, versionId: null, model: null, failures: [] };
  const stop = (message: string): TaskFromBranchResult => ({ ...result, failures: [{ stage: 'create', message, code: null }] });
  const node = p.model.nodes.find((n) => n.id === p.nodeId);
  const word = nodeWord(p.model);
  if (!node) return stop(`${word === 'étape' ? 'Étape' : 'Branche'} introuvable dans le schéma.`);
  if (node.itemId !== undefined) return stop(`Cette ${word} est déjà reliée à une tâche.`);
  const title = node.label.trim();
  if (title === '') return stop(`Donnez d’abord un libellé à ${theNode(word)} : il devient le titre de la tâche.`);

  let made: { id: string; ref: string; title: string };
  try {
    const item = (await call('items.create', { projectId: p.projectId, typeKey: p.typeKey, title })) as { id?: unknown; ref?: unknown; title?: unknown } | null;
    if (!item || typeof item.id !== 'string' || typeof item.ref !== 'string') throw new Error('La tâche créée n’a pas été rendue par le service.');
    made = { id: item.id, ref: item.ref, title: typeof item.title === 'string' ? item.title : title };
  } catch (e) {
    result.failures.push(failureOf('create', e));
    return result;
  }
  result.item = made;

  const linked = setNodeItem(p.model, p.nodeId, made.id);
  if (!linked.ok) {
    result.failures.push({ stage: 'save', message: linked.message, code: null });
    return result;
  }
  result.model = linked.model;
  try {
    const detail = (await call('documents.saveDiagramVersion', { documentId: p.documentId, baseVersion: p.baseVersion, baseVersionId: p.baseVersionId, content: linked.model })) as { versions?: { version?: unknown; id?: unknown }[] } | null;
    const { version, id } = detail?.versions?.[detail.versions.length - 1] ?? {};
    if (typeof version !== 'number' || typeof id !== 'string') throw new Error('La version enregistrée n’a pas été rendue par le service.');
    result.linked = true;
    result.version = version;
    result.versionId = id;
  } catch (e) {
    result.failures.push(failureOf('save', e));
  }
  return result;
}

/** Phrase dite à la personne : ce qui a été fait, ce qui ne l'a pas été. */
export function taskFromBranchSentence(r: TaskFromBranchResult, word: NodeWord = 'branche'): string {
  const failure = r.failures[0];
  if (r.item && r.linked) return `Tâche ${r.item.ref} créée et reliée à ${theNode(word)} ; version ${r.version} du schéma enregistrée.`;
  if (r.item) return `La tâche ${r.item.ref} a été créée, mais le schéma n’a pas pu être enregistré avec son lien : ${failure?.message ?? 'échec inattendu.'} La tâche existe dans le projet ; ${theNode(word)} est reliée à l’écran seulement.`;
  if (failure?.stage === 'save') return `Rien n’a été écrit : le schéma n’a pas pu être enregistré avec le lien de la tâche (${failure.message.replace(/[.\s]+$/, '')}). La tâche n’a pas été créée ; le schéma n’a pas changé.`;
  return `La tâche n’a pas été créée : ${failure?.message ?? 'échec inattendu.'} Le schéma n’a pas changé.`;
}

/**
 * Tâche créée mais schéma non enregistré : la branche est reliée **à l'écran**. L'opération est calculée sur `base` (le modèle
 * fondu, libellé en cours de saisie compris) et rendue avec elle : c'est `base`, et elle seule, qui part dans la pile d'annulation
 * (relance 2 : pas de doublon de l'état d'avant le fond). `null` : rien à appliquer (rien créé, ou lien déjà enregistré).
 */
export function unsavedLink(r: TaskFromBranchResult, base: DiagramModel, nodeId: string): { op: OpResult; base: DiagramModel } | null {
  if (!r.item || r.linked) return null;
  return { op: setNodeItem(base, nodeId, r.item.id), base };
}
