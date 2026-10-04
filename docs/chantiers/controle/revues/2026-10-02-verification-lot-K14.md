# Vérification ciblée du lot de contrat K-14 et des contrats C5

- Publication : rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
**Date : 2026-10-02.** Relecteur indépendant de la coordination. Vérification faite sur une copie de lecture. Aucun commit, aucune poussée, aucune écriture dans `/home/user/project-os-desktop`. Aucune commande git qui écrit (ni `checkout`, ni `merge-tree`). Les mutations et les deux essais temporaires ont été retirés : `git -C <copie> status --short` est vide à la fin ([V]). Aucune décision du propriétaire n'est prise ici.

Marques :
- **[V]** : vérifié, par lecture du code (ligne citée) ou par un essai exécuté ;
- **[H]** : hypothèse ;
- **[P]** : proposition du relecteur, à trancher par la coordination.

## Têtes relues

- Copie `rv-par1-k14` (détachée), inchangée du début à la fin de la vérification :
  - `ffc0a7a` : base (revue r4 publiée et ses suites) ;
  - `98dc748` : le lot, 9 fichiers, +1 552 / −7 lignes ;
  - `e952573`, `e0f09eb` : EC-56 ; `e0f09eb` est la tête.
- Ordre réel d'intégration (EC-56 d'abord, puis le lot) [V] :
  - méthode : `git apply` du diff EC-56, puis du diff du lot, sur un export de `ffc0a7a` placé hors du dépôt ;
  - les deux s'appliquent sans conflit ;
  - l'arbre obtenu est identique à `e0f09eb` (`src` et `tests`).
- Essais et journaux : `$SP/gen/par1/rv-k14/`. On y trouve `typecheck.log`, `boundaries.log`, `overlaps.log`, `unit.log`, `k14c5.log`, `integ.log`, `mutations.py`, `mutations.log`, et des copies `.txt` des deux essais temporaires.

## Documents lus

- `CLAUDE.md` ;
- `revues/2026-10-02-revue-ADR-K8-r4.md`, en entier : K14-1 à K14-18, « Contenu proposé du lot », « Suites données par la coordination » ;
- `analyse-2026-09-30-decoupage-C4-C7.md` §2 C5 et §3.3 ;
- le diff complet `ffc0a7a..98dc748` ;
- le diff EC-56 de `types.ts` ;
- code relu pour vérifier les affirmations :
  - noyau : `dispatcher.ts`, `call-context.ts`, `session.ts` (`now`, `callInfo`, `outsideOperation`), `main.ts` (l. 184-192) ;
  - accès : `catalog.ts`, `decision.ts`, `presets.ts` ;
  - synchronisation : `sync/station.ts`, `sync/concordance.ts`, `sync/service.ts` (l. 660-731, 755, 801), `sync-server/authority.ts` (l. 1-15, 150-260) ;
  - modules : `recordings/index.ts`, `recordings/service.ts` (l. 699), `core/index.ts`, `backup/audit.ts` (l. 261-287), `extensions/broker.ts` ;
  - tests : `tests/qualite/droits-balayage.spec.ts`, `tests/unit/capture-declarations.test.ts`.

## 1. Couverture de K14-1 à K14-14 et des Suites

Légende de la colonne « État » :
- **réglé** : le lot écrit la règle ou la forme ;
- **délégué** : la tâche est confiée nommément à K, à M ou à la coordination, avec son fichier ;
- **oublié** ou **réserve** : la tâche manque, ou elle est traitée de façon incomplète ou fautive.

