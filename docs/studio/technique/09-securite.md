# 09 — Sécurité du Studio de méthodes

- **Objet** : décrire, pour le Studio, ce qui protège la confidentialité, ce que le journal technique ne contient jamais, qui a le droit de faire quoi, comment un fichier importé est traité comme non fiable, quelles bornes de taille existent et comment la sauvegarde est chiffrée.
- **Public** : développeuses et développeurs ; personnes qui relisent une surface d’attaque ou un rapport de sécurité.
- **Fichiers de code concernés** : `src/backend/app/tech-log.ts`, `src/core/access/catalog.ts`, `src/backend/modules/access/service.ts`, `src/core/domain/input-guard.ts`, `src/core/studio/pack.ts`, `src/backend/modules/studio/packs.ts`, `src/backend/modules/projectfile/verify.ts`, `src/core/contracts/api/common.ts`, `src/core/backup/format.ts`, `src/backend/modules/backup/index.ts`, `docs/securite/`.
- **Base** : tête `e7a4045c5`, relu le 2026-11-12. Légende : `README.md`. Cette page décrit des contrôles ; elle ne remplace pas une revue de sécurité ni les rapports de `docs/securite/`.

## 1. Confidentialité : ne rien dire de ce qu’une personne ne lit pas

- **[Décision]** Un compte à lecture partielle ne doit lire ni titre ni nombre d’un élément qu’il ne lit pas (D-60 (14), cité par ADR-0020 et ADR-0021).
- **[Fait vérifié]** Chaque contrôle « d’éléments » déclare sa **couverture** (`CheckCoverage`, `src/core/domain/phases.ts:43-52`) : liste des éléments concernés et de ceux qui satisfont. La couverture est rangée à part du résultat, « jamais sérialisée, jamais gardée avec une décision » (`phases.ts:38-42`, `WeakMap` en `:53`). Les documents et réunions attendus déclarent `kind: 'deliverables'` ou `'meetings'` (`phases.ts:45`).
- **[Fait vérifié]** Le service d’accès recompte le texte sur les seuls éléments lus, avec la phrase « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. » (`phases.ts:58-69`, `INCOMPLETE_CHECK` en `:58` ; `src/backend/modules/access/service.ts:1451-1470`). Les prérequis des **points** sont filtrés comme ceux de la sortie (`access/service.ts:1451-1456`).
- **[Fait vérifié]** Le texte d’un contrôle gardé avec une décision (sans liste couverte) est remplacé par la phrase seule : aucun nombre n’est sûr (commentaire `access/service.ts:1458-1461`).
- **[Fait vérifié]** Essais présents : `tests/integration/sm08-confidentialite.test.ts`, `sm14-confidentialite.test.ts`, `sm17-confidentialite.test.ts`, `sm20-confidentialite.test.ts` (noms relevés ; contenu non relu, non rejoués ici).

## 2. Journal technique : codes, jamais de valeur

- **[Fait vérifié]** Liste fermée de champs : `at`, `code`, `method`, `ref`, `ids`, `count`, `durationMs`, `systemCode` (`src/backend/app/tech-log.ts:22`). Tout autre champ d’un événement est ignoré (`:25-26`, `sanitizeTechEvent` `:49-69`).
- **[Fait vérifié]** Chaque valeur est contrainte à une forme : `code` en capitales (`:40`), `method` de la forme `module.methode` (`:41`), `ref` de la forme `cle@x.y.z` (`:42`), `ids` des UUID, cinq au plus (`:43`, `:55-58`), `count` entier. Une valeur de la mauvaise forme est écartée, pas écrite. Taille : 5 fichiers de 1 Mio au plus (`:20-21`).
- **[Fait vérifié]** Codes écrits par le Studio : `PUBLISH_REFUSED` (`src/backend/modules/core/methods.ts:903`), `METHOD_ALTERED` et `METHOD_FORMAT_UNKNOWN` (`methods.ts:199-210`), `METHOD_IMPORT_REFUSED` (`studio/packs.ts:127`), `MIGRATION_REFUSED` (`project-migration.ts:228`), `RULE_UNEVALUABLE` (`phases.ts:68`), `BACKUP_FAILED` (`backup/index.ts`, fonction `logBackupFailure`). Jamais au rejeu d’une opération reçue d’un autre poste (`methods.ts:210`, `:902-903`).
- **[Décision]** Jamais un libellé d’Étape, de document ou de règle, jamais un nom, un titre ni un chemin (ADR-0029 « (J) » ; ADR-0025 « (J) » ; ADR-0019 pour `METHOD_FORMAT_UNKNOWN`).
- **[Fait vérifié]** Essais présents : `tests/unit/sm05-journal-technique.test.ts`, `tests/integration/sm05-journal-technique.test.ts`, `tests/integration/sm22-journal-regles.test.ts` (attend exactement `{ code: 'RULE_UNEVALUABLE', ref: 'user.atelier@1.0.0', count: 2 }`, ligne 16).

