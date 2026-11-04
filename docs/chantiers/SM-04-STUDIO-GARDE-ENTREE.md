# SM-04-STUDIO-GARDE-ENTREE — Garde d'entrée, bornes et barre unique de publication et d'import des méthodes

- **Branche** : `claude/sm-04-studio-garde-entree` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-04-STUDIO-GARDE-ENTREE` (lot SM-04 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-04 », critères (1) à (10) ; §3.3 « Bornes » et « Relais »).
- **UC** : UC-13 (publication et import de méthodes : partiel, renforcé), UC-42 (relais du fichier du projet : avertissement). Mission du Studio §22, §27, §28, §29.
- **Décisions** : D-133 ; **D-139 Q-RELAIS** (projet repris avec avertissement, méthode « à vérifier », ligne au journal technique du poste) ; D-139 Q-FORMAT ; D-145 ; ARB-R-18 (Journal d'export sans chemin ni nom), ARB-R-20 (clés de champ réservées), ARB-I-19 (bornes) de `docs/studio/phase0/ARBITRAGE.md`.
- **Dépendances** : SM-02 intégré (références des 19 méthodes, `tests/fixtures/studio-reference/**`, `ECARTS.md`) ; F3D intégré ; **file `core/**`** (registre, ligne des fichiers partagés : une tranche à la fois sur `src/backend/modules/core/{methods,project-migration,migrations,handlers,phases,projects}.ts`) : SM-04 la tient pendant le lot ; SM-05 (journal technique) tourne en parallèle : le critère (6) écrit sa ligne par l'interface de SM-05 si elle est intégrée, sinon il est rejoué à l'intégration de SM-05 (à dire au journal).
- **Estimation** : 25 à 40 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-04 du plan, §3.3 et §3.4, ARB-R-18, ARB-R-20, ARB-I-19, `STUDIO_CURRENT_STATE.md` (défauts prouvés : P3 publiable, plantage au-delà de 1 500 niveaux, `filled('constructor')`, blocs invalides importés) et les sondes (`docs/studio/phase0/sondes/`) ; relis les fichiers candidats ci-dessous ; écris au journal la **liste exacte** des fichiers que tu modifieras (choisie dans les fichiers attribués) et la forme retenue.

**Étape 1 — essais rouges d'abord** (`tests/unit/sm04-*.test.ts`, `tests/integration/sm04-*.test.ts`) : les dix critères du plan, chacun constaté rouge sur la base (sauf (7), (9), (10) qui protègent l'existant) : (1) 2 000 niveaux : phrase française, jamais INTERNAL ; (2) clés `__proto__`, `constructor`, `prototype` refusées à toute profondeur ; champ « category » refusé, état « category » accepté ; `filled('constructor')` faux ; (3) méthode v1 du jeu ×3 (`tests/fixtures/studio-volumineuse.ts`) acceptée, au-delà la phrase nomme le genre en trop ; (4) P3 refusée par `methods.publish` ; (5) bloc invalide refusé à l'import, `method_versions` inchangée ; (6) fichier du projet à bloc invalide repris avec avertissement, méthode « à vérifier », ligne au journal technique ; (7) les 19 méthodes : 0 bloquant, mêmes empreintes (référence de SM-02) ; (8) version au plafond réimportée à l'identique ; version de 2 Mio lisible, export refusé par une phrase ; (9) version à clé `__proto__` insérée avant SM-04 : lisible après, son fichier du projet repris ; (10) la référence de SM-02 ne change que par une ligne écrite dans `ECARTS.md`.

**Étape 2 — correction** : garde JSON avant zod dans un fichier neuf `src/core/domain/input-guard.ts` (profondeur 64, tailles, clés interdites) appelée par toutes les entrées de méthode (brouillon, publication, import de pack, fichier du projet) ; `valueOf`/`filled` par `Object.hasOwn` ; barre unique « zéro bloquant » à la publication et à l'import ; bornes ×3 à l'écriture et à l'import, 10 Mio en lecture ; Journal d'export sans chemin ni nom ; [P] `canonicalJson` inchangé (voir plan). Aucune règle de droit changée.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest ciblé `sm04-*` et `sm02-*` puis complet, build, e2e du Studio puis e2e COMPLET. Journal, limites.

## Fichiers attribués (seuls modifiables)

- Nouveaux : `src/core/domain/input-guard.ts`, `tests/unit/sm04-garde-entree.test.ts`, `tests/integration/sm04-garde-entree.test.ts`, `tests/integration/sm04-relais.test.ts`.
- `src/backend/modules/core/methods.ts` (uniquement la barre de publication et les gardes d'entrée ; file `core/**` tenue par SM-04 pendant le lot ; COORD ; passage accordé le 2026-11-04 par ORCH).
- `src/backend/modules/studio/packs.ts`, `src/core/studio/pack.ts` (uniquement la garde d'entrée, les bornes, la barre d'import et le Journal d'export sans chemin ni nom ; COORD, STU clos ; passage accordé le 2026-11-04 par ORCH).
- `src/core/domain/conditions.ts` (uniquement `valueOf`/`filled` par `Object.hasOwn` ; COORD ; passage accordé le 2026-11-04 par ORCH).
- `src/core/domain/method-validation.ts` (uniquement les bornes et clés réservées ; COORD, R ; passage accordé le 2026-11-04 par ORCH).
- `src/backend/modules/projectfile/verify.ts` (uniquement l'avertissement « méthode à vérifier » du relais, D-139 Q-RELAIS ; F1A, F1B clos ; passage accordé le 2026-11-04 par ORCH).
- `tests/fixtures/studio-reference/ECARTS.md` (uniquement des lignes d'écart expliquées ; SM-02, clos à son intégration).
- `docs/chantiers/SM-04-STUDIO-GARDE-ENTREE.md` (cette fiche).

Tout autre fichier (écran du Studio, contrats `src/core/contracts/**`, catalogue) : écris une Demande et continue sans.

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147, D-148) après l'intégration de SM-02. Annonces P-6 écrites (COORD). SM-05 tourne en parallèle (journal technique : `dispatcher.ts`, Aide, éventuellement `index.ts`/`registry.ts`/`catalog.ts`) ; CAL-b sur `workcal` : n'y touche pas. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; essais rouges constatés d'abord ; droit lu puis appel `decisionFor`/`callFor` (D-121) ; aucun essai qui fige des totaux de tout le produit ; pousse souvent.

2026-11-04 — **Étape 0 (aucun code).** Base : tête de `claude/scr-integration` = `282a8b406de74799bbe1d4c6dcc259e0987892ee` ; branche `claude/sm-04-studio-garde-entree` créée là, `npm ci --ignore-scripts`, `ensure-electron`, `build` : verts. `check-overlaps --statique --chantier SM-04-STUDIO-GARDE-ENTREE` : « aucun chevauchement trouvé » (une attribution conditionnelle partagée avec R sur `method-validation.ts`, déjà accordée par ORCH). **Fichiers que je modifierai** (tous attribués) : neufs `src/core/domain/input-guard.ts`, `tests/unit/sm04-garde-entree.test.ts`, `tests/integration/sm04-garde-entree.test.ts`, `tests/integration/sm04-relais.test.ts` ; existants `src/backend/modules/core/methods.ts`, `src/backend/modules/studio/packs.ts`, `src/core/studio/pack.ts`, `src/core/domain/conditions.ts`, `src/core/domain/method-validation.ts`, `src/backend/modules/projectfile/verify.ts`, cette fiche, et `ECARTS.md` seulement si une référence bouge (attendu : non). **Forme retenue** : (a) `input-guard.ts` = profondeur 64, clés interdites, taille, appelé avant zod par `updateDraft`, `publish`, `importDefinition`, `parsePack`, `verify` ; (b) barre « zéro bloquant » = validation + blocs de modules + prérequis impossibles (`milestoneProblems`, P3) + contrôle « erreur » impossible, appliquée à `publish` et à l'import de fichier ou de bibliothèque, **pas** au rejeu ni à l'appel venu de `projectfile.*` (relais, D-139) : `take.ts` et `apply.ts` appellent `importDefinition` et ne sont pas attribués, la distinction se fait donc par `callInfo().method` ; (c) `verify.ts` ajoute l'avertissement « méthode à vérifier » ; (d) la ligne au journal technique du poste est **rejouée à l'intégration de SM-05** (aucun journal technique dans la tête de base) ; (e) `canonicalJson` inchangé. **Point ouvert** : aucune API de « méthode à vérifier » persistante dans les contrats (non attribués) ; l'avertissement passe par `warnings` de l'inspection.

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune règle de droit ni de sécurité affaiblie ; aucun code d'utilisateur exécuté. Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
