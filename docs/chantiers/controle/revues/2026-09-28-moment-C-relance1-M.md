# Revue indépendante — relance 1 du chantier M (Fournisseurs), moment C avant intégration — 2026-09-28

- **Relue** : branche `origin/claude/chantier-m-fournisseurs`, tête `98c46ee`. Base de coordination
  `origin/claude/cool-curie-c6snmd` `8b98a64`. Base commune `1bf81ba`.
- **Diff relu** : `git diff 8b98a64...98c46ee`, soit 42 fichiers, +6 337 / −106. M n'étant pas intégré, tout le diff a
  été relu, y compris les commits de relance `2240ccb` et `acd9c9b`, ainsi que `ba96724`, `26a53a9` et `98c46ee` (fiche
  et note R-31).
- **Mode** : lecture seule. Arbre temporaire `rev-M` créé, puis supprimé. Aucun fichier du dépôt modifié.

## VERDICT : aucun chevauchement trouvé

**CH-36 est corrigé sur la branche, pas encore « résolu »** (P-5) :
- vérifié dans le code : un seul transport HTTP borné (`src/core/providers/transport.ts`, `boundedFetch`) ;
- utilisé par les fournisseurs (`providers/http.ts:18`) et par WebDAV (`connectors/remote.ts:71`) ;
- aucun autre `fetch` dans `src/`.

**Pourquoi le contrôle automatique conclut quand même « chevauchement à résoudre »** : le registre inscrit encore CH-36
« à résoudre ». Sortie de `check-overlaps --chantier M` : 0 bloquant nouveau, 1 bloquant connu (CH-36), 0 à examiner,
0 information. La coordination doit passer CH-36 à « corrigé sur branche », puis à « résolu » après l'intégration
vérifiée.

**Aucun point bloquant.** Deux points sont à corriger :
- R1-M-1 : le secret suit un changement d'hôte fait sur un autre poste (démontré) ;
- R1-M-2 : le jeton WebDAV est affiché « testé » sans aucun test.

