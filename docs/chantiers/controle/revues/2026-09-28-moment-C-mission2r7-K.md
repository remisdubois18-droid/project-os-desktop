# Revue indépendante — chantier K, complément de clôture de la mission 2

Revue faite le 2026-09-28, d'environ 20:53Z à 21:25Z. Moment C ciblé, procédure `docs/chantiers/controle/PROCEDURE.md`
(règles P-1 à P-10). Lecture seule sur le dépôt principal : aucun fichier, aucune branche, aucun commit, aucune poussée,
aucun message à une session, aucun service externe, aucun modèle d'IA.
Demande revue : LIV-20260928-2045-K (livrée à 20:45:01Z, `scratchpad/gen/liv_pending.md`) : M2R6-K-1, M2R6-K-2, M2R6-K-3
(facultatif).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`da04e70`**, identique à chaque `git fetch origin` (20:53Z,
  21:08Z, 21:20Z).
- Commits revus (`git log a689ae5..da04e70`) : `d145d3a` (code, tests et fiche) et `da04e70` (compte rendu). Parent de
  `d145d3a` : `a689ae5`, la tête de l'assemblage. Base commune K / assemblage : `a689ae5`.
- Changements de K : `git diff a689ae5 da04e70`, **4 fichiers (+90, −15)** :
  - 1 source : `src/backend/sync-server/server.ts` (+7, −1 : contrôle dans `checkServerOptions`, `listenHost`) ;
  - 2 fichiers de tests : `tests/integration/sync-review-m2r2.test.ts` (+33, −8), `tests/unit/sync-point.test.ts` (+7) ;
  - la fiche `docs/chantiers/K-collaboration.md` (+43, −6 : bilan corrigé, accusé de réception, compte rendu).
- Assemblage : `a689ae5` au début et à la fin de la revue. La fusion à blanc est une **avance rapide** (arbre `34b2211`
  = arbre de `da04e70`).
- Autres branches non intégrées (P-8), au dernier `fetch` : L `6ff374c` (37 commits ; `ada12cb` au début), M `bc48a07`
  (2), N `36d2ed1` (2).

**Référentiel lu** : `CLAUDE.md`, `PROCEDURE.md`, `REGISTRE_RESPONSABILITES.md` (lignes `UC36.comptes-droits`,
`UC42.point-synchronisation`, chantier K), la revue précédente `revues/2026-09-28-moment-C-mission2r6-K.md` et ses essais
(19), la fiche K à `da04e70` (bilan l. 1151-1206, compte rendu l. 1229-1259), `docs/STATUS.md` (UC-36, UC-42),
`docs/coordination/ECARTS.md` (EC-03, EC-44, EC-46), `docs/coordination/REGISTRE_DECISIONS.md` (R-29 et sa suite D2-9),
`docs/ARCHITECTURE_DECISIONS.md` (ADR-0011 à ADR-0014), `docs/CONTRACTS.md` (entrées de K), la fiche M (M2R2-K-4),
`src/backend/sync-server/{server,main}.ts`, `src/core/providers/endpoint.ts`, `src/backend/util/paths.ts`,
`src/renderer/features/extensions/CodePanel.tsx`, `src/backend/modules/recordings/service.ts`.

**Mentions** : **démontré** (essai ou commande exécutés par la revue) ; **lu** (déduit du code ou des documents) ;
**hypothèse** (non vérifiable ici) ; **proposition** (correction suggérée, à décider).

**Fichiers produits** (dans `scratchpad/gen/`) :
- `essais-2026-09-28-mission2r7-K.test.ts.txt` : **24 essais** (les 19 de la revue précédente, dont Z1 et Y9 aux attentes
  changées par M2R6-K-1, et 5 nouveaux Z5 à Z9), à copier dans `tests/integration/zz-revue-m2r7-K.test.ts`. Les `expect`
  décrivent le comportement **observé** sur `da04e70`. Fabriqué par `revue-m2r7-K-prepare-essais.py` à partir du fichier
  publié de la revue M2R6-K.
- `revue-m2r7-K-mutations.py` : mutations (23 sur la tête ; survivantes rejouées contre les essais).
- Journaux : préfixe `revue-m2r7-K-` ; **`revue-m2r7-K-verify-fusion.log`** (journal demandé).

---

## Verdict

