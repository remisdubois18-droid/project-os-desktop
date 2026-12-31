/**
 * Méthode prête à l'emploi « Kanban : flux continu », version 2.7.0 — FIGÉE une fois livrée (empreinte épinglée).
 * Recopiée de la 2.6.0 (`flux-2.6.0.ts`, restée intacte) à `version` près et à ceci (audit du 2026-12-31, D-1497) : une carte garde le jour où
 * elle commence (« Commencée le ») et celui où elle se termine (« Fin »), posés par le changement de statut ; la durée de traversée les suit, à
 * défaut du premier le début prévu ; la fin se compare au jour où la carte a commencé, plus au début prévu, seulement signalé ; la limite de
 * travail en cours de la fiche du projet est celle de la colonne « En cours ».
 * Tous les changements de statut restent possibles. Aucun type, état ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.6.0 :
 *   Méthode prête à l'emploi « Kanban : flux continu », version 2.6.0 — FIGÉE une fois livrée (empreinte épinglée).
 *   Recopiée de la 2.5.0 (`flux-2.5.0.ts`, restée intacte) à `version` près et à ceci : l'échéance d'une carte ne peut pas précéder son début,
 *   comme sa fin (audit du 2026-12-30, D-1231).
 *   Aucun type, état ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.5.0 :
 *     Méthode prête à l'emploi « Kanban : flux continu », version 2.5.0 — FIGÉE une fois livrée (empreinte épinglée).
 *     Recopiée de la 2.4.0 (`flux-2.4.0.ts`, restée intacte) à `version` près et au registre des enseignements (D-804, D-811) :
 *     le type « Enseignement », ses statuts, sa vue, et sa place dans la dernière étape.
 *     Aucun type, état, vue ni champ ne change ni ne disparaît : passage sans perte. En-tête de la 2.4.0 :
 *       Méthode prête à l'emploi « Kanban : flux continu », version 2.4.0 — FIGÉE une fois livrée (empreinte épinglée).
 *       Recopiée de la 2.3.0 (`flux-2.3.0.ts`, restée intacte) à `version` près et à quinze champs du type « Document » (choix du
 *       propriétaire du 2026-12-23, suite de STU-08) : ceux de la Méthode simple 1.14.0 et de la Méthode par phases 1.12.0, tous facultatifs,
 *       rangés dans deux sections repliées. Ils portent les rubriques des modèles fournis « Procès-verbal de mise en production » et
 *       « Dossier d’exploitation ». Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 *       Non ajoutés, car la fiche du projet les porte déjà (deux données de même nom ne se relieraient plus seules) :
 *       `service`.
 *       En-tête de la 2.3.0 :
 *         Méthode prête à l'emploi « Kanban : flux continu », version 2.3.0 — FIGÉE une fois livrée (empreinte épinglée).
 *         Recopiée de la 2.2.0 (`flux-2.2.0.ts`, restée intacte) à `version` près et à trois ajouts (décision D-294 du propriétaire,
 *         suite de D-293 Q27 ; mandat D-288, tranche CH-RD-M) : un type « Réserve » (`reserve`, préfixe RS, champ de description seul,
 *         sans trait), son jeu de statuts libres `reserve` (Ouverte, Bloquante, Levée ; aucune transition) et le bloc
 *         `modules.quality = { reserves: { typeKey: 'reserve' } }`. Ainsi « Suivre ces réserves… » s'ouvre sans passer par le Studio.
 *         Rien d'autre : ni vue, ni point, ni contrôle de clôture ; la personne et l'échéance sont portées par l'action qui lève la réserve.
 *         En-tête de la 2.2.0 :
 *           Méthode prête à l'emploi « Kanban : flux continu », version 2.2.0 — FIGÉE une fois livrée (empreinte épinglée).
 *           Recopiée de la 2.1.0 (`flux-2.1.0.ts`, restée intacte) à `version` et cinq textes du budget près (D-271 ; chantier
 *           METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) : « Montant engagé » → « Montant commandé », « Montant réalisé » → « Montant payé »,
 *           « engagée puis réalisée » → « commandée puis payée » (description du type), « le montant engagé » → « le montant commandé » et
 *           « le montant réalisé » → « le montant payé » (messages des conditions de « Commander » et « Payer »). Aucune clé changée
 *           (`montant_engage`, `montant_realise`, conditions, bloc `modules.finance`). En-tête de la 2.1.0 :
 *             Méthode prête à l'emploi « Kanban : flux continu », version 2.1.0 — FIGÉE une fois livrée (empreinte épinglée).
 *             Recopiée de la 2.0.0 (`flux-2.0.0.ts`, restée intacte) à deux champs près : `version` et le libellé de la vue `documents`,
 *             « Registre des documents » au lieu de « Documents » (D-264, D-265 ; chantier METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS), pour ne plus
 *             montrer deux onglets « Documents » (la vue et le module). Clé de la vue inchangée. En-tête de la 2.0.0 :
 *               Méthode prête à l'emploi « Kanban : flux continu », version 2.0.0 — FIGÉE une fois livrée (empreinte épinglée).
 *               Nouvelle version à côté de la 1.0.0, restée intacte (SM-32). Vocabulaire d'usage courant, aucune édition de référence consultée.
 *               Format 2 là où il sert : documents attendus, cadences en réunions attendues pour information. Valeurs d'exemple, modifiables.
 */
