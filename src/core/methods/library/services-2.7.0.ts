/**
 * Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.7.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 2.6.0 (`services-2.6.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-30, D-1377) :
 * un incident porte le jour où il est signalé, celui où il est à résoudre et celui où il est résolu ; le temps passé et le délai tenu se
 * calculent ; quatre automatismes proposés fixent le délai d'après la gravité.
 * Aucun type, état ni champ ne disparaît : passage sans perte. La 2.6.0 ajoutait la carte « En retard » du tableau de bord (D-871).
 * En-tête de la 2.5.0 :
 *   Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 2.4.0 (`services-2.4.0.ts`, restée intacte) à `version` près et au registre des enseignements (D-804, D-811) :
 *   le type « Enseignement », ses statuts, sa vue, et sa place dans la dernière étape.
 *   Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.4.0 :
 *     Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 2.3.0 (`services-2.3.0.ts`, restée intacte) à `version` près et à treize champs du type « Document » (choix du
 *     propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *     rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *     « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *     Non ajoutés, car la fiche du projet les porte déjà (deux données de même nom ne se relieraient plus seules) :
 *     `service`, `date_mise_en_service`, `responsable_service`.
 *     En-tête de la 2.3.0 :
 *       Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 2.2.0 (`services-2.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *       suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *       sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *       `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *       Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *       En-tête de la 2.2.0 :
 *         Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 2.1.0 (`services-2.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *         METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *         « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *         « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *         (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 2.1.0 :
 *           Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 2.0.0 (`services-2.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *           « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *           montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 2.0.0 :
 *             Méthode prête à l'emploi « Services et changements (inspirée d’ITIL®) », version 2.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Nouvelle version à côté de la 1.0.0, restée intacte (SM-32). Contenu rédigé par nous, vocabulaire générique : aucune phrase d'un manuel officiel.
 *             Format 2 là où il sert : documents et réunions attendus, points de validation. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition, ObjectTypeDef } from '../../contracts/method';
import type { MethodFlow } from '../../domain/method-flows';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

type TypeRule = NonNullable<ObjectTypeDef['rules']>[number];

/** Une date qui précède l'autre se dit, sans refuser : un incident ancien se saisit ou se reprend encore. L'une des deux vide, rien à dire. */
const notBefore = (key: string, from: string, to: string, message: string): TypeRule => ({
  key,
  severity: 'warning',
  message,
  condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'filled', field: from } }, { op: 'not', condition: { op: 'filled', field: to } }, { op: 'gte', field: to, otherField: from }] },
});

const incidentDelay = (gravity: string, label: string, days: number): MethodFlow => ({
  key: `delai_${gravity}`,
  name: `Incident de gravité « ${label} » : à résoudre sous ${days} jour${days > 1 ? 's' : ''}`,
  spec: {
    typeKey: 'incident',
    when: { kind: 'created' },
    only: [{ kind: 'value', is: true, field: 'gravite', value: gravity }, { kind: 'filled', is: false, field: 'a_resoudre_avant' }],
    then: [{ kind: 'date', field: 'a_resoudre_avant', days }],
  },
});

