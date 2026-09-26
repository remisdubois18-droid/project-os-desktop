# Suivi de réalisation — UC → tranche → responsable → état → preuve

Mis à jour le 2026-09-26 par la coordination. Statuts : `non commencé`, `en conception`, `en développement`,
`intégré`, `vérifié`, `bloqué` (`DELIVERY_PLAN.md`). « Vérifié » = parcours e2e réussi dans l'application assemblée ;
pour UC-01, la vérification sur Windows reste à faire (voir `VERIFICATION_WINDOWS.md`).

## Tranches

| Tranche | Contenu | État | Preuve |
|---|---|---|---|
| T1 — socle et première tranche complète | Espace local → méthode simple → projet → action → Liste/Kanban/Planning/Calendrier → fermeture → réouverture | **Intégrée et vérifiée sous Linux** (sources et application empaquetée) | `npm run verify` : 282 tests unitaires/intégration, 22 parcours e2e (assemblage A + B + C + D + E + F + coordination) ; e2e sur `release/linux-unpacked` (tranche 1) |
| T1-W — installateur Windows | NSIS par utilisateur | Installateur **construit** dans le Cloud (111 Mo, commit 1917871, SHA-256 `66b24c26…62bed`) et **transmis** en 4 morceaux ; **exécution sur Windows non vérifiée** | `npm run dist:win` ; vérification : option A ou B de `VERIFICATION_WINDOWS.md` |
| T2 — cockpit (coordination) | Onglet « Tableau de bord » du projet | **Intégré, vérifié sous Linux** (hors jalons, faute de type jalon fourni) | `tests/unit/cockpit.test.ts`, `tests/e2e/cockpit.spec.ts` |
| T6 — changements et références (coordination) | Demandes de changement arbitrées, références immuables successives, comparaison avec l'état initial ; méthode « par phases » 1.0.0 | **Intégré, vérifié sous Linux** | `tests/integration/baselines.test.ts`, `tests/e2e/baselines.spec.ts` |
| T5 — phases, jalons, clôture (coordination) | Phases exécutées, décisions de jalon, clôture/archivage/réouverture ; méthode fournie « par phases » | **Intégré, vérifié sous Linux** | `tests/integration/phases.test.ts`, `tests/e2e/phases.spec.ts` |
| T4 — migration de méthode (coordination) | Examen d'impact, migration acceptée, instantané et retour arrière | **Intégré, vérifié sous Linux** | `tests/integration/project-migration.test.ts`, `tests/e2e/migration.spec.ts`, test de mise à jour d'un espace ancien |
| T3 — règles, calculs, dérogations (coordination) | Champs calculés, contrôles, comparaison entre champs, dérogations ; méthode simple 1.2.0 | **Intégré, exécution vérifiée sous Linux** | `tests/unit/rules-formulas.test.ts`, `tests/integration/rules.test.ts`, `tests/e2e/rules.spec.ts` |
| Vague 3 — chantier A | Résilience : sauvegarde, restauration, export, journal | **Intégré le 2026-09-26, vérifié sous Linux** | `b1b3361` ; `npm run verify` sur l'assemblage |
| Vague 3 — chantier C | Réunions et décisions sans IA | **Intégré le 2026-09-26, vérifié sous Linux** | `b1b3361` ; `npm run verify` sur l'assemblage |
| Vague 5 — chantier F | Portefeuille : indicateurs consolidés, dépendances entre projets, charge partagée | **Intégré le 2026-09-26, vérifié sous Linux** | fusion de `1db69d6` ; `npm run verify` sur l'assemblage (281 tests, 21 e2e), `npm run licenses` |
| Vague 4 — chantier D | Documents : modèles, génération, versions, divergences | **Intégré le 2026-09-26, vérifié sous Linux** (ouverture dans Word à vérifier sur Windows) | fusion de `5d048bb` ; `npm run verify` sur l'assemblage (259 tests, 17 e2e), `npm run licenses` |
| Vague 4 — chantier E | Risques ; budget, achats, ressources et charge | **Intégré le 2026-09-26, vérifié sous Linux** | fusion de `e1981ed` ; `npm run verify` sur l'assemblage (219 tests, 15 e2e), `npm run licenses` |
| Vague 3 — chantier B | Studio de méthodes | **Intégré le 2026-09-26, vérifié sous Linux** | `d8c6f53` ; `npm run verify` sur l'assemblage |

## Cas d'usage

