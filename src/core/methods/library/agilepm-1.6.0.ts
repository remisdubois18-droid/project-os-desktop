/**
 * Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.6.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 1.5.0 (`agilepm-1.5.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-29) :
 * la carte « En retard » du tableau de bord, devant « Blocages » (D-871).
 * Aucun type, état ni champ ne disparaît : passage sans perte. En-tête de la 1.5.0 :
 *   Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 1.4.0 (`agilepm-1.4.0.ts`, restée intacte) à `version` près et au registre des enseignements (D-804, D-811) :
 *   le type « Enseignement », le préfixe EN, car E y désigne déjà une exigence, ses statuts, sa vue, et sa place dans la dernière étape.
 *   Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 1.4.0 :
 *     Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 1.3.0 (`agilepm-1.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 *     propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *     rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *     « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *     En-tête de la 1.3.0 :
 *       Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 1.2.0 (`agilepm-1.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *       suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *       sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *       `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *       Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *       Modifiée une fois en place avant toute livraison (mandat D-288, tranche atelier-exigence ; accord du propriétaire du 2026-12-10 :
 *       rien n'était encore en usage, version ni sur `main` ni étiquetée) : le bloc déclare aussi le rôle « Exigences »
 *       (`requirements: { typeKey: 'exigence' }`), pour qu'une réunion puisse proposer une exigence. La règle « figée » vaut à partir de
 *       la première livraison de cette version ; tout changement ultérieur passe par une version nouvelle.
 *       En-tête de la 1.2.0 :
 *         Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 1.1.0 (`agilepm-1.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *         METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *         « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *         « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *         (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 1.1.0 :
 *           Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 1.0.0 (`agilepm-1.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *           « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *           montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 1.0.0 :
 *             Méthode prête à l'emploi « Agile à échéance fixe (inspirée d’AgilePM®) », version 1.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Format 2 (points de validation, documents attendus, réunions attendues, criticité, une règle de la méthode).
 *             Contenu rédigé par nous : structure publique de haut niveau (cycle de vie en six temps, périodes de développement de durée fixe,
 *             exigences classées par importance, travail continu avec le métier), aucune phrase, aucun tableau ni schéma d’un manuel.
 *             Structure publique relevée de mémoire, non vérifiée à la source : ne rien y ajouter sans la confirmer (ARBITRAGE, ligne AgilePM).
 *             Valeurs d'exemple, modifiables.
 */
import type { Condition } from '../../contracts/method';
import type { MethodDefinitionV2 } from '../../contracts/method-v2';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

