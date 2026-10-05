# Vérification de levée : lot de contrat K-14 (réserves K14L)

- Publication : rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
**Date : 2026-10-02.** Relecteur indépendant de la coordination, en lecture seule :
- aucun commit, aucune poussée, aucune écriture dans `/home/user/project-os-desktop` ;
- seules commandes git lancées : `log`, `diff`, `show`, `grep` et `branch -r`, qui ne modifient rien ;
- mutations et essai temporaire retirés : `git -C <copie> status --short` est vide à la fin, et la tête reste `307162e` ([V]) ;
- ni e2e ni `npm run verify` lancés ;
- aucune décision du propriétaire n'est prise ici.

Marques :
- **[V]** : vérifié, par lecture (ligne citée) ou par un essai exécuté ;
- **[H]** : hypothèse ;
- **[P]** : proposition du relecteur.

## Têtes relues

- Copie `rv-par1-k14b` (détachée), tête inchangée du début à la fin :
  - `23b54d3` : assemblage poussé, qui contient EC-56 et ses réserves traitées ;
  - `e65034c` : le lot `98dc748`, réappliqué ;
  - `307162e` : la correction `779e65c`, réappliquée. Elle touche 12 fichiers (+712 / −126 lignes) : sources, tests, `CONTRACTS.md` et registre.
- Branches non intégrées, consultées sans les modifier (règle CTRL-5) :
  - K `origin/claude/chantier-k-collaboration` = `9ec7145` ;
  - M `origin/claude/chantier-m-fournisseurs` = `1f4a4f0` : étape 0 de M, non intégrée ;
  - R `origin/claude/chantier-r-noyau`.
  - [V] Aucune ne touche les fichiers du lot : `types.ts`, `dispatcher.ts`, `session.ts`, `call-context.ts`, `capture.ts`, `layout.ts`.
- Lu :
  - les suites `suites-K14lot.md` ;
  - le diff `e65034c..307162e` en entier ;
  - `CONTRACTS.md` §9 dans son nouvel état, et le registre ;
  - `backend-app.ts` (l. 147-160), `sync/index.ts` (l. 173-176), `sync/service.ts` (appels `.replay(`), `sync-server/authority.ts` (l. 254) ;
  - `src/core/contracts/api/sync.ts` (`SyncStatus`, `SyncNode`) ;
  - `src/core/domain/archive-paths.ts` ;
  - sur la branche M : `recordings/migrations.ts` et `M-fournisseurs.md` (l. 2629-2632).