| Id | type | UC | chantiers | branches et commits | fichiers | tests | comportement comparé | réutilisation ou seconde implémentation | action proposée |
|---|---|---|---|---|---|---|---|---|---|
| CH-36 (NOUVEAU-C-M-1) | fonction en double chez le même responsable | UC-39, UC-40, UC-41 | M | M `2240ccb` | `src/core/providers/transport.ts` ; `providers/http.ts` ; `connectors/remote.ts` | `tests/unit/providers.test.ts` (transport borné), `tests/integration/providers.test.ts` et `connectors-webdav.test.ts` (C1 « corps lent ») : réussis | Un seul délai couvre la connexion, les en-têtes et le corps. La taille est bornée. Les redirections ne sont jamais suivies (`redirect: 'manual'`). Les erreurs sont classées, et chaque module rédige son message | une seule implémentation (l'ancien transport de `remote.ts` est retiré) | registre : « corrigé sur branche » (`98c46ee`) ; « résolu » après intégration et `npm run verify` sur l'assemblage |
| CH-26 / CH-31 | partage accepté | UC-39 | M, COORD | M `a7c16f9`, `2240ccb` | `connectors/files.ts` (`readExchangeBytes`), `connectors/service.ts` | `connectors*.test.ts` | Le fichier distant est lu en octets, par le même code que le fichier local. Aucune copie de `simulate`, `applyRow`, `readTargetCell`, `columnValueChoices` ni `buildPlan`. `src/core/imports/**` n'est pas touché | réutilisation | rien ; les deux entrées restent « acceptées » |
| NOUVEAU-C-M-3 (EC-45) | déclaration de formats | UC-39 | M, L, COORD | M `2240ccb` | `src/core/connectors/formats.ts` | `tests/integration/connectors-formats.test.ts` (6 tests, marques dans les titres de `it`) | CSV (import et export F2), XLSX (import et export F2), ICS (export F2). Import ICS non déclaré : il reste « à faire », comme le dit la fiche. `declarationProblems(...)` rend `[]`. `src/core/formats/**` et `docs/formats/**` ne sont pas touchés | déclaration dans les fichiers de M, avec le type de L | brancher dans `declarations.ts`, régénérer la matrice (coordination) ; voir R1-M-9 |
| NOUVEAU-C-M-2 / K-5 (EC-44) | dépendance croisée, connue | UC-36, UC-39, UC-41 | K, M | inchangé | `providers/service.ts` (`this.s.proposals.create`), `connectors/service.ts` (`run`) | — | Contrôle à l'entrée seulement, par le dispatcher. Rien de nouveau n'est contourné | aucune réimplémentation de K | suite EC-44 (coordination, puis K) |

- **Fusion à blanc** : `git merge-tree 8b98a64 98c46ee` se fait sans conflit. Depuis `1bf81ba`, la base n'a changé que
  des documents.
- **Recouvrement avec K, L, N** : aucun fichier modifié par M n'est modifié par K (`b632831`), L (`9f2b0c1`) ou N
  (`4f8d22e`).
- **Changement attendu chez L** : la relance de L fait exécuter les fichiers de preuve par le test de la matrice. Les
  marques de M sont dans des titres de `it`, donc compatibles.

**Parties bloquées** : aucune.

**Parties libres** : P1, P5, P2 (WebDAV CSV, XLSX et ICS), politique RC-04 en usage individuel, catalogues.

**Réserves avant intégration** : R1-M-1 et R1-M-2 sont à corriger avant l'intégration (correctifs courts). À défaut,
les consigner comme limites, en corrigeant les affirmations de la fiche.

## Vérifications exécutées (faits)

1. **Tests ciblés sur `98c46ee`** (vitest seulement) :
   - 6 fichiers de M (`tests/unit/providers.test.ts`, `connectors-policy.test.ts`,
     `tests/integration/providers.test.ts`, `providers-simulated.test.ts`, `connectors-webdav.test.ts`,
     `connectors-formats.test.ts`) : **89 réussis sur 89** ;
   - 10 fichiers voisins (`connectors.test.ts` unitaire et d'intégration, `xlsx-sheet`, `migrations-frozen`,
     `formats-matrix`, `access` ×2, `secrets`, `secrets-context`, `backup`) : **155 réussis, 1 ignoré** ;
   - `npm run typecheck` : conforme ;
   - `npm run lint:boundaries` : « conformes ».
2. **Reproduction de B1** :
   - Sonde : j'ai remplacé temporairement `mtime` par `new Date()` dans `files.ts:268`, puis lancé le test « B1 ». Il
     **échoue** avec « Le projet a changé pendant l'écriture du fichier distant ». Avec le correctif rétabli, il
     **réussit**.
   - Sondes supplémentaires, toutes réussies, fichiers de sonde supprimés ensuite :
     - classeur XLSX distant, ligne ajoutée dans le classeur (création dans le projet et référence réécrite), écriture
       retardée de 2,5 s ;
     - `connectors.run` par politique sur ce classeur, écriture retardée de 2,5 s ;
     - agenda ICS distant, écriture retardée de 2,5 s, création puis réécriture.
3. **Journal de l'essai de la coordination** : lu, non relancé (`gen/verify-essai-r1.log`, arbre `/home/user/essai-n3`
   `c440a80`, qui contient `98c46ee`) : 966 tests réussis (4 ignorés) ; 56 parcours e2e réussis, dont
   `connectors-webdav.spec.ts` et `providers.spec.ts` ; 1 ignoré ; sortie 0.

## Bloquant

Aucun.

## À corriger

### R1-M-1 — m2 corrigé en partie : le secret suit un changement d'hôte fait sur un autre poste (démontré)

**Où** :
- `src/backend/modules/connectors/service.ts:303-306` (`secretOf`) ;
- `service.ts:664` et `:699` (`dropSecret`, effacement seulement dans le coffre du poste qui modifie) ;
- `src/backend/modules/providers/service.ts:352` (`originChanged`) ;
- `providers/service.ts:439-441` (`secretFor`) et `:595` (`prepare`).

**Preuve** (sonde S1 et S2, deux applications sur le même espace, donc deux coffres, comme deux postes utilisés l'un
après l'autre selon EC-24 et A-6) :
- **Connecteur WebDAV** :
  - le poste A enregistre le secret ; le poste B change l'adresse de `127.0.0.1:port` vers `localhost:port` (autre
    origine) ; le coffre de B efface le sien ;
  - de retour sur A, `hasSecret` vaut `true` ;
  - l'analyse suivante envoie `Authorization: Basic base64(alice:mot-de-passe)` au nouvel hôte (`GET localhost:…`).
- **Fournisseur** : même scénario. Le test de connexion lancé sur A envoie `Bearer sk-cle-du-poste-A…` au nouvel hôte.

**Cause** : le secret n'est lié à l'adresse qu'au moment d'une modification faite sur le même poste. Rien ne vérifie la
correspondance au moment de l'usage. La restauration d'une sauvegarde dont l'adresse diffère produit le même effet.

