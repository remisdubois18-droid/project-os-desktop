/**
 * Méthode prête à l'emploi « Management de projet (inspirée du PMBOK® Guide, 8e édition) », version 2.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 2.4.0 (`cinq-temps-2.4.0.ts`, restée intacte) à `version` près et à ceci : la fin d'un lot de travaux ne peut pas précéder
 * son début (audit du 2026-12-30, D-1231).
 * Aucun type, état ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.4.0 :
 *   Méthode prête à l'emploi « Management de projet (inspirée du PMBOK® Guide, 8e édition) », version 2.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 2.3.0 (`cinq-temps-2.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 *   propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *   rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *   « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *   En-tête de la 2.3.0 :
 *     Méthode prête à l'emploi « Management de projet (inspirée du PMBOK® Guide, 8e édition) », version 2.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 2.2.0 (`cinq-temps-2.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *     suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *     sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *     `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *     Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *     En-tête de la 2.2.0 :
 *       Méthode prête à l'emploi « Management de projet (inspirée du PMBOK® Guide, 8e édition) », version 2.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 2.1.0 (`cinq-temps-2.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *       METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *       « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *       « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *       (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 2.1.0 :
 *         Méthode prête à l'emploi « Management de projet (inspirée du PMBOK® Guide, 8e édition) », version 2.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 2.0.0 (`cinq-temps-2.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *         « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *         montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 2.0.0 :
 *           Méthode prête à l'emploi « Management de projet (inspirée du PMBOK® Guide, 8e édition) », version 2.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Nouvelle version à côté de la 1.0.0, restée intacte (SM-31). Contenu rédigé par nous, vocabulaire générique : aucune phrase d'un manuel officiel.
 *           Format 2 là où il sert : documents et réunions attendus, points de validation. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

export const cinqTemps_2_5_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.cinq_temps',
  version: '2.5.0',
  name: 'Management de projet (inspirée du PMBOK® Guide, 8e édition)',
  description:
    'PMBOK® est une marque déposée du Project Management Institute, Inc. ; cette méthode n’est ni affiliée ni approuvée par le Project Management Institute ; aucun texte officiel n’est repris. ' +
    'Inspirée de la 8e édition du PMBOK® Guide (novembre 2025), connue de façon indirecte : aucun manuel n’a été lu ; les noms des domaines de cette édition sont non vérifiés et ne sont pas cités. ' +
    'Le projet passe par l’initialisation, la planification, l’exécution avec une maîtrise continue des écarts, puis la clôture ; valeur attendue décrite, parties prenantes identifiées, changements arbitrés, enseignements consignés ; documents et réunions attendus à chaque fin d’Étape. ' +
    EX,
  projectFields: [
    { key: 'objectifs', label: 'Objectifs', type: 'longtext' },
    { key: 'perimetre', label: 'Périmètre', type: 'longtext', description: 'Ce qui est compris et ce qui est exclu.' },
    { key: 'valeur_attendue', label: 'Valeur attendue', type: 'longtext', description: 'Ce que le projet apporte et comment on saura qu’elle est obtenue. Exemple : « délai de réponse divisé par deux, mesuré chaque mois ».' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'commanditaire', label: 'Commanditaire', type: 'person' },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
  ],
  objectTypes: [
    {
      key: 'lot',
      label: 'Lot de travaux',
      pluralLabel: 'Lots de travaux',
      refPrefix: 'LT',
      description: 'Partie du périmètre, assez petite pour être estimée et confiée. ' + EX,
      traits: [],
      workflow: 'lot',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
      ],
      roles: { start: 'debut', due: 'fin', assignee: 'responsable', description: 'description' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin du lot ne peut pas précéder son début.',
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
      key: 'livrable',
      label: 'Livrable',
      pluralLabel: 'Livrables',
      refPrefix: 'L',
      description: 'Résultat vérifiable que le projet doit produire, avec ses critères d’acceptation. ' + EX,
      traits: ['deliverable'],
      workflow: 'livrable',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'criteres_acceptation', label: 'Critères d’acceptation', type: 'longtext' },
        { key: 'lot', label: 'Lot de travaux', type: 'reference', refType: 'lot' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { due: 'echeance', assignee: 'responsable', description: 'description' },
    },
    {
      key: 'partie_prenante',
      label: 'Partie prenante',
      pluralLabel: 'Parties prenantes',
      refPrefix: 'PP',
      titleLabel: 'Personne ou groupe',
      description: 'Personne ou groupe concerné par le projet, avec son influence et son intérêt. ' + EX,
      traits: [],
      workflow: 'partie_prenante',
      fields: [
        {
          key: 'influence',
          label: 'Influence',
          type: 'enum',
          options: [
            { key: 'forte', label: 'Forte' },
            { key: 'moyenne', label: 'Moyenne' },
            { key: 'faible', label: 'Faible' },
          ],
        },
        {
          key: 'interet',
          label: 'Intérêt',
          type: 'enum',
          options: [
            { key: 'fort', label: 'Fort' },
            { key: 'moyen', label: 'Moyen' },
            { key: 'faible', label: 'Faible' },
          ],
        },
        { key: 'attentes', label: 'Attentes', type: 'longtext' },
        { key: 'communication', label: 'Façon de l’associer', type: 'longtext', description: 'Exemple : « point mensuel », « informé par courriel ».' },
      ],
      roles: { description: 'attentes' },
    },
    {
      key: 'changement',
      label: 'Demande de changement',
      pluralLabel: 'Demandes de changement',
      refPrefix: 'C',
      traits: ['change'],
      workflow: 'changement',
      fields: [
        { key: 'demandeur', label: 'Demandeur', type: 'person' },
        { key: 'responsable', label: 'Responsable de l’instruction', type: 'person' },
        { key: 'description', label: 'Changement demandé', type: 'longtext' },
        { key: 'impact_delai', label: 'Impact sur le délai (jours)', type: 'number' },
        { key: 'impact_cout', label: 'Impact sur le coût', type: 'number' },
        { key: 'impact_perimetre', label: 'Impact sur le périmètre', type: 'longtext' },
      ],
      roles: { assignee: 'responsable', description: 'description' },
    },
    {
      key: 'enseignement',
      label: 'Enseignement',
      pluralLabel: 'Enseignements',
      refPrefix: 'E',
      description: 'Ce que le projet a appris et qui servira à d’autres projets.',
      traits: [],
      workflow: 'enseignement',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'recommandation', label: 'Recommandation', type: 'longtext' },
      ],
      roles: { description: 'description' },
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
            { key: 'charte', label: 'Charte de projet' },
            { key: 'plan_management', label: 'Plan de management du projet' },
            { key: 'registre_parties', label: 'Registre des parties prenantes' },
            { key: 'rapport_avancement', label: 'Rapport d’avancement' },
            { key: 'pv_acceptation', label: 'Procès-verbal d’acceptation' },
            { key: 'rapport_cloture', label: 'Rapport de clôture' },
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
      key: 'lot',
      label: 'Suivi des lots',
      initial: 'prevu',
      states: [
        { key: 'prevu', label: 'Prévu', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
    },
    {
      key: 'livrable',
      label: 'Cycle des livrables',
      initial: 'a_produire',
      states: [
        { key: 'a_produire', label: 'À produire', category: 'todo' },
        { key: 'en_production', label: 'En production', category: 'active' },
        { key: 'a_verifier', label: 'À vérifier', category: 'active' },
        { key: 'accepte', label: 'Accepté', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_produire'], to: 'en_production', label: 'Commencer' },
        { from: ['en_production'], to: 'a_verifier', label: 'Soumettre à vérification' },
        { from: ['a_verifier'], to: 'en_production', label: 'Reprendre', commentRequired: true },
        { from: ['a_verifier'], to: 'accepte', label: 'Accepter', conditions: [{ op: 'filled', field: 'criteres_acceptation', message: 'Renseignez les critères d’acceptation avant d’accepter.' }] },
        { from: ['a_produire', 'en_production', 'a_verifier'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
        { from: ['accepte', 'abandonne'], to: 'en_production', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'partie_prenante',
      label: 'Suivi des parties prenantes',
      initial: 'identifiee',
      states: [
        { key: 'identifiee', label: 'Identifiée', category: 'todo' },
        { key: 'associee', label: 'Associée', category: 'active' },
        { key: 'sortie', label: 'Plus concernée', category: 'done' },
      ],
    },
    {
      key: 'changement',
      label: 'Arbitrage des changements',
      initial: 'demandee',
      states: [
        { key: 'demandee', label: 'Demandée', category: 'todo' },
        { key: 'en_instruction', label: 'En instruction', category: 'active' },
        { key: 'approuvee', label: 'Approuvée', category: 'done' },
        { key: 'rejetee', label: 'Rejetée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['demandee'], to: 'en_instruction', label: 'Instruire' },
        {
          from: ['en_instruction'],
          to: 'approuvee',
          label: 'Approuver',
          commentRequired: true,
          conditions: [
            {
              op: 'any',
              message: 'Décrivez au moins un impact (délai, coût ou périmètre) avant l’arbitrage.',
              conditions: [
                { op: 'filled', field: 'impact_delai' },
                { op: 'filled', field: 'impact_cout' },
                { op: 'filled', field: 'impact_perimetre' },
              ],
            },
          ],
        },
        { from: ['demandee', 'en_instruction'], to: 'rejetee', label: 'Rejeter', commentRequired: true },
      ],
    },
    {
      key: 'enseignement',
      label: 'Enseignements',
      initial: 'note',
      states: [
        { key: 'note', label: 'Noté', category: 'todo' },
        { key: 'partage', label: 'Partagé', category: 'done' },
        { key: 'ecarte', label: 'Écarté', category: 'cancelled' },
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
    { key: 'commanditaire', label: 'Commanditaire', description: 'Autorise le projet et décide de ses grandes étapes. Information seulement.' },
    { key: 'chef_projet', label: 'Chef de projet', description: 'Conduit le projet et maîtrise les écarts. Information seulement.' },
  ],
  phases: [
    {
      key: 'initialisation',
      label: 'Initialisation',
      description: 'Autoriser le projet : objectifs, périmètre, parties prenantes, charte.',
      deliverableTypes: ['document', 'partie_prenante'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_valeur', label: 'Valeur attendue décrite', level: 'info', checks: [{ kind: 'project', condition: { op: 'filled', field: 'valeur_attendue' }, message: 'La valeur attendue du projet est écrite.' }] },
        { id: 'pt_parties', label: 'Registre des parties prenantes ouvert', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['partie_prenante'], scope: 'project', min: 1, message: 'Au moins une partie prenante est identifiée.' }] },
      ],
      exit: {
        id: 'sortie_initialisation',
        label: 'Projet autorisé',
        derogable: true,
        deciderRole: 'commanditaire',
        checks: [
          { kind: 'project', condition: { op: 'all', conditions: [{ op: 'filled', field: 'objectifs' }, { op: 'filled', field: 'perimetre' }] }, message: 'Objectifs et périmètre sont écrits.' },
          { kind: 'min_items', typeKeys: ['partie_prenante'], scope: 'project', min: 1, message: 'Au moins une partie prenante est identifiée.' },
        ],
      },
    },
    {
      key: 'planification',
      label: 'Planification',
      description: 'Découper le périmètre en lots, estimer, planifier, préparer les risques et le budget.',
      deliverableTypes: ['lot', 'livrable', 'risque', 'ligne_budgetaire', 'document'],
      suggestedDurationDays: 20,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_planification',
        label: 'Plan approuvé',
        derogable: true,
        deciderRole: 'commanditaire',
        checks: [
          { kind: 'min_items', typeKeys: ['lot'], scope: 'project', min: 1, condition: { op: 'in', field: 'category', values: ['todo', 'active', 'done'] }, message: 'Le périmètre est découpé en lots de travaux (non abandonnés).' },
        ],
      },
    },
    {
      key: 'execution',
      label: 'Exécution et maîtrise',
      description: 'Produire les livrables ; mesurer les écarts de délai, de coût et de périmètre ; arbitrer les changements.',
      deliverableTypes: ['livrable', 'action', 'changement', 'document'],
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_avancement', label: 'Rapport d’avancement à jour', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'rapport_avancement' }] }, message: 'Un rapport d’avancement est validé.' }] },
        { id: 'pt_pilotage', label: 'Comité de pilotage tenu', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['reunion'], scope: 'project', min: 1, condition: done, message: 'Au moins une réunion est tenue.' }] },
      ],
      exit: {
        id: 'sortie_execution',
        label: 'Livrables acceptés',
        derogable: true,
        deciderRole: 'commanditaire',
        checks: [
          { kind: 'min_items', typeKeys: ['livrable'], scope: 'project', min: 1, condition: done, message: 'Au moins un livrable est accepté.' },
          { kind: 'all_items', typeKeys: ['livrable'], scope: 'project', condition: closed, message: 'Tous les livrables sont acceptés ou abandonnés.' },
          { kind: 'all_items', typeKeys: ['changement'], scope: 'project', condition: closed, message: 'Aucune demande de changement ne reste en cours d’arbitrage.' },
        ],
      },
    },
    {
      key: 'cloture',
      label: 'Clôture',
      description: 'Faire accepter le résultat, consigner les enseignements, archiver.',
      deliverableTypes: ['document', 'enseignement'],
      suggestedDurationDays: 10,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_cloture',
        label: 'Clôture approuvée',
        deciderRole: 'commanditaire',
        checks: [
          { kind: 'min_items', typeKeys: ['enseignement'], scope: 'project', min: 1, condition: { op: 'in', field: 'category', values: ['todo', 'done'] }, message: 'Au moins un enseignement est consigné (noté ou partagé).' },
        ],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'commanditaire',
    checks: [
      { kind: 'all_items', typeKeys: ['action'], scope: 'project', condition: closed, message: 'Aucune action ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['lot'], scope: 'project', condition: closed, message: 'Tous les lots de travaux sont terminés ou abandonnés.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
    ],
  },
  deliverables: [
    { id: 'doc_charte', label: 'Charte de projet', description: 'Pourquoi le projet, ce qu’il vise, qui l’autorise.', phase: 'initialisation', point: 'sortie_initialisation', typeKey: 'document', obligation: 'required' },
    { id: 'doc_registre_parties', label: 'Registre des parties prenantes', phase: 'initialisation', point: 'pt_parties', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_plan_management', label: 'Plan de management du projet', phase: 'planification', point: 'sortie_planification', typeKey: 'document', obligation: 'required' },
    { id: 'doc_rapport_avancement', label: 'Rapport d’avancement', phase: 'execution', point: 'pt_avancement', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_pv_acceptation', label: 'Procès-verbal d’acceptation', phase: 'execution', point: 'sortie_execution', typeKey: 'document', obligation: 'required' },
    { id: 'doc_rapport_cloture', label: 'Rapport de clôture', phase: 'cloture', point: 'sortie_cloture', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'reu_lancement', label: 'Réunion de lancement', objective: 'Partager les objectifs et le périmètre avec l’équipe et les parties prenantes.', meetingType: 'lancement', phase: 'initialisation', point: 'sortie_initialisation', roles: ['commanditaire', 'chef_projet'], obligation: 'required' },
    { id: 'reu_comite_pilotage', label: 'Comité de pilotage', objective: 'Suivre l’avancement et arbitrer les changements.', meetingType: 'comite_pilotage', phase: 'execution', point: 'pt_pilotage', roles: ['commanditaire', 'chef_projet'], obligation: 'optional' },
    { id: 'reu_bilan_cloture', label: 'Bilan de clôture', objective: 'Faire accepter le résultat et consigner les enseignements.', meetingType: 'comite_pilotage', phase: 'cloture', point: 'sortie_cloture', roles: ['commanditaire', 'chef_projet'], obligation: 'required' },
  ],
  views: [
    { key: 'lots', label: 'Lots de travaux', kind: 'list', typeKeys: ['lot'], columns: ['ref', 'title', 'state', 'responsable', 'debut', 'fin'] },
    { key: 'livrables', label: 'Livrables', kind: 'list', typeKeys: ['livrable'], columns: ['ref', 'title', 'state', 'lot', 'responsable', 'echeance'] },
    { key: 'parties_prenantes', label: 'Parties prenantes', kind: 'list', typeKeys: ['partie_prenante'], columns: ['ref', 'title', 'state', 'influence', 'interet'] },
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance', 'charge'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['lot', 'livrable', 'action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['livrable', 'action', 'reunion'] },
    { key: 'changements', label: 'Changements', kind: 'list', typeKeys: ['changement'], columns: ['ref', 'title', 'state', 'demandeur', 'responsable', 'impact_delai', 'impact_cout'] },
    { key: 'enseignements', label: 'Enseignements', kind: 'list', typeKeys: ['enseignement'], columns: ['ref', 'title', 'state'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'builtin', key: 'prochain-jalon' },
      { kind: 'builtin', key: 'retards' },
      { kind: 'view', view: 'changements', label: 'Changements à arbitrer', categories: ['todo', 'active'] },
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
      workload: { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' },
    },
    meetings: {
      meetingTypes: [
        {
          key: 'lancement',
          label: 'Réunion de lancement',
          description: 'Exemple : présenter le projet, son organisation et ses règles aux parties prenantes. À adapter librement.',
          agenda: ['Objectifs et périmètre', 'Organisation', 'Prochaines étapes'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'points', kind: 'facts', title: 'Points présentés' },
            { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'comite_pilotage',
          label: 'Comité de pilotage',
          description: 'Exemple : suivre l’avancement, les écarts et arbitrer les changements. À adapter librement.',
          agenda: ['Avancement et écarts', 'Changements à arbitrer', 'Risques', 'Décisions'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'points', kind: 'facts', title: 'Points examinés' },
            { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
            { key: 'a_confirmer', kind: 'uncertain', title: 'Points à confirmer' },
          ],
        },
        {
          key: 'point_equipe',
          label: 'Point d’équipe',
          description: 'Exemple : coordonner les travaux en cours. À adapter librement.',
          agenda: ['Avancement', 'Difficultés', 'Prochaines actions'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'echanges', kind: 'facts', title: 'Échanges' },
            { key: 'actions', kind: 'validated', title: 'Actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'charte', typeKey: 'document', title: 'Rédiger la charte de projet', phase: 'initialisation', fields: { nature: 'charte', description: 'Objectifs, périmètre, commanditaire, grandes étapes.' } },
        { key: 'parties_prenantes', typeKey: 'action', title: 'Identifier les parties prenantes', phase: 'initialisation', fields: { priorite: 'haute' } },
        { key: 'plan', typeKey: 'document', title: 'Établir le plan de management du projet', phase: 'planification', fields: { nature: 'plan_management' } },
        { key: 'decoupage', typeKey: 'action', title: 'Découper le périmètre en lots de travaux', phase: 'planification' },
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', meetingType: 'lancement' },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
  },
};
