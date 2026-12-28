/**
 * Registre des enseignements (D-804) des Méthodes simple et par phases, de Scrum, d'Agile itératif et d'Hybride : même type, mêmes statuts et
 * même vue que « Étapes contrôlées » et « Management de projet », pour qu'un enseignement se lise partout de la même façon. En préparation avec
 * leurs versions de la revue du 28/12, FIGÉ avec elles à la remise de la 0.10.5 : une version suivante recopie ce fichier au lieu de le changer.
 */
import type { MethodDefinition, ObjectTypeDef } from '../../contracts/method';

export const ENSEIGNEMENT_TYPE: ObjectTypeDef = {
  key: 'enseignement',
  label: 'Enseignement',
  pluralLabel: 'Enseignements',
  refPrefix: 'E',
  description: 'Ce que le projet a appris et qui servira à d’autres projets. Proposé à la lecture quand un projet suivant démarre avec cette méthode.',
  traits: [],
  workflow: 'enseignement',
  fields: [
    { key: 'description', label: 'Description', type: 'longtext' },
    { key: 'recommandation', label: 'Recommandation', type: 'longtext', description: 'Ce qu’il faudrait refaire, ou faire autrement.' },
  ],
  roles: { description: 'description' },
};

export const ENSEIGNEMENT_WORKFLOW: MethodDefinition['workflows'][number] = {
  key: 'enseignement',
  label: 'Enseignements',
  initial: 'note',
  states: [
    { key: 'note', label: 'Noté', category: 'todo' },
    { key: 'partage', label: 'Partagé', category: 'done' },
    { key: 'ecarte', label: 'Écarté', category: 'cancelled' },
  ],
};

export const ENSEIGNEMENT_VIEW: MethodDefinition['views'][number] = { key: 'enseignements', label: 'Enseignements', kind: 'list', typeKeys: ['enseignement'], columns: ['ref', 'title', 'state', 'recommandation'] };