## 3. Droits

- **[Fait vérifié]** Trois natures de droit au catalogue : lecture (`r`), écriture (`w`), administration (`a`) (`src/core/access/catalog.ts:109-111`).
- **[Fait vérifié]** Lecture : `methods.list`, `methods.get`, `methods.archivedDrafts`, `studio.exportPack`, `studio.readPack` (`catalog.ts:192-193`, `:201`, `:291-292`). Écriture : `methods.createDraft`, `updateDraft`, `archiveDraft`, `restoreDraft` (`:195-199`), `projects.migrate` (`:214`), `projects.resolveLeftBehind` (`:217`), `phases.decide` (`:237`). Administration : `methods.publish`, `deprecate`, `reinstate`, `importDefinition` (`:202-205`) et `studio.importPack` (`:293`).
- **[Fait vérifié]** Le service contrôle aussi le droit lui-même, pas seulement l’écran : `authorizeServiceWrite('decide', 'phases.decide', …)` (`phases.ts:584`), `authorizeServiceWrite('migrate', 'projects.resolveLeftBehind', …)` (`project-migration.ts:463`).
- **[Décision]** « Repasser en À compléter » n’est accepté que de la personne qui a validé le « Non applicable » (ADR-0029 ; `project-migration.ts:471`).
- **[Décision]** `studio.exportPack` est une lecture ; `studio.importPack` est un droit distinct réservé à l’administration (STUDIO_ARCHITECTURE §7 ; `catalog.ts:291-293`).

## 4. Fichier importé : jamais fiable

- **[Fait vérifié]** Garde d’entrée avant toute validation : profondeur de 64 niveaux au plus, clés `__proto__`, `constructor` et `prototype` refusées à toute profondeur, parcours itératif (jamais récursif) (`src/core/domain/input-guard.ts:17`, `:19`, `:22-43`). Elle est appelée par `parsePack` (`pack.ts:187`), par `updateDraft` (`methods.ts:535`), `publish` (`methods.ts:898`), `createDraft` (`methods.ts:416`), `importDefinition` (`methods.ts:749`) et la validation à la demande (`methods.ts:291`).
- **[Fait vérifié]** Schémas stricts (`z.strictObject`) : un membre inconnu fait un fichier « mal formé » (`pack.ts:57-73`). Intégrité : empreinte de la méthode et de toute l’enveloppe (`pack.ts:210-221`) ; la phrase est la même pour un fichier coupé et un fichier modifié (`pack.ts:77`, `:184`).
- **[Fait vérifié]** Le fichier ne remplace jamais une version existante : même contenu, rien ; autre contenu, conflit (`methods.ts:758-773`, `pack-import.ts:16-33`). Un aperçu relu doit avoir la même empreinte que l’import (`packs.ts:389-392`).
- **[Fait vérifié]** Un import refusé n’écrit rien et ne journalise aucune valeur du fichier (`packs.ts:119-127`).
- **[Fait vérifié]** Aucune évaluation de code : les conditions sont un interpréteur fermé à base de `switch` (`src/core/domain/conditions.ts:175`, `obligations.ts:489`) ; recherche de `eval(` et `new Function(` dans `src/core/domain` et `src/core/studio` : aucune occurrence (commande exécutée le 2026-11-12).
- **[Fait vérifié]** Fichier du projet : un corps hors schéma, une clé interdite, une colonne `*_id` qui n’est pas un UUID, un chemin non sûr sont « hostiles » (`src/core/domain/project-file.ts:114-120` ; `src/backend/modules/projectfile/verify.ts:55-57`, `:199-202`).
- **[Fait vérifié]** Une méthode qui s’interprète est donc écrite d’abord par le lecteur puis par le juge ; la définition stockée n’est jamais rejugée à la lecture, sauf le numéro de format (`method-reader.ts:231-233`).

