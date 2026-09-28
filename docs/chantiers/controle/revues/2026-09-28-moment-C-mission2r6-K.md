# Revue indépendante — chantier K, relance 6 (dernière) de la mission 2

Revue faite le 2026-09-28, d'environ 19:54Z à 20:35Z. Moment C ciblé, procédure `docs/chantiers/controle/PROCEDURE.md`
(règles P-1 à P-10). Lecture seule sur le dépôt principal : aucun fichier, aucune branche, aucun commit, aucune poussée,
aucun message à une session, aucun service externe.
Demande revue : LIV-20260928-1945-K (texte exact : `scratchpad/gen/msg_K_m2r6.final.txt`, points 1 à 3).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`f948956`**. Tête identique à chaque `git fetch origin`
  (19:54Z, 20:05Z, 20:21Z, 20:32Z, 20:34Z).
- Commits revus (`git log 108b637..f948956`) : `87287c8` (code, tests et bilan) et `f948956` (compte rendu). Parent de
  `87287c8` : `108b637`, la tête de l'assemblage. Base commune K / assemblage : `108b637`.
- Changements de K : `git diff 108b637 f948956`, **4 fichiers (+106, −10)** :
  - 1 source : `src/backend/sync-server/server.ts` (+3, −3 : `listenHost`) ;
  - 2 fichiers de tests : `tests/integration/sync-review-m2r2.test.ts` (+20, −6), `tests/unit/sync-point.test.ts` (+4, −1) ;
  - la fiche `docs/chantiers/K-collaboration.md` (+79 : accusé de réception, bilan de la mission 2, compte rendu).
- Assemblage : il a avancé pendant la revue ; aucun de ses nouveaux commits ne touche un fichier de K.
  - `108b637` au début : la fusion à blanc est une avance rapide (arbre `9be74e9` = arbre de `f948956`) ; `npm run verify`
    complet (`revue-m2r6-K-verify-fusion-108b637.log`) ;
  - `cdc59c5` à 20:21Z (N relance 4) : fusion à blanc `8889782` (arbre `7c045d3`, identique à `git merge-tree`) et
    **`npm run verify` complet** (**journal demandé : `revue-m2r6-K-verify-fusion.log`**) ;
  - `b4aaa31` à 20:32Z (M relance 6, signalé par la coordination) : fusion `ed3d848` (arbre `b1a4b29`, identique à
    `git merge-tree`), contrôle des chevauchements, tests de K, essais et `recordings.test.ts` (M a modifié
    `recordings/service.ts` et son contrat). Pas de nouveau `verify`, comme la coordination l'a permis.
- Autres branches non intégrées (P-8), au dernier `fetch` : L `ee73e78` (31 commits), M `3de5fe4` (1), N `36d2ed1` (2).

**Référentiel lu** : `CLAUDE.md`, `PROCEDURE.md`, `REGISTRE_RESPONSABILITES.md` (lignes `UC36.comptes-droits`,
`UC42.point-synchronisation`, `TECH.classification-adresses`, chantier K), la demande de relance, la revue précédente
`revues/2026-09-28-moment-C-mission2r5-K.md` et ses essais (15), la fiche K à `f948956`, `docs/STATUS.md` (UC-36, UC-42),
`docs/coordination/ECARTS.md` (EC-03, EC-04, EC-44, EC-46), `docs/coordination/LIVRAISONS.md` (livraisons de K de la
mission 2), `docs/coordination/QUESTIONS.md` (K-9), `docs/coordination/REGISTRE_DECISIONS.md` (R-29, suite D2-9),
`docs/ARCHITECTURE_DECISIONS.md` (ADR-0011, ADR-0012), la fiche M (M2R2-K-4) et la revue `mission2r4-M`.

**Mentions** :
- **démontré** : essai ou commande exécutés par la revue ;
- **lu** : déduit du code ou des documents ;
- **hypothèse** : non vérifiable ici ;
- **proposition** : correction suggérée, à décider.

**Fichiers produits** (dans `scratchpad/gen/`) :
- `essais-2026-09-28-mission2r6-K.test.ts.txt` : **19 essais** (les 15 de la revue précédente, dont Y7 et Y2 aux attentes
  changées par M2R5-K-2, et 4 nouveaux Z1 à Z4), à copier dans `tests/integration/zz-revue-m2r6-K.test.ts`. Les `expect`
  décrivent le comportement **observé** sur `f948956`.
