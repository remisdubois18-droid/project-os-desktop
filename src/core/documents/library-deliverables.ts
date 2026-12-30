/**
 * Modèles de livrables de la bibliothèque générique (BAO-13, étape 1) — données pures.
 *
 * Quatre modèles neutres, sans appartenance, sans nom d'organisation : note de cadrage, fiche projet, procès-verbal de
 * recette, bilan de projet. Ils n'emploient que les blocs et les sources de données existants. Le besoin, le contexte et
 * les objectifs sont des sections de la note de cadrage (aucun modèle autonome « besoin »). Les clés, les versions et les
 * emplacements sont un contrat : une évolution passe par une nouvelle version, jamais par un changement de clé.
 *
 * Emplacements du procès-verbal (contrat avec la recette) : `decision`, `reserves`, `signataires`, `date_decision` sont
 * saisis par une personne ; sans correspondance, la génération les signale comme valeurs absentes, jamais préremplis.
 *
 * Version 2 : liste `reserves_campagne` (`ref`, `titre`, `statut`) ; les autres emplacements gardent leur nom et leur sens.
 * Version 3 (D-1312) : liste `anomalies_campagne` (mêmes colonnes), à part des vérifications.
 *
 * Bilan, version 2 (BAO-13 étape 2, D-274) : liste `etapes` (étapes du projet : `etape`, `statut`, `jalon`, `fin_prevue`,
 * `validee_le`), étape en cours (`etape_actuelle`) et son jalon (`jalon_a_franchir`), nombres d'éléments (`en_retard`,
 * `termines`, `ouverts`) et totaux du budget (`totaux_du_budget`, un paragraphe seul : vide quand le compte qui génère ne lit
 * pas tout le budget, sans intitulé de section). Les copies déjà ajoutées gardent la version 1.
 *
 * Mandat D-288, tranche Doc-B1 (L2.3-b, L2.3-c) : deux modèles neutres ajoutés après les quatre premiers, en version 1.
 * - `generique.releve_decisions` : liste `decisions` (`ref`, `titre`, `decideur`, `date_decision`, `statut`), prévue pour
 *   toutes les décisions du projet (liste reliée au type des décisions, filtre « tous » : choix de la session, à confirmer).
 * - `generique.pv_mep` : procès-verbal de mise en production calqué sur le procès-verbal de recette. Mêmes emplacements
 *   saisis par une personne (`decision` go/no-go, `date_decision`, `signataires`), jamais préremplis ; liste
 *   `mises_en_production` (`ref`, `titre`, `changement`, `debut`, `fin`, `statut`), fenêtre, retour arrière prévu, réserves
 *   (texte `reserves` et liste `reserves_suivies`), visas.
 *
 * Mandat D-288, tranche Doc-B2 (L2.3-a, L2.3-l) : « Créer ce livrable » depuis l'onglet Documents du projet
 * (`PROJECT_DELIVERABLES`, `proposeDeliverableBindings`). Aucune correspondance figée vers une méthode : les liens proposés
 * viennent de la **liaison par le nom déjà en place** (`autoBind`, `auto-bindings.ts`), appliquée aux valeurs simples, puis
 * au type d'une liste (nom de la liste = libellé pluriel du type) et à ses colonnes (nom de la colonne = clé ou libellé de
 * l'attribut ou du champ). Ce qui ne se relie pas seul reste à relier : aucun lien deviné, aucune valeur inventée.
 *
 * Mandat D-288, tranche Doc-B3 (L2.3-a, L2.3-l) : **repli « à rédiger dans le document »** dans la proposition, pour un
 * emplacement **sans aucune donnée de même nom** dans la méthode : valeur simple reliée à `redaction.texte` (toujours absente,
 * marqueur visible à compléter), liste reliée au tableau à remplir `@a_remplir` (aucune ligne). Une donnée de même nom
 * qu'on ne peut pas employer (plusieurs données de ce nom, saisie réservée à une personne hors du document, liste dont une
 * colonne ne se relie pas) n'est jamais remplacée par le repli : l'emplacement reste à relier. Catalogue des modèles inchangé.
 *
 * Mandat D-288, tranche suites-libelles (L2.3-c, suite de ch-rd-m) : la liste `reserves_suivies` du procès-verbal de mise en
 * production se relie au **type réserve suivie** de la méthode (`modules.quality.reserves.typeKey`, règle de `resolveQualityConfig`)
 * quand elle en a un (`LIST_ALIASES`), puis ses colonnes par le nom, comme toute liste. Choix réversible de la session, à
 * confirmer : alias de la liste existante, modèle inchangé (version 1) ; sans type réserve, tableau à remplir comme avant.
 * L'alias passe avant la liaison par le nom (une méthode qui aurait aussi un type « Réserves suivies » voit la liste reliée au type
 * réserve de son bloc qualité). Relance 1 (R2) : si une colonne ne se relie pas au type réserve, tableau à remplir, jamais un arrêt.
 *
 * Mandat D-288, tranche x-e (EXT-E3, étape x-e-run) : **dossier d'exploitation** (`generique.dossier_exploitation`, version 1),
 * modèle neutre ajouté à la fin, proposé par « Créer ce livrable » (`PROJECT_DELIVERABLES`, `HANDOVER_DELIVERABLE`). Il n'emploie
 * que les liaisons existantes : liaison par le nom (service, responsable du service, chef de projet, date de mise en service quand
 * la méthode les a), alias `reserves_suivies` (type réserve, D-294), repli « à rédiger » de Doc-B3 (contacts, exploitation,
 * sauvegardes, reprise, remise ; pièces à remettre en tableau à remplir). Relance 1 (réponse du propriétaire à Q-x-e-1, passage
 * P-1) : chaque réserve porte sur sa ligne l'action qui la lève, son responsable et son échéance (`RESERVE_ACTION_COLUMNS`) :
 * colonnes d'élément relié (`lien.<action>.…`, sources.ts) vers le type d'action que « Suivre ces réserves » emploie
 * (`followTypes`, règle unique) et ses rôles « responsable » et « échéance » (`COLUMN_ALIASES`). Le tableau séparé des actions en
 * cours de la première livraison est retiré. Méthode sans réserve suivie, ou colonne qui ne se relie pas : tableau à remplir.
 * L'accusé du support n'est pas un emplacement : c'est un visa reçu daté (D-301) inscrit sur la version remise (« Fiche et
 * statut », « Visas »).
 */
