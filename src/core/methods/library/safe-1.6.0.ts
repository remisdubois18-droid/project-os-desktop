/**
 * Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.6.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 1.5.0 (`safe-1.5.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-29) :
 * la carte « En retard » du tableau de bord, devant « Blocages » (D-871) ; la rubrique « Dépendances » s'appelle « Dépendances entre
 * équipes », pour ne plus porter le nom de celle du planning (D-872).
 * Aucun type, état ni champ ne disparaît : passage sans perte. En-tête de la 1.5.0 :
 *   Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 1.4.0 (`safe-1.4.0.ts`, restée intacte) à `version` près et au registre des enseignements (D-804, D-811) :
 *   le type « Enseignement », ses statuts, sa vue, et sa place dans la dernière étape.
 *   Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 1.4.0 :
 *     Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 1.3.0 (`safe-1.3.0.ts`, restée intacte) à `version` près et à seize champs du type « Document » (choix du
 *     propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *     rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *     « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *     En-tête de la 1.3.0 :
 *       Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 1.2.0 (`safe-1.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *       suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *       sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *       `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *       Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *       En-tête de la 1.2.0 :
 *         Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 1.1.0 (`safe-1.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *         METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *         « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *         « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *         (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 1.1.0 :
 *           Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 1.0.0 (`safe-1.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *           « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *           montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 1.0.0 :
 *             Méthode prête à l'emploi « Équipes d’équipes agiles (inspirée de SAFe®) », version 1.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Format 2 (points de validation, documents attendus, réunions attendues, criticité, une règle de la méthode).
 *             Contenu rédigé par nous : structure publique de haut niveau limitée au niveau projet et à l’équipe d’équipes (cadence commune,
 *             planification commune, itérations dans chaque équipe, dépendances entre équipes, démonstration commune), aucune phrase, aucun
 *             tableau ni schéma d’un manuel. Le niveau programme et le portefeuille ne sont PAS fournis : la limite est écrite dans la description.
 *             Valeurs d'exemple, modifiables.
 */
import type { Condition } from '../../contracts/method';
import type { MethodDefinitionV2 } from '../../contracts/method-v2';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