**Affirmation de la fiche inexacte** : ligne 316, « ne suit jamais un changement d'hôte ».

**Correction suggérée** :
- conserver dans la valeur du coffre, par la vue `ctx.secrets` de M et sans toucher `secrets.ts`, l'origine liée (et
  l'identifiant pour WebDAV). Par exemple, JSON `{ origin, username, secret }` ;
- dans `secretOf`, `secretFor`, `prepare` et `hasSecret`, refuser un secret lié à une autre origine : état « secret à
  ressaisir », trace ;
- ajouter un test à deux `makeApp` sur le même espace ;
- à défaut, écrire la limite et corriger la phrase de la fiche.

### R1-M-2 — Authentification WebDAV par jeton affichée « testée » sans test (R-26, ADR-M2)

**Où** :
- `src/core/connectors/catalog.ts:61`, capacité « authentification : aucune, mot de passe d'application (Basic) ou
  jeton » d'un connecteur « testé sur serveur simulé » ;
- `src/renderer/features/connectors/ConnectionForm.tsx:242`, option « Jeton ».

**Preuve** :
- Aucun test n'utilise `auth: 'bearer'` ni le mode `bearer:` du serveur simulé (`grep -i bearer tests/` : seulement le
  commentaire du serveur et les tests des fournisseurs).
- La sonde S3 montre que le chemin fonctionne : test de connexion `ok`, application `applied`. Il n'est simplement pas
  prouvé par un test du dépôt.

**Correction suggérée** : ajouter à `connectors-webdav.test.ts` un test « jeton » :
- `dav.set({ auth: 'bearer:…' })` ;
- test de connexion, analyse et application ;
- jeton absent de l'espace.

Sinon, retirer l'option et la mention du catalogue tant qu'elles ne sont pas testées.

## Mineurs

### R1-M-3 — Masquage : une clé tronquée par « ... » (trois points ASCII) n'est pas reconnue

**Où** : `src/core/providers/transport.ts:122-126`. Seuls `**` et `…` (U+2026) valent masque.

**Preuve (sonde S6)** :
- `scrubSecrets('Incorrect API key provided: sk-...WxYz.', [clé], { keyLike: true })` rend le texte inchangé : le
  préfixe et les 4 derniers caractères de la clé restent ;
- `sk-p****WxYz` et `sk-proj-Ab...WxYz` sont bien masqués.

**Correction** : traiter aussi `\.{2,}` comme masque ; ajouter le cas au test unitaire.

### R1-M-4 — m1 : limite mal écrite, remise en état sans condition

**Où** :
- `src/backend/modules/connectors/remote.ts:10` annonce une remise en état « conditionnel[le] » ;
- or `remote.ts:124` n'ajoute `If-Match` que si le PUT a rendu un ETag : sur un serveur sans ETag (ou un PUT sans
  ETag), le PUT ou le DELETE de remise en état est sans condition et peut écraser une modification concurrente.

**Écart avec la fiche** : sa limite (lignes 280 et 334) ne parle que de la relecture avant l'écriture, pas de la remise
en état, qui était l'objet exact de m1.

**Correction** :
- corriger le commentaire ;
- écrire la limite (remise en état sans condition sans ETag) ;
- en option, relire et comparer avant la remise en état.

### R1-M-5 — Détection de concurrence sans ETag jamais exercée

**Où** : le titre du test `tests/integration/connectors-webdav.test.ts:251` dit « modification concurrente détectée »,
mais le test n'en fait aucune. Le chemin `remote.ts:109-113` (relecture puis comparaison avant le PUT) n'est pas
exercé.

**Preuve** : la sonde S5 (modification entre l'analyse et l'application) est bien refusée, mais par l'empreinte de
l'analyse, pas par ce chemin.

**Correction** : un crochet sur le second GET de l'application, ou un titre exact.

### R1-M-6 — m3 : rappel limité et branche principale non testée

**Où** : `connectors/service.ts:965-973`.

- **Branche non testée** : le test (`connectors-webdav.test.ts:454`) ne couvre que la branche « sur ce poste ». Le
  message « Premier envoi de données hors du poste… » n'est pas testé.
- **Rappel limité** : il n'apparaît qu'à la première synchronisation de la connexion (`first`). Après un changement de
  serveur sur la même connexion, aucun rappel n'annonce le premier envoi vers le nouvel hôte.