import type { Binding, ListColumnBinding, TemplateSlot } from '../contracts/api/documents';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { roleField } from '../domain/method-model';
import { resolveQualityConfig } from '../quality/config';
import { followTypes } from '../quality/reserve-follow';
import { autoBind } from './auto-bindings';
import type { LibraryTemplate } from './library';
import { lowerFirst } from './missing-marker';
import { FILL_LIST, isRedactionSource, itemColumnOptions, redactionLabel, relatedColumnOptions, RELATED_PREFIX, sourceCatalog } from './sources';

const ELEMENT_COLUMNS = [
  { header: 'Réf.', column: 'ref' },
  { header: 'Intitulé', column: 'titre' },
  { header: 'Responsable', column: 'responsable' },
  { header: 'Échéance', column: 'echeance' },
  { header: 'Statut', column: 'statut' },
];
const PHASE_COLUMNS = [
  { header: 'Étape', column: 'etape' },
  { header: 'Statut', column: 'statut' },
  { header: 'Jalon de sortie', column: 'jalon' },
  { header: 'Fin prévue', column: 'fin_prevue' },
  { header: 'Validée le', column: 'validee_le' },
];
const DECISION_COLUMNS = [
  { header: 'Réf.', column: 'ref' },
  { header: 'Intitulé', column: 'titre' },
  { header: 'Décideur', column: 'decideur' },
  { header: 'Date', column: 'date_decision' },
  { header: 'Statut', column: 'statut' },
];
const MEP_COLUMNS = [
  { header: 'Réf.', column: 'ref' },
  { header: 'Intitulé', column: 'titre' },
  { header: 'Changement', column: 'changement' },
  { header: 'Début', column: 'debut' },
  { header: 'Fin', column: 'fin' },
  { header: 'Statut', column: 'statut' },
];
/** Trois lignes de visa vides, à remplir à la main (procès-verbaux). */
const VISAS = [1, 2, 3].map(() => ({ kind: 'field' as const, label: 'Nom, fonction, date, visa', text: '' }));
const SHORT_COLUMNS = [
  { header: 'Réf.', column: 'ref' },
  { header: 'Intitulé', column: 'titre' },
  { header: 'Statut', column: 'statut' },
];
/** x-e, relance 1 : réserves du dossier d'exploitation, avec l'action reliée, son responsable et son échéance sur la ligne. */
const RESERVE_ACTION_COLUMNS = [
  ...SHORT_COLUMNS,
  { header: 'Action', column: 'action' },
  { header: 'Responsable', column: 'responsable' },
  { header: 'Échéance', column: 'echeance' },
];

