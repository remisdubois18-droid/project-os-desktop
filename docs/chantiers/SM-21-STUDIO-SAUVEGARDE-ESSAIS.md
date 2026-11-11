# SM-21-STUDIO-SAUVEGARDE-ESSAIS — Sauvegarde, restauration, mise à jour (essais) (§30, §43, §44)

- **Branche** : `claude/sm-21-studio-sauvegarde-essais` (depuis la tête de `claude/scr-integration`, **`8714b3ed`** [V exécuté, `git rev-parse HEAD` : SM-10 à SM-18 et SM-33 intégrés, D-197]).
- **Identifiant de chantier** : `SM-21-STUDIO-SAUVEGARDE-ESSAIS` (lot SM-21 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-21 », critères (1) à (5) ; §3.2 (socle d'essais, critère (J)), §3.3 (migrations à sens unique, copie avant la mise à jour) ; ligne « SM-21 » d'`docs/studio/phase0/ARBITRAGE.md` § Lots (`:315`) ; ARB-R-09 (`:138`) ; acceptation (6) de SM-05 (`:254`), « les erreurs de migration, d'import, de sauvegarde et de validation écrivent chacune une ligne, posée par le lot qui touche la fonction (SM-10, SM-18, SM-21, SM-26) »).
- **UC** : UC-03 (sauvegarde, restauration), UC-42 (donner puis reprendre : colonnes neuves), UC-13 (versions, brouillons archivés). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-133 (une méthode est une donnée ; ne rien supprimer) ; D-145 (espace « avant Studio », ARB-R-09) ; D-147 et D-197 (autonomie d'ORCH ; SM-19 et SM-21 lancés en parallèle, SM-21 sous Sonnet) ; Q-FORMAT [D] (migration à sens unique).
- **Dépendances** : SM-17 (clos, D-195) ; SM-11 (`core.0014`), SM-14 (`core.0015`), SM-17 (`core.0016`) intégrés. SM-19 (liens de modèles) **en cours** : non présent sur cette base. SM-34 rejoue.
- **Estimation** : 8 à 15 $ [H] (plan).
- **Nature du lot** : **il n'écrit que des essais**. Aucun fichier de `src/` ne change sans Demande. Un essai qui révèle un défaut du code reste **rouge**, marqué comme tel dans la fiche (jamais ignoré, jamais désactivé), avec le défaut décrit et un correctif proposé en Demande ; ORCH tranche à l'intégration.

## Cartographie de départ ([V] lu à `8714b3ed`)

- **Migrations du noyau** `src/backend/modules/core/migrations.ts` : `core.0014_method_draft_archive` (:405 ; table `method_draft_archive`, colonnes `release_note`, `applies_to`, `method_uid`, `derived_from_version` de `method_versions`), `core.0015_decision_point_key` (:463 ; `milestone_decisions.point_key`), `core.0016_item_method_element` (:471 ; `items.method_element`). Dernière migration du noyau d'avant Studio : `core.0013_project_trash` (:397).
- **Application des migrations** `src/backend/db/migrations.ts` : `appliedMigrations` (:29), `pendingMigrations` (:35) et `migrate` (:51) refusent un espace plus récent (`WORKSPACE_TOO_NEW`, sens unique) ; `migrate` applique tout dans **une transaction** (`db.transaction`, retour arrière entier si une migration lève).
- **Ouverture** `src/backend/workspace/manager.ts` `open` (:236) : verrou, `PRAGMA quick_check`, contrôle d'intégrité, puis `pendingMigrations` (:287) ; si des migrations attendent, chaque crochet `beforeMigrate` (:292-301) est **attendu avant toute modification**, puis `migrate` (:318). Un échec du crochet ou de `migrate` annule l'ouverture.
- **Sauvegarde automatique** `src/backend/modules/backup/index.ts` : `backupBeforeMigrate` (:112) écrit `avant-migration-<horodatage>.posbackup` dans le sous-dossier automatique (`autoDir`), raison `before-migration`, migrations en attente au manifeste ; en cas d'échec, le sous-dossier créé est supprimé et l'erreur est expliquée (`systemFailure`, `VALIDATION`/`CANCELLED`) ; crochet déclaré :278 ; liste `backup.listAutomatic` (:418).
- **Sauvegarde manuelle, inspection, restauration** `backup/index.ts` : `backup.create` (:310, `createArchive`), `backup.inspect` (:351), `backup.restore` (:357, `restoreArchive`, dossier vide ou inexistant, copie facultative). `backup/archive.ts` : `summarize` (:86) compte `projects`, `items`, `links`, `proposals`, `methods` (lignes de `method_versions`), `events`, `lastEventSeq`, `files` ; **il ne compte ni les brouillons archivés, ni les décisions de points, ni `items.method_element`** : ces nombres et leurs empreintes doivent donc être lus **dans la base restaurée** par l'essai. `createArchive` :501, `inspectArchive` :814, `restoreArchive` :897.
- **Journal technique** `src/backend/app/tech-log.ts` : `logTech` ; appelants lus : `api/dispatcher.ts:51` (**seulement** une traduction en `INTERNAL`), `core/methods.ts:197-205` et `:839`, `projectfile/verify.ts:453`, `studio/packs.ts:126-127`. **Aucun appel dans `backup/`, `workspace/` ni `db/`** [V exécuté, `grep -rn logTech src/backend/workspace src/backend/modules/backup src/backend/db` : vide]. L'acceptation (6) de SM-05 attribue pourtant à SM-21 la ligne d'une sauvegarde échouée : voir critère (5), attendu **rouge**.
- **Essais existants relus** (titulaires clos, non modifiés) : `tests/integration/sm11-espace-avant-studio.test.ts` (espace « avant Studio » : copie `before-migration`, méthodes et empreintes de `contenu.json`, brouillon resté brouillon, colonnes neuves nulles ; poste « avant Studio » = registre sans `core.0014`), `backup-interruptions.test.ts` (SIGKILL d'un processus enfant : archive partielle, restauration, ouverture interrompue sur un espace générique), `backup.test.ts`, `backup-restore-*.test.ts`, `stu-migration-copie.test.ts`. **Aucun ne couvre** : la restauration d'un espace portant des objets de Studio (versions neuves, brouillon archivé, documents attendus, décisions de points) avec leurs empreintes ; la mise à jour de l'espace « avant Studio » sans perte **de ses données de projet**, éléments compris ; une migration forcée à échouer sur la copie de cet espace ; la ligne (J) d'une sauvegarde échouée.
- **Espace de référence** `tests/fixtures/espace-reference/` (`espace-avant-studio.zip`, `contenu.json`, `construire.ts`) : fabriqué avant `core.0014` (SM-02) ; décrit par `contenu.json` (projets, étapes, méthodes, empreintes, comptes de `backup.create`). Contient 5 projets, des méthodes d'espace, un brouillon. **Lu seulement.**
- **Aides** `tests/helpers/backend.ts` (`testEnv`), `tests/helpers/journal-technique.ts` (`INJECTION`, `expectNoSensitive`, `definitionV2Essai`), `tests/integration/f1a-montage.ts` (`poste`, `testEnv`), `configureTechLog` / `readTechLog` (`tech-log.ts`).
- **Liens de modèles** : aucun lien de modèle de document n'existe sur cette base (SM-19 en cours, ARB-R-16). Les essais couvrent ce qui existe : la filiation de méthode (`derived_from_key`, `derived_from_version`, `core.0011`) ; le reste est dit dans les limites et à reprendre au rejeu de SM-34.
- **Branches non intégrées** : voir « Chevauchements » ci-dessous.

## Mission

Prouver par essais exécutés que : (a) une sauvegarde d'un espace portant les objets du Studio se restaure en dossier vide avec les mêmes nombres et empreintes ; (b) l'espace « avant Studio » est mis à jour sans perte et, forcé à échouer, reste utilisable avec sa sauvegarde ; (c) une interruption pendant une sauvegarde laisse l'espace utilisable ; (d) une sauvegarde échouée laisse une ligne au journal technique, sans valeur, titre, nom ni chemin.

## Critères du plan, un par un (mot pour mot)

1. **Dossier vide : mêmes nombres et empreintes** (méthodes, versions, brouillons archivés, documents attendus, décisions de points, liens de modèles — ces liens sont faits par SM-19, en cours : couvert ce qui existe sur cette base, le reste dit dans les limites).
2. **Espace « avant Studio » mis à jour sans perte.**
3. **Interruption pendant une sauvegarde : espace utilisable.**
4. **Migration forcée à échouer sur une copie de l'espace « avant Studio » : espace utilisable, sauvegarde présente.**
5. **(J) sur une sauvegarde échouée** : l'erreur provoquée donne une ligne au journal technique, et l'essai d'injection de SM-05, rejoué sur ce point, n'y trouve ni valeur, ni titre, ni nom, ni chemin (§3.2 du plan).

## Fichiers attribués (liste FERMÉE ; tout autre fichier = Demande)

- **Essais neufs** : `tests/integration/sm21-restauration-studio.test.ts` (critères 1, 3, 5), `tests/integration/sm21-mise-a-jour.test.ts` (critères 2, 4).
- **Aide d'essai neuve, seulement si nécessaire** : `tests/helpers/sm21-studio.ts` (construction de l'espace portant les objets du Studio, empreintes lues en base ; fichier sans essai).
- **Documentation** : cette fiche.
- **Rien d'autre.** En particulier : aucun fichier de `src/**`, `docs/DECISIONS.md`, `docs/chantiers/controle/**` (registre : ligne à inscrire par ORCH), `tests/fixtures/**`, `package.json`.

## Chevauchements (procédure CTRL-5)

- Registre `REGISTRE_RESPONSABILITES.md` et `PROCEDURE.md` lus ; la fonction « essais de sauvegarde/restauration du Studio » n'a pas de responsable antérieur ; mes fichiers sont neufs (nom `sm21-*`). Les essais existants de sauvegarde sont **lus, jamais modifiés**.
- SM-19 (en cours) tient `documents/service.ts` et ses essais : aucun chevauchement de fichier ; ses liens de modèles seront rejoués par SM-34.
- Recherche dans les branches non intégrées [V exécuté, `git fetch`, puis `git ls-tree` sur les 411 branches `origin/*` hors `scr-integration`] : **aucune** ne porte un fichier `tests/integration/sm21-*` ; aucune fonction de ce lot n'existe ailleurs.
- `node scripts/controle/check-overlaps.mjs --chantier SM-21-STUDIO-SAUVEGARDE-ESSAIS` : « Chantier inconnu » (la ligne du registre est à inscrire par ORCH, Demande D1) ; le contrôle ne peut donc pas être rejoué par identifiant.

## Règles de travail

Applique `CLAUDE.md`. **Chaque essai vert à l'écriture a sa mutation constatée** (code ou donnée altérée → rouge), notée au journal. `npm run typecheck` à 0 erreur à chaque commit. Aucun essai hors `tests/unit-web` n'importe un module d'écran, ni un module qui importe React ou `api/client.ts`, pas même un type. Postes simulés, jamais deux PC. Un essai rouge pour un défaut du code reste rouge et marqué (jamais `skip`, `todo`, `fails`, ni retrait). Ne commite jamais `.claude/worktrees`. À la fin : `npm run check` (`formats-matrix` : échec connu du conteneur, D-138).

## Journal

- **Fiche** commitée et poussée avant tout code (`5f14e861`).
- **Aide neuve** `tests/helpers/sm21-studio.ts` : espace qui porte les objets du Studio (méthode v2 à deux documents attendus et deux points ; deuxième version publiée avec note ; copie publiée = filiation ; brouillon archivé ; brouillon vivant ; projet, deux documents rattachés dont un fourni « Validé », décision du point « Recette prononcée ») et `empreintesDe` (lignes lues en base, hachées : `method_versions` avec définition et colonnes neuves, `method_draft_archive`, `items` avec `method_element`, `milestone_decisions` avec `point_key`, `projects`).
- **Essais verts, chacun avec sa mutation constatée rouge puis annulée** :
  - (1) « mêmes nombres et empreintes » : donnée altérée (`items.method_element` d'un document remis à NULL dans l'espace restauré) → rouge ; l'essai « témoin » prouve en outre que l'empreinte voit cette perte.
  - (3) arrêt brutal : donnée altérée après la relance (un rattachement effacé) → rouge ; fichier partiel posé à la destination avant le tir → rouge.
  - (2) et (4) : mutations **du code**, chacune annulée par `git checkout -- src` (`git status --short src` vide) : (M1) `core.0016` qui modifie un nom de projet → (2) et (4) rouges ; (M2) `migrate` sans transaction → (4) rouge (table d'essai restée) ; (M3) crochet `beforeMigrate` sauté → (2, copie de sécurité) et (4) rouges ; (M4) `logTech` du répartiteur neutralisé → l'essai « ligne au journal de la migration échouée » rouge.
- **Rouge constaté, défaut du code** : les deux essais (5) (« sauvegarde échouée » manuelle et « sauvegarde de sécurité échouée avant mise à jour »). Raison constatée, pas celle d'un essai mal écrit : l'appel échoue bien (`VALIDATION`, expliquée), la base reste inchangée, mais **le journal technique est vide** (`journal= ""` relevé). Voir Demande D2.
- **Écart de harnais, dit** : le coffre des secrets d'un poste simulé est propre à chaque instance d'application ; la sauvegarde de sécurité produite par un premier poste n'est donc pas relisible par un second du même dossier de réglages. L'essai (4) la relit par le poste qui l'a produite ; ce n'est pas un défaut du produit (le coffre réel garde la clé).
- **Rien dans `src/`** : `git diff --stat origin/claude/scr-integration -- src` vide à la fin.

## Restitution

**Critères, un par un** (« vérifié sous Linux, par essai exécuté, postes simulés ») :
1. **Restauration dans un dossier vide** : **vert** — `sm21-restauration-studio` : méthodes et versions (définition, empreinte, note, filiation), brouillon archivé, documents attendus (`items.method_element`), décisions de points (`point_key`), projets : mêmes nombres et mêmes empreintes sur un autre poste, après `backup.inspect` valide ; `summary` du restaurateur égal à celui de la sauvegarde. **Liens de modèles : non couverts** (SM-19 en cours, rien sur cette base).
2. **Espace « avant Studio » mis à jour sans perte** : **vert** — `sm21-mise-a-jour` : chaque ligne des sept tables d'avant lue **dans le fichier de base avant l'ouverture** se retrouve identique après (le journal garde son début), les trois migrations du Studio sont appliquées, les colonnes neuves sont vides, la copie `before-migration` est valide et sans elles, les méthodes retrouvent les empreintes de `contenu.json`.
3. **Interruption pendant une sauvegarde** : **vert** — SIGKILL d'un vrai processus enfant : aucune archive à la destination, un dossier temporaire reste, l'espace s'ouvre (verrou orphelin repris), mêmes empreintes, écriture possible, nouvelle sauvegarde complète, restes supprimés, restaurable avec les empreintes du Studio.
4. **Migration forcée à échouer sur une copie de l'espace « avant Studio »** : **vert** — ouverture refusée, aucune migration du Studio restée, aucune table d'essai (transaction défaite), mêmes lignes ; sauvegarde de sécurité présente, valide, état d'avant ; l'espace s'ouvre ensuite normalement et se met à jour sans perte. La ligne au journal technique d'une migration échouée **existe** (`INTERNAL`, méthode `workspace.open`, sans titre, nom ni chemin).
5. **(J) sur une sauvegarde échouée** : **ROUGE, défaut du code** (deux essais : sauvegarde manuelle vers une destination impossible ; sauvegarde de sécurité impossible avant la mise à jour). Aucune ligne n'est écrite. Demande D2.

**Fichiers** : `docs/chantiers/SM-21-STUDIO-SAUVEGARDE-ESSAIS.md`, `tests/integration/sm21-restauration-studio.test.ts` (4 essais, 1 rouge), `tests/integration/sm21-mise-a-jour.test.ts` (5 essais, 1 rouge), `tests/helpers/sm21-studio.ts`. Aucun fichier de `src/`.

**Commandes et résultats** (Linux, conteneur) :
- `npx vitest run tests/integration/sm21-restauration-studio.test.ts tests/integration/sm21-mise-a-jour.test.ts` : **7 verts, 2 rouges attendus** (les deux (5)).
- `npm run typecheck` : 0 erreur à chaque commit.
- `npm run check` (`npm ci` d'abord) : typecheck, `lint:boundaries`, `lint:overlaps` verts ; tests : **21 échecs sur 14 794** (14 625 verts, 147 ignorés) = **2 rouges de ce lot (défaut D2)** + **19 d'environnement** : `formats-matrix` (échec connu, D-138) et les essais ONE/ODB (`documents-one`, `formats-pieces` ×2, `one-wasm-component`, `one-wasm-parity`), dont la cause lue est l'absence des artefacts de build `build/one/win32-x64/{manifest.json,project-os-one.wasm}`. Non imputables : ce lot n'ajoute que des essais.

**Limites** : voir « Limites prévues » ; en plus : l'arrêt brutal est essayé sur la sauvegarde manuelle d'un espace du Studio, pas sur la sauvegarde de sécurité (couverte pour un espace générique par `backup-interruptions`) ; le coffre réel n'est pas essayé (harnais) ; la restauration en copie (`copy`) et sur un dossier non vide ne sont pas reprises ici (titulaires : `backup-restore-*`).

## Limites prévues

- **Rien vu par une personne, rien essayé sous Windows**, jamais deux vrais PC.
- **Liens de modèles de document** : SM-19 en cours ; seule la filiation de méthode est couverte ici ; à rejouer par SM-34 après intégration de SM-19.
- **Version installée** (ARB-R-09, second espace) : aucun commit de version installée n'a été désigné ; seul l'espace « avant Studio » est essayé.

## Demandes au coordinateur

- **D1 — registre** : ligne `SM-21-STUDIO-SAUVEGARDE-ESSAIS` à inscrire par ORCH (fichiers : les trois de la liste fermée).
- **D2 — défaut : une sauvegarde échouée n'écrit aucune ligne au journal technique** (critère (5) ; acceptation (6) de SM-05, `ARBITRAGE.md:254`). **Constat** : `src/backend/modules/backup/` n'appelle jamais `logTech` ; `api/dispatcher.ts:51` n'écrit que pour `INTERNAL`, or les échecs de sauvegarde sont expliqués (`VALIDATION`, via `systemFailure`, `backup/index.ts:112-200`). Essais rouges : `sm21-restauration-studio` « SM-21 (5) … destination impossible », `sm21-mise-a-jour` « SM-21 (5) … sauvegarde de sécurité impossible ». **Correctif proposé (à décider par ORCH, fichier `src/backend/modules/backup/index.ts`, une ligne par chemin d'échec)** : dans le `catch` de `backupBeforeMigrate` et dans `backup.create`, `logTech({ code: 'BACKUP_FAILED', method: 'backup.create' | 'workspace.open', systemCode })` avec le seul code système (champs de la liste fermée : jamais de chemin ni de message) ; ne rien écrire pour `CANCELLED` (annulation voulue). Les essais passeront alors au vert sans modification (ils acceptent le code `BACKUP_*` ou la méthode).
- **D3 — essais ONE/ODB du conteneur** : 19 échecs d'environnement (artefacts `build/one/**` absents) en plus de `formats-matrix` ; à confirmer par ORCH comme échec connu élargi.

## Clôture (ORCH, 2026-11-11)

Intégré et clos par l'intégration g35 (D-198) ; résultats, réponses aux Demandes et points ouverts : D-198 et `docs/chantiers/controle/revue-2026-11-11-g35-sm20-sm21.md`.