- Journaux et essais : `$SP/gen/par1/rv-k14/levee/`. On y trouve `typecheck.log`, `boundaries.log`, `overlaps.log`, `unit.log`, `integ.log`, `contrats.log`, `mutations.py`, `mutations.log` et `essai.test.ts.txt` (copie de l'essai temporaire).

## 1. État de chaque réserve

| Réserve | État | Preuve |
|---|---|---|
| K14L-1 (majeur) : citations anciennes à l'origine | **levée en partie** | [V] La règle est corrigée dans `CONTRACTS.md` §9.1 point 13, avec son test attendu, et une ligne du registre `UC42.citations-anciennes-equipe` (COORD) l'inscrit.<br>Il reste deux défauts :<br>(a) **la condition préalable n'a pas de responsable réel** (K14V-1) ;<br>(b) la Suite de la revue r4 (l. 426) dit toujours « retirées de la copie de l'état initial ». `suites-K14lot.md` l'annonce pourtant comme corrigée (K14V-4) |
| K14L-2 : relevé des numéros retirés | **levée** | [V] Un seul responsable, K ; une table reproduite et cumulative, ni répliquée ni propre au poste, lue par une fonction exportée par K (`types.ts`, commentaire de `stationEventKinds` ; §9.1 point 8 ; dernier point du §9.3, point 1 ; ligne K du registre) |
| K14L-3 : méthodes « file seulement » | **levée en partie** | [V] Option (b) : `outboxCallMatches` (`capture.ts` l. 257-278) exige la même méthode, les mêmes paramètres et le compte choisi égal au compte attendu ; `null` est refusé. Le reste de risque est écrit (§9.1 point 5). Mutations V1 et V2 tuées.<br>**Manque** : M doit écrire le compte attendu, « titulaire du jeton du poste à l'ajout ». Or aucune méthode de K ne l'expose (`SyncStatus` et `SyncNode` ne portent aucun compte), et ce n'est pas demandé au commit de contrat de K (K14V-2) |
| K14L-4 : échéance de `retire` | **levée** | [V] Le contrat est codé et testé :<br>- `ReplayRequest.source?` et `REPLAY_SOURCES` ;<br>- toute autre valeur est refusée avec `VALIDATION`, sans rien exécuter (`dispatcher.ts` l. 143) ;<br>- `SessionCallInfo.replaySource` (`session.ts` l. 167) et `clockNow()` (l. 129).<br>Règle écrite : §9.1 point 12 et en-tête de `recordingShares.ts`. Mutations V3, V4 et V5 tuées. Réserve d'information sur le garde-fou statique (K14V-5) |
| K14L-5 : garde-fou K14-12 | **levée en partie** | [V] Ce qui est fait : garde-fou par type ; colonnes de texte refusées dans `sharesTable` (témoins) ; règle « ni dans `events.data` » écrite. Mutation V7 (texte non borné) tuée.<br>**La mutation V6 survit** : un `meetingLabel: z.string().max(60)` ajouté à `publish` passe, car le garde-fou prend toute chaîne de 64 caractères au plus pour un identifiant (`contrat-k14.test.ts` l. 131). K14V-3 |
| K14L-6 : noms de fichier | **levée** | [V] `isSafeFileRefName` = caractères interdits de Windows, caractères de contrôle et de sens d'écriture, puis `isPortableSegment` (`capture.ts` l. 133-143). 30 noms refusés au test ; mutations V8 et V9 tuées. Restes d'information : K14V-7 |
| K14L-7 : alias du magasin réservé | **levée** | [V] `resolvedSegment` retire le flux NTFS, les points et espaces finaux et la casse ; `.` et `..` sont appliqués, et un `..` qui remonte au-dessus de la racine rend faux (`layout.ts` l. 40-75). Mutations V10 et V11 tuées. L'essai confirme `files\sub\..\.contents` → vrai, et `files/..\.contents` → faux |
| K14L-8 : réponse 410 | **levée** (règle) | [V] Écrit dans `types.ts` (`sharesTable`) et au §9.1, point 6 : 410 seulement si aucune ligne `active` ne désigne le couple ; correspondance des états vers les codes. Le code reste à écrire par K |
| K14L-9 : les cinq chemins | **levée** (règle) | [V] §9.3, point 2 : cinq chemins avec leur comportement et leurs tests ; le chemin (4) passe par le contrôle de présence fait par l'origine |
| K14L-10 : balayage de Q | **levée en partie** (décision) | [V] La liste fermée est écrite (§9.1, point 11). `tests/qualite/droits-balayage.spec.ts` n'est pas modifié : la livraison à Q reste à faire, comme les suites l'annoncent |
| K14L-11 : encodage de l'enveloppe | **levée** | [V] `safeParse`, puis `PosError('VALIDATION')` avec le champ en cause (`recordingShares.ts` l. 346 et suivantes). Test avec quatre cas. Mutation V14 tuée |
| K14L-12 à K14L-16 | **levées** (règles) | [V] Parcours de dépôt : `FilesPort.stage` et §9.1, point 9 ; `workspace.stageFile` reste une proposition ouverte. Contenu du magasin dans l'état initial : `types.ts` et §9.1, point 3. Ordre : précisions de K avant les gestionnaires de M (§9.3 point 1, §9.4 point 5). Lignes `published` et dernier refus tenus par K (§9.1, points 4 et 5). `stationEventKinds` partout où l'historique est comparé (§9.3, point 2) |
| K14L-17 | sans objet | — |

## 2. `clockNow()` et `replaySource`

- **`clockNow()` est sûr** [V] :
  - méthode ajoutée seulement ; `now()` est inchangée ;
  - **aucun appelant** dans `src` (recherche faite) : aucun effet sur la capture, ni sur l'heure écrite par les services ;
  - les 1 345 tests unitaires et 349 tests d'intégration passent ;
  - au rejeu, la mutation V5 (`clockNow` → `now()`) est tuée ;
  - documentation : `session.ts`, §9.1 point 12, ligne du journal, en-tête de `recordingShares.ts`.
  - Information : rien n'empêche un module de s'en servir pour une écriture. Chaque poste écrirait alors son heure, et les rejeux diverger. Une règle « jamais pour une écriture » existe (« Les écritures gardent `now()` »), mais aucun garde-fou ne la fait respecter [P].
- **`replaySource` ne peut ni fuir ni être posé par un autre chemin** [V] :
  - il n'est posé que par `dispatcher.replay` ;
  - le rejeu est réservé à `sync` à l'exécution : tout autre module reçoit `FORBIDDEN` (`backend-app.ts` l. 147-160) ;
  - le point construit sa demande de rejeu champ par champ (`authority.ts` l. 254), et le protocole est strict : une opération reçue d'un poste ne peut pas porter de `source` ;
  - fuites testées sans résultat : appels imbriqués, appel concurrent, appel suivant, écriture tardive, `outsideOperation` (qui sort du contexte) ;
  - aujourd'hui, K ne pose encore aucune source (trace « aucun (K les ajoute) »). `null` applique la règle la plus stricte, celle du point. Sur un poste, l'échéance reste donc contrôlée tant que K n'a pas posé `'received'` : c'est prudent, et c'est écrit.
  - Limite du garde-fou statique : une source posée en raccourci (`{ ...op, source }`) hors des deux fichiers admis **n'est pas vue**. Mutation V12 survivante ; la variante `Object.assign(op, { source: 'point' })` (V13) est tuée. K14V-5.

## 3. `outboxCallMatches` : comparaison canonique

Essai [V] :
- **Égaux** :
  - ordre des clés, y compris imbriquées et pour des clés entières (`'10'`, `'2'`) ;
  - `__proto__` venu de JSON des deux côtés ;
  - `1` et `1.0` ;
  - `undefined` des deux côtés.
- **Différents** :
  - `"1"` et `1` ;
  - deux tableaux dans un ordre différent ;
  - `null` et `undefined` ;
  - un texte JSON et un objet ;
  - les formes Unicode NFC et NFD ;
  - `__proto__` d'un côté seulement.
- **Égaux au sens de JSON** (attendu, puisque l'élément est relu depuis du JSON) :
  - `-0` et `0` ;
  - `NaN` ou `Infinity` et `null` ;
  - `{ a: undefined }` et `{}` ;
  - `[undefined]` et `[null]`.
- **`BigInt`** : `TypeError`. Aucun schéma de l'API n'en produit [H] (K14V-6, information).

La comparaison est robuste pour des paramètres validés par l'API. À écrire : « égalité au sens de JSON ».

## 4. Non-régression (tête `307162e`)

| Commande | Résultat |
|---|---|
| `npm run typecheck` | sortie 0 [V] |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », sortie 0 [V] |
| `npm run lint:overlaps` | « Verdict : aucun chevauchement trouvé », sortie 0 [V]. 78 signaux : les 77 de la vérification précédente, plus un signal nouveau, `FICHIER_ATTRIBUE_AILLEURS · CH-44` (`TECH.contrat-k14-c5` sur `session.ts`). CH-44 est accepté et ne cède à R que `recordedAs`. Aucune branche R non intégrée ne touche `session.ts` [V] |
| `npx vitest run tests/unit` | **115 fichiers, 1 345 réussis, 5 ignorés (1 350)**, 135 s, sortie 0 [V]. L'auteur annonçait 1 331 ; l'écart vient probablement d'une base plus ancienne pour son compte (`779e65c`) [H] |
| Trois fichiers de contrat (`contrat-k14`, `contrat-k14-rejeu`, `contrat-c5`) | 36 sur 36 [V]. Traces : `16/16` sous la règle par défaut ; « aucun » module qui déclare ; « appels de rejeu qui posent une source : aucun (K les ajoute) » |
| Intégration liée (`capture\|access\|record\|sync\|contrat`, 30 fichiers) | **30 fichiers, 349 réussis**, sortie 0 [V] ; aucun échec, rien à relancer |

## 5. Mutations

Quatorze mutations du relecteur sur les nouveaux garde-fous : 12 tuées, 2 survivantes. Journal : `$SP/gen/par1/rv-k14/levee/mutations.log`.

| N° | Mutation | Tests | Résultat |
|---|---|---|---|
| V1 | `outboxCallMatches` sans contrôle du compte | `contrat-k14` | tuée |
| V2 | forme canonique sans tri des clés | `contrat-k14` | tuée |
| V3 | source du rejeu non validée | `contrat-k14-rejeu` | tuée |
| V4 | rejeu sans source traité comme `'point'` | `contrat-k14-rejeu` | tuée |
| V5 | `clockNow()` rend `now()` | `contrat-k14-rejeu` | tuée |
| V6 | `meetingLabel: z.string().max(60)` dans `publish` | `contrat-k14` | **survit** (K14V-3) |
| V7 | `subject: z.string()` dans `publish` | `contrat-k14` | tuée |
| V8 | `isSafeFileRefName` sans `isPortableSegment` | `contrat-c5` | tuée (2 échecs) |
| V9 | caractères de sens d'écriture admis | `contrat-c5` | tuée |
| V10 | points finaux non retirés (alias Windows) | `contrat-c5` | tuée |
| V11 | `..` à la racine ignoré | `contrat-c5` | tuée |
| V12 | source posée en raccourci dans `sync/index.ts` | `contrat-k14-rejeu` | **survit** (K14V-5) |
| V13 | source posée par `Object.assign` dans `sync/index.ts` | `contrat-k14-rejeu` | tuée |
| V14 | encodage par `parse` brut (`ZodError`) | `contrat-k14` | tuée |

## Constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| K14V-1 | **majeur** (à corriger dans le texte avant la livraison à M ; ne bloque pas K) | **La condition préalable de K14L-1 n'a pas de responsable réel, et la numérotation du §9.4 contredit l'étape 0 de M.**<br><br>Le §9.4 dit deux choses :<br>- point 1 (l. 553) : l'étape 0 de M comprend « migration `recordings.0003_*` (copie des citations anciennes dans `recording_excerpts`, préalable au remplacement par la coordination) » ;<br>- point 3 (l. 559) : il réserve `recordings.0004_*` aux tables du partage.<br><br>[V] Or l'étape 0 livrée par M (branche `1f4a4f0`, non intégrée) dit autre chose :<br>- `recordings.0003_author_account` est le compte auteur, et **ne copie aucune citation** ;<br>- `recordings.0004_excerpts` crée `recording_excerpts`, vide ;<br>- la fiche de M écrit : « Hors de mon travail (coordination, ADK9-5) : citations déjà présentes dans `proposals` avant cette version » (`M-fournisseurs.md` l. 2631).<br><br>[H] Si la coordination remplace les citations anciennes comme le prévoit le §9.1, point 13, sans copie préalable, ces citations sont **perdues à l'origine**, contrairement à Q3 (citation gardée sur le poste). | [P] Désigner un seul responsable de la copie des citations anciennes vers `recording_excerpts` :<br>- soit M, par un ajout à son étape 0 (sa table) ;<br>- soit la coordination, dans la même étape que le remplacement, par une méthode de M.<br><br>Le test attendu du §9.1, point 13, doit vérifier la citation présente dans `recording_excerpts` **avant** le remplacement.<br><br>Corriger le §9.4 : point 1 aligné sur l'étape 0 réelle, tables du partage en `recordings.0005_*`. |
| K14V-2 | mineur (interface de K à ajouter à son commit de contrat) | **Le compte attendu d'un élément de file n'est pas lisible par M.**<br><br>Le §9.1, point 5, impose `account_id` = titulaire du jeton du poste à l'ajout, écrit par M.<br><br>[V] Aucune méthode n'expose ce titulaire : `SyncStatus` et `SyncNode` (`api/sync.ts` l. 36-80) ne portent aucun compte. Le titulaire n'est connu que dans `sync_state.token_account`, une table de K.<br><br>Le §9.3, point 1, ne le demande pas à K. | [P] Ajouter au commit de contrat de K un champ de lecture, par exemple `SyncNode.tokenAccountId` (`null` hors inscription), lu par M avec `ctx.app.call('sync.node')`.<br><br>Écrire la règle d'un élément dont le titulaire a changé (nouveau jeton) : gardé et présenté. |
| K14V-3 | mineur | **Le garde-fou par type prend tout texte court pour un identifiant.** [V] La mutation V6 (`meetingLabel: z.string().max(60)`) survit : `max ≤ 64` suffit (`contrat-k14.test.ts` l. 131). Or un titre de réunion tient souvent en 64 caractères. | [P] Reconnaître un identifiant par **identité** avec `idSchema` (`src/core/contracts/api/common.ts` ; `.optional()` garde le même nœud intérieur), et non par sa longueur. Ajouter le témoin `z.string().max(60)`. |
| K14V-4 | mineur (documentaire) | **La Suite de la revue r4 n'est pas corrigée.** [V] `revues/2026-10-02-revue-ADR-K8-r4.md`, l. 426 : « (3) Citations anciennes … retirées de la copie de l'état initial ». `suites-K14lot.md` annonce cette Suite « corrigée en ce sens ». Deux textes de référence se contredisent. | [P] Corriger la ligne 426, ou y renvoyer au §9.1, point 13, dans le même commit. |
| K14V-5 | information | **Le garde-fou statique des sources de rejeu ne voit pas le raccourci.** [V] La mutation V12 (`{ ...op, source }` dans `sync/index.ts`) survit, car le motif exige `source:` (`contrat-k14-rejeu.test.ts` l. 173). Le risque réel est faible : le rejeu est réservé à `sync` à l'exécution (`backend-app.ts` l. 147-160). | [P] Étendre le motif au raccourci (`\bsource\b\s*[:,}]`). Ajouter le témoin. |
| K14V-6 | information | **`outboxCallMatches`** : égalité au sens de JSON (`-0`, `NaN`, `undefined`) ; `TypeError` sur un `BigInt`. Tout cela est attendu pour des paramètres relus depuis JSON. | [P] Écrire « égalité au sens de JSON » dans le commentaire de `outboxCallMatches`. |
| K14V-7 | information | **Restes sur les noms et l'horloge.**<br>- Essai : `isSafeFileRefName` admet U+200B (espace sans largeur) et U+2028 (séparateur de ligne). C'est un maquillage d'affichage mineur ; aucun risque de chemin, puisque le nom n'est jamais un segment.<br>- `clockNow()` n'a aucun garde-fou d'usage (section 2).<br>- Constante en double : `RECORDING_EXCERPT_NOTICE` (M, branche `1f4a4f0`, `src/core/recordings/excerpt.ts`) et `UNSHARED_RECORDING_MENTION` (lot) portent le même texte ; M dit qu'elle « rejoindra `recordingShares.ts` ». | [P] Refuser aussi U+200B à U+200D, U+2028, U+2029 et U+FEFF dans `UNSAFE_FILE_NAME`.<br><br>Contrôle statique : `clockNow()` jamais dans une écriture (ou bien limité aux gestionnaires de `recordings`).<br><br>À la cession de `recordingShares.ts`, M garde une seule constante. |
| K14V-8 | information | **Vérifié sans écart** [V] :<br>- contrat `ReplayRequest.source` ;<br>- `replaySource` sans fuite ;<br>- `clockNow()` sans appelant ni effet ;<br>- noms portables ;<br>- magasin réservé normalisé ;<br>- erreurs d'encodage en `VALIDATION` ;<br>- règles K14L-2, K14L-8, K14L-9 et K14L-12 à K14L-16 écrites ;<br>- typage, frontières et chevauchements conformes ;<br>- 1 345 tests unitaires et 349 tests d'intégration réussis ;<br>- aucune branche K, M ou R non intégrée sur les fichiers du lot. | Aucune action. |

## Verdict : prêt sous réserves

La correction lève K14L-2, K14L-4, K14L-6, K14L-7, K14L-11 et les règles K14L-8, K14L-9 et K14L-12 à K14L-16. Le code ajouté est sûr :
- `replaySource` ne fuit pas et ne peut être posé que par `sync` ;
- `clockNow()` n'a aucun effet sur l'existant ;
- la comparaison canonique est robuste ;
- aucune régression.

K14L-1, K14L-3, K14L-5 et K14L-10 sont levées **en partie**. Avant la livraison :
- **K14V-1**, majeur, documentaire : désigner le responsable de la copie des citations anciennes, sans quoi elles seraient perdues à l'origine au remplacement, et aligner le §9.4 sur l'étape 0 réelle de M (`recordings.0003` et `0004` déjà pris) ;
- **K14V-4** : corriger la Suite de la revue r4.

Avant le code concerné :
- **K14V-2** : le titulaire du jeton, à exposer par K, avant les gestionnaires « file seulement » de M.

Pendant le code ou au plus tard à l'assemblage : **K14V-3**, puis K14V-5 à K14V-7 (informations). K et M peuvent travailler en parallèle sans fichier commun.

## Suites données par la coordination (2026-10-02)

- **Verdict accepté** : prêt sous réserves ; réserves traitées par la coordination avant la publication (commit « Lot K-14 : réserves de la vérification de levée », sur la branche du lot) ; lot publié dans l'assemblage au moment C MC30 et livré à K et M.
- **K14V-1** (majeur) : traité : la copie des citations anciennes dans `recording_excerpts` est confiée à **M** (sa table ; migration qui suit `recordings.0004_excerpts`, sans modifier `proposals`) ; le remplacement par la coordination n'a lieu que pour une proposition dont la citation y est déjà, sinon la proposition est gardée et signalée ; le test attendu vérifie la citation présente **avant** le remplacement ; `CONTRACTS.md` §9.4 aligné sur l'étape 0 livrée par M (`0003` compte auteur, `0004` table des citations ; tables du partage dans les migrations suivantes).
- **K14V-2** : traité : `SyncNode.tokenAccountId` ajouté à la liste du commit de contrat de K (§9.3 point 1), avec la règle d'un élément dont le titulaire a changé (gardé et présenté).
- **K14V-3** : traité : identifiant reconnu par identité avec `idSchema` ; témoin `meetingLabel: z.string().max(60)` refusé ; mutation V6 détectée.
- **K14V-4** : traité : la Suite K14-5 (3) de la revue r4 renvoie désormais au §9.1 point 13 (remplacement à l'origine).
- **K14V-5** : traité : la source abrégée `{ ...op, source }` est vue par le contrôle statique ; mutation V12 détectée.
- **K14V-6** : traité : « égalité au sens de JSON » écrite dans le commentaire de `outboxCallMatches`.
- **K14V-7** : en partie : caractères invisibles refusés (U+200B à U+200D, U+2028, U+2029, U+FEFF ; mutation détectée) ; contrôle statique de `clockNow()` non ajouté (règle écrite, garde-fou à revoir si un module l'emploie pour une écriture) ; constante en double `RECORDING_EXCERPT_NOTICE` / `UNSHARED_RECORDING_MENTION` : M n'en garde qu'une à la cession de `recordingShares.ts`.
- **K14V-8** : aucune action.
