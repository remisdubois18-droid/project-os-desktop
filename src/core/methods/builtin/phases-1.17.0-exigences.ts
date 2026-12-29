/**
 * Exigences de la Méthode par phases 1.17.0 (D-870) : ce que la recette vérifie. Sans usage « livrable » : une exigence se suit dans la page
 * « Recette », pas dans l'avancement ni le suivi des livrables. FIGÉ une fois livré, avec la version qui l'emploie.
 */
import type { ObjectTypeDef, WorkflowDef } from '../../contracts/method';

const EXIGENCE_TYPE: ObjectTypeDef = {
  key: 'exigence',
  label: 'Exigence',
  pluralLabel: 'Exigences',
  refPrefix: 'EXI',
  titleLabel: 'Énoncé',
  description: 'Ce que le résultat du projet doit faire ou respecter, vérifiable par un test. Facultatif : la page « Recette » montre les exigences encore sans test.',
  traits: [],
  workflow: 'exigence',
  fields: [
    { key: 'description', label: 'Description', type: 'longtext' },
    {
      key: 'importance',
      label: 'Importance',
      type: 'enum',
      defaultValue: 'indispensable',
      options: [
        { key: 'indispensable', label: 'Indispensable' },
        { key: 'souhaitable', label: 'Souhaitable' },
        { key: 'facultative', label: 'Facultative' },
      ],
    },
    { key: 'critere_verification', label: 'Critère de vérification', type: 'longtext', description: 'Comment on saura que l’exigence est satisfaite. Exemple : « réponse en moins de deux secondes ».' },
  ],
  roles: { priority: 'importance', description: 'description' },
};

export const EXIGENCE_STATUTS: WorkflowDef = {
  key: 'exigence',
  label: 'Suivi des exigences',
  initial: 'proposee',
  states: [
    { key: 'proposee', label: 'Proposée', category: 'todo' },
    { key: 'validee', label: 'Validée', category: 'done' },
    { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['proposee'], to: 'validee', label: 'Valider', conditions: [{ op: 'filled', field: 'critere_verification', message: 'Écrivez le critère de vérification avant de valider l’exigence.' }] },
    { from: ['proposee'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
    { from: ['validee', 'abandonnee'], to: 'proposee', label: 'Rouvrir', commentRequired: true },
  ],
};

/** Types de la 1.16.0, avec l'exigence juste avant les cas de test et le champ qui les relie. */
export const avecExigences = (types: readonly ObjectTypeDef[]): ObjectTypeDef[] =>
  types.flatMap((t) =>
    t.key === 'cas_de_test' ? [EXIGENCE_TYPE, { ...t, fields: [...t.fields, { key: 'exigence', label: 'Exigence vérifiée', type: 'reference', refType: 'exigence', description: 'L’exigence que ce cas de test vérifie, s’il y en a une.' }] }] : [t],
  );