**Correction** :
- extraire le message dans une fonction pure testée ;
- rappeler aussi l'envoi quand l'origine diffère de celle de la dernière synchronisation appliquée.

### R1-M-7 — Délai WebDAV « réglable » seulement par l'API

**Où** : `ConnectionForm.tsx:148` ne fait que reprendre une valeur existante de `timeoutSeconds`. Aucun champ de
l'interface ne permet de la régler (fiche, ligne 307 : « Délai réglable par connexion »).

**Effet de bord** : changer le délai change `remote`, donc le périmètre de la politique (`service.ts:329-330`). La
politique n'est plus à jour pour un changement inoffensif.

**Correction** :
- ajouter le champ (1 à 600 s), ou écrire « par l'API » ;
- en option, exclure le délai du périmètre de la politique.

### R1-M-8 — Compte rendu inexact sur le contrôle des chevauchements

**Où** : fiche, ligne 333 : « `check-overlaps --chantier M` : 0 bloquant, 0 à examiner ».

**Écart** : le registre de la branche (fusion de `1bf81ba`) contient CH-36 « à résoudre ». Le script affiche donc
« Bloquants déjà connus (1) » et conclut « chevauchement à résoudre ».

**Correction** : rapporter la sortie exacte, et que CH-36 attend la revue.

### R1-M-9 — Déclaration XLSX : la preuve citée ne prouve pas le détail annoncé

**Où** : `src/core/connectors/formats.ts:34` annonce « autres feuilles, styles et formules repris ; une cellule à
formule n'est jamais remplacée ».

**Écart** : la preuve citée (`connectors-formats.test.ts:100`) n'écrit qu'un classeur neuf. La vraie preuve existe
(`tests/integration/connectors.test.ts:745`, fichier attribué à M), mais sans marque et non citée.

**Incohérence de fidélité** : `docs/conception/FORMATS.md:70` dit « couvert F3 pour une feuille de connecteur », alors
que M déclare F2.

**Correction** :
- M ajoute la marque `formats:xlsx:export` au test `connectors.test.ts:745` et le cite ;
- la coordination aligne `FORMATS.md` sur la fidélité retenue (F2 déclaré, ou F3 prouvé).

### R1-M-10 — m5 et m6 : toujours ouverts, non demandés par la relance

- **m6** : la pagination de la liste des modèles (Anthropic, Gemini) n'est écrite nulle part. La fiche, ligne 280, ne
  parle de pagination que pour WebDAV.
- **m5** : la limite (un même serveur simulé pour tous les fournisseurs compatibles OpenAI) est couverte par
  « compatibilité à vérifier ».

**Correction** : ajouter la limite m6 à la fiche.

### R1-M-11 — Cosmétique

- **Indentation irrégulière** : `remote.ts:116`, `:128`, `:144`, `:154`.
- **Petites aides « origine ou hôte d'une adresse » répétées dans M** : `providers/service.ts:157` (`originOf`),
  `connectors/service.ts:147` (`hostOrigin`), `:155` (`hostOf`), `remote.ts:54` (`host`). `checkEndpoint` rend déjà
  l'hôte.
- **`fetch as never`** (`http.ts:18`, `remote.ts:71`) masque le contrôle de type de l'injection. Préférer un type
  compatible.

### R1-M-12 — Statuts de M-1 à M-4 périmés dans la fiche

La fiche indique toujours « en attente d'une réponse » et « Réponse en vigueur : aucune ». Or `QUESTIONS.md` (base
`8b98a64`) les dit « répondue » (REP-20260928-0900-M-1 à M-4). La fiche de K, déjà intégrée, présente le même écart. La
veille horaire ne traite que le statut exact « en attente d'une réponse ».

## Demandes au coordinateur

- **M-1** (répondue, fait par la coordination) : vérifier à l'intégration les libellés `provider`, `provider_run`,
  `secret_set`, `policy_set` et l'origine « assistant » (e2e `providers.spec.ts`).
- **M-2** (répondue) : transmettre à K après l'intégration (REP-M-2) ; à rattacher à EC-44 et K-5 pour `connectors.run`
  et `providers.run`.
- **M-3** (répondue) : ajouter `providers.0001_init` et `connectors.0002_transport_politique` à `INTEGRATED`
  (`tests/unit/migrations-frozen.test.ts`) dans le commit d'intégration. Vérifié : les deux migrations sont **ajoutées**,
  touchées seulement par `917b778` et `a7c16f9`, inchangées pendant la relance. `connectors.0001` n'est pas modifiée
  (ajout en fin de tableau).
