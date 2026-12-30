/**
 * Méthode prête à l'emploi « Cycle en V », version 2.7.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 2.6.0 (`cycle-v-2.6.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-30, D-1232) : les types « Campagne de
 * tests » et « Exécution », leurs statuts et leur place dans la recette, pour préparer une campagne et dérouler les tests ; les champs
 * facultatifs « Exécution » de l'anomalie et « Campagne » de la réserve. Un cas de test garde son propre résultat, que les fins d'étape lisent.
 * Aucun type, état ni champ ne disparaît : passage sans perte. En-tête de la 2.6.0 :
 *   Méthode prête à l'emploi « Cycle en V », version 2.6.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 2.5.0 (`cycle-v-2.5.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-29) :
 *   le réglage de la recette désigne aussi les cas de test et les anomalies : la page « Recette » les compte et montre la matrice de
 *   traçabilité (D-870).
 *   Aucun type, état ni champ ne disparaît : passage sans perte. En-tête de la 2.5.0 :
 *     Méthode prête à l'emploi « Cycle en V », version 2.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 2.4.0 (`cycle-v-2.4.0.ts`, restée intacte) à `version` près et au registre des enseignements (D-804, D-811) :
 *     le type « Enseignement », ses statuts, sa vue, et sa place dans la dernière étape.
 *     Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.4.0 :
 *       Méthode prête à l'emploi « Cycle en V », version 2.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 2.3.0 (`cycle-v-2.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 *       propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *       rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *       « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *       En-tête de la 2.3.0 :
 *         Méthode prête à l'emploi « Cycle en V », version 2.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 2.2.0 (`cycle-v-2.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *         suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *         sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *         `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *         Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *         Modifiée une fois en place avant toute livraison (mandat D-288, tranche atelier-exigence ; accord du propriétaire du 2026-12-10 :
 *         rien n'était encore en usage, version ni sur `main` ni étiquetée) : le bloc déclare aussi le rôle « Exigences »
 *         (`requirements: { typeKey: 'exigence' }`), pour qu'une réunion puisse proposer une exigence. La règle « figée » vaut à partir de
 *         la première livraison de cette version ; tout changement ultérieur passe par une version nouvelle.
 *         En-tête de la 2.2.0 :
 *           Méthode prête à l'emploi « Cycle en V », version 2.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 2.1.0 (`cycle-v-2.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *           METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *           « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *           « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *           (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 2.1.0 :
 *             Méthode prête à l'emploi « Cycle en V », version 2.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Recopiée de la 2.0.0 (`cycle-v-2.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *             « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *             montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 2.0.0 :
 *               Méthode prête à l'emploi « Cycle en V », version 2.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *               Nouvelle version à côté de la 1.0.0, restée intacte (SM-32). Modèle générique, aucune norme consultée.
 *               Format 2 là où il sert : documents et réunions attendus aux fins d'étape. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';
/** Cas de test d'un autre niveau, ou de ce niveau et terminé (réussi ou abandonné). */
const levelClosed = (niveau: string): Condition => ({ op: 'any', conditions: [closed, { op: 'neq', field: 'niveau', value: niveau }] });

