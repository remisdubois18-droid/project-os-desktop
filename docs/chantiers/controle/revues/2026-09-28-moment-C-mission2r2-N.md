# Revue indépendante — chantier N, relance 2 de la mission 2 (M2R2)

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`25c39f0`**. Elle n'a pas bougé entre le premier
  (16:40Z) et le dernier `git fetch origin` (17:33Z) de la revue.
- **Commits de N depuis la revue précédente** (tête `7598c63`) :
  - `9fe8918` : accusé de réception de LIV-20260928-1605-N, fusion de l'assemblage `8b5107d` ;
  - `25c39f0` : relance 2 de la mission 2 (M2R1-N-1 à M2R1-N-5, test E6).
- **Base** : N contient `8b5107d` (base commune). Relance seule (`git diff 8b5107d 25c39f0`) : **17 fichiers, +349/−26**.
- **Assemblage** : il a avancé deux fois pendant la revue, sans toucher un fichier de N :
  - `8b5107d` pendant l'essentiel de la revue ;
  - `63a330c` (17:20Z) : relance 3 de K intégrée (`sync/service.ts`, `core/access/catalog.ts`,
    `core/access/targets.ts`) ; EC-48 ; LIV-20260928-1605-N consignée. `verify` et `--repeat-each=10` **rejoués sur la
    fusion `63a330c` + `25c39f0`** ;
  - **`de868f7`** (17:30Z, dernier `git fetch`) : lecteur XLSX commun (`src/core/imports/xlsx.ts`,
    `tests/unit/imports.test.ts`) et documents. `npm run check` **rejoué sur la fusion `de868f7` + `25c39f0`** (sans
    e2e : rien de l'interface ni de l'hôte ne change).