export const agilepm_1_6_0: MethodDefinitionV2 = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.agilepm',
  version: '1.6.0',
  name: 'Agile à échéance fixe (inspirée d’AgilePM®)',
  description:
    'AgilePM® est une marque de l’Agile Business Consortium Ltd ; cette méthode n’est ni affiliée ni approuvée par lui ; aucun texte officiel n’est repris. ' +
    'Projet agile dont la date et le budget sont tenus, et dont le contenu s’ajuste : on livre d’abord ce qui compte le plus. ' +
    'Six étapes (avant le projet, faisabilité, fondations, développement par périodes courtes, mise en service, après le projet), des exigences classées par importance, des périodes de durée fixe qui se closent par une revue avec le métier, et une équipe qui travaille avec le métier du début à la fin. ' +
    EX,
  projectFields: [
    { key: 'besoin', label: 'Besoin métier', type: 'longtext', description: 'Ce que le métier veut obtenir et pourquoi. Exemple : « suivre les demandes sans ressaisie ».' },
    { key: 'sponsor', label: 'Sponsor métier', type: 'person', description: 'Personne qui porte le projet côté métier et répond de son intérêt.' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_echeance', label: 'Échéance à tenir', type: 'date', description: 'Date de mise en service visée. On garde la date et on ajuste le contenu. Exemple : le 30 juin.' },
    { key: 'duree_periode', label: 'Durée d’une période de développement (jours)', type: 'number', min: 1, max: 60, defaultValue: 15, description: 'Exemple : 15 jours. ' + EX },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0, description: 'Budget à tenir. Exemple : « 80 000 ».' },
    {
      key: 'criticite',
      label: 'Criticité du projet',
      type: 'enum',
      required: true,
      defaultValue: 'moyenne',
      description: 'Plus elle est haute, plus le suivi est serré. Exemple de niveaux, modifiables. ' + EX,
      options: [
        { key: 'faible', label: 'Faible' },
        { key: 'moyenne', label: 'Moyenne' },
        { key: 'elevee', label: 'Élevée' },
      ],
    },
  ],
  projectCriticality: { field: 'criticite' },
  objectTypes: [
    {
      key: 'exigence',
      label: 'Exigence',
      pluralLabel: 'Exigences',
      refPrefix: 'E',
      titleLabel: 'Exigence',
      description: 'Ce que la solution doit permettre, classée par importance. Elle est fournie quand ses critères d’acceptation sont remplis. ' + EX,
      traits: ['deliverable'],
      workflow: 'exigence',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'criteres_acceptation', label: 'Critères d’acceptation', type: 'longtext', description: 'Ce qui doit être vrai pour accepter l’exigence. Exemple : « la demande reçoit un accusé de réception ».' },
        {
          key: 'importance',
          label: 'Importance',
          type: 'enum',
          defaultValue: 'importante',
          description: 'Indispensable : sans elle, la mise en service n’a pas de sens. Importante : très utile. Souhaitable : si le temps le permet. Reportée : pas cette fois. ' + EX,
          options: [
            { key: 'indispensable', label: 'Indispensable' },
            { key: 'importante', label: 'Importante' },
            { key: 'souhaitable', label: 'Souhaitable' },
            { key: 'reportee', label: 'Reportée' },
          ],
        },
        { key: 'estimation', label: 'Estimation (jours)', type: 'number', min: 0, description: 'Effort estimé par l’équipe. Exemple : 3. ' + EX },
        { key: 'representant', label: 'Ambassadeur du métier', type: 'person' },
        { key: 'periode', label: 'Période de développement', type: 'reference', refType: 'periode' },
      ],
      roles: { priority: 'importance', assignee: 'representant', description: 'description' },
    },
    {
      key: 'periode',
      label: 'Période de développement',
      pluralLabel: 'Périodes de développement',
      refPrefix: 'P',
      titleLabel: 'Nom de la période',
      description: 'Période de durée fixe : on y livre ce qui entre dans le temps, et on le montre au métier à la fin.',
      traits: [],
      workflow: 'periode',
      fields: [
        { key: 'objectif', label: 'Objectif', type: 'longtext' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'bilan', label: 'Bilan de la revue', type: 'longtext' },
      ],
      roles: { start: 'debut', due: 'fin', description: 'objectif' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin de la période ne peut pas précéder son début.',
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
      key: 'livraison',
      label: 'Livraison',
      pluralLabel: 'Livraisons',
      refPrefix: 'L',
      titleLabel: 'Nom de la livraison',
      description: 'Ensemble d’exigences mises en service ensemble. ' + EX,
      traits: [],
      workflow: 'livraison',
      fields: [
        { key: 'contenu', label: 'Contenu', type: 'longtext' },
        { key: 'date_livraison', label: 'Date de mise en service', type: 'date' },
        { key: 'notes', label: 'Notes de mise en service', type: 'longtext' },
      ],
      roles: { date: 'date_livraison', description: 'contenu' },
    },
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
        { key: 'exigence', label: 'Exigence', type: 'reference', refType: 'exigence' },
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
      description: 'Événement incertain qui pourrait menacer la date, le budget ou la qualité. ' + EX,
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
            { key: 'argumentaire', label: 'Argumentaire du projet' },
            { key: 'faisabilite', label: 'Étude de faisabilité' },
            { key: 'plan', label: 'Plan de réalisation' },
            { key: 'approche', label: 'Approche de la solution' },
            { key: 'risques', label: 'Plan de gestion des risques' },
            { key: 'mise_en_service', label: 'Compte rendu de mise en service' },
            { key: 'benefices', label: 'Revue des bénéfices' },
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
    { ...ENSEIGNEMENT_TYPE, refPrefix: 'EN' },
  ],
  workflows: [
    {
      key: 'exigence',
      label: 'Cycle des exigences',
      initial: 'a_clarifier',
      states: [
        { key: 'a_clarifier', label: 'À clarifier', category: 'todo' },
        { key: 'prete', label: 'Prête', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'fournie', label: 'Fournie', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_clarifier'], to: 'prete', label: 'Déclarer prête', conditions: [{ op: 'filled', field: 'criteres_acceptation', message: 'Écrivez les critères d’acceptation avant de déclarer l’exigence prête.' }] },
        { from: ['prete'], to: 'a_clarifier', label: 'Revoir' },
        { from: ['prete'], to: 'en_cours', label: 'Commencer' },
        { from: ['en_cours'], to: 'prete', label: 'Remettre dans la liste' },
        { from: ['en_cours'], to: 'fournie', label: 'Accepter' },
        { from: ['a_clarifier', 'prete', 'en_cours'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
        { from: ['fournie', 'abandonnee'], to: 'a_clarifier', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'periode',
      label: 'Cycle des périodes',
      initial: 'planifiee',
      states: [
        { key: 'planifiee', label: 'Planifiée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'revue_faite', label: 'Revue faite', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['planifiee'], to: 'en_cours', label: 'Démarrer', conditions: [{ op: 'filled', field: 'objectif', message: 'Fixez l’objectif de la période avant de la démarrer.' }] },
        { from: ['en_cours'], to: 'revue_faite', label: 'Clore après la revue', conditions: [{ op: 'filled', field: 'bilan', message: 'Écrivez le bilan de la revue avec le métier.' }] },
        { from: ['planifiee', 'en_cours'], to: 'annulee', label: 'Annuler', commentRequired: true },
      ],
    },
    {
      key: 'livraison',
      label: 'Cycle des livraisons',
      initial: 'preparee',
      states: [
        { key: 'preparee', label: 'En préparation', category: 'todo' },
        { key: 'en_recette', label: 'En recette', category: 'active' },
        { key: 'en_service', label: 'En service', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['preparee'], to: 'en_recette', label: 'Mettre en recette' },
        { from: ['en_recette'], to: 'preparee', label: 'Reprendre', commentRequired: true },
        { from: ['en_recette'], to: 'en_service', label: 'Mettre en service', conditions: [{ op: 'filled', field: 'notes', message: 'Écrivez les notes de mise en service.' }] },
        { from: ['preparee', 'en_recette'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
      ],
    },
    {
      key: 'tache',
      label: 'Suivi des tâches',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'bloquee', label: 'Bloquée', category: 'active', color: '#b45309', blocked: true },
        { key: 'faite', label: 'Faite', category: 'done' },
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
        { key: 'fourni', label: 'Fourni', category: 'done' },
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
    { key: 'sponsor', label: 'Sponsor métier', description: 'Porte le projet côté métier et tranche quand le contenu doit changer. Information seulement.' },
    { key: 'chef_projet', label: 'Chef de projet', description: 'Tient le plan, la date et le budget. Information seulement.' },
    { key: 'ambassadeur', label: 'Ambassadeur du métier', description: 'Représente les futurs utilisateurs et répond à l’équipe au jour le jour. Information seulement.' },
    { key: 'equipe', label: 'Équipe de développement', description: 'Réalise les exigences et anime les périodes. Information seulement.' },
  ],
  phases: [
    {
      key: 'avant_projet',
      label: 'Avant le projet',
      description: 'Décider si l’idée mérite d’être étudiée et nommer ceux qui la portent.',
      deliverableTypes: ['document', 'decision'],
      suggestedDurationDays: 5,
      ownerRole: 'sponsor',
      exit: {
        id: 'sortie_avant_projet',
        label: 'Projet lancé',
        derogable: true,
        deciderRole: 'sponsor',
        checks: [
          { kind: 'project', condition: { op: 'filled', field: 'besoin' }, message: 'Le besoin métier est écrit.' },
          { kind: 'project', condition: { op: 'filled', field: 'sponsor' }, message: 'Le sponsor métier est nommé.' },
        ],
      },
    },
    {
      key: 'faisabilite',
      label: 'Faisabilité',
      description: 'Vérifier que le projet est réalisable et vaut son coût, sans entrer dans le détail.',
      deliverableTypes: ['document', 'risque'],
      suggestedDurationDays: 10,
      ownerRole: 'chef_projet',
      points: [
        {
          id: 'risques_vus',
          label: 'Risques principaux regardés',
          level: 'info',
          description: 'Les risques qui peuvent faire échouer le projet sont connus de l’équipe et du sponsor.',
          checks: [{ kind: 'min_items', typeKeys: ['risque'], scope: 'project', min: 1, message: 'Au moins un risque est noté.' }],
        },
      ],
      exit: {
        id: 'sortie_faisabilite',
        label: 'Faisabilité validée',
        derogable: true,
        deciderRole: 'sponsor',
        checks: [{ kind: 'project', condition: { op: 'filled', field: 'date_echeance' }, message: 'L’échéance à tenir est fixée.' }],
      },
    },
    {
      key: 'fondations',
      label: 'Fondations',
      description: 'Poser les bases : exigences de départ classées, approche de la solution, plan des périodes.',
      deliverableTypes: ['document', 'exigence'],
      suggestedDurationDays: 15,
      ownerRole: 'chef_projet',
      points: [
        {
          id: 'exigences_classees',
          label: 'Exigences de départ classées',
          level: 'required',
          derogable: true,
          deciderRole: 'sponsor',
          description: 'Le métier et l’équipe ont classé les exigences de départ par importance.',
          checks: [
            { kind: 'min_items', typeKeys: ['exigence'], scope: 'project', min: 1, condition: { op: 'eq', field: 'importance', value: 'indispensable' }, message: 'Au moins une exigence indispensable est notée.' },
          ],
        },
        {
          id: 'approche_partagee',
          label: 'Approche de la solution partagée avec l’équipe',
          level: 'info',
          checks: [],
        },
      ],
      exit: {
        id: 'sortie_fondations',
        label: 'Fondations posées',
        derogable: true,
        deciderRole: 'sponsor',
        checks: [
          { kind: 'project', condition: { op: 'filled', field: 'duree_periode' }, message: 'La durée d’une période de développement est fixée.' },
          { kind: 'project', condition: { op: 'filled', field: 'enveloppe_budgetaire' }, message: 'L’enveloppe budgétaire est renseignée.' },
        ],
      },
    },
    {
      key: 'developpement',
      label: 'Développement par périodes',
      description: 'Enchaîner des périodes de durée fixe : chacune livre ce qui entre dans le temps et se termine par une revue avec le métier.',
      deliverableTypes: ['periode', 'tache', 'exigence'],
      ownerRole: 'equipe',
      points: [
        {
          id: 'revue_faite',
          label: 'Revue de la période faite avec le métier',
          level: 'info',
          checks: [{ kind: 'min_items', typeKeys: ['periode'], scope: 'project', min: 1, condition: done, message: 'Au moins une période a eu sa revue.' }],
        },
        {
          id: 'indispensables_fournies',
          label: 'Exigences indispensables fournies',
          level: 'required',
          derogable: true,
          deciderRole: 'sponsor',
          description: 'Toutes les exigences indispensables sont fournies ; les autres le sont si le temps l’a permis.',
          checks: [
            {
              kind: 'all_items',
              typeKeys: ['exigence'],
              scope: 'project',
              condition: { op: 'any', conditions: [{ op: 'neq', field: 'importance', value: 'indispensable' }, { op: 'in', field: 'category', values: ['done', 'cancelled'] }] },
              message: 'Chaque exigence indispensable est fournie (ou abandonnée).',
            },
          ],
        },
      ],
      exit: {
        id: 'sortie_developpement',
        label: 'Contenu suffisant pour la mise en service',
        derogable: true,
        deciderRole: 'sponsor',
        checks: [{ kind: 'all_items', typeKeys: ['periode'], scope: 'project', condition: closed, message: 'Aucune période ne reste en cours ou planifiée.' }],
      },
    },
    {
      key: 'mise_en_service',
      label: 'Mise en service',
      description: 'Mettre la solution à disposition des utilisateurs, avec l’accompagnement prévu.',
      deliverableTypes: ['livraison', 'document'],
      suggestedDurationDays: 10,
      ownerRole: 'chef_projet',
      exit: {
        id: 'sortie_mise_en_service',
        label: 'Solution en service',
        derogable: true,
        deciderRole: 'ambassadeur',
        checks: [{ kind: 'min_items', typeKeys: ['livraison'], scope: 'project', min: 1, condition: done, message: 'Au moins une livraison est en service.' }],
      },
    },
    {
      key: 'apres_projet',
      label: 'Après le projet',
      description: 'Revenir sur les bénéfices obtenus, quelque temps après la mise en service, et en tirer les enseignements.',
      deliverableTypes: ['document', 'enseignement'],
      suggestedDurationDays: 10,
      ownerRole: 'sponsor',
      exit: {
        id: 'sortie_apres_projet',
        label: 'Bénéfices relus',
        deciderRole: 'sponsor',
        checks: [],
      },
    },
  ],
  closure: {
    id: 'cloture_projet',
    derogable: true,
    deciderRole: 'sponsor',
    checks: [
      { kind: 'all_items', typeKeys: ['tache'], scope: 'project', condition: closed, message: 'Aucune tâche ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
    ],
  },
  deliverables: [
    { id: 'argumentaire', label: 'Argumentaire du projet', description: 'Pourquoi le projet vaut la peine : besoin, bénéfices attendus, grandes lignes du coût.', phase: 'avant_projet', typeKey: 'document', obligation: 'required' },
    { id: 'etude_faisabilite', label: 'Étude de faisabilité', description: 'Ce qui rend le projet réalisable, et ce qui pourrait l’empêcher.', phase: 'faisabilite', typeKey: 'document', obligation: 'required' },
    { id: 'liste_exigences', label: 'Liste des exigences classées', description: 'Les exigences de départ, de la plus importante à la moins importante.', phase: 'fondations', point: 'exigences_classees', typeKey: 'document', obligation: 'required' },
    { id: 'plan_realisation', label: 'Plan de réalisation', description: 'Les périodes prévues, la date à tenir et ce qui est visé pour chacune.', phase: 'fondations', typeKey: 'document', obligation: 'required' },
    { id: 'approche_solution', label: 'Approche de la solution', description: 'Comment la solution sera construite, en grandes lignes.', phase: 'fondations', typeKey: 'document', obligation: 'optional', point: 'approche_partagee' },
    { id: 'plan_risques', label: 'Plan de gestion des risques', description: 'Comment les principaux risques sont suivis et traités.', phase: 'fondations', typeKey: 'document', obligation: 'optional' },
    { id: 'compte_rendu_mise_en_service', label: 'Compte rendu de mise en service', description: 'Ce qui a été mis en service, ce qui reste à faire et qui s’en charge.', phase: 'mise_en_service', typeKey: 'document', obligation: 'required' },
    { id: 'revue_benefices', label: 'Revue des bénéfices', description: 'Les bénéfices obtenus, comparés à ceux attendus.', phase: 'apres_projet', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'atelier_exigences', label: 'Atelier des exigences', objective: 'Classer les exigences de départ avec le métier.', meetingType: 'atelier', phase: 'fondations', point: 'exigences_classees', roles: ['ambassadeur', 'equipe'], obligation: 'required' },
    { id: 'lancement_periode', label: 'Lancement d’une période', objective: 'Choisir ce qui entre dans la période et fixer son objectif.', meetingType: 'planification', phase: 'developpement', roles: ['equipe'], obligation: 'optional' },
    { id: 'revue_periode', label: 'Revue de fin de période', objective: 'Montrer le résultat au métier et recueillir ses retours.', meetingType: 'revue', phase: 'developpement', roles: ['ambassadeur', 'equipe'], obligation: 'required' },
    { id: 'retrospective', label: 'Rétrospective', objective: 'Améliorer la façon de travailler de l’équipe.', meetingType: 'retrospective', phase: 'developpement', point: 'revue_faite', roles: ['equipe'], obligation: 'optional' },
  ],
  conditionalRules: [
    {
      id: 'risques_si_criticite',
      label: 'Plan de gestion des risques demandé si la criticité est moyenne ou plus',
      when: { op: 'at_least', field: 'criticite', value: 'moyenne' },
      then: [{ do: 'require', target: { kind: 'deliverable', id: 'plan_risques' } }],
    },
  ],
  views: [
    { key: 'exigences', label: 'Exigences', kind: 'list', typeKeys: ['exigence'], columns: ['ref', 'title', 'state', 'importance', 'estimation', 'representant', 'periode'] },
    { key: 'tableau_exigences', label: 'Tableau des exigences', kind: 'kanban', typeKeys: ['exigence'] },
    { key: 'tableau_taches', label: 'Tableau des tâches', kind: 'kanban', typeKeys: ['tache'] },
    { key: 'periodes', label: 'Périodes', kind: 'list', typeKeys: ['periode'], columns: ['ref', 'title', 'state', 'debut', 'fin', 'objectif'] },
    { key: 'livraisons', label: 'Livraisons', kind: 'list', typeKeys: ['livraison'], columns: ['ref', 'title', 'state', 'date_livraison'] },
    { key: 'taches', label: 'Tâches', kind: 'list', typeKeys: ['tache'], columns: ['ref', 'title', 'state', 'responsable', 'exigence', 'echeance', 'charge'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['periode', 'tache'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['periode', 'livraison', 'tache', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'view', view: 'periodes', label: 'Période en cours', categories: ['active'], limit: 3 },
      { kind: 'view', view: 'livraisons', label: 'Prochaines livraisons', categories: ['todo', 'active'] },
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
          key: 'atelier',
          label: 'Atelier',
          description: 'Exemple : travailler à plusieurs, métier et équipe, sur les exigences ou la solution. À adapter librement.',
          agenda: ['Objectif de l’atelier', 'Travail en commun', 'Suites'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'faits', kind: 'facts', title: 'Constats' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'planification',
          label: 'Lancement de période',
          description: 'Exemple : choisir ce qui entre dans la période. À adapter librement.',
          agenda: ['Objectif', 'Exigences retenues', 'Tâches'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'objectif', kind: 'facts', title: 'Objectif et exigences' },
            { key: 'valide', kind: 'validated', title: 'Tâches et décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'revue',
          label: 'Revue de fin de période',
          description: 'Exemple : montrer le résultat au métier et recueillir ses retours. À adapter librement.',
          agenda: ['Démonstration', 'Retours du métier', 'Liste des exigences'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'retours', kind: 'facts', title: 'Retours' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'retrospective',
          label: 'Rétrospective',
          description: 'Exemple : améliorer la façon de travailler de l’équipe. À adapter librement.',
          agenda: ['Ce qui a bien marché', 'Ce qui peut s’améliorer', 'Amélioration retenue'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'constats', kind: 'facts', title: 'Constats' },
            { key: 'valide', kind: 'validated', title: 'Améliorations retenues' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'argumentaire', typeKey: 'document', title: 'Écrire l’argumentaire du projet', phase: 'avant_projet', fields: { nature: 'argumentaire' } },
        { key: 'faisabilite', typeKey: 'document', title: 'Écrire l’étude de faisabilité', phase: 'faisabilite', fields: { nature: 'faisabilite' } },
        { key: 'premiere_exigence', typeKey: 'exigence', title: 'Première exigence (à réécrire)', phase: 'fondations', fields: { description: 'Ce que la solution doit permettre.', importance: 'indispensable' }, checked: false },
        { key: 'premiere_livraison', typeKey: 'livraison', title: 'Première mise en service', phase: 'mise_en_service' },
        { key: 'atelier', typeKey: 'reunion', title: 'Atelier des exigences', meetingType: 'atelier' },
      ],
    },
    // D-294 : rôle « réserves ». Mandat D-288, tranche atelier-exigence (accord du propriétaire du 2026-12-10, rien n'étant encore
    // en usage) : rôle « Exigences » déclaré, pour qu'une réunion puisse proposer une exigence. Ni cas de test, ni campagnes, ni matrice.
    quality: { requirements: { typeKey: 'exigence' }, reserves: { typeKey: 'reserve' } },
  },
};
