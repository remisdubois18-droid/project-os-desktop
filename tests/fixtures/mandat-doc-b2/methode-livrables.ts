/**
 * Doc-B2 (mandat D-288) — copie d'essai de la méthode fournie « Services et changements » 2.2.0, adaptée comme le ferait son
 * auteur dans Studio : le type Document reçoit des champs de même nom que les emplacements du procès-verbal de mise en
 * production (saisis par une personne à la génération ou dans l'éditeur natif), et un type « Réserve suivie » donne sa liste
 * aux réserves. Aucune règle d'organisation ; données fictives.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { services_2_2_0 } from '../../../src/core/methods/library/services-2.2.0';

const CHAMPS_PV = [
  { key: 'objet', label: 'Objet', type: 'text' },
  { key: 'version_livree', label: 'Version mise en production', type: 'text' },
  { key: 'fenetre', label: 'Fenêtre de mise en production', type: 'text' },
  { key: 'participants', label: 'Participants', type: 'longtext' },
  { key: 'retour_arriere', label: 'Retour arrière prévu', type: 'longtext' },
  { key: 'reserves', label: 'Réserves', type: 'longtext' },
  { key: 'decision', label: 'Décision (go / no-go)', type: 'text' },
  { key: 'date_decision', label: 'Date de la décision', type: 'date' },
  { key: 'signataires', label: 'Signataires', type: 'text' },
] as const;

export const methodeLivrables: MethodDefinition = {
  ...services_2_2_0,
  key: 'essai.services_livrables',
  version: '1.0.0',
  name: 'Services et livrables (copie d’essai)',
  objectTypes: [
    ...services_2_2_0.objectTypes.map((t) => (t.key === 'document' ? { ...t, fields: [...t.fields, ...CHAMPS_PV.map((f) => ({ ...f }))] } : t)),
    { key: 'reserve_suivie', label: 'Réserve suivie', pluralLabel: 'Réserves suivies', refPrefix: 'RS', traits: [], workflow: 'probleme', fields: [] },
  ],
} as MethodDefinition;

/**
 * Relecture doc-b2 (R1) — copie d'essai de « Services et changements » 2.2.0 à **deux** types Document : le type « Document »
 * fourni et un second type « Document de projet », de mêmes champs. Sert à vérifier qu'une copie associée à l'un n'est
 * jamais réutilisée pour l'autre.
 */
const documentFourni = services_2_2_0.objectTypes.find((t) => t.key === 'document')!;
export const methodeDeuxDocuments: MethodDefinition = {
  ...services_2_2_0,
  key: 'essai.services_deux_documents',
  version: '1.0.0',
  name: 'Services à deux types Document (copie d’essai)',
  objectTypes: [...services_2_2_0.objectTypes, { ...documentFourni, key: 'document_projet', label: 'Document de projet', pluralLabel: 'Documents de projet', refPrefix: 'DP' }],
} as MethodDefinition;
