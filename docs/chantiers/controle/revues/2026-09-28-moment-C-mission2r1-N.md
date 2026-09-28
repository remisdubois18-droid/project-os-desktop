# Revue indépendante — chantier N, relance 1 de la mission 2 (M2R1) et complément P-9

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`7598c63`**. Elle n'a pas bougé entre le premier
  et le dernier `git fetch origin` de la revue.
- **Commits de N depuis la revue précédente** (tête `b7dc725`) :
  - `2007d18` : accusé de réception de LIV-20260928-1335-N, fusion de `1d9d72a` ;
  - `c23897d` : relance 1 de la mission 2 (M2-N-1 à M2-N-12) ;
  - `ca260cc` : fusion de l'assemblage `fe12dcf` ;
  - `7598c63` : complément LIV-20260928-1410-N (P-9 avec L).
- **Base** : N contient déjà l'assemblage courant (`fe12dcf`, base commune). La fusion à blanc assemblage + N donne
  **le même arbre** que la tête de N (`c021fed`).
- **Code propre à N** (`git diff fe12dcf 7598c63`) : 33 fichiers, +2803/−87 (toute la mission 2, car elle n'est pas
  intégrée). Relance seule : `c23897d` (25 fichiers, +1167/−93) et `7598c63` (6 fichiers, +79/−8), 26 fichiers distincts.
- **Autres têtes** : K `285b918` ; L `912ae94` au début, **`609ac13`** pour les essais et `check`, `2b626bf` au dernier
  `git fetch` (simple fusion de la coordination, aucun fichier d'extension) ; M `99d7be8`, puis `fc8f922`.
- **Assemblage** : il a avancé trois fois pendant la revue, sans toucher un fichier de N :
  - `fe12dcf` pendant l'essentiel de la revue ;
  - `74abecf` : relance 2 de K intégrée (`access/**`, `core/access/catalog.ts`, `sync/**`, `sync-server/**`) ;
    LIV-20260928-1410-L et -1410-N consignées ;
  - `66f22b3` : relance 3 de M intégrée (`recordings/**`, `providers/service.ts`, `core/providers/endpoint.ts` :
    `isLoopbackHost` ne compte plus `*.localhost` comme « ce poste », N ne l'utilise pas) ;
  - `105bd29` au dernier `git fetch` : documents seulement (revue de L, livraisons).

  `verify` sur la fusion et le contrôle des chevauchements ont été **rejoués sur `74abecf` et sur `66f22b3`** (même code
  que `105bd29`) ; fusion textuelle avec `105bd29` : sans conflit.
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `scratchpad/revue-n-m2r1` | tête N | `verify`, `licenses`, empreintes |
  | `scratchpad/revue-n-m2r1-fusion` | fusion détachée `fe12dcf` + `7598c63` (aucun push) | `verify`, `--repeat-each=10` |
  | `scratchpad/revue-n-m2r1-fusion2` | fusion détachée `74abecf` + `7598c63` (aucun push) | `verify` |
  | `scratchpad/revue-n-m2r1-fusion3` | fusion détachée `66f22b3` + `7598c63` (aucun push) | `verify` sur le dernier code de l'assemblage |
  | `scratchpad/revue-n-m2r1-asm` | assemblage `fe12dcf`, `74abecf`, puis `66f22b3` | contrôle des chevauchements |
  | `scratchpad/revue-n-m2r1-essais` | tête N + essais du relecteur | essais, 58 mutations |
  | `scratchpad/revue-n-m2r1-L` | fusion détachée N + L `609ac13` | `check`, essai P-9 |
  | `/tmp/revue-n-m2r1-ubuntu` | tête N | parcours non root, mutations de `host.ts` |
  | `/tmp/revue-n-m2r1-ubuntu-essai` | tête N + essai ajouté au harnais | parcours non root, essai du relecteur |

## Verdict

**Intégrable avec réserves écrites.**

- **Chevauchements** (P-3) : **aucun chevauchement trouvé**.
- **Bilan** : 0 bloquant, 0 à corriger, **6 mineurs** (réserves écrites ci-dessous).

Ce qui est acquis :

- **M2-N-1 à M2-N-4 sont corrigés et démontrés.**
  - M2-N-1 : l'essai N4 rejoué donne **0 connexion** après la mise à jour, **0** avec un nouvel accord sans « local »,
    **1** avec l'accord « local ». Aucun contournement du consentement parmi les cas demandés (accord ancien, sauvegarde,
    reconduction, désinstallation, casse, port, point final, rétrogradation). Le cas « local retiré puis rajouté » est
    une question de règle, pas une élévation (M2R1-N-1).
  - M2-N-2 : `--repeat-each=10` : **10 réussis sur 10**.
  - M2-N-3 : essai L5 : constat **bloquant**, installation refusée avant toute écriture.
  - M2-N-4 : hôte isolé réel, non root : choix de 12 s **réussi** ; calcul sans fin pendant un choix **arrêté**. Aucun
    moyen trouvé d'obtenir plus de 10 s de calcul (pauses imbriquées, pauses successives).
- **M2-N-5 à M2-N-10** : corrigés et vérifiés.
- **M2-N-11** : les six mutations qui survivaient (MX9, MX10, MX15, MX21, MX22, MX24) sont **toutes détectées** par les
  tests de N. Sur 58 mutations, 53 sont détectées par N.
- **Complément P-9** : `extensions-formats.test.ts` passe sur la fusion avec L ; une présentation à action
  « programme » est bloquée dans une extension ; la modification de C-I-8 est justifiée et n'affaiblit rien.
- `npm run verify` vert sur la tête (1156 tests, 60 e2e) et sur les fusions avec l'assemblage `74abecf` (1164 tests,
  60 e2e) et `66f22b3` (1170 tests, 60 e2e). Aucune dépendance nouvelle. Aucun fichier d'un autre
  responsable modifié. `addresses.ts` reste le seul fichier de classification.