import type { Condition, MethodDefinition, TransitionDef, TransitionEffect } from '../../contracts/method';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from '../builtin/enseignements-d804';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };
const EX = 'Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.';

/** Statuts d'une carte, dans l'ordre du tableau : pas commencée, commencée. */
const WAITING = ['a_faire', 'prete'];
const STARTED = ['en_cours', 'bloquee', 'en_verification'];
const FINISH: TransitionEffect = { field: 'fin', to: 'today', onlyIfEmpty: true };
const REOPEN: TransitionEffect = { field: 'fin', to: 'clear' };
const START: TransitionEffect = { field: 'commence_le', to: 'today', onlyIfEmpty: true };

/** Une carte va de chaque statut à chaque autre. D'une étape commencée à l'autre, rien n'est écrit : elle avait déjà commencé. */
const goTo = (to: string, label: string): TransitionDef[] => {
  const started = STARTED.includes(to);
  // Une carte qui commence n'est pas finie : une « Fin » restée d'une réouverture en 2.6.0, ou notée d'avance, s'efface.
  const start = started ? [START, REOPEN] : [];
  const rest = [...WAITING, ...STARTED, 'abandonnee'].filter((s) => s !== to);
  const writes = rest.filter((s) => started && !STARTED.includes(s));
  const plain = rest.filter((s) => !writes.includes(s));
  if (to === 'terminee') return [{ from: rest, to, label, set: [FINISH] }];
  return [
    ...(writes.length ? [{ from: writes, to, label, set: start }] : []),
    { from: plain, to, label },
    { from: ['terminee'], to, label, set: started ? start : [REOPEN] },
  ];
};

