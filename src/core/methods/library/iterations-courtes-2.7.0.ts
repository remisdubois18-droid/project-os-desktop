/**
 * Méthode prête à l'emploi « Scrum : itérations courtes », version 2.7.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 2.6.0 (`iterations-courtes-2.6.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-29) :
 * la carte « En retard » du tableau de bord, devant « Blocages » (D-871).
 * Aucun type, état ni champ ne disparaît : passage sans perte. En-tête de la 2.6.0 :
 *   Méthode prête à l'emploi « Scrum : itérations courtes », version 2.6.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 2.5.0 (`iterations-courtes-2.5.0.ts`, restée intacte) à `version` près et à de quoi suivre les anomalies et les versions (D-803) :
 *   le type « Anomalie », ses statuts, ses deux vues ; le type « Version » de la méthode Agile, sa vue, et le champ « Version prévue » du carnet,
 *   une carte « Anomalies ouvertes », un contrôle à la clôture, et les réglages de « Suivi des sprints » qui en tiennent
 *   compte ; puis le registre des enseignements (D-804).
 *   Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.5.0 :
 *     Méthode prête à l'emploi « Scrum : itérations courtes », version 2.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 2.4.0 (`iterations-courtes-2.4.0.ts`, restée intacte) à `version` près et à deux ajouts (D-709, D-710 ; M-07) : le bloc
 *     `modules.agile`, qui ouvre « Suivi des sprints » sans passer par le Studio, et la demande de l'objectif au démarrage et du bilan à la fin
 *     (`ask`, D-596), dont les conditions existaient déjà. Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte.
 *     En-tête de la 2.4.0 :
 *       Méthode prête à l'emploi « Scrum : itérations courtes », version 2.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 2.3.0 (`iterations-courtes-2.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 *       propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *       rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *       « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *       En-tête de la 2.3.0 :
 *         Méthode prête à l'emploi « Scrum : itérations courtes », version 2.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 2.2.0 (`iterations-courtes-2.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *         suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *         sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *         `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *         Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *         En-tête de la 2.2.0 :
 *           Méthode prête à l'emploi « Scrum : itérations courtes », version 2.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 2.1.0 (`iterations-courtes-2.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *           METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *           « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *           « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *           (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 2.1.0 :
 *             Méthode prête à l'emploi « Scrum : itérations courtes », version 2.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Recopiée de la 2.0.0 (`iterations-courtes-2.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *             « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *             montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 2.0.0 :
 *               Méthode prête à l'emploi « Scrum : itérations courtes », version 2.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *               Nouvelle version à côté de la 1.0.0, restée intacte (SM-32). Vocabulaire d'usage courant ; source citée : Guide Scrum 2020
 *               (CC BY-SA 4.0), aucune phrase du guide n'est reprise. Format 2 là où il sert : documents et réunions attendus. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';
import { ANOMALIES_CLOSE_CHECK, ANOMALIES_WORKFLOW, anomaliesType, anomaliesViews, versionType, VERSION_WORKFLOW } from './anomalies-agiles-d803';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

export const iterationsCourtes_2_7_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.iterations_courtes',
  version: '2.7.0',
  name: 'Scrum : itérations courtes',
  description:
    'Méthode inspirée de Scrum ; source citée : Guide Scrum 2020 (Ken Schwaber et Jeff Sutherland), licence CC BY-SA 4.0 ; aucun texte du guide n’est repris. ' +
    'Le produit avance par itérations courtes (sprints) : un carnet de produit ordonné, un objectif par sprint, un incrément utilisable à chaque fin de sprint, une revue et une rétrospective ; réunions de sprint attendues avant la fin des sprints. ' +
    EX,
  projectFields: [
    { key: 'vision', label: 'Vision du produit', type: 'longtext', description: 'À qui sert le produit et pourquoi. Exemple : « permettre aux habitants de déclarer un incident en deux minutes ».' },
    { key: 'objectif_produit', label: 'Objectif du produit', type: 'longtext' },
    { key: 'responsable_produit', label: 'Responsable du produit', type: 'person', description: 'Personne qui ordonne le carnet de produit.' },
    { key: 'facilitateur', label: 'Facilitateur', type: 'person', description: 'Personne qui aide l’équipe à appliquer la méthode et à lever les obstacles.' },
    { key: 'duree_sprint', label: 'Durée d’un sprint (jours)', type: 'number', min: 1, max: 30, defaultValue: 14, description: 'Un mois au plus. Exemple : 14 jours. ' + EX },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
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
        { key: 'sprint', label: 'Sprint', type: 'reference', refType: 'sprint' },
        { key: 'version', label: 'Version prévue', type: 'reference', refType: 'version_produit' },
      ],
      roles: { priority: 'valeur', description: 'description' },
    },
    {
      key: 'sprint',
      label: 'Sprint',
      pluralLabel: 'Sprints',
      refPrefix: 'S',
      titleLabel: 'Nom du sprint',
      description: 'Itération de durée fixe, avec un objectif ; elle se termine par une revue et une rétrospective.',
      traits: [],
      workflow: 'sprint',
      fields: [
        { key: 'objectif_sprint', label: 'Objectif du sprint', type: 'longtext' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'increment', label: 'Incrément', type: 'longtext', description: 'Ce qui est utilisable à la fin du sprint et montré en revue.' },
        { key: 'bilan', label: 'Bilan de la revue', type: 'longtext' },
      ],
      roles: { start: 'debut', due: 'fin', description: 'objectif_sprint' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin du sprint ne peut pas précéder son début.',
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
    versionType(EX),
    anomaliesType({ key: 'sprint', label: 'Sprint' }, EX),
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
      key: 'obstacle',
      label: 'Obstacle',
      pluralLabel: 'Obstacles',
      refPrefix: 'OB',
      description: 'Ce qui empêche l’équipe d’avancer et qu’elle ne peut pas lever seule.',
      traits: [],
      workflow: 'obstacle',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'porteur', label: 'Qui le lève', type: 'person' },
      ],
      roles: { assignee: 'porteur', description: 'description' },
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
      description: 'Document du produit ou de l’équipe, généré depuis un modèle ou importé, puis versionné. ' + EX,
      traits: ['document'],
      workflow: 'document',
      fields: [
        {
          key: 'nature',
          label: 'Nature du document',
          type: 'enum',
          options: [
            { key: 'vision', label: 'Vision du produit' },
            { key: 'definition_termine', label: 'Définition de « terminé »' },
            { key: 'feuille_route', label: 'Feuille de route' },
            { key: 'compte_rendu_revue', label: 'Compte rendu de revue' },
            { key: 'notes_version', label: 'Notes de version' },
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
      key: 'sprint',
      label: 'Cycle des sprints',
      initial: 'planifie',
      states: [
        { key: 'planifie', label: 'Planifié', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
        { key: 'annule', label: 'Annulé', category: 'cancelled' },
      ],
      transitions: [
        { from: ['planifie'], to: 'en_cours', label: 'Démarrer', ask: [{ field: 'objectif_sprint', required: true }], conditions: [{ op: 'filled', field: 'objectif_sprint', message: 'Fixez l’objectif du sprint avant de le démarrer.' }] },
        { from: ['en_cours'], to: 'termine', label: 'Terminer', ask: [{ field: 'bilan', required: true }], conditions: [{ op: 'filled', field: 'bilan', message: 'Écrivez le bilan de la revue avant de terminer le sprint.' }] },
        { from: ['planifie', 'en_cours'], to: 'annule', label: 'Annuler', commentRequired: true },
      ],
    },
    VERSION_WORKFLOW,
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
      key: 'obstacle',
      label: 'Levée des obstacles',
      initial: 'signale',
      states: [
        { key: 'signale', label: 'Signalé', category: 'todo', blocked: true },
        { key: 'en_traitement', label: 'En traitement', category: 'active', blocked: true },
        { key: 'leve', label: 'Levé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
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
    { key: 'responsable_produit', label: 'Responsable du produit', description: 'Ordonne le carnet et accepte les éléments terminés. Information seulement.' },
    { key: 'facilitateur', label: 'Facilitateur', description: 'Aide l’équipe à appliquer la méthode et à lever les obstacles. Information seulement.' },
    { key: 'commanditaire', label: 'Commanditaire', description: 'Finance le produit et décide de sa clôture. Information seulement.' },
  ],
  phases: [
    {
      key: 'lancement',
      label: 'Lancement',
      description: 'Partager la vision, constituer un premier carnet ordonné, convenir de la définition de « terminé ».',
      deliverableTypes: ['histoire', 'document'],
      suggestedDurationDays: 10,
      ownerRole: 'responsable_produit',
      points: [
        { id: 'pt_feuille_route', label: 'Feuille de route esquissée', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'feuille_route' }] }, message: 'Une feuille de route est validée.' }] },
      ],
      exit: {
        id: 'sortie_lancement',
        label: 'Prêt pour le premier sprint',
        derogable: true,
        deciderRole: 'responsable_produit',
        checks: [
          { kind: 'project', condition: { op: 'filled', field: 'vision' }, message: 'La vision du produit est écrite.' },
          { kind: 'min_items', typeKeys: ['histoire'], scope: 'project', min: 3, condition: { op: 'in', field: 'state', values: ['prete', 'en_cours', 'terminee'] }, message: 'Au moins trois éléments du carnet sont prêts (ou déjà commencés).' },
        ],
      },
    },
    {
      key: 'sprints',
      label: 'Sprints',
      description: 'Enchaîner des sprints de durée fixe : planification, travail quotidien, revue, rétrospective.',
      deliverableTypes: ['sprint', 'tache', 'histoire', 'anomalie', 'version_produit'],
      ownerRole: 'facilitateur',
      points: [
        { id: 'pt_revue', label: 'Compte rendu de revue tenu', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'compte_rendu_revue' }] }, message: 'Un compte rendu de revue est validé.' }] },
        { id: 'pt_point_quotidien', label: 'Points quotidiens tenus', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['reunion'], scope: 'project', min: 1, condition: done, message: 'Au moins une réunion est tenue.' }] },
      ],
      exit: {
        id: 'sortie_sprints',
        label: 'Fin des sprints',
        derogable: true,
        deciderRole: 'responsable_produit',
        checks: [
          { kind: 'min_items', typeKeys: ['sprint'], scope: 'project', min: 1, condition: done, message: 'Au moins un sprint est terminé.' },
          { kind: 'all_items', typeKeys: ['sprint'], scope: 'project', condition: closed, message: 'Aucun sprint ne reste en cours ou planifié.' },
          { kind: 'all_items', typeKeys: ['obstacle'], scope: 'project', condition: closed, message: 'Aucun obstacle ne reste ouvert.' },
        ],
      },
    },
    {
      key: 'cloture',
      label: 'Clôture',
      description: 'Livrer le dernier incrément, faire la rétrospective finale, remettre la documentation.',
      deliverableTypes: ['document', 'enseignement'],
      suggestedDurationDays: 10,
      ownerRole: 'responsable_produit',
      exit: {
        id: 'sortie_cloture',
        label: 'Produit remis',
        deciderRole: 'commanditaire',
        checks: [
          { kind: 'all_items', typeKeys: ['document'], scope: 'phase', condition: closed, message: 'Les documents de clôture sont validés ou abandonnés.' },
        ],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'commanditaire',
    checks: [
      { kind: 'all_items', typeKeys: ['tache'], scope: 'project', condition: closed, message: 'Aucune tâche ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
      ANOMALIES_CLOSE_CHECK,
    ],
  },
  deliverables: [
    { id: 'doc_definition_termine', label: 'Définition de « terminé »', description: 'Ce qu’il faut pour qu’un élément du carnet soit considéré comme terminé.', phase: 'lancement', point: 'sortie_lancement', typeKey: 'document', obligation: 'required' },
    { id: 'doc_feuille_route', label: 'Feuille de route', phase: 'lancement', point: 'pt_feuille_route', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_compte_rendu_revue', label: 'Compte rendu de revue', phase: 'sprints', point: 'pt_revue', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_notes_version', label: 'Notes de version', phase: 'cloture', point: 'sortie_cloture', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'reu_planification', label: 'Planification du sprint', objective: 'Choisir l’objectif du sprint et les éléments à traiter.', meetingType: 'planification', phase: 'sprints', point: 'sortie_sprints', roles: ['responsable_produit', 'facilitateur'], obligation: 'required' },
    { id: 'reu_revue', label: 'Revue du sprint', objective: 'Montrer l’incrément et recueillir les retours.', meetingType: 'revue', phase: 'sprints', point: 'sortie_sprints', roles: ['responsable_produit', 'facilitateur'], obligation: 'required' },
    { id: 'reu_retrospective', label: 'Rétrospective', objective: 'Décider ce que l’équipe améliore au sprint suivant.', meetingType: 'retrospective', phase: 'sprints', point: 'sortie_sprints', roles: ['facilitateur'], obligation: 'required' },
    { id: 'reu_point_quotidien', label: 'Point quotidien', objective: 'Faire le point sur l’avancement du jour et les obstacles.', meetingType: 'point_quotidien', phase: 'sprints', point: 'pt_point_quotidien', roles: ['facilitateur'], obligation: 'optional' },
  ],
  views: [
    { key: 'carnet', label: 'Carnet de produit', kind: 'list', typeKeys: ['histoire'], columns: ['ref', 'title', 'state', 'valeur', 'estimation', 'sprint', 'version'] },
    { key: 'tableau_carnet', label: 'Tableau du carnet', kind: 'kanban', typeKeys: ['histoire'] },
    { key: 'tableau_sprint', label: 'Tableau du sprint', kind: 'kanban', typeKeys: ['tache'] },
    { key: 'taches', label: 'Tâches', kind: 'list', typeKeys: ['tache'], columns: ['ref', 'title', 'state', 'responsable', 'histoire', 'echeance', 'charge'] },
    { key: 'sprints', label: 'Sprints', kind: 'list', typeKeys: ['sprint'], columns: ['ref', 'title', 'state', 'debut', 'fin', 'objectif_sprint'] },
    { key: 'versions', label: 'Versions', kind: 'list', typeKeys: ['version_produit'], columns: ['ref', 'title', 'state', 'date_livraison'] },
    ...anomaliesViews('sprint'),
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['sprint', 'tache'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['sprint', 'version_produit', 'tache', 'reunion'] },
    { key: 'obstacles', label: 'Obstacles', kind: 'list', typeKeys: ['obstacle'], columns: ['ref', 'title', 'state', 'porteur'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'view', view: 'sprints', label: 'Sprint en cours', categories: ['active'], limit: 3 },
      { kind: 'view', view: 'versions', label: 'Prochaines versions', categories: ['todo', 'active'] },
      { kind: 'view', view: 'obstacles', label: 'Obstacles ouverts' },
      { kind: 'view', view: 'anomalies', label: 'Anomalies ouvertes' },
      { kind: 'builtin', key: 'retards' },
      { kind: 'builtin', key: 'blocages' },
      { kind: 'builtin', key: 'prochaine-reunion' },
      { kind: 'module', key: 'risks' },
      { kind: 'module', key: 'finance' },
      { kind: 'builtin', key: 'decisions' },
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
      workload: { types: [{ typeKey: 'tache', loadField: 'charge' }], period: 'week', unit: 'j' },
    },
    meetings: {
      meetingTypes: [
        {
          key: 'planification',
          label: 'Planification du sprint',
          description: 'Exemple : choisir l’objectif du sprint et les éléments du carnet à réaliser. À adapter librement.',
          agenda: ['Objectif du sprint', 'Éléments retenus du carnet', 'Découpage en tâches'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'objectif', kind: 'facts', title: 'Objectif et éléments retenus' },
            { key: 'valide', kind: 'validated', title: 'Décisions et tâches validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'point_quotidien',
          label: 'Point quotidien',
          description: 'Exemple : quinze minutes debout pour synchroniser l’équipe et repérer les obstacles. À adapter librement.',
          agenda: ['Avancement vers l’objectif du sprint', 'Obstacles'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'echanges', kind: 'facts', title: 'Échanges' },
            { key: 'obstacles', kind: 'pending', title: 'Obstacles et propositions' },
          ],
        },
        {
          key: 'revue',
          label: 'Revue du sprint',
          description: 'Exemple : montrer l’incrément aux personnes concernées et adapter le carnet. À adapter librement.',
          agenda: ['Démonstration de l’incrément', 'Retours', 'Ajustement du carnet'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'demonstration', kind: 'facts', title: 'Démonstration et retours' },
            { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'retrospective',
          label: 'Rétrospective',
          description: 'Exemple : l’équipe examine sa façon de travailler et choisit une amélioration. À adapter librement.',
          agenda: ['Ce qui a bien marché', 'Ce qui peut s’améliorer', 'Amélioration retenue'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'constats', kind: 'facts', title: 'Constats' },
            { key: 'valide', kind: 'validated', title: 'Améliorations retenues' },
            { key: 'a_clarifier', kind: 'uncertain', title: 'Points à clarifier' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'vision', typeKey: 'document', title: 'Rédiger la vision du produit', phase: 'lancement', fields: { nature: 'vision' } },
        { key: 'definition_termine', typeKey: 'document', title: 'Convenir de la définition de « terminé »', phase: 'lancement', fields: { nature: 'definition_termine' } },
        { key: 'premier_carnet', typeKey: 'histoire', title: 'Premier élément du carnet (à réécrire)', phase: 'lancement', fields: { description: 'En tant que…, je veux…, afin de…' }, checked: false },
        { key: 'premier_sprint', typeKey: 'sprint', title: 'Sprint 1', phase: 'sprints', },
        { key: 'planification', typeKey: 'reunion', title: 'Planification du sprint 1', meetingType: 'planification' },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
    // D-709 : points de l'estimation, rangés par le champ « Sprint » ; vitesse moyenne sur les trois derniers terminés.
    // D-803 : une anomalie se range et se compte comme un élément du carnet ; les versions s'affichent sous les sprints.
    agile: {
      sprintType: 'sprint',
      items: [
        { typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint', versionField: 'version' },
        { typeKey: 'anomalie', pointsField: 'estimation', sprintField: 'sprint', versionField: 'version' },
      ],
      versionType: 'version_produit',
      unit: 'points',
      velocityWindow: 3,
    },
  },
};