**Intégrable ; mission 2 de K : clôture favorable** (réserves d'information seulement, aucune bloquante)

- **Contrôle des chevauchements (P-3) : aucun chevauchement trouvé.** K ne modifie que 4 fichiers, tous attribués à K ;
  `src/main/**`, `src/backend/sync-server/main.ts`, `src/core/providers/**`, `src/core/extensions/**`, `package.json`,
  `package-lock.json` non modifiés ; aucune migration.
- **`npm run verify` complet vert** sur la fusion à blanc `a689ae5` + K (= `da04e70`) : sortie 0 ; typage vert ;
  « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé » ; vitest **111 fichiers réussis, 1 ignoré ;
  1215 réussis, 4 ignorés (1219)** ; Playwright **61 réussis, 1 ignoré** ; `access.spec.ts` et `sync.spec.ts` réussis ;
  aucun échec, **aucun rejeu**. Chiffres du compte rendu de K retrouvés exactement.
- **Point 1 (M2R6-K-1) : fait, prouvé par lecture et par exécution.** Point réellement lancé, certificat réel (`openssl`) :
  sous TLS, `[]`, `[ ]`, `[::1`, `::1]` → refus avant l'écoute, sortie 2, message « hôte vide ou crochets mal formés » sur
  la sortie d'erreur, sortie standard vide, **aucune écoute, aucune demande de nom** ; `[]` n'accepte plus de connexion
  depuis l'adresse externe (`192.0.2.2`), ce qu'il faisait sur `a689ae5`. `[::1]`, `[127.0.0.1]`, `0.0.0.0` et le mode sans
  TLS : inchangés. Tests `[]`, `[ ]`, `[::1`, `::1]` sous TLS présents (processus réel) ; unitaires avec et sans TLS.
- **Point 2 (M2R6-K-2) : fait.** Les cinq textes sont exacts (comparés au code, à `ECARTS.md`, à `REGISTRE_DECISIONS.md`,
  à `ARCHITECTURE_DECISIONS.md`, à `STATUS.md`) ; limite R2-K-3 ajoutée ; M2R6-K-1 corrigé, donc non écrit en limite
  (conforme à la demande « si non corrigé »). Deux imprécisions mineures de rédaction (M2R7-K-2, information).
- **Point 3 (M2R6-K-3, facultatif) : fait.** `runMain` sépare les deux sorties et attend `close` ; la mutation M45 (message
  d'écoute impossible sur la sortie standard), survivante à la revue précédente, est **détectée**.
- **Essais** : les 19 essais de la revue précédente, **non modifiés**, donnent **17 sur 19** (Z1 et Y9 échouent sur les
  seules attentes changées par M2R6-K-1 : preuve du changement) ; les 24 essais de cette revue : **24 sur 24** sur la tête
  (= fusion) ; sur `a689ae5` : 18 sur 24 (les 6 essais de M2R6-K-1 échouent : preuve inverse).
- **Mutations** : **23 sur la tête : 19 détectées par les tests de K, 4 survivantes** (M64 équivalente ; M68, M69 : sorties de messages non couverts ; M2 : rejouée, inchangée depuis M2R5), dont **3 détectées par les essais** (M68, M69 par Z6 et Z5 ; M2 par Y7). **M45, M51 et M53, demandées, sont détectées par les tests de K** (à la revue précédente : M45 par rien, M51 et M53 par l'essai Z1 seulement). Sur `git diff a689ae5 da04e70` (hors docs) : 16 mutations, 15 détectées, 1 équivalente (M64).
- **Nouveau constat (information)** : **M2R7-K-1** — sous TLS, `[0]` (crochets autour d'un contenu qui n'est pas une
  adresse IPv6) écoute sur toutes les interfaces, comme `0` ; forme voisine de M2R6-K-1, présente depuis M2R5-K-2, non
  introduite par ce complément.
- **Réserves (aucune bloquante)** : M2R7-K-1 (information), M2R7-K-2 (information, textes), M2R7-K-3 (information,
  mutations sans portée).

---

## Points demandés

| Point | Fait | Preuve par lecture | Preuve par exécution |
|---|---|---|---|
| **Accusé** (« LIV-20260928-2045-K reçu » ; base `a689ae5`) | **oui** | Fiche, entrée « 2026-09-28T20:45Z — LIV-20260928-2045-K reçu » ; `d145d3a` a pour parent `a689ae5` (branche posée sur la tête ; le mot « fusion » de l'accusé désigne cette mise à jour, aucun commit de fusion) | `git log --format='%h %p' a689ae5..da04e70` |
| **1. M2R6-K-1** : sous TLS, `POS_SYNC_HOST=[]` ne doit plus écouter sur toutes les interfaces (refus lisible, sortie 2) ; tests `[]` sous TLS et `[::1` | **oui** | `server.ts:53-57` : `const bound = listenHost(host, !!opts.tls)` puis refus si `bound.trim() === ''` ou s'il reste un crochet, **avant** le contrôle « hors de la boucle locale », avec ou sans TLS ; `server.ts:93` : crochets retirés seulement si `host.length > 2` (`[]` rendu tel quel). `main.ts` (non modifié) : `readFileSync` des fichiers PEM, puis `createSyncServer` → `checkServerOptions` lève avant `createHttpsServer`, message sur la sortie d'erreur, `process.exit(2)`. Tests : `sync-review-m2r2.test.ts:184-202` (processus réel sous TLS, fichiers factices, `[]`, `[::1`, `::1]`, `[ ]` : sortie 2, message sur la sortie d'erreur, sortie standard vide, ni `LOOKUP` ni `LISTENING` ni pile) ; `sync-point.test.ts:83-89` (`listenHost('[]', true)` = `[]` ; `[]`, `[::1`, `::1]`, `[ ]`, `''` × avec et sans TLS refusés) | **Essai Z5** (point lancé, certificat `openssl`, espions du résolveur, sorties séparées) : voir le tableau ci-dessous. **Z1** (attente changée), **Z8** (poste IPv6 simulé), **Z9** (table de 32 formes, niveau pur). Sur `a689ae5` : `[]` sous TLS écoute, **401 sur 127.0.0.1 et connexion TCP depuis `192.0.2.2` réussie** ; `[ ]`, `[::1`, `::1]` : `GETADDRINFO`, `ENOTFOUND`. Mutations M53 (correction retirée), M51, M52, M54 à M63, M65, M66 : détectées par les tests de K |
| **2. M2R6-K-2** : cinq textes du bilan ; limites M2R6-K-1 (si non corrigé) et R2-K-3 | **oui** | `K-collaboration.md:1157-1158` (c), `:1165-1167` (e), `:1174-1175` (d), `:1188-1189` (R2-K-3), `:1200-1204` (b), (a), point ouvert ADR | Vérification texte par texte ci-dessous ; (d) recompté (`revue-m2r7-K-compte.log`) |
| **3. M2R6-K-3** (facultatif) : tests distinguant sortie d'erreur et sortie standard (M45) | **oui** | `runMain` (`sync-review-m2r2.test.ts:222-265`) : `streams.stdout` / `streams.stderr`, fin sur `close` ; test `EADDRINUSE` : `res.stderr` **égal** au message, `res.stdout` vide ; test M2R6-K-1 : idem | **M45 détectée** (test « port déjà pris ») ; M67 (refus de configuration sur la sortie standard) détectée ; essai Z6 : les 6 messages d'erreur du point sur la sortie d'erreur seule, `LISTENING` sur la sortie standard seule ; essai Z7 : 25 lancements avec la logique `close` du lanceur de K, 25 messages complets |
| Consignes : aucun fichier d'un autre ; aucune migration ; `npm run verify` ; compte rendu | **oui** | `git diff --name-only a689ae5 da04e70` : 4 fichiers de K | `verify` vert (ci-dessus) ; chiffres du compte rendu (vitest 1215 réussis, 4 ignorés, 112 fichiers ; Playwright 61 réussis, 1 ignoré) retrouvés exactement |

### Point 1 : le point réellement lancé (essai Z5, tête `da04e70`)

Certificat de test `openssl` (`CN=localhost`) ; espion de `dns.lookup` (`LOOKUP`) et du résolveur du système
(`cares_wrap.getaddrinfo`, `GETADDRINFO`) ; sortie standard et sortie d'erreur lues séparément ; sonde HTTPS sur
`127.0.0.1` et connexion TCP depuis l'adresse externe du conteneur (`192.0.2.2`). Ce conteneur n'a pas IPv6.
Journal : `revue-m2r7-K-essais.log` (ligne `REVUE-M2R7-K Z5`).

| `POS_SYNC_HOST` | Sous TLS (tête) | Depuis `192.0.2.2` | Sans TLS (tête) | Sous TLS sur `a689ae5` |
|---|---|---|---|---|
| `[]` | **sortie 2**, « Écoute sur « [] » refusée : hôte vide ou crochets mal formés (écrivez par exemple 127.0.0.1, ::1 ou [::1]). » sur la sortie d'erreur ; sortie standard vide ; 0 demande de nom | **aucune écoute** | même refus, sortie 2 | **écoute** ; 401 ; connexion depuis `192.0.2.2` **réussie** |
| `[ ]` | sortie 2, même refus ; 0 demande | aucune écoute | même refus | `GETADDRINFO " "`, `ENOTFOUND`, sortie 2 |
| `[::1` | sortie 2, même refus ; 0 demande | aucune écoute | même refus | `GETADDRINFO [::1`, `ENOTFOUND` |
| `::1]` | sortie 2, même refus ; 0 demande | aucune écoute | même refus | `GETADDRINFO ::1]`, `ENOTFOUND` |
| `[::1]` | `dns.lookup('::1')`, 0 demande au résolveur ; `EAFNOSUPPORT` (pas d'IPv6), sortie 2, message lisible sur la sortie d'erreur | — | idem (admis sans TLS) | idem (inchangé) |
| `[127.0.0.1]` | **écoute** ; 401 sur `127.0.0.1` ; `LISTENING` sur la sortie standard seule ; 0 demande | connexion **refusée** (boucle locale seulement) | refusé : « sans HTTPS refusée : hors de la boucle locale », sortie 2 | idem (inchangé) |
| `0.0.0.0` | écoute ; 401 | connexion **réussie** (toutes les interfaces, écrit explicitement : configuration admise) | refusé (hors de la boucle locale), sortie 2 | idem (inchangé) |
| `[0]` (voisin, M2R7-K-1) | écoute ; `GETADDRINFO 0` → `0.0.0.0` ; 401 | connexion **réussie** | refusé (hors de la boucle locale) | idem (déjà le cas) |
| `0` (voisin) | écoute (résolveur : `0.0.0.0`) ; 401 | connexion réussie | refusé | idem |

Poste IPv6 simulé (Z8 : `listen('::1')` → `127.0.0.1`, `listen('::')` → `0.0.0.0`) : `[::1]` avec et sans TLS → 401 ; `[::]`
sous TLS → 401 (adresse non spécifiée écrite) ; `[::1`, `::1]`, `[]` sous TLS → même refus. Tests de K sur ce poste
simulé (`sync-review-m2r2.test.ts`, `sync-point.test.ts`) : **17 réussis, 1 ignoré** (« `::1` sans IPv6 », ↓), le nouveau
test compris (`revue-m2r7-K-simu-ipv6-tete.log`).

### Point 2 : vérification des cinq textes corrigés (et des ajouts)

| | Texte à `da04e70` | Contrôle | Résultat |
|---|---|---|---|
| (a) | l. 1204 « M2R2-K-4 (jeton d'accord d'envoi au porteur) : fait par M (relance 4 de sa mission 2, `fc8f922`), rien chez K. » | `git log -1 fc8f922` : « Chantier M, mission 2, relance 4 : … » ; `fc8f922` ancêtre de `a689ae5` ; `recordings/service.ts:117` (`sha256(<compte>\0<jeton>)`, M2R2-K-4) ; fiche M l. 747 | **exact** (texte proposé par la revue précédente). Précision : la ligne reste dans la liste « Points ouverts », alors que le compte rendu dit « retiré des points ouverts » (M2R7-K-2, information) |
| (b) | l. 1200-1202 « EC-46 … aucun identifiant de poste créé en attendant ; les accords d'extension valent pour tout l'espace (tous les postes) ; l'accord propre à un poste n'existe pas (D2-9, suite de R-29). » | `ECARTS.md:56` (EC-46 : accords « stockés dans l'espace, donc partagés par tous les postes en mode équipe ») ; `REGISTRE_DECISIONS.md:303-308` (suite de R-29, D2-9 : accords au niveau de l'espace ; « l'accord par poste … suspendu en mode équipe jusqu'à EC-46 ») ; `CodePanel.tsx:121` (« Accord valable pour tous les postes de l’espace (l’accord propre à un poste n’existe pas encore). ») | **exact** |
| (c) | l. 1157-1158 « ADR-K3 complétée, consignée dans l'ADR-0012 (acceptée en partie ; réplication C3 à C5 non faite) » ; l. 1203 « Proposition EC-46 à décider ; ADR-0013 et ADR-0014 proposées. » | `ARCHITECTURE_DECISIONS.md:154-167` (ADR-0012 « Acceptée en partie » : squelette intégré `367ac74`, « réplication (lots C3 à C5) non faite » ; mise à jour de la mission 2) ; `:169-180` (ADR-0013, ADR-0014 « Proposée ») ; EC-46 sans décision (`ECARTS.md:56`) | **exact** |
| (d) | l. 1174-1175 « méthodes de M (fournisseurs, connecteurs, enregistrements : 47 méthodes, dont les 17 d'enregistrement) » | Décompte sur la tête (`revue-m2r7-K-compte.log`) : 247 méthodes, 247 règles, aucune sans règle ; `providers` 15, `connectors` 16, `recordings` 16 = **47** ; 17 = 16 `recordings.*` + `providers.transcribe` (`catalog.ts:333` ; `CONTRACTS.md:301`) | **exact** |
| (e) | l. 1165-1167 « sans TLS, écoute seulement sur `localhost` (ramené à `127.0.0.1`) ou une adresse IP littérale de la boucle locale (`127.a.b.c`, `::1`, `[::1]`) … ; hôte vide ou crochets mal formés refusés, avec ou sans TLS » | `checkServerOptions` ; essais Y9 (47 hôtes : admis sans TLS = `localhost` en toutes casses, `127.0.0.1`, `127.0.0.2`, `127.255.255.255`, `127.0.0.0`, `127.8.9.10`, `::1`, `[::1]`), Z5, Z9 | **exact** |
| Limite R2-K-3 | l. 1188-1189 « formes de chemin propres à Windows (`\\localhost\C$\…`, lecteur substitué) vues hors de l'espace ; casse des chemins sous macOS non essayée » | Fiche l. 425-427 (« sous macOS, la casse n'est pas ignorée par la règle commune ») ; `paths.ts:34,49` (casse ignorée seulement sous `win32`) ; ADR-0011 (« casse sous macOS classées hors de l'espace ») | **exact pour Windows** ; pour macOS, « non essayée » est vrai mais **affaiblit** la limite connue par lecture (la règle commune ne replie la casse que sous Windows) — M2R7-K-2, information |
| Limite M2R6-K-1 | non écrite : « M2R6-K-1 corrigé, donc pas de limite » (compte rendu) | Z5, Z1, Z9 | **exact pour `[]`** (condition « si non corrigé » de la demande) ; forme voisine `[0]` : M2R7-K-1 |
| Compte rendu : « limites : écoute sous TLS avec un vrai certificat non essayée » | — | — | **exact** (fichiers factices) ; la revue l'a faite (Z5) |
| Compte rendu : « `npm run verify` vert : vitest 1215 réussis, 4 ignorés (112 fichiers) ; Playwright 61 réussis, 1 ignoré » | — | `revue-m2r7-K-verify-fusion.log` | **exact** |

Autres affirmations du bilan, inchangées depuis la revue précédente et revérifiées sur la tête : 247 méthodes sans règle par
défaut (décompte) ; « aucune migration nouvelle après `sync.0001_point` ; aucune dépendance nouvelle » (diff :
`package.json` inchangé, aucune migration) ; EC-44 « (coordination, puis K) » conforme à `ECARTS.md:54`. Aucune autre
affirmation inexacte trouvée.

---

## Constats

### M2R7-K-1 — Sous TLS, `[0]` écoute sur toutes les interfaces (forme voisine de M2R6-K-1) (démontré) — information

- **Où** : `server.ts:93`. Les crochets sont retirés autour de **tout** contenu non vide, pas seulement d'une adresse IPv6
  littérale. `[0]` devient `0`, que `listen` confie au résolveur du système, qui rend `0.0.0.0` (même chose pour `[00]`,
  `[0.0]`, `[0x0]` : lu et démontré pour `0`, `00`, `0.0`, `0x0` par `net.Server.listen`).
- **Preuve (démontré, Z5)** : tête, TLS, `POS_SYNC_HOST=[0]` : `GETADDRINFO 0`, `LISTENING`, 401 sur `127.0.0.1`,
  **connexion TCP depuis `192.0.2.2` réussie** ; même résultat sur `a689ae5`. Avant M2R5-K-2 (`108b637`, lu :
  `if (tls) return host;`) : `listen('[0]')` → `ENOTFOUND` (démontré : `dns.lookup('[0]')` → `ENOTFOUND`).
- **Portée** : même nature que M2R6-K-1, mais valeur bien moins probable qu'un `[]` ; la liaison reste chiffrée, le jeton
  exigé et le limiteur actif. `0` sans crochets écoute aussi partout sous TLS, depuis toujours (sous TLS, tout nom est
  admis et résolu par le système) : choix de conception, hors de la demande.
- **Proposition (K, une ligne et un cas de test, facultative)** : ne retirer les crochets que si le contenu est une adresse
  IPv6 littérale (`isIP(contenu) === 6`) ; sinon les garder, ce qui fait refuser `[0]`, `[localhost]`, `[127.0.0.1]` par le
  contrôle « crochets mal formés ». Non bloquant ; mission 3 ou jamais, au choix de la coordination.

### M2R7-K-2 — Deux rédactions imprécises dans le complément (lu) — information (documentation)

- (a) Le compte rendu dit « M2R2-K-4 … retiré des points ouverts » ; la fiche garde la ligne dans la liste « Points
  ouverts » avec le texte « fait par M …, rien chez K ». Le texte est exact (il reprend la variante proposée par la revue
  précédente) ; seul le mot « retiré » ne l'est pas.
- Limite R2-K-3 : « casse des chemins sous macOS non essayée ». La limite connue est plus forte : la règle commune ne
  replie la casse que sous Windows (`paths.ts:34,49`), donc sous macOS un chemin de l'espace écrit avec une autre casse est
  vu hors de l'espace (la fiche l. 426-427 et l'ADR-0011 l'écrivent).
- **Proposition** : aucune correction exigée pour la clôture. Au besoin, à la mission 3 ou dans une note de la
  coordination annoncée au journal de la fiche (P-6) : « Chemins de fichiers (R2-K-3) : … ; sous macOS, la casse n'est
  pas ignorée par la règle commune (non essayé sous macOS) » et ligne M2R2-K-4 déplacée hors de « Points ouverts ».

### M2R7-K-3 — Mutations sans portée qui survivent (démontré) — information

- **M64** (contrôle calculé avec `listenHost(host, false)` au lieu de `!!opts.tls`) : **équivalente** — les deux formes
  ne diffèrent que pour `localhost` (ramené à `127.0.0.1` sans TLS), qui n'est ni vide ni entre crochets. Aucune portée.
- **M68** (refus de l'adresse liée, `checkBoundAddress`, écrit sur la sortie standard) et **M69** (`LISTENING` écrit sur la
  sortie d'erreur) survivent aux tests de K, qui ne séparent les sorties que pour le port pris et M2R6-K-1 ; détectées
  par les essais Z6 et Z5. Sans portée de sécurité (message lisible, sortie 2 ; `LISTENING` lu sur les deux sorties par
  le lanceur).
- **M2** (`listenHost(host, false)` même sous TLS, `localhost` écouté sur `127.0.0.1` au lieu d'être résolu) : inchangée
  depuis la revue M2R5-K (détectée par Y7) ; sans portée de sécurité.
- **Proposition** : aucune correction nécessaire. Si K reprend ces tests (mission 3), comparer aussi `stderr` et `stdout`
  dans les autres cas de `sync-review-m2r2.test.ts` (M68, M69).

---

## Essais

Fichier : `essais-2026-09-28-mission2r7-K.test.ts.txt` (version finale, **24 essais**, code exact exécuté).

| Essai | Objet | Résultat observé (tête `da04e70`) |
|---|---|---|
| X1 à X6, Y1 à Y8, Y2, Y3, Z2 à Z4 (rejoués, 17) | Voir la revue M2R6-K | **inchangés** (attentes non modifiées) |
| **Z1** (**attente changée**, M2R6-K-1) | Formes entre crochets sous TLS, point lancé ; mêmes formes sans TLS | `[127.0.0.1]` : 401, 0 demande ; `[localhost]` : résolu, écoute ; `[::ffff:127.0.0.1]` : `EAFNOSUPPORT` ; **`[]`, `[ ]`, `[::1`, `::1]` : refus avant l'écoute, sortie 2, message exact sur la sortie d'erreur, sortie standard vide, 0 demande** (avant : `[]` écoutait, les trois autres `ENOTFOUND`) ; sans TLS : les 7 refusées, 0 demande |
| **Y9** (**attente changée**, 47 hôtes) | `checkServerOptions` × `listenHost` | sans TLS : inchangé (10 admis, tous `loopback`) ; **sous TLS : refusés `[::1]:80`, `[[::1]]`, `[::1`, `::1]`, `''`** (avant : tout admis) |
| **Z5** (nouveau) | Point lancé sous TLS (certificat réel) et sans TLS : `[]`, `[ ]`, `[::1`, `::1]`, `[::1]`, `[127.0.0.1]`, `0.0.0.0`, `[0]`, `0` ; sonde HTTPS et connexion depuis l'adresse externe | tableau du point 1 |
| **Z6** (nouveau) | Chaque message du point sur la bonne sortie | jeton court, configuration refusée, `[]` sous TLS, certificat illisible (« Configuration illisible. »), port pris, adresse liée hors de la boucle (préchargement : `address()` → `192.0.2.2`) : sortie 2, message exact sur la sortie d'erreur, **sortie standard vide** ; écoute : `LISTENING` sur la sortie standard, sortie d'erreur vide |
| **Z7** (nouveau) | Lanceur des tests de K (fin lue à `close`, sorties séparées) | 25 lancements, port pris : 25 messages complets sur la sortie d'erreur, sortie standard vide, sortie 2 |
| **Z8** (nouveau) | Poste IPv6 simulé dans le point | `[::1]` avec et sans TLS : 401 ; `[::]` sous TLS : 401 ; `[::1`, `::1]`, `[]` sous TLS : même refus ; 0 demande au résolveur |
| **Z9** (nouveau, niveau pur, 32 formes) | Jamais d'hôte d'écoute vide ; refus ⇔ vide ou crochet restant | 18 formes refusées sous TLS (`[]`, `[ ]`, `[\t]`, `' '`, `'\t'`, `''`, `[`, `]`, `[]]`, `[[]`, `[[::1]]`, `[::1]]`, `[[::1]`, `[::1]:443`, `[::1`, `::1]`, `x[y]`, `a]b`), aussi refusées sans TLS avec le même message ; admis sans TLS : `[::1]`, `::1`, `localhost` ; adresse non spécifiée seulement si écrite (`[::]`, `::`, `[0.0.0.0]`, `0.0.0.0`) — plus `[0]` et `0` par le résolveur (M2R7-K-1) |

Exécutions :
- tête `da04e70` (= fusion) : **24 sur 24** (`revue-m2r7-K-essais.log`) ;
- les 19 essais de la revue M2R6-K **non modifiés** (fichier publié), sur la tête : **17 sur 19** ; échouent Z1
  (`expected false to be true`, `[]` n'écoute plus) et Y9 (`"[::1]:80": expected false to be true`, formes mal formées
  refusées sous TLS) : les deux attentes changées par M2R6-K-1 (`revue-m2r7-K-essais-m2r6-inchanges.log`) ;
- les 24 essais sur `a689ae5` : **18 sur 24** ; échouent Z1, Z5, Z6 (cas `[]`), Z8, Y9, Z9 : exactement les essais de
  M2R6-K-1 (`revue-m2r7-K-essais-avant-a689ae5.log`).

---

## Mutations

Copie `rv-k-m2r7-mut` (`da04e70`). Chaque mutation est appliquée, les tests rejoués, puis le fichier réécrit à l'identique.
Tests de K (17 fichiers) : `tests/unit/access`, `sync`, `sync-point` ; `tests/integration/access*` (10 fichiers), `api-guard`,
`meetings-access`, `sync`, `sync-review-m2r2`. Méthode : d'abord les 4 fichiers « sync » ; si la mutation y survit, les
17 fichiers ; survivantes rejouées contre les essais (24).

**Témoin : 116 réussis sur 116** (17 fichiers, 43 s). **23 mutations : 19 détectées, 4 survivantes** (M64, M68, M69,
M2). Survivantes rejouées contre les essais (témoin 24 sur 24) : M68, M69, M2 détectées ; M64 survit (équivalente).
`git status` de la copie propre après chaque série (hors le fichier d'essais, non suivi, retiré ensuite).

| Mutation | Fichier | Tests de K | Essais de la revue |
|---|---|---|---|
| **M45** (demandée) message d'écoute impossible sur la sortie standard | `main.ts` | **détectée** (test « port déjà pris », `res.stdout` vide) ; survivait à la revue M2R6-K | — |
| **M51** (demandée, diff) crochet fermant non exigé : `[::1` → `::` | `server.ts:93` | **détectée** (test M2R6-K-1 et unitaire) ; survivait aux tests de K à la revue M2R6-K | — |
| **M53** (demandée, adaptée) correction M2R6-K-1 retirée entièrement (retour à `f948956` : `[]` → toutes les interfaces) | `server.ts:53-57, 93` | **détectée** (test M2R6-K-1 et unitaire) | — |
| M52 (diff) crochet ouvrant non exigé : `::1]` → `:1` | `server.ts:93` | détectée (2 tests) ; survivait à la revue M2R6-K | — |
| M54 (diff) `[]` ramené à un hôte vide (`host.length >= 2`), contrôle gardé | `server.ts:93` | détectée (unitaire `listenHost('[]', true)`) | — |
| M55 (diff) contrôle retiré seul | `server.ts:53-57` | détectée (2 tests) | — |
| M56 (diff) contrôle sans le cas « hôte vide » | `server.ts:55` | détectée (2 tests) | — |
| M57 (diff) contrôle sans `trim` (`[ ]` admis) | `server.ts:55` | détectée (2 tests) | — |
| M58 (diff) seul le crochet ouvrant contrôlé | `server.ts:55` | détectée (2 tests) | — |
| M59 (diff) seul le crochet fermant contrôlé | `server.ts:55` | détectée (2 tests) | — |
| M60 (diff) contrôle seulement sous TLS | `server.ts:55` | détectée (unitaire, cas sans TLS) | — |
| M61 (diff) contrôle seulement sans TLS | `server.ts:55` | détectée (2 tests) | — |
| M62 (diff) contrôle sur la valeur saisie (`[::1]` refusé) | `server.ts:55` | détectée (2 tests) | — |
| M63 (diff) contrôle placé après les contrôles sans TLS | `server.ts:53-57` | détectée (unitaire, cas sans TLS) | — |
| M64 (diff) contrôle calculé avec `listenHost(host, false)` | `server.ts:54` | **survit** | **survit** (équivalente, M2R7-K-3) |
| M65 (diff) erreur construite mais non levée | `server.ts:56` | détectée (2 tests) | — |
| M66 (diff) message du refus changé | `server.ts:56` | détectée (2 tests) | — |
| M67 refus de configuration sur la sortie standard | `main.ts` | détectée (test M2R6-K-1, `res.stdout` vide) | — |
| M68 refus de l'adresse liée sur la sortie standard | `main.ts` | **survit** | **détectée (Z6)** |
| M69 `LISTENING` sur la sortie d'erreur | `main.ts` | **survit** | **détectée (Z5, Z6)** |
| M2 (rejouée) `listenHost(host, false)` même sous TLS | `main.ts` | **survit** (comme aux revues M2R5-K et M2R6-K) | **détectée (Y7)** |
| M22 (rejouée) gestionnaire `error` retiré | `main.ts` | détectée (3 tests) | — |
| M47 (rejouée) crochets gardés sous TLS (M2R5-K-2 annulée) | `server.ts` | détectée (unitaire) | — |

- Toutes les détections viennent d'une assertion du comportement visé (noms des tests en échec dans les journaux) ; aucune
  d'un délai dépassé.
- Journaux : `revue-m2r7-K-mutations.log` (21:05:57Z à 21:15:11Z), `revue-m2r7-K-mutations-essais.log`.

---

## Chevauchements

- **Fichiers modifiés par K** (`git diff --name-only a689ae5 da04e70`) : `docs/chantiers/K-collaboration.md`,
  `src/backend/sync-server/server.ts`, `tests/integration/sync-review-m2r2.test.ts`, `tests/unit/sync-point.test.ts` :
  tous dans les « Fichiers attribués » de K (fiche l. 141-149 : `src/backend/sync-server/**`, `tests/integration/sync*.test.ts`,
  `tests/unit/sync*.test.ts`, la fiche).
- **Fichiers des autres (P-6)** : `git diff a689ae5 da04e70 -- src/main src/core/providers src/core/extensions
  src/backend/sync-server/main.ts package.json package-lock.json` est vide.
- **Assemblage** : `a689ae5` du début à la fin ; fusion à blanc en avance rapide ; aucun conflit possible.
- **Branches non intégrées (P-8)** : L `6ff374c`, M `bc48a07`, N `36d2ed1` : aucun fichier commun avec K ; aucune ne touche
  `sync-server`, `core/sync`, `modules/sync`, `features/sync`, `core/access`, `modules/access`, `features/access`,
  `endpoint.ts`, `addresses.ts`, les tests `sync*`/`access*`, ni la fiche K ; `git merge-tree --write-tree <branche> da04e70` :
  sortie 0 pour chacune.
- **Contrôle automatique** (dans la copie de la fusion) :
  - `check-overlaps --chantier K` : sortie 0, « aucun chevauchement trouvé » ; bloquants nouveaux 0, connus 0, à examiner 0,
    informations 0 (`revue-m2r7-K-overlaps-chantier.log`) ;
  - `check-overlaps --statique` : sortie 0, « aucun chevauchement trouvé » ; 5 informations `FICHIER_PARTAGE` antérieures,
    sans lien avec K (CH-33, CH-08 : A, E, F, COORD) (`revue-m2r7-K-overlaps-statique.log`).
- **Règle unique** : aucune nouvelle règle d'adresse ; le contrôle ajouté ne classe pas d'adresse (vide, crochets) ;
  `isLoopbackHost` (M) et `classifyAddress` (N) restent les seules règles.
- **Migrations** : aucune dans le diff ; `migrations-frozen.test.ts` réussi dans le `verify`.
- **Dépendances** : aucune modification ; `node_modules` en lien depuis le dépôt principal.

**Verdict P-3 : aucun chevauchement trouvé.**

---

## Vérifications exécutées

Copies détachées, toutes supprimées à la fin (`git worktree remove --force`) : `rv-k-m2r7-tete`, `rv-k-m2r7-mut`
(`da04e70`), `rv-k-m2r7-avant` (`a689ae5`), `rv-k-m2r7-fus` (`a689ae5` + `git merge --no-edit da04e70`, avance rapide,
arbre `34b2211`). Dossiers `pos-e2e-*`, `pos-host-*`, `playwright-artifacts-*` de plus de 20 min retirés de `/tmp` après le
passage e2e et à la fin (commande de la consigne, sortie 0).

| Commande | Résultat |
|---|---|
| `git fetch origin` (20:53Z ; 21:08Z ; 21:20Z) | K `da04e70` inchangée ; assemblage `a689ae5` inchangé ; L `ada12cb` puis `6ff374c` ; M `bc48a07` ; N `36d2ed1` |
| `npm run verify` sur `a689ae5` + K (= `da04e70`), 20:54:02Z à 21:05:19Z (**`revue-m2r7-K-verify-fusion.log`**, journal demandé) | **sortie 0**. Typage vert ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé ». Vitest **111 fichiers réussis, 1 ignoré ; 1215 réussis, 4 ignorés (1219)** (224 s). Playwright **61 réussis, 1 ignoré** (6,9 min ; ignoré : `extensions-host.spec.ts:252`, utilisateur non root) ; `access.spec.ts` et `sync.spec.ts` réussis. Charge 12 à 16 pour 4 cœurs (autres revues en parallèle) ; aucun échec, aucun rejeu |
| essais M2R6-K non modifiés (tête) | 17 sur 19 (Z1, Y9 : attentes changées) |
| essais de la revue (tête = fusion) | **24 sur 24** |
| essais de la revue (`a689ae5`) | 18 sur 24 (les 6 essais de M2R6-K-1) |
| tests de K (17 fichiers), témoin | 116 réussis sur 116 |
| `sync-review-m2r2.test.ts` + `sync-point.test.ts`, poste IPv6 simulé | 17 réussis, 1 ignoré (↓ « `::1` sans IPv6 ») |
| décompte des règles (`revue-m2r7-K-compte.log`) | 247 méthodes, 247 règles, 0 sans règle ; `providers` 15, `connectors` 16, `recordings` 16 |
| mutations (`revue-m2r7-K-mutations.log`) | témoin 116 sur 116 ; 23 mutations : 19 détectées, 4 survivantes (M64, M68, M69, M2) ; contre les essais : M68, M69, M2 détectées, M64 survit (équivalente) |
| `check-overlaps --chantier K` ; `--statique` | sortie 0 et 0 ; aucun chevauchement |
| `git merge-tree --write-tree` : K + L `6ff374c`, M `bc48a07`, N `36d2ed1` | sortie 0 pour chacune ; aucun fichier commun |
| `net.Server.listen(0, h)` pour `0`, `00`, `0.0`, `0x0` ; `dns.lookup('[0]')` | `0.0.0.0` pour les quatre ; `ENOTFOUND` |
| interfaces du conteneur | `lo` : `127.0.0.1` ; `eth0` : `192.0.2.2` ; pas d'IPv6 |

---

## Non vérifié

- **IPv6 réel** : ce conteneur n'a pas IPv6 ; poste IPv6 **simulé** (écoute `::1` redirigée vers `127.0.0.1`). La
  simulation prouve le chemin des tests et du point, pas une vraie pile IPv6.
- **Windows et macOS** : non essayés (R2-K-3 compris ; hypothèse : même comportement du contrôle ajouté, qui ne dépend que
  de chaînes de caractères).
- **Résolveur réel hostile** : réponses simulées ; demandes réelles comptées par l'espion de `cares_wrap.getaddrinfo`. Le
  cas `[0]` repose sur le résolveur réel du conteneur (glibc) ; d'autres résolveurs peuvent rendre autre chose pour `0`.
- **Heure du `verify` de K** : accusé à 20:45Z, commits à 20:51:32Z, pour un `verify` qui dure environ 11 minutes ici sous
  charge. Les chiffres du compte rendu sont retrouvés exactement ; l'ordre des opérations de K n'est pas vérifiable
  (hypothèse : poste de K moins chargé, ou `verify` lancé avant la rédaction de la fiche).
- **Écran « Membres et rôles »** : non regardé (point ouvert M2R2-K-6, inchangé).

---

## Demandes au coordinateur

1. **Intégrer K** (`da04e70`) : aucune partie bloquée ; rien à figer (aucune migration). Si l'assemblage est encore
   `a689ae5`, l'intégration est une avance rapide dont l'arbre (`34b2211`) est celui vérifié ici (`npm run verify` complet
   vert). S'il a avancé : `git merge-tree` et `npm run verify` sur la fusion réelle, comme d'habitude.
2. **Registre des responsabilités**, textes prêts à publier :
   - `UC42.point-synchronisation` : remplacer la fin « ; **mission 2 proposée à la clôture** ; réserve mineure M2R6-K-1
     (`[]` sous TLS : écoute sur toutes les interfaces) » par : « ; complément de clôture intégré `<commit>` (revue
     `revues/2026-09-28-moment-C-mission2r7-K.md`) : avec ou sans TLS, un hôte vide ou aux crochets mal formés (`[]`,
     `[ ]`, `[::1`, `::1]`) est refusé avant l'écoute (message lisible sur la sortie d'erreur, sortie 2, aucune demande de
     nom) ; tests distinguant sortie d'erreur et sortie standard ; M2R6-K-1 levée ; **mission 2 close le 2026-09-28** ;
     information M2R7-K-1 (`[0]` sous TLS : toutes les interfaces, comme `0`) »
   - `UC36.comptes-droits` : remplacer « bilan de la mission 2 dans la fiche K (à corriger : M2R6-K-2) ; **mission 2
     proposée à la clôture** » par « bilan de la mission 2 dans la fiche K, corrigé par le complément intégré `<commit>`
     (M2R6-K-2 levée ; revue `revues/2026-09-28-moment-C-mission2r7-K.md`) ; **mission 2 close le 2026-09-28** » ; garder
     « restent K-5 (EC-44), EC-46 (identité du poste), R2-K-3 (limite), affichage des conséquences de la règle de liste
     et de la limite de l'extraction (M2R2-K-6) ».
   - Ligne du chantier K (tableau des chantiers), ajouter : « ; relance 6 intégrée `b556182` et complément de clôture
     intégré `<commit>` ; **mission 2 close le 2026-09-28** (revue `revues/2026-09-28-moment-C-mission2r7-K.md`) » ;
     état : « clos » en attendant une mission 3 (P-7 : une nouvelle mission sera un moment A), ou « actif » si la mission 3
     est lancée aussitôt — au choix de la coordination, même texte dans `docs/chantiers/README.md` (P-10).
3. **Contrats (`docs/CONTRACTS.md`)** : aucune méthode ni schéma modifié. Ligne facultative : « 2026-09-28 | Point de
   synchronisation (K) | Intégration du complément de clôture de la mission 2 de K (`<commit>`, tête `da04e70`) :
   `POS_SYNC_HOST` vide ou aux crochets mal formés (`[]`, `[ ]`, `[::1`, `::1]`) refusé avant l'écoute, avec ou sans TLS
   (« hôte vide ou crochets mal formés », sortie 2) | configuration du processus du point seulement ; aucune méthode ni
   schéma modifié »
4. **Statut (`STATUS.md`)** :
   - UC-42 : remplacer « ; **mission 2 proposée à la clôture** ; réserve mineure M2R6-K-1 (`[]` sous TLS : écoute sur
     toutes les interfaces) » par « ; complément de clôture intégré `<commit>` : M2R6-K-1 levée (hôte vide ou crochets mal
     formés refusés avant l'écoute, avec ou sans TLS) ; **mission 2 close le 2026-09-28** » ; statut de l'UC inchangé
     (« en conception » : aucune donnée synchronisée).
   - UC-36 : remplacer « **Mission 2, relances 1 à 6 intégrées** (`b556182`, **proposée à la clôture**) » par « **Mission
     2 close le 2026-09-28** (relances 1 à 6 intégrées `b556182`, complément `<commit>`) » ; limites inchangées.
   - `ECARTS.md` : rien à changer (EC-03, EC-44, EC-46 exacts).
5. **Livraison** : consigner la clôture dans `LIVRAISONS.md` et la livrer à K avec preuve (P-10), avec les suites
   facultatives M2R7-K-1 et M2R7-K-2 (mission 3 ou note de la coordination annoncée au journal de la fiche, P-6).

### Avis final de clôture de la mission 2 de K

**Avis : clôture favorable, sans condition bloquante.** Toutes les demandes des revues de la mission 2 (M2 à M2R6) sont
faites, intégrées ou décidées ; la dernière réserve de code (M2R6-K-1) est levée et prouvée sur le point réellement lancé
avec un certificat réel ; le bilan est exact sur les cinq textes demandés ; `npm run verify` est vert sur le produit
assemblé (fusion à blanc en avance rapide) ; aucun chevauchement ; aucune migration ni dépendance nouvelle. Seule
condition : intégrer `da04e70` (vérification sur la fusion réelle si l'assemblage a avancé).

Ce qui reste ouvert après la clôture, et à qui :

| Point | Nature | À qui |
|---|---|---|
| M2R7-K-1 : `[0]` sous TLS écoute sur toutes les interfaces (crochets retirés autour d'un contenu qui n'est pas une adresse IPv6) | information ; correction facultative d'une ligne | K (mission 3), si la coordination le décide |
| M2R7-K-2 : « retiré » (M2R2-K-4) et limite macOS de R2-K-3 affaiblie | information, documentation | K (mission 3) ou coordination (note annoncée, P-6) |
| EC-44 : écritures des services au nom d'un connecteur, d'un import, d'une extension ou d'un assistant contrôlées objet par objet (K-5) | écart ouvert, limite écrite | coordination (crochet de session), puis K |
| EC-46 : identité du poste, données propres au poste ; accord d'extension propre à un poste (aujourd'hui : accords valables pour tout l'espace) | écart ouvert ; proposition de K dans l'ADR-0012 | coordination (décision ; proposition : K) ; N pour les accords propres au poste |
| Affichage à l'écran des conséquences de la règle de liste (M2R2-K-6) et de la limite de l'extraction (`access.denied`, « Membres et rôles ») | information, non fait | K |
| R2-K-3 : formes de chemin sous Windows (`\\localhost\C$\…`, lecteur substitué), casse sous macOS | limite écrite d'UC-36 | K ; vérification Windows et macOS par la coordination |
| Hors lot : C3 (capture et réplication), C4 (ADR-0013 proposée), C5 (fichiers), promotion (après C5), C6, C7, chiffrement de la copie locale (ADR-0014 proposée) | mission 3 et suivantes | coordination (moment A d'une mission 3) ; propriétaire pour l'ADR-0014 si la confidentialité devient une exigence |
| Entrée de lancement empaquetée du point (`build.mjs`, `package.json`) | hors lot, fichiers de la coordination | coordination |
| Non vérifié : Windows, macOS, IPv6 réel, résolveur réel hostile | limites de vérification | coordination (poste Windows, `VERIFICATION_WINDOWS.md`) |
| M2R7-K-3 (mutations sans portée) ; M2R5-K-3 (clause `localhost` redondante) | information | aucune action |

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