- **M-4** (répondue) : mettre à jour `FOURNISSEURS.md` §2, `STATUS.md` (UC-39, UC-40, UC-41), `ECARTS.md` (EC-41, EC-42)
  et `VERIFICATION_WINDOWS.md` (coffre du poste).
- **Nouvelle — registre** :
  - CH-36 → « corrigé sur branche » (`98c46ee`), puis « résolu » après l'intégration vérifiée ;
  - mettre à jour les lignes UC39, UC40 et UC41 ;
  - ajouter une ligne TECH pour le transport HTTP borné et le masquage des secrets (`src/core/providers/transport.ts`,
    responsable M), pour qu'un futur chantier réseau le réutilise au lieu d'en écrire un second.
- **Nouvelle — formats** :
  - brancher `CONNECTORS_FORMATS` dans `src/core/formats/declarations.ts` et régénérer la matrice ;
  - EC-45 : M confirme que **l'import `.ics` n'est pas prévu** dans ce lot (il relève du connecteur CalDAV, « conçu ») ;
  - aligner `FORMATS.md:70` (F3 ou F2), voir R1-M-9.
- **Nouvelle — décision d'intégration** : faire corriger R1-M-1 et R1-M-2 par une courte relance avant l'intégration
  (recommandé), ou intégrer en consignant R1-M-1 comme limite de sécurité (écart) et R1-M-2 comme capacité retirée.
- **Nouvelle — fiches** : à l'intégration, passer M-1 à M-4 (et K-1 à K-7) à « répondue » dans les fiches, avec la
  réponse en vigueur (R1-M-12).

## Vérifié sans constat

- **B1** : corrigé et prouvé. Les entrées ZIP sont datées par l'horodatage de la synchronisation, porté du passage à
  blanc à l'application (`service.ts:1090`, `files.ts:214` et `:268`). Le test « B1 » échoue sans le correctif (sonde) et
  réussit avec. Création, ajout de ligne, politique et ICS avec 2,5 s de latence réussissent (sondes). L'état « testé »
  du XLSX distant est justifié par `connectors-webdav.test.ts` (B1) et `connectors-formats.test.ts` (import et export
  XLSX sur WebDAV).
- **C1 et CH-36** :
  - délai unique sur l'échange entier (`transport.ts:53-104`), taille bornée, redirections manuelles, erreurs classées ;
  - tests « corps lent » : fournisseur (1 s, corps en 2,5 s, `timeout`, rien de créé) ; WebDAV (analyse en échec
    lisible) ; unitaire (délai, trop gros, panne) ;
  - le verrou `inFlight` est désormais borné par ces délais.
- **C2** : tous les appels à `recordFailure` passent `howOf(conn, mode)`. L'échec après un PUT refusé en mode politique
  est tracé `mode: 'policy'`, avec `configuredBy` et `configuredAt`, dans `connector_syncs` et dans l'historique. Le test
  C2 réussit, et l'interface affiche le badge « Par politique ».
