# 01 — Architecture du Studio de méthodes

- **Objet** : dire où vit chaque responsabilité du Studio (contrat, lecteur, moteur pur, service, fichier d’échange) et comment une méthode va du brouillon au projet.
- **Public** : développeuses et développeurs qui modifient le Studio ; relectrices et relecteurs techniques.
- **Fichiers de code concernés** : `src/core/contracts/method.ts`, `src/core/contracts/method-v2.ts`, `src/core/domain/{method-reader,method-validation,obligations,method-diff,migration}.ts`, `src/core/studio/**`, `src/backend/modules/core/{methods,project-migration,phases,migrations}.ts`, `src/backend/modules/studio/**`, `scripts/check-boundaries.mjs`.
- **Base** : branche `claude/sm-34-studio-release`, tête `e7a4045c5`, code relu le 2026-11-12. Légende des mentions : voir `README.md`.

## 1. Couches et frontières

- **[Fait vérifié]** Les couches sont `core`, `backend`, `main`, `preload`, `renderer`. `core` n’importe que `core` ; `backend` importe `core` et `backend` ; `renderer` importe `core` et `renderer` (`scripts/check-boundaries.mjs:9-15`). Le noyau pur refuse `process.`, `window.`, `document.`, `require(` et `Buffer` (`scripts/check-boundaries.mjs:19`, appliqué en `:102`).
- **[Fait vérifié]** `npm run lint:boundaries` exécuté le 2026-11-12 : « Frontières d’architecture : conformes. »
- **[Fait vérifié]** `npm run typecheck` exécuté le 2026-11-12 : aucune erreur (`tsc -p tsconfig.node.json && tsc -p tsconfig.web.json`, `package.json:14`).
- **[Fait vérifié]** Le noyau du Studio est « logique pure » (`src/core/studio/index.ts:1`) ; le module serveur `studio` n’a aucune migration et ne porte que l’export et l’import de fichiers de méthode (`src/backend/modules/studio/index.ts:12-17`). Les versions et les brouillons sont gérés par le noyau serveur (`src/backend/modules/studio/index.ts:3-4`).
- **[Fait vérifié]** Le dossier `src/renderer/features/studio/` existe (50 entrées). Son contenu n’a pas été relu pour cette page : **non vérifié**.

## 2. Qui fait quoi

| Responsabilité | Où | Repère |
|---|---|---|
| Forme du format 1 | `src/core/contracts/method.ts` | `METHOD_FORMAT_VERSION = 1` (`:23`), `MethodDefinitionSchema` (`:502`) |
| Forme du format 2, par extension du format 1 | `src/core/contracts/method-v2.ts` | `MethodDefinitionV2Schema = MethodDefinitionSchema.extend(…)` (`:213`) |
| Lecteur unique, deux juges | `src/core/domain/method-reader.ts` | `readDeclared` (`:184`), `readDraft` (`:208`) |
| Modèle interprété (pour le moteur) | même fichier | `interpretMethod` (`:297`) |
| Cohérence croisée et bornes d’écriture | `src/core/domain/method-validation.ts` | `validateMethodDefinition` (`:170`), `validateMethodDraft` (`:178`), `METHOD_WRITE_LIMITS` (`:43`) |
| Attendus, règles « Si… alors… », éléments restés derrière | `src/core/domain/obligations.ts` | `resolveRules` (`:567`), `leftBehindOf` (`:793`) |
| « Ce qui change » entre deux versions | `src/core/domain/method-diff.ts` | `diffMethods` (`:69`) |
| Plan de changement de version | `src/core/domain/migration.ts` | `planMethodMigration` (`:120`) |
| Service des versions | `src/backend/modules/core/methods.ts` | `createDraft` (`:384`), `updateDraft` (`:531`), `publish` (`:889`), `deprecate` (`:944`), `reinstate` (`:971`), `importDefinition` (`:747`) |
| Service du changement de version | `src/backend/modules/core/project-migration.ts` | `plan` (`:161`), `migrate` (`:201`), `revert` (`:479`) |
| Décisions d’Étape et de point | `src/backend/modules/core/phases.ts` | `decide` (`:571`) |
| Fichier de méthode (pack) | `src/core/studio/pack.ts`, `src/backend/modules/studio/packs.ts` | `parsePack` (`pack.ts:178`), `exportPack` (`packs.ts:41`), `readPack` (`:318`), `importPack` (`:373`) |

## 3. De la méthode au projet

1. **Créer** : `methods.createDraft` écrit une ligne `draft` ; une copie reçoit la clé source comme parent (`methods.ts:384`, `:492`).
2. **Modifier** : `methods.updateDraft` ; refusé hors brouillon (`methods.ts:531-534`).
3. **Publier** : `methods.publish` revalide, vérifie la barre de publication et fige la version (`methods.ts:889-940`).
4. **Utiliser** : le projet épingle une clé et une version ; le moteur lit la définition stockée (`methods.ts:176-199`, `parseDefinition`).
5. **Changer de version** : `plan`, `migrate`, `revert` (`project-migration.ts:161`, `:201`, `:479`) ; détail en page 04.

## 4. Deux juges, deux accès (ADR-0019)

- **[Décision]** `method-reader.ts` est le seul endroit qui choisit le schéma et appelle `.safeParse` sur un schéma de méthode (ADR-0019 ; ARB-R-06, ARB-I-14 ; en-tête `method-reader.ts:4`). Le juge « tel que déclaré » sert l’import, la bibliothèque, la publication et le fichier du projet ; le juge d’un brouillon admet un membre neuf dans un brouillon déclaré 1 (ADR-0019).
- **[Fait vérifié]** La **définition stockée** est relue sans être rejugée : seul un numéro de format plus récent est refusé (`method-reader.ts:231-233`, `methods.ts:189-194`) ; hors brouillon l’empreinte est comparée à la lecture (`methods.ts:183`). Le **modèle interprété** est réservé au moteur (ADR-0019 ; `MethodService.model`, `methods.ts:271`).
- **[Fait vérifié]** `updateDraft` rejuge par `readDraft` via `draftStructure` (`methods.ts:215-220`).

## 5. Réplication

- **[Fait vérifié]** `method_versions` et `method_draft_archive` sont de portée espace ; `project_migrations`, `migration_resolutions`, `project_phases` et `milestone_decisions` de portée projet (`src/backend/modules/core/index.ts:44-53`).

## 6. Décisions qui fondent cette architecture

ADR-0019 (contrat v2, lecteur unique), ADR-0022 (fichier de méthode v2), ADR-0025 (règles), ADR-0028 (liste unique des contrôles), ADR-0029 (changement de version) : `docs/ARCHITECTURE_DECISIONS.md:256`, `:382`, `:461`, `:518`, `:536`.

## Limites et points ouverts

- **[Point ouvert]** ADR-0019 est « proposée, provisoire jusqu’à SM-34 » : le format 2 reste révisable (ARB-R-11 ; `docs/ARCHITECTURE_DECISIONS.md:258`).
- **[Point ouvert]** `docs/studio/STUDIO_ARCHITECTURE.md` décrit la base `ab4c4d64` ; plusieurs numéros de ligne y ont bougé (exemple relu : `checkCompatibility` est en `projectfile/verify.ts:96`, non `:89-100`). Ne pas s’y fier pour les lignes ; se fier au code.
- **[Non vérifié]** Les écrans (`src/renderer/features/studio/`), le processus principal et les contrats d’API (`src/core/contracts/api/*.ts`) n’ont pas été relus ici.
- **[Hypothèse]** Les repères de ligne de cette page deviennent faux à la prochaine modification des fichiers cités ; les relire avant de s’en servir.