| Constat | Ce que demandent les Suites | Ce que fait le lot | État |
|---|---|---|---|
| K14-1 (bloquant pour le code) | (a) à (d) | **Règle écrite** :<br>- `types.ts`, commentaire de `sharesTable` (l. 293-307) ;<br>- `CONTRACTS.md` §9.1, point 6 ;<br>- `SHARED_CONTENT_STATE_EFFECTS` (`capture.ts` l. 221).<br>Code et tests confiés à K (§9.3, points 2 et 3) | réglé et délégué. **Réserve K14L-8** : réponse 410 quand plusieurs partages désignent le même couple (empreinte, projet) ; code 410 de `consent_withdrawn` et de `retired` |
| K14-2 | `x-pos-error`, `reason`, ligne 429, arrêt des `HEAD` du cycle | §9.3, point 1 (commit de contrat de K) | délégué, clairement |
| K14-3 | Retrait par compte des références, balayage limité, `PRAGMA user_version` | Règle « un seul magasin » (`types.ts` l. 255-263, §9.1 point 3) ; `projectColumn` absent : référence comptée pour tout projet | réglé (règle) ; code délégué à K |
| K14-4 | Forme du §1 écrite par la coordination seule | `SharedContentDeclaration`, `ManagedFilesDeclaration`, `stationEventKinds` (`types.ts` l. 231-346). La forme est plus complète que celle proposée : colonnes imposées, écrivains, effets des états | réglé ; le renvoi de K (b)7 est délégué à K (§9.3, point 2) |
| K14-5 (1) | M relancé (étape 0) | §9.4, point 1 | délégué (en cours) |
| K14-5 (2) | Dérogation ADK9-5 : genres d'entité ; nombre et plage gardés et lus par l'intégrité (`audit.ts`) | `stationEventKinds` écrit. L'emplacement du nombre et de la plage est laissé « à fixer par K avec la coordination ». Le message de `audit.ts` est renvoyé à « plus tard » (§9.6) | réglé dans le contrat. **Réserve K14L-2** : deux responsables pour l'emplacement, et une contrainte qui manque |
| K14-5 (3) | Citations anciennes retirées « de la copie de l'état initial » (coordination) | §9.6 point 1 : même texte | **réserve K14L-1 (majeur)** : retirer dans la copie seule casse la concordance à l'inscription du poste d'origine |
| K14-6 | Six lectures, masquage MC24, compteurs chez K | Six lectures avec leurs formes. `masked` sur `RecordingShare` (champs `null`). `projectReaderCount` dans `preview`. `access.projectReaderCount` et `sync.contentDeliveries` confiés à K (§9.3, point 1) | réglé et délégué |
| K14-7 | M : lignes `published` ; K : lignes `received` ; colonnes `direction`, `account_id` | `types.ts` l. 317-326, §9.1 point 4, ligne `IF.k14-ecrivains-contenus`. L'état du dépôt est tenu par K hors de la table | réglé |
| K14-8 | Appel de premier niveau capté, sous le compte du jeton ; « file seulement » refusées en appel direct ; aucune écriture répliquée hors d'un appel | `types.ts` l. 327-340, §9.1 point 5, `IF.k14-file`. Moyen existant vérifié par test (`outsideOperation`). Un seul écrivain de la file : M | réglé, avec un complément sûr dans l'ensemble. **Réserve K14L-3** : les méthodes « file seulement » restent appelables depuis l'interface quand un élément de file existe |
| K14-9 | `flagConsentWithdrawn` rangé dans `methods.stop` | Effet `consent_withdrawn` = `removed` / `kept`. Déclaration attendue de M (§9.4, point 4) | réglé |
| K14-10 | « Les cinq chemins sont ajoutés au tableau du lot avec leurs tests » | Renvoyés au tableau (f) de K (§9.3, point 2). Comportement dit pour (2) (par K14-1 (d)), (3) et (5) | **partiellement oublié (K14L-9)** : (1) et (4) sans règle ; pas de tableau dans le lot |
| K14-11 | M corrige son texte ; borne dans `publish` | `sizeBytes ≤ SHARED_CONTENT_MAX_BYTES` (`recordingShares.ts` l. 161), tué par la mutation A1 [V]. Texte de M : §9.4, point 7 | réglé et délégué |
| K14-12 | Aucun titre dans les opérations ni dans les lignes répliquées ; enveloppe stricte | Aucun titre ni texte dans les paramètres captés [V]. Enveloppe stricte (UTF-8 `fatal`, objet strict, taille bornée) [V] | réglé. **Réserve K14L-5** : garde-fou fondé sur les seuls noms ; l'historique écrit par les gestionnaires captés n'est pas couvert |
| K14-13 | Une seule règle d'identifiants ; échéance de `retire` à l'heure du point | Identifiants créés par le gestionnaire et imposés au rejeu par `createdIds` ; ni `shareId` dans `publish`, ni `grantId` dans `requestGrant` [V]. Échéance « sur l'horloge réelle du point » (§9.4, point 5) | réglé pour les identifiants. **Réserve K14L-4** : l'échéance n'est pas réalisable sur les postes avec les moyens actuels |
| K14-14 | K met K-14 à jour ; registre découpé ; EC-54 inscrit | Ligne découpée en `UC42.partage-enregistrements` (K) et `-module` (M) ; `UC31.actions-extraites-equipe` (EC-54) ; trois lignes `IF.k14-*` [V]. Fiche K-14 : confiée à K | réglé et délégué |
| K14-15 à K14-18 | Écrits au journal des contrats | Ligne du journal et §9.2 [V] | réglé |
| Question A | Lecture seule d'ici R-46 A | §9.4, point 6 | délégué (M) |
| C7 (d)(e) | `pointIdKnown` ; sort des copies à la sortie | §9.3, points 1 et 2 | délégué (K) |
| Ordre | Lot écrit après l'intégration d'EC-56 | §9.6. Application vérifiée dans l'ordre réel [V] | conforme |

## 2. Sécurité

1. **La clé `recordingShares` dans l'index n'ouvre aucun accès** [V] :
   - **Avant tout contrôle** :
     - le dispatcher répond `UNSUPPORTED` (« Opération inconnue ») dès qu'une méthode n'a pas de gestionnaire (`dispatcher.ts` l. 145-150) ;
     - ce refus vient avant la validation des paramètres, les contrôles d'accès et l'ouverture d'une opération.
   - **Mode individuel et compte sans attribution** (test `contrat-k14`) : les codes rendus sont identiques, pour le propriétaire comme pour un compte « Bob » sans attribution ; aucun événement de partage n'est écrit.
   - **Rejeu d'une opération reçue d'un poste plus récent** (essai du relecteur, par `ctx.capture.replay` du module `sync`) :
     - cas essayés : `publish` valide, `retire`, `publish` avec `meetingTitle` et `text` forgés, et une méthode inconnue ;
     - chaque cas rend `UNSUPPORTED`, même sous un compte inexistant ;
     - le nombre d'événements reste à 11 avant comme après.
   - **Méthodes sans gestionnaire** : un essai a appelé toutes les méthodes du contrat (hors `shell.*`) sur l'application assemblée. Les 16 méthodes `recordingShares.*` sont **les seules** sans gestionnaire.
   - **Règle d'accès par défaut** :
     - les 16 méthodes sont sous la règle par défaut (« 16/16 ») : portée espace, écriture, permission explicite ;
     - elles ne sont jamais couvertes par une permission « nature » ni par un autre groupe (`decision.ts` l. 75-76) ;
     - la mutation B4 (une permission « nature » couvrirait aussi la règle par défaut) est tuée ;
     - seul le préréglage administrateur accorde `all` (`presets.ts` l. 17).
   - **Extensions** : le courtier des extensions a sa propre liste fermée de méthodes, sans `recordingShares.*` (`extensions/broker.ts`).
