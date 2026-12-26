/**
 * Modèles de workflow prédéfinis (décision R-06 du propriétaire, écart EC-37) : points de départ génériques proposés
 * par le Studio à la création d'un workflow. Un modèle est **copié** dans la méthode (nouvelle clé, libellé choisi),
 * puis librement modifiable : aucun lien n'est gardé avec le modèle, et un modèle ne s'impose jamais.
 *
 * Règles de contenu : libellés neutres, sans organisation, méthode ni territoire ; aucun seuil ; aucune condition sur
 * un champ (un modèle ne suppose aucun champ). Le contenu est une proposition de la coordination, à valider ou
 * compléter par le propriétaire (question R-28) ; en ajouter un ne change aucune méthode existante.
 */
import type { Condition, LinkedCondition, WorkflowDef } from '../contracts/method';
import { uniqueKey } from './editing';

export interface WorkflowModel {
  id: string;
  /** Nom du modèle dans la liste. */
  label: string;
  /** Ce que le modèle propose, en une phrase. */
  description: string;
  /** Workflow sans clé ni libellé : ils sont donnés à la copie. */
  workflow: Omit<WorkflowDef, 'key' | 'label'>;
}

export const BLANK_WORKFLOW_MODEL_ID = 'simple';

export const WORKFLOW_MODELS: readonly WorkflowModel[] = [
  {
    id: BLANK_WORKFLOW_MODEL_ID,
    label: 'Simple : à faire, en cours, terminé',
    description: 'Trois statuts, toutes les transitions libres.',
    workflow: {
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
      ],
    },
  },
  {
    id: 'suivi-blocage',
    label: 'Suivi avec blocage et abandon',
    description: 'À faire, en cours, bloqué (signalé au tableau de bord), terminé, abandonné ; transitions libres.',
    workflow: {
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'bloque', label: 'Bloqué', category: 'active', blocked: true },
        { key: 'termine', label: 'Terminé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
    },
  },
  {
    id: 'sequentiel',
    label: 'Séquentiel : un statut après l’autre',
    description: 'À faire, en cours, terminé ; on avance ou on revient d’un statut à la fois.',
    workflow: {
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
      ],
      transitions: [
        { from: ['a_faire'], to: 'en_cours', label: 'Commencer' },
        { from: ['en_cours'], to: 'termine', label: 'Terminer' },
        { from: ['en_cours'], to: 'a_faire', label: 'Remettre à faire' },
        { from: ['termine'], to: 'en_cours', label: 'Reprendre' },
      ],
    },
  },
  {
    id: 'relecture',
    label: 'Rédaction et relecture',
    description: 'Brouillon, en relecture, à corriger, validé, abandonné ; l’abandon demande un commentaire.',
    workflow: {
      initial: 'brouillon',
      states: [
        { key: 'brouillon', label: 'Brouillon', category: 'todo' },
        { key: 'en_relecture', label: 'En relecture', category: 'active' },
        { key: 'a_corriger', label: 'À corriger', category: 'active' },
        { key: 'valide', label: 'Validé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['brouillon', 'a_corriger'], to: 'en_relecture', label: 'Soumettre à la relecture' },
        { from: ['en_relecture'], to: 'a_corriger', label: 'Demander des corrections' },
        { from: ['en_relecture'], to: 'valide', label: 'Valider' },
        { from: ['valide'], to: 'a_corriger', label: 'Rouvrir' },
        { from: '*', to: 'abandonne', label: 'Abandonner', commentRequired: true },
      ],
    },
  },
  {
    id: 'demande',
    label: 'Demande : soumise, examinée, acceptée ou refusée',
    description: 'Soumise, en examen, acceptée, refusée ; le refus demande un commentaire.',
    workflow: {
      initial: 'soumise',
      states: [
        { key: 'soumise', label: 'Soumise', category: 'todo' },
        { key: 'en_examen', label: 'En examen', category: 'active' },
        { key: 'acceptee', label: 'Acceptée', category: 'done' },
        { key: 'refusee', label: 'Refusée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['soumise'], to: 'en_examen', label: 'Examiner' },
        { from: ['en_examen'], to: 'acceptee', label: 'Accepter' },
        { from: ['en_examen'], to: 'refusee', label: 'Refuser', commentRequired: true },
        { from: ['en_examen'], to: 'soumise', label: 'Renvoyer au demandeur' },
      ],
    },
  },
  {
    id: 'double-controle',
    label: 'Double contrôle : préparé puis contrôlé par une autre personne',
    description: 'À préparer, à contrôler, à reprendre, contrôlé ; le contrôle revient à une autre personne que celle qui a préparé.',
    workflow: {
      initial: 'a_preparer',
      states: [
        { key: 'a_preparer', label: 'À préparer', category: 'todo' },
        { key: 'a_controler', label: 'À contrôler', category: 'active', description: 'Une autre personne relit le travail avant de le déclarer contrôlé.' },
        { key: 'a_reprendre', label: 'À reprendre', category: 'active' },
        { key: 'controle', label: 'Contrôlé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_preparer', 'a_reprendre'], to: 'a_controler', label: 'Remettre au contrôle' },
        { from: ['a_controler'], to: 'controle', label: 'Déclarer contrôlé', otherPerson: true },
        { from: ['a_controler'], to: 'a_reprendre', label: 'Demander une reprise', commentRequired: true },
        { from: ['controle'], to: 'a_reprendre', label: 'Rouvrir', commentRequired: true },
        { from: ['a_preparer', 'a_controler', 'a_reprendre'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
      ],
    },
  },
  {
    id: 'anomalie',
    label: 'Anomalie : signalée, en correction, à vérifier, corrigée',
    description: 'Signalée, en correction, à vérifier, corrigée, écartée ; écarter ou rouvrir demande un commentaire.',
    workflow: {
      initial: 'signalee',
      states: [
        { key: 'signalee', label: 'Signalée', category: 'todo' },
        { key: 'en_correction', label: 'En correction', category: 'active' },
        { key: 'a_verifier', label: 'À vérifier', category: 'active' },
        { key: 'corrigee', label: 'Corrigée', category: 'done' },
        { key: 'ecartee', label: 'Écartée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['signalee'], to: 'en_correction', label: 'Prendre en charge' },
        { from: ['en_correction'], to: 'a_verifier', label: 'Proposer la correction' },
        { from: ['a_verifier'], to: 'corrigee', label: 'Confirmer la correction' },
        { from: ['a_verifier', 'corrigee'], to: 'en_correction', label: 'Rouvrir', commentRequired: true },
        { from: ['signalee', 'en_correction'], to: 'ecartee', label: 'Écarter', commentRequired: true },
      ],
    },
  },
];

/** Modèle par identifiant ; `undefined` si inconnu. */
export function workflowModel(id: string): WorkflowModel | undefined {
  return WORKFLOW_MODELS.find((m) => m.id === id);
}

/**
 * Copie d'un modèle dans une méthode : nouvelle clé unique dérivée du libellé, libellé choisi ; copie profonde (la
 * modifier ne change ni le modèle ni une autre copie).
 */
export function workflowFromModel(existing: readonly WorkflowDef[], model: WorkflowModel, label: string): WorkflowDef {
  const copy = structuredClone(model.workflow);
  return { key: uniqueKey(label, existing.map((w) => w.key)), label: label.trim(), ...copy };
}

/* ------------------------------------------------- Conditions « objets liés » */

/** Libellés de la règle d'une condition `linked`, pour le Studio. */
export const LINKED_REQUIRE_LABELS: Record<LinkedCondition['require'], string> = {
  none: 'aucun élément ne doit être dans ces statuts',
  min: 'au moins un nombre d’éléments',
  filled: 'chaque élément a un champ renseigné',
};

/** Sépare les conditions `linked` de premier niveau (saisies à part) des autres (constructeur de conditions). */
export function splitLinked(conditions: Condition[] | undefined): { others: Condition[] | undefined; linked: LinkedCondition[] } {
  const linked = (conditions ?? []).filter((c): c is LinkedCondition => c.op === 'linked');
  const others = (conditions ?? []).filter((c) => c.op !== 'linked');
  return { others: others.length ? others : undefined, linked };
}

/** Recompose la liste des conditions d'une transition ; `undefined` si elle est vide. */
export function joinLinked(others: Condition[] | undefined, linked: LinkedCondition[]): Condition[] | undefined {
  const all = [...(others ?? []), ...linked];
  return all.length ? all : undefined;
}

/** Condition `linked` neuve : aucun objet du type donné, lié par le genre de lien générique « produced_by » (modifiable). */
export function newLinkedCondition(typeKey: string): LinkedCondition {
  return { op: 'linked', typeKey, via: { link: 'produced_by' }, require: 'none' };
}

/** Change la règle en gardant ce qui reste valable (`count` et `field` n'existent que pour leur règle). */
export function withLinkedRequire(c: LinkedCondition, require: LinkedCondition['require'], fieldKey: string): LinkedCondition {
  const { op, typeKey, via, states, message } = c;
  const base = { op, typeKey, via, ...(states ? { states } : {}), ...(message ? { message } : {}) };
  if (require === 'min') return { ...base, require, count: 1 };
  if (require === 'filled') return { ...base, require, field: fieldKey };
  return { ...base, require };
}
