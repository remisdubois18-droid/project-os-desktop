# 06 — Format d’import et d’export

- **Objet** : décrire les deux formats de définition (`project-os/method` v1 et v2), les deux enveloppes de fichier (`project-os/method-pack` 1 et 2), l’ordre des contrôles à l’import et l’aperçu « Ce qui change ».
- **Public** : développeuses et développeurs qui lisent ou écrivent un fichier de méthode ; personnes qui diagnostiquent un fichier refusé.
- **Fichiers de code concernés** : `src/core/studio/pack.ts`, `src/core/studio/pack-import.ts`, `src/backend/modules/studio/packs.ts`, `src/core/domain/method-reader.ts`, `src/core/domain/method-diff.ts`, `src/core/studio/diff.ts`, `src/core/contracts/method.ts`, `src/core/contracts/method-v2.ts`.
- **Base** : tête `e7a4045c5`, relu le 2026-11-12. Légende : `README.md`. Règles métier : ADR-0022 (`docs/ARCHITECTURE_DECISIONS.md:382`), ADR-0019 (`:256`), ADR-0024 (`:436`).

## 1. Deux formats de définition

- **[Fait vérifié]** Le format s’appelle `project-os/method` (`src/core/contracts/method.ts:22`). Le numéro lu va de 1 à 2 : `METHOD_FORMAT_VERSION = 1` (« v1 », `:23`), `METHOD_FORMAT_VERSION_MAX = 2` (`:25`).
- **[Fait vérifié]** Le format 2 est bâti par extension du format 1 (`MethodDefinitionV2Schema = MethodDefinitionSchema.extend(…)`, `method-v2.ts:213`) ; tout membre neuf est facultatif.
- **[Décision]** « La plus ancienne forme qui suffit » (ARB-R-01) : à l’écriture d’un brouillon et sur toute définition construite, les membres du format 2 égaux à l’absence sont retirés (tableaux vides, `points` vide, `durationUnit: 'calendar'`), puis `formatVersion` vaut 2 s’il reste un membre neuf, sinon 1 (ADR-0019 ; `minimalForm`, `method-reader.ts:171-182`).
- **[Fait vérifié]** Lecture d’un numéro de format plus récent que le maximum lu : une seule phrase, « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » (`method-reader.ts:47-48`, `aboveMax` `:73`), avec le marqueur stable `unknownFormat` (`:54`). Une clé inconnue dans un format 2 donne la même phrase (`method-reader.ts:187-189`).

## 2. Deux enveloppes de fichier

- **[Fait vérifié]** Enveloppe `project-os/method-pack` (`pack.ts:37`), versions 1 et 2 (`:38-41`), 5 Mio au plus (`:42`).
- **[Fait vérifié]** Enveloppe 1 : `format`, `formatVersion`, `exportedAt`, `author`, `software`, `checksum` (empreinte de la définition seule), `method`, `dependencies` vide ; **inchangée à l’octet** pour une méthode au format 1, pour qu’un poste d’avant le Studio la lise (`buildPack`, `pack.ts:129-141`).
- **[Fait vérifié]** Enveloppe 2 (méthode au format 2) : s’y ajoutent `requires` (format de méthode, modules), `methodChecksum`, `release` (date, note), `about.appliesTo`, `lineage` (identité, filiation), `dependencies` (modèles de document, par empreinte) ; `checksum` couvre toute l’enveloppe sans elle-même (`pack.ts:57-73`, `:143-156`). Schéma strict : un membre inconnu rend le fichier « mal formé ».
- **[Fait vérifié]** Enveloppe et définition s’accordent : 1 avec une méthode au format 1, 2 avec une méthode au format 2 (`envelopeOf`, `pack.ts:118-120` ; contrôle à la lecture `pack.ts:230`).
- **[Fait vérifié]** Le nom de la personne qui exporte est le membre `author`, vide avec l’option « sans mon nom » (`pack.ts:48`, `:61` pour les schémas ; ADR-0022).
- **[Décision]** L’identité (`method_uid`), la filiation, la note de version et « À quels projets » vivent dans des colonnes, pas dans la définition : les mettre dans la définition changerait l’empreinte (ADR-0022, « Contexte »).