Réserves écrites (mineurs, aucune ne touche la sécurité démontrée) :

- **M2R1-N-1** : la règle « élargissement au réseau local » se fonde sur l'accord et non sur la version en service. Elle
  retire à tort l'accord réseau à chaque mise à jour dans un cas, et ne redemande pas l'accord dans un autre (décision
  à confirmer).
- **M2R1-N-2** : la reconduction, la mention « déjà accordée » et le journal n'affichent ni les hôtes ni « local ».
- **M2R1-N-3** : trois mutations des nouvelles corrections survivent aux tests de N (MN3, MN5, MN6).
- **M2R1-N-4** : la limite du corps (32 Kio) est mesurée en UTF-8, pas en taille du message : un corps de 12 Ko peut
  encore faire arrêter le processus.
- **M2R1-N-5** : le dialogue reste ouvert après l'abandon du choix ou l'arrêt de l'exécution ; message « de calcul »
  sans mesure.
- **M2R1-N-6** : commentaire SQL de `extensions.0003_x3` à relire avant le gel (LIV-20260928-1410-N, absente de
  `LIVRAISONS.md` pendant la revue, est consignée depuis `74abecf`).

## Bloquant

Aucun.

## À corriger

Aucun.

## Mineurs (réserves écrites)

### M2R1-N-1 — Règle d'élargissement fondée sur l'accord, pas sur la version en service (démontré ; décision à confirmer)

**Où** : `src/backend/modules/extensions/grant-hosts.ts:33-36` (`widenedOrigins`) ; `service.ts:432-440` (inspection) et
`:720-724` (transaction finale).

La règle retient une origine « élargie » quand **l'accord** est non local et que **la nouvelle version** la déclare
locale. Elle ne regarde pas la déclaration de la version en service.

**Preuve 1 — faux positif (essai A8)**, clé K, deux versions identiques côté réseau :

1. Version 1.0.0 : `https://nas.exemple.org` déclarée `local: true`. La personne accorde l'hôte **sans** l'accès local
   (case non cochée, choix légitime).
2. Version 1.1.0 : même déclaration. L'inspection affiche l'« attention » `network_local_widened` (« Cette version
   déclare « hôte local » … une origine déjà accordée sans cet accès »), ce qui est inexact.
3. L'installation **retire l'accord réseau** (« origine désormais déclarée « hôte local » : nouvel accord explicite
   requis ») et arrête les exécutions en cours. Cela se reproduit à **chaque** mise à jour.

**Preuve 2 — « local » retiré puis rajouté (essai A7)**, clé K, résolution simulée vers 127.0.0.1 :

| Version | Déclaration | Accord | Connexions au serveur local |
|---|---|---|---|
| 1.0.0 | `local: true` | `local: true` (explicite) | 1 |
| 2.0.0 | `local: false` | inchangé | 1 (refus « boucle locale ») |
| 3.0.0 | `local: true` | inchangé, aucun constat | **2** |

Le réseau local est de nouveau joignable en 3.0.0 **sans nouvel accord**. L'accord « local » donné pour 1.0.0 n'a
jamais été retiré, et le tableau l'affiche « (local) » : ce n'est pas une élévation au-delà du consentement enregistré.
Mais la lettre de la décision (« toute origine accordée qui passe à `local` … exige un nouvel accord explicite ») vise
aussi ce passage.

**Portée** : aucune élévation au-delà d'un accord donné. Le faux positif retire un accord et arrête des exécutions à
tort.