## 5. Bornes de taille

| Borne | Valeur | Repère |
|---|---|---|
| Définition de méthode à l’API | 10 Mio de JSON | `src/core/contracts/api/common.ts:48`, `api/core.ts:52` |
| Fichier de méthode lu ou écrit | 5 Mio | `pack.ts:42` ; `packs.ts:89`, `:133` |
| Définition canonique à l’écriture | 1,75 Mio | `method-validation.ts:53` |
| Profondeur JSON | 64 niveaux | `input-guard.ts:17` |
| Étapes, points, documents, réunions, règles, effets | 100, 20, 1 000, 200, 500, 20 | `method-validation.ts:43-66` |
| Entrées d’un manifeste de sauvegarde | 200 000 | `src/core/backup/format.ts:39` |

- **[Décision]** Les bornes d’écriture sont à l’écriture seulement ; une version déjà enregistrée reste toujours lisible (ARB-I-19 ; ADR-0019 « Aucune borne de taille dans un schéma »).

## 6. Sauvegarde chiffrée

- **[Fait vérifié]** Le format de sauvegarde `project-os/backup` est un ZIP `.posbackup` (`src/core/backup/format.ts:1-15`). L’enveloppe chiffrée est `project-os/encrypted v1` : blocs AES-256-GCM, clé dérivée par scrypt (`src/backend/modules/backup/crypto.ts:11`, `:78`).
- **[Fait vérifié]** Le mot de passe d’une sauvegarde manuelle fait 8 caractères au moins (`src/core/contracts/api/backup.ts:29`).
- **[Fait vérifié]** La copie « before-migration » est chiffrée par une clé d’espace gardée dans le coffre du poste ; repli en clair seulement sous acceptation de risque tracée, relevée au journal de l’espace (`backup/index.ts:144`, `:154`, `:310`) ; sans coffre utilisable et sans repli accepté, l’ouverture est refusée (`:155-160`).
- **[Fait vérifié]** Registre : `SEC-D-4` (« `.posbackup` sans authenticité ») est « corrigé (CH-85 : enveloppe POSENC authentifiée par blocs) », avec le résidu « origine non prouvée, documenté » (`docs/securite/REGISTRE_CONSTATS.md:34`) ; `SEC-E-6` : exports et sauvegardes chiffrés (`docs/securite/SEC-E_DOCUMENTS_IMPORTS.md:14`).

## Limites et points ouverts

- **[Point ouvert]** Le fichier de méthode n’est pas signé : un fichier modifié **et dont l’empreinte a été recalculée** serait accepté ; l’empreinte protège contre la corruption et la retouche naïve, pas contre une falsification volontaire (lecture de `pack.ts:210-221` ; SM-35, facultatif, page 07).
- **[Point ouvert]** Une définition de 10 Mio est lisible à l’API alors qu’elle ne s’exporte pas au-delà de 1,75 Mio (`common.ts:48`, `method-validation.ts:53`) : écart voulu (lecture) mais à garder en tête.
- **[Point ouvert]** SEC-D-7 : pas de borne de charge utile sur l’IPC principal, entrées d’API résiduelles non bornées ; suite donnée non relevée (`docs/securite/SEC-D_SQLITE_SAUVEGARDES.md:15`).
- **[Non vérifié]** La suite donnée à `SEC-D-3` (borne de taille décompressée à la restauration) : seule sa mention au registre (`REGISTRE_CONSTATS.md:48`) est vue.
- **[Non vérifié]** Aucune revue de sécurité, aucun essai d’intrusion n’a été fait pour cette page ; les essais cités sont nommés, non rejoués (hors ceux de la page 08).
- **[Non vérifié]** `src/core/access/catalog.ts` : la correspondance exacte « droit → rôle » n’a pas été relue.
