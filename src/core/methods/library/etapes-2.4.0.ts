/**
 * Méthode prête à l'emploi « Étapes contrôlées (inspirée de PRINCE2® 7) », version 2.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 2.3.0 (`etapes-2.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 * propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 * rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 * « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 * En-tête de la 2.3.0 :
 *   Méthode prête à l'emploi « Étapes contrôlées (inspirée de PRINCE2® 7) », version 2.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 2.2.0 (`etapes-2.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *   suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *   sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *   `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *   Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *   En-tête de la 2.2.0 :
 *     Méthode prête à l'emploi « Étapes contrôlées (inspirée de PRINCE2® 7) », version 2.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 2.1.0 (`etapes-2.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *     METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *     « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *     « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *     (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 2.1.0 :
 *       Méthode prête à l'emploi « Étapes contrôlées (inspirée de PRINCE2® 7) », version 2.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 2.0.0 (`etapes-2.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *       « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *       montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 2.0.0 :
 *         Méthode prête à l'emploi « Étapes contrôlées (inspirée de PRINCE2® 7) », version 2.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Nouvelle version à côté de la 1.0.0, restée intacte (SM-31). Contenu rédigé par nous, vocabulaire générique : aucune phrase d'un manuel officiel.
 *         Format 2 là où il sert : documents et réunions attendus, points de validation. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

export const etapes_2_4_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.etapes',
  version: '2.4.0',
  name: 'Étapes contrôlées (inspirée de PRINCE2® 7)',
  description:
    'PRINCE2® est une marque déposée de PeopleCert ; cette méthode n’est ni affiliée ni approuvée ni certifiée par PeopleCert ; aucun texte officiel n’est repris. ' +
    'Inspirée de la 7e édition (2023) d’après sa structure publique de haut niveau (principes, pratiques, processus, personnes, adaptation), connue de façon indirecte : aucun manuel n’a été lu et les noms de processus ne sont pas revérifiés. ' +
    'Projet piloté Étape par Étape : à la fin de chaque Étape, le comité de pilotage vérifie que le projet reste justifié et décide de poursuivre. Écarts suivis par tolérances, registres des risques, des problèmes et des enseignements ; documents et réunions attendus à chaque fin d’Étape. ' +
    EX,
  projectFields: [
    { key: 'justification', label: 'Justification du projet', type: 'longtext', description: 'Pourquoi le projet vaut la peine : bénéfices attendus, coûts, risques principaux. Exemple : « réduire de moitié le délai de traitement des demandes ».' },
    { key: 'benefices', label: 'Bénéfices attendus', type: 'longtext' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'commanditaire', label: 'Commanditaire', type: 'person', description: 'Personne qui porte le projet et répond de sa justification.' },
    { key: 'personnes_cles', label: 'Personnes concernées', type: 'longtext', description: 'Qui est concerné par le projet, ce que chacun attend, comment l’associer. Exemple : « les agents du service, informés chaque mois ».' },
    { key: 'adaptation', label: 'Adaptation de la méthode', type: 'longtext', description: 'Ce qui est allégé ou renforcé pour ce projet, et pourquoi. Exemple : « un seul comité par étape, plan d’étape en une page ».' },
    { key: 'tolerance_delai', label: 'Tolérance de délai (jours)', type: 'number', min: 0, description: 'Écart accepté sans remonter au comité. Exemple : « 10 ». ' + EX },
    { key: 'tolerance_cout', label: 'Tolérance de coût (%)', type: 'number', min: 0, max: 100, description: 'Écart de coût accepté sans remonter au comité. Exemple : « 5 ». ' + EX },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0, description: 'Budget maximum du projet. Exemple : « 50 000 ».' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
  ],
  objectTypes: [
    {
      key: 'produit',
      label: 'Produit',
      pluralLabel: 'Produits',
      refPrefix: 'P',
      description: 'Résultat que le projet doit livrer (produit, document, service), avec ses critères de qualité. ' + EX,
      traits: ['deliverable'],
      workflow: 'produit',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'criteres_qualite', label: 'Critères de qualité', type: 'longtext', description: 'Ce qui permet de dire que le produit est conforme. Exemple : « relu et approuvé par le commanditaire ».' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { due: 'echeance', assignee: 'responsable', description: 'description' },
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
        { key: 'charge', label: 'Charge (j)', type: 'number', min: 0, description: 'Durée de travail estimée, en jours. Exemple : « 3 ».' },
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
      key: 'probleme',
      label: 'Problème',
      pluralLabel: 'Problèmes',
      refPrefix: 'PB',
      description: 'Écart, difficulté ou demande à traiter, y compris une demande de changement. ' + EX,
      traits: [],
      workflow: 'probleme',
      fields: [
        {
          key: 'nature',
          label: 'Nature',
          type: 'enum',
          options: [
            { key: 'demande_changement', label: 'Demande de changement' },
            { key: 'non_conformite', label: 'Non-conformité' },
            { key: 'difficulte', label: 'Difficulté' },
          ],
        },
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'emetteur', label: 'Émetteur', type: 'person' },
        { key: 'responsable', label: 'Responsable du traitement', type: 'person' },
        { key: 'impact_delai', label: 'Impact sur le délai (jours)', type: 'number' },
        { key: 'impact_cout', label: 'Impact sur le coût', type: 'number' },
        { key: 'hors_tolerance', label: 'Hors tolérance', type: 'boolean', description: 'Coché quand l’écart dépasse les tolérances : le comité doit trancher.' },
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
      key: 'risque',
      label: 'Risque',
      pluralLabel: 'Risques',
      refPrefix: 'RQ',
      description: 'Événement incertain qui pourrait affecter le projet. ' + EX,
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
        {
          key: 'reponse',
          label: 'Réponse au risque',
          type: 'enum',
          options: [
            { key: 'eviter', label: 'Éviter' },
            { key: 'reduire', label: 'Réduire' },
            { key: 'transferer', label: 'Transférer' },
            { key: 'partager', label: 'Partager' },
            { key: 'accepter', label: 'Accepter' },
          ],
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
      description: 'Dépense prévue, commandée puis payée ; son cycle d’achat est le workflow du type. ' + EX,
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
            { key: 'lettre_mission', label: 'Lettre de mission' },
            { key: 'dossier_justification', label: 'Dossier de justification' },
            { key: 'plan_projet', label: 'Plan de projet' },
            { key: 'plan_etape', label: 'Plan d’étape' },
            { key: 'rapport_avancement', label: 'Rapport d’avancement' },
            { key: 'rapport_fin_etape', label: 'Rapport de fin d’étape' },
            { key: 'rapport_ecart', label: 'Rapport d’écart hors tolérance' },
            { key: 'rapport_fin_projet', label: 'Rapport de fin de projet' },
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
      key: 'produit',
      label: 'Cycle des produits',
      initial: 'a_produire',
      states: [
        { key: 'a_produire', label: 'À produire', category: 'todo' },
        { key: 'en_production', label: 'En production', category: 'active' },
        { key: 'en_revue', label: 'En revue qualité', category: 'active' },
        { key: 'approuve', label: 'Approuvé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_produire'], to: 'en_production', label: 'Commencer' },
        { from: ['en_production'], to: 'en_revue', label: 'Soumettre à la revue qualité' },
        { from: ['en_revue'], to: 'en_production', label: 'Reprendre', commentRequired: true },
        { from: ['en_revue'], to: 'approuve', label: 'Approuver', conditions: [{ op: 'filled', field: 'criteres_qualite', message: 'Renseignez les critères de qualité avant d’approuver.' }] },
        { from: ['a_produire', 'en_production', 'en_revue'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
        { from: ['approuve', 'abandonne'], to: 'en_production', label: 'Rouvrir', commentRequired: true },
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
      key: 'probleme',
      label: 'Traitement des problèmes',
      initial: 'ouvert',
      states: [
        { key: 'ouvert', label: 'Ouvert', category: 'todo' },
        { key: 'en_analyse', label: 'En analyse', category: 'active' },
        { key: 'remonte', label: 'Remonté au comité', category: 'active', blocked: true },
        { key: 'resolu', label: 'Résolu', category: 'done' },
        { key: 'rejete', label: 'Rejeté', category: 'cancelled' },
      ],
      transitions: [
        { from: ['ouvert'], to: 'en_analyse', label: 'Analyser' },
        {
          from: ['en_analyse'],
          to: 'remonte',
          label: 'Remonter au comité',
          conditions: [{ op: 'eq', field: 'hors_tolerance', value: true, message: 'Seul un écart hors tolérance remonte au comité.' }],
        },
        { from: ['en_analyse', 'remonte'], to: 'resolu', label: 'Résoudre', commentRequired: true },
        { from: ['ouvert', 'en_analyse', 'remonte'], to: 'rejete', label: 'Rejeter', commentRequired: true },
        { from: ['resolu', 'rejete'], to: 'ouvert', label: 'Rouvrir', commentRequired: true },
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
      key: 'risque',
      label: 'Suivi des risques',
      initial: 'identifie',
      states: [
        { key: 'identifie', label: 'Identifié', category: 'todo' },
        { key: 'en_traitement', label: 'En traitement', category: 'active' },
        { key: 'clos', label: 'Clos', category: 'done' },
        { key: 'ecarte', label: 'Écarté', category: 'cancelled' },
      ],
      transitions: [
        { from: ['identifie'], to: 'en_traitement', label: 'Traiter', conditions: [{ op: 'filled', field: 'reponse', message: 'Choisissez une réponse au risque.' }] },
        { from: ['identifie', 'en_traitement'], to: 'clos', label: 'Clore', commentRequired: true },
        { from: ['identifie'], to: 'ecarte', label: 'Écarter', commentRequired: true },
        { from: ['clos', 'ecarte'], to: 'identifie', label: 'Rouvrir', commentRequired: true },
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
    { key: 'comite', label: 'Comité de pilotage', description: 'Commanditaire et personnes qu’il associe : décide de poursuivre à chaque fin d’étape. Information seulement.' },
    { key: 'chef_projet', label: 'Chef de projet', description: 'Conduit le projet au quotidien dans les tolérances. Information seulement.' },
  ],
  phases: [
    {
      key: 'lancement',
      label: 'Lancement',
      description: 'Vérifier que le projet est justifié et prêt à démarrer : lettre de mission, justification, organisation.',
      deliverableTypes: ['document', 'decision'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_adaptation', label: 'Adaptation de la méthode décidée', level: 'info', checks: [{ kind: 'project', condition: { op: 'filled', field: 'adaptation' }, message: 'L’adaptation de la méthode au projet est écrite.' }] },
        { id: 'pt_personnes', label: 'Personnes concernées identifiées', level: 'info', checks: [{ kind: 'project', condition: { op: 'filled', field: 'personnes_cles' }, message: 'Les personnes concernées et leurs attentes sont notées.' }] },
      ],
      exit: {
        id: 'sortie_lancement',
        label: 'Lancement accepté',
        derogable: true,
        deciderRole: 'comite',
        checks: [
          { kind: 'project', condition: { op: 'filled', field: 'justification' }, message: 'La justification du projet est renseignée.' },
          { kind: 'project', condition: { op: 'filled', field: 'commanditaire' }, message: 'Le commanditaire est désigné.' },
        ],
      },
    },
    {
      key: 'preparation',
      label: 'Préparation',
      description: 'Établir le plan de projet, les tolérances, les registres et le dossier de justification détaillé.',
      deliverableTypes: ['document', 'produit', 'risque'],
      suggestedDurationDays: 30,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_preparation',
        label: 'Plan approuvé',
        derogable: true,
        deciderRole: 'comite',
        checks: [
          { kind: 'min_items', typeKeys: ['risque'], scope: 'project', min: 1, message: 'Au moins un risque est identifié.' },
          { kind: 'project', condition: { op: 'filled', field: 'enveloppe_budgetaire' }, message: 'L’enveloppe budgétaire est renseignée.' },
        ],
      },
    },
    {
      key: 'etape_1',
      label: 'Étape de livraison 1',
      description: 'Produire les produits de l’étape ; à la fin, le comité décide de poursuivre. Exemple de deux étapes : copiez la méthode pour en ajouter.',
      deliverableTypes: ['produit', 'action', 'probleme', 'document'],
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_plan_etape_1', label: 'Plan de l’étape à jour', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['produit'], scope: 'phase', min: 1, message: 'Au moins un produit est prévu dans l’étape.' }] },
        { id: 'pt_ecarts_1', label: 'Écarts hors tolérance traités', level: 'info', checks: [{ kind: 'all_items', typeKeys: ['probleme'], scope: 'project', condition: { op: 'neq', field: 'state', value: 'remonte' }, message: 'Aucun problème n’attend une décision du comité.' }] },
      ],
      exit: {
        id: 'sortie_etape_1',
        label: 'Poursuite décidée',
        derogable: true,
        deciderRole: 'comite',
        checks: [
          { kind: 'all_items', typeKeys: ['produit'], scope: 'phase', condition: closed, message: 'Tous les produits de l’étape sont approuvés ou abandonnés.' },
          { kind: 'all_items', typeKeys: ['probleme'], scope: 'project', condition: { op: 'neq', field: 'state', value: 'remonte' }, message: 'Aucun problème n’attend une décision du comité.' },
          { kind: 'project', condition: { op: 'filled', field: 'justification' }, message: 'La justification du projet est tenue à jour.' },
        ],
      },
    },
    {
      key: 'etape_2',
      label: 'Étape de livraison 2',
      description: 'Produire les produits de l’étape ; à la fin, le comité décide de poursuivre. Exemple de deux étapes : copiez la méthode pour en ajouter.',
      deliverableTypes: ['produit', 'action', 'probleme', 'document'],
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_plan_etape_2', label: 'Plan de l’étape à jour', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['produit'], scope: 'phase', min: 1, message: 'Au moins un produit est prévu dans l’étape.' }] },
        { id: 'pt_ecarts_2', label: 'Écarts hors tolérance traités', level: 'info', checks: [{ kind: 'all_items', typeKeys: ['probleme'], scope: 'project', condition: { op: 'neq', field: 'state', value: 'remonte' }, message: 'Aucun problème n’attend une décision du comité.' }] },
      ],
      exit: {
        id: 'sortie_etape_2',
        label: 'Fin des étapes de livraison',
        derogable: true,
        deciderRole: 'comite',
        checks: [
          { kind: 'all_items', typeKeys: ['produit'], scope: 'phase', condition: closed, message: 'Tous les produits de l’étape sont approuvés ou abandonnés.' },
          { kind: 'all_items', typeKeys: ['probleme'], scope: 'project', condition: { op: 'neq', field: 'state', value: 'remonte' }, message: 'Aucun problème n’attend une décision du comité.' },
          { kind: 'project', condition: { op: 'filled', field: 'justification' }, message: 'La justification du projet est tenue à jour.' },
        ],
      },
    },
    {
      key: 'cloture',
      label: 'Clôture',
      description: 'Remettre les produits, évaluer le projet, consigner les enseignements.',
      deliverableTypes: ['document', 'enseignement'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_cloture',
        label: 'Clôture approuvée',
        deciderRole: 'comite',
        checks: [{ kind: 'min_items', typeKeys: ['enseignement'], scope: 'project', min: 1, message: 'Au moins un enseignement est consigné.' }],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'comite',
    checks: [
      { kind: 'all_items', typeKeys: ['action'], scope: 'project', condition: closed, message: 'Aucune action ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
      { kind: 'all_items', typeKeys: ['probleme'], scope: 'project', condition: closed, message: 'Aucun problème ne reste ouvert.' },
      { kind: 'all_items', typeKeys: ['produit'], scope: 'project', condition: closed, message: 'Tous les produits sont approuvés ou abandonnés.' },
    ],
  },
  deliverables: [
    { id: 'doc_lettre_mission', label: 'Lettre de mission', description: 'Pourquoi le projet, pour qui, avec quelles limites.', phase: 'lancement', point: 'sortie_lancement', typeKey: 'document', obligation: 'required' },
    { id: 'doc_dossier_justification', label: 'Dossier de justification', description: 'Bénéfices attendus, coûts, risques principaux.', phase: 'lancement', point: 'sortie_lancement', typeKey: 'document', obligation: 'required' },
    { id: 'doc_plan_projet', label: 'Plan de projet', phase: 'preparation', point: 'sortie_preparation', typeKey: 'document', obligation: 'required' },
    { id: 'doc_plan_etape_1', label: 'Plan de l’étape de livraison 1', phase: 'etape_1', point: 'pt_plan_etape_1', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_rapport_fin_etape_1', label: 'Rapport de fin de l’étape de livraison 1', phase: 'etape_1', point: 'sortie_etape_1', typeKey: 'document', obligation: 'required' },
    { id: 'doc_plan_etape_2', label: 'Plan de l’étape de livraison 2', phase: 'etape_2', point: 'pt_plan_etape_2', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_rapport_fin_etape_2', label: 'Rapport de fin de l’étape de livraison 2', phase: 'etape_2', point: 'sortie_etape_2', typeKey: 'document', obligation: 'required' },
    { id: 'doc_rapport_fin_projet', label: 'Rapport de fin de projet', phase: 'cloture', point: 'sortie_cloture', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'reu_lancement', label: 'Comité de lancement', objective: 'Décider de lancer le projet.', meetingType: 'comite', phase: 'lancement', point: 'sortie_lancement', roles: ['comite', 'chef_projet'], obligation: 'required' },
    { id: 'reu_comite_etape_1', label: 'Comité de fin de l’étape de livraison 1', objective: 'Décider de poursuivre, d’ajuster ou d’arrêter.', meetingType: 'comite', phase: 'etape_1', point: 'sortie_etape_1', roles: ['comite', 'chef_projet'], obligation: 'required' },
    { id: 'reu_revue_ecart_1', label: 'Revue d’écart de l’étape de livraison 1', objective: 'Traiter un écart hors tolérance.', meetingType: 'ecart', phase: 'etape_1', point: 'pt_ecarts_1', roles: ['comite', 'chef_projet'], obligation: 'optional' },
    { id: 'reu_comite_etape_2', label: 'Comité de fin de l’étape de livraison 2', objective: 'Décider de poursuivre, d’ajuster ou d’arrêter.', meetingType: 'comite', phase: 'etape_2', point: 'sortie_etape_2', roles: ['comite', 'chef_projet'], obligation: 'required' },
    { id: 'reu_revue_ecart_2', label: 'Revue d’écart de l’étape de livraison 2', objective: 'Traiter un écart hors tolérance.', meetingType: 'ecart', phase: 'etape_2', point: 'pt_ecarts_2', roles: ['comite', 'chef_projet'], obligation: 'optional' },
  ],
  views: [
    { key: 'produits', label: 'Produits', kind: 'list', typeKeys: ['produit'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance'] },
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance', 'charge'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['produit', 'action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['produit', 'action', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'problemes', label: 'Problèmes', kind: 'list', typeKeys: ['probleme'], columns: ['ref', 'title', 'state', 'nature', 'hors_tolerance', 'impact_delai', 'impact_cout'] },
    { key: 'enseignements', label: 'Enseignements', kind: 'list', typeKeys: ['enseignement'], columns: ['ref', 'title', 'state'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'builtin', key: 'prochain-jalon' },
      { kind: 'view', view: 'problemes', label: 'Problèmes ouverts' },
      { kind: 'module', key: 'risks' },
      { kind: 'module', key: 'finance' },
      { kind: 'builtin', key: 'retards' },
      { kind: 'builtin', key: 'decisions' },
      { kind: 'builtin', key: 'prochaine-reunion' },
    ],
  },
  modules: {
    risks: {
      types: [{ typeKey: 'risque', probabilityField: 'probabilite', impactField: 'impact', scoreField: 'criticite', treatmentFields: ['reponse', 'plan_traitement', 'echeance_traitement'], ownerField: 'proprietaire' }],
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
    starter: {
      items: [
        { key: 'lettre_mission', typeKey: 'document', title: 'Rédiger la lettre de mission', phase: 'lancement', fields: { nature: 'lettre_mission', description: 'Pourquoi le projet, pour qui, avec quelles limites.' } },
        { key: 'justification', typeKey: 'document', title: 'Rédiger le dossier de justification', phase: 'lancement', fields: { nature: 'dossier_justification' } },
        { key: 'comite', typeKey: 'decision', title: 'Désigner le comité de pilotage', phase: 'lancement' },
        { key: 'plan_projet', typeKey: 'document', title: 'Établir le plan de projet', phase: 'preparation', fields: { nature: 'plan_projet' } },
        { key: 'risques_initiaux', typeKey: 'action', title: 'Identifier les premiers risques', phase: 'preparation', fields: { priorite: 'haute' } },
        { key: 'lancement', typeKey: 'reunion', title: 'Comité de lancement', meetingType: 'comite' },
      ],
    },
    meetings: {
      meetingTypes: [
        {
          key: 'comite',
          label: 'Comité de pilotage',
          description: 'Exemple : au lancement et à chaque fin d’étape, décider de poursuivre, d’ajuster ou d’arrêter le projet. À adapter librement.',
          agenda: ['Bilan de l’étape écoulée', 'Justification du projet à jour', 'Plan de l’étape suivante', 'Décision de poursuivre'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'ordre_du_jour', kind: 'agenda', title: 'Ordre du jour' },
            { key: 'points', kind: 'facts', title: 'Points examinés' },
            { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
            { key: 'a_confirmer', kind: 'uncertain', title: 'Points à confirmer' },
          ],
        },
        {
          key: 'ecart',
          label: 'Revue d’écart',
          description: 'Exemple : réunion convoquée quand un écart dépasse les tolérances. À adapter librement.',
          agenda: ['Écart constaté', 'Options', 'Décision'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'ecart', kind: 'facts', title: 'Écart et options' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'point_equipe',
          label: 'Point d’équipe',
          description: 'Exemple : suivi régulier des travaux de l’étape. À adapter librement.',
          agenda: ['Avancement', 'Problèmes', 'Prochaines actions'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'echanges', kind: 'facts', title: 'Échanges' },
            { key: 'actions', kind: 'validated', title: 'Actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
  },
};
