/**
 * Méthode fournie « vierge », version 1.2.0. Ne jamais modifier ce fichier une fois diffusé : des espaces existants
 * contiendront cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts).
 * Version figée précédente : 1.1.0 (`blank-1.1.0.ts`). Aucun numéro retiré pour cette méthode.
 * 1.2.0 = 1.1.0 + seize champs facultatifs du type « Document », dans deux sections repliées (choix du propriétaire du 2026-12-23,
 * suite de STU-08) : ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et « Dossier
 * d’exploitation », comme dans la Méthode simple 1.14.0. Rien d'autre ne change : passage sans perte.
 */
import type { MethodDefinition } from '../../contracts/method';

export const blankMethod_1_2_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.blank',
  version: '1.2.0',
  name: 'Méthode vierge',
  description:
    'Point de départ minimal : une liste d’actions avec deux statuts, et des documents ; sans phase ni livrable. À enrichir dans « Méthodes ».',
  projectFields: [],
  objectTypes: [
    {
      key: 'action',
      label: 'Action',
      pluralLabel: 'Actions',
      refPrefix: 'A',
      traits: ['action'],
      workflow: 'action',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { due: 'echeance', description: 'description' },
    },
    {
      key: 'document',
      label: 'Document',
      pluralLabel: 'Documents',
      refPrefix: 'DOC',
      description: 'Un fichier rangé dans le projet, ou un document rempli depuis un modèle ; chaque nouvelle version est gardée.',
      traits: ['document'],
      workflow: 'document',
      fields: [
        { key: 'redacteur', label: 'Rédacteur', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'description', label: 'Description', type: 'longtext' },
        // STU-08 : rubriques du procès-verbal de mise en production (modèle fourni), nommées comme ses emplacements.
        { key: 'objet', label: 'Objet', type: 'text', description: 'Ce qui est mis en production. Exemple : « nouveau portail des demandes ».' },
        { key: 'version_livree', label: 'Version mise en production', type: 'text' },
        { key: 'fenetre', label: 'Fenêtre de mise en production', type: 'text', description: 'Exemple : « samedi 8 h – 12 h ».' },
        { key: 'participants', label: 'Participants', type: 'longtext', description: 'Personnes présentes à la décision de mise en production.' },
        { key: 'retour_arriere', label: 'Retour arrière prévu', type: 'longtext', description: 'Comment revenir à la situation d’avant, et à partir de quand on le décide.' },
        { key: 'reserves', label: 'Réserves', type: 'longtext', description: 'Points acceptés avec réserve, à lever après la mise en production.' },
        // STU-08 : rubriques du dossier d'exploitation (modèle fourni), nommées comme ses emplacements.
        { key: 'service', label: 'Service remis', type: 'longtext', description: 'Le service remis au support, en quelques lignes.' },
        { key: 'date_mise_en_service', label: 'Mise en service', type: 'date' },
        { key: 'responsable_service', label: 'Responsable du service', type: 'person' },
        { key: 'contacts', label: 'Contacts', type: 'longtext', description: 'Qui appeler, pour quoi (support, fournisseur, astreinte).' },
        { key: 'exploitation', label: 'Exploitation courante', type: 'longtext', description: 'Tâches régulières : démarrages, contrôles, purges.' },
        { key: 'supervision', label: 'Supervision', type: 'longtext' },
        { key: 'sauvegardes', label: 'Sauvegardes', type: 'longtext' },
        { key: 'reprise', label: 'Reprise après incident', type: 'longtext' },
        { key: 'remis_a', label: 'Remis à', type: 'text', description: 'Équipe ou personne du support qui reçoit le dossier.' },
        { key: 'date_remise', label: 'Date de remise', type: 'date' },
      ],
      form: {
        sections: [
          { key: 'document', label: 'Le document', fields: ['redacteur', 'echeance', 'description'] },
          {
            key: 'pv_mep',
            label: 'Procès-verbal de mise en production',
            description: 'À remplir seulement pour un procès-verbal. Celui de la recette reprend aussi l’objet, les participants et les réserves.',
            fields: ['objet', 'version_livree', 'fenetre', 'participants', 'retour_arriere', 'reserves'],
            collapsed: true,
          },
          {
            key: 'dossier_exploitation',
            label: 'Dossier d’exploitation',
            description: 'À remplir seulement pour ce dossier : repris par le modèle fourni.',
            fields: ['service', 'date_mise_en_service', 'responsable_service', 'contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise'],
            collapsed: true,
          },
        ],
      },
      roles: { assignee: 'redacteur', due: 'echeance', description: 'description' },
    },
  ],
  workflows: [
    {
      key: 'action',
      label: 'Suivi des actions',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'fait', label: 'Fait', category: 'done' },
      ],
    },
    {
      key: 'document',
      label: 'Suivi des documents',
      initial: 'en_cours',
      states: [
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
      ],
    },
  ],
  phases: [],
  views: [
    { key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'echeance'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['action'] },
  ],
};