export const services_2_7_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.services',
  version: '2.7.0',
  name: 'Services et changements (inspirée d’ITIL®)',
  description:
    'ITIL® est une marque déposée de PeopleCert ; cette méthode n’est ni affiliée ni approuvée ni certifiée par PeopleCert ; aucun texte officiel n’est repris. ' +
    'Inspirée des pratiques de gestion de services informatiques ; édition de référence non vérifiée, aucun manuel n’a été lu. ' +
    'Projet de mise en service ou d’évolution d’un service informatique : les engagements de service sont définis, chaque changement est enregistré, évalué et autorisé avant d’être réalisé, les mises en production sont planifiées avec un retour arrière, puis les incidents et problèmes du service sont suivis pendant le démarrage ; documents et réunions attendus à chaque fin d’Étape. ' +
    EX,
  projectFields: [
    { key: 'service', label: 'Service concerné', type: 'longtext', description: 'Le service mis en place ou modifié et ses utilisateurs. Exemple : « messagerie des agents ».' },
    { key: 'responsable_service', label: 'Responsable du service', type: 'person' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_mise_en_service', label: 'Date de mise en service visée', type: 'date' },
  ],
  objectTypes: [
    {
      key: 'engagement',
      label: 'Engagement de service',
      pluralLabel: 'Engagements de service',
      refPrefix: 'ES',
      titleLabel: 'Engagement',
      description: 'Ce que le service promet à ses utilisateurs, mesurable. Exemple : « disponible 99 % des heures ouvrées ». ' + EX,
      traits: ['deliverable'],
      workflow: 'engagement',
      fields: [
        { key: 'indicateur', label: 'Indicateur', type: 'text', description: 'Ce qui est mesuré. Exemple : « disponibilité mensuelle ».' },
        { key: 'cible', label: 'Cible', type: 'text', description: 'Valeur visée. Exemple : « 99 % des heures ouvrées ». ' + EX },
        { key: 'mesure', label: 'Mesure constatée', type: 'text' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { description: 'description' },
    },
    {
      key: 'changement',
      label: 'Changement',
      pluralLabel: 'Changements',
      refPrefix: 'CH',
      titleLabel: 'Changement demandé',
      description: 'Modification du service ou de son infrastructure, évaluée et autorisée avant réalisation. ' + EX,
      traits: [],
      workflow: 'changement',
      fields: [
        {
          key: 'categorie',
          label: 'Catégorie',
          type: 'enum',
          defaultValue: 'normal',
          description: 'Standard : répétitif et déjà maîtrisé, autorisé sans nouvelle évaluation ; normal : évalué puis autorisé ; urgent : évalué puis autorisé au plus vite, par exemple en comité restreint. ' + EX,
          options: [
            { key: 'standard', label: 'Standard' },
            { key: 'normal', label: 'Normal' },
            { key: 'urgent', label: 'Urgent' },
          ],
        },
        { key: 'demandeur', label: 'Demandeur', type: 'person' },
        { key: 'responsable', label: 'Responsable du changement', type: 'person' },
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'impact', label: 'Impact évalué', type: 'longtext', description: 'Effets sur le service et ses utilisateurs, risques, interruption prévue.' },
        { key: 'plan_retour', label: 'Plan de retour arrière', type: 'longtext', description: 'Comment revenir à l’état précédent si le changement échoue.' },
        { key: 'date_prevue', label: 'Date prévue', type: 'date' },
        { key: 'bilan', label: 'Bilan après réalisation', type: 'longtext' },
      ],
      roles: { assignee: 'responsable', date: 'date_prevue', description: 'description' },
    },
    {
      key: 'mise_en_production',
      label: 'Mise en production',
      pluralLabel: 'Mises en production',
      refPrefix: 'MEP',
      description: 'Livraison d’un ou plusieurs changements dans l’environnement réel, avec ses vérifications. ' + EX,
      traits: [],
      workflow: 'mise_en_production',
      fields: [
        { key: 'changement', label: 'Changement', type: 'reference', refType: 'changement' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'verifications', label: 'Vérifications après mise en production', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
      ],
      roles: { start: 'debut', due: 'fin', assignee: 'responsable', description: 'verifications' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin ne peut pas précéder le début.',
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
      key: 'incident',
      label: 'Incident',
      pluralLabel: 'Incidents',
      refPrefix: 'IN',
      titleLabel: 'Ce qui ne fonctionne pas',
      description: 'Interruption ou dégradation du service, à rétablir au plus vite. ' + EX,
      traits: [],
      workflow: 'incident',
      fields: [
        {
          key: 'gravite',
          label: 'Gravité',
          type: 'enum',
          defaultValue: 'moyenne',
          options: [
            { key: 'critique', label: 'Critique' },
            { key: 'haute', label: 'Haute' },
            { key: 'moyenne', label: 'Moyenne' },
            { key: 'basse', label: 'Basse' },
          ],
        },
        { key: 'signale_le', label: 'Signalé le', type: 'date', defaultValue: 'today' },
        { key: 'a_resoudre_avant', label: 'À résoudre avant le', type: 'date', description: 'Le délai que vous visez pour cet incident. Les automatismes proposés le fixent d’après la gravité.' },
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'resolution', label: 'Résolution', type: 'longtext' },
        { key: 'resolu_le', label: 'Résolu le', type: 'date', description: 'Rempli quand l’incident passe à « Résolu ».' },
        { key: 'traitant', label: 'Traitant', type: 'person' },
        { key: 'resolu_en', label: 'Résolu en (jours)', type: 'number', formula: { op: 'days_between', from: { field: 'signale_le' }, to: { field: 'resolu_le' } } },
        {
          key: 'delai_tenu',
          label: 'Délai tenu',
          type: 'enum',
          options: [
            { key: 'oui', label: 'Oui', color: '#15803d' },
            { key: 'non', label: 'Non', color: '#b91c1c' },
          ],
          formula: {
            op: 'if',
            condition: { op: 'all', conditions: [{ op: 'filled', field: 'resolu_le' }, { op: 'filled', field: 'a_resoudre_avant' }] },
            then: { op: 'if', condition: { op: 'lte', field: 'resolu_le', otherField: 'a_resoudre_avant' }, then: { value: 'oui' }, else: { value: 'non' } },
            else: { value: null },
          },
        },
      ],
      roles: { assignee: 'traitant', due: 'a_resoudre_avant', priority: 'gravite', description: 'description' },
      rules: [
        notBefore('delai_apres_signalement', 'signale_le', 'a_resoudre_avant', 'Cet incident est à résoudre avant le jour où il est signalé.'),
        notBefore('resolu_apres_signalement', 'signale_le', 'resolu_le', 'Cet incident est résolu avant le jour où il est signalé.'),
      ],
    },
    {
      key: 'probleme',
      label: 'Problème',
      pluralLabel: 'Problèmes',
      refPrefix: 'PB',
      titleLabel: 'Cause recherchée',
      description: 'Cause inconnue d’un ou plusieurs incidents, à analyser pour l’éliminer. ' + EX,
      traits: [],
      workflow: 'probleme',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'cause', label: 'Cause identifiée', type: 'longtext' },
        { key: 'contournement', label: 'Solution de contournement', type: 'longtext' },
        { key: 'analyste', label: 'Analyste', type: 'person' },
      ],
      roles: { assignee: 'analyste', description: 'description' },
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
            { key: 'catalogue', label: 'Fiche du service' },
            { key: 'engagements', label: 'Convention de service' },
            { key: 'plan_transition', label: 'Plan de transition' },
            { key: 'plan_continuite', label: 'Plan de continuité' },
            { key: 'procedure', label: 'Procédure d’exploitation' },
            { key: 'bilan_demarrage', label: 'Bilan du démarrage' },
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
            description: 'À remplir seulement pour ce dossier. Le service, son responsable et sa mise en service viennent de la fiche du projet.',
            fields: ['contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise'],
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
    ENSEIGNEMENT_TYPE,
  ],
  workflows: [
    {
      key: 'engagement',
      label: 'Engagements de service',
      initial: 'propose',
      states: [
        { key: 'propose', label: 'Proposé', category: 'todo' },
        { key: 'convenu', label: 'Convenu', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['propose'], to: 'convenu', label: 'Convenir', conditions: [{ op: 'filled', field: 'cible', message: 'Fixez la cible avant de convenir de l’engagement.' }] },
        { from: ['propose'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
        { from: ['convenu', 'abandonne'], to: 'propose', label: 'Revoir', commentRequired: true },
      ],
    },
    {
      key: 'changement',
      label: 'Cycle des changements',
      initial: 'enregistre',
      states: [
        { key: 'enregistre', label: 'Enregistré', category: 'todo' },
        { key: 'evalue', label: 'Évalué', category: 'active' },
        { key: 'autorise', label: 'Autorisé', category: 'active' },
        { key: 'realise', label: 'Réalisé, à revoir', category: 'active' },
        { key: 'clos', label: 'Clos', category: 'done' },
        { key: 'refuse', label: 'Refusé', category: 'cancelled' },
        { key: 'retire', label: 'Retiré', category: 'cancelled' },
        { key: 'echoue', label: 'Échoué, retour arrière', category: 'cancelled', color: '#b91c1c' },
      ],
      transitions: [
        {
          from: ['enregistre'],
          to: 'evalue',
          label: 'Évaluer',
          conditions: [
            { op: 'filled', field: 'impact', message: 'Décrivez l’impact évalué.' },
            { op: 'filled', field: 'plan_retour', message: 'Décrivez le plan de retour arrière.' },
          ],
        },
        { from: ['evalue'], to: 'autorise', label: 'Autoriser', commentRequired: true },
        {
          from: ['enregistre'],
          to: 'autorise',
          label: 'Autoriser (changement standard)',
          conditions: [
            { op: 'eq', field: 'categorie', value: 'standard', message: 'Seul un changement standard est autorisé sans évaluation.' },
            { op: 'filled', field: 'plan_retour', message: 'Décrivez le plan de retour arrière.' },
          ],
        },
        { from: ['autorise'], to: 'realise', label: 'Déclarer réalisé' },
        { from: ['autorise'], to: 'retire', label: 'Retirer', commentRequired: true },
        { from: ['realise'], to: 'echoue', label: 'Déclarer échoué (retour arrière fait)', commentRequired: true },
        { from: ['realise'], to: 'clos', label: 'Clore après revue', conditions: [{ op: 'filled', field: 'bilan', message: 'Écrivez le bilan après réalisation.' }] },
        { from: ['enregistre', 'evalue'], to: 'refuse', label: 'Refuser', commentRequired: true },
        { from: ['refuse'], to: 'enregistre', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'mise_en_production',
      label: 'Cycle des mises en production',
      initial: 'planifiee',
      states: [
        { key: 'planifiee', label: 'Planifiée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'reussie', label: 'Réussie', category: 'done' },
        { key: 'retour_arriere', label: 'Retour arrière effectué', category: 'cancelled' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['planifiee'], to: 'en_cours', label: 'Démarrer', conditions: [{ op: 'filled', field: 'changement', message: 'Indiquez le changement autorisé que livre cette mise en production.' }] },
        { from: ['en_cours'], to: 'reussie', label: 'Réussie', conditions: [{ op: 'filled', field: 'verifications', message: 'Notez les vérifications faites.' }] },
        { from: ['en_cours'], to: 'retour_arriere', label: 'Retour arrière', commentRequired: true },
        { from: ['planifiee'], to: 'annulee', label: 'Annuler', commentRequired: true },
        { from: ['retour_arriere', 'annulee'], to: 'planifiee', label: 'Replanifier' },
      ],
    },
    {
      key: 'incident',
      label: 'Traitement des incidents',
      initial: 'ouvert',
      states: [
        { key: 'ouvert', label: 'Ouvert', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'en_attente', label: 'En attente', category: 'active', blocked: true },
        { key: 'resolu', label: 'Résolu', category: 'done' },
        { key: 'annule', label: 'Annulé', category: 'cancelled' },
      ],
      transitions: [
        { from: ['ouvert', 'en_attente'], to: 'en_cours', label: 'Prendre en charge' },
        { from: ['en_cours'], to: 'en_attente', label: 'Mettre en attente', commentRequired: true },
        { from: ['ouvert', 'en_cours'], to: 'resolu', label: 'Résoudre', conditions: [{ op: 'filled', field: 'resolution', message: 'Décrivez la résolution.' }], set: [{ field: 'resolu_le', to: 'today', onlyIfEmpty: true }] },
        { from: ['ouvert'], to: 'annule', label: 'Annuler', commentRequired: true },
        { from: ['resolu'], to: 'en_cours', label: 'Rouvrir', commentRequired: true, set: [{ field: 'resolu_le', to: 'clear' }] },
      ],
    },
    {
      key: 'probleme',
      label: 'Traitement des problèmes',
      initial: 'ouvert',
      states: [
        { key: 'ouvert', label: 'Ouvert', category: 'todo' },
        { key: 'en_analyse', label: 'En analyse', category: 'active' },
        { key: 'erreur_connue', label: 'Erreur connue', category: 'active' },
        { key: 'resolu', label: 'Résolu', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['ouvert'], to: 'en_analyse', label: 'Analyser' },
        { from: ['en_analyse'], to: 'erreur_connue', label: 'Cause identifiée', conditions: [{ op: 'filled', field: 'cause', message: 'Écrivez la cause identifiée.' }] },
        { from: ['en_analyse', 'erreur_connue'], to: 'resolu', label: 'Résoudre', commentRequired: true },
        { from: ['ouvert', 'en_analyse'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
        { from: ['resolu', 'abandonne'], to: 'ouvert', label: 'Rouvrir', commentRequired: true },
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
    { key: 'responsable_service', label: 'Responsable du service', description: 'Répond du service et de ses engagements. Information seulement.' },
    { key: 'chef_projet', label: 'Chef de projet', description: 'Conduit la mise en service. Information seulement.' },
    { key: 'comite_changements', label: 'Comité des changements', description: 'Évalue et autorise les changements. Information seulement.' },
  ],
  phases: [
    {
      key: 'conception',
      label: 'Préparation du service',
      description: 'Décrire le service, convenir des engagements, préparer la transition.',
      deliverableTypes: ['engagement', 'document'],
      suggestedDurationDays: 30,
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_convention', label: 'Convention de service convenue', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'engagements' }] }, message: 'Une convention de service est validée.' }] },
      ],
      exit: {
        id: 'sortie_conception',
        label: 'Service conçu',
        derogable: true,
        deciderRole: 'responsable_service',
        checks: [
          { kind: 'min_items', typeKeys: ['engagement'], scope: 'project', min: 1, condition: done, message: 'Au moins un engagement de service est convenu.' },
          { kind: 'all_items', typeKeys: ['engagement'], scope: 'project', condition: closed, message: 'Tous les engagements sont convenus ou abandonnés.' },
        ],
      },
    },
    {
      key: 'transition',
      label: 'Mise en œuvre',
      description: 'Réaliser les changements autorisés et les mettre en production avec un retour arrière possible.',
      deliverableTypes: ['changement', 'mise_en_production', 'action'],
      ownerRole: 'chef_projet',
      points: [
        { id: 'pt_continuite', label: 'Continuité du service envisagée', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'plan_continuite' }] }, message: 'Un plan de continuité est validé.' }] },
      ],
      exit: {
        id: 'sortie_transition',
        label: 'Mise en service',
        derogable: true,
        deciderRole: 'comite_changements',
        checks: [
          { kind: 'min_items', typeKeys: ['changement'], scope: 'project', min: 1, condition: done, message: 'Au moins un changement est clos après revue.' },
          { kind: 'all_items', typeKeys: ['changement'], scope: 'project', condition: closed, message: 'Tous les changements sont clos, refusés, retirés ou échoués.' },
          { kind: 'min_items', typeKeys: ['mise_en_production'], scope: 'project', min: 1, condition: done, message: 'Au moins une mise en production a réussi.' },
        ],
      },
    },
    {
      key: 'demarrage',
      label: 'Démarrage et amélioration',
      description: 'Suivre les incidents et problèmes du démarrage, mesurer les engagements, améliorer.',
      deliverableTypes: ['incident', 'probleme', 'document', 'enseignement'],
      suggestedDurationDays: 30,
      ownerRole: 'responsable_service',
      points: [
        { id: 'pt_revues', label: 'Revues régulières tenues', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['reunion'], scope: 'project', min: 1, condition: done, message: 'Au moins une revue est tenue.' }] },
      ],
      exit: {
        id: 'sortie_demarrage',
        label: 'Service stabilisé',
        derogable: true,
        deciderRole: 'responsable_service',
        checks: [
          { kind: 'all_items', typeKeys: ['incident'], scope: 'project', condition: { op: 'any', conditions: [closed, { op: 'in', field: 'gravite', values: ['moyenne', 'basse'] }] }, message: 'Aucun incident critique ou de gravité haute ne reste ouvert.' },
          { kind: 'all_items', typeKeys: ['engagement'], scope: 'project', condition: { op: 'any', conditions: [{ op: 'not', condition: done }, { op: 'filled', field: 'mesure' }] }, message: 'Chaque engagement convenu a sa mesure constatée.' },
        ],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'responsable_service',
    checks: [
      { kind: 'all_items', typeKeys: ['action'], scope: 'project', condition: closed, message: 'Aucune action ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['probleme'], scope: 'project', condition: closed, message: 'Aucun problème ne reste ouvert.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
    ],
  },
  deliverables: [
    { id: 'doc_fiche_service', label: 'Fiche du service', description: 'Ce que le service rend, à qui, avec quels engagements.', phase: 'conception', point: 'sortie_conception', typeKey: 'document', obligation: 'required' },
    { id: 'doc_convention_service', label: 'Convention de service', phase: 'conception', point: 'pt_convention', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_plan_transition', label: 'Plan de transition', phase: 'transition', point: 'sortie_transition', typeKey: 'document', obligation: 'required' },
    { id: 'doc_plan_continuite', label: 'Plan de continuité', phase: 'transition', point: 'pt_continuite', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_procedure_exploitation', label: 'Procédure d’exploitation', phase: 'demarrage', point: 'sortie_demarrage', typeKey: 'document', obligation: 'required' },
    { id: 'doc_bilan_demarrage', label: 'Bilan du démarrage', phase: 'demarrage', point: 'sortie_demarrage', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'reu_comite_changements', label: 'Comité des changements', objective: 'Évaluer et autoriser les changements avant leur réalisation.', meetingType: 'comite_changements', phase: 'transition', point: 'sortie_transition', roles: ['comite_changements', 'chef_projet'], obligation: 'required' },
    { id: 'reu_revue_incidents', label: 'Revue des incidents', objective: 'Examiner les incidents et problèmes du service.', meetingType: 'revue_incidents', phase: 'demarrage', point: 'pt_revues', roles: ['responsable_service'], obligation: 'optional' },
    { id: 'reu_revue_service', label: 'Revue du service', objective: 'Comparer le service rendu aux engagements.', meetingType: 'revue_service', phase: 'demarrage', point: 'sortie_demarrage', roles: ['responsable_service', 'chef_projet'], obligation: 'required' },
  ],
  views: [
    { key: 'engagements', label: 'Engagements de service', kind: 'list', typeKeys: ['engagement'], columns: ['ref', 'title', 'state', 'indicateur', 'cible', 'mesure'] },
    { key: 'changements', label: 'Changements', kind: 'list', typeKeys: ['changement'], columns: ['ref', 'title', 'state', 'categorie', 'responsable', 'date_prevue'] },
    { key: 'tableau_changements', label: 'Tableau des changements', kind: 'kanban', typeKeys: ['changement'] },
    { key: 'mises_en_production', label: 'Mises en production', kind: 'list', typeKeys: ['mise_en_production'], columns: ['ref', 'title', 'state', 'changement', 'debut', 'fin'] },
    { key: 'incidents', label: 'Incidents', kind: 'list', typeKeys: ['incident'], columns: ['ref', 'title', 'state', 'gravite', 'signale_le', 'a_resoudre_avant', 'resolu_en', 'delai_tenu', 'traitant'] },
    { key: 'tableau_incidents', label: 'Tableau des incidents', kind: 'kanban', typeKeys: ['incident'] },
    { key: 'problemes', label: 'Problèmes', kind: 'list', typeKeys: ['probleme'], columns: ['ref', 'title', 'state', 'analyste'] },
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance', 'charge'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['mise_en_production', 'action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['changement', 'mise_en_production', 'action', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'builtin', key: 'prochain-jalon' },
      { kind: 'view', view: 'changements', label: 'Changements en cours', categories: ['todo', 'active'] },
      { kind: 'view', view: 'incidents', label: 'Incidents ouverts' },
      { kind: 'builtin', key: 'retards' },
      { kind: 'builtin', key: 'blocages' },
      { kind: 'module', key: 'risks' },
      { kind: 'module', key: 'finance' },
      { kind: 'builtin', key: 'prochaine-reunion' },
    ],
  },
  modules: {
    // Le délai visé d'un incident, selon sa gravité (D-1377) : proposé, jamais posé d'office ; les nombres de jours sont des exemples.
    flows: {
      items: [
        incidentDelay('critique', 'Critique', 1),
        incidentDelay('haute', 'Haute', 2),
        incidentDelay('moyenne', 'Moyenne', 5),
        incidentDelay('basse', 'Basse', 10),
      ],
    },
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
          key: 'comite_changements',
          label: 'Comité des changements',
          description: 'Exemple : examiner les changements évalués et décider de leur autorisation. À adapter librement.',
          agenda: ['Changements évalués', 'Risques et retours arrière', 'Autorisations'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'changements', kind: 'facts', title: 'Changements examinés' },
            { key: 'valide', kind: 'validated', title: 'Autorisations et actions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'revue_incidents',
          label: 'Revue des incidents',
          description: 'Exemple : passer en revue les incidents et problèmes ouverts du service. À adapter librement.',
          agenda: ['Incidents marquants', 'Problèmes en analyse', 'Actions'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'incidents', kind: 'facts', title: 'Incidents et problèmes' },
            { key: 'valide', kind: 'validated', title: 'Actions validées' },
            { key: 'a_clarifier', kind: 'uncertain', title: 'Points à clarifier' },
          ],
        },
        {
          key: 'revue_service',
          label: 'Revue du service',
          description: 'Exemple : comparer les mesures aux engagements et choisir des améliorations. À adapter librement.',
          agenda: ['Mesures et engagements', 'Satisfaction', 'Améliorations'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'mesures', kind: 'facts', title: 'Mesures' },
            { key: 'valide', kind: 'validated', title: 'Améliorations retenues' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'fiche_service', typeKey: 'document', title: 'Décrire le service', phase: 'conception', fields: { nature: 'catalogue', description: 'Ce que fait le service, pour qui, ses heures et ses contacts.' } },
        { key: 'premier_engagement', typeKey: 'engagement', title: 'Disponibilité du service', phase: 'conception', fields: { indicateur: 'Disponibilité mensuelle' }, checked: false },
        { key: 'plan_transition', typeKey: 'document', title: 'Établir le plan de transition', phase: 'conception', fields: { nature: 'plan_transition' } },
        { key: 'comite', typeKey: 'reunion', title: 'Premier comité des changements', meetingType: 'comite_changements' },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
  },
};
