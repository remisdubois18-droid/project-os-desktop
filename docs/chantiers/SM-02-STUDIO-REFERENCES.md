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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Restitution : fichiers, commandes et résultats, limites, décisions ouvertes.