## 3. Export

- **[Fait vérifié]** `exportPack` (`packs.ts:41`) : seule une version publiée s’exporte (`:48`) ; la taille de la définition est bornée à 1,75 Mio canoniques (`METHOD_WRITE_LIMITS.definitionBytes`, `method-validation.ts:53` ; contrôle `packs.ts:51-57`) ; chemin absolu, jamais dans l’espace (`:58-60`) ; fichier final de 5 Mio au plus (`:89-91`) ; écriture atomique : fichier temporaire puis renommage (`:93-97`).
- **[Fait vérifié]** Les dépendances de modèles de document : un document attendu relié à un modèle publié porte `{ typeKey, sha256, deliverable }` ; l’empreinte qui fait foi est celle de la dernière version publiée du modèle (`packs.ts:152-175` ; ADR-0024, « Transport », **proposition réversible**).
- **[Fait vérifié]** `studio.exportPack` est une lecture au catalogue des droits (`src/core/access/catalog.ts:291`).

## 4. Import : l’ordre des contrôles

- **[Décision]** Dans l’ordre : taille, JSON, garde d’entrée, version, empreinte, définition par le lecteur, modules exigés (inconnus : « à vérifier »), dépendances (modèle absent : « à vérifier » ; modèle présent avec une autre empreinte : bloquant), collisions, zéro bloquant, aperçu, écriture en une transaction (ADR-0022, « Import »).
- **[Fait vérifié]** Dans le code : taille avant lecture (`readPackFile`, `packs.ts:130-135`) ; `parsePack` : JSON (`pack.ts:179-185`), garde d’entrée (`:187`), format (`:189-191`), version d’enveloppe ou de méthode plus récente (`:192-199`), schéma d’enveloppe (`:200-208`), empreintes (`:210-221`), définition par `validateMethodDefinition` (`:223-228`), accord enveloppe-définition (`:230`).
- **[Fait vérifié]** Aperçu : `readPack` ne touche pas l’espace ; il rend l’état d’installation (`install`), la collision, les problèmes, les alertes, et la comparaison avec la version précédente (`packs.ts:318-370`).
- **[Fait vérifié]** Import : le fichier est relu, son empreinte doit être celle de l’aperçu, sinon `CONFLICT` « Le fichier a changé depuis son aperçu » (`packs.ts:373-390`) ; aucune version n’est jamais remplacée.
- **[Fait vérifié]** Collisions (`pack-import.ts:16`) : `none`, `new_version` (même identité, même clé), `other_method` (même clé, autre identité), `other_key` (identité déjà portée par une autre clé), `unknown` (identité absente d’un côté : règle d’avant, par clé et version). Fonction pure `classifyCollision` (`pack-import.ts:33`).
- **[Fait vérifié]** Écriture : un fichier sans origine passe par `methods.importDefinition` ; un fichier qui porte l’origine passe par `writeWithOrigin`, un `INSERT` unique qui pose identité, filiation, note et « À quels projets » (`packs.ts:435-460`), parce que le déclencheur d’immuabilité interdit de les poser après coup. **[Décision]** Cette écriture est locale et non répliquée (ADR-0022, « Écriture »).
- **[Fait vérifié]** Un import refusé n’écrit rien ; il laisse une ligne `METHOD_FORMAT_UNKNOWN` ou `METHOD_IMPORT_REFUSED` avec la seule méthode d’API et un nombre (`packs.ts:119-127`).

## 5. Aperçu « Ce qui change »