export const flux_2_7_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 2,
  key: 'pret.flux',
  version: '2.7.0',
  name: 'Kanban : flux continu',
  description:
    'Méthode inspirée des pratiques Kanban ; aucune édition de référence n’a été consultée ; aucun texte n’est repris. ' +
    'Le travail circule dans des colonnes visibles ; l’équipe limite le travail en cours, mesure la durée de traversée et améliore le flux pas à pas, sans itérations fixes. ' +
    'Le logiciel ne bloque pas une colonne pleine : la limite d’en-cours se lit sur le tableau et se discute en revue du flux. Les réunions de cadence sont attendues à titre d’information. ' +
    EX,
  projectFields: [
    { key: 'service', label: 'Service rendu', type: 'longtext', description: 'Ce que le flux livre et à qui. Exemple : « traitement des demandes d’évolution du site ».' },
    { key: 'responsable_flux', label: 'Responsable du flux', type: 'person' },
    { key: 'limite_en_cours', label: 'Limite de travail en cours (cartes)', type: 'number', min: 1, description: 'Nombre maximal de cartes « En cours » visé par l’équipe, fixé à la mise en place. Le tableau l’affiche en tête de cette colonne et prévient quand elle est dépassée. Exemple : 5. ' + EX },
    { key: 'enveloppe_budgetaire', label: 'Enveloppe budgétaire', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
  ],
  objectTypes: [
    {
      key: 'carte',
      label: 'Carte',
      pluralLabel: 'Cartes',
      refPrefix: 'K',
      titleLabel: 'Travail demandé',
      description: 'Unité de travail qui traverse le tableau. ' + EX,
      traits: ['action'],
      workflow: 'carte',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        {
          key: 'classe_service',
          label: 'Classe de service',
          type: 'enum',
          defaultValue: 'standard',
          description: 'Façon de traiter la carte. Exemple : « Urgente » passe avant les autres. ' + EX,
          options: [
            { key: 'urgente', label: 'Urgente' },
            { key: 'date_fixe', label: 'À date fixe' },
            { key: 'standard', label: 'Standard' },
            { key: 'fond', label: 'De fond' },
          ],
        },
        { key: 'debut', label: 'Début', type: 'date', description: 'Jour où le travail doit commencer.' },
        { key: 'echeance', label: 'Échéance', type: 'date', description: 'Date à tenir, surtout pour la classe « À date fixe ».' },
        { key: 'commence_le', label: 'Commencée le', type: 'date', description: 'Remplie d’elle-même quand le travail commence. À corriger s’il a commencé un autre jour.' },
        { key: 'fin', label: 'Fin', type: 'date', description: 'Date où la carte est réellement terminée, remplie d’elle-même au statut « Terminée ». À corriger si besoin.' },
        {
          key: 'duree_traversee',
          label: 'Durée de traversée (jours)',
          type: 'number',
          description: 'Calculée : jours entre le jour où la carte a commencé et sa fin. Si ce jour n’est pas noté, depuis son début.',
          formula: {
            op: 'if',
            condition: { op: 'all', conditions: [{ op: 'not', condition: { op: 'filled', field: 'commence_le' } }, { op: 'gte', field: 'fin', otherField: 'debut' }] },
            then: { op: 'days_between', from: { field: 'debut' }, to: { field: 'fin' } },
            else: { op: 'days_between', from: { field: 'commence_le' }, to: { field: 'fin' } },
          },
        },
        { key: 'charge', label: 'Charge (j)', type: 'number', min: 0 },
      ],
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', priority: 'classe_service', description: 'description' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin ne peut pas précéder le jour où la carte a commencé.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'commence_le' } },
              { op: 'not', condition: { op: 'filled', field: 'fin' } },
              { op: 'gte', field: 'fin', otherField: 'commence_le' },
            ],
          },
        },
        {
          key: 'fin_apres_debut_prevu',
          severity: 'warning',
          message: 'La fin précède le début prévu. Vérifiez les dates, ou notez le jour où la carte a commencé.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'filled', field: 'commence_le' },
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'fin' } },
              { op: 'gte', field: 'fin', otherField: 'debut' },
            ],
          },
        },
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
      key: 'amelioration',
      label: 'Amélioration du flux',
      pluralLabel: 'Améliorations du flux',
      refPrefix: 'AM',
      description: 'Changement de la façon de travailler, décidé en revue du flux et suivi jusqu’à son effet.',
      traits: [],
      workflow: 'amelioration',
      fields: [
        { key: 'constat', label: 'Constat', type: 'longtext' },
        { key: 'changement', label: 'Changement essayé', type: 'longtext' },
        { key: 'effet', label: 'Effet observé', type: 'longtext' },
      ],
      roles: { description: 'constat' },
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
            { key: 'politique_flux', label: 'Règles du flux' },
            { key: 'accord_service', label: 'Accord de service' },
            { key: 'bilan_flux', label: 'Bilan du flux' },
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
            description: 'À remplir seulement pour ce dossier. Le service remis vient de la fiche du projet.',
            fields: ['date_mise_en_service', 'responsable_service', 'contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise'],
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
      key: 'carte',
      label: 'Colonnes du tableau',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'prete', label: 'Prête', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active', limitField: 'limite_en_cours' },
        { key: 'bloquee', label: 'Bloquée', category: 'active', color: '#b45309', blocked: true },
        { key: 'en_verification', label: 'En vérification', category: 'active' },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        ...goTo('a_faire', 'À faire'),
        ...goTo('prete', 'Prête'),
        ...goTo('en_cours', 'En cours'),
        ...goTo('bloquee', 'Bloquée'),
        ...goTo('en_verification', 'En vérification'),
        ...goTo('terminee', 'Terminée'),
        ...goTo('abandonnee', 'Abandonnée'),
      ],
    },
    {
      key: 'amelioration',
      label: 'Suivi des améliorations',
      initial: 'proposee',
      states: [
        { key: 'proposee', label: 'Proposée', category: 'todo' },
        { key: 'en_essai', label: 'En essai', category: 'active' },
        { key: 'adoptee', label: 'Adoptée', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['proposee'], to: 'en_essai', label: 'Essayer', conditions: [{ op: 'filled', field: 'changement', message: 'Décrivez le changement essayé.' }] },
        { from: ['en_essai'], to: 'adoptee', label: 'Adopter', conditions: [{ op: 'filled', field: 'effet', message: 'Décrivez l’effet observé avant d’adopter.' }] },
        { from: ['proposee', 'en_essai'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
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
    { key: 'responsable_flux', label: 'Responsable du flux', description: 'Veille au flux et anime la revue du flux. Information seulement.' },
    { key: 'demandeur', label: 'Représentant des demandeurs', description: 'Ordonne les demandes à faire entrer dans le flux. Information seulement.' },
  ],
  phases: [
    {
      key: 'mise_en_place',
      label: 'Mise en place',
      description: 'Rendre le travail visible : colonnes, classes de service, limite de travail en cours, règles du flux.',
      deliverableTypes: ['document', 'carte'],
      suggestedDurationDays: 10,
      ownerRole: 'responsable_flux',
      points: [
        { id: 'pt_accord', label: 'Accord de service convenu', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'accord_service' }] }, message: 'Un accord de service est validé.' }] },
      ],
      exit: {
        id: 'sortie_mise_en_place',
        label: 'Flux en service',
        derogable: true,
        deciderRole: 'demandeur',
        checks: [
          { kind: 'project', condition: { op: 'filled', field: 'limite_en_cours' }, message: 'La limite de travail en cours est fixée.' },
        ],
      },
    },
    {
      key: 'fonctionnement',
      label: 'Fonctionnement',
      description: 'Faire circuler les cartes, mesurer la durée de traversée, améliorer le flux à chaque revue.',
      deliverableTypes: ['carte', 'amelioration', 'enseignement'],
      ownerRole: 'responsable_flux',
      points: [
        { id: 'pt_cadences', label: 'Cadences tenues', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['reunion'], scope: 'project', min: 1, condition: done, message: 'Au moins une réunion de cadence est tenue.' }] },
        { id: 'pt_bilan', label: 'Bilan du flux écrit', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['document'], scope: 'project', min: 1, condition: { op: 'all', conditions: [done, { op: 'eq', field: 'nature', value: 'bilan_flux' }] }, message: 'Un bilan du flux est validé.' }] },
      ],
      exit: {
        id: 'sortie_fonctionnement',
        label: 'Arrêt du flux',
        derogable: true,
        deciderRole: 'demandeur',
        checks: [
          { kind: 'min_items', typeKeys: ['carte'], scope: 'project', min: 1, condition: done, message: 'Au moins une carte a traversé le flux.' },
          { kind: 'all_items', typeKeys: ['carte'], scope: 'project', condition: closed, message: 'Aucune carte ne reste sur le tableau.' },
        ],
      },
    },
  ],
  closure: {
    derogable: true,
    deciderRole: 'demandeur',
    checks: [
      { kind: 'all_items', typeKeys: ['amelioration'], scope: 'project', condition: { op: 'neq', field: 'state', value: 'en_essai' }, message: 'Aucune amélioration ne reste en essai.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
    ],
  },
  deliverables: [
    { id: 'doc_politique_flux', label: 'Règles du flux', description: 'Colonnes, sens du travail terminé, limite de travail en cours, ordre de traitement.', phase: 'mise_en_place', point: 'sortie_mise_en_place', typeKey: 'document', obligation: 'required' },
    { id: 'doc_accord_service', label: 'Accord de service', phase: 'mise_en_place', point: 'pt_accord', typeKey: 'document', obligation: 'optional' },
    { id: 'doc_bilan_flux', label: 'Bilan du flux', phase: 'fonctionnement', point: 'pt_bilan', typeKey: 'document', obligation: 'optional' },
  ],
  expectedMeetings: [
    { id: 'reu_reapprovisionnement', label: 'Réapprovisionnement', objective: 'Choisir les demandes qui entrent dans le flux.', meetingType: 'reapprovisionnement', phase: 'fonctionnement', point: 'pt_cadences', roles: ['demandeur', 'responsable_flux'], obligation: 'optional' },
    { id: 'reu_point_quotidien', label: 'Point quotidien', objective: 'Regarder le tableau et les blocages.', meetingType: 'point_quotidien', phase: 'fonctionnement', point: 'pt_cadences', roles: ['responsable_flux'], obligation: 'optional' },
    { id: 'reu_revue_flux', label: 'Revue du flux', objective: 'Mesurer la durée de traversée et décider des améliorations.', meetingType: 'revue_flux', phase: 'fonctionnement', point: 'pt_cadences', roles: ['responsable_flux', 'demandeur'], obligation: 'optional' },
  ],
  views: [
    { key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys: ['carte'] },
    { key: 'cartes', label: 'Cartes', kind: 'list', typeKeys: ['carte'], columns: ['ref', 'title', 'state', 'classe_service', 'responsable', 'echeance', 'duree_traversee'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['carte'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['carte', 'reunion'] },
    { key: 'ameliorations', label: 'Améliorations du flux', kind: 'list', typeKeys: ['amelioration'], columns: ['ref', 'title', 'state', 'changement', 'effet'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    { key: 'documents', label: 'Registre des documents', kind: 'list', typeKeys: ['document'], columns: ['ref', 'title', 'state', 'nature', 'redacteur', 'echeance'] },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    ENSEIGNEMENT_VIEW,
  ],
  dashboard: {
    cards: [
      { kind: 'builtin', key: 'avancement' },
      { kind: 'view', view: 'cartes', label: 'Cartes en cours', categories: ['active'], limit: 10 },
      { kind: 'builtin', key: 'blocages' },
      { kind: 'builtin', key: 'retards' },
      { kind: 'view', view: 'ameliorations', label: 'Améliorations en essai', categories: ['active'] },
      { kind: 'module', key: 'risks' },
      { kind: 'module', key: 'finance' },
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
      workload: { types: [{ typeKey: 'carte', loadField: 'charge' }], period: 'week', unit: 'j' },
    },
    meetings: {
      meetingTypes: [
        {
          key: 'reapprovisionnement',
          label: 'Réapprovisionnement',
          description: 'Exemple : choisir les prochaines cartes à faire entrer dans le flux. À adapter librement.',
          agenda: ['Place disponible dans le flux', 'Demandes à faire entrer', 'Classes de service'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'demandes', kind: 'facts', title: 'Demandes examinées' },
            { key: 'valide', kind: 'validated', title: 'Cartes et décisions validées' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'point_quotidien',
          label: 'Point quotidien',
          description: 'Exemple : parcourir le tableau de droite à gauche et lever les blocages. À adapter librement.',
          agenda: ['Cartes bloquées', 'Cartes proches de la fin', 'Travail en cours'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'echanges', kind: 'facts', title: 'Échanges' },
            { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
          ],
        },
        {
          key: 'revue_flux',
          label: 'Revue du flux',
          description: 'Exemple : examiner les durées de traversée, les blocages et choisir une amélioration. À adapter librement.',
          agenda: ['Durées de traversée', 'Blocages récurrents', 'Amélioration à essayer'],
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'mesures', kind: 'facts', title: 'Mesures et constats' },
            { key: 'valide', kind: 'validated', title: 'Améliorations retenues' },
            { key: 'a_clarifier', kind: 'uncertain', title: 'Points à clarifier' },
          ],
        },
      ],
    },
    starter: {
      items: [
        { key: 'regles_flux', typeKey: 'document', title: 'Écrire les règles du flux', phase: 'mise_en_place', fields: { nature: 'politique_flux', description: 'Colonnes, classes de service, limite de travail en cours, critères de fin.' } },
        { key: 'accord_service', typeKey: 'document', title: 'Convenir de l’accord de service avec les demandeurs', phase: 'mise_en_place', fields: { nature: 'accord_service' }, checked: false },
        { key: 'premiere_carte', typeKey: 'carte', title: 'Première carte (à réécrire)', checked: false },
        { key: 'reapprovisionnement', typeKey: 'reunion', title: 'Premier réapprovisionnement', meetingType: 'reapprovisionnement' },
      ],
    },
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
  },
};
