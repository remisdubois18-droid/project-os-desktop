# 04 — Versionnement des méthodes et changement de version d’un projet

- **Objet** : décrire le cycle de vie d’une version (brouillon, publiée, archivée), l’immuabilité, la numérotation, la filiation, les brouillons archivés, puis le changement de version d’un projet.
- **Public** : développeuses et développeurs du service des méthodes et du service de changement de version ; relectrices et relecteurs d’une migration de projet.
- **Fichiers de code concernés** : `src/backend/modules/core/methods.ts`, `src/backend/modules/core/project-migration.ts`, `src/backend/modules/core/migrations.ts`, `src/core/studio/versions.ts`, `src/core/domain/semver.ts`, `src/core/domain/migration.ts`, `src/core/domain/obligations.ts`.
- **Base** : tête `e7a4045c5`, relu le 2026-11-12. Légende : `README.md`. Règles métier : ADR-0029 (`docs/ARCHITECTURE_DECISIONS.md:536`) ; ARB-I-06 pour les brouillons archivés.

## 1. Trois États stockés

- **[Fait vérifié]** `METHOD_STATUSES = ['draft', 'published', 'deprecated']` (`src/core/contracts/method.ts:596`). À l’écran, la colonne « État » dit Brouillon, Publiée, Archivée ; la valeur stockée d’une version archivée reste `deprecated` (`src/core/studio/versions.ts:9`).
- **[Fait vérifié]** Publier : `methods.publish` exige un brouillon, revalide la définition stockée, applique les bornes et la barre de publication, puis passe `status` à `published` avec la note de version (`methods.ts:889-937`). Une publication refusée écrit `PUBLISH_REFUSED` (méthode, clé@version, nombre) au journal technique (`methods.ts:903`).
- **[Fait vérifié]** Archiver une version publiée : `deprecate` exige un motif et l’État `published` (`methods.ts:944-969`) ; la remettre en service : `reinstate` (`methods.ts:971-990`). La définition n’est pas touchée.
- **[Fait vérifié]** Un projet ne peut pas viser une version en brouillon ni une version archivée (`project-migration.ts:166-170`).

## 2. Versions publiées immuables

- **[Fait vérifié]** Déclencheur `method_versions_immutable` : hors brouillon, définition, empreinte, clé, version, nom, description, origine, auteurs, dates, filiation, identité, note et « À quels projets » ne changent plus, et le retour en brouillon est refusé (`migrations.ts:444-457`) ; supprimer une version non brouillon est refusé (`migrations.ts:50-55`).
- **[Fait vérifié]** Au niveau du service : `updateDraft` lève `IMMUTABLE` hors brouillon (`methods.ts:534`) ; une version déjà publiée ne se publie pas deux fois (`methods.ts:892`).
- **[Fait vérifié]** À la lecture, l’empreinte d’une version non brouillon est recalculée et comparée ; un écart lève `WORKSPACE_INVALID` et une ligne `METHOD_ALTERED` au journal technique (`methods.ts:183-186`, `:199-205`).

## 3. Numérotation

- **[Fait vérifié]** Une nouvelle version d’une méthode de l’espace prend la mineure suivante du maximum des versions de la clé, brouillons compris (`methods.ts:424-427` ; `bumpMinor`, `src/core/domain/semver.ts:15`). Une version déjà prise est un conflit (`methods.ts:461`).
- **[Fait vérifié]** Publier exige une version strictement supérieure à la dernière version diffusée (`methods.ts:926-929`).
- **[Fait vérifié]** Une méthode fournie (`builtin.`) ou prête à l’emploi (`pret.`) se copie sous une nouvelle clé ; seule une méthode de l’espace reçoit une nouvelle version (`methods.ts:420-421`).

## 4. Brouillons archivés

- **[Décision]** Rien n’est supprimé : un brouillon abandonné va dans une table d’archive et se restaure (ARB-I-06 ; D-133, cité dans `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` §4).
- **[Fait vérifié]** L’ancien appel `methods.deleteDraft` **archive** désormais (`methods.ts:650-664`) ; `archiveDraft` demande l’empreinte lue par l’écran et refuse si elle a changé (`methods.ts:623-647`) ; `moveToArchive` copie puis retire dans une seule transaction (`methods.ts:586-616`).
- **[Fait vérifié]** `restoreDraft` restaure à la version d’origine si elle est libre et supérieure à la dernière diffusée, sinon à la mineure suivante (`methods.ts:671-737` ; `restoreTarget`, `src/core/studio/versions.ts:28-34`). Une clé gardée par un brouillon archivé est réservée à la création locale (`methods.ts:437`).
- **[Fait vérifié]** Le brouillon restauré garde son identité d’origine ; si la clé porte déjà une autre méthode, rien n’est restauré (`methods.ts:692-699`).