- **Autres têtes** : K `b67214d`, puis **`5a3c5b2`** ; L `fdc2863`, puis **`c88e9c6`** (fusion de `de868f7` seulement) ;
  M `422eb77`.
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `scratchpad/revue-n-m2r2` | fusion détachée `8b5107d` + `25c39f0` (avance rapide : arbre identique à N, `403d698`) | `verify`, `--repeat-each=10`, essai e2e du relecteur |
  | `scratchpad/revue-n-m2r2-fusion2` | fusion détachée `63a330c` + `25c39f0` (arbre `aeebadd`), puis `de868f7` + `25c39f0` (arbre `46ff399`) ; commits locaux, aucun push | `verify`, `--repeat-each=10`, `check` |
  | `scratchpad/revue-n-m2r2-asm` | assemblage `8b5107d`, `63a330c`, puis `de868f7` | contrôle des chevauchements |
  | `scratchpad/revue-n-m2r2-essais` | tête N + essais du relecteur | essais, E6 × 20, empreintes, 15 mutations |
  | `/tmp/revue-n-m2r2-ubuntu` | tête N (+ essai du harnais, puis mutations de l'hôte, annulés) | parcours non root |

  Les 6 dossiers `pos-host-run-*` des parcours du relecteur sont supprimés. Les dossiers `pos-host-harness-*` et
  `pos-e2e-*` créés par les e2e ne se distinguent pas de ceux des autres revues : ils sont laissés (EC-48, M2R2-N-4).

## Verdict

**Intégrable avec réserves écrites.**

- **Chevauchements** (P-3) : **aucun chevauchement trouvé**.
- **Bilan** : 0 bloquant, 0 à corriger, **3 mineurs** (réserves écrites) et 1 information.

Ce qui est acquis :

- **M2R1-N-1 est corrigé selon la décision.** A7 : 1, 1 puis **toujours 1** connexion ; constat « attention » et
  accord « local » ancien retiré à la 3.0.0 ; 2 après un nouvel accord explicite. A8 : aucun constat, accord gardé, sur
  deux mises à jour de suite. **Aucun contournement** parmi les neuf essayés (version en service supprimée ou
  absente, manifeste illisible, inspection périmée entre deux mises à jour, origine retirée puis redéclarée, paquet non
  signé puis signé, rétrogradation, réinstallation, nouvel accord « local » demandé, exécution en cours).
- **M2R1-N-2** : « origine (local) » dans la reconduction, la mention « déjà accordée » (rendues dans l'application,
  essai e2e du relecteur) et le résumé du journal.
- **M2R1-N-3** : MN3, MN5 et MN6 sont **détectées par les tests de N**.
- **M2R1-N-4** : borne de 48 Kio en JSON, au courtier et dans le code d'appel du processus isolé. L'essai de
  12 000 caractères de contrôle donne un refus clair `limit` avant l'envoi ; l'exécution se termine normalement (hôte
  isolé réel, non root).
- **M2R1-N-5** : limites écrites dans la fiche ; sans mesure du calcul, le message est « Durée maximale dépassée
  (10 s) » (hôte réel, mutation MH2).
- **E6** : date fixe des paquets de test ; **20 réussis sur 20** ; la mutation qui retire la date est détectée par le
  nouveau test de N. Aucun code ni test ne lit la date des entrées ZIP.
- `npm run verify` vert sur la fusion avec `8b5107d` (**1180 tests, 60 e2e**) et avec `63a330c` (**1189 tests,
  60 e2e**) ; `--repeat-each=10` : 10 sur 10 sur les deux fusions ; `npm run check` vert sur la fusion avec
  `de868f7` (**1190 tests**). Migrations inchangées. Aucune dépendance nouvelle. Aucun fichier d'un autre responsable.

Réserves écrites (mineurs, aucune ne touche la sécurité démontrée) :

- **M2R2-N-1** : trois mutations des corrections survivent aux tests de N (MQ2, MQ5, MQ14) ; les textes du dialogue
  (M2R1-N-2) ne sont rendus par aucun test de N.
- **M2R2-N-2** : le message « 10 s de calcul » reste inexact dans deux cas mesurés.
- **M2R2-N-3** : le contrôle avant l'envoi se contourne par une double sérialisation ; le nom de capacité n'est pas
  borné. Seul le processus de l'extension s'arrête.

## Bloquant

Aucun.

## À corriger

Aucun.

## Mineurs (réserves écrites)

### M2R2-N-1 — Trois mutations survivent aux tests de N ; textes du dialogue non testés (démontré par mutation, et lu)

| Mutation | Effet | Tests de N | Relecteur |
|---|---|---|---|
| MQ2 | origine **non déclarée** par la version en service comptée comme déclarée « local » (`=== false` au lieu de `!== true`) | survit | détectée (C2, C4) |
| MQ5 | version en service **absente ou illisible** : rien d'élargi (`if (!inService) return []`) | survit | détectée (C2) |
| MQ13 | reconduction et « déjà accordée » revenues au seul texte de portée (`InstallDialog.tsx:132` et `:158`) | aucun test ne rend ces textes pour `network.hosts` (lu) | essai e2e du relecteur |
| MQ14 | messages de durée inversés (`host.ts:181`) | survit (parcours non root) | — |

- MQ2 et MQ5 visent deux cas écrits dans la décision et dans le commentaire de `widenedOrigins`
  (`grant-hosts.ts:29-34`) : « non déclarée » et « version en service illisible ou absente ». Le code est correct
  (essais C2 et C4) ; seuls les tests manquent.
- MQ14 : avec la mutation, « boucle » (aucune pause) affiche « (10 s de calcul, attente du choix non comptée) ».
  L'e2e ne vérifie que `/Durée maximale/`.

**Suggestion** : reprendre C2 et C4 ; vérifier le texte des deux messages dans l'e2e non root (« boucle » et
« calcul ») ; un e2e court sur les deux textes du dialogue (le relecteur en fournit un).

### M2R2-N-2 — « 10 s de calcul » inexact après une pause mesurée (démontré, essai U5)

**Où** : `deadline.ts:45` (`suspended` posé dès la première pause mesurée) ; `host.ts:178-185`.

Le drapeau « calcul » reste vrai jusqu'à la fin. Or, hors pause, le décompte est en **temps écoulé**. Essai U5 :

