# 02 — Modèle de données

- **Objet** : décrire ce que le Studio stocke (tables, colonnes, déclencheurs) et la forme d’une définition de méthode.
- **Public** : développeuses et développeurs ; personnes qui relisent une migration ou un fichier d’espace.
- **Fichiers de code concernés** : `src/backend/modules/core/migrations.ts`, `src/backend/modules/core/index.ts`, `src/core/contracts/method.ts`, `src/core/contracts/method-v2.ts`, `src/core/studio/ids.ts`, `src/backend/modules/core/methods.ts`, `src/backend/util/hash.ts`.
- **Base** : tête `e7a4045c5`, relu le 2026-11-12. Légende : `README.md`.

## 1. Une méthode est une donnée

- **[Décision]** « Une méthode est une donnée » (D-133, cité dans `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` §4). La définition est un **texte JSON** sans migration propre : le format 2 n’a ajouté aucune migration de définition (ADR-0019 : « Aucune migration : la définition est un texte JSON »).
- **[Fait vérifié]** Une définition porte `format`, `formatVersion`, `key`, `version`, `name`, `description`, `projectFields`, `objectTypes`, `workflows`, `phases`, `views`, et facultativement `projectForm`, `projectRoles`, `dashboard`, `closure`, `modules` (`src/core/contracts/method.ts:502-531`). Le schéma est strict : une clé inconnue est une faute (`z.strictObject`, `:502`).
- **[Fait vérifié]** Le format 2 ajoute, tous facultatifs : `projectCriticality`, `durationUnit` (`calendar` ou `work`), `deliverableCategories`, `deliverables`, `expectedMeetings`, `conditionalRules` ; l’Étape reçoit `color` et `points[]` (`src/core/contracts/method-v2.ts:213-224`, `:94`). Il n’y a qu’un type structurel, `MethodDefinition`, de `formatVersion` 1 ou 2 (`method.ts:539`, `method-v2.ts:228`).
- **[Fait vérifié]** Deux niveaux de point : `info` et `required` (`method-v2.ts:57`) ; quatre états de point : `undecided`, `approved`, `refused`, `derogated` (`:143`) ; quatre effets de règle : `require`, `make_optional`, `include`, `exclude` (`:179`).
- **[Fait vérifié]** Identifiants des éléments neufs : opaques, tirés au hasard, 64 signes au plus, jamais dérivés d’un libellé (`src/core/studio/ids.ts:2-9`, `:35` ; `method-v2.ts:47`). **[Décision]** ARB-I-12.
- **[Fait vérifié]** Aucune borne de taille dans le schéma ; les bornes vivent à l’écriture (`METHOD_WRITE_LIMITS`, `src/core/domain/method-validation.ts:43-66`) : 100 Étapes, 1 000 documents attendus, 500 règles, 200 réunions attendues, 20 points par Étape, 1,75 Mio de définition canonique.

## 2. Tables

| Table | Créée ou étendue par | Rôle | Repère |
|---|---|---|---|
| `method_versions` | `core.0001` ; colonnes ajoutées par `core.0005`, `core.0011`, `core.0014` | Une ligne par version : `status` (`draft`, `published`, `deprecated`), `origin` (`builtin`, `user`, `imported`), `definition` (JSON), `checksum`, auteur et dates | `migrations.ts:22-36`, `:244-246`, `:337`, `:437-440` |
| `method_draft_archive` | `core.0014` | Brouillons archivés : copie complète, jamais modifiée (déclencheur contre `UPDATE`) ; effacée seulement par sa restauration | `migrations.ts:411-434` ; `methods.ts:729` |
| `projects` | `core.0001` | Épingle la version : `method_key`, `method_version`, clé étrangère vers `method_versions` | `migrations.ts:57-71` |
| `project_phases` | `core.0003` | Une ligne par Étape du projet : `pending`, `active`, `passed` | `migrations.ts:185-194` |
| `milestone_decisions` | `core.0003` ; `core.0015` | Décisions de sortie, de clôture et de point, en ajout seul | `migrations.ts:195-212`, `:463-468` |
| `items.method_element` | `core.0016` | Identifiant du document ou de la réunion attendus que porte un élément | `migrations.ts:471-476` |
| `project_migrations` | `core.0002` ; `core.0011` | Instantané du projet avant un changement de version (`snapshot`, `reverted_at`) ; `from_key`, `to_key` | `migrations.ts:161-176`, `:338-339` |
| `migration_resolutions` | `core.0017` | Décisions « À compléter » ou « Non applicable » sur les éléments restés derrière, en ajout seul | `migrations.ts:486-504` |

- **[Fait vérifié]** Les tables `method_versions` et `method_draft_archive` sont de portée espace ; les quatre tables de projet (`project_migrations`, `migration_resolutions`, `project_phases`, `milestone_decisions`) de portée projet (`src/backend/modules/core/index.ts:44-53`) ; toutes sont répliquées (`index.ts:15-30`).

