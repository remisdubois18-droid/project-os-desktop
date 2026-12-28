/**
 * Anomalies et versions des méthodes agiles fournies (D-803), communes à Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0. FIGÉ une fois
 * livré, comme elles : une version suivante recopie ce fichier au lieu de le changer. L'anomalie reprend les statuts et les gravités de Cycle
 * en V ; elle y ajoute ce qu'il faut pour se ranger dans un sprint et se corriger dans une version.
 */
import type { Condition, MethodDefinition, ObjectTypeDef } from '../../contracts/method';

type WorkflowDef = MethodDefinition['workflows'][number];
type ViewDef = MethodDefinition['views'][number];
type ClosureCheck = NonNullable<NonNullable<MethodDefinition['closure']>['checks']>[number];

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };

export const anomaliesType = (sprint: { key: string; label: string }, example: string): ObjectTypeDef => ({
  key: 'anomalie',
  label: 'Anomalie',
  pluralLabel: 'Anomalies',
  refPrefix: 'AN',
  titleLabel: 'Ce qui ne va pas',
  description: 'Écart entre ce que le produit fait et ce qu’il devrait faire. Elle s’estime et se planifie comme un élément du carnet. ' + example,
  traits: [],
  workflow: 'anomalie',
  fields: [
    { key: 'description', label: 'Description', type: 'longtext' },
    { key: 'reproduction', label: 'Comment la reproduire', type: 'longtext', description: 'Les gestes à refaire, ce qu’on attendait et ce qu’on voit.' },
    {
      key: 'gravite',
      label: 'Gravité',
      type: 'enum',
      defaultValue: 'mineure',
      options: [
        { key: 'bloquante', label: 'Bloquante' },
        { key: 'majeure', label: 'Majeure' },
        { key: 'mineure', label: 'Mineure' },
      ],
    },
    { key: 'histoire', label: 'Élément du carnet concerné', type: 'reference', refType: 'histoire' },
    { key: 'version_constatee', label: 'Constatée dans la version', type: 'reference', refType: 'version_produit' },
    { key: 'estimation', label: 'Estimation (points)', type: 'number', min: 0, description: 'Même échelle que les éléments du carnet. Facultative.' },
    { key: sprint.key, label: sprint.label, type: 'reference', refType: sprint.key },
    { key: 'version', label: 'À corriger dans la version', type: 'reference', refType: 'version_produit' },
    { key: 'correcteur', label: 'Correcteur', type: 'person' },
  ],
  roles: { assignee: 'correcteur', priority: 'gravite', description: 'description' },
});

export const ANOMALIES_WORKFLOW: WorkflowDef = {
  key: 'anomalie',
  label: 'Traitement des anomalies',
  initial: 'ouverte',
  states: [
    { key: 'ouverte', label: 'Ouverte', category: 'todo' },
    { key: 'en_correction', label: 'En correction', category: 'active' },
    { key: 'corrigee', label: 'Corrigée, à vérifier', category: 'active' },
    { key: 'verifiee', label: 'Vérifiée', category: 'done' },
    { key: 'rejetee', label: 'Rejetée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['ouverte'], to: 'en_correction', label: 'Corriger' },
    { from: ['en_correction'], to: 'corrigee', label: 'Déclarer corrigée' },
    { from: ['corrigee'], to: 'verifiee', label: 'Vérifier' },
    { from: ['corrigee'], to: 'en_correction', label: 'Reprendre', commentRequired: true },
    { from: ['ouverte', 'en_correction'], to: 'rejetee', label: 'Rejeter', commentRequired: true },
    { from: ['verifiee', 'rejetee'], to: 'ouverte', label: 'Rouvrir', commentRequired: true },
  ],
};

export const anomaliesViews = (sprintField: string): ViewDef[] => [
  { key: 'anomalies', label: 'Anomalies', kind: 'list', typeKeys: ['anomalie'], columns: ['ref', 'title', 'state', 'gravite', sprintField, 'version', 'correcteur'] },
  { key: 'tableau_anomalies', label: 'Tableau des anomalies', kind: 'kanban', typeKeys: ['anomalie'] },
];

export const ANOMALIES_CLOSE_CHECK: ClosureCheck = { kind: 'all_items', typeKeys: ['anomalie'], scope: 'project', condition: closed, message: 'Aucune anomalie ne reste ouverte.' };

/** Le type « Version » d'Agile itératif et d'Hybride, avec les mêmes clés et les mêmes statuts. */
export const versionType = (example: string): ObjectTypeDef => ({
  key: 'version_produit',
  label: 'Version',
  pluralLabel: 'Versions',
  refPrefix: 'V',
  titleLabel: 'Nom de la version',
  description: 'Ensemble d’éléments livrés ensemble aux utilisateurs. ' + example,
  traits: [],
  workflow: 'version_produit',
  fields: [
    { key: 'contenu', label: 'Contenu attendu', type: 'longtext' },
    { key: 'date_livraison', label: 'Date de livraison visée', type: 'date' },
    { key: 'notes', label: 'Notes de version', type: 'longtext' },
  ],
  roles: { date: 'date_livraison', description: 'contenu' },
});

export const VERSION_WORKFLOW: WorkflowDef = {
  key: 'version_produit',
  label: 'Cycle des versions',
  initial: 'preparee',
  states: [
    { key: 'preparee', label: 'En préparation', category: 'todo' },
    { key: 'en_recette', label: 'En recette', category: 'active' },
    { key: 'livree', label: 'Livrée', category: 'done' },
    { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['preparee'], to: 'en_recette', label: 'Mettre en recette' },
    { from: ['en_recette'], to: 'preparee', label: 'Reprendre', commentRequired: true },
    { from: ['en_recette'], to: 'livree', label: 'Livrer', conditions: [{ op: 'filled', field: 'notes', message: 'Écrivez les notes de version.' }] },
    { from: ['preparee', 'en_recette'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
  ],
};