2. **Règles de capture d'un `FileRef`** [V] :
   - **Dispatcher** : `uncapturedReason` n'est pas modifié. Un `FileRef` reste donc capturable parce qu'aucune règle ne le prend.
   - **Motifs disjoints** :
     - `FILE_REF_PARAM` exige un nom terminé par `FileRef(s)`, ou `fileRef(s)` exactement ;
     - `LOCAL_PATH_PARAM` exige `Path` en fin de nom, ou un nom exact ;
     - `SECRET_PARAM` exige `Secret`, `Token`, `Password` ou `Passphrase` en fin de nom, ou un nom exact ;
     - aucun nom ne peut donc satisfaire deux de ces motifs.
   - **Octets et chemins** : `containsBinary(REF)` est faux ; un chemin local garde la priorité (`{ fileRef, sourcePath }` → `local-path`) ; des octets aussi (`binary`).
   - **Garde-fou statique** : il refuse une référence imbriquée, une référence placée sous un autre nom, et une clé `fileRef` qui accepterait un chemin.
   - **Mutations** :
     - B1 (`FILE_REF_PARAM` qui accepte `fileRefPath`) : tuée ;
     - B7 (`fileRefSchema` non strict) : tuée.
   - **Limite** : le nom affiché `fileName` accepte des noms non portables ou trompeurs (K14L-6).
