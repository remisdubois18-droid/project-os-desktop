# Vérification V5a de l'assemblage SCR (tête 96bab4d) — 2026-10-25

Chantier SCR-V5a. Assemblage `claude/scr-integration` (96bab4d : V4 + F6, P3b, P8b, P4B, COM-1b, P1b, réparation de fusion). Branche de travail `claude/scr-v5a-verification`. Linux x64, `npm ci --ignore-scripts`. Référence : `VERIFICATION_V4_P0_2026-10-25.md` (7 échecs vitest OneNote connus). **Rien n'a été corrigé** (ni code, ni essais) ; seul ce fichier est ajouté. Les sorties brutes sont restées dans le scratchpad de la session, hors dépôt. Les e2e n'étaient pas demandés et n'ont pas été lancés.

## Résultat

- **Vitest : 14 échecs = 7 connus (OneNote) + 7 NOUVEAUX.** Les 7 nouveaux sont à faire corriger par F7 (un responsable par fichier).
- typecheck, frontières, chevauchements (0 bloquant) : conformes. Guide : 13 lignes d'écart, comme avant le lot ; aucune ligne nouvelle repérée (voir limites).

## Commandes et sorties

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | ok (≈10 s) |
| `npm run typecheck` | exit 0 |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --statique` | exit 0 ; « Bloquants nouveaux (0) », « Bloquants déjà connus (0) », 241 points « à examiner par la revue » ; verdict « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | exit 1, 13 lignes d'écart (états UC-01/06/08/22/23/28/30/31 vs STATUS.md ; citations UC-30 et R6 ; commits de référence absents pour 03-methodes-studio et 15-communications ; commit `afef7f9` inconnu) |
| `npx vitest run` (complet, résumé final lu) | Test Files : **10 échoués**, 603 passés, 3 ignorés (616). Tests : **14 échoués**, 6 656 passés, 5 « expected fail », 141 ignorés (6 816). 896 s |

Écart avec la V4 : +19 fichiers, +314 tests passés ; échecs 7 → 14.

## Échecs connus (7, OneNote), inchangés

`tests/integration/documents-one.test.ts` (4), `tests/integration/formats-pieces.test.ts` (faux ONE), `tests/unit/formats-pieces.test.ts` (ONE lecteur asynchrone), `tests/unit/formats-matrix.test.ts` (preuves ONE).

## Échecs NOUVEAUX (7)

Chacun relu contre le code. Commande de reproduction : `npx vitest run <fichier> -t "<titre>"`.

| # | Essai | Cause précise | Nature |
|---|---|---|---|
| 1 | `tests/integration/copies-titulaire.test.ts:120` « Yan… copies du titulaire refusées » | `projects.list` n'est plus refusé à un compte sans rôle : `src/core/access/decision.ts:263` (« Tout compte actif… lit les listes de l'espace », P1a, RC-16) accorde la règle `anyAccount` (`src/core/access/catalog.ts:172`). L'essai attend FORBIDDEN. | **Essai en retard** sur une fonction voulue (RC-16 ; F6 a adapté d'autres essais mais pas celui-ci). |
| 2 | `tests/integration/copies-titulaire.test.ts:136` « aperçu de Yan » | Même cause : `decision.ts:310` renvoie `granted` pour `projects.list` sans projet ; l'essai attend `denied`. | **Essai en retard** (RC-16). |
| 3 | `tests/integration/sync-dossier-recuperation.test.ts:888` (20 bis) | La liste des méthodes `update` de `RECOVERY_FIELDS` contient maintenant `communications.update` (`src/backend/modules/sync/recovery-fields.ts:303`, COM-1b) ; la table de recettes de l'essai ne la couvre pas (l'essai est volontairement rouge dans ce cas). | **Essai en retard** (méthode voulue ; recette à ajouter). |
| 4 | `tests/integration/sync-portees-coordination.test.ts:72` | Le module imports déclare désormais la portée de `import_mappings` (`src/backend/modules/imports/index.ts:48`, P4a) ; l'essai n'attend que `import_batches` et `import_rows`. | **Essai en retard** (table voulue). |
| 5 | `tests/unit/recovery-fields-ecrans.test.ts:132` | Les méthodes de forme `whole` incluent `checklist.rename` (`recovery-fields.ts:295`, P3b) ; l'essai n'attend que `meetings.updateAgendaPoint` et `meetings.updateNotes`. | **Essai en retard** (méthode voulue). |
| 6 | `tests/unit/capture-declarations.test.ts:144` | Le contrat `src/core/contracts/api/documents.ts:687` et `:689` (P4B) nomme un paramètre `folder` pour `documents.setFolder` et `documents.checkFolder` ; la règle P3-1 de l'essai interdit les noms nus `file`/`folder`/`dir`. | **À trancher** : ni simple retard d'essai ni régression de comportement ; soit renommer le paramètre, soit déclarer une exception à la règle de nommage (décision du responsable du contrat). Le paramètre est volontairement un chemin local du poste. |
| 7 | `tests/integration/workspace-chemin-long.test.ts:245` « refus ENOENT sur un chemin long » | `backupBeforeMigrate` rend `INTERNAL` au lieu de `VALIDATION` : « La sauvegarde n'a pas pu être créée : no such table: workspace_meta ». Le code P4B de `src/backend/modules/backup/archive.ts:382` et `:385` (note des documents non inclus, instantané) écrit dans `workspace_meta`, absente de la base `:memory:` vide de l'essai, avant que le refus ENOENT attendu ne soit relevé. | **Non tranché.** En espace réel la table existe, donc probablement un essai à base irréaliste ; mais l'ordre a changé et l'erreur n'est plus expliquée. À arbitrer par F7 : créer la table dans l'essai, ou rendre l'écriture tolérante. |

Reproduction minimale commune : lancer le fichier cité seul (ils échouent isolés ; aucun n'est lié à la charge ou à l'ordre des fichiers pour les causes 1 à 6 ; le 7 a été relancé seul et échoue de même).

## Limites

- Les 13 lignes du guide n'ont pas été comparées une à une à une liste de base (non disponible) : seul leur nombre (13) est identique à la référence.
- La classification « essai en retard » repose sur la lecture du code et des commits cités ; la volonté de chaque fonction (RC-16, P3b, COM-1b, P4a) n'a pas été revalidée auprès du propriétaire.
- Pas d'e2e lancés (non demandés) ; composants facultatifs (OneNote, etc.) non qualifiés.
- Vitest lancé seul, sans autre charge, après les contrôles rapides.