- `revue-m2r6-K-simu-ipv6.setup.mjs` et `revue-m2r6-K-vitest.simu-ipv6.config.mts` : poste « avec boucle IPv6 »
  simulé pour les tests de K (ce conteneur n'a pas IPv6) ; `revue-m2r6-K-lo-up.py` : boucle locale seule
  (`unshare -n`).
- `revue-m2r6-K-mutations.py` : mutations (21 sur la tête ; celles du gestionnaire rejouées en poste IPv6 simulé sur
  `108b637` et sur `f948956` ; survivantes rejouées contre les essais).
- Journaux : préfixe `revue-m2r6-K-` ; **`revue-m2r6-K-verify-fusion.log`** (journal demandé).

---

## Verdict

**Intégrable avec réserves écrites**

- **Contrôle des chevauchements (P-3) : aucun chevauchement trouvé.** K ne modifie que 4 fichiers, tous attribués à K.
  `src/main/main.ts`, `src/backend/sync-server/main.ts`, `src/core/extensions/addresses.ts`, `src/core/providers/**`,
  `package.json`, `package-lock.json` : non modifiés. Aucune migration ajoutée ni modifiée.
- **`npm run verify` vert** (sortie 0 ; typage vert ; « Frontières d’architecture : conformes » ; « aucun chevauchement
  trouvé » ; `access.spec.ts` et `sync.spec.ts` réussis ; aucun échec, aucun rejeu) :
  - sur `cdc59c5` + K (`8889782`) : vitest **111 fichiers réussis, 1 ignoré ; 1212 réussis, 4 ignorés (1216)** ;
    Playwright **61 réussis, 1 ignoré** ;
  - sur `108b637` + K (= `f948956`) : vitest **1209 réussis, 4 ignorés (1213)** ; Playwright **61 réussis, 1 ignoré**.
- **Assemblage `b4aaa31`** (M relance 6) : `git merge-tree` sortie 0, aucun fichier commun ; contrôle des chevauchements :
  aucun ; tests de K, essais et `recordings.test.ts` sur la fusion : **19 fichiers, 170 réussis**.
- **Point 1 (M2R5-K-1) : fait, prouvé par lecture et par exécution**, y compris sur un poste IPv6 simulé : avant la
  relance (`108b637`), le retrait du gestionnaire `error` **survit** aux 17 fichiers de tests de K sur ce poste ; après
  (`f948956`), il est **détecté** par le nouveau test seul. Le cas « `::1` sans IPv6 » y apparaît **ignoré** (↓), plus
  « réussi » sans rien vérifier.
- **Point 2 (M2R5-K-2, facultatif) : fait**, prouvé par lecture et par le point réellement lancé sous TLS (certificat de
  test) : `[::1]` → écoute demandée sur `::1`, **aucune demande au résolveur** (avant : `GETADDRINFO [::1]`, `ENOTFOUND`).
  **Effet de bord** : `POS_SYNC_HOST=[]` sous TLS écoute maintenant sur **toutes les interfaces** (avant : refus lisible,
  sortie 2) → **M2R6-K-1** (mineur).
- **Point 3 (bilan de la mission 2) : fait**, mais **5 affirmations inexactes ou périmées** (dont une contredite par le
  code de N et par `ECARTS.md`) → **M2R6-K-2** (mineur, documentation ; à corriger avant de s'y référer pour la clôture).
- **Essais : 19 sur 19 réussis** sur la tête (= fusion avec `108b637`) et sur la fusion avec `b4aaa31`. Les 15 essais de la revue précédente, **non modifiés**, donnent
  13 sur 15 : Y7 et Y2 échouent sur les seules attentes changées par M2R5-K-2 (preuve du changement demandé).
- **Mutations : 21 sur la tête (16 détectées par les tests de K ; 5 survivantes, dont 3 détectées par les essais et 2 sans portée)** (voir la section). Le retrait du gestionnaire `error` (M22) est **détecté** par les tests
  de K, avec et sans IPv6.
- **Réserves (aucune bloquante)** : M2R6-K-1 (mineur), M2R6-K-2 (mineur, documentation), M2R6-K-3 (information),
  M2R6-K-4 (information, textes de la coordination).

---

## Points demandés

| Point | Fait | Preuve par lecture | Preuve par exécution |
|---|---|---|---|
| **Accusé et fusion** (« LIV-20260928-1945-K reçu » ; fusion de `108b637`) | **oui** | Fiche, entrée « 2026-09-28T19:46Z — LIV-20260928-1945-K reçu » ; `87287c8` a pour parent `108b637` (fusion inutile : branche posée sur la tête) | `git log --format='%h %p'` |
| **1. M2R5-K-1** : test du gestionnaire d'erreur indépendant du poste (port pris → message lisible, sortie 2, sans pile) | **oui** | `tests/integration/sync-review-m2r2.test.ts:184-197` : serveur occupant sur `127.0.0.1:<port>`, point lancé sur le même port ; `expect(res.code).toBe(2)` ; sortie **égale** à « Écoute impossible sur « 127.0.0.1 » (EADDRINUSE) : vérifiez l’adresse et le port du point.\n » (égalité exacte : ni pile, ni ligne `LOOKUP` de l'espion des noms) | Test réussi ici (conteneur sans IPv6), en boucle locale seule (`unshare -n`), et sur poste IPv6 simulé. Mutations M22 à M25 (gestionnaire retiré, sortie 1, pile écrite, pas de sortie) : **détectées** par ce test en poste IPv6 simulé, alors qu'elles **survivent** aux 17 fichiers de K sur `108b637` dans les mêmes conditions. Essai Z3 : 25 lancements avec la logique du lanceur de K (fin lue à `exit`, sans délai) : 25 messages complets |
| **1 bis.** cas `::1` sans IPv6 affiché comme ignoré avec sa raison | **oui** | `:149` `const IPV6 = await hasIpv6Loopback()` ; `:175-176` commentaire et `it.skipIf(IPV6)('::1 sans IPv6 : … (ignoré si ce poste écoute en IPv6)')` : plus de `return` sans assertion | Ici : exécuté et réussi (pas d'IPv6). Poste IPv6 simulé : **« ↓ » ignoré**, 8 réussis, 1 ignoré (`revue-m2r6-K-simu-ipv6-tete.log`). Sur `108b637` dans les mêmes conditions : 114 réussis, **0 ignoré** (le cas passait « réussi » sans rien vérifier) |
| **2. M2R5-K-2** (facultatif) : crochets de `[::1]` retirés aussi sous TLS | **oui** (dit « facultatif, fait » dans le compte rendu) | `server.ts:84-88` : `if (!tls && host.toLowerCase() === 'localhost') return '127.0.0.1';` puis crochets retirés avec ou sans TLS. `localhost` sous TLS reste un nom (certificat au nom de l'hôte). Tests unitaires `sync-point.test.ts:80-82` (`[::1]` et `[2001:db8::1]` sous TLS ; `localhost` sous TLS inchangé) | Point lancé sous TLS (Y7, certificat `openssl`) : `[::1]` → `dns.lookup('::1')` (littéral), **0 demande au résolveur**, `EAFNOSUPPORT` ici, sortie 2, message lisible ; avant (`108b637`) : `GETADDRINFO [::1]`, `ENOTFOUND`. Poste IPv6 simulé (Z4) : `[::1]` et `::1`, avec et sans TLS, **écoutent** (401). Mutations M47 à M50 détectées. **Effet de bord `[]`** : M2R6-K-1 |
| **3. Bilan de la mission 2** dans la fiche (UC-36, UC-42 : fait, vérifié, limites, hors lot, points ouverts, dont EC-44 et EC-46) | **oui, à corriger** | `K-collaboration.md:1151-1201` : les cinq rubriques sont présentes ; EC-44 et EC-46 cités avec leurs responsables conformes à `ECARTS.md` | Vérification affirmation par affirmation ci-dessous ; 5 affirmations inexactes ou périmées (M2R6-K-2) |
| Consignes : ni `src/main/main.ts` ni fichier d'un autre ; aucune migration ; `npm run verify` ; compte rendu court | **oui** | `git diff --name-only 108b637 f948956` : 4 fichiers de K | `verify` vert ; chiffres du compte rendu (vitest 1209 réussis, 4 ignorés, 112 fichiers ; Playwright 61 réussis, 1 ignoré) **retrouvés exactement** |

### Vérification du bilan de la mission 2 (point 3)

| Affirmation de la fiche (`K-collaboration.md`) | Contrôle | Résultat |
|---|---|---|
| « Décision confirmée : D2-1 à D2-10 ; décisions de la coordination prises aux revues (M2-K-2, M2R1-K-1, M2R2-K-2, M2R2-K-3, M2R2-K-5, M2R3-K-1 à M2R3-K-3, M2R4-K-3), toutes réversibles » (l. 1153-1154) | `LIVRAISONS.md` : LIV-1245-K (M2-K-2), LIV-1335-K (M2R1-K-1), LIV-1450-K (M2R2-K-2, -3, -5), LIV-1705-K (M2R3-K-1 à -3), LIV-1845-K (M2R4-K-3) ; moment A (D2-1 à D2-10, « choix techniques réversibles ») | **exact** pour la liste. Précision : ce sont des décisions **de la coordination**, pas du propriétaire ; « toutes réversibles » n'est écrit que pour D2-1 à D2-10 (hypothèse pour les autres). Les décisions du propriétaire du périmètre (R-03, R-21, R-22) ne sont pas citées |
| « `npm run verify` vert à chaque relance, intégré sur l'assemblage de la coordination » (l. 1156) | Revues M2 à M2R5 ; registre (`367ac74`, `8c384fe`, `5d13d02`, `6b5b23c`, `1b36e99`) | **exact pour les relances 1 à 5** ; la relance 6 n'est pas encore intégrée (vérifiée ici sur la fusion à blanc) |
| UC-42 conception : « ADR-K3 complétée (à consigner comme ADR-0012) » ; point ouvert « ADR-0012 (complément de l'ADR-K3) à faire accepter » (l. 1157, 1199) | `ARCHITECTURE_DECISIONS.md:154-167` | **périmé** : ADR-0012 existe, « Acceptée en partie », avec la « Mise à jour du 2026-09-28 (mission 2 de K) » (capture de l'appel d'API validé, jeux de modifications écartés, K-9, point séparé, HTTPS, proposition EC-46). Reste à décider : la proposition EC-46 (et les ADR-0013, ADR-0014 « Proposées ») — M2R6-K-2 (c) |
| « mesure : sessions et jeux de modifications `node:sqlite` disponibles dans Electron 44.4.5 et Node 22 » ; « Demande K-9 répondue » | ADR-K3 complément §1 (mesure, recommandation (b)+(c), jeux de modifications écartés) ; `QUESTIONS.md:248` (K-9 répondue, REP-20260928-1240-K-9) ; `package.json` (`electron ^44.4.5`) | **exact** (la mesure est ce qui est dit ; le choix retenu, l'appel d'API validé, n'est pas rappelé dans le bilan) |
| UC-42 logique pure : horodatage logique hybride contrôlé, ordre des opérations, `SYNC_PROTOCOL` une seule fois, aucun identifiant de poste | `src/core/sync/index.ts:9` (seule déclaration) ; `tests/unit/sync.test.ts` (6 tests), `sync-point.test.ts` « receive contrôle aussi l’horloge locale » | **exact** (tests réussis ici) |
| UC-42 point : jeton (temps constant), essais limités, limiteur purgé, corps borné, protocole seul ; « sans TLS, écoute seulement sur `localhost` (ramené à `127.0.0.1`) ou une adresse IP littérale » ; adresse liée par `addresses.ts` ; « configuration refusée ou écoute impossible → message lisible, sortie 2 » (l. 1162-1166) | `server.ts:47-61`, `:71-76` ; essais Y1, Y6, Y8, Y9, Z1, Z2 | **exact sauf une imprécision** : il faut « une adresse IP littérale **de la boucle locale** (admise par `isLoopbackHost`) » ; tel qu'écrit, on peut lire « toute adresse IP littérale » (le code refuse `192.168.1.10`, `0.0.0.0`… sans TLS : Y1, Y6) — M2R6-K-2 (e) |
| UC-42 module et écran : rien en individuel ; `checkEndpoint` et `isLoopbackHost` (M) ; HTTPS hors du poste ; aucun nom résolu en clair ; jeton dans le coffre, lié à l'adresse, absent de l'espace, de l'historique, de la sauvegarde et de l'export « (test sur le fichier de l'espace) » ; essai borné ; e2e | `tests/integration/sync.test.ts:93-140` ; e2e `sync.spec.ts` (réussi dans le `verify`) ; X1, X2 | **exact** ; la réserve « test sur le fichier de l'espace » est honnête (l'export et la sauvegarde copient ce fichier : lu) |
| UC-36 : « 247 méthodes de l'assemblage, aucune sous la règle par défaut » | `tests/unit/access.test.ts` (information imprimée) ; décompte par la revue | **exact** : « [access] 247 méthodes ; sous la règle par défaut : aucune ; précisions sans méthode : aucune » ; 247 règles |
| « méthodes de M (fournisseurs, connecteurs, enregistrements : 17 méthodes) et de N » (l. 1172-1173) | Décompte (`revue-m2r6-K-compte.json`) : `providers` 15, `connectors` 16, `recordings` 16 (toutes précisées ou toujours permises) ; fiche l. 972 (« précisions des 17 méthodes de M », groupe « Enregistrements ») ; `17d5552` (« précisions des 20 méthodes de M, demande M-2 ») | **inexact** : 17 = les méthodes d'enregistrement (`recordings.*` et `providers.transcribe`) ; les trois familles de M comptent **47 méthodes** — M2R6-K-2 (d) |
| Fichiers sources, `moduleEntity`, « données incohérentes », refus qui ne nomme un projet que s'il est dans la liste, E25 en mode équipe | Tests de K (17 fichiers, 115 réussis) ; X4 à X6, Y3 | **exact** |
| « Mode individuel strictement inchangé (suite existante sans modification) ; aucune migration nouvelle après `sync.0001_point` ; aucune dépendance nouvelle » | Fichiers touchés par les 24 commits « Chantier K » de la mission 2 (`git log --no-merges 55974b3..f948956`) : tous attribués à K ; aucune migration nouvelle ; `package.json` inchangé | **exact** |
| Limites : contrôle local non authentifié (ADR-K1) ; point « conçu », pas de TLS mutuel, révocation = C3, limiteur partagé ; compte limité à une réunion : transcrit, n'extrait pas (M2R3-K-1) ; non vérifié : Windows, macOS, résolveur réel, écoute réelle sur `::1` | ADR-K1, ADR-K3 §5, décision M2R3-K-1 ; revues | **exact**. Manquent (information) : l'effet de bord `[]` sous TLS (M2R6-K-1, nouveau) ; la limite R2-K-3 (formes de chemin sous Windows, casse sous macOS), qui reste une limite d'UC-36 dans `STATUS.md` et l'ADR-0011 |
| Hors lot : C3, C4 (ADR-K4), promotion (après C5), C5 à C7, ADR-K5, entrée de lancement empaquetée | Fiche, mission 2 (« Hors mission ») ; `main.ts` (en-tête) | **exact** |
| Point ouvert EC-44 « (coordination, puis K) : … contrôle à l'entrée seulement » | `ECARTS.md:54` (responsable « coordination (puis K) ») | **exact** |
| Point ouvert EC-46 « (coordination ; proposition de K …) : … aucun identifiant de poste créé en attendant ; **les accords d'extension restent suspendus en mode équipe** » (l. 1196-1198) | `ECARTS.md:56` (« les accords des extensions … stockés dans l'espace, donc **partagés par tous les postes** en mode équipe ») ; `REGISTRE_DECISIONS.md:303-308` (R-29, suite D2-9 : accords au niveau de l'espace ; c'est **l'accord par poste** qui est suspendu jusqu'à EC-46) ; code de N `src/renderer/features/extensions/CodePanel.tsx:117-122` (« Accord valable pour tous les postes de l’espace (l’accord propre à un poste n’existe pas encore) ») | **inexact, contredit par le code et par `ECARTS.md`** : les accords d'extension **s'appliquent** en mode équipe, à tout l'espace ; seul l'accord propre à un poste n'existe pas — M2R6-K-2 (b) |
| Point ouvert « M2R2-K-4 (jeton d'accord d'envoi au porteur) : signal pour M » (l. 1199) | Fiche M (« M2R2-K-4 (défense en profondeur) — le jeton d'accord d'envoi est lié au compte qui l'a émis ») ; `recordings/service.ts:117` (`sha256(<compte>\0<jeton>)`) ; revue `2026-09-28-moment-C-mission2r4-M.md` (point 6 « Conforme », mutation PA détectée) ; `fc8f922` est dans `108b637` | **périmé** : fait par M (relance 4 de sa mission 2), revu et intégré — M2R6-K-2 (a) |
| Point ouvert « `access.denied` et l'écran « Membres et rôles » : conséquences de la règle de liste (M2R2-K-6) et limite de l'extraction non affichées » | Revue M2R2-K (M2R2-K-6, information) ; revue M2R5-K (« `RoleEditor.tsx` n'affiche que le libellé ») | **exact** (lu ; écran non regardé ici) |
| Compte rendu : « limites : écoute sous TLS avec un vrai certificat non essayée pour `[::1]` (niveau pur seulement) » | — | **exact** ; la revue l'a faite (Y7 ; Z4 en IPv6 simulé) |

---

## Constats

### M2R6-K-1 — Sous TLS, `POS_SYNC_HOST=[]` écoute sur toutes les interfaces (effet de bord de M2R5-K-2) (démontré) — mineur

- **Où** : `server.ts:87`. `listenHost('[]', true)` rend `''` ; `server.listen(port, '')` n'a pas d'hôte : Node écoute
  sur l'adresse non spécifiée (toutes les interfaces). `checkServerOptions` accepte tout hôte sous TLS.
- **Preuve (démontré)** :
  - `f948956`, TLS, `POS_SYNC_HOST=[]` : `LISTENING <port>`, aucune demande au résolveur ; **`https://192.0.2.2:<port>/v1/health`
    (adresse externe de `eth0`) → 401** ; connexion TCP depuis l'adresse externe réussie (essai Z1) ;
  - `108b637`, mêmes conditions : `GETADDRINFO []`, « Écoute impossible sur « [] » (ENOTFOUND) … », sortie 2
    (`revue-m2r6-K-avant-apres-tls.log`) ;
  - sans TLS : `[]` refusé avant l'écoute, comme avant (Z1).
- **Portée** : la liaison reste chiffrée, le jeton exigé et le limiteur actif ; écouter sur toutes les interfaces avec
  TLS est une configuration admise (`0.0.0.0`). Mais une valeur **mal formée**, auparavant refusée de façon lisible,
  ouvre maintenant le point au réseau sans avertissement. Aucun test ne couvre `[]` : la mutation M53 (correction
  possible) survit aux tests de K.
- **Formes voisines (démontré, Z1)** : `[ ]`, `[::1`, `::1]` → `ENOTFOUND`, sortie 2, message lisible (inchangé) ;
  `[127.0.0.1]` et `[localhost]` sous TLS → écoute sur la boucle locale (voulu).
- **Correction proposée (K, 1 ligne et 1 test)** : ne retirer les crochets que si leur contenu est non vide (ou refuser
  dans `checkServerOptions` un hôte vide après `listenHost`, message lisible) ; test : `[]` sous TLS refusé, sortie 2 ;
  ajouter `[::1` au même test (la mutation M51, `[::1` → `::`, soit toutes les interfaces IPv6, survit aux tests de K ;
  seul l'essai Z1 la détecte).
  Non bloquant ; à faire dans la mission 3 ou par une correction courte, au choix de la coordination.

### M2R6-K-2 — Bilan de la mission 2 : cinq affirmations inexactes ou périmées (lu, démontré pour (d)) — mineur (documentation)

Le bilan sert de référence à la clôture : il doit dire exactement ce qui est fait et ce qui reste ouvert (CLAUDE.md,
« Restitution » ; P-10).

| | Texte de la fiche | Ce qui est vrai (preuve) | Texte corrigé proposé |
|---|---|---|---|
| (a) | l. 1199 « M2R2-K-4 (jeton d'accord d'envoi au porteur) : signal pour M » (point ouvert) | Fait par M (`fc8f922`, jeton lié au compte émetteur, `recordings/service.ts:117`), revu conforme (`mission2r4-M`, point 6), intégré | Retirer des points ouverts, ou : « M2R2-K-4 : fait par M (relance 4 de sa mission 2, `fc8f922`), rien chez K » |
| (b) | l. 1197 « les accords d'extension restent suspendus en mode équipe » | En mode équipe, les accords valent pour **tout l'espace, donc tous les postes** (`CodePanel.tsx:117-122`, `ECARTS.md` EC-46, R-29 suite D2-9) ; seul l'accord **propre à un poste** est suspendu jusqu'à EC-46 | « en attendant, les accords d'extension valent pour tout l'espace (tous les postes) ; l'accord propre à un poste n'existe pas (D2-9, suite de R-29) » |
| (c) | l. 1157 « ADR-K3 complétée (à consigner comme ADR-0012) » ; l. 1199 « ADR-0012 … à faire accepter » | ADR-0012 existe (« Acceptée en partie »), avec la mise à jour de la mission 2 (`ARCHITECTURE_DECISIONS.md:154-167`) | « ADR-K3 complétée, consignée dans l'ADR-0012 (acceptée en partie ; réplication C3 à C5 non faite) » ; point ouvert : « proposition EC-46 à décider ; ADR-0013 et ADR-0014 proposées » |
| (d) | l. 1172-1173 « méthodes de M (fournisseurs, connecteurs, enregistrements : 17 méthodes) » | 17 = méthodes d'enregistrement (`recordings.*`, `providers.transcribe`) ; `providers` 15, `connectors` 16, `recordings` 16 : **47** méthodes, toutes précisées ou toujours permises (décompte) | « méthodes de M (fournisseurs, connecteurs, enregistrements : 47 méthodes, dont les 17 d'enregistrement) » |
| (e) | l. 1164-1165 « sans TLS, écoute seulement sur `localhost` (ramené à `127.0.0.1`) ou une adresse IP littérale » | Seulement une adresse IP littérale **de la boucle locale** (`isLoopbackHost`, puis `classifyAddress` sur l'adresse liée) | « … ou une adresse IP littérale de la boucle locale (`127.a.b.c`, `::1`, `[::1]`) » |

- **Scénario** : la coordination recopie le bilan dans `STATUS.md` ou le registre ; (b) ferait croire que les accords
  d'extension ne s'appliquent pas en équipe (ils s'appliquent à tous les postes) ; (a) garderait ouvert un point fermé.
- **Correction proposée** : ces cinq textes, plus deux ajouts d'information aux limites (M2R6-K-1 ; R2-K-3, formes de
  chemin sous Windows et casse sous macOS, limite d'UC-36). Soit une correction courte de K (fiche seulement), soit une
  note de la coordination annoncée dans le journal de la fiche (P-6) au moment de la clôture.

### M2R6-K-3 — Les tests de K ne distinguent pas la sortie d'erreur de la sortie standard (démontré, M45) — information

- `runMain` (`sync-review-m2r2.test.ts`) réunit `stdout` et `stderr`. Écrire le message d'erreur d'écoute sur la sortie
  standard (M45) passe tous les tests de K et les essais. Sans portée : le message reste lisible et la sortie reste 2.
- **Proposition** : aucune correction nécessaire.

### M2R6-K-4 — Textes de la coordination périmés sur UC-36 (lu) — information, pour la coordination

- `ECARTS.md:13` (EC-03, responsable K) : « limites : élévation de privilèges à corriger (relance 1 de K), K-3, K-4,
  K-5 (EC-44) ». L'élévation est corrigée et K-3, K-4 utilisés (relances 1 à 3 intégrées `4c7b629`, registre
  `UC36.comptes-droits`). **Contradiction** registre / `ECARTS.md` (P-10).
- `STATUS.md:76` (UC-36), rubrique « Limites (écrites) » : même texte périmé (élévation « à corriger en relance 1 »,
  K-3 et K-4 « usage en relance 1 »), alors que la suite de la même ligne dit ces points faits.
- `ARCHITECTURE_DECISIONS.md:150-152` (ADR-0011) : « tests des fichiers sources de 13 méthodes à ajouter (R3-K-1,
  mission 2 de K) » : faits (`access-sources.test.ts`, M2-K-4 levé à la relance 1 de la mission 2, revue `mission2r1-K`).
- Textes prêts dans « Demandes au coordinateur ».

---

## Essais

Fichier : `essais-2026-09-28-mission2r6-K.test.ts.txt` (version finale, **19 essais**, code exact exécuté). Titres de
Y1 et Y6 hérités de la revue précédente (« attentes changées » y renvoie à la relance 5).

| Essai | Objet | Résultat observé (tête `f948956`) |
|---|---|---|
| X1 (rejoué, 21 adresses) | Liaison en clair du poste vers le point, résolveur hostile simulé | 0 jeton hors du poste ; 0 nom résolu en http |
| X2 (rejoué) | Client `localhost` borné | délai, taille, redirection non suivie, port fermé : inchangé |
| X3 (rejoué, 25 hôtes) | Règle unique « ce poste » | la décision du point suit `isLoopbackHost` |
| X4, X5, Y4, Y5 (rejoués) | W9, écritures d'un compte limité à la réunion, appels directs `providers.*` | inchangés : extraction refusée, 0 requête, 0 proposition ; `transcribe` permis ; appels directs `FORBIDDEN` |
| X6, Y3 (rejoués) | Réponse contradictoire du module | `incoherent: true`, « données incohérentes », seul tout l'espace s'applique |
| Y1, Y6 (rejoués, 18 valeurs de `POS_SYNC_HOST`) | Point lancé sans TLS, résolveur hostile ou espionné | inchangés : 0 demande au résolveur ; refus lisibles, sortie 2, sans pile |
| **Y7** (**attente changée**, M2R5-K-2) | Point sous TLS (certificat de test) | `localhost` : résolu par le système, écoute ; `127.0.0.1` : écoute ; **`[::1]` : `dns.lookup('::1')`, 0 demande au résolveur**, `EAFNOSUPPORT`, sortie 2, message lisible (avant : `ENOTFOUND`) ; aucune pile |
| Y8 (rejoué) | Port déjà pris | sortie 2, message exact `EADDRINUSE` |
| Y9 (rejoué, 47 hôtes) | `checkServerOptions` × `listenHost` sans TLS | inchangé (10 admis, tous `loopback`) ; sous TLS tout hôte admis |
| **Y2** (**attente changée**, 31 adresses) | `checkBoundAddress` = `classifyAddress` ; `listenHost` | équivalence inchangée ; **`listenHost('[::1]', true)` → `::1`** |
| **Z1** (nouveau) | Formes entre crochets sous TLS, point lancé ; mêmes formes sans TLS | `[127.0.0.1]` : 401, 0 demande ; `[localhost]` : résolu, écoute ; `[::ffff:127.0.0.1]` : `EAFNOSUPPORT` ; **`[]` : écoute, connexion depuis `192.0.2.2` réussie (M2R6-K-1)** ; `[ ]`, `[::1`, `::1]` : `ENOTFOUND`, sortie 2 ; sans TLS : les 7 refusées avant l'écoute, 0 demande |
| **Z2** (nouveau) | Port pris avec `localhost` (espion), `LOCALHOST` (résolveur hostile), `127.0.0.1` sous TLS | messages exacts « Écoute impossible sur « localhost » / « LOCALHOST » / « 127.0.0.1 » (EADDRINUSE) … », sortie 2, 0 demande au résolveur |
| **Z3** (nouveau) | Robustesse du lanceur des tests de K (sortie lue à `exit`, sans attendre `close`) | 25 lancements, charge du poste 20 à 23 pour 4 cœurs : 25 messages complets, sortie 2 |
| **Z4** (nouveau) | Poste IPv6 simulé dans le point (`listen('::1')` → `127.0.0.1`) | `[::1]`, `::1`, avec et sans TLS : écoute, 401, 0 demande au résolveur |

Exécutions :
- tête `f948956` (= fusion) : **19 sur 19** (`revue-m2r6-K-essais.log`) ;
- essais de la revue précédente **non modifiés** : **13 sur 15** ; échouent Y7 (`expected ['::1'] to deeply equal
  ['[::1]']`) et Y2 (`[::1]: expected '::1' to be '[::1]'`), les deux attentes changées par M2R5-K-2
  (`revue-m2r6-K-essais-m2r5-inchanges.log`) ;
- tests « sync » de K en boucle locale seule (`unshare -n`, `lo` activée) : **25 réussis, 1 ignoré** (W3, affiché
  « ignoré sans interface IPv4 externe ») ; le nouveau test réussit (`revue-m2r6-K-sans-reseau.log`) ;
- `sync-review-m2r2.test.ts` en poste IPv6 simulé : **8 réussis, 1 ignoré** (« `::1` sans IPv6 », ↓)
  (`revue-m2r6-K-simu-ipv6-tete.log`).

---

## Mutations

Copies `rv-k-m2r6-mut` (`f948956`) et `rv-k-m2r6-avant` (`108b637`). Chaque mutation est annulée après son essai.
`git status` propre à la fin, hors le fichier d'essais et la configuration de simulation (non suivis).

Tests de K (17 fichiers) : `tests/unit/access`, `sync`, `sync-point` ; `tests/integration/access*` (10 fichiers),
`api-guard`, `meetings-access`, `sync`, `sync-review-m2r2`. Méthode : d'abord les 4 fichiers « sync » (seuls concernés
par `sync-server/**`) ; si la mutation y survit, les 17 fichiers.

**Témoin : 115 réussis sur 115** (49 s). **21 mutations sur la tête : 16 détectées, 5 survivantes** (M2, M45, M51, M52,
M53). Survivantes rejouées contre les essais de la revue (témoin 19 sur 19) : M2, M51, M53 détectées ; M45 et M52
survivent (sans portée).

**Poste IPv6 simulé** (configuration `vitest.simu-ipv6.config.mts`, 17 fichiers) :
- **avant** (`108b637`) : témoin 114 réussis, 0 ignoré ; **M22, M23, M24, M25 survivent** (la réserve M2R5-K-1 était
  réelle) ;
- **après** (`f948956`) : témoin 114 réussis, **1 ignoré** ; **M22, M23, M24, M25 et M44 détectées**, chacune par le
  seul test « M2R5-K-1 (essai Y8) … port déjà pris » ; M46 survit (sans portée : le message nomme l'hôte d'écoute au lieu
  de la valeur saisie, visible seulement pour `[::1]`).

| Mutation (fichier) | Tests de K (sans IPv6, ce conteneur) | Tests de K, poste IPv6 simulé | Essais de la revue |
|---|---|---|---|
| **M22** `main.ts` : gestionnaire `error` retiré | **détectée** (3 tests, dont le nouveau) | **détectée** (nouveau test seul) ; **survit sur `108b637`** | — |
| **M23** gestionnaire : sortie 1 | détectée (3 tests) | détectée (nouveau test seul) ; survit sur `108b637` | — |
| **M24** gestionnaire : pile d'appels écrite | détectée (3 tests) | détectée (nouveau test seul) ; survit sur `108b637` | — |
| **M25** gestionnaire : message sans sortie | détectée (3 tests) | détectée (nouveau test seul) ; survit sur `108b637` | — |
| M44 (nouvelle) message sans le code d'erreur | détectée (2 tests) | détectée (nouveau test seul) | — |
| M45 (nouvelle) message sur la sortie standard | **survit** | — | **survit** (M2R6-K-3, sans portée) |
| M46 (nouvelle) message nomme `listenHost(host)` | détectée (test `[::1]` sans IPv6) | **survit** (sans portée) | — |
| **M47** (diff) crochets gardés sous TLS (M2R5-K-2 annulée) | détectée (unitaire `sync-point.test.ts:80`) | — | détectée aussi par Y7, Y2 (essais M2R5 non modifiés : 13/15 sur la tête, preuve inverse) |
| **M48** (diff) `localhost` → `127.0.0.1` aussi sous TLS | détectée (2 tests) | — | — |
| **M49** (diff) crochets retirés seulement sous TLS | détectée (2 tests) | — | — |
| **M50** (diff) seul `[::1]` ramené | détectée (unitaire, `[2001:db8::1]`) | — | — |
| **M51** (diff) crochet fermant non exigé (`[::1` → `::`) | **survit** | — | **détectée (Z1)** |
| **M52** (diff) crochet ouvrant non exigé (`::1]` → `:1`) | **survit** | — | **survit** (équivalente en effet : la forme part au résolveur sous TLS, `ENOTFOUND` ; refusée avant l'écoute sans TLS) |
| **M53** (diff) `[]` rendu tel quel (correction possible de M2R6-K-1) | **survit** (aucun test de `[]`) | — | détectée (Z1, qui décrit le comportement observé) |
| M1 (rejouée) `listenHost` retiré de `main.ts` | détectée (2 tests) | — | — |
| M2 (rejouée) `listenHost(host, false)` même sous TLS | **survit** | — | **détectée (Y7)** ; sans portée de sécurité (inchangé depuis M2R5) |
| M3 (rejouée, diff) casse non ignorée | détectée (2 tests) | — | — |
| M5 (rejouée, diff) `::1` au lieu de `127.0.0.1` | détectée (2 tests) | — | — |
| M6 (rejouée, diff) `0.0.0.0` au lieu de `127.0.0.1` | détectée (2 tests) | — | — |
| M31 (rejouée, diff) crochets non retirés | détectée (2 tests) | — | — |
| M33 (rejouée, diff) seul le crochet ouvrant retiré | détectée (2 tests) | — | — |

- **Mutations sur `git diff 108b637 f948956` (hors docs)** : 12 (M47 à M53 sur le nouveau `listenHost`, M3, M5, M6, M31,
  M33 sur ses lignes modifiées) : 9 détectées par les tests de K, 3 survivantes (M51, M52, M53 : formes mal formées,
  sans test chez K ; M51 et M53 détectées par Z1).
- **Retrait du gestionnaire `error` (M22)** : **détecté par les tests de K**, dans ce conteneur (3 tests) et sur un poste
  IPv6 simulé (le nouveau test seul) ; il ne l'était pas sur `108b637` dans ce second cas.
- Toutes les détections viennent d'une assertion du comportement visé (noms des tests en échec dans les journaux) ;
  aucune d'un délai dépassé.
- Journaux : `revue-m2r6-K-mutations.log`, `revue-m2r6-K-mutations-simu-ipv6-avant.log`,
  `revue-m2r6-K-mutations-simu-ipv6-apres.log`, `revue-m2r6-K-mutations-essais.log`.

---

## Chevauchements

- **Fichiers modifiés par K** (`git diff --name-only 108b637 f948956`) : `docs/chantiers/K-collaboration.md`,
  `src/backend/sync-server/server.ts`, `tests/integration/sync-review-m2r2.test.ts`, `tests/unit/sync-point.test.ts` :
  tous dans les « Fichiers attribués » de K (`src/backend/sync-server/**`, `tests/integration/sync*.test.ts`,
  `tests/unit/sync*.test.ts`, la fiche).
- **Fichiers des autres, en lecture seule (P-6)** : `git diff 108b637 f948956 -- src/core/extensions src/core/providers
  src/main package.json package-lock.json` est **vide** ; `src/backend/sync-server/main.ts` non modifié.
- **Assemblage** : `108b637..b4aaa31` (N relance 4 : `extensions/**`, `src/main/extension-host/**` ; M relance 6 :
  `recordings/service.ts`, `contracts/api/recordings.ts`, `recordings.test.ts` ; documents de la coordination) :
  **aucun fichier de K** ; `git merge-tree --write-tree` avec `cdc59c5` et `b4aaa31` : sortie 0.
- **Branches non intégrées (P-8)** : L `ee73e78` ; M `b7be10e` puis `3de5fe4` ; N `662378d`, `fb4369c` puis `36d2ed1` :
  aucun fichier commun avec K ; aucune ne touche `endpoint.ts`, `addresses.ts`, `core/access`, `core/sync`,
  `sync-server`, `modules/sync`, `src/main/main.ts` ; `git merge-tree --write-tree f948956 <branche>` : sortie 0 pour
  chacune.
- **Contrôle automatique** (sur les fusions avec `108b637`, `cdc59c5` et `b4aaa31`, résultat identique) :
  - `check-overlaps --chantier K` : sortie 0, « aucun chevauchement trouvé » ; bloquants nouveaux 0, connus 0, à
    examiner 0, informations 0 ;
  - `check-overlaps --statique` : sortie 0, « aucun chevauchement trouvé » ; 5 informations `FICHIER_PARTAGE`
    antérieures et sans lien avec K (CH-33, CH-08 : A, E, F, COORD).
- **P-4, règle unique** : aucune nouvelle règle d'adresse ; `listenHost` ne fait que retirer des crochets (et ramener
  `localhost` sans TLS) ; la classification reste `isLoopbackHost` (M) et `classifyAddress` (N).
- **Migrations** : aucun fichier de migration dans le diff ; `tests/unit/migrations-frozen.test.ts` réussi dans le
  `verify`.
- **Dépendances** : aucune modification ; `node_modules` en lien depuis le dépôt principal.

**Verdict P-3 : aucun chevauchement trouvé.**

---

## Vérifications exécutées

Copies détachées, toutes supprimées à la fin par `git worktree remove --force` :
- `rv-k-m2r6-tete` et `rv-k-m2r6-mut` (`f948956`) ;
- `rv-k-m2r6-fus` : `108b637` + `git merge --no-edit f948956`, avance rapide (arbre `9be74e9` = arbre de `f948956`) ;
- `rv-k-m2r6-fus2` : `cdc59c5` + K = `8889782` (arbre `7c045d3`) ;
- `rv-k-m2r6-fus3` : `b4aaa31` + K = `ed3d848` (arbre `b1a4b29`) ;
- `rv-k-m2r6-avant` : `108b637` (comparaisons avant / après).

Dossiers `pos-e2e-*`, `pos-host-*`, `playwright-artifacts-*` de plus de 20 min retirés de `/tmp` après le passage e2e et
à la fin (commande de la consigne, sortie 0).

| Commande | Résultat |
|---|---|
| `git fetch origin` (19:54Z ; 20:05Z ; 20:21Z ; 20:32Z ; 20:34Z) | K `f948956` inchangée ; assemblage `108b637`, puis `cdc59c5` (20:21Z), `b4aaa31` (20:32Z) ; L `ee73e78` ; M `b7be10e` puis `3de5fe4` ; N `662378d`, `fb4369c`, `36d2ed1` |
| `npm run verify` sur `108b637` + K (= `f948956`), 19:54:38Z à 20:04:48Z (`revue-m2r6-K-verify-fusion-108b637.log`) | **sortie 0**. Typage vert ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé ». Vitest **111 fichiers réussis, 1 ignoré ; 1209 réussis, 4 ignorés (1213)** (142,8 s). Playwright **61 réussis, 1 ignoré** (7,4 min ; ignoré : `extensions-host.spec.ts:241`, utilisateur non root) ; `access.spec.ts` et `sync.spec.ts` réussis. Charge 9 à 23 pour 4 cœurs (autres revues en parallèle) ; aucun échec, aucun rejeu |
| `npm run verify` sur `cdc59c5` + K (`8889782`), 20:22:18Z à 20:32:02Z (**`revue-m2r6-K-verify-fusion.log`**, journal demandé) | **sortie 0**. Typage vert ; frontières conformes ; aucun chevauchement. Vitest **111 fichiers réussis, 1 ignoré ; 1212 réussis, 4 ignorés (1216)** (208 s). Playwright **61 réussis, 1 ignoré** (5,6 min ; ignoré : `extensions-host.spec.ts:252`, utilisateur non root) ; `access.spec.ts` et `sync.spec.ts` réussis ; aucun échec, aucun rejeu |
| `b4aaa31` + K (`ed3d848`) : 17 fichiers de K + essais + `recordings.test.ts` (`revue-m2r6-K-essais-fusion-b4aaa31.log`) | **19 fichiers, 170 réussis** ; « [access] 247 méthodes ; sous la règle par défaut : aucune » |
| tests « sync » et `access.test.ts` de K (tête) | 5 fichiers, 44 réussis ; « [access] 247 méthodes ; sous la règle par défaut : aucune » |
| décompte des règles (`revue-m2r6-K-compte.json`) | 247 méthodes, 247 règles ; `providers` 15, `connectors` 16, `recordings` 16, `extensions` 17, `sync` 7, `access` 19 |
| essais de la revue (tête = fusion) | **19 sur 19** |
| essais M2R5-K non modifiés (tête) | 13 sur 15 (Y7, Y2 : attentes changées) |
| point lancé avant / après, TLS, `[::1]`, `[]`, `[127.0.0.1]` (`revue-m2r6-K-avant-apres-tls.log`) | avant : `GETADDRINFO`, `ENOTFOUND`, sortie 2 pour les trois ; après : `[::1]` `EAFNOSUPPORT` sans demande ; `[]` et `[127.0.0.1]` écoutent ; `[]` répond 401 sur `192.0.2.2` |
| `sync-review-m2r2.test.ts`, poste IPv6 simulé (tête) | 8 réussis, 1 ignoré (↓ « `::1` sans IPv6 ») |
| tests « sync » de K, `unshare -n` + `lo` activée | 25 réussis, 1 ignoré (W3) |
| mutations sur la tête (`revue-m2r6-K-mutations.log`) | témoin 115 sur 115 ; 21 mutations : 16 détectées, 5 survivantes (M2, M45, M51, M52, M53) |
| mutations du gestionnaire, poste IPv6 simulé, **avant** (`108b637`) | témoin 114 réussis (0 ignoré) ; **M22, M23, M24, M25 survivent** aux 17 fichiers |
| mutations du gestionnaire, poste IPv6 simulé, **après** (`f948956`) | témoin 114 réussis, 1 ignoré ; **M22 à M25 et M44 détectées** (nouveau test seul) ; M46 survit (sans portée) |
| survivantes contre les essais | témoin 19 sur 19 ; M2 (Y7), M51 (Z1), M53 (Z1) détectées ; M45, M52 survivent (sans portée) |
| `check-overlaps --chantier K` ; `--statique` (fusions avec `108b637`, `cdc59c5`, `b4aaa31`) | sortie 0 et 0 ; aucun chevauchement ; 0/0/0/0 ; 5 informations antérieures sans K |
| `git merge-tree --write-tree` : `cdc59c5` + K, `b4aaa31` + K ; K + L `ee73e78`, M `b7be10e`, M `3de5fe4`, N `fb4369c`, N `36d2ed1` | sortie 0 pour chacune ; aucun fichier commun |
| interfaces du conteneur | `lo` : `127.0.0.1` ; `eth0` : `192.0.2.2` ; pas d'IPv6 |

---

## Non vérifié

- **IPv6 réel** : ce conteneur n'a pas IPv6. L'écoute réelle sur `::1` n'est pas vérifiée ; le poste IPv6 est
  **simulé** (écoute `::1` redirigée vers `127.0.0.1` dans les processus de test et du point, `fetch` vers `[::1]`
  redirigé). La simulation prouve le chemin des tests (ignoré visible, test indépendant), pas le comportement d'une vraie
  pile IPv6.
- **Windows et macOS** : non essayés. Hypothèse : `EADDRINUSE` y est aussi rendu pour un port pris sur `127.0.0.1`
  (code d'erreur de Node commun aux plateformes).
- **Résolveur réel hostile** : réponses simulées (`dns.lookup` remplacé) ; demandes réelles comptées par l'espion de
  `cares_wrap.getaddrinfo`.
- **`npm run verify` sur `b4aaa31` + K** : non refait (permis par la coordination). À la place : `git merge-tree`,
  contrôle des chevauchements, tests de K, essais et `recordings.test.ts` sur la fusion.
- **Écran « Membres et rôles »** : non regardé (affichage des conséquences de M2R2-K-6 et de la limite de l'extraction :
  lu dans les revues précédentes).
- **Heure du `verify` de K** : les deux commits portent l'heure 19:52:09Z, 6 minutes après l'accusé (19:46Z), pour un
  `verify` qui dure environ 10 minutes ici sous charge. Les chiffres du compte rendu sont retrouvés exactement ; l'ordre
  des opérations de K n'est pas vérifiable (hypothèse : poste de K moins chargé).

---

## Demandes au coordinateur

1. **Intégrer K** (`f948956`) : aucune partie bloquée ; rien à figer (aucune migration). Fusion avec `b4aaa31` sans
   conflit (`git merge-tree`, contrôle des chevauchements, tests de K, essais et `recordings.test.ts` verts) ;
   `npm run verify` complet vert sur `cdc59c5` + K. Proposition : un `npm run verify` sur la fusion réelle, comme
   d'habitude.
2. **Registre des responsabilités**, textes prêts à publier :
   - `UC42.point-synchronisation`, ajouter en fin de preuve : « ; relance 6 intégrée `<commit>` (revue
     `revues/2026-09-28-moment-C-mission2r6-K.md`) : gestionnaire d'erreur d'écoute testé indépendamment du poste (port
     déjà pris → message lisible avec `EADDRINUSE`, sortie 2, sans pile) ; cas « `::1` sans IPv6 » ignoré et affiché sur
     un poste IPv6 ; M2R5-K-1 levée ; sous TLS aussi, `[adresse]` écouté sans crochets, sans résolution de nom
     (M2R5-K-2) ; mission 2 close <si décidé> ; réserve mineure M2R6-K-1 (`[]` sous TLS : écoute sur toutes les
     interfaces) »
   - `UC36.comptes-droits`, ajouter : « ; relance 6 intégrée `<commit>` (aucun changement du contrôle d'accès) : bilan de
     la mission 2 dans la fiche K (à corriger : M2R6-K-2) ; mission 2 close <si décidé> ; restent K-5 (EC-44), EC-46
     (identité du poste), R2-K-3 (limite), affichage des conséquences de la règle de liste et de la limite de
     l'extraction (M2R2-K-6) »
   - ligne du chantier K (tableau des chantiers), ajouter : « ; relance 6 de la mission 2 intégrée `<commit>` ; mission 2
     close le <date> (revue `revues/2026-09-28-moment-C-mission2r6-K.md`) ; état « clos » en attendant une mission 3
     (P-7 : une nouvelle mission sera un moment A), ou « actif » si la mission 3 est lancée aussitôt » — au choix de la
     coordination.
3. **Contrats (`docs/CONTRACTS.md`)** : aucune méthode ni schéma modifié. Ligne facultative : « 2026-09-28 | Point de
   synchronisation (K) | Intégration de la relance 6 de la mission 2 de K (`<commit>`, tête `f948956`) : sous TLS aussi,
   `POS_SYNC_HOST=[adresse]` est écouté sur l'adresse sans crochets (aucune résolution de nom) | configuration du
   processus du point seulement ; aucune méthode ni schéma modifié »
4. **Statut** (`STATUS.md`) :
   - UC-42 : remplacer « réserve mineure M2R5-K-1 (test du gestionnaire d'erreur dépendant de l'absence d'IPv6) » par
     « relance 6 intégrée `<commit>` : M2R5-K-1 levée (test du port déjà pris, indépendant du poste), M2R5-K-2 faite ;
     mission 2 close ; réserve mineure M2R6-K-1 » ; statut de l'UC inchangé (« en conception » : aucune donnée
     synchronisée).
   - UC-36 : « Mission 2 close (relances 1 à 6 intégrées, `<commit>`) » ; dans « Limites (écrites) », retirer
     « élévation de privilèges … à corriger en relance 1 » et « K-3, K-4 … usage en relance 1 » (faits, `4c7b629`) ;
     garder R2-K-3 et EC-44 (M2R6-K-4).
   - `ECARTS.md`, EC-03 : remplacer « limites : élévation de privilèges à corriger (relance 1 de K), K-3, K-4, K-5
     (EC-44) » par « élévation corrigée, K-3 et K-4 utilisés (relances 1 à 3 intégrées `4c7b629`) ; missions 2 : précisions
     des capacités (247 méthodes, aucune sous la règle par défaut) ; reste K-5 (EC-44) » (P-10).
   - `ARCHITECTURE_DECISIONS.md`, ADR-0011 : remplacer « tests des fichiers sources de 13 méthodes à ajouter (R3-K-1,
     mission 2 de K) » par « tests des fichiers sources des 14 méthodes faits (mission 2 de K, `access-sources.test.ts`) ».
5. **Bilan de K (M2R6-K-2)** : corriger les cinq textes (tableau du constat) avant de s'y référer. Deux voies : correction
   courte de K (fiche seulement, sans code), ou note de la coordination annoncée dans le journal de la fiche (P-6).

### Avis explicite de clôture de la mission 2 de K

**Avis : clôture favorable, avec réserves écrites.** Toutes les demandes des revues de la mission 2 (M2 à M2R5) sont
faites, intégrées ou décidées ; la dernière réserve de code (M2R5-K-1) est levée et prouvée (y compris sur un poste
IPv6 simulé) ; aucune réserve n'est bloquante ; `npm run verify` est vert sur le produit assemblé (fusion à blanc) ;
aucun chevauchement. Conditions de la clôture : intégrer `f948956` (vérification sur la fusion réelle) et corriger ou
annoter les cinq textes du bilan (M2R6-K-2), en particulier (b) et (a), avant de les recopier dans `STATUS.md` ou le
registre.

Ce qui reste ouvert après la clôture, et à qui :

| Point | Nature | À qui |
|---|---|---|
| M2R6-K-1 : `[]` sous TLS écoute sur toutes les interfaces | mineur, correction d'une ligne et un test | K (mission 3 ou correction courte), décision de la coordination |
| M2R6-K-2 : cinq textes du bilan | documentation | K (fiche) ou coordination (note annoncée, P-6) |
| EC-44 : écritures des services au nom d'un connecteur, d'un import, d'une extension ou d'un assistant contrôlées objet par objet (K-5) | écart ouvert, limite écrite | coordination (crochet de session), puis K |
| EC-46 : identité du poste, données propres au poste ; accord d'extension propre à un poste (suspendu en équipe, accords valables pour tous les postes) | écart ouvert ; proposition de K dans l'ADR-K3 / ADR-0012 | coordination (décision ; proposition : K) ; N pour les accords propres au poste |
| Affichage à l'écran des conséquences de la règle de liste (M2R2-K-6) et de la limite de l'extraction (`access.denied`, « Membres et rôles ») | information, non fait | K |
| R2-K-3 : formes de chemin sous Windows (`\\localhost\C$\…`), casse sous macOS | limite écrite d'UC-36 | K ; vérification Windows par la coordination |
| Hors lot de la mission 2 : capture et réplication (C3), créations concurrentes et références hors ligne (C4, ADR-0013 proposée), fichiers (C5), promotion (après C5), C6, C7, chiffrement de la copie locale (ADR-0014 proposée) | mission 3 et suivantes | coordination (moment A d'une mission 3), propriétaire pour ADR-0014 si la confidentialité devient une exigence |
| Entrée de lancement empaquetée du point (`build.mjs`, `package.json`) | hors lot, fichiers de la coordination | coordination |
| Non vérifié : Windows, macOS, IPv6 réel, résolveur réel hostile | limites de vérification | coordination (poste Windows, `VERIFICATION_WINDOWS.md`) |
| Textes périmés de la coordination : EC-03, `STATUS.md` UC-36, ADR-0011 (M2R6-K-4) | cohérence P-10 | coordination |
| M2R5-K-3 (clause `localhost` redondante) ; M2R6-K-3 (sortie d'erreur non distinguée) | information | aucune action |

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
