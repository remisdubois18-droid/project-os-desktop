# 05 — Migrations de l’espace

- **Objet** : lister les quatre migrations du Studio (`core.0014` à `core.0017`), expliquer le sens unique, la copie de sécurité « before-migration » et ce qui se passe quand l’ouverture échoue.
- **Public** : développeuses et développeurs qui ajoutent une migration ; personnes qui préparent une mise à jour ou un retour arrière.
- **Fichiers de code concernés** : `src/backend/modules/core/migrations.ts`, `src/backend/db/migrations.ts`, `src/backend/workspace/manager.ts`, `src/backend/modules/backup/index.ts`, `src/core/backup/format.ts`.
- **Base** : tête `e7a4045c5`, relu le 2026-11-12. Légende : `README.md`. Procédure de retour arrière : `docs/exploitation/RETOUR_ARRIERE_STUDIO.md` (à lire avant d’installer la version qui contient le Studio).

## 1. Mécanique des migrations

- **[Fait vérifié]** Chaque migration a un identifiant global stable `<module>.<numéro>_<nom>`, n’est jamais modifiée une fois livrée, et ne fournit qu’un `up(db)` : aucune fonction de retour n’existe dans le type (`src/backend/db/migrations.ts:2-3`, `:10-14`).
- **[Fait vérifié]** `migrate` vérifie d’abord la compatibilité, puis applique toutes les migrations manquantes dans **une seule transaction** et note chacune dans `_migrations` avec la version du logiciel (`db/migrations.ts:51-78`, transaction en `:64`).
- **[Fait vérifié]** Un espace qui contient une migration inconnue est refusé avec `WORKSPACE_TOO_NEW` : « Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir. » (`db/migrations.ts:35-47`, `:52-60`).
- **[Décision]** Les migrations du Studio sont à **sens unique** (D-139, Q-FORMAT ; mot repris dans chaque description de migration : « à sens unique (D-139) », `migrations.ts:407`, `:464-465`, `:472-473`, `:480-481`).

## 2. Les quatre migrations du Studio

| Migration | Ce qu’elle ajoute (lu dans `migrations.ts`) | Lot | Lignes |
|---|---|---|---|
| `core.0014_method_draft_archive` | Table `method_draft_archive` (brouillons archivés, déclencheur contre `UPDATE`, index) ; colonnes facultatives `release_note`, `applies_to`, `method_uid`, `derived_from_version` sur `method_versions` ; déclencheur d’immuabilité refait : seuls `status` et `deprecated_*` bougent hors brouillon. Aucune ligne réécrite. | SM-11 | `:405-461` |
| `core.0015_decision_point_key` | Colonne facultative `milestone_decisions.point_key` (identifiant du point d’Étape décidé ; nulle pour une sortie, une clôture et l’existant). Déclencheurs d’immuabilité inchangés. | SM-14 | `:463-469` |
| `core.0016_item_method_element` | Colonne facultative `items.method_element` (identifiant du document ou de la réunion attendus que porte l’élément ; nulle pour l’existant). Aucune obligation stockée. | SM-17 | `:471-477` |
| `core.0017_migration_resolutions` | Table `migration_resolutions` en ajout seul (déclencheurs contre `UPDATE` et `DELETE`) : élément, décision « à compléter » ou « non applicable », version d’origine, personne, date. | SM-26 | `:479-506` |

- **[Fait vérifié]** `core.0014` à `core.0017` sont les quatre dernières entrées de la liste (`migrations.ts:405`, `:463`, `:471`, `:479`) ; la migration précédente est `core.0013_project_trash` (`:397`).
- **[Fait vérifié]** Chacune est du DDL seul, sans lecture ni import (commentaires `migrations.ts:409`, `:480-483`) ; `core.0015` et `core.0016` sont de simples `ALTER TABLE … ADD COLUMN` (`:467`, `:475`).
- **[Décision]** ADR-0019 annonçait « `core.0015` reste libre » au moment du contrat ; ADR-0020 l’a ensuite attribuée à SM-14 (`docs/ARCHITECTURE_DECISIONS.md:309`, `:344`). L’ordre fait foi dans `migrations.ts`.
- **[Décision]** Aucune migration n’est née de SM-22 ni de SM-23 : les obligations ne sont pas stockées (ADR-0025, ADR-0026).

## 3. Copie de sécurité « before-migration »