## 3. Invariants posés par déclencheur

- **[Fait vérifié]** `method_versions_immutable` : hors brouillon, toute modification de `definition`, `checksum`, clé, version, nom, description, origine, auteurs, dates, filiation, identité, note de version ou « À quels projets » est refusée, ainsi que le retour au statut `draft` ; seuls `status` et `deprecated_*` bougent (`migrations.ts:444-457`, version courante issue de `core.0014`). Supprimer une version publiée est refusé (`migrations.ts:50-55`).
- **[Fait vérifié]** `milestone_decisions_no_update` et `_no_delete` : une décision n’est ni modifiable ni effaçable (`migrations.ts:209-212`).
- **[Fait vérifié]** `migration_resolutions_no_update` et `_no_delete` (`migrations.ts:500-503`).
- **[Fait vérifié]** Le journal `events` est en ajout seul (`migrations.ts:149-152`).

## 4. Empreinte et lecture

- **[Fait vérifié]** L’empreinte est `sha256(canonicalJson(valeur))` (`checksumOf`, `src/backend/util/hash.ts:9-11`). À la lecture d’une version non brouillon, l’empreinte relue est comparée à la colonne ; un écart lève `WORKSPACE_INVALID` (`methods.ts:183-186`).
- **[Fait vérifié]** Les méthodes fournies sont installées par `installBuiltins` (`methods.ts:223`, événement `installed` en `:244`) et une version déjà présente n’est jamais remplacée (commentaire `methods.ts:222`).

## 5. Événements du journal

- **[Fait vérifié]** Le service écrit au journal `draft_created` (`methods.ts:524`), `draft_updated` (`:557`), `draft_archived` (`:613`), `restored` (restauration de brouillon, `:734` ; remise en service d’une version, `:984`), `published` (`:939`), `archived` (version archivée, `:963`), `imported` ou `library_added` (`:804`). Le mot « archivée » désigne à l’écran le statut stocké `deprecated` (`src/core/studio/versions.ts:9`).

## 6. Modèle interprété : ce que le moteur lit

- **[Fait vérifié]** Le moteur ne lit pas la forme stockée mais un `MethodModel` (`src/core/domain/method-reader.ts:262-276`) : `formatVersion`, `durationUnit`, `projectCriticality`, `phases`, `closure`, `deliverableCategories`, `deliverables`, `expectedMeetings`, `conditionalRules`.
- **[Fait vérifié]** Chaque notion du format 2 reçoit une valeur par défaut : unité en jours du calendrier, niveau `required`, `appliesByDefault` vrai, `derogable` faux, tableaux vides (`method-reader.ts:278-289`, `:303-315`). Une sortie du format 1 devient donc un point « obligatoire » qui garde son exception justifiée (`method-reader.ts:238-251`).
- **[Fait vérifié]** Le modèle porte la définition stockée sans la copier ; il est mis en cache par définition (`WeakMap`, `method-reader.ts:291`, `:298-299`, `:317`).
- **[Décision]** Le modèle interprété n’est jamais rendu par l’API ; l’API, le Studio, la copie, l’export et l’empreinte lisent la définition stockée, jamais complétée de valeurs par défaut (ADR-0019, « Deux accès »).

## 7. Ce qui n’est pas stocké

- **[Décision]** Les obligations (document fourni, réunion tenue, point manquant) ne sont **jamais stockées** : elles se calculent à chaque lecture (ADR-0021, ADR-0025 ; ARB-R-05). Les migrations `core.0015` à `core.0017` n’ajoutent donc que des identifiants et des décisions, pas d’état d’obligation (descriptions : `migrations.ts:464-465`, `:472-473`, `:480-481`).
- **[Fait vérifié]** L’identité d’une méthode (`method_uid`), sa filiation (`derived_from_key`, `derived_from_version`), la note de version et « À quels projets » sont des colonnes de la version, hors définition (ADR-0022 « Contexte » ; colonnes en `migrations.ts:337`, `:437-440`).

## Limites et points ouverts

- **[Point ouvert]** Le nom, la description et l’origine sont protégés par le déclencheur depuis `core.0014` ; `docs/studio/STUDIO_ARCHITECTURE.md` §4 (base antérieure) disait le contraire. Seul le code fait foi.
- **[Non vérifié]** Aucune ouverture réelle d’un fichier d’espace SQLite n’a été faite pour cette page ; le schéma est lu dans `migrations.ts`, non interrogé.
- **[Non vérifié]** Les tables des autres modules (documents, réunions) qui référencent un document ou une réunion attendus (`document_template_links`, ADR-0024, `documents.0005`) ne sont pas décrites ici.
- **[Point ouvert]** L’ADR-0026 est marqué « numéro proposé, ORCH le renumérote » (`docs/ARCHITECTURE_DECISIONS.md:501`) ; aucune table n’y est ajoutée.