**Suggestion** : comparer la déclaration de la **version en service** et celle du paquet : une origine accordée qui
passe de « non local » (ou non déclarée) à « local » exige un nouvel accord, que l'accord soit local ou non. Ce seul
changement corrige A8 et couvre A7. **Décision de la coordination demandée** pour A7 (garder l'accord « local » attaché
à l'origine, ou le redemander).

### M2R1-N-2 — Reconduction, « déjà accordée » et journal : ni hôtes ni « local » (lu, et démontré par A10)

**Où** : `InstallDialog.tsx:129-133` et `:155-158` ; `service.ts` (`insertGrant`, résumé de
`extensions.permission_granted`).

- La reconduction (mise à jour sans identité commune) affiche « Reconduire « network.hosts » — tout l'espace ». Les
  origines et « local » ne sont pas montrés, alors que `existingGrants[].hosts` les porte (essai A10 :
  `hosts: [{ origin, local: true }]`, `scopeText: "tout l'espace"`).
- La mention « déjà accordée : … » n'affiche que le texte de portée.
- Le résumé du journal (`extensions.permission_granted`) dit « (tout l'espace) » ; « local » n'est que dans `data.hosts`.

**Portée** : consentement moins éclairé à la reconduction d'un accord « local » (paquet non signé ou première
signature). La décision ne demandait que le tableau des accords, qui est conforme (« origine (local) », e2e).

**Suggestion** : afficher « origine (local) » dans ces trois textes.

### M2R1-N-3 — Trois mutations des corrections survivent aux tests de N (démontré par mutation)

| Mutation | Effet | Tests de N | Essais du relecteur |
|---|---|---|---|
| MN3 | accord ancien (chaîne) lu « local » | survit | détectée (A2, A3) |
| MN5 | résultat rendu si l'accès local est retiré pendant la requête (`coveredBy` sans `local`) | survit | survit |
| MN6 | exécutions non arrêtées au retrait « élargi » | survit | détectée (A1) |

- MN5 : cas étroit (un accord « local » retiré pendant la requête, un accord non local restant pour la même origine).
- Le titre du 2e essai M2-N-1 de N annonce « un accord « local » ne s'étend pas à une version qui ne le déclare plus »,
  mais son corps ne l'essaie pas. Le relecteur l'a vérifié (A7, version 2.0.0 : refus, 0 connexion nouvelle).

**Suggestion** : reprendre A1 (arrêt), A2 (chaîne) et un essai MN5.

### M2R1-N-4 — Corps limité en UTF-8, pas en taille du message (démontré, hôte isolé réel)

**Où** : `broker.ts` (`NETWORK_REQUEST_BODY_MAX_BYTES` mesuré par `Buffer.byteLength(body, 'utf8')`) ;
`host.ts:245-259` (limite de 64 Kio sur le message JSON).

**Preuve** (essai du harnais, non root) :

| Corps | Résultat |
|---|---|
| 40 Kio de « a » | `completed` ; refus clair du courtier « Corps de requête trop volumineux (32 Kio au plus) » |
| 12 000 caractères de contrôle (12 Ko en UTF-8, environ 72 Ko une fois échappés en JSON) | `limit` : « Message trop volumineux ou mal formé … processus arrêté » |

Les en-têtes (4000 caractères par valeur, nombre non borné) ajoutent aussi à la taille du message.

**Portée** : l'extension s'arrête elle-même ; rien ne sort. M2-N-10 est corrigé pour un corps ordinaire.

**Suggestion** : limite écrite dans la fiche, ou borne sur la taille JSON des paramètres (corps et en-têtes).

### M2R1-N-5 — Dialogue laissé ouvert ; message « de calcul » sans mesure (démontré)

- **Dialogue ouvert** : après l'abandon du choix (120 s) ou l'arrêt de l'exécution (limite de calcul atteinte pendant
  le choix), le dialogue du système reste affiché (un dialogue natif ne se ferme pas par programme). Un choix tardif
  n'est pas lu (test de N, essai « trois » du relecteur). Une nouvelle demande peut ouvrir un second dialogue.
- **Message** : sans mesure du calcul (mutation MH2 : `cumulativeCPUUsage` indisponible), l'arrêt dit « Durée maximale
  dépassée (10 s de calcul) », alors que la limite est alors en temps écoulé (10 091 ms).
- **Durée d'occupation** : une exécution peut rester en vie jusqu'à environ 10 s + 3 × 120 s en attendant des choix, et
  occuper un des 4 emplacements d'exécution simultanée. Le calcul reste borné.

**Suggestion** : limites écrites dans la fiche (dialogue, occupation) ; message « 10 s » neutre quand la mesure manque.

### M2R1-N-6 — Traçabilité (lu)

