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
 */
import type { LibraryTemplate } from './library';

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
    version: 2,
    name: 'Procès-verbal de recette (modèle générique)',
    description: 'Procès-verbal : objet et version recettée, période, participants, vérifications, réserves, décision à compléter par une personne, visas.',
    blocks: [
      { kind: 'title', text: 'Procès-verbal de recette — {{nom}}' },
      { kind: 'field', label: 'Objet', text: '{{objet}}' },
      { kind: 'field', label: 'Version recettée', text: '{{version_recettee}}' },
      { kind: 'field', label: 'Période', text: '{{periode}}' },
      { kind: 'field', label: 'Participants', text: '{{participants}}' },
      { kind: 'heading', text: 'Vérifications et anomalies' },
      { kind: 'table', list: 'verifications', columns: SHORT_COLUMNS },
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
    description: 'Procès-verbal : objet et version mise en production, fenêtre, participants, mises en production et changements, retour arrière prévu, réserves, décision go/no-go à compléter par une personne, visas.',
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
];