- **[Fait vérifié]** À l’ouverture, si `pendingMigrations` n’est pas vide, chaque module qui déclare un crochet `beforeMigrate` est appelé **avant** `migrate` ; l’annulation reste possible jusqu’à ce dernier moment (`src/backend/workspace/manager.ts:287-296`, `:307-318`).
- **[Fait vérifié]** Le module de sauvegarde écrit `avant-migration-<horodatage>.posbackup` dans le dossier des sauvegardes automatiques, avec le motif `before-migration` (`src/backend/modules/backup/index.ts:133`, `:173`) ; les motifs possibles sont `manual` et `before-migration` (`src/core/backup/format.ts:30`).
- **[Fait vérifié]** Chiffrement par une clé d’espace gardée dans le coffre du poste ; repli en clair seulement sous acceptation de risque tracée, relevée au journal de l’espace à l’ouverture (`backup/index.ts:144`, `:154`, `:310`). Sans coffre utilisable et sans repli accepté, l’ouverture est refusée avant toute modification (`backup/index.ts:155-160`).
- **[Fait vérifié]** Un échec ou une annulation de la copie annule l’ouverture « sans rien laisser » (commentaire `backup/index.ts:109-113`).
- **[Décision]** D-139 Q-FORMAT : « copie automatique avant la mise à jour de la base (`backup/index.ts`) » (`docs/studio/STUDIO_DEVELOPMENT_STATUS.md` §4).

## 4. Retour arrière

- **[Fait vérifié]** Le retour arrière n’est pas « réinstaller l’ancienne version » : c’est **restaurer une copie de l’espace d’avant** puis l’ouvrir avec l’ancienne version (`docs/exploitation/RETOUR_ARRIERE_STUDIO.md`, section « Ce qu’il faut savoir d’abord »). Tout ce qui est saisi après la mise à jour est perdu par la restauration.
- **[Fait vérifié]** Essai : `npx vitest run tests/integration/sm34-retour-arriere.test.ts` est cité comme preuve (3 essais, `RETOUR_ARRIERE_STUDIO.md`, « Preuve exécutée ») ; il a été rejoué le 2026-11-12 avec quatre autres fichiers : 5 fichiers, 97 essais réussis.
- **[Fait vérifié]** Mise à jour échouée : la migration est défaite en entier (transaction), la copie reste ; essai `tests/integration/sm21-mise-a-jour.test.ts` (présent, non rejoué seul). Espace restauré portant les objets du Studio : `tests/integration/sm21-restauration-studio.test.ts` (présent, non rejoué seul).
- **[Fait vérifié]** Espace de référence « avant Studio », fabriqué avant `core.0014` : `tests/fixtures/espace-reference/` (`construire.ts`, `contenu.json`, `espace-avant-studio.zip`) ; essais `tests/integration/sm02-espace-reference.test.ts`, `sm11-espace-avant-studio.test.ts`.
- **[Fait vérifié]** Un poste d’avant le Studio refuse aussi le fichier du projet d’un poste à jour : `checkCompatibility` compare les migrations (`src/backend/modules/projectfile/verify.ts:96`) ; voir page 09.

## 5. Ajouter une migration : règles pratiques

- **[Fait vérifié]** Le préfixe doit être celui du module : `Migration … hors de l’espace de noms` sinon (`db/migrations.ts:68`).
- **[Hypothèse]** Une migration future du Studio devrait suivre le même modèle (DDL seul, colonne facultative, déclencheur d’ajout seul si la donnée est officielle) ; c’est une pratique observée sur les quatre migrations ci-dessus, non une règle écrite relue ici.
- **[Décision]** Un contrat n’est changé que par un responsable à la fois ; les inventaires à tenir sont énumérés par ADR-0019, « Ajouts réservés » (`docs/ARCHITECTURE_DECISIONS.md:310-320`).

## 6. Vérifications exécutées pour cette page

- **[Fait vérifié]** `npm run typecheck` : sans erreur (2026-11-12). `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- **[Fait vérifié]** `npx vitest run` sur cinq fichiers, dont `tests/integration/sm34-retour-arriere.test.ts` : 5 fichiers, 97 essais réussis (2026-11-12).
- **[Non vérifié]** La suite complète `npm run test` et les parcours `npm run test:e2e` n’ont pas été lancés pour cette documentation (voir page 08 pour les échecs connus du conteneur).

## Limites et points ouverts

- **[Point ouvert]** La version précédente du logiciel n’est pas rejouée ; aucune n’est désignée dans le dépôt (`RETOUR_ARRIERE_STUDIO.md`, « Limites dites »).
- **[Point ouvert]** L’essai sous Windows 11 n’est pas fait ; rien n’a été vu par une personne (`RETOUR_ARRIERE_STUDIO.md`, dernière ligne).
- **[Non vérifié]** `tests/unit/sm11-migration-0014.test.ts` (contenu non lu) ; `tests/unit/stu-migration-0011.test.ts` (non lu).
- **[Non vérifié]** Les lignes `core.0014` : la description et le déclencheur ont été relus, pas l’ordre d’exécution relatif à une base d’avant `core.0011` rejouée de bout en bout.