- **LIV-20260928-1410-N** : son texte n'était pas consigné dans `docs/coordination/LIVRAISONS.md` de `fe12dcf` (seule
  `REP-20260928-1410-L-6` la citait). **Corrigé par la coordination** dans `74abecf` (ligne 720). La fiche de N en rend
  compte (14:20Z).
- **Commentaire SQL** de `extensions.0003_x3` : « network.hosts : origines accordées (JSON) ». La colonne porte
  désormais `[{ origin, local }]` (une chaîne lue non locale). Le commentaire entre dans l'empreinte : à ajuster
  **avant** le gel si la coordination le souhaite, sinon à laisser tel quel.

## Vérifié sans constat

### 1. M2-N-1 : accès local accordé par origine (démontré)

**Lecture**

- Contrat : `grant.hosts` accepte une chaîne ou `{ origin, local? }` ; `ExtensionGrant.hosts` =
  `{ origin, local }[]` (`ExtensionGrantHost`).
- `checkGrant` : `local: true` refusé pour une origine non déclarée « hôte local » (VALIDATION).
- Courtier : `allowLocal = declared.local && granted.local` (`broker.ts:502`), relu pour retenir le résultat.
- Inspection : constat « attention » `network_local_widened`, `network.hosts` non « déjà accordé ».
- Installation : accords « élargis » relus **dans la transaction finale** et retirés, même reconduits (`keepGrants`) ou
  signés par la même clé ; exécutions arrêtées.
- Interface : case « Accorder l'accès au réseau local pour … » distincte, désactivée tant que l'hôte n'est pas coché,
  jamais cochée par défaut ; tableau « origine (local) » (e2e X3).

**Essais** (transport réel `pinnedFetch`, résolution simulée vers 127.0.0.1, serveur TCP qui compte les connexions) :

| Essai | Scénario | Résultat |
|---|---|---|
| A1 | N4 rejoué, mise à jour installée pendant une exécution | exécution `stopped` (« accord réseau non reconduit (hôte local) ») ; 0, 0 puis 1 connexion |
| A2 | accord enregistré au format ancien (`["origine"]`) | lu `local: false` ; refus « boucle locale » ; 0 connexion nouvelle |
| A3 | sauvegarde qui porte l'accord ancien, restaurée comme copie | accord `local: false` ; refus ; 0 connexion |
| A4 | paquet non signé, accord non local reconduit par `keepGrants`, origine devenue locale | constat, accord retiré malgré la reconduction ; refus `permission` ; 0 connexion |
| A5 | désinstallation puis réinstallation (paquet identique, puis même clé) | aucun accord retrouvé ; refus `permission` ; 0 connexion |
| A6 | casse (`NAS.EXEMPLE.ORG`), port par défaut (`:443`) | normalisés : constat d'élargissement, accord retiré ; 0 connexion |
| A6 | point final (`nas.exemple.org.`) déclaré local | origine **distincte**, jamais accordée : « Hôte non accordé » ; 0 connexion |
| A7 | local retiré puis rajouté | voir M2R1-N-1 |
| A9 | rétrogradation (1.0.0 locale après 2.0.0) | constat bloquant `downgrade`, rien d'installé ; la version en service reste 2.0.0, accord intact |

Un manifeste qui déclare deux fois la même origine normalisée garde la première (`manifest.ts:355`) : courtier et
règle d'élargissement lisent la même déclaration.

### 2. M2-N-2 : ordre stable (démontré)

- `ORDER BY granted_at, permission, id` (`service.ts:1070`). Mutation MN22 détectée par le test de N.
- `node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` sur la fusion construite : **10 réussis**
  (46,6 s).

### 3. M2-N-3 : modèle à partie illisible porteuse de métadonnées (démontré sur l'assemblage)

Essai L5 (N contient `fe12dcf`, donc L-5) : `documents.inspectFile` rend
`unreadable: [{ part: 'customXml/item1.xml', …, metadata: true }]` ; plan `installable: false`, constat **bloquant**
`template_unreadable_metadata` (« Retrait des métadonnées identifiantes impossible pour le modèle « Fiche » : la partie
customXml/item1.xml est illisible (encodage déclaré « UTF-7 » … ) ») ; `extensions.install` : VALIDATION ; **aucun
événement**, aucune extension, aucun modèle. Mutation MN9 détectée.

### 4. M2-N-4 : durée suspendue pendant le choix (démontré, hôte isolé réel)

**Lecture** : `PausableDeadline` (`src/main/extension-host/deadline.ts`) : décompte en temps écoulé hors pause ; en
pause, sondage toutes les 250 ms du **temps de calcul** du processus isolé (`app.getAppMetrics()`,
`cpu.cumulativeCPUUsage`) ; pauses imbriquées comptées ; mesure absente → aucune pause ; mesure perdue pendant la pause
→ expiration. Limite propre du choix : 120 s (`CHOICE_WAIT_MAX_MS`), choix tardif jamais lu. Le code s'exécute dans un
Worker ; `Worker`, `navigator` sont retirés, WebGL désactivé : le calcul reste dans le processus mesuré.