| Cas | Drapeau | Message |
|---|---|---|
| aucune pause | faux | « (10 s) » — exact |
| pause non mesurée | faux | « (10 s) » — exact |
| pause mesurée (3 s de calcul), puis 7 s d'attente hors pause (requêtes réseau, par exemple) | **vrai** | « (10 s de calcul, …) » — 3 s seulement de calcul |
| mesure perdue pendant la pause (expiration immédiate) | **vrai** | « (10 s de calcul, …) » — budget non épuisé |

**Portée** : texte seulement ; la borne reste sûre. M2R1-N-5 demandait un message neutre quand la mesure manque :
c'est fait.

**Suggestion** : « Durée maximale dépassée (10 s, attente du choix non comptée) ».

### M2R2-N-3 — Contrôle avant l'envoi contournable ; nom de capacité non borné (démontré, hôte isolé réel)

**Où** : `sandbox-page.ts:97-103`. Les paramètres sont sérialisés **deux fois** : une fois pour la mesure, une fois
dans `send`. Le nom de capacité (`String(capability)`) n'est pas mesuré.

**Preuve** (essai du harnais, non root, bac à sable actif) :

| Essai | Résultat |
|---|---|
| paramètres de **49 152 octets** en JSON exactement | envoyés ; refus `permission` du courtier (permission non déclarée) ; processus vivant |
| **49 153 octets** | refus `limit` « … l'appel n'est pas envoyé » |
| 12 300 émojis (49 261 octets UTF-8) | refus `limit` avant l'envoi (octets bien comptés) |
| 12 000 émojis (48 060 octets) | envoyés ; refus `permission` |
| accesseur `get body()` : « petit » à la mesure, 12 000 caractères de contrôle à l'envoi | **`limit`** « Message trop volumineux ou mal formé … processus arrêté » |
| capacité de 70 000 caractères | **`limit`** « Message trop volumineux ou mal formé … processus arrêté » |