export const safe_1_6_0: MethodDefinitionV2 = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.safe',
  version: '1.6.0',
  name: 'Équipes d’équipes agiles (inspirée de SAFe®)',
  description:
    'SAFe® est une marque déposée de Scaled Agile, Inc. ; cette méthode n’est ni affiliée ni approuvée par Scaled Agile, Inc. ; aucun texte officiel n’est repris. ' +
    'Plusieurs équipes agiles qui livrent ensemble : un objectif commun, un cycle de planification partagé, des itérations courtes dans chaque équipe, les dépendances entre équipes suivies et une démonstration commune en fin de cycle. ' +
    'Limite : cette méthode couvre le niveau projet et l’équipe d’équipes seulement. Le niveau programme et le portefeuille (financement, flux de valeur, grandes initiatives) ne sont pas fournis. Cette méthode n’en reprend que la coordination de base entre équipes. ' +
    EX,
  projectFields: [
    { key: 'objectif', label: 'Objectif commun des équipes', type: 'longtext', description: 'Ce que toutes les équipes cherchent à obtenir ensemble. Exemple : « ouvrir le nouveau service en ligne ».' },
    { key: 'responsable_coordination', label: 'Responsable de la coordination', type: 'person', description: 'Personne qui aide les équipes à se synchroniser.' },
    { key: 'nombre_equipes', label: 'Nombre d’équipes', type: 'number', min: 2, max: 20, defaultValue: 3, description: 'Exemple : 3 équipes. ' + EX },
    { key: 'duree_iteration', label: 'Durée d’une itération (jours)', type: 'number', min: 1, max: 60, defaultValue: 14, description: 'Même durée pour toutes les équipes. Exemple : 14 jours. ' + EX },
    { key: 'iterations_par_cycle', label: 'Itérations par cycle de planification', type: 'number', min: 1, max: 12, defaultValue: 5, description: 'Un cycle de planification regroupe plusieurs itérations. Exemple : 5. ' + EX },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0, description: 'Budget du projet. Exemple : « 250 000 ».' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    {
      key: 'criticite',
      label: 'Criticité du projet',
      type: 'enum',
      required: true,
      defaultValue: 'moyenne',
      description: 'Plus elle est haute, plus le suivi des dépendances est serré. Exemple de niveaux, modifiables. ' + EX,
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
      key: 'fonctionnalite',
      label: 'Fonctionnalité',
      pluralLabel: 'Fonctionnalités',
      refPrefix: 'F',
      titleLabel: 'Fonctionnalité',
      description: 'Ce que les utilisateurs pourront faire de nouveau, découpé pour tenir dans un cycle et partagé entre une ou plusieurs équipes. Elle est fournie quand ses critères d’acceptation sont remplis. ' + EX,
      traits: ['deliverable'],
      workflow: 'carnet',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'benefice', label: 'Intérêt pour les utilisateurs', type: 'longtext', description: 'Ce que les utilisateurs y gagnent. Exemple : « suivre sa demande sans téléphoner ».' },
        { key: 'criteres_acceptation', label: 'Critères d’acceptation', type: 'longtext', description: 'Ce qui doit être vrai pour accepter la fonctionnalité.' },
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
        { key: 'estimation', label: 'Estimation (points)', type: 'number', min: 0, description: 'Effort relatif estimé. Exemple : 8. ' + EX },
        { key: 'equipes', label: 'Équipes concernées', type: 'text', description: 'Exemple : « Équipe A, Équipe C ».' },
        { key: 'cycle', label: 'Cycle de planification', type: 'reference', refType: 'cycle' },
      ],
      roles: { priority: 'valeur', description: 'description' },
    },
    {
      key: 'histoire',
      label: 'Histoire d’équipe',
      pluralLabel: 'Histoires d’équipe',
      refPrefix: 'H',
      titleLabel: 'Besoin',
      description: 'Petit morceau de fonctionnalité qu’une seule équipe réalise en une itération. ' + EX,
      traits: [],
      workflow: 'carnet',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'criteres_acceptation', label: 'Critères d’acceptation', type: 'longtext' },
        { key: 'estimation', label: 'Estimation (points)', type: 'number', min: 0, description: 'Exemple : 3. ' + EX },
        { key: 'equipe', label: 'Équipe', type: 'text' },
        { key: 'fonctionnalite', label: 'Fonctionnalité', type: 'reference', refType: 'fonctionnalite' },
        { key: 'iteration', label: 'Itération', type: 'reference', refType: 'iteration' },
      ],
      roles: { description: 'description' },
    },
    {
      key: 'iteration',
      label: 'Itération',
      pluralLabel: 'Itérations',
      refPrefix: 'IT',
      titleLabel: 'Nom de l’itération',
      description: 'Période courte et fixe, la même pour toutes les équipes, au terme de laquelle chaque équipe montre son résultat.',
      traits: [],
      workflow: 'periode',
      fields: [
        { key: 'equipe', label: 'Équipe', type: 'text' },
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
      key: 'cycle',
      label: 'Cycle de planification',
      pluralLabel: 'Cycles de planification',
      refPrefix: 'CY',
      titleLabel: 'Nom du cycle',
      description: 'Plusieurs itérations enchaînées, planifiées ensemble par toutes les équipes et closes par une démonstration commune.',
      traits: [],
      workflow: 'periode',
      fields: [
        { key: 'objectif', label: 'Objectifs du cycle', type: 'longtext' },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'bilan', label: 'Bilan de la démonstration commune', type: 'longtext' },
      ],
      roles: { start: 'debut', due: 'fin', description: 'objectif' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin du cycle ne peut pas précéder son début.',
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
      key: 'dependance',
      label: 'Dépendance entre équipes',
      pluralLabel: 'Dépendances entre équipes',
      refPrefix: 'DE',
      titleLabel: 'Objet de la dépendance',
      description: 'Ce qu’une équipe attend d’une autre pour avancer. On la suit jusqu’à ce qu’elle soit réglée.',
      traits: [],
      workflow: 'dependance',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'equipe_demandeuse', label: 'Équipe qui attend', type: 'text' },
        { key: 'equipe_fournisseuse', label: 'Équipe qui fournit', type: 'text' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'accord', label: 'Ce qui a été convenu', type: 'longtext' },
      ],
      roles: { due: 'echeance', description: 'description' },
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
        { key: 'histoire', label: 'Histoire', type: 'reference', refType: 'histoire' },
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
      description: 'Événement incertain qui pourrait gêner une équipe ou la livraison commune. ' + EX,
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
            { key: 'objectifs', label: 'Objectifs communs' },
            { key: 'plan_commun', label: 'Plan commun du cycle' },
            { key: 'dependances', label: 'Carte des dépendances' },
            { key: 'bilan_cycle', label: 'Bilan du cycle' },
            { key: 'bilan_final', label: 'Bilan du projet' },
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
    ENSEIGNEMENT_TYPE,
  ],
  workflows: [
    {
      key: 'carnet',
      label: 'Cycle des fonctionnalités et histoires',
      initial: 'a_affiner',
      states: [
        { key: 'a_affiner', label: 'À affiner', category: 'todo' },
        { key: 'prete', label: 'Prête', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'fournie', label: 'Fournie', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_affiner'], to: 'prete', label: 'Déclarer prête', conditions: [{ op: 'filled', field: 'criteres_acceptation', message: 'Écrivez les critères d’acceptation avant de déclarer l’élément prêt.' }] },
        { from: ['prete'], to: 'a_affiner', label: 'Revoir' },
        { from: ['prete'], to: 'en_cours', label: 'Commencer' },
        { from: ['en_cours'], to: 'prete', label: 'Remettre dans le carnet' },
        { from: ['en_cours'], to: 'fournie', label: 'Accepter' },
        { from: ['a_affiner', 'prete', 'en_cours'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
        { from: ['fournie', 'abandonnee'], to: 'a_affiner', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'periode',
      label: 'Suivi des itérations et des cycles',
      initial: 'planifiee',
      states: [
        { key: 'planifiee', label: 'Planifiée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'revue_faite', label: 'Démonstration faite', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['planifiee'], to: 'en_cours', label: 'Démarrer', conditions: [{ op: 'filled', field: 'objectif', message: 'Fixez l’objectif avant de démarrer.' }] },
        { from: ['en_cours'], to: 'revue_faite', label: 'Clore après la démonstration', conditions: [{ op: 'filled', field: 'bilan', message: 'Écrivez le bilan de la démonstration.' }] },
        { from: ['planifiee', 'en_cours'], to: 'annulee', label: 'Annuler', commentRequired: true },
      ],
    },
    {
      key: 'dependance',
      label: 'Suivi des dépendances',
      initial: 'identifiee',
      states: [
        { key: 'identifiee', label: 'Identifiée', category: 'todo' },
        { key: 'en_discussion', label: 'En discussion', category: 'active' },
        { key: 'reglee', label: 'Réglée', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['identifiee'], to: 'en_discussion', label: 'Ouvrir la discussion' },
        { from: ['en_discussion'], to: 'reglee', label: 'Régler', conditions: [{ op: 'filled', field: 'accord', message: 'Écrivez ce qui a été convenu entre les équipes.' }] },
        { from: ['identifiee', 'en_discussion'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
        { from: ['reglee', 'abandonnee'], to: 'identifiee', label: 'Rouvrir', commentRequired: true },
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
    { key: 'coordination', label: 'Responsable de la coordination', description: 'Aide les équipes à se synchroniser et suit les dépendances. Information seulement.' },
    { key: 'produit', label: 'Responsable produit', description: 'Ordonne les fonctionnalités et accepte ce qui est livré. Information seulement.' },
    { key: 'equipes', label: 'Équipes', description: 'Réalisent les histoires et montrent leur résultat. Information seulement.' },
  ],
  phases: [
    {
      key: 'preparation',
      label: 'Préparation des équipes',
      description: 'Fixer l’objectif commun et la cadence que toutes les équipes suivront, et préparer les premières fonctionnalités.',
      deliverableTypes: ['document', 'fonctionnalite'],
      suggestedDurationDays: 10,
      ownerRole: 'coordination',
      points: [
        {
          id: 'cadence_fixee',
          label: 'Cadence commune fixée',
          level: 'required',
          derogable: true,
          deciderRole: 'produit',
          description: 'Toutes les équipes ont la même durée d’itération et le même rythme de cycle.',
          checks: [
            { kind: 'project', condition: { op: 'filled', field: 'duree_iteration' }, message: 'La durée d’une itération est fixée.' },
            { kind: 'project', condition: { op: 'filled', field: 'iterations_par_cycle' }, message: 'Le nombre d’itérations par cycle est fixé.' },
          ],
        },
      ],
      exit: {
        id: 'sortie_preparation',
        label: 'Équipes prêtes à démarrer',
        derogable: true,
        deciderRole: 'produit',
        checks: [
          { kind: 'project', condition: { op: 'filled', field: 'objectif' }, message: 'L’objectif commun est écrit.' },
          { kind: 'project', condition: { op: 'filled', field: 'responsable_coordination' }, message: 'Le responsable de la coordination est nommé.' },
          { kind: 'min_items', typeKeys: ['fonctionnalite'], scope: 'project', min: 1, condition: { op: 'in', field: 'category', values: ['todo', 'active', 'done'] }, message: 'Au moins une fonctionnalité est notée dans la liste.' },
        ],
      },
    },
    {
      key: 'cycles',
      label: 'Cycles de livraison',
      description: 'Enchaîner les cycles : planification commune, itérations dans chaque équipe, suivi des dépendances, démonstration commune.',
      deliverableTypes: ['cycle', 'iteration', 'histoire', 'dependance', 'tache', 'document'],
      ownerRole: 'equipes',
      points: [
        {
          id: 'plan_commun_accepte',
          label: 'Plan commun du cycle accepté',
          level: 'required',
          derogable: true,
          deciderRole: 'produit',
          description: 'Les équipes ont présenté leur plan et les dépendances connues sont notées.',
          checks: [{ kind: 'min_items', typeKeys: ['cycle'], scope: 'project', min: 1, condition: { op: 'in', field: 'category', values: ['active', 'done'] }, message: 'Au moins un cycle est en cours ou a eu sa démonstration.' }],
        },
        {
          id: 'dependances_suivies',
          label: 'Dépendances entre équipes suivies',
          level: 'info',
          checks: [{ kind: 'all_items', typeKeys: ['dependance'], scope: 'project', condition: closed, message: 'Chaque dépendance est réglée ou abandonnée.' }],
        },
        {
          id: 'demonstration_commune_faite',
          label: 'Démonstration commune faite',
          level: 'required',
          derogable: true,
          deciderRole: 'produit',
          description: 'Toutes les équipes ont montré ensemble ce qui fonctionne.',
          checks: [{ kind: 'min_items', typeKeys: ['cycle'], scope: 'project', min: 1, condition: done, message: 'Au moins un cycle a eu sa démonstration commune.' }],
        },
      ],
      exit: {
        id: 'sortie_cycles',
        label: 'Livraisons des cycles faites',
        derogable: true,
        deciderRole: 'produit',
        checks: [
          { kind: 'all_items', typeKeys: ['cycle'], scope: 'project', condition: closed, message: 'Aucun cycle ne reste en cours ou planifié.' },
          { kind: 'all_items', typeKeys: ['iteration'], scope: 'project', condition: closed, message: 'Aucune itération ne reste en cours ou planifiée.' },
        ],
      },
    },
    {
      key: 'bilan',
      label: 'Bilan et clôture',
      description: 'Faire le bilan avec toutes les équipes, remettre ce qui doit l’être et décider de la suite.',
      deliverableTypes: ['document', 'enseignement'],
      suggestedDurationDays: 10,
      ownerRole: 'coordination',
      exit: {
        id: 'sortie_bilan',
        label: 'Bilan fait',
        deciderRole: 'produit',
        checks: [],
      },
    },
  ],
  closure: {
    id: 'cloture_projet',
    derogable: true,
    deciderRole: 'produit',
    checks: [
      { kind: 'all_items', typeKeys: ['tache'], scope: 'project', condition: closed, message: 'Aucune tâche ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['dependance'], scope: 'project', condition: closed, message: 'Aucune dépendance entre équipes ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
    ],
  },
  deliverables: [
    { id: 'objectifs_communs', label: 'Objectifs communs des équipes', description: 'Ce que toutes les équipes veulent obtenir ensemble, et à quoi on le reconnaîtra.', phase: 'preparation', typeKey: 'document', obligation: 'required' },
    { id: 'plan_commun', label: 'Plan commun du cycle', description: 'Ce que chaque équipe vise pour le cycle, et les dépendances connues.', phase: 'cycles', point: 'plan_commun_accepte', typeKey: 'document', obligation: 'required' },
    { id: 'carte_dependances', label: 'Carte des dépendances entre équipes', description: 'Qui attend quoi de qui, et pour quand.', phase: 'cycles', typeKey: 'document', obligation: 'optional' },
    { id: 'bilan_cycle', label: 'Bilan du cycle', description: 'Ce qui a été livré, ce qui ne l’a pas été et ce que l’on change au prochain cycle.', phase: 'cycles', typeKey: 'document', obligation: 'required' },
    { id: 'bilan_projet', label: 'Bilan du projet', description: 'Ce que le projet a livré, ce que les équipes retiennent, ce qui reste à faire.', phase: 'bilan', typeKey: 'document', obligation: 'required' },
  ],
  expectedMeetings: [
    { id: 'planification_commune', label: 'Planification commune', objective: 'Toutes les équipes présentent leur plan du cycle et notent leurs dépendances.', meetingType: 'planification_commune', phase: 'cycles', point: 'plan_commun_accepte', roles: ['coordination', 'produit', 'equipes'], obligation: 'required' },
    { id: 'synchronisation', label: 'Synchronisation des équipes', objective: 'Faire le point entre équipes sur l’avancement et les dépendances.', meetingType: 'synchronisation', phase: 'cycles', point: 'dependances_suivies', roles: ['coordination', 'equipes'], obligation: 'optional' },
    { id: 'planification_iteration', label: 'Planification d’itération', objective: 'Une équipe choisit ce qui entre dans son itération.', meetingType: 'planification_iteration', phase: 'cycles', roles: ['equipes'], obligation: 'optional' },
    { id: 'demonstration_commune', label: 'Démonstration commune', objective: 'Toutes les équipes montrent ensemble ce qui fonctionne.', meetingType: 'demonstration_commune', phase: 'cycles', point: 'demonstration_commune_faite', roles: ['coordination', 'produit', 'equipes'], obligation: 'required' },
    { id: 'atelier_amelioration', label: 'Atelier d’amélioration', objective: 'Décider ensemble de ce que l’on change au prochain cycle.', meetingType: 'amelioration', phase: 'cycles', roles: ['coordination', 'equipes'], obligation: 'optional' },
  ],
  conditionalRules: [
    {
      id: 'dependances_si_criticite',
      label: 'Carte des dépendances demandée si la criticité est moyenne ou plus',
      when: { op: 'at_least', field: 'criticite', value: 'moyenne' },
      then: [{ do: 'require', target: { kind: 'deliverable', id: 'carte_dependances' } }],
    },
  ],
  views: [
    { key: 'carnet', label: 'Fonctionnalités', kind: 'list', typeKeys: ['fonctionnalite'], columns: ['ref', 'title', 'state', 'valeur', 'estimation', 'equipes', 'cycle'] },
    { key: 'histoires', label: 'Histoires d’équipe', kind: 'list', typeKeys: ['histoire'], columns: ['ref', 'title', 'state', 'equipe', 'estimation', 'fonctionnalite', 'iteration'] },
    { key: 'tableau_carnet', label: 'Tableau des fonctionnalités et histoires', kind: 'kanban', typeKeys: ['fonctionnalite', 'histoire'] },
    { key: 'tableau_dependances', label: 'Tableau des dépendances', kind: 'kanban', typeKeys: ['dependance'] },
    { key: 'tableau_taches', label: 'Tableau des tâches', kind: 'kanban', typeKeys: ['tache'] },
    { key: 'iterations', label: 'Itérations', kind: 'list', typeKeys: ['iteration'], columns: ['ref', 'title', 'state', 'equipe', 'debut', 'fin', 'objectif'] },
    { key: 'cycles', label: 'Cycles de planification', kind: 'list', typeKeys: ['cycle'], columns: ['ref', 'title', 'state', 'debut', 'fin', 'objectif'] },
    { key: 'dependances', label: 'Dépendances entre équipes', kind: 'list', typeKeys: ['dependance'], columns: ['ref', 'title', 'state', 'equipe_demandeuse', 'equipe_fournisseuse', 'echeance'] },
    { key: 'taches', label: 'Tâches', kind: 'list', typeKeys: ['tache'], columns: ['ref', 'title', 'state', 'responsable', 'histoire', 'echeance', 'charge'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['cycle', 'iteration', 'tache'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['cycle', 'iteration', 'dependance', 'tache', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'view', view: 'cycles', label: 'Cycle en cours', categories: ['active'], limit: 3 },
      { kind: 'view', view: 'dependances', label: 'Dépendances ouvertes', categories: ['todo', 'active'] },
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
          key: 'planification_commune',
          label: 'Planification commune',
          description: 'Exemple : toutes les équipes présentent leur plan du cycle. À adapter librement.',
          agenda: ['Objectifs du cycle', 'Plan de chaque équipe', 'Dépendances', 'Risques'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'plans', kind: 'facts', title: 'Plans des équipes' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'synchronisation',
          label: 'Synchronisation des équipes',
          description: 'Exemple : faire le point entre équipes, court et régulier. À adapter librement.',
          agenda: ['Avancement de chaque équipe', 'Dépendances', 'Blocages'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'faits', kind: 'facts', title: 'Constats' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'planification_iteration',
          label: 'Planification d’itération',
          description: 'Exemple : une équipe choisit ce qui entre dans son itération. À adapter librement.',
          agenda: ['Objectif', 'Histoires retenues', 'Tâches'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'objectif', kind: 'facts', title: 'Objectif et histoires' },
            { key: 'valide', kind: 'validated', title: 'Tâches et décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'demonstration_commune',
          label: 'Démonstration commune',
          description: 'Exemple : toutes les équipes montrent ensemble le résultat du cycle. À adapter librement.',
          agenda: ['Démonstration', 'Retours', 'Prochain cycle'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'retours', kind: 'facts', title: 'Retours' },
            { key: 'valide', kind: 'validated', title: 'Décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'amelioration',
          label: 'Atelier d’amélioration',
          description: 'Exemple : décider ensemble de ce que l’on change au prochain cycle. À adapter librement.',
          agenda: ['Ce qui a bien marché', 'Ce qui peut s’améliorer', 'Améliorations retenues'],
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
        { key: 'objectifs', typeKey: 'document', title: 'Écrire les objectifs communs des équipes', phase: 'preparation', fields: { nature: 'objectifs' } },
        { key: 'premiere_fonctionnalite', typeKey: 'fonctionnalite', title: 'Première fonctionnalité (à réécrire)', phase: 'preparation', fields: { description: 'Service rendu aux utilisateurs.' }, checked: false },
        { key: 'plan_commun', typeKey: 'document', title: 'Écrire le plan commun du premier cycle', phase: 'cycles', fields: { nature: 'plan_commun' } },
        { key: 'premier_cycle', typeKey: 'cycle', title: 'Premier cycle', phase: 'cycles' },
        { key: 'planification', typeKey: 'reunion', title: 'Planification commune du premier cycle', meetingType: 'planification_commune' },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
  },
};