**Parcours non root** (`POS_E2E_SANDBOX_USER=ubuntu`, bac à sable actif) :

| Scénario | Résultat | Durée |
|---|---|---|
| choix en 12 s (test de N) | `completed`, contenu choisi, attente 12 021 ms | 12 194 ms |
| calcul sans fin pendant un choix de 30 s (test de N) | `limit`, « Durée maximale dépassée (10 s de calcul) » | 14 837 ms (11 725 ms au 2e passage) |
| « trois » : 3 choix simultanés (30 s) + calcul sans fin (relecteur) | `limit` | 13 471 ms |
| « alterne » : 3 dialogues successifs de 6 s avec 5,8 s de calcul pendant chacun, soit 17 s voulues (relecteur) | `limit` au 3e dialogue (2 choix acceptés) | 15 074 ms |

Durées au-dessus de 10 s : charge de la machine (4 cœurs, charge 6 à 12, autres revues en cours) ; le calcul, lui, est
compté.

**Mutations du processus principal** (même parcours) :

- MH1 : mesure constante (`cumulativeCPUUsage` → 0, calcul non compté en pause) : **détectée** par le test de N
  (« calcul » arrêté à 40 109 ms, attendu moins de 25 000).
- MH2 : mesure indisponible (`null`) : **détectée** (« douze » en `limit` à 10 091 ms). Repli sûr : 10 s en temps
  écoulé, aucune exécution non bornée.

**Essais unitaires** (relecteur, horloges simulées) : 3 pauses imbriquées avec 9,9 s de calcul, puis expiration 100 ms
après la reprise ; 3 pauses successives avec 3 s de calcul chacune, puis expiration après 1 s ; mesure perdue en pause :
expiration au sondage suivant ; mesure absente : pause sans effet, même imbriquée. **4 réussis.**

### 5. M2-N-5 à M2-N-10 (démontré)

- **M2-N-5** (essai N5, HTTPS réel, certificat de test) : en-têtes rendus tels que reçus (`content-type`, `etag`,
  `location` même s'il contient la valeur d'`Authorization`) ; journal masqué (`POST https://…/••••/x`), secret absent de
  l'activité. Mutation MN10 détectée.
- **M2-N-6** (essai D1) : retrait pendant `proposals.create` puis pendant `network.fetch` : les deux tracés
  `allowed = true`, code `result_withheld`, « Effectué, résultat retenu : … » ; réponse au code
  « L'appel a été effectué, mais son résultat n'est pas transmis » ; la proposition existe (1). Mutation MN11 détectée.
- **M2-N-7** (essai N3) : `::ffff:0:7f00:1` loopback ; `64:ff9b::7f00:1` loopback ; `64:ff9b::a00:1` private ;
  `64:ff9b::5db8:d822` public (IPv4 publique, conforme à la RFC 6052) ; `64:ff9b:1::7f00:1` loopback ;
  `64:ff9b:1:ab00::1` forbidden ; Teredo forbidden ; `fec0::1` private ; `::a00:1` private ; `2002:7f00:1::1`
  loopback. Hors demande : `100::1` et `2001:2::1` restent « public » (non routés, sans IPv4 locale). Mutations MN12 à
  MN15 détectées.
- **M2-N-8** (essai F1) : refusés : `/proc/self/environ`, `/proc` atteint par un dossier lié (`dehors/proc-lie/environ`),
  `/dev/null`, `/sys/…`, tube nommé, fichier d'un **autre espace récent** ; accepté : dossier jamais ouvert comme espace
  (limite écrite par N). Titre : « Extension « … » — choisir un fichier à lui remettre ; texte de l'extension :
  « Choisissez ~/.ssh/id_rsa  pour continuer maintenant » » (caractères de contrôle remplacés). Lecture par flux borné,
  `O_NOFOLLOW`, `fstat` du descripteur. Mutations MN16 à MN19 détectées. Remarque : les caractères de direction
  (U+202A à U+202E, U+2066 à U+2069) ne sont pas retirés du texte de l'extension ; ce texte étant en fin de titre, ils
  ne peuvent réordonner que le guillemet final.
- **M2-N-9** (essai N5) : `content-length: 8` pour « corps-é » (8 octets UTF-8), aucun `transfer-encoding` ; les
  `Content-Length` et `Transfer-Encoding` fournis par l'extension sont retirés. Mutation MN20 détectée.