**Portée** : l'extension arrête sa propre exécution ; rien ne sort ; le courtier n'est pas atteint. La fiche l'écrit
(« un code qui contourne le code d'appel et dépasse 64 Kio arrête son propre processus »), mais sans nommer
l'accesseur ni le nom de capacité.

**Suggestion** : envoyer le JSON déjà mesuré (une seule sérialisation) et borner le nom de capacité ; ou compléter la
limite écrite.

## Information

### M2R2-N-4 — Dossiers temporaires de l'e2e de l'hôte isolé jamais retirés (lu et constaté)

`tests/e2e/extensions-host.spec.ts:55` et `:71` (fichier de N) créent `pos-host-harness-*` (environ 2 Mo) et
`pos-host-run-*` (environ 3,5 Mo) à chaque passage, sans les retirer. 82 dossiers `pos-host-run-*` dans `/tmp` au
moment de la revue. Même nature qu'**EC-48** (`tests/e2e/app.ts`), consigné dans `63a330c`. Antérieur à cette
relance.

### Remarques

- `builder.ts:15` : `export const PACKAGE_ENTRY_DATE` est placé entre deux `import`. Sans effet (les imports sont
  remontés), mais inhabituel.
- Le résumé de `extensions.permission_revoked` et `grantsKept` (`extensions.installed`) ne portent pas les hôtes. La
  demande ne visait que les trois textes ; rien à faire.
- MQ8 (taille en caractères au lieu d'octets au courtier) survit à tous les essais. Sans portée pratique : le code
  d'appel isolé compte en octets UTF-8 et l'hôte borne les messages en octets.

## Vérifié sans constat

### 1. M2R1-N-1 : élargissement jugé sur la version en service (démontré)

**Lecture**

- `widenedOrigins(inService, next, hosts)` (`grant-hosts.ts:35`) : origine accordée, déclarée « local » par le paquet
  et **pas** par la version en service (non locale ou non déclarée). Version absente ou illisible : rien n'est présumé
  « local ».
- Inspection (`service.ts:434`) : version en service relue ; constat « attention » `network_local_widened` ;
  `network.hosts` n'est plus « déjà accordé ».
- Transaction finale (`service.ts:724-730`) : version en service **relue dans la transaction**, avant sa mise à jour ;
  accords élargis retirés, même reconduits (`keepGrants`) ou signés par la même clé ; exécutions arrêtées
  (`service.ts:785`).
- La base refuse la suppression d'une version installée (déclencheur `IMMUTABLE`).

**Essais** (transport réel `pinnedFetch`, résolution simulée vers 127.0.0.1, serveur TCP qui compte les connexions) :

| Essai | Scénario | Résultat |
|---|---|---|
| A7 | 1.0.0 « local » (accord « local »), 2.0.0 non local, 3.0.0 « local » | 1, 1, **1** connexion ; constat « attention » à la 3.0.0, `network.hosts` non « déjà accordé », accord retiré ; **2** après un nouvel accord |
| A8 | 1.0.0, 1.1.0, 1.2.0 déclarées « local », accord **sans** local | aucun constat ; `network.hosts` « déjà accordé » ; accord gardé (`revoked: false`) |
| C1 | suppression de la version en service : refusée (`IMMUTABLE`) ; puis version en service pointant vers une version absente | constat, accord retiré ; 0 connexion nouvelle |
| C2 | manifeste de la version en service illisible | constat, accord retiré ; 0 connexion nouvelle |
| C3 | 3.0.0 inspectée quand 1.0.0 « local » est en service (aucun constat), installée après 2.0.0 non locale | retrait décidé dans la transaction ; refus `permission` ; 0 connexion nouvelle |
| C4 | origine retirée de la 2.0.0 (« Hôte non déclaré »), redéclarée « local » en 3.0.0 | constat, accord retiré ; 0 connexion nouvelle |
| C5 | (a) non signé non local → signé « local », `keepGrants` | constat, accord retiré ; 0 connexion |
| C5 | (b) non signé « local » → signé « local », reconduction explicite | gardé, texte « (local) » montré ; 1 connexion (déclaration inchangée, conforme à la décision) |
| C5 | (c) même cas sans reconduction | retiré ; 0 connexion |
| C6 | après A7 : paquet 1.0.0 identique, puis 1.5.0 « local » | constat bloquant `downgrade`, rien installé ; 2.0.0 reste en service ; refus « boucle locale » ; 0 connexion nouvelle |
| C7 | après A7 : désinstallation, puis 3.0.0 « local » | aucun accord ; refus `permission` ; 0 connexion nouvelle |
| C8 | nouvel accord « local » quand la version en service déclare l'origine non locale | VALIDATION |
| C9 | 3.0.0 (élargie) installée pendant une exécution | exécution `stopped` (« accord réseau non reconduit (hôte local) ») |

A1 à A6, A9, N3, N5, D1, F1, B et L5 de la revue précédente passent toujours (26 essais d'intégration, 26 réussis).

### 2. M2R1-N-2 : « origine (local) » (démontré)

- `grantHostsText` et `grantText` (`permissions.ts`) : utilisés par le tableau (`CodePanel.tsx`), la mention « déjà
  accordée » et la reconduction (`InstallDialog.tsx:132`, `:158`) ; résumé du journal (`service.ts:1184`).
- Essai A10 : `existingGrants` porte les hôtes ; `grantText` donne « tout l'espace ; hôtes : https://nas.exemple.org
  (local) » ; journal : « Permission « Réseau : hôtes déclarés » accordée … (tout l'espace ; hôtes :
  https://nas.exemple.org (local)) ».
- **Essai e2e du relecteur** (application construite) : « Accorder « Réseau : hôtes déclarés » (network.hosts) — déjà
  accordée : tout l'espace ; hôtes : https://api.exemple.org, https://nas.exemple.lan (local) » (mise à jour signée par
  la même clé) ; « Reconduire « network.hosts » — tout l'espace ; hôtes : https://api.exemple.org,
  https://nas.exemple.lan (local) » (mise à jour non signée). **1 réussi.**
- Mutations MQ9 et MQ10 détectées par N.

### 3. M2R1-N-3 : mutations reprises (démontré)

MN3 (A2 de N), MN5 (essai MN5 de N) et MN6 (A1 de N, arrêt attendu) : **détectées par les tests de N**. Le titre du
2e essai M2-N-1 signalé à la revue précédente est désormais couvert par A7 de N (2.0.0 : refus « boucle locale »).

### 4. M2R1-N-4 : borne des paramètres (démontré)

- Courtier (`broker.ts:191-192`) : taille du JSON en octets UTF-8, refus `limit`. Code d'appel isolé
  (`sandbox-page.ts:97-101`) : même mesure, refus avant l'envoi.
- Essai P1 (courtier) : **49 152 octets** envoyés ; **49 153** : « Paramètres trop volumineux (49153 octets en JSON ;
  48 Kio au plus) » ; 12 000 caractères de contrôle : refus (72 061 octets) ; l'appel suivant est traité ; 2 requêtes
  seulement parties.
- Hôte isolé réel, non root (test de N) : `completed` ; « Paramètres trop volumineux (72061 octets en JSON ; 48 Kio au
  plus) : l'appel n'est pas envoyé » ; appel suivant traité (`permission`). Voir aussi M2R2-N-3.
- Mutations MQ6, MQ7 (N) et MQ15 (e2e non root de N) détectées.

### 5. M2R1-N-5 : limites écrites ; message neutre (démontré)

- Fiche, ADR-N6 : dialogue laissé ouvert, choix tardif jamais lu, second dialogue possible, occupation d'un
  emplacement jusqu'à environ 10 s de calcul + 3 × 120 s ; message selon la mesure. `files.choose` compte les appels
  (`filesChosen` incrémenté avant le dialogue) : 3 attentes au plus par exécution.
- Hôte réel, non root : « boucle » → « Durée maximale dépassée (10 s) » ; « calcul » (pendant un choix) → « (10 s de
  calcul, attente du choix non comptée) », 10 382 ms ; « douze » `completed` en 12 109 ms.
- Mutation MH2 (mesure indisponible) : **détectée** (« douze » en `limit`), et les trois messages sont « (10 s) ».
- MQ11 détectée par le test unitaire de N. Réserve M2R2-N-2 pour le cas mesuré.

### 6. Test E6 stable (démontré)

- `builder.ts` : `PACKAGE_ENTRY_DATE` pour toutes les entrées (manifeste, signature, fichiers, extras).
- `npx vitest run tests/integration/extensions-code.test.ts -t "même version, contenu différent"` : **20 réussis sur
  20**.
- MQ12 (date retirée) : détectée par le nouveau test de N (deux paquets construits à 3 s d'écart, horloge simulée).
- **Aucune dépendance à l'heure du paquet** : seul `ZipWriter.add` (`src/backend/util/zip.ts:88`) utilise la date ;
  aucun code d'extension ni aucun test ne la lit (`mtime`, `lastModified`). Les autres consommateurs du constructeur
  (`api-guard.test.ts`, `extension-origin.spec.ts`, specs `extensions*`) passent dans `verify`.

### 7. Parcours non root de l'hôte isolé réel (démontré)

`node scripts/build.mjs` puis `POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs
tests/e2e/extensions-host.spec.ts` : **2 réussis** (41,2 s ; non root : 38,8 s). Compte rendu du harnais : `uid`
1000, bac à sable actif ; `params` `completed` ; choix de 12 s réussi ; calcul pendant un choix arrêté.

### 8. Migrations (démontré)

- `git diff 7598c63 25c39f0 -- src/backend/modules/extensions/migrations.ts` : **vide**.
- `extensions.0003_x3` : **`8244d8e2386cbdb0279df6ca80066840906e38bc81d54fae8de963f012be853a`** (figée, inchangée).
- `extensions.0002_code` : `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` (inchangée).
- `migrations-frozen.test.ts` : 25 réussis (dont l'écriture des empreintes).
- M2R1-N-6 : le commentaire SQL reste tel quel (migration figée) ; la forme `[{ origin, local }]` est décrite dans la
  fiche (ADR-N6).

### 9. Fichiers et chevauchements (démontré)

- Les 17 fichiers de `8b5107d..25c39f0` sont dans « Fichiers attribués » de N : `src/backend/modules/extensions/**`,
  `src/core/extensions/**`, `src/main/extension-host/**`, `src/renderer/features/extensions/**`,
  `tests/{unit,integration}/extensions*`, `tests/e2e/extensions*`, `tests/fixtures/extensions/**`,
  `tests/security/extensions/**`, fiche. **Ni `src/main/main.ts` ni fichier d'un autre responsable.**
- `sandbox-page.ts` importe désormais `core/extensions/permissions.ts`, qui n'importe rien : frontières conformes
  (`lint:boundaries`).
- K `5a3c5b2`, L `fdc2863` (et `c88e9c6`, simple fusion de l'assemblage) et M `422eb77` ne modifient aucun des
  17 fichiers.
- `check-overlaps --chantier N` (copie de l'assemblage `8b5107d`, `63a330c`, puis `de868f7`) : code 0, **aucun
  chevauchement trouvé** (0 bloquant, 0 à examiner ; N : 2 commits non intégrés, base `8b5107d`). `--statique` :
  code 0, même verdict, sur les trois têtes. (La fiche de N dit « incomplète » : branches sans base commune dans son clone.)
- Fusions à blanc (`git merge-tree --write-tree`, tête N `25c39f0`), toutes **sans conflit**, code 0 :

  | Avec | Tête | Arbre |
  |---|---|---|
  | assemblage | `8b5107d` | `403d698` (identique à N) |
  | assemblage | `63a330c` | `aeebadd` (identique à la fusion construite) |
  | assemblage | `de868f7` | `46ff399` (identique à la fusion construite) |
  | K | `b67214d` | `424db02` |
  | K | `5a3c5b2` | `b7da231` |
  | L | `fdc2863` | `a7f1e37` |
  | L | `c88e9c6` | `be6b9c1` |
  | M | `422eb77` | `8c6500e` |

### 10. Dépendances

`package.json`, `package-lock.json` et `DEPENDENCIES.md` inchangés par N. `npm run licenses` non rejoué (aucune
dépendance nouvelle).

### 11. Traçabilité

- LIV-20260928-1605-N : absente de `LIVRAISONS.md` à `8b5107d`, **consignée dans `63a330c`** (ligne 760 ; tirée à
  16:00:24Z). Accusé de réception dans la fiche (16:00Z) ; compte rendu (16:12Z).
- **Compte rendu de N** : les nombres sont **reproduits** (1180 tests réussis, 4 ignorés, 110 fichiers, 1 ignoré ;
  60 e2e, 1 ignoré ; `--repeat-each=10` : 10 sur 10 ; non root : 2 réussis ; E6 : 20 sur 20). N a utilisé
  `POS_E2E_SANDBOX_USER=tester`, le relecteur `ubuntu`. N écrit « Mutations non rejouées par N » : exact.

## Mutations

Script : `gen/revue-m2r2-N-mutations.py` (15 mutations ; 149 tests des 8 fichiers `extensions*` de N, puis les
31 essais du relecteur). Résultats : `gen/revue-m2r2-N-mutations.out`. Hôte isolé : `gen/revue-m2r2-N-host-mutations.sh`
(parcours non root). Résultats : `gen/revue-m2r2-N-host-mutations.out`.

| Mutation | Effet | Tests de N | Relecteur |
|---|---|---|---|
| MN3 | accord ancien (chaîne) lu « local » | **détectée** | détectée |
| MN5 | résultat rendu si l'accès local est retiré pendant la requête | **détectée** | survit |
| MN6 | exécutions non arrêtées au retrait « élargi » | **détectée** | détectée |
| MQ1 | règle ancienne (version en service ignorée) | **détectée** (A7, A8) | détectée |
| MQ2 | origine non déclarée en service comptée « local » | survit | détectée (C2, C4) |
| MQ3 | transaction : paquet pris pour la version en service | **détectée** | détectée |
| MQ4 | inspection : version en service ignorée | **détectée** (A8) | détectée |
| MQ5 | version en service absente ou illisible : rien d'élargi | survit | détectée (C2) |
| MQ6 | borne des paramètres retirée (courtier) | **détectée** | détectée |
| MQ7 | borne à 64 Kio | **détectée** | détectée |
| MQ8 | taille en caractères (courtier) | survit | survit (sans portée pratique) |
| MQ9 | « (local) » retiré du texte des hôtes | **détectée** | détectée |
| MQ10 | hôtes absents du résumé du journal | **détectée** | détectée |
| MQ11 | drapeau « calcul » jamais posé | **détectée** | détectée |
| MQ12 | date des paquets non fixée | **détectée** | survit |
| MQ13 | textes du dialogue sans hôtes (lu, non exécutée) | aucun test | essai e2e du relecteur |
| MQ14 | messages de durée inversés (`host.ts`) | survit (e2e non root) | — |
| MQ15 | contrôle avant l'envoi retiré (`sandbox-page.ts`) | **détectée** (e2e non root) | — |
| MH2 | mesure du calcul indisponible (`host.ts`) | **détectée** (e2e non root) | messages « (10 s) » |

Bilan : 18 mutations exécutées ; **14 détectées par N**. Survivent aux tests de N : MQ2, MQ5, MQ14 (M2R2-N-1) et MQ8
(sans portée).

## Commandes et résultats

| Commande (copie) | Résultat |
|---|---|
| `npm run verify` (fusion `8b5107d` + `25c39f0`, arbre identique à N) — 1er passage | code 1 : `tests/integration/backup-interruptions.test.ts` (fichier hors N) dépasse 20 s sous charge (charge 14 à 16) ; 1179 réussis, 1 échec ; e2e non lancés |
| `npx vitest run tests/integration/backup-interruptions.test.ts` (même copie) | 6 réussis |
| `npm run verify` (même copie) — 2e passage | **code 0** ; frontières conformes ; « aucun chevauchement trouvé » ; **110 fichiers réussis, 1 ignoré ; 1180 tests réussis, 4 ignorés** ; e2e : **60 réussis, 1 ignoré** (6,9 min) |
| `npm run verify` (fusion `63a330c` + `25c39f0`) | **code 0** ; frontières conformes ; « aucun chevauchement trouvé » ; **111 fichiers réussis, 1 ignoré ; 1189 tests réussis, 4 ignorés** ; e2e : **60 réussis, 1 ignoré** (6,0 min) |
| `node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` (fusion `8b5107d`) | **10 réussis** (43,1 s) |
| même commande (fusion `63a330c`) | **10 réussis** (39,3 s) |
| `npm run check` (fusion `de868f7` + `25c39f0`) | **code 0** ; frontières conformes ; « aucun chevauchement trouvé » ; **111 fichiers réussis, 1 ignoré ; 1190 tests réussis, 4 ignorés** |
| `node scripts/build.mjs` puis `POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (`/tmp/revue-n-m2r2-ubuntu`) | **2 réussis** (41,2 s) |
| même parcours, `-g "non root"`, harnais complété par le relecteur | 1 réussi (42,3 s) ; résultats M2R2-N-3 |
| même parcours, mutations MH2, MQ14, MQ15 | MH2 et MQ15 : 1 échec (**détectées**) ; MQ14 : 1 réussi (survit) |
| `npx vitest run tests/integration/zz-revue-m2r2-n.test.ts` (tête) | **26 réussis** |
| `npx vitest run tests/unit/zz-revue-m2r2-n.test.ts` (tête) | **5 réussis** |
| `node scripts/run-e2e.mjs tests/e2e/zz-revue-m2r2-n.spec.ts` (fusion construite) | **1 réussi** |
| `npx vitest run tests/integration/extensions-code.test.ts -t "même version, contenu différent"` × 20 | **20 réussis sur 20** |
| `python3 gen/revue-m2r2-N-mutations.py` (15 mutations) | 12 détectées par N ; MQ2, MQ5 détectées par le relecteur ; MQ8 survit |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` | 25 réussis ; empreintes ci-dessus |
| `node scripts/controle/check-overlaps.mjs --chantier N` (assemblage `8b5107d`, `63a330c`, `de868f7`) | code 0 les trois fois, aucun chevauchement |
| `node scripts/controle/check-overlaps.mjs --statique` (mêmes copies) | code 0 les trois fois, aucun chevauchement |
| `git merge-tree --write-tree` (assemblage `8b5107d`, `63a330c`, `de868f7` ; K `b67214d`, `5a3c5b2` ; L `fdc2863`, `c88e9c6` ; M `422eb77`) | code 0 partout, aucun conflit |

Journaux : `gen/revue-m2r2-N-*.log`, `gen/revue-m2r2-N-mutations.out`, `gen/revue-m2r2-N-host-mutations.out`,
`gen/revue-m2r2-N-harnais-resultat.json`, `gen/revue-m2r2-N-harnais-rapport-nonroot.json`, `gen/revue-m2r2-N-fp.json`,
`gen/revue-m2r2-N-merge-tree.log`, `gen/revue-m2r2-N-e6-x20.log`. Essais : `gen/essais-2026-09-28-mission2r2-N.test.ts.txt`.

## Non vérifié

- **Windows et macOS** : plateformes non activées ; mesure du calcul et dialogue natif non essayés.
- **Dialogue réel** : `shell.chooseFile` remplacé par un double (intégration, harnais).
- **Course entre l'analyse et la transaction finale** (deux installations simultanées) : non orchestrée. Lecture :
  la version en service est relue dans la transaction ; C3 couvre l'inspection périmée.
- **MQ13** : mutation de l'interface lue, non exécutée ; les textes réels sont vérifiés par l'essai e2e du relecteur.
- **Requête vers Internet** et **double pile réelle** : non essayées (serveurs locaux, résolution simulée).
- **Fusion à trois K + L + M avec N** : textuelle seulement (paires).
- **Mode équipe** : non rejoué (fichiers d'accès inchangés par cette relance).

## Demandes au coordinateur

1. **Intégration de N** (relance 2, tête `25c39f0`) possible avec les réserves M2R2-N-1 à M2R2-N-3 écrites (registre,
   fiche). Rejouer `npm run verify` sur l'assemblage après la fusion.
2. **Registre** (`UC38.extensions-x3`) : M2R1-N-1 à M2R1-N-5 et le test E6 levés à l'intégration vérifiée ;
   M2R1-N-6 close comme limite écrite (commentaire SQL figé) ; nouvelles réserves M2R2-N-1 à M2R2-N-3.
3. **Journal des contrats** (`docs/CONTRACTS.md`, § 8), texte proposé :

   > | 2026-09-28 | Module `extensions` (N) | Intégration de la relance 2 de la mission 2 de N (tête `25c39f0`) :
   > élargissement au réseau local jugé sur la déclaration de la **version en service** (origine accordée déclarée
   > « local » par le paquet et non par la version en service, non locale ou non déclarée : constat
   > `network_local_widened`, accord réseau non reconduit, même avec un accord « local » ancien ; déclaration
   > inchangée : rien retiré) ; paramètres d'un appel au courtier bornés à 48 Kio en JSON (`CALL_PARAMS_MAX_BYTES`,
   > refus `limit`) ; résumé de `extensions.permission_granted` avec « hôtes : origine (local) » ; message d'arrêt
   > « Durée maximale dépassée (10 s) » sans mesure du calcul | nouveau refus explicite ; moins de retraits (déclaration
   > inchangée) ; aucune migration |

4. **EC-48** : y inclure `tests/e2e/extensions-host.spec.ts` (fichier de N : `pos-host-harness-*`, `pos-host-run-*`),
   ou le demander à N (M2R2-N-4).
5. **Suite pour N** (prochaine relance, rien de bloquant) : tests MQ2, MQ5, MQ14 et e2e des deux textes du dialogue
   (M2R2-N-1) ; libellé du message (M2R2-N-2) ; une seule sérialisation et nom de capacité borné, ou limite écrite
   complétée (M2R2-N-3).
