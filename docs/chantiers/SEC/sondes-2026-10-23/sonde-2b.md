# Sonde SEC-2b — import d'un dossier de documents sans trace du lot

Tête lue : `72469e97` (`claude/chantier-sec-fuites-modules`), 2026-10-23. Aucun fichier du dépôt modifié hors de l'essai
sonde (nouveau, exclu par `.git/info/exclude` : `git status --porcelain` vide). Rien commité.

## 1. Verdicts (résultats vérifiés à la tête)

| # | Constat | Verdict | Preuve |
|---|---|---|---|
| V1 | Bruno, rôle copié du modèle `contributeur` (`src/core/access/presets.ts:26-37`) à la portée de l'espace : `imports.scanDocuments` **accordé**, `documents.importFile` **accordé**, `imports.recordDocuments` **refusé** | **Confirmé** | `access.myPermissions` : `documents.importFile` « granted » (permission n° 5 du rôle = groupe `documents` écriture), `imports.recordDocuments` « denied » (aucun rôle), `imports.scanDocuments` « granted » (permission n° 0 = toutes les lectures) |
| V2 | Le document est créé **avant** le refus du lot, et il reste | **Confirmé** | Rejeu de l'écran : 2 fichiers → DOC-1, DOC-2 créés (`origin = { kind: 'import', importId: <lot>, … }`) ; `imports.recordDocuments` → `FORBIDDEN` ; `imports.list` vide ; lot introuvable par `imports.get` |
| V3 | La provenance d'import des documents désigne un lot qui n'existe pas (provenance orpheline) ; l'historique ne relie pas les créations au lot | **Confirmé** | Historique : `created` et `documents.imported` de DOC-1/2 avec `correlationId: null` ; seule trace du « lot » : `origin.importId` sur l'objet ; une ligne `access.denied` (`imports.recordDocuments`, Bruno) au Journal |
| V4 | Appel direct `documents.importFile` avec `origin.kind = 'import'` par Bruno : accepté sans lot | **Confirmé** | DOC-1 « Note » créé, aucun lot |
| V5 | **Contournement de SEC-4** par un compte partiel | **Confirmé au niveau de l'API, pas par l'écran** | Nina (lit le seul type `document`, lignes Documents et Import en écriture) : `scanDocuments` met un motif sur chaque fichier (aucun importable, l'écran ne coche rien) ; mais `documents.importFile` direct avec provenance d'import **accepté** (DOC-1 « Neuf ») ; `recordDocuments` refuse ensuite la ligne « créé » (`VALIDATION`, message SEC-4) → document à provenance d'import sans lot. Bruno, lui, n'est pas partiel (il lit tout) : son cas n'est pas SEC-4 mais REV-DR-11 (ligne Import fermée au Contributeur, contournée par la ligne Documents) |
| V6 | Ce que voit l'écran (Bruno) | **Lu dans le code** (non exécuté dans un navigateur) | `DocumentsImport.tsx:68-80` crée chaque document ; `:81-85` l'échec de `recordDocuments` passe dans `setError` (`:83`) → bandeau d'erreur (`:109`) avec « Opération refusée : le compte « Bruno » n'a pas la permission « Enregistrer des documents importés »… » ; pas de compte rendu (`result` reste nul, `:89`) ; rien ne dit que les documents ont été créés. Le bouton « Importer N documents » reste actif (`:177`, `selected` et `scan` inchangés) : un second clic **recrée** les mêmes documents (doublons ; déduit du code, non exécuté). Le bouton « Importer des documents… » s'affiche sans regarder les droits (`ImportsTab.tsx:29-34`, seul l'état du projet compte), contre REV-DO-3 « boutons absents » |
| V7 | Non-régressions (vertes à la tête) | **Confirmé** | (i) Bruno ajoute un fichier seul sans provenance → accepté, `origin = manual` (REV-DO-3 c, ligne Documents) ; (ii) administrateur : lot tracé, 2 lignes « créé » ; (iii) Ivan (ligne Import sans ligne Documents) : chaque `importFile` refusé, lot tracé avec 1 erreur, rien créé (cohérent) |

### Autres méthodes de la chaîne (observations, pas des défauts prouvés)

- `imports.scanDocuments` (`catalog.ts:349`, lecture, groupe `imports`) : accordé par « toutes les lectures ». Il liste un
  dossier du poste (`sources: ['directory']`) et réserve un identifiant de lot sans rien écrire
  (`imports/service.ts:1170`). Sous REV-DR-11 (« Importer et connecteurs » fermée par défaut), l'examen d'un dossier
  relève sans doute de la ligne Import, pas de la lecture : **à trancher dans le contrat de la grille** (coordination).
- `imports.recordDocuments` sans `batchId` (`imports/service.ts:1180`, `:1201`) : la vérification de provenance n'a lieu
  que si `batchId` est fourni ; sans lui, un compte de la ligne Import peut inscrire comme « créé » par un lot n'importe
  quel document lisible du projet et du type (trace fabriquée). Prévu par le contrat (`contracts/api/imports.ts:140-143`,
  « absent : documents sans provenance d'import ») : **point ouvert**, pas un défaut décidé.
- `imports.revert` d'un lot de documents : refusé par construction (`imports/service.ts:973`) — pas d'effet de bord.
- `documents.importVersion` (`catalog.ts:299`) : hors chaîne de l'écran (pas de provenance d'import) ; non sondé.

