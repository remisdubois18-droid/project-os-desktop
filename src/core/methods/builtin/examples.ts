/**
 * Éléments d'EXEMPLE partagés par les versions courantes des méthodes fournies (demande D-1). Génériques et
 * modifiables dans le Studio ; aucune règle propre à une organisation. Les statuts documentaires historiques de
 * l'application actuelle ne deviennent pas des statuts du noyau (`DECISIONS.md`) : le statut d'un document est
 * seulement le workflow de son type, ici un exemple.
 * Une version figée ne doit jamais dépendre de ce fichier : la matérialiser en littéral avant de la figer.
 */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../../contracts/method';

export const EXAMPLE_DOCUMENT_TYPE: ObjectTypeDef = {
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

export const EXAMPLE_DOCUMENT_WORKFLOW: WorkflowDef = {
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
export function withExampleDocuments(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  if (!out.objectTypes.some((t) => t.key === EXAMPLE_DOCUMENT_TYPE.key)) out.objectTypes.push(structuredClone(EXAMPLE_DOCUMENT_TYPE));
  if (!out.workflows.some((w) => w.key === EXAMPLE_DOCUMENT_WORKFLOW.key)) out.workflows.push(structuredClone(EXAMPLE_DOCUMENT_WORKFLOW));
  return out;
}
