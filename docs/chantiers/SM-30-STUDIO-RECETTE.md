# SM-30-STUDIO-RECETTE — Parcours de recette automatisé du Studio (§37, §39, §48 ; Test A ; Tests B à F)

- **Branche** : `claude/sm-30-studio-recette`, depuis la tête `bfb358b4` (D-209 : SM-29 et SM-30 lancés ; SM-23 à SM-27, SM-31, SM-32, SM-36 clos).
- **Identifiant de chantier** : `SM-30-STUDIO-RECETTE` (lot SM-30 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md` ; `docs/studio/STUDIO_PARCOURS.md` §3 « §39 », §5 « Test A et Tests B à F » ; `phase0/ARBITRAGE.md` ARB-R-13, ARB-R-14).
- **UC** : UC-07 à UC-14 (Studio : création, essai, publication, versions), UC-20 / UC-22 (passage d'étape, clôture), UC-09 / UC-11 (documents, réunions attendus), UC-14 (changement de version). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-133, D-139 (Q-VALIDATIONS, Q-FOURNI, Q-MIGRATION, Q-MOT), D-145 (changement de version), D-208 (mots « Étape », « Statut », « État »), **D-209** (attribution).
- **Estimation** : 12 à 25 $ [H] (plan).

## Mission (plan, mot pour mot)

« §37, §39, §48 : e2e des 20 étapes du §39 (Méthode Atelier) ; chaîne Studio → publication → projet → exécution ; Test A ; Tests B à F. **Critères.** (1) 20 étapes vertes. (2) A reste en 1.0.0 après 1.1.0. (3) Test A sous 10 actions. (4) Aucune donnée historique perdue. »

## Fichiers attribués (D-209) — liste FERMÉE

- **Essais neufs** : `tests/e2e/sm30-recette-principale.spec.ts`, `tests/integration/sm30-chaine-studio-projet.test.ts` (+ au besoin `tests/e2e/sm30-*.spec.ts`, `tests/integration/sm30-*.test.ts`).
- **Aides neuves** : `tests/helpers/sm30-*` (aucune pour l'instant).
- **Documentation** : cette fiche.
- **Interdit** : tout fichier de produit (`src/**`), tout essai existant. **Un défaut du produit est une Demande ci-dessous** (étape du §39, attendu, constaté, essai qui le montre, correctif proposé) ; l'essai concerné est marqué `test.fail` avec la Demande en commentaire, pour qu'il devienne rouge le jour où le défaut est corrigé. SM-29 (parallèle) change les écrans : sélecteurs par rôle et nom accessible ; ORCH résout à la fusion.
- **Contrôle des chevauchements** (`docs/chantiers/controle/PROCEDURE.md`, moment A) : voir « Journal », étape 0.

## Cartographie de départ ([V lu] sur le code à `bfb358b4`)

1. **Aucun essai de SM-30 n'existe** : `git fetch --all --prune`, puis `git branch -a` : seules `claude/scr-integration` et cette branche ; `ls tests/**/sm30*` : rien.
2. **Les écrans réels** (les mots viennent des essais verts des lots, relus ici) :
   - Création : page « Méthodes » → [Créer avec un assistant] → « Créer ma méthode », 7 pages (« Page ‹n› sur 7 ») : nom et « À quels projets », étapes (une par ligne), validations (case « Valider l’étape « X » » + « Nom du point »), documents (nom, étape, « Obligatoire »), réunions, niveaux (criticité), règles de la méthode par modèles (seuls « Criticité » et « Point » sont offerts : les autres modèles sont indisponibles tant que la méthode n’a pas la question (message de l’écran)). [Créer et essayer ma méthode] écrit un brouillon (`methods.createDraft`), jamais une publication. Le brouillon s'ouvre dans l'éditeur (`DraftEditor.tsx` : onglets « Général », « Champs du projet », « Étapes », « Modules »…). Les validations de l'assistant sont des **points d'étape** (`points[]`, niveau « Obligatoire »), non des sorties d'étape.
   - Éditeur : frise « Frise des étapes » (bouton par étape « 1. Demande »), panneau « Étape ‹nom› » : points, « Ajouter un document », « Ajouter une réunion » ; onglet « Champs du projet » : questions de la méthode + région « Règles de la méthode » (« Ajouter une règle de la méthode », liste « Choisir un modèle de règle de la méthode », « Dupliquer… », « Retirer… »). Région « Problèmes de la méthode » : « ‹n› problèmes détectés : ‹b› bloquant, ‹v› à vérifier » (`issue-text.ts`), une ligne et un bouton « Aller à… » par problème.
   - Essai : [Essayer ma méthode] → fenêtre « Essayer ma méthode », onglets « Scénarios » (régions « Scénario 1 », « Scénario 2 », « Ajouter un scénario », « Différences entre les scénarios ») et « Cartes » ; aucun appel d'API, aucun projet (espion côté processus principal, `sm23-essai-scenarios.spec.ts`).
   - Publication : [Publier…] → « Publier « ‹nom› » version ‹v› » ; bouton « Publier définitivement la version ‹v› [malgré ‹n› points à vérifier] » ; bloc « Ce qui change » dès la 2ᵉ version (SM-16).
   - Projet : « Nouveau projet » (méthode, puis nom + questions de la méthode, puis éléments de départ) ; onglet « Étapes et jalons » (documents attendus `[data-expected-documents]`, réunions `[data-expected-meetings]`, « Décider le jalon… », « Décider le point « X »… ») ; onglet « Fiche projet » : « Ce projet suit la version 1.0.0 de « ‹méthode› ». La version 1.1.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version. », [Comparer avec un autre projet…] (E18), [Examiner la migration vers ‹v›] (E16), tranches « À compléter » / « Non applicable : projet géré sous la version ‹v› », [Migrer vers la version ‹v›], [Repasser en « À compléter »], [Annuler la migration].
3. **Appels du pont** employés par les essais (déjà éprouvés par les essais des lots) : `methods.createDraft / updateDraft / publish / get / list / importDefinition`, `projects.create / update / get / list / resolutions`, `phases.decide / overview`, `items.create / transition / list`, `history.list`, `meetings.addParticipant`.
4. **Tests B à F** : B (comprendre la structure) = frise + panneau d'étape + points + documents + réunions sans ouvrir un onglet des Réglages ; C (règle sans syntaxe) = région « Règles de la méthode », « En clair : … », aucune clé technique ; D (essayer sans vrai projet) = `total_changes` inchangé (essai d'intégration) + aucun appel d'écriture (espion) ; E (comprendre un refus) = bloquant cliquable, bouton de publication désactivé avec sa phrase ; F (nouvelle version, projets intacts) = A reste en 1.0.0, comparaison A/B, migration.

## Les 20 étapes du §39, une par une (écran ; appel ; ce que l'essai constate)

Colonnes : **écran réel / appel** ; **attendu** (source) ; essai.

| # | Étape | Écran réel et appel | Attendu (source) |
|---|---|---|---|
| 1 | Créer une méthode | Méthodes → [Créer avec un assistant], page 1 « Nom de la méthode » = « Méthode Atelier » ; `methods.createDraft` à la fin | Brouillon 1.0.0 créé, rien publié (SM-25) |
| 2 | 4 étapes | Page 2, « Vos étapes, une par ligne » ; aperçu « Demande → Étude → Réalisation → Bilan (4 étapes) » | 4 étapes dans l'ordre (PARCOURS §2) |
| 3 | 2 points de validation | Page 3 : « Validation de l’étude » (Étude), « Recette prononcée » (Réalisation) | 2 points, Demande et Bilan n'en ont pas (PARCOURS §2). **Écart connu** : l'assistant crée des points d'étape, PARCOURS §2 parle de sorties d'étape (voir Demande D1 / limite) |
| 4 | 6 documents | Page 4 (5 documents ; « Fiche de risques » et « Guide utilisateur » n'existent qu'en 1.1.0, PARCOURS §2) : Fiche de demande (obl.), Dossier d’étude (obl., demandé pour « Validation de l’étude »), Planning (fac.), Analyse des données personnelles (fac.), Procès-verbal de recette (obl., « Recette prononcée »), Bilan du projet (obl.) | 6 documents (PARCOURS §2) |
| 5 | 2 réunions | Page 5 : Réunion de lancement (Demande), Réunion de bilan (Bilan), facultatives | 2 réunions facultatives |
| 6 | 2 règles | Page 6 niveaux + page 7 modèle « Criticité » (« Criticité élevée » → Réunion de bilan obligatoire) ; puis éditeur « Champs du projet » : 2 questions Oui/Non et 2 règles de la méthode composées par listes (« Données personnelles », « Lancement si fournisseur ») | 3 règles de la méthode de l'Atelier (PARCOURS §2) ; le plan dit « 2 règles » pour l'étape 6 : les trois sont posées, les deux composées à la main sont le cœur de l'étape (écart dit) |
| 7 | Tester | [Essayer ma méthode], onglet « Scénarios », scénario 1 (Standard · Oui · Non) et 2 (Critique · Non · Oui) | Écarts écrits (« obligatoire seulement dans Scénario 1 »…), aucun projet, aucun appel d'écriture (E10, SM-23) |
| 8 | Corriger une erreur (§2) | « Recette prononcée » retiré puis recréé : le Procès-verbal de recette cite un point disparu (état fabriqué par `methods.updateDraft` : l'éditeur, lui, détache le document au retrait, SM-24 D7) ; région « Problèmes de la méthode » → 1 bloquant → [Aller au document] → « Demandé pour » = « Recette prononcée » | De 1 bloquant à 0 bloquant ; bouton « Publier définitivement… » passe de désactivé à actif (E09, E11) |
| 9 | Publier la version 1 | [Publier…] → « Publier définitivement la version 1.0.0 malgré ‹n› points à vérifier » ; `methods.publish` | Version 1.0.0 publiée, jamais avant ; méthode figée (empreinte) |
| 10 | Créer un projet | Projets → « Nouveau projet » : méthode, nom, questions ; **projet A** (1.0.0 ; Élevée, données personnelles Oui, fournisseur Non) | Projet sur 1.0.0 ; « Fiche de demande » à fournir, jamais créée d'office (ARB-R-05) |
| 11 | Utiliser le projet | Onglet « Étapes et jalons » : fournir la Fiche de demande (`items.create` + transition « fait »), passer Demande, puis Étude en cours | Étape en cours = Étude ; Analyse des données personnelles obligatoire (règle) ; passage refusé sans elle (E14) |
| 12 | Modifier la méthode | Méthodes → « Nouvelle version de « Méthode Atelier » v1.0.0 » → brouillon 1.1.0 ; + « Fiche de risques », + « Guide utilisateur », − « Réunion de bilan », règles modifiées | Brouillon 1.1.0 ; 1.0.0 intacte |
| 13 | Publier la version 2 | [Publier…] : bloc « Ce qui change » (+ 2 nouveaux documents, − 1 réunion…) ; publication | 1.1.0 publiée ; « Ce qui change » conforme à PARCOURS §2 (SM-16) |
| 14 | Le projet A reste en 1.0.0 | Fiche projet de A : « Ce projet suit la version 1.0.0 … » ; `projects.get` | Version du projet = 1.0.0 (E15, critère (2)) |
| 15 | Projet B en 1.1.0 | « Nouveau projet » ; **projet B** (1.1.0 ; Standard, Non, Oui) | Projet sur 1.1.0 |
| 16 | Comparer les deux projets | A → [Comparer avec un autre projet…] → « Projet B » | Tableau de comparaison, lecture seule, aucune écriture (E18, ARB-R-14) |
| 17 | Proposer une migration | A → [Examiner la migration vers 1.1.0] (E15 → E16) | Impacts avant ; rien écrit |
| 18 | Afficher les impacts | Boîte : « Ce qui change pour ce projet », garde de SM-06, « L’état d’avant est gardé… » | Éléments restés derrière à trancher un par un ; bouton désactivé tant qu'un élément n'est pas tranché |
| 19 | Migrer volontairement | Tranches, [Migrer vers la version 1.1.0] | A passe en 1.1.0 par choix ; B inchangé |
| 20 | Aucune donnée perdue | Historique, décisions, Journal, documents fournis de A avant/après | Décision de « Demande », documents fournis, historique, Journal (événements d'avant) : identiques ; retour [Annuler la migration] rend A en 1.0.0 |

## Test A et Tests B à F — comment SM-30 les prouve

- **Test A** (ARB-R-13) : e2e `sm30-recette-principale.spec.ts` rejoue le Test A de l'assistant **sur le produit assemblé** avec un compteur d'actions principales (clic qui fait avancer le parcours ; écrire, ajouter, cocher n'en sont pas). Le compte de SM-25 (8) est refait ici de bout en bout et comparé au visé (7) ; seuil `< 10`.
- **Tests B à F** : voir « Cartographie » 4 ; chaque test a son propre `test(...)` nommé « Test B … » à « Test F … ».
- **Chaîne Studio → publication → projet → exécution** : `tests/integration/sm30-chaine-studio-projet.test.ts` (Vitest, harnais `tests/helpers/backend.ts`, sans écran) : méthode Atelier importée, essai sans écriture (`total_changes`), publication, projets A (1.0.0) et B (1.1.0), exécution (documents fournis, point décidé, étape passée), publication 1.1.0 → A reste 1.0.0, migration, données d'avant intactes.

## Critères du plan, un par un (preuve prévue)

1. **20 étapes vertes** : `sm30-recette-principale.spec.ts`, un `test` par étape, dans l'ordre, sur une seule application.
2. **A reste en 1.0.0 après 1.1.0** : e2e étapes 13–14 + intégration (`projects.get` avant/après).
3. **Test A sous 10 actions principales, comptées** : e2e Test A.
4. **Aucune donnée historique perdue** : e2e étape 20 + intégration (comparaison des décisions, éléments, événements du Journal avant/après la migration et après l'annulation).

## Règles de travail

Applique `CLAUDE.md`. Aucun essai vert sans sa mutation constatée rouge puis annulée, notée au journal ; `npm run typecheck` à 0 à chaque commit ; `lint:boundaries`, `lint:overlaps` propres ; apostrophe ’ ; sélecteurs par rôle et nom accessible (SM-29 change les écrans) ; aucune règle métier inventée : un attendu non écrit = proposition réversible dite telle, ou Demande. Lanceur e2e : `node scripts/build.mjs` puis `node scripts/run-e2e.mjs <fichiers>`.

## Demandes

- **D0 — registre** : ORCH inscrit `SM-30-STUDIO-RECETTE` au registre des responsabilités (le contrôle ciblé ne connaît pas le chantier).

(Format : étape du §39 · attendu · constaté · essai qui le montre · correctif proposé.)

## Limites prévues

- **Rien ne sera vu par une personne, rien essayé sous Windows.** Le chiffre du Test A est un compte automatisé sous Linux ; la confirmation par une personne est à SM-34.
- Les écarts entre l'Atelier construit par l'assistant et celui de PARCOURS §2 (points d'étape et non sorties d'étape ; question « Criticité » et non « Criticité du projet ») sont dits au journal ; les comptes de problèmes d'E09 (6 puis 5) sont prouvés par `tests/unit/sm24-e09.test.ts` sur la définition de PARCOURS, ceux de l'écran par la méthode réellement construite.
- L'état de l'étape 8 (point recréé) est fabriqué par `methods.updateDraft` : l'éditeur détache le document au retrait d'un point.

## Journal

(Une ligne par étape : SHA, constats [V], rouges constatés avec leur raison, verts à l'écriture avec leur mutation, écarts à la fiche, preuve.)

2026-11-12 — **Étape 0**. Départ `bfb358b4`, branche `claude/sm-30-studio-recette`. Fiche écrite sur le code réel avant tout essai. `npm ci` et `node scripts/build.mjs` : réussis. Lanceur e2e vérifié sur `sm25-assistant.spec.ts` : 2 verts. Contrôle des chevauchements : voir la ligne suivante.
Contrôle des chevauchements (moment A) : `git fetch --all --prune` fait ; `node scripts/controle/check-overlaps.mjs --chantier SM-30` répond « Chantier inconnu » (SM-30 n'est pas au registre ; **Demande D0 : ORCH inscrit la ligne `SM-30-STUDIO-RECETTE`**, fichiers `tests/e2e/sm30-*`, `tests/integration/sm30-*`, `tests/helpers/sm30-*`) ; `npm run lint:overlaps` : « aucun chevauchement trouvé » ; `npm run lint:boundaries` : conformes. Aucune fonction du registre n'est reprise : le lot n'écrit que des essais.