## 5. Identité et filiation

- **[Fait vérifié]** Colonnes `derived_from_key` (`core.0011`, `migrations.ts:337`) et `derived_from_version`, `method_uid` (`core.0014`, `migrations.ts:439-440`).
- **[Fait vérifié]** Une copie a pour parent la clé copiée et sa version (`methods.ts:491-493`) ; une nouvelle version garde le parent de sa clé (`methods.ts:494-501`) et reprend l’identité de sa clé (`methods.ts:466-469`).
- **[Fait vérifié]** `ancestorsOf` remonte la filiation (`methods.ts:151-160`). **[Décision]** Un modèle de document de la méthode d’origine sert aussi une copie qui en descend, par lecture et sans copie (ADR-0024, ARB-E-06).

## 6. Changer la version d’un projet (ADR-0029)

- **[Fait vérifié]** `plan` calcule le plan sans écrire : cible publiée de la même clé ou d’une copie qui en descend, comparaison des types, champs, États et valeurs perdues (`project-migration.ts:161-185` ; `planMethodMigration`, `src/core/domain/migration.ts:120`).
- **[Fait vérifié]** Éléments restés derrière : `leftBehindOf` rend l’Étape non passée placée avant l’Étape courante, et les documents, réunions et points neufs d’une Étape déjà passée (`obligations.ts:793` ; `project-migration.ts:117-125`). **[Décision]** Le plan n’est pas proposé tant qu’un élément n’est pas tranché : « À compléter » ou « Non applicable » (ADR-0029, « Liste »).
- **[Fait vérifié]** `migrate` refuse une décision sur un élément déjà tranché (`project-migration.ts:218`), exige la correspondance des États disparus (`:232-242`) et la confirmation d’une perte de valeurs (`:243-245`), garde un instantané du projet et de ses Étapes (`:251-260`), écrit les décisions **avant** l’événement « migré » (`:293-297`), puis range l’instantané dans `project_migrations` (`:342`).
- **[Fait vérifié]** Les décisions vont dans `migration_resolutions`, en ajout seul (`migrations.ts:486-504`) ; « repasser en À compléter » n’est accepté que de la personne qui a validé le « Non applicable » (`project-migration.ts:471`).
- **[Fait vérifié]** Retour arrière : `revert` n’est possible que si aucun événement n’a suivi la migration (`project-migration.ts:364-368`, `:488-491`) ; les lignes de décision de la migration annulée sont gardées (ADR-0029, « Retour arrière »).
- **[Fait vérifié]** Un changement refusé écrit `MIGRATION_REFUSED` (méthode d’API, clé@version, nombre), jamais un libellé (`project-migration.ts:228`).
- **[Décision]** « À compléter » : l’élément est attendu au prochain point ; « Non applicable » compte comme fait à la clôture, dont le bilan porte la mention (ADR-0029, « Effets »).

## 7. Essais

- **[Fait vérifié]** Exécutés le 2026-11-12 (réussis) : `tests/integration/sm26-changement-version.test.ts` ; `tests/unit/sm16-diff.test.ts` et deux autres fichiers (5 fichiers, 97 essais en tout).
- **[Fait vérifié]** Présents, non exécutés ici : `tests/integration/sm11-versions.test.ts`, `tests/unit/sm11-migration-0014.test.ts`, `tests/integration/sm26-parite-attendus.test.ts`, `tests/integration/sm26-revue-g39.test.ts`, `tests/e2e/sm11-versions.spec.ts`, `tests/e2e/sm26-changement-version.spec.ts`.

## Limites et points ouverts

- **[Point ouvert]** Les points de validation propres à une Étape rattrapée ne sont pas décidés après coup (ADR-0029, Demande 1).
- **[Point ouvert]** « La même personne » se lit au compte, non au nom (ADR-0029, Demande 3).
- **[Point ouvert]** L’instantané d’un changement de version est celui du projet, non une copie de l’espace (`docs/studio/STUDIO_ARCHITECTURE.md` §5, base ancienne ; code : `project-migration.ts:251-260`) : la copie « before-migration » ne précède que les migrations de base (page 05).
- **[Non vérifié]** Les écrans de catalogue, de versions et de changement de version (`src/renderer/features/studio/`) ne sont pas relus.
- **[Non vérifié]** La transaction globale de `migrate` (lecture complète de `project-migration.ts:201-360`) n’a pas été relue ligne à ligne ; seules les lignes citées l’ont été.
