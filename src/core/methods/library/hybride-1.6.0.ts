/**
 * Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.6.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 1.5.0 (`hybride-1.5.0.ts`, restée intacte) à `version` près et à de quoi suivre les anomalies (D-803) :
 * le type « Anomalie », ses statuts et ses deux vues,
 * une carte « Anomalies ouvertes », un contrôle à la clôture, et les réglages de « Suivi des sprints » qui en tiennent
 * compte ; puis le registre des enseignements (D-804).
 * Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 1.5.0 :
 *   Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 1.4.0 (`hybride-1.4.0.ts`, restée intacte) à `version` près et à deux ajouts (D-709, D-710 ; M-07) : le bloc
 *   `modules.agile`, qui ouvre « Suivi des sprints » sans passer par le Studio, et la demande de l'objectif au démarrage et du bilan à la fin
 *   (`ask`, D-596), dont les conditions existaient déjà. La description dit « par étapes », mot de l’écran, au lieu de « par phases ». Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte.
 *   En-tête de la 1.4.0 :
 *     Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 1.3.0 (`hybride-1.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 *     propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *     rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *     « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *     En-tête de la 1.3.0 :
 *       Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 1.2.0 (`hybride-1.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *       suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *       sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *       `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *       Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *       En-tête de la 1.2.0 :
 *         Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 1.1.0 (`hybride-1.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *         METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *         « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *         « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *         (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 1.1.0 :
 *           Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 1.0.0 (`hybride-1.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *           « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *           montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 1.0.0 :
 *             Méthode prête à l'emploi « Hybride : jalons et itérations », version 1.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Vocabulaire d’usage courant. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';
import { ANOMALIES_CLOSE_CHECK, ANOMALIES_WORKFLOW, anomaliesType, anomaliesViews } from './anomalies-agiles-d803';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

export const hybride_1_6_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'pret.hybride',
  version: '1.6.0',
  name: 'Hybride : jalons et itérations',
  description:
    'Méthode mêlant pilotage par jalons et réalisation itérative ; aucun texte d’un référentiel n’est repris. ' +
    'Le cadrage et la conception générale sont validés par jalons, comme dans un projet par étapes ; la réalisation avance en itérations courtes sur un carnet ordonné ; la recette, la mise en service et la clôture reviennent à des jalons formels. ' +
    EX,
  projectFields: [
    { key: 'objectifs', label: 'Objectifs', type: 'longtext' },
    { key: 'perimetre', label: 'Périmètre', type: 'longtext', description: 'Ce qui est compris et ce qui est exclu.' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'porteur', label: 'Porteur du besoin', type: 'person' },
    { key: 'duree_iteration', label: 'Durée d’une itération (jours)', type: 'number', min: 1, max: 60, defaultValue: 14, description: 'Exemple : 14 jours. ' + EX },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
  ],
  objectTypes: [
    {
      key: 'histoire',
      label: 'Élément du carnet',
      pluralLabel: 'Carnet de produit',
      refPrefix: 'H',
      titleLabel: 'Besoin',
      description: 'Besoin à satisfaire, souvent écrit « En tant que…, je veux…, afin de… ». Il est terminé quand ses critères d’acceptation sont remplis. ' + EX,
      traits: ['deliverable'],
      workflow: 'histoire',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'criteres_acceptation', label: 'Critères d’acceptation', type: 'longtext', description: 'Ce qui doit être vrai pour accepter l’élément. Exemple : « la déclaration envoie un accusé de réception ».' },
        {
          key: 'valeur',
          label: 'Valeur',
          type: 'enum',
          defaultValue: 'moyenne',
          options: [
            { key: 'haute', label: 'Haute' },
            { key: 'moyenne', label: 'Moyenne' },
            { key: 'basse', label: 'Basse' },
          ],
        },
        { key: 'estimation', label: 'Estimation (points)', type: 'number', min: 0, description: 'Effort relatif estimé par l’équipe. Exemple : 3. ' + EX },
        { key: 'iteration', label: 'Itération', type: 'reference', refType: 'iteration' },
        { key: 'version', label: 'Version prévue', type: 'reference', refType: 'version_produit' },
      ],
      roles: { priority: 'valeur', description: 'description' },
    },
    {
      key: 'iteration',
      label: 'Itération',
      pluralLabel: 'Itérations',
      refPrefix: 'IT',
      titleLabel: 'Nom de l’itération',
      description: 'Période courte et fixe au terme de laquelle une version utilisable est montrée.',
      traits: [],
      workflow: 'iteration',
      fields: [
        { key: 'objectif', label: 'Objectif', type: 'longtext' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'bilan', label: 'Bilan de la démonstration', type: 'longtext' },
      ],
      roles: { start: 'debut', due: 'fin', description: 'objectif' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin de l’itération ne peut pas précéder son début.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'fin' } },
              { op: 'gte', field: 'fin', otherField: 'debut' },
            ],
          },
        },
      ],
    },
    {
      key: 'version_produit',
      label: 'Version',
      pluralLabel: 'Versions',
      refPrefix: 'V',
      titleLabel: 'Nom de la version',
      description: 'Ensemble d’éléments livrés ensemble aux utilisateurs. ' + EX,
      traits: [],
      workflow: 'version_produit',
      fields: [
        { key: 'contenu', label: 'Contenu attendu', type: 'longtext' },
        { key: 'date_livraison', label: 'Date de livraison visée', type: 'date' },
        { key: 'notes', label: 'Notes de version', type: 'longtext' },
      ],
      roles: { date: 'date_livraison', description: 'contenu' },
    },
    anomaliesType({ key: 'iteration', label: 'Itération' }, EX),
    ENSEIGNEMENT_TYPE,
    {
      key: 'tache',
      label: 'Tâche',
      pluralLabel: 'Tâches',
      refPrefix: 'T',
      traits: ['action'],
      workflow: 'tache',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'histoire', label: 'Élément du carnet', type: 'reference', refType: 'histoire' },
        {
          key: 'priorite',
          label: 'Priorité',
          type: 'enum',
          defaultValue: 'normale',
          options: [
            { key: 'basse', label: 'Basse' },
            { key: 'normale', label: 'Normale' },
            { key: 'haute', label: 'Haute' },
          ],
        },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'charge', label: 'Charge (j)', type: 'number', min: 0, description: 'Durée de travail estimée, en jours. Exemple : « 0,5 ».' },
      ],
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', priority: 'priorite', description: 'description' },
      rules: [
        {
          key: 'echeance_apres_debut',
          severity: 'error',
          message: 'L’échéance ne peut pas précéder la date de début.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'echeance' } },
              { op: 'gte', field: 'echeance', otherField: 'debut' },
            ],
          },
        },
      ],
    },
    {
      key: 'action',
      label: 'Action',
      pluralLabel: 'Actions',
      refPrefix: 'A',
      traits: ['action'],
      workflow: 'action',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        {
          key: 'priorite',
          label: 'Priorité',
          type: 'enum',
          defaultValue: 'normale',
          options: [
            { key: 'basse', label: 'Basse' },
            { key: 'normale', label: 'Normale' },
            { key: 'haute', label: 'Haute' },
          ],
        },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'charge', label: 'Charge (j)', type: 'number', min: 0, description: 'Durée de travail estimée, en jours. Exemple : « 0,5 ».' },
      ],
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', priority: 'priorite', description: 'description' },
      rules: [
        {
          key: 'echeance_apres_debut',
          severity: 'error',
          message: 'L’échéance ne peut pas précéder la date de début.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'echeance' } },
              { op: 'gte', field: 'echeance', otherField: 'debut' },
            ],
          },
        },
      ],
    },
    {
      key: 'decision',
      label: 'Décision',
      pluralLabel: 'Décisions',
      refPrefix: 'D',
      traits: ['decision'],
      workflow: 'decision',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'decideur', label: 'Décideur', type: 'person' },
        { key: 'date_decision', label: 'Date de décision', type: 'date' },
      ],
      roles: { date: 'date_decision', assignee: 'decideur', description: 'description' },
    },
    {
      key: 'risque',
      label: 'Risque',
      pluralLabel: 'Risques',
      refPrefix: 'RQ',
      description: 'Événement incertain qui pourrait affecter le produit ou l’équipe. ' + EX,
      traits: ['risk'],
      workflow: 'risque',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        {
          key: 'probabilite',
          label: 'Probabilité',
          type: 'enum',
          options: [
            { key: 'rare', label: 'Rare' },
            { key: 'possible', label: 'Possible' },
            { key: 'probable', label: 'Probable' },
            { key: 'quasi_certain', label: 'Quasi certain' },
          ],
        },
        {
          key: 'impact',
          label: 'Impact',
          type: 'enum',
          options: [
            { key: 'faible', label: 'Faible' },
            { key: 'modere', label: 'Modéré' },
            { key: 'fort', label: 'Fort' },
            { key: 'critique', label: 'Critique' },
          ],
        },
        {
          key: 'criticite',
          label: 'Criticité',
          type: 'number',
          description: 'Calculée : rang de la probabilité × rang de l’impact (1 à 16).',
          formula: {
            op: 'mul',
            args: [
              { op: 'lookup', field: 'probabilite', table: { rare: 1, possible: 2, probable: 3, quasi_certain: 4 } },
              { op: 'lookup', field: 'impact', table: { faible: 1, modere: 2, fort: 3, critique: 4 } },
            ],
          },
        },
        { key: 'plan_traitement', label: 'Plan de traitement', type: 'longtext' },
        { key: 'proprietaire', label: 'Propriétaire', type: 'person' },
        { key: 'echeance_traitement', label: 'Échéance du traitement', type: 'date' },
      ],
      roles: { assignee: 'proprietaire', due: 'echeance_traitement', description: 'description' },
    },
    {
      key: 'ligne_budgetaire',
      label: 'Ligne budgétaire',
      pluralLabel: 'Lignes budgétaires',
      refPrefix: 'B',
      titleLabel: 'Objet de la dépense',
      description: 'Dépense prévue, commandée puis payée. ' + EX,
      traits: ['cost'],
      workflow: 'achat',
      fields: [
        {
          key: 'categorie',
          label: 'Catégorie',
          type: 'enum',
          options: [
            { key: 'materiel', label: 'Matériel' },
            { key: 'logiciel', label: 'Logiciel' },
            { key: 'prestation', label: 'Prestation' },
            { key: 'interne', label: 'Moyens internes' },
            { key: 'autre', label: 'Autre' },
          ],
        },
        { key: 'montant_prevu', label: 'Montant prévu', type: 'number', min: 0 },
        { key: 'montant_engage', label: 'Montant commandé', type: 'number', min: 0 },
        { key: 'montant_realise', label: 'Montant payé', type: 'number', min: 0 },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'date_commande', label: 'Date de commande', type: 'date' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { date: 'date_commande', assignee: 'responsable', description: 'description' },
    },
    {
      key: 'document',
      label: 'Document',
      pluralLabel: 'Documents',
      refPrefix: 'DOC',
      description: 'Document du projet, généré depuis un modèle ou importé, puis versionné. ' + EX,
      traits: ['document'],
      workflow: 'document',
      fields: [
        {
          key: 'nature',
          label: 'Nature du document',
          type: 'enum',
          options: [
            { key: 'note_cadrage', label: 'Note de cadrage' },
            { key: 'conception_generale', label: 'Conception générale' },
            { key: 'feuille_route', label: 'Feuille de route' },
            { key: 'cahier_recette', label: 'Cahier de recette' },
            { key: 'pv_recette', label: 'Procès-verbal de recette' },
            { key: 'guide_utilisateur', label: 'Guide utilisateur' },
            { key: 'bilan', label: 'Bilan de projet' },
            { key: 'autre', label: 'Autre' },
          ],
        },
        { key: 'redacteur', label: 'Rédacteur', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'description', label: 'Description', type: 'longtext' },
        // STU-08 : rubriques du procès-verbal de mise en production (modèle fourni), nommées comme ses emplacements.
        { key: 'objet', label: 'Objet', type: 'text', description: 'Ce qui est mis en production. Exemple : « nouveau portail des demandes ».' },
        { key: 'version_livree', label: 'Version mise en production', type: 'text' },
        { key: 'fenetre', label: 'Fenêtre de mise en production', type: 'text', description: 'Exemple : « samedi 8 h – 12 h ».' },
        { key: 'participants', label: 'Participants', type: 'longtext', description: 'Personnes présentes à la décision de mise en production.' },
        { key: 'retour_arriere', label: 'Retour arrière prévu', type: 'longtext', description: 'Comment revenir à la situation d’avant, et à partir de quand on le décide.' },
        { key: 'reserves', label: 'Réserves', type: 'longtext', description: 'En une phrase. Les réserves suivies une à une sont reprises d’elles-mêmes dans le tableau du procès-verbal.' },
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
          { key: 'document', label: 'Le document', fields: ['nature', 'redacteur', 'echeance', 'description'] },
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
    {
      key: 'reunion',
      label: 'Réunion',
      pluralLabel: 'Réunions',
      refPrefix: 'R',
      traits: ['meeting'],
      workflow: 'reunion',
      titleLabel: 'Objet',
      fields: [
        { key: 'date_reunion', label: 'Date', type: 'date', required: true },
        { key: 'lieu', label: 'Lieu', type: 'text' },
        { key: 'participants', label: 'Participants', type: 'longtext' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { date: 'date_reunion', description: 'description' },
    },
    {
      key: 'reserve',
      label: 'Réserve',
      pluralLabel: 'Réserves',
      refPrefix: 'RS',
      description: 'Réserve émise à une validation, suivie jusqu’à sa levée. La personne et l’échéance sont portées par l’action qui la lève.',
      traits: [],
      workflow: 'reserve',
      fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
      roles: { description: 'description' },
    },
  ],
  workflows: [
    {
      key: 'histoire',
      label: 'Cycle du carnet',
      initial: 'a_affiner',
      states: [
        { key: 'a_affiner', label: 'À affiner', category: 'todo' },
        { key: 'prete', label: 'Prêt', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'terminee', label: 'Terminé', category: 'done' },
        { key: 'abandonnee', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_affiner'], to: 'prete', label: 'Déclarer prêt', conditions: [{ op: 'filled', field: 'criteres_acceptation', message: 'Écrivez les critères d’acceptation avant de déclarer l’élément prêt.' }] },
        { from: ['prete'], to: 'a_affiner', label: 'Revoir' },
        { from: ['prete'], to: 'en_cours', label: 'Commencer' },
        { from: ['en_cours'], to: 'prete', label: 'Remettre au carnet' },
        { from: ['en_cours'], to: 'terminee', label: 'Accepter' },
        { from: ['a_affiner', 'prete', 'en_cours'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
        { from: ['terminee', 'abandonnee'], to: 'a_affiner', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'iteration',
      label: 'Cycle des itérations',
      initial: 'planifiee',
      states: [
        { key: 'planifiee', label: 'Planifiée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['planifiee'], to: 'en_cours', label: 'Démarrer', ask: [{ field: 'objectif', required: true }], conditions: [{ op: 'filled', field: 'objectif', message: 'Fixez l’objectif de l’itération avant de la démarrer.' }] },
        { from: ['en_cours'], to: 'terminee', label: 'Terminer', ask: [{ field: 'bilan', required: true }], conditions: [{ op: 'filled', field: 'bilan', message: 'Écrivez le bilan de la démonstration.' }] },
        { from: ['planifiee', 'en_cours'], to: 'annulee', label: 'Annuler', commentRequired: true },
      ],
    },
    {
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
    },
    ANOMALIES_WORKFLOW,
    ENSEIGNEMENT_WORKFLOW,
    {
      key: 'tache',
      label: 'Suivi des tâches',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'bloquee', label: 'Bloquée', category: 'active', color: '#b45309', blocked: true },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
    },
    {
      key: 'action',
      label: 'Suivi des actions',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'bloquee', label: 'Bloquée', category: 'active', color: '#b45309', blocked: true },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
    },
    {
      key: 'decision',
      label: 'Instruction des décisions',
      initial: 'a_instruire',
      states: [
        { key: 'a_instruire', label: 'À instruire', category: 'todo' },
        { key: 'prise', label: 'Prise', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_instruire'], to: 'prise', label: 'Enregistrer la décision', conditions: [{ op: 'filled', field: 'decideur' }, { op: 'filled', field: 'date_decision' }] },
        { from: ['a_instruire'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
        { from: ['prise', 'abandonnee'], to: 'a_instruire', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'risque',
      label: 'Suivi des risques',
      initial: 'identifie',
      states: [
        { key: 'identifie', label: 'Identifié', category: 'todo' },
        { key: 'en_traitement', label: 'En traitement', category: 'active' },
        { key: 'clos', label: 'Clos', category: 'done' },
        { key: 'ecarte', label: 'Écarté', category: 'cancelled' },
      ],
    },
    {
      key: 'achat',
      label: 'Cycle d’achat',
      initial: 'demande',
      states: [
        { key: 'demande', label: 'Demandée', category: 'todo' },
        { key: 'commandee', label: 'Commandée', category: 'active' },
        { key: 'receptionnee', label: 'Réceptionnée', category: 'active' },
        { key: 'payee', label: 'Payée', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['demande'], to: 'commandee', label: 'Commander', conditions: [{ op: 'filled', field: 'montant_engage', message: 'Renseignez le montant commandé.' }] },
        { from: ['commandee'], to: 'receptionnee', label: 'Réceptionner' },
        { from: ['receptionnee'], to: 'payee', label: 'Payer', conditions: [{ op: 'filled', field: 'montant_realise', message: 'Renseignez le montant payé.' }] },
        { from: ['demande', 'commandee', 'receptionnee'], to: 'annulee', label: 'Annuler l’achat', commentRequired: true },
        { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'document',
      label: 'Cycle documentaire (exemple)',
      initial: 'en_redaction',
      states: [
        { key: 'en_redaction', label: 'En rédaction', category: 'todo' },
        { key: 'a_valider', label: 'À valider', category: 'active' },
        { key: 'valide', label: 'Validé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
    },
    {
      key: 'reunion',
      label: 'Cycle des réunions',
      initial: 'planifiee',
      states: [
        { key: 'planifiee', label: 'Planifiée', category: 'todo' },
        { key: 'tenue', label: 'Tenue', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
    },
    {
      key: 'reserve',
      label: 'Suivi des réserves',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'active' },
        { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
        { key: 'levee', label: 'Levée', category: 'done' },
      ],
    },
  ],
  projectRoles: [
    { key: 'chef_projet', label: 'Chef de projet', description: 'Conduit le projet et prépare les jalons. Information seulement.' },
    { key: 'porteur', label: 'Porteur du besoin', description: 'Ordonne le carnet, accepte les éléments livrés et décide aux jalons. Information seulement.' },
    { key: 'equipe', label: 'Équipe de réalisation', description: 'Réalise les éléments du carnet au fil des itérations. Information seulement.' },
  ],
  phases: [
    {
      key: 'cadrage',
      label: 'Cadrage',
      description: 'Fixer objectifs et périmètre, constituer le premier carnet, décider de lancer.',
      deliverableTypes: ['document', 'histoire', 'action'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      exit: {
        label: 'Lancement décidé',
        derogable: true,
        deciderRole: 'porteur',
        checks: [
          { kind: 'project', condition: { op: 'all', conditions: [{ op: 'filled', field: 'objectifs' }, { op: 'filled', field: 'perimetre' }] }, message: 'Objectifs et périmètre sont écrits.' },
          { kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'note_cadrage' }] }, message: 'La note de cadrage est validée.' },
        ],
      },
    },
    {
      key: 'conception',
      label: 'Conception générale',
      description: 'Décrire l’architecture d’ensemble, ordonner le carnet, prévoir les versions.',
      deliverableTypes: ['document', 'histoire', 'version_produit'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      exit: {
        label: 'Conception validée',
        derogable: true,
        deciderRole: 'porteur',
        checks: [
          { kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'conception_generale' }] }, message: 'La conception générale est validée.' },
          { kind: 'min_items', typeKeys: ['histoire'], scope: 'project', min: 1, condition: { op: 'in', field: 'state', values: ['prete', 'en_cours', 'terminee'] }, message: 'Au moins un élément du carnet est prêt (ou déjà commencé).' },
        ],
      },
    },
    {
      key: 'realisation',
      label: 'Réalisation itérative',
      description: 'Enchaîner les itérations courtes, montrer le résultat à chaque fin d’itération.',
      deliverableTypes: ['iteration', 'tache', 'histoire', 'anomalie'],
      ownerRole: 'equipe',
      exit: {
        label: 'Réalisation terminée',
        derogable: true,
        deciderRole: 'porteur',
        checks: [
          { kind: 'min_items', typeKeys: ['iteration'], scope: 'project', min: 1, condition: done, message: 'Au moins une itération est terminée.' },
          { kind: 'all_items', typeKeys: ['iteration'], scope: 'project', condition: closed, message: 'Aucune itération ne reste en cours ou planifiée.' },
          { kind: 'all_items', typeKeys: ['tache'], scope: 'project', condition: closed, message: 'Aucune tâche ne reste ouverte.' },
        ],
      },
    },
    {
      key: 'recette',
      label: 'Recette et mise en service',
      description: 'Vérifier l’ensemble, livrer la version aux utilisateurs, accompagner le démarrage.',
      deliverableTypes: ['document', 'version_produit', 'action'],
      suggestedDurationDays: 20,
      ownerRole: 'chef_projet',
      exit: {
        label: 'Mise en service prononcée',
        derogable: true,
        deciderRole: 'porteur',
        checks: [
          { kind: 'min_items', typeKeys: ['version_produit'], scope: 'project', min: 1, condition: done, message: 'Au moins une version est livrée.' },
          { kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'pv_recette' }] }, message: 'Le procès-verbal de recette est validé.' },
          { kind: 'all_items', typeKeys: ['document'], scope: 'phase', condition: closed, message: 'Les documents de la recette sont validés ou abandonnés.' },
        ],
      },
    },
    {
      key: 'cloture',
      label: 'Clôture',
      description: 'Faire le bilan, transférer la suite, archiver.',
      deliverableTypes: ['document', 'enseignement'],
      suggestedDurationDays: 10,
      ownerRole: 'chef_projet',
      exit: {
        label: 'Projet clos',
        deciderRole: 'porteur',
        checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'bilan' }] }, message: 'Le bilan de projet est validé.' }],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'porteur',
    checks: [
      { kind: 'all_items', typeKeys: ['action'], scope: 'project', condition: closed, message: 'Aucune action ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
      ANOMALIES_CLOSE_CHECK,
    ],
  },
  views: [
    { key: 'carnet', label: 'Carnet', kind: 'list', typeKeys: ['histoire'], columns: ['ref', 'title', 'state', 'valeur', 'estimation', 'iteration', 'version'] },
    { key: 'tableau_taches', label: 'Tableau des tâches', kind: 'kanban', typeKeys: ['tache'] },
    { key: 'iterations', label: 'Itérations', kind: 'list', typeKeys: ['iteration'], columns: ['ref', 'title', 'state', 'debut', 'fin', 'objectif'] },
    { key: 'versions', label: 'Versions', kind: 'list', typeKeys: ['version_produit'], columns: ['ref', 'title', 'state', 'date_livraison'] },
    ...anomaliesViews('iteration'),
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance', 'charge'] },
    { key: 'tableau_actions', label: 'Tableau des actions', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['iteration', 'action', 'tache'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['iteration', 'version_produit', 'action', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'builtin', key: 'prochain-jalon' },
      { kind: 'view', view: 'iterations', label: 'Itération en cours', categories: ['active'], limit: 3 },
      { kind: 'builtin', key: 'retards' },
      { kind: 'view', view: 'anomalies', label: 'Anomalies ouvertes' },
      { kind: 'module', key: 'risks' },
      { kind: 'module', key: 'finance' },
      { kind: 'builtin', key: 'decisions' },
      { kind: 'builtin', key: 'prochaine-reunion' },
    ],
  },
  modules: {
    risks: {
      types: [{ typeKey: 'risque', probabilityField: 'probabilite', impactField: 'impact', scoreField: 'criticite', treatmentFields: ['plan_traitement', 'echeance_traitement'], ownerField: 'proprietaire' }],
      levels: [
        { key: 'faible', label: 'Faible', min: 1, color: '#15803d' },
        { key: 'moyen', label: 'Moyen', min: 4, color: '#ca8a04' },
        { key: 'eleve', label: 'Élevé', min: 8, color: '#ea580c' },
        { key: 'critique', label: 'Critique', min: 12, color: '#b91c1c' },
      ],
    },
    finance: {
      budget: {
        types: [{ typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise', categoryField: 'categorie' }],
        currency: '€',
        warningRatio: 0.9,
        envelopeField: 'enveloppe_budgetaire',
      },
      workload: { types: [{ typeKey: 'tache', loadField: 'charge' }, { typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' },
    },
    meetings: {
      meetingTypes: [
        {
          key: 'comite_pilotage',
          label: 'Comité de pilotage',
          description: 'Exemple : préparer et prononcer les jalons, suivre les écarts. À adapter librement.',
          agenda: ['Avancement', 'Jalon à prononcer', 'Risques', 'Décisions'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'points', kind: 'facts', title: 'Points examinés' },
            { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
            { key: 'a_confirmer', kind: 'uncertain', title: 'Points à confirmer' },
          ],
        },
        {
          key: 'planification',
          label: 'Planification d’itération',
          description: 'Exemple : choisir les éléments du carnet de l’itération. À adapter librement.',
          agenda: ['Objectif', 'Éléments retenus', 'Tâches'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'objectif', kind: 'facts', title: 'Objectif et éléments' },
            { key: 'valide', kind: 'validated', title: 'Tâches et décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'demonstration',
          label: 'Démonstration',
          description: 'Exemple : montrer le résultat de l’itération et recueillir les retours. À adapter librement.',
          agenda: ['Démonstration', 'Retours', 'Carnet'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'retours', kind: 'facts', title: 'Retours' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'note_cadrage', typeKey: 'document', title: 'Rédiger la note de cadrage', phase: 'cadrage', fields: { nature: 'note_cadrage', description: 'Objectifs, périmètre, organisation, grandes étapes.' } },
        { key: 'premier_carnet', typeKey: 'action', title: 'Constituer le premier carnet', phase: 'cadrage', fields: { priorite: 'haute' } },
        { key: 'conception', typeKey: 'document', title: 'Écrire la conception générale', phase: 'conception', fields: { nature: 'conception_generale' } },
        { key: 'premiere_version', typeKey: 'version_produit', title: 'Version 1', phase: 'conception' },
        { key: 'comite', typeKey: 'reunion', title: 'Comité de lancement', meetingType: 'comite_pilotage' },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
    // D-709 : points de l'estimation, rangés par le champ « Itération » ; vitesse moyenne sur les trois derniers terminés.
    // D-803 : une anomalie se range et se compte comme un élément du carnet ; les versions s'affichent sous les sprints.
    agile: {
      sprintType: 'iteration',
      items: [
        { typeKey: 'histoire', pointsField: 'estimation', sprintField: 'iteration', versionField: 'version' },
        { typeKey: 'anomalie', pointsField: 'estimation', sprintField: 'iteration', versionField: 'version' },
      ],
      versionType: 'version_produit',
      unit: 'points',
      velocityWindow: 3,
    },
  },
};