- **C3** : `scrubSecrets` est appliqué :
  - aux étapes et à l'erreur du test d'un fournisseur (`providers/service.ts`, avant l'insertion) ;
  - aux échecs des assistants (`fail`) ;
  - aux causes des échecs de synchronisation (`recordFailure`) ;
  - au test et à l'analyse WebDAV (`testRemote`, `snapshot`).

  Le corps d'une réponse WebDAV n'est jamais repris. Le test C3 (clé renvoyée tronquée « sk-mau****QXZW ») la cherche
  dans le résultat, la liste, l'historique, la sauvegarde et l'export : aucune trace. Seule réserve : R1-M-3.
- **m4, m7** : erreur de validation lisible pour un « % » isolé (test), et `pathPart` ne lève plus. Le secret d'une
  connexion est absent de la sauvegarde, de l'export, de l'espace et de l'historique (test).
- **Sécurité** :
  - **clés et secrets** : uniquement par `ctx.secrets` (vue `providers/…`, `connectors/…`) ; jamais rendus à
    l'interface (`hasKey`, `hasSecret`) ; en-têtes masqués dans l'aperçu (`redactHeaders`) ; clés dans les en-têtes,
    jamais dans l'adresse (Gemini : `x-goog-api-key`) ; paramètres jamais journalisés par le dispatcher ;
  - **adresses** : http et https seulement ; `file:`, `data:`, `javascript:` et `ftp:` refusés (sonde S7) ; ni
    identifiant, ni paramètre, ni fragment dans l'adresse ; http hors de la boucle locale seulement avec un accord
    explicite ;
  - **adresses internes** (réseau local, 169.254.x) : acceptées en https ou avec cet accord explicite. C'est un choix
    assumé pour un outil de bureau configuré par son utilisateur (NAS, Nextcloud interne), pas un défaut ;
  - **réseau** : aucun appel réseau par défaut ni à l'ouverture d'un écran (analyse, test et envoi sur action
    explicite) ; tests limités à 127.0.0.1 ; 192.0.2.x toujours refusé avant tout appel ;
  - **sorties d'IA** : seulement des propositions `sourceKind: 'ai'` en attente, créées après l'aperçu exact (empreinte)
    et validées par un humain (e2e du journal).
- **Affichage des états** :
  - chaque entrée « testée » du catalogue cite un test existant (`connectors.test.ts`, `connectors-webdav.test.ts`,
    `providers-simulated.test.ts`) ;
  - les 10 assistants sont exercés chacun contre le serveur simulé de leur protocole ;
  - les entrées « conçu » ne sont ni configurables ni activables ; aucune n'est « vérifiée sur un compte réel » ;
  - réserve : R1-M-2 (jeton).
- **Chevauchements** : tous les fichiers modifiés sont dans l'attribution de la fiche. Ne sont touchés ni
  `src/core/imports/**`, ni `secrets.ts`, ni `src/core/access/**`, ni `src/core/formats/**`, ni `docs/formats/**`.
  `formats.ts` importe seulement le type de L.
- **Migrations** : ajoutées, jamais modifiées ; aucune migration nouvelle pour la relance (le délai est dans le JSON
  `remote`).
- **R-31** : aucun enregistrement ni envoi externe par défaut. Les deux fournisseurs de transcription restent « conçus »
  et leur note est alignée (`98c46ee`).

## Affirmations du compte rendu (fiche, section « Relance 1 »)

| Affirmation | Constat |
|---|---|
| B1 corrigé, test « B1 » échoue sans le correctif | **vraie** (reproduit) |
| C1 et CH-36 : un seul transport, délai sur le corps, tests « corps lent » | **vraie** |
| « Délai réglable par connexion WebDAV » | **en partie** : par l'API seulement (R1-M-7) |
| C2 tracé `mode: 'policy'` avec auteur et date | **vraie** |
| C3 : aucun fragment dans les messages conservés | **vraie** pour les cas testés ; forme « ... » non couverte (R1-M-3) |
| m2 : le secret « ne suit jamais » un changement d'hôte | **inexacte** hors du poste qui modifie (R1-M-1, démontré) |
| m3 : rappel du serveur et de l'envoi hors du poste | **vraie** pour la première synchronisation ; branche « hors du poste » non testée (R1-M-6) |
| m4, m7 | **vraies** |
| m1 : limite écrite | **en partie** : la remise en état sans condition n'est pas écrite, le commentaire dit l'inverse (R1-M-4) |
| Formats CSV, XLSX, ICS déclarés et prouvés ; import `.ics` non prévu | **vraie** ; preuve du détail XLSX incomplète (R1-M-9) |
| NOUVEAU-C-M-2 : rien de contourné | **vraie** (contrôle à l'entrée, EC-44 inchangé) |
| `npm run verify` : 906 tests, 54 e2e | non relancé ; cohérent avec l'essai de la coordination (966 tests, 56 e2e sur l'assemblage K+L+M+N) |
| `check-overlaps --chantier M` : 0 bloquant, 0 à examiner | **incomplète** : CH-36 connu, verdict « chevauchement à résoudre » (R1-M-8) |
| Migrations inchangées depuis la mission 1 | **vraie** |
| Questions : aucune nouvelle | vraie ; mais M-1 à M-4 sont restées « en attente » dans la fiche (R1-M-12) |

## Non vérifié

- **Parcours e2e et `npm run verify` complet** : non relancés, selon la consigne. Seul le journal de l'essai de la
  coordination a été lu.
- **Coffre réel** : `safeStorage` d'Electron sous Windows, et sous Linux sans trousseau.
- **Services réels** : serveurs WebDAV (Nextcloud, ETag au PUT) et API réelles des fournisseurs (formes des messages
  d'erreur, pagination).
- **Proxy** : fonctionnement derrière un proxy.
- **Contrôle de K** : son contrôle sur les méthodes de M dans l'arbre fusionné a été lu, pas testé.

---

Rapport de l’agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md`.