export const cycleV_2_7_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.cycle_v',
  version: '2.7.0',
  name: 'Cycle en V',
  description:
    'Méthode inspirée du cycle en V, modèle générique ; aucune norme n’a été consultée ; aucun texte n’est repris. ' +
    'Chaque étape de définition (exigences, conception générale, conception détaillée) a son étape de vérification en miroir (validation, intégration, tests unitaires) ; chaque exigence est vérifiée par au moins un cas de test ; documents et réunions attendus à chaque fin d’étape. ' +
    EX,
  projectFields: [
    { key: 'objectif', label: 'Objectif', type: 'longtext' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'maitrise_ouvrage', label: 'Représentant du demandeur', type: 'person', description: 'Personne qui exprime les exigences et prononce la recette.' },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
  ],
  objectTypes: [
    {
      key: 'exigence',
      label: 'Exigence',
      pluralLabel: 'Exigences',
      refPrefix: 'EX',
      titleLabel: 'Énoncé',
      description: 'Ce que le système doit faire ou respecter, vérifiable par un test. ' + EX,
      traits: ['deliverable'],
      workflow: 'exigence',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        {
          key: 'nature',
          label: 'Nature',
          type: 'enum',
          defaultValue: 'fonctionnelle',
          options: [
            { key: 'fonctionnelle', label: 'Fonctionnelle' },
            { key: 'performance', label: 'Performance' },
            { key: 'securite', label: 'Sécurité' },
            { key: 'reglementaire', label: 'Réglementaire' },
            { key: 'autre', label: 'Autre' },
          ],
        },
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
        { key: 'critere_verification', label: 'Critère de vérification', type: 'longtext', description: 'Comment on saura que l’exigence est satisfaite. Exemple : « réponse en moins de deux secondes pour cent utilisateurs ».' },
      ],
      roles: { priority: 'importance', description: 'description' },
    },
    {
      key: 'cas_test',
      label: 'Cas de test',
      pluralLabel: 'Cas de test',
      refPrefix: 'CT',
      description: 'Vérification d’une exigence à un niveau du V. ' + EX,
      traits: [],
      workflow: 'cas_test',
      fields: [
        { key: 'exigence', label: 'Exigence vérifiée', type: 'reference', refType: 'exigence' },
        {
          key: 'niveau',
          label: 'Niveau',
          type: 'enum',
          required: true,
          description: 'Préparé en miroir : validation pendant les exigences, intégration pendant la conception générale, unitaire pendant la conception détaillée.',
          options: [
            { key: 'unitaire', label: 'Test unitaire' },
            { key: 'integration', label: 'Test d’intégration' },
            { key: 'validation', label: 'Test de validation (recette)' },
          ],
        },
        { key: 'scenario', label: 'Scénario', type: 'longtext' },
        { key: 'resultat_attendu', label: 'Résultat attendu', type: 'longtext' },
        { key: 'resultat_obtenu', label: 'Résultat obtenu', type: 'longtext' },
      ],
      roles: { description: 'scenario' },
    },
    {
      key: 'campagne',
      label: 'Campagne de tests',
      pluralLabel: 'Campagnes de tests',
      refPrefix: 'CA',
      titleLabel: 'Objet de la campagne',
      description: 'Période pendant laquelle une série de cas de test est exécutée, par exemple sur une version livrée. Une campagne de validation aboutit au procès-verbal de recette. ' + EX,
      traits: [],
      workflow: 'campagne',
      fields: [
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'perimetre', label: 'Périmètre', type: 'longtext', description: 'Ce qui est testé : version, composants, niveau de test.' },
      ],
      roles: { start: 'debut', due: 'fin', description: 'perimetre' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin de la campagne ne peut pas précéder son début.',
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
      key: 'execution',
      label: 'Exécution',
      pluralLabel: 'Exécutions',
      refPrefix: 'EXE',
      description: 'Passage d’un cas de test dans une campagne, avec le résultat obtenu. ' + EX,
      traits: [],
      workflow: 'execution',
      fields: [
        { key: 'cas_test', label: 'Cas de test', type: 'reference', refType: 'cas_test', required: true },
        { key: 'campagne', label: 'Campagne', type: 'reference', refType: 'campagne', required: true },
        { key: 'resultat_obtenu', label: 'Résultat obtenu', type: 'longtext' },
        { key: 'testeur', label: 'Testeur', type: 'person' },
      ],
      roles: { description: 'resultat_obtenu' },
    },
    {
      key: 'anomalie',
      label: 'Anomalie',
      pluralLabel: 'Anomalies',
      refPrefix: 'AN',
      description: 'Écart constaté pendant un test. ' + EX,
      traits: [],
      workflow: 'anomalie',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'cas_test', label: 'Cas de test', type: 'reference', refType: 'cas_test' },
        { key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution', description: 'L’exécution pendant laquelle l’écart a été constaté, s’il y en a une.' },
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
        { key: 'correcteur', label: 'Correcteur', type: 'person' },
      ],
      roles: { assignee: 'correcteur', priority: 'gravite', description: 'description' },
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
            { key: 'specification', label: 'Spécification des exigences' },
            { key: 'conception_generale', label: 'Dossier de conception générale' },
            { key: 'conception_detaillee', label: 'Dossier de conception détaillée' },
            { key: 'plan_tests', label: 'Plan de tests' },
            { key: 'pv_recette', label: 'Procès-verbal de recette' },
            { key: 'dossier_mise_en_service', label: 'Dossier de mise en service' },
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
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'campagne', label: 'Campagne', type: 'reference', refType: 'campagne', description: 'La campagne de tests qui a émis la réserve, s’il y en a une.' },
      ],
      roles: { description: 'description' },
    },
    ENSEIGNEMENT_TYPE,
  ],
  workflows: [
    {
      key: 'exigence',
      label: 'Cycle des exigences',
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
    },
    {
      key: 'cas_test',
      label: 'Exécution des tests',
      initial: 'a_executer',
      states: [
        { key: 'a_executer', label: 'À exécuter', category: 'todo' },
        { key: 'en_echec', label: 'En échec', category: 'active', color: '#b91c1c' },
        { key: 'reussi', label: 'Réussi', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_executer', 'en_echec'], to: 'reussi', label: 'Réussi', conditions: [{ op: 'filled', field: 'resultat_obtenu', message: 'Notez le résultat obtenu.' }] },
        { from: ['a_executer'], to: 'en_echec', label: 'En échec', conditions: [{ op: 'filled', field: 'resultat_obtenu', message: 'Notez le résultat obtenu.' }] },
        { from: ['reussi', 'en_echec'], to: 'a_executer', label: 'Rejouer' },
        { from: ['a_executer', 'en_echec'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
      ],
    },
    {
      key: 'campagne',
      label: 'Suivi des campagnes de tests',
      initial: 'preparee',
      states: [
        { key: 'preparee', label: 'Préparée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
    },
    {
      // Mêmes règles que le cas de test : le résultat obtenu s'écrit aussi quand le test réussit.
      key: 'execution',
      label: 'Résultat d’une exécution',
      initial: 'a_executer',
      states: [
        { key: 'a_executer', label: 'À exécuter', category: 'todo' },
        { key: 'en_echec', label: 'En échec', category: 'active', color: '#b91c1c' },
        { key: 'reussie', label: 'Réussie', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_executer', 'en_echec'], to: 'reussie', label: 'Réussie', conditions: [{ op: 'filled', field: 'resultat_obtenu', message: 'Notez le résultat obtenu.' }] },
        { from: ['a_executer'], to: 'en_echec', label: 'En échec', conditions: [{ op: 'filled', field: 'resultat_obtenu', message: 'Notez le résultat obtenu.' }] },
        { from: ['reussie', 'en_echec'], to: 'a_executer', label: 'Rejouer' },
        { from: ['a_executer', 'en_echec'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
      ],
    },
    {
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
    ENSEIGNEMENT_WORKFLOW,
  ],
  projectRoles: [
    { key: 'chef_projet', label: 'Chef de projet', description: 'Conduit le projet d’une étape à l’autre. Information seulement.' },
    { key: 'moa', label: 'Représentant du demandeur', description: 'Valide les exigences et prononce la recette. Information seulement.' },
  ],
  phases: [
    {
      key: 'exigences',
      label: 'Exigences',
      description: 'Recueillir et valider les exigences, chacune avec son critère de vérification.',
      deliverableTypes: ['exigence', 'document', 'cas_test'],
      suggestedDurationDays: 30,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_exigences',
        label: 'Validation des exigences',
        derogable: true,
        deciderRole: 'moa',
        checks: [
          { kind: 'min_items', typeKeys: ['exigence'], scope: 'project', min: 1, condition: done, message: 'Au moins une exigence est validée.' },
          { kind: 'all_items', typeKeys: ['exigence'], scope: 'project', condition: closed, message: 'Toutes les exigences sont validées ou abandonnées.' },
        ],
      },
    },
    {
      key: 'conception_generale',
      label: 'Conception générale',
      description: 'Décrire l’architecture et le découpage du système ; préparer les tests d’intégration.',
      deliverableTypes: ['document', 'action', 'cas_test'],
      suggestedDurationDays: 20,
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_cas_test_prevus', label: 'Cas de test prévus', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['cas_test'], scope: 'project', min: 1, message: 'Au moins un cas de test est prévu.' }] },
      ],
      exit: {
        id: 'sortie_conception_generale',
        label: 'Validation : conception générale',
        derogable: true,
        deciderRole: 'moa',
        checks: [],
      },
    },
    {
      key: 'conception_detaillee',
      label: 'Conception détaillée',
      description: 'Décrire chaque composant précisément ; préparer les tests unitaires.',
      deliverableTypes: ['document', 'action', 'cas_test'],
      suggestedDurationDays: 20,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_conception_detaillee',
        label: 'Validation : conception détaillée',
        derogable: true,
        deciderRole: 'chef_projet',
        checks: [],
      },
    },
    {
      key: 'realisation',
      label: 'Réalisation et tests unitaires',
      description: 'Réaliser chaque composant et le vérifier par ses tests unitaires.',
      deliverableTypes: ['action', 'cas_test'],
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_realisation',
        label: 'Composants réalisés',
        derogable: true,
        deciderRole: 'chef_projet',
        checks: [
          { kind: 'all_items', typeKeys: ['action'], scope: 'phase', condition: closed, message: 'Toutes les actions de réalisation sont terminées ou annulées.' },
          { kind: 'min_items', typeKeys: ['cas_test'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'niveau', value: 'unitaire' }] }, message: 'Au moins un test unitaire est réussi.' },
          { kind: 'all_items', typeKeys: ['cas_test'], scope: 'project', condition: levelClosed('unitaire'), message: 'Tous les tests unitaires sont réussis ou abandonnés.' },
        ],
      },
    },
    {
      key: 'integration',
      label: 'Intégration',
      description: 'Assembler les composants et vérifier leurs échanges.',
      deliverableTypes: ['cas_test', 'campagne', 'anomalie'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_integration',
        label: 'Système intégré',
        derogable: true,
        deciderRole: 'chef_projet',
        checks: [
          { kind: 'min_items', typeKeys: ['cas_test'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'niveau', value: 'integration' }] }, message: 'Au moins un test d’intégration est réussi.' },
          { kind: 'all_items', typeKeys: ['cas_test'], scope: 'project', condition: levelClosed('integration'), message: 'Tous les tests d’intégration sont réussis ou abandonnés.' },
        ],
      },
    },
    {
      key: 'validation',
      label: 'Validation (recette)',
      description: 'Vérifier le système contre les exigences et prononcer la recette.',
      deliverableTypes: ['cas_test', 'campagne', 'anomalie', 'document'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_validation',
        label: 'Recette prononcée',
        derogable: true,
        deciderRole: 'moa',
        checks: [
          { kind: 'min_items', typeKeys: ['cas_test'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'niveau', value: 'validation' }] }, message: 'Au moins un test de validation est réussi.' },
          { kind: 'all_items', typeKeys: ['cas_test'], scope: 'project', condition: levelClosed('validation'), message: 'Tous les tests de validation sont réussis ou abandonnés.' },
          {
            kind: 'all_items',
            typeKeys: ['anomalie'],
            scope: 'project',
            condition: { op: 'any', conditions: [closed, { op: 'neq', field: 'gravite', value: 'bloquante' }] },
            message: 'Aucune anomalie bloquante ne reste ouverte.',
          },
        ],
      },
    },
    {
      key: 'mise_en_service',
      label: 'Mise en service',
      description: 'Installer le système, former, transférer l’exploitation.',
      deliverableTypes: ['document', 'action', 'enseignement'],
      suggestedDurationDays: 10,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_mise_en_service',
        label: 'Système en service',
        deciderRole: 'moa',
        checks: [],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'moa',
    checks: [
      { kind: 'all_items', typeKeys: ['action'], scope: 'project', condition: closed, message: 'Aucune action ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['anomalie'], scope: 'project', condition: closed, message: 'Aucune anomalie ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
    ],
  },
  deliverables: [
    { id: 'doc_specification', label: 'Spécification des exigences', phase: 'exigences', point: 'sortie_exigences', typeKey: 'document', obligation: 'required' },
    { id: 'doc_conception_generale', label: 'Dossier de conception générale', phase: 'conception_generale', point: 'sortie_conception_generale', typeKey: 'document', obligation: 'required' },
    { id: 'doc_plan_tests', label: 'Plan de tests', description: 'Niveaux de test, cas prévus, lien de chaque cas avec une exigence.', phase: 'conception_generale', point: 'sortie_conception_generale', typeKey: 'document', obligation: 'required' },
    { id: 'doc_conception_detaillee', label: 'Dossier de conception détaillée', phase: 'conception_detaillee', point: 'sortie_conception_detaillee', typeKey: 'document', obligation: 'required' },
    { id: 'doc_pv_recette', label: 'Procès-verbal de recette', phase: 'validation', point: 'sortie_validation', typeKey: 'document', obligation: 'required' },
    { id: 'doc_dossier_mise_en_service', label: 'Dossier de mise en service', phase: 'mise_en_service', point: 'sortie_mise_en_service', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'reu_comite_exigences', label: 'Comité de validation des exigences', objective: 'Valider les exigences avant la conception.', meetingType: 'comite', phase: 'exigences', point: 'sortie_exigences', roles: ['chef_projet', 'moa'], obligation: 'required' },
    { id: 'reu_revue_conception_generale', label: 'Revue de la conception générale', objective: 'Relire l’architecture et le plan de tests.', meetingType: 'revue_conception', phase: 'conception_generale', point: 'sortie_conception_generale', roles: ['chef_projet'], obligation: 'required' },
    { id: 'reu_revue_conception_detaillee', label: 'Revue de la conception détaillée', objective: 'Relire la conception de chaque composant.', meetingType: 'revue_conception', phase: 'conception_detaillee', point: 'sortie_conception_detaillee', roles: ['chef_projet'], obligation: 'required' },
    { id: 'reu_point_recette', label: 'Point de recette', objective: 'Faire le bilan des tests de validation et prononcer la recette.', meetingType: 'point_recette', phase: 'validation', point: 'sortie_validation', roles: ['chef_projet', 'moa'], obligation: 'required' },
  ],
  views: [
    { key: 'exigences', label: 'Exigences', kind: 'list', typeKeys: ['exigence'], columns: ['ref', 'title', 'state', 'nature', 'importance'] },
    { key: 'tests', label: 'Cas de test', kind: 'list', typeKeys: ['cas_test'], columns: ['ref', 'title', 'state', 'niveau', 'exigence', 'phase'] },
    { key: 'anomalies', label: 'Anomalies', kind: 'list', typeKeys: ['anomalie'], columns: ['ref', 'title', 'state', 'gravite', 'cas_test', 'correcteur'] },
    { key: 'tableau_anomalies', label: 'Tableau des anomalies', kind: 'kanban', typeKeys: ['anomalie'] },
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance', 'charge'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['action', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'builtin', key: 'prochain-jalon' },
      { kind: 'view', view: 'anomalies', label: 'Anomalies ouvertes' },
      { kind: 'view', view: 'tests', label: 'Tests en échec', categories: ['active'] },
      { kind: 'module', key: 'risks' },
      { kind: 'module', key: 'finance' },
      { kind: 'builtin', key: 'retards' },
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
      workload: { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' },
    },
    meetings: {
      meetingTypes: [
        {
          key: 'comite',
          label: 'Comité de validation d’étape',
          description: 'Exemple : vérifier les livrables d’une étape et décider de passer à la suivante. À adapter librement.',
          agenda: ['Livrables de l’étape', 'Réserves', 'Décision de passage'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'points', kind: 'facts', title: 'Points examinés' },
            { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'revue_conception',
          label: 'Revue de conception',
          description: 'Exemple : relire un dossier de conception avec les personnes concernées. À adapter librement.',
          agenda: ['Présentation du dossier', 'Remarques', 'Suites'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'remarques', kind: 'facts', title: 'Remarques' },
            { key: 'valide', kind: 'validated', title: 'Corrections retenues' },
            { key: 'a_clarifier', kind: 'uncertain', title: 'Questions ouvertes' },
          ],
        },
        {
          key: 'point_recette',
          label: 'Point de recette',
          description: 'Exemple : suivre l’avancement des tests de validation et des anomalies. À adapter librement.',
          agenda: ['Tests exécutés', 'Anomalies bloquantes', 'Date de recette'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'etat', kind: 'facts', title: 'État des tests et anomalies' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'specification', typeKey: 'document', title: 'Rédiger la spécification des exigences', phase: 'exigences', fields: { nature: 'specification' } },
        { key: 'premiere_exigence', typeKey: 'exigence', title: 'Première exigence (à réécrire)', phase: 'exigences', checked: false },
        { key: 'plan_tests', typeKey: 'document', title: 'Établir le plan de tests', phase: 'exigences', fields: { nature: 'plan_tests', description: 'Niveaux de test, environnements, critères d’arrêt.' } },
        { key: 'conception_generale', typeKey: 'document', title: 'Rédiger le dossier de conception générale', phase: 'conception_generale', fields: { nature: 'conception_generale' } },
        { key: 'lancement', typeKey: 'reunion', title: 'Comité de lancement', meetingType: 'comite' },
      ],
    },
    // Rôles de la recette : exigences (D-294), cas de test et anomalies (D-870), campagnes et exécutions (D-1232).
    quality: {
      requirements: { typeKey: 'exigence' },
      tests: { typeKey: 'cas_test', requirementField: 'exigence', passedStates: ['reussi'], failedStates: ['en_echec'] },
      campaigns: { typeKey: 'campagne' },
      executions: { typeKey: 'execution', testField: 'cas_test', campaignField: 'campagne', passedStates: ['reussie'], failedStates: ['en_echec'] },
      anomalies: { typeKey: 'anomalie', linkField: 'cas_test', severityField: 'gravite' },
      reserves: { typeKey: 'reserve', campaignField: 'campagne' },
    },
  },
};