## 2. Droits en cause (catalogue)

- `src/core/access/catalog.ts:298` — `documents.importFile` : écriture, groupe **`documents`**, cible `newItem`
  (projet, type, titre, champs), `sources: ['sourcePath']`. Le paramètre `origin` n'intervient pas dans la décision.
- `src/core/access/catalog.ts:350` — `imports.recordDocuments` : écriture, groupe **`imports`**, cible projet.
- `src/core/access/catalog.ts:349` — `imports.scanDocuments` : **lecture**, groupe `imports`.
- Le modèle Contributeur accorde `documents` écriture, pas `imports` écriture (`presets.ts:30-36`).
- Le catalogue ne sait pas exprimer « telle méthode exige aussi telle autre capacité quand un paramètre est présent »
  (`CapabilityPrecision`, `catalog.ts:12-32` : pas de condition par paramètre ; seule `optionalProject.workspaceWhen`
  dépend d'un paramètre, `targets.ts:18`).

## 3. Essai sonde

Fichier : `tests/integration/sec2b-sonde-import-dossier.test.ts` (nouveau, non suivi, exclu localement).

Invariant affirmé (côté serveur, indépendant de l'écran) : **aucun document du projet ne porte une provenance d'import
dont le lot n'est pas enregistré avec ce document en ligne « créé »** ; et, pour Bruno rejouant l'écran, soit le lot
est accepté et tracé, soit rien n'est créé (`{ count: 0, untraced: [], batches: 0 }`).

Commande : `TMPDIR=/dev/shm npx vitest run tests/integration/sec2b-sonde-import-dossier.test.ts`

```
     × Bruno (Contributeur) rejoue l'écran : lot refusé ⇒ aucun document créé (à la tête : documents créés, lot absent)
     × Bruno appelle directement documents.importFile avec une provenance d'import : refusé ou tracé, jamais une provenance d'import orpheline
     × Nina (compte partiel, SEC-4) : l'écran ne coche rien, mais documents.importFile direct avec provenance d'import ne crée pas de document au lot non tracé
AssertionError: expected [ 'DOC-1 « Compte rendu »', …(1) ] to deeply equal []
AssertionError: expected [ 'DOC-1 « Note »' ] to deeply equal []
AssertionError: expected [ 'DOC-1 « Neuf »' ] to deeply equal []
 Test Files  1 failed (1)
      Tests  3 failed | 3 passed (6)
```

Les 3 essais verts sont les non-régressions (fichier seul sans provenance ; administrateur ; ligne Import sans ligne
Documents). `tsc -p tsconfig.node.json` : aucune erreur dans ce fichier. Le rejeu reproduit `DocumentsImport.run`
(l. 56-86) : un correctif **seulement à l'écran** laisse les 3 essais rouges, volontairement (l'écran n'est pas une
protection : `src/renderer/components/permissions.ts:5`).

## 4. Options de correctif

### (a) `imports/**` (zone SEC) + écran `DocumentsImport.tsx` (zone H, chantier fini : attribution à demander)

- **a1 — écran** : avant `run`, lire `permissionFor('imports.recordDocuments', projectId)` (lecture sans trace) et ne
  rien créer si ce n'est pas « yes » ; masquer « Importer des documents… » (`ImportsTab.tsx:34`) sans ce droit
  (REV-DO-3 « boutons absents ») ; après un échec du lot, afficher ce qui a été créé et désactiver le bouton (doublons).
  Utile, petit, mais **ne ferme pas** l'API (V4, V5) : insuffisant seul.
- **a2 — méthode d'import de dossier côté imports** (`imports.importDocuments`, écriture, ligne Import), qui crée les
  documents et le lot dans une même opération (`asImport`). Exige que le module imports appelle la création de document
  du module Documents (conversion `.one`, Publisher, garde de taille de `documents/index.ts:133-148`) : appel entre
  modules interdit par `lint:boundaries` → contrat hôte à créer par la coordination, nouvelle entrée du catalogue, plus
  écritures de fichiers hors transaction (atomicité réelle difficile). **Lourd**, et ne ferme toujours pas V4/V5 tant que
  `documents.importFile` accepte la provenance d'import.
- Rien dans la seule zone `src/backend/modules/imports/**` ne peut empêcher `documents.importFile` de créer : **aucune
  option sûre n'est entièrement dans la zone SEC.**

### (b) `documents.importFile` (zone SD, exclue — à demander par la procédure) — **option minimale et sûre**

La provenance « import » appartient à la ligne Import (REV-DO-3 c : fichier = Documents, dossier = Import). Garde
unique, avant toute lecture de la source et toute écriture :

- si `p.origin?.kind === 'import'` : décision « à blanc » de `imports.recordDocuments` sur le projet
  (`this.s.checkServiceWrite({ operation, action: 'create', method: 'imports.recordDocuments', target: { projectId } })`,
  motif déjà employé dans `documents/service.ts:2577`) ; refus → `FORBIDDEN`, rien créé ;
- compte partiel (SEC-4, et REV-DR-11 « rien créé dans un domaine qu'on ne voit pas en entier ») : même refus si le
  compte ne lit pas sans condition chaque type de la méthode dans le projet (critère d'`ImportService.partialAccount`,
  `imports/service.ts:515-518` ; décision à blanc `items.get` sur `{ projectId, typeKey }`, cf. `imports/reads.ts`).

Effets : Bruno — chaque fichier refusé, `recordDocuments` refusé, **rien créé** (cohérent) ; fichier seul sans
provenance — inchangé ; administrateur et Responsable — inchangés ; Nina — refus. Ne dépend pas de la grille : quand la
grille remplacera `imports.recordDocuments` par la ligne « Importer et connecteurs » du domaine Documents, seule la
méthode décidée à blanc change. Les 3 essais rouges passent au vert sans toucher l'écran.

### (c) Catalogue (`src/core/access/catalog.ts`, contrat de la coordination)

- c1 : condition par paramètre (« `origin` présent ⇒ exige aussi `imports.recordDocuments` ») : nouvelle forme de règle
  dans `CapabilityPrecision`/`targets.ts`, décision d'accès d'`access/service.ts` (exclu, file `uc08-FRR`) : **lourd**.
- c2 : scinder `documents.importFile` en deux méthodes (fichier seul, groupe `documents` ; fichier d'un lot, groupe
  `imports`) : change le contrat d'API (`contracts/api/documents.ts:626`), l'écran et SD. Propre, mais dépend du contrat
  de la grille (REV-DR-3/4/11) que la coordination fixe : **à reporter à SEC-3r**.

### Recommandation

**(b) maintenant** (minimal, serveur, sans attendre la grille), **plus a1** dès que la coordination attribue l'écran
(meilleur retour à l'écran, bouton absent, plus de doublons au second clic). (a2) et (c) : non, ou à reconsidérer dans
le contrat de la grille.

## 5. Demande à SD (à transmettre par la coordination, procédure `docs/chantiers/controle/PROCEDURE.md`)

> **Objet : SEC-2b — `documents.importFile` accepte une provenance d'import sans lot autorisé.**
>
> Constat vérifié à la tête `72469e97` (essai sonde `tests/integration/sec2b-sonde-import-dossier.test.ts`, 3 rouges) :
> un compte qui a la ligne Documents en écriture sans la ligne Import (modèle Contributeur) crée, par l'import de
> dossier (`DocumentsImport.tsx:68-85`), des documents dont la provenance `{ kind: 'import', importId }` désigne un lot
> que `imports.recordDocuments` refuse ensuite : documents créés, aucun lot tracé. Un compte partiel (SEC-4) obtient le
> même résultat par un appel direct.
>
> Demande (zone `src/backend/modules/documents/**`, `sd-T2c`) : dans `documents.importFile`, **quand `origin.kind ===
> 'import'`**, avant toute lecture de la source (y compris le chemin `.one` de `documents/index.ts:133-148`) et toute
> écriture :
> 1. décider à blanc `imports.recordDocuments` pour le projet (`checkServiceWrite`, comme `service.ts:2577`) ; refus →
>    `FORBIDDEN`, message qui nomme la ligne Import (« l'import d'un dossier demande la permission … ») ;
> 2. refuser de même si le compte ne lit pas sans condition chaque type de la méthode dans le projet (critère « compte
>    partiel » des imports, `imports/service.ts:515-518`) — message SEC-4 du module imports, ou équivalent.
>
> Inchangé : `importFile` **sans** `origin` (ajout d'un fichier, ligne Documents, REV-DO-3 c) ; le contrat d'API. Essais
> à garder verts : les 3 non-régressions de la sonde, `tests/integration/sec-imports-documents.test.ts`,
> `imports.test.ts`, `documents*.test.ts`, e2e `imports.spec.ts`. Quand la grille fixera la ligne « Importer et
> connecteurs » (REV-DR-11), la méthode décidée à blanc sera celle de la grille (SEC-3r).

Demande parallèle à la coordination : attribuer `src/renderer/features/imports/{DocumentsImport,ImportsTab}.tsx`
(propriétaire au registre : H, `UC06.documents-existants`, ligne 123) pour a1.

## 6. Limites et points ouverts

- Écran (V6) : déduit du code, non exécuté dans l'application ; le doublon au second clic n'a pas été rejoué.
- Recherche dans les branches non intégrées actives (SD `18ea3355`, UC08 `4f14dcde`, CF `1e6f63f7`, AP `9969e0f5`) :
  aucune modification de `importFile`, `recordDocuments`, `DocumentsImport.tsx` ou `catalog.ts` sur ce sujet.
- Ouverts : `scanDocuments` lecture ou ligne Import (grille) ; `recordDocuments` sans `batchId` (trace fabricable) ;
  sens de « rattacher » dans SEC-4 (question en attente du propriétaire).
- L'essai sonde est rouge par construction : à ne pas intégrer à la suite avant le correctif (b).
