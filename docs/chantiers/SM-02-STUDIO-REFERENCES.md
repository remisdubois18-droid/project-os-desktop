# SM-02-STUDIO-REFERENCES — Références de non-régression, espace de référence, banc de mesure et relevés de départ du Studio

- **Branche** : `claude/sm-02-studio-references` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-02-STUDIO-REFERENCES` (lot SM-02 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-02 »).
- **UC** : aucun UC construit ; préparation de la non-régression du moteur de méthodes (UC-07 à UC-14) avant tout changement du moteur (mission du Studio §33, §36 à §40).
- **Décisions** : D-133, D-139 (la non-régression porte sur les **19 méthodes fournies**, pas sur une méthode DSI), D-141 (documents du Studio cohérents, `docs/studio/phase0/COHERENCE_V2.md`).
- **Estimation** : 12 à 25 $ [H]. **Aucun fichier de `src/` modifié.**

## Mission

Lis la section « SM-02 » du plan, `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`, `docs/studio/STUDIO_CURRENT_STATE.md` (méthodes fournies, impasses P1, R1, R2, performance) et les sondes de la Phase 0 (`docs/studio/phase0/sondes/LISEZMOI.md`, `relecture/impasses.relecture.test.ts`, `perf.ts`, `perf-resultats.txt`, `robust2.ts`).

**Étape 0** (aucune modification) : SHA ; liste exacte des 19 méthodes fournies (`src/core/methods/builtin/**`, `src/core/methods/library/**`, clé et version de chacune) ; ce que le moteur en tire aujourd'hui (étapes, jalons, prérequis, livrables, réunions, criticité, règles, simulation) et par quelles fonctions ; écris-le au journal.

**Étape 1 — références** : `tests/integration/sm02-reference.test.ts` fige, pour chacune des 19 méthodes, ce que le moteur en tire, dans `tests/fixtures/studio-reference/*.json` ; un registre `tests/fixtures/studio-reference/ECARTS.md` (vide au départ) ; un script `scripts/fixtures/regenerer-reference-studio.mjs` qui régénère la référence et **échoue** si elle change sans ligne dans `ECARTS.md`. Critère : la référence est identique deux fois de suite.

**Étape 2 — impasses** : `tests/integration/sm02-impasses.test.ts` convertit P1, R1 et R2 des sondes en essais qui **constatent** l'impasse d'aujourd'hui (`canClose` faux, `blocking` vide) ; ils seront inversés par le lot SM-06 qui corrige le défaut.

**Étape 3 — espace de référence** : `scripts/fixtures/espace-reference.mjs` fabrique, avec le code de la tête actuelle (avant toute migration du Studio), un espace de référence « avant Studio » rangé dans `tests/fixtures/espace-reference/` (petit, sans donnée personnelle) ; un essai montre qu'il se restaure dans un dossier vide.

**Étape 4 — banc de mesure** : `tests/fixtures/studio-volumineuse.ts` (générateur du jeu §33 : 30 étapes, 200 livrables, 100 règles, 50 réunions, plusieurs niveaux de criticité ; ×1 et ×3) repris de `perf.ts` ; `tests/qualite/studio-performance.spec.ts` mesure l'ouverture du Studio, le chargement de la grosse méthode, la validation et la simulation, et l'ouverture d'un projet qui l'utilise. Les mesures ne sont pas des seuils durs tant que le plan ne les fixe pas : écris-les.

**Étape 5 — relevés** : dans `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` (section des mesures et relevés uniquement) : mesures (poste, date, tête), tableau « essai → lot » (dont les quatre essais `?raw` du Studio et les e2e du Studio), relevé d'accessibilité et de petit écran de l'état actuel (clavier, focus, contraste, zoom 200 %, 1024×640, 1366×768), fait avec Playwright déjà installé.

**Étape 6 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest des essais `sm02-*` deux fois, vitest complet ; `git diff --stat origin/claude/scr-integration -- src` **vide** ; e2e : seulement `tests/qualite/studio-performance.spec.ts` et les e2e du Studio (`grep -l -i studio tests/e2e/*.spec.ts`) pour vérifier que rien n'a bougé. Journal, limites.

## Fichiers attribués (seuls modifiables)

- Nouveaux : `tests/integration/sm02-reference.test.ts`, `tests/integration/sm02-impasses.test.ts`, `tests/integration/sm02-espace-reference.test.ts`, `tests/fixtures/studio-reference/**`, `tests/fixtures/espace-reference/**`, `tests/fixtures/studio-volumineuse.ts`, `scripts/fixtures/regenerer-reference-studio.mjs`, `scripts/fixtures/espace-reference.mjs`.
- `tests/qualite/studio-performance.spec.ts` (uniquement ce fichier neuf ; dossier du chantier Q ; passage accordé le 2026-11-04 par ORCH, annonce au journal de Q).
- `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` (uniquement la section des mesures et relevés ; documents du Studio, SM-01 clos ; passage accordé le 2026-11-04 par ORCH).
- `docs/chantiers/SM-02-STUDIO-REFERENCES.md` (cette fiche).

**Jamais** : `src/**`, ni un essai existant (s'il faut en changer un, écris une Demande).

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-142, demande du propriétaire « lance CAL-b et SM-02 en parallèle »). CAL-b tourne en parallèle (module `workcal`, contrats, catalogue, migrations figées) : n'y touche jamais. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : dates injectées, jamais d'essai dépendant du jour ni qui fige des totaux de tout le produit ; pousse souvent, la machine peut redémarrer.

2026-11-04 — **Étape 0** (aucune modification). Base : `claude/scr-integration` = `9b17250eb7e11b86e199929602de7ae78a78c03b`, branche `claude/sm-02-studio-references` créée à ce SHA. **19 méthodes fournies** [V lu] : `BUILTIN_METHODS` (`src/core/methods/builtin/index.ts`) en compte 11 — `builtin.simple` 1.6.0, 1.3.0, 1.2.0, 1.1.0, 1.0.0 ; `builtin.phases` 1.3.0, 1.0.0 ; `builtin.blank` 1.1.0, 1.0.0 ; `builtin.board` 1.0.0, 1.2.0 — et `METHOD_LIBRARY` (`library/index.ts`) en compte 8, toutes en 1.0.0 : `pret.etapes`, `pret.iterations_courtes`, `pret.flux`, `pret.cycle_v`, `pret.services`, `pret.agile`, `pret.cinq_temps`, `pret.hybride`. Ce que le moteur en tire, et par quoi : validité et problèmes (`validateMethodDefinition`) ; alertes de simulation (`simulateMethod`) ; étapes, jalons de sortie, clôture et prérequis (`core/domain/phases.ts` : `evaluateMilestone`, `evaluatePhaseCheck`, `suggestMilestoneDates` ; service `backend/modules/core/phases.ts` : `overview`, `closureOverview`, `sync`) ; livrables et documents (`typesWithTrait`) ; réunions (`resolveMeetingsConfig`) ; éléments de départ (`starterItems`, `starterPublicationIssues`) ; règles de type (`objectTypes[].rules`) ; empreinte (`checksumOf`). **Criticité : le moteur v1 n'en tire rien** (aucune fonction ne lit une criticité de méthode ; seuls des champs libres nommés ainsi, relevés tels quels dans la référence).
2026-11-04 — **Étape 1** : `tests/integration/sm02-reference.test.ts`, `tests/fixtures/studio-reference/` (19 `*.json`, `calculer-reference.ts`, `ECARTS.md` vide), `scripts/fixtures/regenerer-reference-studio.mjs`. Preuves : référence identique deux fois (calcul en double dans l'essai, puis script relancé : « Référence inchangée ») ; fichier altéré à la main → script code 1, ligne attendue affichée, rien écrit ; ligne d'`ECARTS.md` portant l'empreinte du nouveau contenu → réécriture acceptée (essai défait ensuite, fichier identique à l'original par `cmp`). Commit `dbc69ce`.
2026-11-04 — **Étape 2** : `tests/integration/sm02-impasses.test.ts` : P1, R1, R2 constatées (`blocking` vide, `canClose` faux, clôture non dérogeable, étape « à venir » jamais passée, plus d'étape courante en R1) ; SM-06 les inverse. Commit `ad6008e`.
2026-11-04 — **Étape 3** : `scripts/fixtures/espace-reference.mjs`, `tests/fixtures/espace-reference/` (`espace-avant-studio.zip` 59 Ko, `contenu.json`, `construire.ts`), `tests/integration/sm02-espace-reference.test.ts` : sauvegarde réelle (`backup.create`) d'un espace à 4 projets et 14 versions de méthode, 104 migrations dont `core.0013` et aucune `core.0014`+ ; restauré dans un dossier vide existant puis dans un dossier neuf, mêmes projets, éléments, étapes, empreintes de méthodes ; dossier non vide refusé. Version installée chez le propriétaire : « aucune » selon D-145 (tête `b23c85c`, arrivée pendant la session, documents seulement) — pas d'espace « de la version installée » à fabriquer (ARB-E-05 levé ; l'espace ci-dessus est l'espace « avant Studio » de la tête). Commit `87b0e64`.
2026-11-04 — **Étape 4** : `tests/fixtures/studio-volumineuse.ts` (jeu §33 ×1 et ×3, deux formes, repris de `perf.ts`), `tests/qualite/studio-performance.spec.ts`. Constat : le ×3 complet dépasse les plafonds actuels de 50 réunions et 50 éléments de départ (brouillon à 2 erreurs bloquantes) ; variante « modules à 50 » ajoutée pour mesurer. Commits `d3eaab4`, `8711218`, `94c57b4`.
2026-11-04 — **Étape 5** : section 13 de `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` (mesures, seuils proposés [H], « essai → lot » [P], relevé d'accessibilité et de petit écran) ; deux passages du banc, relevé identique.

2026-11-04 — **Étape 6 (preuve)** : `npm run typecheck` code 0 ; `npm run lint:boundaries` « conformes » ; `npm run lint:overlaps` « aucun chevauchement trouvé » ; `node scripts/controle/check-overlaps.mjs --chantier SM-02-STUDIO-REFERENCES` : 0 bloquant, 9 à examiner (attribution à Q de `studio-performance.spec.ts`, accordée par ORCH le 2026-11-04 ; UC-07 à UC-14 partagés sans découpage au registre), verdict « vérification incomplète » à cause d'une note préexistante (fiche UC08 sans section « Fichiers attribués »). `npx vitest run tests/integration/sm02-reference.test.ts tests/integration/sm02-impasses.test.ts tests/integration/sm02-espace-reference.test.ts` **deux fois** : 3 fichiers, 11 essais réussis chaque fois. `npx vitest run` complet : 1 198 fichiers réussis, 6 en échec, 19 essais en échec sur 12 917 (12 750 réussis) — tous dans les échecs connus du conteneur, aucun dans un essai SM-02 : `documents-one` (4), `formats-pieces` intégration (1) et unitaire (1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2) ; lecteur OneNote facultatif absent, **dit, pas corrigé**. `git diff --stat origin/claude/scr-integration -- src` **vide** (tête `b23c85c` récupérée en fin de session) et `git diff --name-status 9b17250 HEAD` : seuls des fichiers neufs attribués et les deux documents attribués modifiés ; aucun essai existant changé. E2E : `node scripts/run-e2e.mjs $(grep -l -i studio tests/e2e/*.spec.ts)` : **34 réussis, 0 échec** (29 fichiers) ; `tests/qualite/studio-performance.spec.ts` : 2 réussis, deux fois (39,3 s et 37,3 s).

2026-11-04 — **Intégration et clôture par ORCH (D-148)** : fusion avec SM-03 et SM-01B sans conflit ; vérification sur le produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet (seul échec permanent `formats-matrix`) ; aucun fichier de `src/` modifié, e2e complet non rejoué (produit inchangé). Chantier clos ; les références servent à SM-04 et suivants.

## Demandes au coordinateur

**Demande 1 — budget de STATUS.** Le critère (3) de SM-01 plafonne `STUDIO_DEVELOPMENT_STATUS.md` à 16 000 caractères ; il en comptait 15 992. La section 13 exigée par cette fiche (mesures, « essai → lot », relevé d'accessibilité) le porte à environ 20 500 (`LC_ALL=C.UTF-8 wc -m`). Je n'ai pas pu toucher à un autre fichier : à ORCH de relever le plafond de STATUS, ou de déplacer la section 13 dans un document de mesures (fichier non attribué à SM-02). Aucun test ne vérifie ce plafond à ce jour.
**Demande 2 — seuils [H].** Seuils proposés dans la section 13 (environ 5 fois la mesure) : à confirmer ou corriger par ORCH avant que SM-12, SM-14 et SM-22 s'y réfèrent (« sous le seuil de SM-02 »).
**Demande 3 — « essai → lot » [P].** Le rattachement des essais aux lots est tiré du plan et de l'en-tête de chaque essai ; à relire par ORCH (en particulier `stu-depart` → SM-24, `dashboard` et `project-form` → SM-13).
**Demande 4 — bornes ×3.** Le jeu ×3 complet dépasse les plafonds actuels de 50 types de réunion et de 50 éléments de départ (brouillon à 2 erreurs bloquantes ; import accepté avec avertissements). Information pour SM-04 (ARB-I-19) : rien à faire dans SM-02.
**Demande 5 — emplacement du relevé d'accessibilité.** La fiche n'attribue qu'un fichier neuf dans `tests/qualite/` (`studio-performance.spec.ts`) : le relevé d'accessibilité et de petit écran en est le second test, pour rester reproductible sans fichier hors attribution. À ORCH de confirmer ou de demander son déplacement.

## Limites

- [V exécuté] Linux (conteneur), 4 cœurs, postes simulés ; **rien sous Windows, rien vu par une personne** ; aucune capture. Le relevé d'accessibilité est automatique (Tab, styles calculés, contraste de texte WCAG AA, fenêtre redimensionnée, zoom Electron à 2) : ni lecteur d'écran, ni flèches de la liste d'onglets, ni contraste des icônes et bordures, ni défilement vertical ; un contrôle « hors fenêtre » peut être atteint par un défilement interne (non vérifié).
- La référence fige ce que les **fonctions du noyau et l'API** rendent aujourd'hui pour les 19 méthodes (validation, simulation, jalons, évaluation sur projet vide, dates suggérées avec une création injectée au 2026-01-05, réunions, éléments de départ, projet neuf par l'API) : elle ne prouve pas les écrans. Pas de plan de migration par méthode (SM-06 le fera avec ses cas).
- Les mesures d'écran du chargement de l'éditeur, de l'onglet « Simulation », de « Essayer ma méthode » et de l'import sont à **un seul essai** ; les mesures changent d'un passage à l'autre (jusqu'à 1,5 fois sur l'import) et ne se comparent qu'à poste égal. Aucun seuil dur : garde-fou de 60 s seulement.
- L'espace « avant Studio » est une archive non reproductible octet pour octet (identifiants et horodatages de l'espace) : `espace-reference.mjs` refuse d'écraser sans `--forcer` et refuse de fabriquer si la tête porte `core.0014` ou plus. Aucun espace « de la version installée » : le propriétaire n'en a aucune (D-145).
- Échecs connus du conteneur, non corrigés : voir étape 6. `formats-matrix` échoue aussi (D-134/D-138).
- Budget de STATUS dépassé (Demande 1). `npm run check` complet non relancé tel quel : ses quatre parties (typecheck, frontières, chevauchements, vitest) ont été lancées une à une ci-dessus.
- Décisions ouvertes : Demandes 1 à 5 ; seuils [H] et « essai → lot » [P] à confirmer. Aucune décision métier prise.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Restitution : fichiers, commandes et résultats, limites, décisions ouvertes.