| UC | Intitulé court | Tranche / chantier | Responsable | État | Preuve ou limite |
|---|---|---|---|---|---|
| UC-01 | Installer et lancer | T1 / T1-W | Coordination | intégré | Lancement sans serveur vérifié (Linux, sources + empaqueté). Installateur Windows construit ; à vérifier sur Windows |
| UC-02 | Espace local | T1 | Coordination | vérifié (Linux) | e2e `tranche1.spec.ts` (réouverture automatique après redémarrage) ; `workspace.test.ts` (verrou, dossier invalide, base endommagée, version plus récente) |
| UC-03 | Sauvegarde, export, restauration | Chantier A (intégré) | A | vérifié (Linux) | e2e `resilience.spec.ts` (sauvegarde, restauration depuis l'accueil sur une nouvelle installation, données visibles, relance) ; `backup.test.ts` (données identiques via l'API, archives tronquées/altérées/piégées refusées sans rien laisser, sauvegarde automatique avant migration) ; export JSON lisible |
| UC-04 | Choisir une méthode | T1 | Coordination | vérifié (Linux) | e2e choix explicite méthode simple et méthode vierge ; méthode et version épinglées |
| UC-05 | Créer un projet guidé/expert | T1 | Coordination | vérifié (Linux) | e2e : nom seul suffit ; paramètres avancés (code, version, champs) conservés. Limite : aide contextuelle minimale |
| UC-06 | Importer un projet | Chantier H (vague 5) | H | en développement | Module `imports` pré-câblé ; provenance « import » au contrat ; import documentaire par `documents.importFile` |
| UC-07 | Objets, champs, relations | Noyau T1 + B (intégré) | Coordination / B | vérifié (Linux) | Studio : types, champs (10 types, options, défauts, bornes, références), champs projet ; e2e `studio.spec.ts` (champ « Charge (j) » créé puis utilisé dans un projet) |
| UC-08 | Formulaires, vues, tableaux de bord | Noyau T1 + B (intégré) + coordination | Coordination / B | en développement | Vues éditables dans le Studio (genre, types, colonnes, ordre) et vérifiées (e2e packs) ; **sections de formulaire** par type (repliables, ouvertes sur erreur, champs non cités conservés) exécutées dans la fiche (e2e `forms.spec.ts`, `forms.test.ts`) ; encarts de module au tableau de bord. Reste : édition des sections dans le Studio, tableaux de bord configurables, visibilité selon les droits (UC-36) |
| UC-09 | Phases, livrables, jalons, rôles | B (déclaratif) + T5 (coordination) | B / coordination | vérifié (Linux), hors rôles | Phases exécutées : phase courante, éléments rattachés à une phase, livrables attendus, jalon de sortie ; méthode fournie « par phases » ; e2e `phases.spec.ts`. Rôles : avec UC-36 |
| UC-10 | États et transitions | Noyau T1 + B (intégré) | Coordination / B | vérifié (Linux) | Studio : états, catégories, blocage, transitions, constructeur de conditions, commentaire, dérogation ; e2e parcours 2 (transition conditionnée bloquée avec explication dans le Kanban) |
| UC-11 | Règles, calculs, dérogations | T3 (coordination) + B | Coordination / B | en développement | Exécution **vérifiée** (e2e `rules.spec.ts` : durée calculée, contrôle bloquant, alerte, dérogation tracée ; tests unitaires et d'intégration). Reste : saisie des formules, contrôles et dérogations dans le Studio |
| UC-12 | Simuler une méthode | Chantier B (intégré) | B | vérifié (Linux) | `simulateMethod` : états inaccessibles, impasses, conditions et contrôles impossibles, cycles sans issue… + simulateur interactif ; tests unitaires par règle, e2e (onglet Simulation) |
| UC-13 | Publier, versionner, importer | Noyau T1 + B (intégré) | Coordination / B | vérifié (Linux) | Publication confirmée et immuable, packs `project-os/method-pack` v1 exportés et importés dans un autre espace sans remplacement silencieux, persistance après redémarrage (e2e) ; dépréciation motivée et réversible d'une version (e2e `method-deprecation.spec.ts`, `methods.test.ts`) |
| UC-14 | Migration de méthode | T4 (coordination) | Coordination | vérifié (Linux) | e2e `migration.spec.ts` : impact présenté, migration acceptée, retour arrière ; intégration : correspondances d'états obligatoires, pertes de valeurs à confirmer (conservées dans l'historique), type supprimé bloquant, retour arrière refusé après modification ; impact documentaire de la version cible (modèles à revoir) affiché avant la migration |
| UC-15 | Cockpit | T2 (coordination) + E | Coordination | vérifié (Linux) | e2e `cockpit.spec.ts` : avancement, retards, blocages (indicateur `blocked` de la méthode), prochaine action, décisions attendues, prochaine réunion, propositions, activité, depuis les données réelles ; prochain jalon issu des phases (e2e `phases.spec.ts`) ; encarts de module « Risques principaux » et « Budget » avec accès aux onglets détaillés (e2e `risks.spec.ts`). Reste : tableaux de bord configurables (UC-08) |
| UC-16 | Actions multi-vues | T1 | Coordination | vérifié (Linux) | e2e : A-1 modifiée dans la liste et dans le Kanban, identique dans les 4 vues ; Kanban large : glisser vers une colonne hors écran avec défilement automatique (e2e `kanban-scroll.spec.ts`) |
| UC-17 | Risques | Chantier E (intégré) | E | vérifié (Linux) | Onglet « Risques » : matrice probabilité × impact (niveaux écrits et colorés, références cliquables), registre sur la même sélection, cotation configurable (champs à options + formule), seuils du bloc `modules.risks`, explications de calcul ; e2e `risks.spec.ts` (2, dont la méthode simple fournie), `risks.test.ts`. Actif dans les méthodes fournies `builtin.simple` 1.4.0 et `builtin.phases` 1.1.0 : échelles et seuils **d'exemple**, à valider par un humain |
| UC-18 | Budget, achats, ressources | Chantier E (intégré) | E | vérifié (Linux) | Onglets « Budget » (prévu/engagé/réalisé, écarts, enveloppe, alertes, ventilations, règle de calcul affichée) et « Charge » (charge par ressource et période, capacité saisie et tracée, surcharge signalée) ; e2e `finance.spec.ts`, `finance.test.ts`. Actif dans les méthodes fournies (lignes budgétaires, cycle d'achat, enveloppe, charge des actions ; catégories et seuil d'alerte d'exemple). Limite : ressource = nom libre d'un champ personne (A5) |
| UC-19 | Changement majeur | T6 (coordination) | Coordination | vérifié (Linux) | Demande de changement (trait `change`, workflow d'arbitrage : impact obligatoire avant approbation, commentaire obligatoire) ; références immuables (déclencheurs SQL), la première libre, les suivantes fondées sur un changement approuvé ; comparaison avec l'état actuel (dates en jours, périmètre ajouté/retiré, statut, champs) ; e2e `baselines.spec.ts` + `baselines.test.ts`. Limite : pas de coût consolidé tant que le module finance (chantier E) n'est pas intégré |
| UC-20 | Valider un jalon | T5 (coordination) | Coordination | vérifié (Linux) | Prérequis contrôlés et expliqués (éléments en cause cités), décision humaine : validé, avec réserves, refus motivé, dérogation motivée si autorisée ; décisions immuables avec auteur, date, motif et état des prérequis ; e2e + `phases.test.ts` ; planning des jalons (date prévue par projet, tracée) avec date dépassée signalée au tableau de bord et date reprise par le portefeuille |
| UC-21 | Portefeuille | Chantier F (intégré) | F | vérifié (Linux) | Section « Portefeuille » : indicateurs par projet recalculés à la lecture (méthodes différentes, « non applicable » expliqué), synthèses avec leur règle, chaque valeur ouvre le projet source sur le bon onglet ; dépendances entre projets (onglet « Dépendances », conflits expliqués, cycles refusés) ; charge partagée par ressource et période avec capacité partagée ; e2e `portfolio.spec.ts`, `portfolio.test.ts`. Limites : jalon de phase sans date (F-3), capacité par projet et partagée coexistent (F-4, avec A5) |
| UC-22 | Clôturer et archiver | T5 (coordination) | Coordination | vérifié (Linux) | Contrôles de clôture, bilan obligatoire, projet clôturé en lecture seule et consultable, archivage, réouverture motivée tracée ; persistance après relance (e2e). Droits de consultation : avec UC-36 |
| UC-23 | Modèles documentaires | Chantier D (intégré) | D | vérifié (Linux) | Import DOCX/DOTX, emplacements détectés, aperçu, versions immuables, rattachement méthode et type (e2e `documents.spec.ts`, `documents.test.ts`). Formats : DOCX d'abord (A4 ouvert) |
| UC-24 | Lier modèle et champs | Chantier D (intégré) | D | vérifié (Linux) | Correspondances explicites ; champ/type supprimé ou renommé détecté avant publication (suggestion appliquée par un humain) ; `documents.checkMethodVersion` (affichage Studio/migration : demande D-3) |
| UC-25 | Générer un document | Chantier D (intégré) | D | vérifié (Linux) | Génération depuis les données de référence ; valeur absente signalée (marqueur + compte rendu), jamais inventée ; nouvelle version à chaque génération |
| UC-26 | Ouvrir avec un éditeur | Chantier D (intégré) | D | intégré | Copie de travail ouverte avec l'éditeur du poste (`shell.openPath` restreint à l'espace), modification détectée au retour (version « modifiée hors application »). **Ouverture dans Word à vérifier sur Windows** |
| UC-27 | Statut, version, recherche | Chantier D (intégré) | D | vérifié (Linux) | Statut = workflow du type ; versions jamais remplacées (déclencheurs, fichiers en lecture seule, empreintes) ; version validée signalée ; recherche titre/statut/texte ; archivage ; sauvegarde/restauration |
| UC-28 | Divergence documentaire | Chantier D (intégré) | D | vérifié (Linux) | Relecture des contrôles balisés ; écarts à trois points avec provenance ; report humain par le noyau (tracé) ou régénération ; aucune correction silencieuse |
| UC-29 | Préparer une réunion | Chantier C (intégré) | C | vérifié (Linux) | e2e `meetings.spec.ts` : ordre du jour et dossier calculés sur les données réelles (actions ouvertes, en retard, décisions à instruire, suites) |
| UC-30 | Tenir une réunion | Chantier C (intégré) | C | vérifié (Linux), sans audio | Participants, notes, points incertains, pièces jointes copiées dans l'espace ; enregistrement audio absent tant que A6 n'est pas arbitré |
| UC-31 | Transcrire | Vague 5 | G | bloqué | Confidentialité et conservation à arbitrer (A6) |
| UC-32 | Compte rendu par type | Chantier C (intégré) | C | vérifié (Linux), manuel | Sections selon le type de réunion (bloc `modules.meetings`), faits / propositions / points incertains, corrigeable, publication figée et versionnée |
| UC-33 | Examiner les propositions | Noyau T1 + C (intégré) | Coordination / C | vérifié (Linux) | Accepter, modifier puis accepter, rejeter avec motif ; rien n'entre au registre avant validation (e2e + intégration) |
| UC-34 | Source, doublons, contradictions | Chantier C (intégré) | C | vérifié (Linux) | Extrait source affiché ; alertes non bloquantes de doublon et de contradiction (heuristique lexicale, sans IA) |
| UC-35 | Intégrer les éléments validés | Noyau T1 + C (intégré) | Coordination / C | vérifié (Linux) | Même référence dans Actions, Kanban, Planning, Calendrier ; provenance cliquable vers la réunion ; suggestion à la réunion suivante ; persistance après relance |
| UC-36 | Comptes, rôles, droits | Vague 5 | H | en conception | Modèle à arbitrer (A5) |
| UC-37 | Historique | Noyau T1 + A (intégré) | Coordination / A | vérifié (Linux) | Journal en ajout seul (déclencheurs SQL) ; écran « Journal » : filtres projet/type/auteur/période/texte, détail avant/après, export CSV, contrôle d'intégrité (e2e `resilience.spec.ts`, `audit.test.ts`). Limite : un accès direct au fichier de base hors application reste possible (contrôle, pas preuve cryptographique) |
| UC-38 | Extensions | Vague 5 | G | non commencé | — |
| UC-39 | Connecteurs | Vague 6 | H | non commencé | — |
| UC-40 | Fournisseurs | Vague 5 | G | non commencé | — |
| UC-41 | Assistants IA | Vague 5 | G | non commencé | Facultatif (D-07) |
| UC-42 | Collaboration future | Préparation continue | Coordination | en conception | UUID v7, journal d'événements, contrôle de révision |

## Parcours transversaux de recette

| Parcours | État |
|---|---|
| 1. Sans IA (installer → … → clôture) | **Toutes les étapes vérifiées sous Linux** avec les méthodes fournies (espace, méthode, projet, actions et vues, réunion, décision, document généré depuis un modèle — e2e `documents-builtin.spec.ts` —, jalons, clôture) ; installation Windows et ouverture dans Word à vérifier sur le poste |
| 2. Méthode personnalisée | **Vérifié (Linux)** : copier → objet/champ/workflow → simuler → publier → projet → nouvelle version sans changement silencieux (projet resté sur sa version ; migration explicite UC-14) |
| 3. Réunion assistée | Partiel : préparation, notes, propositions, validation humaine, même action dans toutes les vues ; transcription (A6) et assistance IA à venir |
| 4. Résilience | **Vérifié (Linux)** : sauvegarder → fermer → restaurer sur installation propre → données, versions, relations, historique |
| 5. Extension | Non commencé |

## Points bloquants et actions attendues de vous

Voir `ANALYSE.md` §5 (arbitrages A1 à A8). Action concrète la plus utile maintenant : exécuter la recette Windows
(option A, 5 minutes) avec l'installateur fourni.