export const DELIVERABLE_TEMPLATES: readonly LibraryTemplate[] = [
  {
    key: 'generique.note_cadrage',
    version: 1,
    name: 'Note de cadrage (modèle générique)',
    description: 'Cadrage d’un projet : contexte, besoin et objectifs, périmètre, parties prenantes, contraintes, risques initiaux, jalons, moyens, décisions attendues, critères de réussite.',
    blocks: [
      { kind: 'title', text: 'Note de cadrage — {{nom}}' },
      { kind: 'field', label: 'Code', text: '{{code}}' },
      { kind: 'field', label: 'Responsable', text: '{{chef_projet}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'heading', text: 'Contexte' },
      { kind: 'text', text: '{{contexte}}' },
      { kind: 'heading', text: 'Besoin et objectifs' },
      { kind: 'text', text: '{{besoin}}' },
      { kind: 'text', text: '{{objectifs}}' },
      { kind: 'heading', text: 'Périmètre' },
      { kind: 'field', label: 'Périmètre', text: '{{perimetre}}' },
      { kind: 'field', label: 'Exclus', text: '{{exclusions}}' },
      { kind: 'heading', text: 'Parties prenantes' },
      { kind: 'text', text: '{{parties_prenantes}}' },
      { kind: 'heading', text: 'Contraintes et hypothèses' },
      { kind: 'field', label: 'Contraintes', text: '{{contraintes}}' },
      { kind: 'field', label: 'Hypothèses', text: '{{hypotheses}}' },
      { kind: 'heading', text: 'Risques initiaux' },
      { kind: 'table', list: 'risques', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Jalons envisagés' },
      { kind: 'text', text: '{{jalons}}' },
      { kind: 'heading', text: 'Estimation des moyens' },
      { kind: 'field', label: 'Budget envisagé', text: '{{enveloppe_budgetaire}}' },
      { kind: 'text', text: '{{moyens}}' },
      { kind: 'heading', text: 'Organisation et décisions attendues' },
      { kind: 'field', label: 'Organisation', text: '{{organisation}}' },
      { kind: 'field', label: 'Décisions attendues', text: '{{decisions_attendues}}' },
      { kind: 'heading', text: 'Critères de réussite' },
      { kind: 'text', text: '{{criteres_reussite}}' },
    ],
  },
  {
    key: 'generique.fiche_projet',
    version: 1,
    name: 'Fiche projet (modèle générique)',
    description: 'Identité du projet, responsable, dates, objectifs, budget envisagé, étape en cours et prochaines actions.',
    blocks: [
      { kind: 'title', text: 'Fiche projet — {{nom}}' },
      { kind: 'field', label: 'Code', text: '{{code}}' },
      { kind: 'field', label: 'Méthode', text: '{{methode}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'heading', text: 'Identité' },
      { kind: 'text', text: '{{description_projet}}' },
      { kind: 'field', label: 'Responsable', text: '{{chef_projet}}' },
      { kind: 'heading', text: 'Dates' },
      { kind: 'field', label: 'Début', text: '{{date_debut}}' },
      { kind: 'field', label: 'Fin prévue', text: '{{date_fin}}' },
      { kind: 'heading', text: 'Objectifs' },
      { kind: 'text', text: '{{objectifs}}' },
      { kind: 'heading', text: 'Budget envisagé' },
      { kind: 'text', text: '{{enveloppe_budgetaire}}' },
      { kind: 'heading', text: 'Étape en cours' },
      { kind: 'text', text: '{{etape_en_cours}}' },
      { kind: 'heading', text: 'Prochaines actions' },
      { kind: 'table', list: 'actions', columns: ELEMENT_COLUMNS },
    ],
  },
  {
    key: 'generique.pv_recette',
    version: 3,
    name: 'Procès-verbal de recette (modèle générique)',
    description: 'Procès-verbal : objet et version recettée, période, participants, vérifications, anomalies, réserves, décision à compléter par une personne, visas.',
    blocks: [
      { kind: 'title', text: 'Procès-verbal de recette — {{nom}}' },
      { kind: 'field', label: 'Objet', text: '{{objet}}' },
      { kind: 'field', label: 'Version recettée', text: '{{version_recettee}}' },
      { kind: 'field', label: 'Période', text: '{{periode}}' },
      { kind: 'field', label: 'Participants', text: '{{participants}}' },
      { kind: 'heading', text: 'Vérifications' },
      { kind: 'table', list: 'verifications', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Anomalies' },
      { kind: 'table', list: 'anomalies_campagne', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Réserves' },
      { kind: 'text', text: '{{reserves}}' },
      { kind: 'table', list: 'reserves_campagne', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Décision' },
      { kind: 'text', text: 'À compléter par une personne habilitée. Formulations possibles : « prononcée », « prononcée avec réserves », « refusée ».' },
      { kind: 'field', label: 'Décision', text: '{{decision}}' },
      { kind: 'field', label: 'Date de la décision', text: '{{date_decision}}' },
      { kind: 'field', label: 'Signataires', text: '{{signataires}}' },
      { kind: 'heading', text: 'Visas' },
      { kind: 'field', label: 'Nom, fonction, date, visa', text: '' },
      { kind: 'field', label: 'Nom, fonction, date, visa', text: '' },
      { kind: 'field', label: 'Nom, fonction, date, visa', text: '' },
    ],
  },
  {
    key: 'generique.bilan_projet',
    version: 2,
    name: 'Bilan de projet (modèle générique)',
    description: 'Bilan : objectifs, étapes et jalons, livrables, nombres d’éléments, écarts, totaux du budget, décisions, risques rencontrés, enseignements, suites. Préremplissable avec la fiche projet, les étapes et les listes d’éléments.',
    blocks: [
      { kind: 'title', text: 'Bilan de projet — {{nom}}' },
      { kind: 'field', label: 'Code', text: '{{code}}' },
      { kind: 'field', label: 'Responsable', text: '{{chef_projet}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'heading', text: 'Rappel des objectifs' },
      { kind: 'text', text: '{{objectifs}}' },
      { kind: 'heading', text: 'Étapes et jalons' },
      { kind: 'table', list: 'etapes', columns: PHASE_COLUMNS },
      { kind: 'field', label: 'Étape actuelle', text: '{{etape_actuelle}}' },
      { kind: 'field', label: 'Jalon à franchir', text: '{{jalon_a_franchir}}' },
      { kind: 'heading', text: 'Ce qui a été livré' },
      { kind: 'text', text: '{{livre}}' },
      { kind: 'table', list: 'elements_termines', columns: ELEMENT_COLUMNS },
      { kind: 'heading', text: 'Ce qui reste ouvert' },
      { kind: 'table', list: 'elements_ouverts', columns: ELEMENT_COLUMNS },
      { kind: 'field', label: 'Éléments en retard', text: '{{en_retard}}' },
      { kind: 'field', label: 'Éléments terminés', text: '{{termines}}' },
      { kind: 'field', label: 'Éléments ouverts', text: '{{ouverts}}' },
      { kind: 'heading', text: 'Écarts' },
      { kind: 'field', label: 'Délais', text: '{{ecarts_delais}}' },
      { kind: 'field', label: 'Coûts', text: '{{ecarts_couts}}' },
      { kind: 'text', text: '{{totaux_du_budget}}' },
      { kind: 'field', label: 'Périmètre', text: '{{ecarts_perimetre}}' },
      { kind: 'heading', text: 'Décisions' },
      { kind: 'table', list: 'decisions', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Risques rencontrés' },
      { kind: 'table', list: 'risques', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Enseignements' },
      { kind: 'text', text: '{{enseignements}}' },
      { kind: 'heading', text: 'Suites à donner' },
      { kind: 'text', text: '{{suites}}' },
    ],
  },
  {
    key: 'generique.releve_decisions',
    version: 1,
    name: 'Relevé de décisions (modèle générique)',
    description: 'Relevé des décisions du projet : référence, intitulé, décideur, date et statut. Reliez la liste aux décisions avec le filtre « Tous » pour reprendre aussi les décisions prises ou abandonnées.',
    blocks: [
      { kind: 'title', text: 'Relevé de décisions — {{nom}}' },
      { kind: 'field', label: 'Code', text: '{{code}}' },
      { kind: 'field', label: 'Responsable', text: '{{chef_projet}}' },
      { kind: 'field', label: 'Date du relevé', text: '{{date}}' },
      { kind: 'heading', text: 'Décisions du projet' },
      { kind: 'table', list: 'decisions', columns: DECISION_COLUMNS },
    ],
  },
  {
    key: 'generique.pv_mep',
    version: 1,
    name: 'Procès-verbal de mise en production (modèle générique)',
    description: 'Procès-verbal : version mise en production, fenêtre, participants, changements, retour arrière prévu, réserves et visas. La décision go/no-go est à compléter par une personne.',
    blocks: [
      { kind: 'title', text: 'Procès-verbal de mise en production — {{nom}}' },
      { kind: 'field', label: 'Objet', text: '{{objet}}' },
      { kind: 'field', label: 'Version mise en production', text: '{{version_livree}}' },
      { kind: 'field', label: 'Fenêtre de mise en production', text: '{{fenetre}}' },
      { kind: 'field', label: 'Participants', text: '{{participants}}' },
      { kind: 'heading', text: 'Mises en production et changements' },
      { kind: 'table', list: 'mises_en_production', columns: MEP_COLUMNS },
      { kind: 'heading', text: 'Retour arrière prévu' },
      { kind: 'text', text: '{{retour_arriere}}' },
      { kind: 'heading', text: 'Réserves' },
      { kind: 'text', text: '{{reserves}}' },
      { kind: 'table', list: 'reserves_suivies', columns: SHORT_COLUMNS },
      { kind: 'heading', text: 'Décision' },
      { kind: 'text', text: 'À compléter par une personne habilitée. Formulations possibles : « go », « go avec réserves », « no-go ».' },
      { kind: 'field', label: 'Décision (go / no-go)', text: '{{decision}}' },
      { kind: 'field', label: 'Date de la décision', text: '{{date_decision}}' },
      { kind: 'field', label: 'Signataires', text: '{{signataires}}' },
      { kind: 'heading', text: 'Visas' },
      ...VISAS,
    ],
  },
  {
    key: 'generique.dossier_exploitation',
    version: 1,
    name: 'Dossier d’exploitation (modèle générique)',
    description: 'Dossier remis au support : service remis, contacts, exploitation courante, réserves suivies avec l’action qui les lève, son responsable et son échéance, pièces à remettre. L’accusé du support s’inscrit comme visa reçu daté sur la version remise.',
    blocks: [
      { kind: 'title', text: 'Dossier d’exploitation — {{nom}}' },
      { kind: 'field', label: 'Code', text: '{{code}}' },
      { kind: 'field', label: 'Chef de projet', text: '{{chef_projet}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'heading', text: 'Service remis' },
      { kind: 'text', text: '{{service}}' },
      { kind: 'field', label: 'Mise en service', text: '{{date_mise_en_service}}' },
      { kind: 'heading', text: 'Contacts' },
      { kind: 'field', label: 'Responsable du service', text: '{{responsable_service}}' },
      { kind: 'text', text: '{{contacts}}' },
      { kind: 'heading', text: 'Exploitation courante' },
      { kind: 'text', text: '{{exploitation}}' },
      { kind: 'field', label: 'Supervision', text: '{{supervision}}' },
      { kind: 'field', label: 'Sauvegardes', text: '{{sauvegardes}}' },
      { kind: 'field', label: 'Reprise après incident', text: '{{reprise}}' },
      { kind: 'heading', text: 'Réserves suivies et action qui les lève' },
      { kind: 'table', list: 'reserves_suivies', columns: RESERVE_ACTION_COLUMNS },
      { kind: 'heading', text: 'Pièces à remettre' },
      { kind: 'table', list: 'pieces_a_remettre', columns: [{ header: 'Pièce', column: 'piece' }, { header: 'Emplacement', column: 'emplacement' }, { header: 'Remarque', column: 'remarque' }] },
      { kind: 'heading', text: 'Remise au support' },
      { kind: 'field', label: 'Remis à', text: '{{remis_a}}' },
      { kind: 'field', label: 'Date de remise', text: '{{date_remise}}' },
      { kind: 'text', text: 'L’accusé de réception du support est inscrit dans Project OS comme visa reçu daté sur la version remise de ce dossier.' },
    ],
  },
];

/* ------------------------------------------------------------------ « Créer ce livrable » (Doc-B2) */

/**
 * Livrables proposés par « Créer ce livrable » dans l'onglet Documents du projet, dans cet ordre. Le procès-verbal de
 * recette n'y est pas : il se crée depuis une campagne de l'onglet Recette (listes limitées à la campagne).
 */
export const PROJECT_DELIVERABLES: readonly { key: string; label: string; summary: string }[] = [
  { key: 'generique.note_cadrage', label: 'Note de cadrage', summary: 'Contexte, besoin et objectifs, périmètre, parties prenantes, contraintes, risques initiaux, jalons, moyens, décisions attendues, critères de réussite.' },
  { key: 'generique.releve_decisions', label: 'Relevé de décisions', summary: 'Toutes les décisions du projet : référence, intitulé, décideur, date et statut.' },
  { key: 'generique.pv_mep', label: 'Procès-verbal de mise en production', summary: 'Fenêtre, mises en production et changements, retour arrière, réserves ; décision go/no-go, date et signataires saisis par une personne.' },
  // x-e (EXT-E3) : à la fin, les trois premiers inchangés.
  { key: 'generique.dossier_exploitation', label: 'Dossier d’exploitation', summary: 'Remis au support : service, contacts, exploitation courante, réserves suivies avec l’action qui les lève, son responsable et son échéance, pièces à remettre ; accusé inscrit comme visa reçu daté.' },
];

/** Dossier d'exploitation (x-e) : livrable dont l'accusé du support s'inscrit comme visa reçu daté (D-301) sur la version remise. */
export const HANDOVER_DELIVERABLE = 'generique.dossier_exploitation';

/**
 * Emplacements saisis par une personne (procès-verbaux) : jamais reliés seuls à une donnée du projet ni de la génération.
 * Seul un champ du document (`doc.fields.*`), que la personne remplit, peut les porter.
 */
export const HUMAN_SLOTS: readonly string[] = ['decision', 'date_decision', 'signataires', 'reserves'];

/**
 * Listes reliées à un type de la méthode par sa fonction plutôt que par le nom (tranche suites-libelles) : `reserves_suivies` →
 * type réserve suivie du bloc « Recette et qualité ». `undefined` : liaison par le nom, comme les autres listes.
 * D-1312 : les trois listes du procès-verbal de recette, vers les exécutions, les anomalies et les réserves que la méthode sait rattacher à
 * une campagne (`campaignRestriction`). Sinon la liste serait toujours vide et le document affirmerait « Aucun élément » : elle reste à remplir.
 */
const LIST_ALIASES: Readonly<Record<string, (def: MethodDefinition) => string | undefined>> = {
  reserves_suivies: (def) => resolveQualityConfig(def).config?.reserves?.typeKey,
  verifications: (def) => resolveQualityConfig(def).config?.executions?.typeKey,
  anomalies_campagne: (def) => {
    const quality = resolveQualityConfig(def).config;
    return quality?.executions && quality.anomalies?.typeKey;
  },
  reserves_campagne: (def) => {
    const reserves = resolveQualityConfig(def).config?.reserves;
    return reserves?.campaignField && reserves.typeKey;
  },
};

const CAMPAIGN_LISTS = { verifications: true, anomalies_campagne: true, reserves_campagne: true };

/**
 * D-1312 : listes du procès-verbal de recette que le geste laissait en « tableau à remplir » avant cette décision, alors que la méthode a
 * les éléments. Vrai si aucune de ces listes n'est reliée dans une copie : elle ne montre ni un échec ni une réserve de la campagne. Une seule
 * reliée : la personne a choisi laquelle elle remplit, sa copie est gardée.
 */
export function campaignListsLeftToFill(bindings: readonly Binding[], def: MethodDefinition): boolean {
  const lists = bindings.flatMap((b) => (b.kind === 'list' && b.slot in CAMPAIGN_LISTS && LIST_ALIASES[b.slot]?.(def) ? [b] : []));
  return lists.length > 0 && lists.every((b) => b.typeKey === FILL_LIST);
}

/**
 * Colonnes reliées par leur fonction (x-e, relance 1) : sur une liste du type réserve suivie, `action`, `responsable` et
 * `echeance` → titre, champ du rôle « responsable » (`assignee`) et champ du rôle « échéance » (`due`) de l'action reliée, du type
 * que « Suivre ces réserves » emploie (`followTypes`, premier type d'action, règle unique). Sources prises dans le catalogue des
 * colonnes reliées (`relatedColumnOptions`), jamais écrites à la main. Colonne sans alias : liaison par le nom, comme avant.
 */
function columnAliases(def: MethodDefinition, listType: ObjectTypeDef): Readonly<Record<string, { source: string; label: string }>> {
  const f = followTypes(def);
  if (!f.ok || f.reserveType.key !== listType.key) return {};
  const action = f.actionTypes[0]!;
  const options = relatedColumnOptions(def, listType);
  const pick = (inner: string | undefined) => (inner ? options.find((o) => o.source === `${RELATED_PREFIX}.${action.key}.${inner}`) : undefined);
  const out: Record<string, { source: string; label: string }> = {};
  const entries: [string, string | undefined][] = [
    ['action', 'title'],
    ['responsable', roleField(action, 'assignee') && `fields.${roleField(action, 'assignee')!.key}`],
    ['echeance', roleField(action, 'due') && `fields.${roleField(action, 'due')!.key}`],
  ];
  for (const [column, inner] of entries) {
    const o = pick(inner);
    if (o) out[column] = { source: o.source, label: o.label };
  }
  return out;
}

export interface DeliverableProposal {
  /** Correspondances existantes (inchangées), puis les liens proposés. */
  bindings: Binding[];
  /** Emplacements reliés par le nom dans cette proposition (valeurs simples et listes). */
  linked: string[];
  /** Doc-B3 : emplacements sans donnée de même nom, reliés au repli « à rédiger dans le document » (ou tableau à remplir). */
  redacted: string[];
  /** Emplacements qui restent à relier (aucune donnée de même nom, plusieurs, ou saisie réservée à une personne). */
  remaining: string[];
}

/** Libellé lisible de chaque emplacement : l'étiquette du champ, sinon le titre de la rubrique qui le précède. */
export function slotLabels(t: LibraryTemplate): Map<string, string> {
  const out = new Map<string, string>();
  let heading: string | null = null;
  for (const b of t.blocks) {
    if (b.kind === 'heading') {
      heading = b.text;
      continue;
    }
    if (b.kind === 'table') {
      if (!out.has(b.list)) out.set(b.list, heading ?? humanizeSlot(b.list));
      continue;
    }
    for (const m of b.text.matchAll(/\{\{\s*([A-Za-z0-9_]+)/g)) {
      const slot = m[1]!;
      if (out.has(slot)) continue;
      out.set(slot, b.kind === 'field' ? b.label : b.kind === 'title' ? humanizeSlot(slot) : (heading ?? humanizeSlot(slot)));
    }
  }
  return out;
}

export const humanizeSlot = (slot: string): string => {
  const s = slot.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * Nom d'une section « à rédiger » dans le document (NOV-01, point 5) : l'étiquette ou le titre que le lecteur voit juste au-dessus
 * (« critères de réussite »), sinon le nom de l'emplacement quand un même titre en couvre plusieurs (« besoin », « objectifs »).
 */
function sectionName(slot: string, labels: Map<string, string>): string {
  const label = labels.get(slot);
  const shared = label !== undefined && [...labels.values()].filter((l) => l === label).length > 1;
  // Un titre partagé qui porte déjà ce nom (« Réserves » pour `reserves`) le nomme mieux, avec ses accents.
  const same = label !== undefined && label.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() === slot.replace(/_/g, ' ').toLowerCase();
  return lowerFirst(label === undefined || (shared && !same) ? humanizeSlot(slot) : label);
}

/** Emplacements d'un modèle de livrable dans l'ordre où le document les montre. */
function slotOrder(key: string): string[] {
  const out: string[] = [];
  for (const b of DELIVERABLE_TEMPLATES.find((t) => t.key === key)?.blocks ?? []) {
    if (b.kind === 'table') out.push(b.list);
    else for (const m of b.text.matchAll(/\{\{\s*([A-Za-z0-9_]+)/g)) out.push(m[1]!);
  }
  return out;
}

/**
 * Proposition de correspondances pour un livrable, contre la méthode du projet et son type Document. Les correspondances
 * déjà enregistrées par la personne ne sont jamais remplacées. Une liste n'est reliée que si son type **et chacune de ses
 * colonnes** se relient par le nom (jamais une liste à moitié reliée) ; filtre « tous » (choix de la session, à confirmer,
 * comme le relevé de Doc-B1). Fonction pure : rien n'est enregistré ici.
 *
 * `redaction` (Doc-B3, vrai par défaut) : repli « à rédiger dans le document » pour un emplacement sans aucune donnée de même
 * nom. Faux pour une copie que la personne a déjà associée : elle la relie elle-même, le geste ne la complète jamais.
 */
export function proposeDeliverableBindings(
  key: string,
  slots: readonly TemplateSlot[],
  existing: readonly Binding[],
  def: MethodDefinition,
  docType: ObjectTypeDef,
  options: { redaction?: boolean } = {},
): DeliverableProposal {
  const catalog = sourceCatalog(def, docType);
  const scalars = autoBind(
    slots.filter((s) => s.kind === 'scalar'),
    existing,
    catalog.scalars,
  );
  const bindings: Binding[] = [...existing];
  const linked: string[] = [];
  const redacted: string[] = [];
  const remaining: string[] = [...scalars.ambiguous.map((a) => a.slot), ...scalars.notComparable];
  // Repli : sources du catalogue (libellés jamais écrits à la main), seulement sans donnée de même nom.
  const redaction = options.redaction === false ? undefined : catalog.scalars.find((s) => isRedactionSource(s.source));
  const fill = redaction ? catalog.lists.find((l) => l.typeKey === FILL_LIST) : undefined;
  const template = DELIVERABLE_TEMPLATES.find((t) => t.key === key);
  const labels = template ? slotLabels(template) : new Map<string, string>();
  for (const slot of scalars.remaining) {
    if (!redaction) {
      remaining.push(slot);
      continue;
    }
    // Relecture R2 : libellé propre à la section (marqueur, contrôle du DOCX, compte rendu), jamais le même pour toutes.
    bindings.push({ slot, kind: 'scalar', source: redaction.source, label: redactionLabel(sectionName(slot, labels)) });
    redacted.push(slot);
  }
  for (const l of scalars.linked) {
    if (HUMAN_SLOTS.includes(l.slot) && !l.source.startsWith('doc.fields.')) {
      remaining.push(l.slot);
      continue;
    }
    bindings.push({ slot: l.slot, kind: 'scalar', source: l.source, label: l.label });
    linked.push(l.slot);
  }
  // Listes : le type par son libellé pluriel (ou sa clé), puis chaque colonne, par la même règle de liaison par le nom.
  const listOptions = catalog.lists.filter((o) => o.typeKey !== FILL_LIST).map((o) => ({ source: o.typeKey, label: o.label }));
  // Tableau à remplir pour une liste (repli « à rédiger » : chaque colonne « À rédiger dans le document ») ; une seule écriture (relance 2, m4).
  const fillTable = (s: TemplateSlot): Binding => ({
    slot: s.slot,
    kind: 'list',
    typeKey: fill!.typeKey,
    label: fill!.label,
    filter: 'all',
    columns: s.columns.map((c) => ({ column: c, source: redaction!.source, label: redaction!.label })),
  });
  for (const s of slots) {
    if (s.kind !== 'list' || existing.some((b) => b.slot === s.slot)) continue;
    // Alias (suites-libelles) : le type que la méthode désigne pour cette liste, s'il est proposé ; sinon la liaison par le nom.
    const aliased = LIST_ALIASES[s.slot]?.(def);
    const alias = aliased && listOptions.some((o) => o.source === aliased) ? aliased : undefined;
    const byName = alias ? { linked: [{ source: alias }], remaining: [] as string[] } : autoBind([{ slot: s.slot, kind: 'scalar' }], [], listOptions);
    // Aucun type de même nom (jamais une ambiguïté) : tableau à remplir dans le document, chaque colonne « à rédiger ».
    if (fill && redaction && byName.remaining.includes(s.slot)) {
      bindings.push(fillTable(s));
      redacted.push(s.slot);
      continue;
    }
    const type = byName.linked[0];
    const option = type ? catalog.lists.find((o) => o.typeKey === type.source) : undefined;
    const typeDef = option ? def.objectTypes.find((t) => t.key === option.typeKey) : undefined;
    if (!option || !typeDef) {
      remaining.push(s.slot);
      continue;
    }
    const aliases = columnAliases(def, typeDef);
    const byNameCols = autoBind(
      s.columns.filter((c) => !aliases[c]).map((c) => ({ slot: c, kind: 'scalar' })),
      [],
      itemColumnOptions(typeDef),
    );
    const cols = { linked: [...byNameCols.linked, ...Object.entries(aliases).filter(([c]) => s.columns.includes(c)).map(([slot, a]) => ({ slot, ...a }))] };
    if (cols.linked.length !== s.columns.length) {
      // Relance 1 (R2) : l'alias ne relie pas toutes les colonnes → tableau à remplir, comme sans alias (jamais un arrêt de plus).
      if (alias && fill && redaction) {
        bindings.push(fillTable(s));
        redacted.push(s.slot);
        continue;
      }
      remaining.push(s.slot);
      continue;
    }
    const columns: ListColumnBinding[] = s.columns.map((c) => {
      const found = cols.linked.find((x) => x.slot === c)!;
      return { column: c, source: found.source, label: found.label };
    });
    bindings.push({ slot: s.slot, kind: 'list', typeKey: option.typeKey, label: option.label, filter: 'all', columns });
    linked.push(s.slot);
  }
  // Ordre de lecture du modèle (le service rend les emplacements par ordre alphabétique) ; sinon l'ordre reçu.
  const order = [...slotOrder(key), ...slots.map((s) => s.slot)];
  remaining.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  redacted.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { bindings, linked, redacted, remaining };
}