3. **Méthodes « file seulement »** : elles ne sont **pas strictement inappelables** depuis l'interface (K14L-3) [V par lecture] :
   - le canal IPC transmet toute méthode au dispatcher (`main.ts` l. 184-192) ;
   - le gestionnaire ne peut pas distinguer un appel venu de `sync` d'un appel venu de l'interface. `callInfo()` ne porte pas d'origine, et `outsideOperation` sort du contexte (`call-context.ts` l. 110-113) ;
   - le refus repose donc sur la seule présence de l'élément de file. Un appel direct qui reproduit un élément existant (paramètres `{ shareId }`) l'exécute plus tôt, éventuellement sous un compte qui n'est pas le titulaire du jeton ;
   - dans ce cas, l'opération reste « en attente » sans fin, car `sync` n'envoie que les opérations du titulaire (`sync/service.ts` l. 801), alors que l'effet local est déjà appliqué ;
   - l'appel direct n'ouvre aucun droit nouveau (même méthode, mêmes paramètres, contrôle d'accès du compte choisi).
4. **K14-12 : aucun titre ni texte dans les paramètres captés** [V] :
   - **Seul texte libre** : en parcourant les schémas des 10 méthodes captées, le seul champ de texte libre est `retention.justification` (2 000 caractères au plus, admis et écrit au §9.1). Les autres chaînes sont des identifiants (64 caractères au plus), des dates ou une empreinte.
   - **Titre refusé** : `meetingTitle` est refusé dans `publish` et dans `requestGrant`. La mutation A2 est tuée.
   - **Garde-fou fondé sur les noms seulement** : un champ `subject: z.string()` ajouté à `publish` **survit** (mutation B5, K14L-5).
   - **Lecture de l'enveloppe** :
     - un `__proto__` est refusé, et l'UTF-8 invalide aussi ;
     - une marque d'ordre des octets (BOM) en tête est acceptée, sans risque ;
     - une clé en double garde la dernière valeur, sans risque : l'empreinte protège le contenu.

## 3. Exactitude et cohérence

- **`types.ts` ↔ `CONTRACTS.md` §9 ↔ revue** [V] :
  - les colonnes imposées sont identiques dans les commentaires, au §9.1 et dans le garde-fou (`SHARES_COLUMNS`, `CONTENT_COLUMNS`, `OUTBOX_COLUMNS` de `contrat-c5`) ;
  - la déclaration attendue de M (§9.4, point 4) suit la revue, avec `flagConsentWithdrawn` dans `stop` (K14-9) ;
  - `textSha256` est remplacé par `contentSha256` (empreinte de l'enveloppe) : changement cohérent avec K14-12 ;
  - `queue_only` est ajouté aux refus ;
  - `publishProposals` est laissé hors du lot, et écrit comme tel.
- **Règle « un seul magasin »** : cohérente entre `types.ts` (l. 255-263) et le §9.1, point 3. Le garde-fou refuse qu'une même table soit à la fois `sharesTable` et une table de `managedFiles`. Deux réserves :
  - la réponse 410 quand plusieurs partages désignent un même couple (K14L-8) ;
  - le contenu du magasin dans l'état initial (K14L-13).
- **Colonnes imposées** : les tables et colonnes de la déclaration de M seront contrôlées dès qu'elles existent (garde-fou `declarationIssues`, témoins vérifiés). Ce qui n'est pas contrôlé :
  - l'absence d'une colonne de titre ou de texte dans `sharesTable` ;
  - l'absence de clé étrangère vers une table propre au poste ;
  - la présence des lectures dans `uncapturedMethods`.
- **`CONTENTS_DIR`** :
  - réservé [V] ;
  - comparaison sans la casse (mutation A5 tuée) ;
  - une déclaration de M qui le citerait est vue (mutation B2 tuée) ;
  - limite : alias Windows et chemins non normalisés non reconnus (K14L-7).
- **`stationEventKinds`** :
  - il s'agit bien de genres d'entité, jamais d'actions ;
  - le nom est contrôlé (`^[a-z][a-z0-9_]*$`, sans doublon) ;
  - `events` est une table reproduite, hors des empreintes de concordance (`core/index.ts` l. 29, `concordance.ts`) : retirer des lignes de la copie ne casse donc pas la concordance [V] ;
  - pour le **nombre et la plage**, la contrainte « jamais une table répliquée » est juste, mais incomplète. Il ne faut pas non plus une table propre au poste : `removeStationData` la viderait à chaque `sync.join` (`station.ts` l. 19-27 et 42-66). Le relevé du point serait alors perdu sur le poste qui rejoint, dont l'intégrité signalerait des lacunes (K14L-2) ;
  - le contrôle d'intégrité ne regarde que la continuité des numéros, sans chaînage d'empreintes (`audit.ts` l. 261-287). Garder le nombre et la plage suffit donc [V].
- **File : un seul écrivain, M** :
  - ce choix **complète les Suites sans les contredire**. Les Suites (K14-8) disent « exécuté localement comme un appel de premier niveau capté, sous le compte du jeton », sans dire qui retire l'élément ;
  - le §1 de la revue faisait retirer l'élément par `sync` « dans la transaction de cet appel ». K ne le peut pas sans écrire dans la transaction du gestionnaire de M ;
  - le choix du lot est le seul moyen atomique avec l'existant. La règle « compte choisi = titulaire du jeton » s'appuie sur une donnée que K tient déjà (`token_account`, `sync/service.ts` l. 697, 755) ;
  - deux manques : le reste de risque de K14L-3, et l'endroit où K garde le dernier refus pour le « présenter » (K ne peut pas écrire la file, et la transaction de M est annulée en cas de refus) : K14L-15.
- **Erreur d'encodage de l'enveloppe** : `encodeRecordingShareEnvelope` lève une `ZodError` brute. Un texte vide, ou un titre blanc ou trop long, donne donc `INTERNAL` « Erreur interne inattendue » au lieu de `VALIDATION` (essai, K14L-11).
- **Rien d'inexact trouvé dans les affirmations « vérifié » du §9.1** :
  - capture hors de `recordings.*` ;
  - `UNSUPPORTED` avant tout contrôle ;
  - `ModuleContext.files` absent de tout contexte ;
  - `outsideOperation` qui ouvre une opération distincte.

## 4. Parallélisme K / M

- **Frontière des fichiers, nette** [V] :
  - K : `src/core/sync/**`, `src/core/contracts/api/sync.ts`, `src/core/contracts/api/access.ts`, `src/core/access/**`, `src/backend/modules/sync/**`, `src/backend/sync-server/**`, `src/renderer/features/sync/**` et le futur magasin (fichiers nouveaux, à inscrire dans la fiche de K) ;
  - M : `src/backend/modules/recordings/**`, `src/renderer/features/recordings/**` et `recordingShares.ts` après la cession ;
  - aucun des deux ne touche `index.ts` : les ajouts de K vont dans `sync.ts` et `access.ts`, ceux de M dans `recordingShares.ts` ;
  - le registre découpe la ligne de K et celle de M, et nomme trois interfaces `IF.k14-*` ;
  - `lint:overlaps` ne trouve aucun chevauchement. Ses 77 signaux sont identiques au relevé « avant » de l'auteur.
- **Ordre que le lot dit** :
  1. commit de contrat de K : `projectReaderCount`, `contentDeliveries`, précisions d'accès ;
  2. ensuite seulement, les écrans de M et `preview`.
  Les précisions d'accès doivent être intégrées **avant** les gestionnaires de M (K14L-14). Le §9.6 le permet, mais ne l'écrit pas comme une condition.
- **Ordres ou fichiers que le lot ne dit pas** :
  - **échéance de `retire` (K14L-4)** :
    - le gestionnaire de M ne peut pas savoir s'il rejoue au point ou sur un poste : `SessionCallInfo` n'a pas de rôle, et `ReplayRequest.at` est l'heure d'origine ;
    - le signal manquant touche un contrat de la coordination (`types.ts` ou `session.ts`) ;
    - le point est ouvert à « K et M » : deux responsables ;
    - il faut le trancher avant le gestionnaire `retire` de M ;
  - **nombre et plage des numéros retirés (K14L-2)** : écrits par K, lus par la coordination (`audit.ts`). L'emplacement n'est pas fixé et a deux responsables ;
  - **citations anciennes (K14L-1)** : le moyen n'est pas défini et aucune ligne du registre ne porte ce travail. S'il passait par la préparation de la copie, il toucherait `station.ts` (K).

## 5. Non-régression (arbre avec EC-56, tête `e0f09eb`)

| Commande | Résultat |
|---|---|
| `npm run typecheck` | sortie 0 [V] |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », sortie 0 [V] |
| `npm run lint:overlaps` | « Verdict : aucun chevauchement trouvé », sortie 0 ; 77 signaux, identiques au relevé « avant » de l'auteur (`k14-overlaps-avant.txt`) [V]. Le mode statique n'a pas été relancé sur `ffc0a7a` [H] |
| `npx vitest run tests/unit` | **113 fichiers, 1 321 réussis, 5 ignorés (1 326)**, 84 s, sortie 0 [V]. Cohérence des comptes : base 1 284 (journal de l'auteur, non relancé [H]) + 26 (lot) + 11 (EC-56) = 1 321 |
| `npx vitest run tests/unit/contrat-k14.test.ts tests/unit/contrat-c5.test.ts` | 26 sur 26 [V]. Traces : `[K-14] 16/16 sous la règle par défaut` ; `[C5] méthodes à référence de fichier : aucune` ; `[K-14/C5] modules qui déclarent … : aucun` |
| Tests d'intégration liés (`ls tests/integration \| grep -i -E "capture\|access\|record\|sync\|contrat"`, 30 fichiers) | **30 fichiers, 349 réussis**, sortie 0 [V]. Aucun échec, rien à relancer |
| `git apply` dans l'ordre réel (EC-56, puis le lot), sur un export de `ffc0a7a` hors du dépôt | sans conflit ; arbre `src` et `tests` identique à `e0f09eb` [V] |
| `tests/qualite/droits-balayage.spec.ts` | **non lancé** (e2e, hors `verify`). Hypothèse de l'auteur **renforcée** [V] : les 16 méthodes `recordingShares.*` sont les seules sans gestionnaire. Le premier test (assertion stricte, l. 91) les classera « autre (UNSUPPORTED) » et échouera, sauf pour celles dont les paramètres ne seraient pas générés (K14L-10) |

Ni e2e ni `npm run verify` n'ont été lancés, comme le cadre le demande.

## 6. Mutations

Treize mutations au total : cinq reprises de l'auteur, huit du relecteur. Méthode : modification temporaire, tests ciblés, puis retour à l'état initial. Journal : `$SP/gen/par1/rv-k14/mutations.log`.

| N° | Mutation | Tests lancés | Résultat |
|---|---|---|---|
| A1 (auteur 3) | `publish` sans borne `SHARED_CONTENT_MAX_BYTES` | `contrat-k14` | **tuée** (1 échec) |
| A2 (auteur 4) | `publish` accepte `meetingTitle` | `contrat-k14` | **tuée** (2 échecs) |
| A3 (auteur 5) | retrait d'accord : contenu gardé au point | `contrat-k14` | **tuée** |
| A4 (auteur 8) | décodage UTF-8 non strict | `contrat-k14` | **tuée** |
| A5 (auteur 2) | `isReservedFilesEntry` sensible à la casse | `contrat-c5` | **tuée** (2 échecs) |
| B1 | `FILE_REF_PARAM` accepte `fileRefPath` | `contrat-c5`, `capture-declarations` | **tuée** |
| B2 | `.Contents` ajouté à `stationFileDirs` du module `recordings` | `contrat-c5`, `capture-declarations` | **tuée** (« aucune déclaration fautive dans l'assemblage ») |
| B3 | précision de K : `recordingShares.stopAsManager` en **écriture** au lieu d'administration | `contrat-k14`, `access`, `access-precisions-mission3` | **survit** (38 sur 38). Attendu : le test du lot ne contrôle que les méthodes sous la règle par défaut. Aucun test ne fige encore le §9.5 (K14L-14) |
| B4 | une permission « nature » couvre aussi les méthodes sous la règle par défaut | `contrat-k14` | **tuée** |
| B5 | `subject: z.string()` (texte libre) ajouté à `publish` | `contrat-k14` | **survit** (16 sur 16) : garde-fou fondé sur les noms (K14L-5) |
| B6 | arrêt (Q4) : copies supprimées partout | `contrat-k14` | **tuée** |
| B7 | `fileRefSchema` non strict | `contrat-c5` | **tuée** |
| B8 | enveloppe non stricte (champ `html` toléré) | `contrat-k14` | **tuée** |

## Constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| K14L-1 | **majeur** (pour la suite K14-5 (3) ; ne bloque ni K ni M) | **Retirer les citations anciennes « de la copie de l'état initial » casse la concordance du poste d'origine.**<br><br>Le lot (§9.6, point 1, l. 529) reprend le texte des Suites (l. 426).<br><br>[V] `proposals` est une table **répliquée** (`core/index.ts` l. 23). Ses empreintes sont comparées entre le point (`authority.ts` l. 178) et le poste d'origine à l'inscription (`sync/service.ts` l. 689, 712-731).<br><br>[H] Une citation effacée dans la copie seule donne donc « Cet espace ne correspond pas à l'état initial du point : inscription refusée ». Le lot écrit lui-même ce motif pour `workspace_meta` (§9.1, point 8). | [P] Revenir à la voie de la revue (K14-5 (3)) : à l'**origine**, avant l'archive et après la copie par M dans `recording_excerpts`, la coordination remplace `source_excerpt` par `UNSHARED_RECORDING_MENTION` sur le poste d'origine lui-même. Origine et copie restent alors concordantes.<br><br>Corriger le §9.6 et la ligne des Suites.<br><br>Inscrire ce travail et le message de `audit.ts` au registre (COORD).<br><br>Test : passage en équipe avec une citation ancienne, puis inscription d'origine réussie et recherche brute au point. |
| K14L-2 | mineur | **Nombre et plage des numéros retirés : deux responsables et une contrainte incomplète.**<br><br>« Emplacement fixé par K avec la coordination » (`types.ts` l. 231-241 ; §9.6, points ouverts).<br><br>[V] Une table propre au poste est vidée par `removeStationData` à chaque `sync.join` (`station.ts` l. 42-66). Le relevé du point serait perdu sur le poste qui rejoint, et son contrôle d'intégrité signalerait des lacunes. | [P] Un seul responsable, K, dans son commit de contrat.<br><br>Une table **reproduite** (déclarée `reproducedTables`, comme `events`), cumulative : ni répliquée, ni propre au poste.<br><br>Lue par une fonction exportée par K, que `audit.ts` (coordination) appelle ensuite.<br><br>Écrire la contrainte dans `types.ts`. |
| K14L-3 | mineur | **Les méthodes « file seulement » restent appelables depuis l'interface quand un élément de file existe.**<br><br>[V] L'IPC transmet toute méthode (`main.ts` l. 184-192). Aucune origine d'appel n'est visible du gestionnaire (`callInfo()`, `call-context.ts` l. 110-113).<br><br>Un appel direct qui reproduit `{ shareId }` exécute l'élément plus tôt, éventuellement sous un compte qui n'est pas le titulaire du jeton. L'opération reste alors en attente sans fin (`sync/service.ts` l. 801), avec un effet local déjà appliqué.<br><br>Aucun droit nouveau n'est ouvert. | [P] Écrire ce reste de risque au §9.1, point 5, ou fermer l'accès :<br>(a) soit un repère d'origine posé par K pour l'exécution d'un élément de file (contrat de la coordination, par exemple dans `SessionCallInfo`), exigé par le gestionnaire ;<br>(b) soit l'élément de file porte le compte attendu, et le gestionnaire refuse un autre compte (`queue_only`).<br><br>K ne les propose jamais dans ses écrans. |
| K14L-4 | mineur (ordre ; à trancher avant le gestionnaire `retire`) | **Échéance de `retire` « à l'heure du point » : pas réalisable sur les postes avec l'existant.**<br><br>[V] Aucun signal ne distingue, pour un module, le rejeu au point du rejeu sur un poste (`SessionCallInfo` : `operationId`, `method`, `depth`, `replayed`, `service`). `ReplayRequest.at` est l'heure d'origine.<br><br>Le point est laissé ouvert à « K et M » (§9.6) et touche un contrat de la coordination. | [P] Règle : l'échéance est contrôlée à l'origine (horloge du poste) et au point (horloge du point) ; jamais au rejeu, sur un poste, d'une opération reçue du point, car le point fait foi.<br><br>Moyen : un signal posé par K dans son port de rejeu et exposé par la coordination (par exemple `SessionCallInfo.replaySource: 'point' \| 'received' \| null`).<br><br>Décision de la coordination avant le code de M. |
| K14L-5 | mineur | **Garde-fou K14-12 fondé sur les seuls noms ; historique non couvert.**<br><br>[V] La mutation B5 (`subject: z.string()`) survit.<br><br>[V] La pratique actuelle de M met le titre de la réunion dans les résumés d'historique (`recordings/service.ts` l. 699). Un gestionnaire capté qui fait de même garde le titre dans `events` à l'origine (copiable dans un état initial ultérieur) et donne un historique différent selon les postes.<br><br>Aucun contrôle n'interdit une colonne de titre ou de texte dans `sharesTable`. | [P] Garde-fou **par type** : toute chaîne des paramètres captés est un identifiant, une date, une empreinte, une énumération, ou `retention.justification`.<br><br>Ajouter au §9.1, point 1 : « ni dans `events.data` écrit par un gestionnaire capté (identifiants seulement) ».<br><br>Dans `declarationIssues`, refuser une colonne de `sharesTable` qui correspond à `/title\|text\|excerpt\|transcript\|summary/`.<br><br>Afficher « visible de toute l'équipe » à la saisie de la justification. |
| K14L-6 | mineur | **`fileRefSchema.fileName` accepte des noms non portables ou trompeurs**, alors qu'il vient d'un autre poste.<br><br>[V] Essai : `CON`, `nul.txt`, `a:b.docx`, `x.docx:flux` (flux NTFS), `fin.`, `q?.txt`, `a*b`, `<x>`, `a\|b`, `"x"`, `.contents`, et `a‮b.exe` (inversion de sens d'écriture) sont tous acceptés.<br><br>Rien n'interdit à un module de s'en servir dans le chemin donné à `materialize`. | [P] Dans `fileRefSchema` : refuser `<>:"\|?*`, les caractères de contrôle du sens d'écriture (U+202A à U+202E, U+2066 à U+2069), le point ou l'espace final, et les noms réservés de Windows (règle déjà présente pour les archives d'extension, `avoidReservedName`).<br><br>À défaut, écrire dans `FilesPort.materialize` : segments portables seulement, refusés par K ; `fileName` jamais employé tel quel dans un chemin. |
| K14L-7 | mineur | **Le magasin réservé n'est pas reconnu sous ses alias Windows ni dans un chemin non normalisé.**<br><br>[V] Essai :<br>- `isReservedFilesEntry('.contents.')`, `('.contents...')`, `('.contents::$DATA')` rendent faux (Windows ignore le point final : même dossier) ;<br>- `isUnderContentsDir('files/sous/../.contents/x')` et `('files/.contents./x')` rendent faux. | [P] Retirer les points et les espaces finaux ; refuser `:` et les segments `..` (ou normaliser avant le test).<br><br>K normalise avant toute décision dans `materialize` et dans le retrait des données propres au poste. |
| K14L-8 | mineur | **Réponse 410 d'un magasin adressé par (empreinte, projet).**<br><br>Quand deux partages désignent le même couple (cas K14-3), le point ne sait pas quel partage vise un `HEAD`.<br><br>Les codes 410 de `consent_withdrawn` et de `retired` ne sont pas dits (seuls `share_stopped` et `share_purged` le sont ; la revue évoquait `share_withdrawn`). | [P] Écrire au §9.1, point 6 : 410 seulement si aucune ligne `active` ne désigne le couple ; correspondance `consent_withdrawn` → `share_stopped`, `retired` → `share_purged` (comme `SHARED_CONTENT_STATE_EFFECTS`) ; le poste décide d'abord d'après sa ligne répliquée.<br><br>Ou bien un paramètre `shareId` dans la route (choix de K). |
| K14L-9 | mineur | **K14-10 : les cinq chemins ne sont pas « ajoutés au tableau du lot ».**<br><br>Le §9.3, point 2, les renvoie au tableau (f) de K.<br><br>(1) déménagement : aucun test dit.<br><br>(4) contenu jamais déposé : la copie reste `pending` sans fin, sans annonce, et l'origine n'en sait rien.<br><br>« Nouveau dépôt demandé à l'origine » (K14-1 (d)) n'a aucun canal entre postes. | [P] Cinq lignes au §9.3, avec leur comportement attendu. Pour (4) : annonce après un délai, et l'origine contrôle elle-même la présence de ses lignes `published` (`HEAD`, ou `sync.contentDeliveries.present`) puis dépose de nouveau. C'est le seul « canal » vers l'origine ; l'écrire ainsi. |
| K14L-10 | mineur | **Balayage des droits de Q.** [V] Les 16 méthodes `recordingShares.*` sont les seules sans gestionnaire. L'assertion stricte du premier test (`droits-balayage.spec.ts` l. 91) échouera jusqu'aux gestionnaires de M [H : non lancé]. | [P] Le dire à Q (fiche ou `ECARTS.md`). Q range « non livrée » une liste fermée (`RECORDING_SHARE_CAPTURED_METHODS` et `RECORDING_SHARE_READ_METHODS`) qui se resserre d'elle-même quand M livre ses gestionnaires. |
| K14L-11 | mineur | **L'erreur d'encodage de l'enveloppe sort en `INTERNAL`.** [V] Essai : un `text` vide, ou un `meetingTitle` blanc ou de 501 caractères, donne « Erreur interne inattendue » (`ZodError` non convertie, `dispatcher.ts` `toErrorData`). | [P] Employer `safeParse` et lever `PosError('VALIDATION', …)` avec un message exact. Ajouter le témoin au test. |
| K14L-12 | information | **Parcours de dépôt de C5 non écrit.**<br><br>[V] Un appel imbriqué appartient à l'opération de premier niveau. Un gestionnaire qui dépose (`sourcePath`, donc non capté), puis appelle par `ctx.app.call` la variante `fileRef`, rend celle-ci **non captée sans le dire**.<br><br>`FilesPort` est un port du backend : l'interface n'a aucune méthode commune de dépôt. | [P] Écrire au §9.1, point 9 : deux appels de premier niveau (dépôt non capté, puis appel capturable), ou bien `outsideOperation`.<br><br>Envisager une méthode commune du poste, par exemple `workspace.stageFile { path } → FileRef` (coordination), pour que chaque module n'en invente pas une. |
| K14L-13 | information | **Le contenu du magasin part avec l'état initial.** Le magasin est sous `files/`, donc dans l'archive. Un module qui y déposerait un contenu propre au poste (par exemple l'audio avant le partage de C5) le ferait sortir du poste. | [P] Règle : seuls des contenus désignés par `managedFiles` y sont rangés ; la préparation de l'état initial (K) retire de la copie tout contenu non désigné. |
| K14L-14 | information | **Catalogue et précisions d'accès.**<br><br>[V] Les 16 capacités apparaissent dès maintenant dans `access.catalog` (écran des rôles), sous leur nom technique et dans le groupe `default`. Une attribution du groupe `default` faite avant les précisions de K les couvrirait.<br><br>La mutation B3 survit : aucun test ne fige encore le §9.5. | [P] Écrire au §9.6 une condition : les précisions de K sont intégrées avant les gestionnaires de M.<br><br>Le commit de contrat de K comprend un test du §9.5 (administration pour `*AsManager`, `setAuthorization`, `decideGrant`). |
| K14L-15 | information | **File et table des contenus : états non dits.**<br><br>Où K garde-t-il le dernier essai ou refus d'un élément de file ? K n'écrit pas la file, et la transaction de M est annulée au refus.<br><br>Quel état prennent les lignes `published` (`held` ?), et que vaut leur `received_at` (`NULL`) ? | [P] Écrire au §9.1, point 5 : dernier essai et refus tenus par K hors de la file (comme l'état du dépôt) ; règle de nouvel essai pour un refus définitif (point ouvert « élément sans objet »).<br><br>Au point 4 : état des lignes `published`. |
| K14L-16 | information | **Code générique de K et `stationEventKinds`.** [V] Les comparaisons d'historique filtrent par action (`isStationEvent`) : message des écritures faites après l'état du point (`sync/service.ts` l. 722) et dernier événement de contenu (`authority.ts` l. 153-157). | [P] Ajouter aux tâches de K (§9.3) : traiter les genres `stationEventKinds` comme des événements propres au poste partout où l'historique est comparé. |
| K14L-17 | information | **Points vérifiés sans écart** [V] :<br>- aucun accès ouvert ;<br>- rejeu `UNSUPPORTED` sans écriture ;<br>- règles de capture du `FileRef` ;<br>- partition captées / lectures / « file seulement » ;<br>- effets des états conformes à Q4 et K14-9 ;<br>- enveloppe stricte ;<br>- `ModuleContext.files` absent partout ;<br>- application propre après EC-56 ;<br>- aucune régression (unitaires, intégration, typage, frontières, chevauchements). | Aucune action. |

## Verdict : prêt sous réserves

Le lot règle ce que demandaient la revue et ses Suites pour K14-1, K14-3, K14-4, K14-6, K14-7, K14-8, K14-9, K14-12, K14-13 et K14-14. Il délègue clairement K14-2, K14-11, la question A et C7 (d)(e). Il est sûr :
- aucun accès n'est ouvert, en mode individuel comme en équipe, ni par le rejeu ;
- `FileRef` est traité comme voulu.

Il est exact dans ses affirmations vérifiées et ne régresse pas : 1 321 tests unitaires et 349 tests d'intégration réussis, typage, frontières et chevauchements conformes, application propre après EC-56. K et M peuvent travailler en parallèle sans fichier commun.

Réserves :
- **à corriger dans le texte du lot avant la livraison**, ou dans le même mouvement : **K14L-1** (citations anciennes : à l'origine, pas dans la copie, sinon l'inscription d'origine est refusée) ;
- **à trancher avant le code concerné** :
  - **K14L-2** : emplacement du relevé, un seul responsable, table reproduite ;
  - **K14L-4** : échéance de `retire`, signal de rejeu, contrat de la coordination ;
- **pendant le code** : K14L-3 et K14L-5 à K14L-11 ;
- **informations** : K14L-12 à K14L-17.

## Suites données par la coordination (2026-10-02)

- **Verdict accepté** : prêt sous réserves. Le lot n'est **pas encore publié** : il est repris par son auteur (agent de la coordination) avec les choix ci-dessous (R-42, réversibles), puis intégré, vérifié par `npm run verify` et livré à K et M.
- **K14L-1** (majeur) : retenu tel que proposé : les citations anciennes de `proposals.source_excerpt` sont remplacées **à l'origine**, avant l'archive de l'état initial et après leur copie par M dans `recording_excerpts`, par `UNSHARED_RECORDING_MENTION` ; travail de la coordination inscrit au registre ; la Suite K14-5 (3) de la revue r4 est corrigée en ce sens.
- **K14L-2** : un seul responsable, K : table **reproduite** et cumulative pour le nombre et la plage des numéros retirés, lue par une fonction de K que `backup/audit.ts` (coordination) appellera.
- **K14L-4** : l'échéance de `retire` est contrôlée à l'origine et au point, jamais au rejeu sur un poste d'une opération reçue du point ; contrat de la coordination : `ReplayRequest.source?: 'point' | 'received'` (posé par K) et `SessionCallInfo.replaySource`, écrits et testés dans la reprise.
- **K14L-3** : l'élément de file porte le compte attendu ; le gestionnaire « file seulement » refuse (`queue_only`) un autre compte ; reste de risque écrit.
- **K14L-5, K14L-6, K14L-7, K14L-11** : corrigés dans la reprise (garde-fou par type ; noms de fichier portables ; alias du magasin réservé ; `VALIDATION` à l'encodage de l'enveloppe).
- **K14L-8, K14L-9, K14L-12 à K14L-16** : écrits au §9 de `CONTRACTS.md` dans la reprise (410 par couple, cinq chemins, parcours de dépôt de C5, contenu du magasin dans l'état initial, ordre des précisions d'accès avant les gestionnaires de M, état de la file, `stationEventKinds` partout où l'historique est comparé).
- **K14L-10** : sera livré à Q avec le lot (les 16 méthodes rangées « non livrées » dans son balayage, par la liste fermée du contrat).
- **K14L-17** : aucune action.
