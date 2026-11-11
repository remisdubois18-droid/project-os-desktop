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

*(rempli au fil du lot)*

## Restitution

*(remplie à la fin : critères un par un, fichiers, commandes et résultats, limites, Demandes)*

## Limites prévues

- **Rien vu par une personne, rien essayé sous Windows**, jamais deux vrais PC.
- **Liens de modèles de document** : SM-19 en cours ; seule la filiation de méthode est couverte ici ; à rejouer par SM-34 après intégration de SM-19.
- **Version installée** (ARB-R-09, second espace) : aucun commit de version installée n'a été désigné ; seul l'espace « avant Studio » est essayé.

## Demandes au coordinateur

- **D1 — registre** : ligne `SM-21-STUDIO-SAUVEGARDE-ESSAIS` à inscrire par ORCH (fichiers : les trois de la liste fermée).
- Les autres Demandes (défauts révélés par un essai rouge, avec correctif proposé) s'ajoutent ci-dessous au fil du lot.
