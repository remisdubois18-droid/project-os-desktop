/**
 * Configuration RECOMMANDÉE du module Documents (demande D-1) : un type « Document » (trait `document`) et un cycle
 * documentaire. EXEMPLE non validé, proposé à l'utilisateur (registre de décisions) : il n'est intégré à aucune
 * méthode fournie tant qu'un humain ne l'a pas confirmé ; il s'applique explicitement (Studio, tests, packs d'exemple).
 * Les statuts documentaires historiques de l'application actuelle ne deviennent pas des statuts du noyau
 * (`DECISIONS.md`) : le statut d'un document est seulement le workflow de son type.
 */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';

export const RECOMMENDED_DOCUMENT_TYPE: ObjectTypeDef = {
  key: 'document',
  label: 'Document',
  pluralLabel: 'Documents',
  refPrefix: 'DOC',
  description: 'Document géré (module Documents) : généré depuis un modèle ou importé, versionné. Exemple modifiable.',
  traits: ['document'],
  workflow: 'document',
  fields: [
    { key: 'redacteur', label: 'Rédacteur', type: 'person' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'description', label: 'Description', type: 'longtext' },
  ],
  roles: { assignee: 'redacteur', due: 'echeance', description: 'description' },
};

export const RECOMMENDED_DOCUMENT_WORKFLOW: WorkflowDef = {
  key: 'document',
  label: 'Cycle documentaire (exemple)',
  initial: 'en_redaction',
  states: [
    { key: 'en_redaction', label: 'En rédaction', category: 'todo' },
    { key: 'a_valider', label: 'À valider', category: 'active' },
    { key: 'valide', label: 'Validé', category: 'done' },
    { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
  ],
};

/** Ajoute le type « Document » d'exemple (copie) ; un élément dont la clé existe déjà n'est pas remplacé. */
export function withRecommendedDocuments(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  if (!out.objectTypes.some((t) => t.key === RECOMMENDED_DOCUMENT_TYPE.key)) out.objectTypes.push(structuredClone(RECOMMENDED_DOCUMENT_TYPE));
  if (!out.workflows.some((w) => w.key === RECOMMENDED_DOCUMENT_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_DOCUMENT_WORKFLOW));
  return out;
}