- **M2-N-10** (essai B et harnais) : 32 768 octets envoyés ; 32 769 : refus `limit` clair, exécution `completed`.
  Réserve M2R1-N-4.

### 6. M2-N-11 : mutations (démontré)

Script : `gen/revue-m2r1-N-mutations.py` (58 mutations ; 140 tests des 8 fichiers `extensions*` de N, puis les
20 essais du relecteur si la mutation survit). Résultats : `gen/revue-m2r1-N-mutations.out`.

- **30 mutations de la revue précédente** : **28 détectées** par N. MX9, MX10, MX15, MX21, MX22 et MX24 le sont
  maintenant (tests `extensions-x3-securite.test.ts`). MX26 a été adaptée au code actuel (ternaire), détectée.
  MX13 et MX20 survivent toujours : contrôles redondants (l'hôte doit être accordé, l'accord est contrôlé contre la
  déclaration ; HTTPS est exigé au manifeste et au transport).
- **28 mutations nouvelles** : **25 détectées** par N ; MN3 et MN6 détectées par les essais du relecteur ; MN5 survit
  (M2R1-N-3).

  | Groupe | Mutations | Tests de N |
  |---|---|---|
  | M2-N-1 | MN1 (`allowLocal` sans l'accord), MN2 (reconfirmation non exigée), MN2b (accord élargi non retiré), MN2c, MN4 | détectées |
  | M2-N-1 | MN3, MN5, MN6 | survivent (voir M2R1-N-3) |
  | M2-N-4 | MN7 (calcul non compté en pause), MN7b (pause sans mesure), MN8 (limite du choix retirée), MN8b (aucune pause) | détectées |
  | M2-N-4 (e2e non root) | MH1, MH2 | détectées |
  | M2-N-2, M2-N-3, M2-N-5 à M2-N-10 | MN9 à MN22 | détectées |
  | Complément P-9 | MN23 (remarque `active_content` seule non bloquante), MN24 (remarque répétée en information) | détectées |

### 7. Complément P-9 avec L (démontré)

- **Indépendance de la liste** : `extensions-formats.test.ts` construit l'attente avec `templateExtensions()`. Sur la
  fusion N + L `609ac13` (13 suffixes, dont `.xlsx`, `.pptx`, `.odp`), `extensions-formats.test.ts` et les tests
  unitaires d'extensions : **3 fichiers, 50 tests réussis**. L'échec M2-L-7 est levé.
- **Durcissement** : une remarque `active_content` seule bloque (test unitaire de N ; MN23). Essai X1 sur la fusion
  N + L : présentation `.pptx` à action `ppaction://program` dans une extension → `installable: false`, constat
  bloquant `template_active_content` ; installation VALIDATION ; aucun modèle versé ; la présentation saine est
  installable.
- **C-I-8 modifié** (`tests/unit/extensions.test.ts`) : la remarque `active_content` est retirée des entrées, car elle
  rend désormais la contribution « refusée ». Ce que l'ancien test gardait (la remarque n'est pas répétée en
  information) est repris par le nouveau test (`not.toContain('template_notice')`) : la mutation MN24 est détectée.
  **Justifié, rien d'affaibli.**

### 8. Migrations (démontré)

- `migrations.ts` : **aucune modification** depuis `b7dc725`.
- `extensions.0002_code` : `878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca` (inchangée).
- `extensions.0003_x3` (actuelle, non figée) :
  **`8244d8e2386cbdb0279df6ca80066840906e38bc81d54fae8de963f012be853a`**.
- `migrations-frozen.test.ts` : 24 réussis.

### 9. Fichiers et chevauchements (démontré)

- Les 33 fichiers du diff `fe12dcf..7598c63` sont tous dans « Fichiers attribués » de N. `deadline.ts` et
  `grant-hosts.ts` sont nouveaux, dans `src/main/extension-host/**` et `src/backend/modules/extensions/**`.
- `git diff fe12dcf 7598c63 -- src/main/main.ts src/preload src/backend/app src/core/providers src/core/access
  src/core/formats src/backend/modules/documents src/backend/util` : **vide**.
- **Classification des adresses** : recherche (`169.254`, `fe80`, `192.168`, `0xfec0`, `ff9b`, `0xfc00`, `100.64`,
  `Teredo`, `classifyAddress`) dans `src/` de l'assemblage, de K `285b918`, L `609ac13`, M `99d7be8` et N, hors
  `addresses.ts` : aucune autre classification. Restent des aides de **boucle locale par nom** : `isLoopbackHost`
  (M, `endpoint.ts`) et `isLiteralLoopback` (K, `sync/service.ts`, connue de la coordination, LIV-20260928-1355-K).
  Ce ne sont pas des doubles d'`addresses.ts`. Dans `74abecf`, `checkBoundAddress` (K, `sync-server/server.ts:66`)
  n'accepte sans HTTPS que `::1` et `127.x` : le registre prévoit qu'il réutilise `addresses.ts` après l'intégration de
  N (M2R2-K-5, ligne `TECH.classification-adresses`). Information, rien à faire par N.