- **[Fait vérifié]** `diffMethods(avant, après)` est pure, sans écran ni appel serveur (`method-diff.ts:69`). Identité par identifiant pour les éléments du format 2 (documents, réunions, règles, catégories, points) et par clé pour les Étapes, types, champs, États, vues, rôles ; un élément dont l’identifiant change est « retiré puis ajouté » (`method-diff.ts:4-10`).
- **[Fait vérifié]** Sortie : une liste de changements typés (`added`, `removed`, `modified`, `renamed`) avec des **noms affichés**, jamais un identifiant (`method-diff.ts:18-33`), plus `stepOrderChanged` et `checksByPosition` (`:35-40`).
- **[Fait vérifié]** La « version précédente » est la plus haute version diffusée (publiée ou archivée) inférieure à la version regardée, jamais un brouillon (`src/core/studio/diff.ts:106-113`) ; l’aperçu d’import compare ainsi, seulement si la méthode est absente et que la clé a déjà des versions (`packs.ts:307-315`, `:341`).

## 6. Le fichier du projet : un autre format qui porte la même définition

- **[Fait vérifié]** Le fichier du projet reste au format 2 (`PROJECT_FILE_FORMAT_VERSION = 2`, `src/core/contracts/project-file.ts:18`) ; un format plus récent est refusé `too_new` (`src/core/domain/project-file.ts:83`). **[Décision]** Il n’y a pas de format 3 du fichier du projet (ADR-0019, « Fichier du projet » ; plan, `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md:49`).
- **[Fait vérifié]** À la réception, `checkCompatibility` compare les migrations des deux côtés et refuse dès qu’un côté en a une que l’autre n’a pas (`src/backend/modules/projectfile/verify.ts:96`, appelé en `:350`) ; ensuite seulement la définition est jugée par `validateMethodDefinition` (`:351`). Un corps hors schéma est « hostile » (`src/core/domain/project-file.ts:114-120`).
- **[Décision]** Une méthode d’un format inconnu de ce poste est refusée « version plus récente » ; une méthode seulement mal formée reste refusée comme avant ; une méthode du format 2 hors bornes est reprise « à vérifier » (ADR-0019, « Fichier du projet » ; D-139 Q-RELAIS, ARB-R-21).
- **[Fait vérifié]** `methodBlocker` lie les clés `builtin.` et `pret.` à la version du logiciel (`verify.ts:305`).

## 7. Diagnostic rapide d’un fichier refusé

- **[Fait vérifié]** « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. » : JSON coupé, ou empreinte différente (`PACK_ALTERED_SENTENCE`, `pack.ts:77` ; emploi `:184`, `:213`, `:215`).
- **[Fait vérifié]** « Ce fichier n’est pas un pack de méthode Project OS. » : `format` différent (`pack.ts:189-191`).
- **[Fait vérifié]** Phrase unique de « version plus récente » : voir section 1 ; elle va avec une ligne `METHOD_FORMAT_UNKNOWN` au journal technique du poste (`packs.ts:126`).
- **[Fait vérifié]** « Le fichier dépasse la taille maximale d’un pack » : plus de 5 Mio (`packs.ts:133-135`).

## Limites et points ouverts

- **[Point ouvert]** Les prérequis de sortie du format 1 n’ont pas d’identifiant : ils sont comparés par position et contenu, limite dite à l’écran (`method-diff.ts:8-9`, `checksByPosition` `:40`).
- **[Point ouvert]** Le modèle de document lui-même n’est pas transporté par le fichier de méthode (ADR-0022, « Limites ») ; l’aperçu ne dit pas encore « modèles à rattacher » (ADR-0024, « Limites »).
- **[Point ouvert]** Fichier de méthode non signé : aucune signature n’existe aujourd’hui (page 07 : SM-35).
- **[Non vérifié]** Rejeu d’un export réel sur un poste d’avant le Studio : l’octet pour octet de l’enveloppe 1 est lu dans le code, non rejoué ici ; essais présents : `tests/unit/sm18-enveloppe.test.ts`, `tests/integration/sm18-import.test.ts`, `tests/unit/sm13-fichier-methode.test.ts` (non exécutés isolément).
- **[Non vérifié]** Le format de bibliothèque `pret.*` et `assertLibraryDefinition` (`methods.ts`) ne sont pas décrits ici.