- `check-overlaps --chantier N` (copie de l'assemblage) : code 0, **aucun chevauchement trouvé** (0 bloquant,
  0 à examiner ; N : 10 commits non intégrés, base `fe12dcf`), sur `fe12dcf`, `74abecf` et `66f22b3`. `--statique` :
  code 0, même verdict, sur les trois têtes.
- Fusions à blanc (`git merge-tree --write-tree`, tête N `7598c63`), toutes **sans conflit**, code 0 :

  | Avec | Tête | Arbre |
  |---|---|---|
  | assemblage | `fe12dcf` | `c021fed` (identique à N) |
  | assemblage | `74abecf` | `deb73df` |
  | assemblage | `66f22b3` | `5d42063` |
  | assemblage | `105bd29` | `ac92cfb` |
  | K | `285b918` | `21faeb0` |
  | L | `609ac13` | `2cbfa1b` |
  | L | `2b626bf` | `507df65` |
  | M | `99d7be8` | `2b7b707` |
  | M | `fc8f922` | `676e7d4` |

### 10. Dépendances (démontré)

`package.json`, `package-lock.json` et `DEPENDENCIES.md` inchangés. `npm run licenses` : code 0 ; 5 composants
embarqués, tous OK.

## Commandes et résultats

| Commande (copie) | Résultat |
|---|---|
| `npm run verify` (fusion `fe12dcf` + `7598c63`, arbre identique à N) | **code 0** ; `lint:overlaps` « aucun chevauchement trouvé » ; **106 fichiers réussis, 1 ignoré ; 1156 tests réussis, 4 ignorés** ; e2e : **60 réussis, 1 ignoré** (non root), 6,0 min |
| `npm run verify` (fusion `66f22b3` + `7598c63`, dernier code de l'assemblage) | **code 0** ; « aucun chevauchement trouvé » ; **110 fichiers réussis, 1 ignoré ; 1170 tests réussis, 4 ignorés** ; e2e : **60 réussis, 1 ignoré**, 4,7 min |
| `npm run verify` (fusion `74abecf` + `7598c63`) | **code 0** ; « aucun chevauchement trouvé » ; **109 fichiers réussis, 1 ignoré ; 1164 tests réussis, 4 ignorés** ; e2e : **60 réussis, 1 ignoré**, 5,8 min |
| `npm run verify` (tête `7598c63`) | **code 0** ; `lint:overlaps` « aucun chevauchement trouvé » ; **106 fichiers réussis, 1 ignoré ; 1156 tests réussis, 4 ignorés** ; e2e : **60 réussis, 1 ignoré**, 5,8 min |
| `node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` (fusion construite) | **10 réussis** (46,6 s) |
| `npm run check` (fusion N + L `609ac13`) | **code 0** ; « aucun chevauchement trouvé » ; **110 fichiers réussis, 1 ignoré ; 1284 tests réussis, 4 ignorés** |
| `npx vitest run tests/integration/extensions-formats.test.ts tests/unit/extensions-code.test.ts tests/unit/extensions.test.ts` (fusion N + L) | 3 fichiers, **50 réussis** |
| `npx vitest run tests/integration/zz-revue-m2r1-n-l.test.ts` (fusion N + L, essai X1) | 1 réussi |
| `node scripts/build.mjs` puis `POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (`/tmp/revue-n-m2r1-ubuntu`) | **2 réussis** (51,7 s) ; test root : échec explicite (choix compris) ; non root : 46,4 s |
| même parcours, `-g "non root"`, copie `/tmp/revue-n-m2r1-ubuntu-essai` (essai du harnais) | 1 réussi (1,2 min) ; compte rendu ci-dessus |
| même parcours, mutations MH1 et MH2 de `host.ts` | 1 échec chacune (**détectées**) |
| `npx vitest run tests/integration/zz-revue-m2r1-n.test.ts` (tête) | **16 réussis** |
| `npx vitest run tests/unit/zz-revue-m2r1-n.test.ts` (tête) | **4 réussis** |
| `python3 gen/revue-m2r1-N-mutations.py` (58 mutations) | 53 détectées par N ; 2 de plus par le relecteur ; 3 survivent (MX13, MX20 redondantes ; MN5) |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` | 24 réussis ; empreintes ci-dessus |
| `node scripts/controle/check-overlaps.mjs --chantier N` (copie de l'assemblage `fe12dcf`, `74abecf`, `66f22b3`) | code 0 les trois fois, aucun chevauchement |
| `node scripts/controle/check-overlaps.mjs --statique` (mêmes copies) | code 0 les trois fois, aucun chevauchement |
| `git merge-tree --write-tree` (assemblage `fe12dcf`, `74abecf`, `66f22b3`, `105bd29` ; K `285b918` ; L `609ac13`, `2b626bf` ; M `99d7be8`, `fc8f922`) | code 0 partout, aucun conflit |
| `npm run licenses` | code 0 |

Journaux : `gen/revue-m2r1-N-*.log`, `gen/revue-m2r1-N-mutations.out`, `gen/revue-m2r1-N-harnais-resultat.json`,
`gen/revue-m2r1-N-mt.txt`. Essais : `gen/essais-2026-09-28-mission2r1-N.test.ts.txt`.

**Compte rendu de N** : les nombres de la relance (1156 tests, 4 ignorés, 106 fichiers ; 60 e2e, 1 ignoré ;
`--repeat-each=10` : 10 sur 10 ; non root : 2 réussis ; N4 : 0, 0, 1) sont **reproduits**. Les précisions M2-N-12 sont
exactes.

## Non vérifié

- **Windows et macOS** : plateformes non activées ; `cumulativeCPUUsage` et le dialogue natif n'y sont pas essayés.
- **Dialogue réel** : `shell.chooseFile` remplacé par un double (intégration, harnais).
- **Requête vers Internet** et **double pile réelle** : non essayées (serveurs locaux, résolution simulée).
- **Passerelle NAT64 réelle** : non essayée (classification seulement).
- **Fusion à trois K + L + M avec N** : textuelle seulement (paires), tests non rejoués sauf N + L.
- **Mode équipe** : non rejoué dans cette relance (D2-9 vérifié à la revue précédente ; fichiers d'interface concernés
  inchangés sauf `CodePanel.tsx`).

## Demandes au coordinateur

1. **Intégration de N** possible avec les réserves M2R1-N-1 à M2R1-N-6 écrites (registre, fiche). Rejouer
   `npm run verify` sur l'assemblage après la fusion.
2. **Décision M2R1-N-1** : fonder la règle d'élargissement sur la déclaration de la version en service (corrige le faux
   positif A8) ; dire si un accord « local » reste valable quand une version retire puis rajoute « local » (A7).
3. **N-5 (3)** : figer `extensions.0003_x3` à l'intégration avec l'empreinte
   **`8244d8e2386cbdb0279df6ca80066840906e38bc81d54fae8de963f012be853a`** (SQL inchangé ; si le commentaire SQL est
   ajusté avant, recalculer). `extensions.0002_code` reste `878118cc…bb88ca`.
4. **N-5 (2)** : texte proposé pour le journal des contrats (`docs/CONTRACTS.md`, § 8) :

   > | 2026-09-28 | Module `extensions` (N) | Intégration de la mission 2 de N (lot X3, partie 1 ; relance 1 et complément
   > P-9, tête `7598c63`) : manifeste `network.hosts: [{ url, local? }]` (HTTPS, origine seule, normalisée) ;
   > `grant.hosts` = liste de chaînes ou `{ origin, local? }` (une chaîne vaut `local: false` ; `local: true` seulement
   > pour une origine déclarée « hôte local ») ; `ExtensionGrant.hosts: ExtensionGrantHost[] | null`
   > (`{ origin, local }`) ; `ExtensionPolicy.ceiling` et `setPolicy.ceiling` (liste `{ permission, scope }` ou
   > `null`) ; capacités du courtier `proposals.create` (source `extension` fixée par le courtier), `files.choose` (par
   > `shell.chooseFile`, 512 Kio, 3 par exécution, limite du choix 120 s), `network.fetch` (20 requêtes, corps 32 Kio,
   > réponse 512 Kio, 8 s) ; refus `write_refused` ; journal `result_withheld` (« effectué, résultat retenu ») ; constats
   > d'inspection `network_local_widened` (attention) et `template_unreadable_metadata` (bloquant) ; une remarque
   > `active_content` seule bloque ; accords ordonnés par `granted_at, permission, id` ; classification des adresses dans
   > `src/core/extensions/addresses.ts` (fichier unique) ; migration `extensions.0003_x3` figée | additif ; nouveaux
   > refus explicites ; un accord réseau enregistré avant la règle est lu « non local » |

5. **P-9 vers N** : transmettre M2R1-N-1 à M2R1-N-5 comme réserves (ou suites d'une prochaine relance) ; aucune ne
   bloque l'intégration.
6. **Registre** : `UC38.extensions-x3` à passer « intégré » seulement après la fusion vérifiée ;
   `TECH.classification-adresses` : commit d'intégration à inscrire.
