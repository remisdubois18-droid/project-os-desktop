# Revue indépendante — chantier M, relance 3 de la mission 2

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md` (règles P-1 à P-10).
  Revue en lecture seule : rien de modifié, commité ni poussé dans le dépôt principal ni sur une branche distante.
  Copies de travail temporaires détachées (`scratchpad/revue-m-m2r3*`), supprimées à la fin. Aucun modèle d'IA ni
  service externe.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`, **tête revue `99d7be8`**, inchangée entre le premier et
  le dernier `git fetch`. Travail de la relance : `8061677` (code et tests) et `99d7be8` (fiche), posés directement sur
  l'assemblage `be4694a` (aucune fusion propre à M). Code propre à M : `git diff be4694a 99d7be8` = 9 fichiers,
  +290/−13.
- **Assemblage** : `be4694a` à la livraison ; **`fe12dcf`** pendant toute la revue (revue de L publiée, lecteur XLSX,
  10 fichiers, aucun commun avec M). Contrôle des chevauchements et fusion à blanc faits sur `fe12dcf`.
- **Référentiel** : demande LIV-20260928-1355-M (`docs/coordination/LIVRAISONS.md:688-697` de `fe12dcf`) ; suite de
  R-31, « Retrait puis nouvel accord pendant un envoi » (`docs/coordination/REGISTRE_DECISIONS.md:405-408` de `fe12dcf`) ; revue
  précédente `revues/2026-09-28-moment-C-mission2r2-M.md` (M2R2-M-1 à M2R2-M-9, essais E17 à E26) ; essai V7 de la
  revue de K (`revues/essais-2026-09-28-mission2r1-K.test.ts.txt:287`) ; compte rendu de M
  (`docs/chantiers/M-fournisseurs.md:685-723` de `99d7be8`).

## Verdict

**Intégrable avec réserves écrites.**

Les quatre corrections demandées et la règle commune « ce poste » sont faites. Chacune est prouvée par la lecture du
code et par l'exécution :
- un retrait (ou un refus) enregistré pendant un envoi rend le résultat non conservé, même si l'accord est redonné
  avant la réception ; l'ordre est celui de l'enregistrement ; le nouvel accord vaut pour la suite (M2R2-M-2) ;
- une transcription supprimée par la conservation arrête l'extraction ; rien n'est conservé (M2R2-M-3) ;
- une erreur de la dernière relecture est tracée ; rien n'est conservé (M2R2-M-4) ;
- la fiche compte 16 méthodes `recordings.*` plus `providers.transcribe` (M2R2-M-1) ;
- `*.localhost` n'est plus « ce poste » ; aucune clé ni aucun jeton ne part en http sans accord (M2R1-K-2).

Les essais E1 à E26 sont rejoués et conformes au comportement décidé. Les 19 mutations font toutes échouer au moins un
essai ; 18 font échouer au moins un test de M. Chaque correction demandée a un test de M qui échoue sans elle.
`recordings.0001_init` est inchangée ; aucune migration nouvelle. Aucun chevauchement. `npm run verify` passe sur M et
sur la fusion avec `fe12dcf` ; `npm run check` passe sur la fusion avec K ; les tests de K passent.

**Réserves (non bloquantes)** :
1. **M2R3-M-1 (mineur, latent)** : `recordings.sendAllowed` accepte un repère `consentId` inconnu ou d'une autre
   réunion, et répond alors « permis » après un retrait puis un nouvel accord.
2. **M2R3-M-2 (mineur, antérieur à la relance 3)** : la trace d'un envoi arrêté inscrit la taille prévue comme
   « envoyée » (48 394 caractères pour 0, ou pour 20 567 réellement envoyés).
3. **M2R3-M-3 (mineur, tests)** : aucun test de M ne couvre « refus puis nouvel accord » pendant un envoi (mutation NG
   survivante chez M, détectée par la revue).
4. **M2R3-M-4 (à décider)** : un audio supprimé par la conservation pendant sa transcription donne une transcription
   conservée.

Informations : M2R3-M-5 à M2R3-M-7.

**Verdict du contrôle des chevauchements (P-3)** : « aucun chevauchement trouvé ».

## Points demandés

| N° | Point | Résultat | Preuve |
|---|---|---|---|
| 1 | M2R2-M-2 : retrait pendant un envoi, résultat non conservé même après un nouvel accord ; ordre d'enregistrement ; nouvel accord pour la suite | **Conforme** (voir M2R3-M-1, M2R3-M-3) | `recordings/service.ts:331-339` (`withdrawnSince`, `rowid`), `:342-348` (`sendAllowed`), `:579` (réception), `:626-627` (remise du jeton), `:670` et `:676` (repère de départ de l'extraction) ; E26 de M (`recordings.test.ts:468`) ; E26 et E27a à E27i de la revue ; mutations NA, NB, NC, NH, NI |
| 2 | M2R2-M-3 : transcription supprimée pendant une extraction | **Conforme** (voir M2R3-M-4, M2R3-M-5) | `recordings/service.ts:345-347` ; E21 de M (`:530`) ; E21, E29a, E29b de la revue ; mutation ND |
| 3 | M2R2-M-4 : dernière relecture dans le bloc tracé | **Conforme** (voir M2R3-M-2) | `providers/service.ts:738-743` ; E24 de M (`:552`) ; E24, E30a à E30c de la revue ; mutation NE |
| 4 | M2R2-M-1 : fiche corrigée | **Conforme** | fiche `:234-247` : 16 méthodes `recordings.*`, toutes présentes au contrat (`recordings.ts`), aucune en trop, plus `providers.transcribe` ; `sendAllowed` « lecture, portée projet, cible par `transcriptId` » |
| 5 | Règle commune `isLoopbackHost` | **Conforme** (voir M2R3-M-6) | `endpoint.ts:24-27` ; test unitaire de M et `providers-loopback.test.ts` (V7 adapté) ; E31, E32 de la revue ; mutation NF ; tests de K réussis sur la fusion |
| 6 | `recordings.0001_init` inchangée ; migration nouvelle | **Conforme** | empreinte `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5` ; aucun fichier de migration modifié par M ; 22 empreintes, dont `sync.0001_point` (K, intégrée avant la relance) ; les 21 autres identiques à la revue précédente |
| 7 | E1 à E26 rejoués ; mutations | **Conformes** | 46 essais réussis ; 19 mutations, toutes détectées (tableau « Mutations ») |
| 8 | Défauts nouveaux | 3 réserves mineures, 1 point à décider, 3 informations | M2R3-M-1 à M2R3-M-7 |

Détail du point 1 (lecture du code) :
- **Repère de départ** :
  - transcription : l'accord d'envoi, inscrit par `transcribe` juste après la relecture de l'accord d'enregistrement,
    dans le même tour ;
  - extraction : l'accord d'enregistrement en vigueur au début (`consentAtStart`, lu dans le même tour que
    `requireRecordingConsent`), transmis à `providers.run` par `recordingGuard: { transcriptId, consentId }`.
- **Contrôle** : `withdrawnSince` cherche une décision « retiré » ou « refusé » de la même réunion, enregistrée après
  le repère (`rowid`). Il est appelé :
  - à la remise du jeton : un jeton émis avant un retrait devient caduc, ce qui ferme M2R1-M-6 ;
  - avant chaque partie et avant la création des propositions (par `sendAllowed`) ;
  - à la réception de la transcription.
- **Aucune attente** entre la dernière relecture et l'écriture (`providers/service.ts:740-749` ;
  `recordings/service.ts:579-588`). Inchangé depuis la revue précédente.
- **Faux refus** : aucun. Un accord redonné sans retrait (E27g), ou un retrait dans une autre réunion (E27h), laisse
  l'envoi conservé.

## Constats

### M2R3-M-1 — Mineur (latent) : repère `consentId` non contrôlé ; inconnu ou d'une autre réunion, il donne « permis »

- **Où** : `recordings/service.ts:331-339`. La sous-requête `(SELECT rowid … WHERE id = ?)` rend `NULL` si le repère
  n'existe pas. `rowid > NULL` n'est jamais vrai : aucun retrait n'est trouvé. Le repère n'est pas non plus rapporté à
  la réunion de la transcription.
- **Preuve (essai E28)** : retrait puis nouvel accord dans la réunion, puis `recordings.sendAllowed` avec différents
  repères. Résultat : `{"depart":false,"courant":true,"inconnu":true,"autreReunionAvantRetrait":false,"autreReunionApresRetrait":true}`.
  - repère de départ réel : refusé (correct) ;
  - repère inconnu : **permis** ;
  - accord d'une autre réunion, enregistré après le retrait : **permis**.
- **Portée** : aucun chemin de M ne transmet un mauvais repère. `extractActions` passe toujours l'accord de départ ;
  la mutation NI (repère inconnu) est détectée par E26 de M. Seul un appel direct de `providers.run` avec une garde
  fabriquée y arrive. Or cet appelant peut déjà omettre la garde (M2R2-M-5, limite écrite par M). Pas de nouvelle
  faille, mais un contrôle qui s'ouvre en cas de doute.
- **Action proposée (M)** : refuser si le repère est inconnu, ou s'il n'appartient pas à la réunion de la
  transcription (« Repère de l'envoi introuvable : envoi arrêté »). Ajouter un test.

### M2R3-M-2 — Mineur (antérieur à la relance 3) : la trace d'un envoi arrêté inscrit la taille prévue comme « envoyée »

- **Où** : `providers/service.ts:706` (`sent_chars: preview.size`, taille de toutes les parties prévues). Colonne
  « Envoyé » de l'écran : `AssistantsTab.tsx:241` (« {sentChars} caractères »). L'arrêt entre les parties date de la
  relance 2 (M2R1-M-1).
- **Preuve (essai E33)** : texte en 3 parties (20 567, 20 565 et 7 262 caractères, total 48 394).
  - arrêt avant la 1re partie : 0 requête envoyée, `sentChars` = **48 394** ;
  - arrêt après la 1re partie : 1 requête envoyée (20 567), `sentChars` = **48 394**.
- **Même famille (E30b)** : une relecture en erreur avant la 2e partie donne le seul message « Refus simulé par la
  revue. », sans le nombre de parties déjà envoyées. Le message d'un arrêt par retrait, lui, le donne.
- **Portée** : trace inexacte, dans le sens prudent (elle surestime). Rien d'autre ne part.
- **Action proposée (M)** : inscrire la taille réellement envoyée (somme des parties envoyées), ou la libeller
  « prévue » ; ajouter le nombre de parties envoyées au message d'une relecture en erreur.

### M2R3-M-3 — Mineur (tests) : « refus puis nouvel accord » pendant un envoi n'a pas de test de M

- **Où** : `withdrawnSince` retient toute décision autre que « accordé » (`decision <> 'granted'`), ce qui est juste.
  Aucun test de M ne vérifie un **refus** suivi d'un nouvel accord.
- **Preuve** :
  - mutation NG (`decision = 'withdrawn'`) : **aucun test de M n'échoue** ; seul E27e de la revue échoue ;
  - E27e sur `99d7be8` : transcription non conservée, extraction arrêtée, message « … a été refusé (2026-10-01 09:01,
    Relecteur) pendant l'envoi … ».
- **Remarque** : la mutation NH (ordre par l'heure du poste) est détectée par un test de M (M2R1-M-6 fermé), mais
  seulement parce que les décisions y portent la même heure. Aucun test de M ne fait reculer l'horloge pendant un
  envoi ; E27f de la revue le fait (retrait daté 08:30 pendant un envoi commencé à 10:00 : non conservé).
- **Action proposée (M)** : un test « refus puis nouvel accord pendant l'envoi » et un test « horloge reculée pendant
  l'envoi ».

### M2R3-M-4 — À décider (coordination) : audio supprimé par la conservation pendant sa transcription ; la transcription est conservée

- **Où** : `recordings/service.ts:579`. À la réception, seul l'accord d'enregistrement est relu. La suppression de
  l'audio (`audio_deleted_at`) ne l'est pas.
- **Preuve (essai E29c)** : conservation de l'audio appliquée pendant l'envoi. Résultat :
  `{"received":true,"transcription":"conservée","audioDeleted":"2026-10-05T09:00:00.000Z","transcripts":1}`.
- **Portée** : l'audio était déjà envoyé en entier. La transcription a sa propre durée de conservation (R-31 : deux
  réglages distincts). Mais son contenu survit à la suppression de l'audio par un envoi en cours. La décision M2R2-M-3
  vise la transcription supprimée pendant une extraction, pas ce cas.
- **Action proposée** : la coordination décide :
  - soit accepter (l'audio était parti, la transcription suit sa propre règle) et écrire la limite ;
  - soit ne pas conserver, comme pour M2R2-M-3 (relire `audio_deleted_at` à la réception, trace « non conservée »).

### M2R3-M-5 — Information : libellés « reçu après le retrait » pour une suppression ou pour un refus

- **Où** : `providers/service.ts:687` et `:744` ; `recordings/service.ts:581-582`.
- **Constat** : le texte ajouté dit « retrait » quelle que soit la cause :
  - suppression par la conservation (E21, E29a, E29b) : « La transcription a été supprimée (conservation) … Réponse
    reçue après le retrait : non conservée … » ;
  - refus (E27e) : « … a été refusé … La transcription reçue après le retrait n'a pas été conservée. » ;
  - journal `discarded` : « reçue après le retrait de l'accord d'enregistrement ».
- **Proposition** : un libellé neutre, par exemple « reçu après l'arrêt de l'envoi : non conservé ».

### M2R3-M-6 — Information : règle « ce poste », formes particulières et appelants

- **Adresses saisies (`checkEndpoint`, E31)** : l'analyseur d'URL normalise l'hôte avant la règle.
  - `127.0.0.1.`, `0x7f.0.0.1`, `2130706433`, `0177.0.0.1`, `127.1` deviennent `127.0.0.1` : « ce poste ». C'est
    exact : c'est une adresse, aucun nom n'est résolu ;
  - `LOCALHOST` devient `localhost` ; `[0:0:0:0:0:0:0:1]` devient `[::1]` : « ce poste » ;
  - `[::ffff:127.0.0.1]`, `[::127.0.0.1]`, `localhost.`, `modeles.localhost`, `localhost.localdomain`,
    `127.0.0.1.nip.io`, `0.0.0.0`, `0`, `[::]` : « hors du poste ». En http, refus sans accord (refus prudent pour
    les adresses de la boucle locale écrites autrement) ;
  - avec l'accord explicite, l'adresse est acceptée et affichée « hors du poste : … (liaison non chiffrée) ».
- **Hôte brut du serveur de synchronisation (`sync-server/server.ts:51`)** : l'hôte d'écoute n'est pas normalisé.
  `127.0.0.1.`, `0x7f.0.0.1`, `2130706433`, `::ffff:127.0.0.1`, `localhost.`, `dev.localhost` et `0.0.0.0` exigent
  TLS (refus prudent). `127.0.0.1`, `localhost`, `::1` sont acceptés. `checkBoundAddress` (K) contrôle ensuite
  l'adresse réellement liée.
- **Essai V7 adapté (E32, résolveur simulé vers `192.0.2.2`)**, sur `99d7be8` et sur la fusion avec K :
  - fournisseur `http://modeles.localhost:<port>/v1`, `MODELES.localhost`, `localhost.` : « hors du poste », essai
    refusé, activation refusée ;
  - connecteur WebDAV `http://dav.localhost:<port>/…` : création refusée (« La connexion est incomplète ou
    invalide. ») ;
  - point de synchronisation `http://point-equipe.localhost:<port>` et `http://localhost.:<port>` : refusés ;
  - **aucune requête reçue** par le serveur de l'interface réseau (`seen = []`).
- **Appelants** :
  - fournisseurs et connecteurs (M) : même fonction, testés ;
  - module `sync` intégré (`sync/service.ts:102`, `:116`, `:176`) : refus de `*.localhost` ; sur l'assemblage, le
    message invite encore à cocher une case absente de l'écran du point (M2R1-K-3, corrigé sur la branche de K) ;
  - branche de K (`285b918`, non intégrée) : `isLiteralLoopback` (`sync/service.ts:59-62`) applique la **même règle**
    que `isLoopbackHost`. Seconde implémentation, au comportement identique ; son remplacement est prévu
    (LIV-20260928-1355-K) ;
  - branche de N (`7598c63`, non intégrée) : `checkEndpoint` dans `src/core/extensions/manifest.ts:338`, avec https
    exigé en plus ; non affectée.
- **Limite** : le littéral `localhost` reste « ce poste » par décision. Sa résolution passe par le système (fichier
  des hôtes), pas par le résolveur du réseau.

### M2R3-M-7 — Information : l'ancien essai E25 de la revue M2R2 échoue sur la fusion avec K, comme attendu

- **Constat** : sur la fusion assemblage + M + K, l'essai `essais-2026-09-28-mission2r2-M-E25.test.ts.txt` échoue.
  Un compte qui a les natures lecture et écriture extrait désormais **sans** la capacité nommée
  `recordings.sendAllowed` (`{"sansSendAllowed":{"ok":true,"outcome":"proposed","proposals":2,"sent":1}}`). La
  seconde extraction demande alors une confirmation (« Des actions ont déjà été extraites … »).
- **Conclusion** : c'est l'effet voulu de la décision M2R2-M-1. K classe `sendAllowed` en « lecture, portée projet »
  (`src/core/access/catalog.ts:345` de `285b918`). L'essai de K `access-recordings.test.ts`, qui le remplace, réussit.
  Aucun défaut.

## Essais

Fichier : `revue-m2r3-M-essais.test.ts.txt` (46 essais, copié dans `tests/integration/zz-revue-m2r3.test.ts` d'une
copie de `99d7be8`). Journal : `revue-m2r3-M-essais.log` (46 réussis). Rejoué aussi sur la fusion assemblage + M + K :
46 réussis (`revue-m2r3-M-triple-essais.log`).

Adaptations de E1 à E26 au comportement décidé :
- E11 : l'ancien jeton est refusé (il était accepté) ;
- E20 : la garde porte `consentId` (le contrat l'exige) ;
- E21 : arrêt et rien de conservé (les parties restantes partaient) ;
- E24 : l'échec de la dernière relecture est tracé (il ne l'était pas) ;
- E26 : rien n'est conservé (tout l'était).

| Essai | Objet | Résultat |
|---|---|---|
| E1, E2, E8 | Jeton rejoué, détourné, expiré ; `consent: false` | Refusés ; jeton valable accepté une fois |
| E3, E9, E12 | Retrait (ou refus) avant l'envoi, entre l'aperçu et l'envoi | Refusés, rien envoyé |
| E4 | Retrait pendant la copie d'un import | `CONFLICT`, rien enregistré, dossier vide |
| E5 à E7 | Effacement ; nom long ; texte nommé `.mp3` | Phrase absente ; extension gardée ; refusé |
| E10 | Jeton émis, puis retrait avant la remise | Refusé, rien envoyé, accord d'envoi non utilisé |
| E11 | Ancien jeton après un nouvel accord | **Refusé** (`oldTokenAcceptedAfterRegrant: false`) : M2R1-M-6 fermé |
| E13, E13r, E19 | Retrait pendant la transcription, ou entre réception et conservation | Non conservée ; `discarded` tracé |
| E14, E17, E18, E19 bis | Retrait pendant la 1re, la 2e, la dernière partie ; avant les propositions | Arrêt ou rien conservé ; relectures avant chaque partie et à la fin |
| E15, E22 | Horloge reculée ; sauvegarde, restauration, `VACUUM` | Retrait effectif ; ordre gardé |
| E16, E23 | Frontière multipart | 1 à 23 ms (E16) ; conforme, absente ; 100 Mio en 4,4 s et 5,2 s (machine chargée) |
| E20 | `providers.run` direct sans garde | Envoyé (M2R2-M-5, limite écrite) ; avec la garde : refusé |
| E21 | Conservation pendant une extraction en 3 parties | **1 partie, arrêt, 0 proposition** ; « supprimée (conservation) … pendant l'envoi » |
| E24 | Relecture en erreur avant la partie, puis après la dernière | **Tracé dans les deux cas** (`runsRecorded: 1`), 0 proposition |
| E26 | Retrait puis nouvel accord pendant la transcription et l'extraction | **Transcription non conservée ; extraction : 1 partie, arrêt, 0 proposition** |
| E27a | Retrait puis nouvel accord **avant le début** (aperçus déjà faits) | Transcription conservée ; extraction : 3 parties, 2 propositions |
| E27b | Idem **pendant la dernière partie** | 3 parties, échec, 0 proposition, 0 extraction ; journal « échec » |
| E27c | Idem pendant la 2e partie | 2 parties, arrêt avant la 3e |
| E27d | Idem **entre la réception et la conservation** (transcription ; extraction en 1 partie) | Non conservées ; `discarded` tracé |
| E27e | **Refus** puis nouvel accord (transcription, extraction) | Non conservées (M2R3-M-3, M2R3-M-5) |
| E27f | **Horloge reculée** : retrait daté avant le début de l'envoi | Non conservées (ordre d'enregistrement) |
| E27g | Accord redonné **sans retrait** pendant l'envoi | Conservées (aucun faux refus) |
| E27h | Retrait puis accord d'une **autre réunion** pendant l'envoi | Conservées |
| E27i | Retrait puis nouvel accord **entre l'émission du jeton et la remise** | `VALIDATION` « … ne couvre que les envois suivants », 0 envoi, accord d'envoi non utilisé, échec tracé ; nouvel envoi permis |
| E28 | Repère `consentId` inconnu ou d'une autre réunion | Inconnu et « autre réunion après le retrait » : **permis** (M2R3-M-1) |
| E29a, E29b | Conservation pendant la dernière partie ; pendant une extraction en 1 partie | Échec, 0 proposition |
| E29c | Audio supprimé pendant sa transcription | Transcription **conservée** (M2R3-M-4) |
| E30a | Erreur à la dernière relecture (3 parties) | 3 parties, échec tracé (`runs` + 1), journal, 0 proposition |
| E30b | Erreur avant la 2e partie | 1 partie, échec tracé ; message sans nombre de parties (M2R3-M-2) |
| E30c | Message d'erreur contenant la clé | Clé masquée (`••••`) partout |
| E31 | Règle « ce poste » : 23 adresses, 15 hôtes bruts, serveur | Conforme (M2R3-M-6) |
| E32 | V7 adapté : fournisseur, WebDAV, point de synchronisation | Aucune requête reçue ; accord explicite affiché « hors du poste … » |
| E33 | Taille tracée d'un envoi arrêté | 48 394 inscrits pour 0 ou 20 567 envoyés (M2R3-M-2) |

## Mutations

Script : `revue-m2r3-M-mutations.py` ; sortie : `revue-m2r3-M-mutations.out`. Copie `99d7be8` détachée. Tests de M
rejoués à chaque mutation (6 fichiers, 98 tests) : `tests/integration/recordings.test.ts` (27),
`tests/unit/recordings.test.ts` (11), `tests/integration/providers.test.ts` (25),
`tests/integration/providers-simulated.test.ts` (11), `tests/unit/providers.test.ts` (23) et
`tests/integration/providers-loopback.test.ts` (1). Essais de la revue (46) comptés à part. Témoin sans mutation :
144 tests réussis (`revue-m2r3-M-mutations-temoin.log`). Le fichier est restauré après chaque mutation (`git status` :
seul le fichier d'essais ajouté).

| Mutation | Ce qui est retiré | Tests de M en échec | Essais de la revue en échec |
|---|---|---|---|
| NA | `sendAllowed` sans « retrait depuis le début » (M2R2-M-2) | **1** : E26 | 8 |
| NB | Réception de la transcription sans « retrait depuis le début » (M2R2-M-2) | **1** : E26 | 4 |
| NC | Remise du jeton sans « retrait depuis l'accord d'envoi » (M2R1-M-6) | **1** : M2R1-M-6 (fermé) | 2 |
| ND | `sendAllowed` sans contrôle de la suppression (M2R2-M-3) | **1** : E21 | 3 |
| NE | Dernière relecture hors du bloc tracé (M2R2-M-4) | **1** : E24 | 3 |
| NF | `*.localhost` de nouveau « ce poste » (M2R1-K-2) | **2** : test unitaire, `providers-loopback` | 2 (E31, E32) |
| NG | Refus ignoré (seul le retrait compte) | **0** | 1 (E27e) — M2R3-M-3 |
| NH | Ordre par l'heure du poste au lieu du `rowid` | **1** : M2R1-M-6 (fermé), par égalité des heures | 2 (E11, E27f) |
| NI | Repère de départ inconnu transmis par `extractActions` | **1** : E26 | 7 |
| MA | Relecture avant chaque partie | **4** | 16 |
| MB | Relecture après la dernière partie | **2** : E24, E13 bis | 9 |
| MC | Relecture à la réception (transcription) | **2** : E13, E26 | 6 |
| MD | Accord en vigueur non relu à la remise | **1** : E10 | 1 |
| ME | Contrôle de `recordings.transcribe` seul | **1** : E3 | 0 |
| MF | Dernière décision par l'heure | **1** : E15 | 2 |
| MG | Garde non transmise par `extractActions` | **5** | 18 |
| MH | `sendAllowed` toujours « permis » | **4** | 16 |
| MI | Frontière : variantes présentes ignorées | **1** : M2R1-M-4 | 1 |
| MJ | Frontière sans le délimiteur « z » | **1** : M2R1-M-4 | 2 |

Les quatre corrections demandées (NA à NE : M2R2-M-2, M2R1-M-6, M2R2-M-3, M2R2-M-4) et la règle `*.localhost` (NF)
font chacune échouer au moins un test de M. Les dix mutations de la revue précédente (MA à MJ, motifs adaptés) restent
détectées. Seule NG survit aux tests de M.

## Chevauchements

- **Contrôle automatique** (`node scripts/controle/check-overlaps.mjs --chantier M`, copie de `fe12dcf`) : code 0 ;
  bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ; **« aucun chevauchement trouvé »**. Refait en fin de
  revue après le déplacement de L et de N : même résultat (K : 5 commits non intégrés ; L : 16 ; M : 2 ; N : 10).
- **`--statique`** : code 0 ; 0 bloquant, 0 à examiner ; 5 informations, toutes étrangères à M (`FICHIER_PARTAGE`
  CH-08 et CH-33 : A, E, F, COORD).
- **Fichiers modifiés par M** (`git diff be4694a 99d7be8`, 9) :
  - `docs/chantiers/M-fournisseurs.md` ;
  - `src/backend/modules/providers/service.ts`, `src/backend/modules/recordings/service.ts` ;
  - `src/core/contracts/api/providers.ts`, `src/core/contracts/api/recordings.ts` ;
  - `src/core/providers/endpoint.ts` ;
  - `tests/integration/providers-loopback.test.ts` (nouveau), `tests/integration/recordings.test.ts`,
    `tests/unit/providers.test.ts`.

  Tous sont attribués à M (fiche, « Fichiers attribués », `:126-140` : `src/core/providers/**`,
  `src/backend/modules/providers/**`, `tests/integration/providers*.test.ts`, mission 2 ; registre :
  `TECH.transport-http` pour `endpoint.ts`, UC30, UC31, UC40, UC41).
- **Contrat partagé** : `endpoint.ts` appartient à M (registre, `TECH.transport-http`, « en lecture seule pour les
  autres »). La modification a été demandée par la coordination (LIV-20260928-1355-M). K, N et le serveur l'appellent
  sans la modifier.
- **Intersections** : aucun fichier commun avec K (`285b918`, 12 fichiers), L (`609ac13`, 42), N (`7598c63`, 33), ni
  avec le delta de l'assemblage `be4694a..fe12dcf` (10 fichiers).
- **Seconde implémentation signalée** : `isLiteralLoopback` sur la branche de K (M2R3-M-6). Même comportement ;
  remplacement prévu par la coordination. Pas un chevauchement à résoudre avant l'intégration de M.
- **Aucun fichier** de la coordination ni de K ; `package.json` et `package-lock.json` inchangés.

## Vérifications exécutées

| Commande | Résultat |
|---|---|
| `git fetch origin` (début et fin) ; têtes | M `99d7be8` (inchangée) ; assemblage `be4694a` à la livraison, **`fe12dcf`** pendant la revue ; K `285b918` ; L `b0fc457`, puis `a2ca932`, puis `609ac13` ; N `c23897d`, puis `7598c63` |
| `npm run verify` (copie `99d7be8`) | **code 0** ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **105 fichiers réussis, 1 ignoré (106) ; 1 132 tests réussis, 4 ignorés (1 136)** ; e2e : **59 parcours réussis, 1 ignoré** (`extensions-host.spec.ts:190`, utilisateur non root), dont `recordings.spec.ts:34` et `sync.spec.ts:12` ; 6 min 36 s |
| Fusion à blanc `fe12dcf` + `99d7be8` (`git merge-tree --write-tree`, code 0, **aucun conflit**, arbre `e615c02…` ; copie détachée, `read-tree`, aucun commit), `npm run verify` | **code 0** ; mêmes contrôles ; vitest : **105 fichiers réussis, 1 ignoré (106) ; 1 133 tests réussis, 4 ignorés (1 137)** (le test de plus vient de l'assemblage) ; e2e : **59 parcours réussis, 1 ignoré** (même parcours) ; 8 min 30 s |
| Fusion à blanc `fe12dcf` + M + K `285b918` (fusion à trois voies d'arbres sur la base `be4694a`, arbre `88bf171…`, aucun fichier non fusionné ; 21 fichiers : 9 de M, 12 de K), `npm run check` | **code 0** ; typage, frontières, chevauchements (« aucun chevauchement trouvé ») ; vitest : **108 fichiers réussis, 1 ignoré (109) ; 1 141 tests réussis, 4 ignorés (1 145)** ; 2 min 45 s |
| Tests de K sur cette fusion (`sync.test.ts` 3, `sync-point.test.ts` 4, `access-recordings.test.ts` 1, `access-precisions-m.test.ts` 3, `access-review-m2r1.test.ts` 2, `access.test.ts` 16) | **29 réussis** |
| `git merge-tree --write-tree 99d7be8` avec L `609ac13`, N `7598c63`, K `285b918` | code 0 pour les trois ; aucun conflit |
| `node scripts/controle/check-overlaps.mjs --chantier M` et `--statique` (copie `fe12dcf`) | code 0 ; « aucun chevauchement trouvé » |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (copie `99d7be8`) | **1 fichier, 24 tests réussis** ; `recordings.0001_init` = `8604fe8c…4d97b5` ; aucune migration de M ajoutée ni modifiée |
| Essais de la revue (`--reporter=verbose`), copie `99d7be8` | **46 réussis** |
| Essais de la revue sur la fusion `fe12dcf` + M + K | **46 réussis** ; ancien E25 : échec attendu (M2R3-M-7) |
| Mutations (19) | Toutes détectées ; 18 par un test de M (NG seulement par la revue) |

Journaux (`scratchpad/gen/`) :
- `revue-m2r3-M-verify.log`, `revue-m2r3-M-fusion-verify.log`, `revue-m2r3-M-triple-check.log`,
  `revue-m2r3-M-triple-essais.log` ;
- `revue-m2r3-M-overlaps.log`, `revue-m2r3-M-overlaps-fin.log`, `revue-m2r3-M-overlaps-statique.log`,
  `revue-m2r3-M-mt.txt`, `revue-m2r3-M-fichiers.txt` ;
- `revue-m2r3-M-frozen.log`, `revue-m2r3-M-fp.json` ;
- `revue-m2r3-M-essais.test.ts.txt`, `revue-m2r3-M-essais.log` ;
- `revue-m2r3-M-mutations.py`, `revue-m2r3-M-mutations.out`, `revue-m2r3-M-mutations-temoin.log`.

## Non vérifié

- **Réel** : service de transcription réel, coffre réel (`safeStorage`), Windows. L'envoi depuis l'écran n'est pas
  couvert par un parcours e2e (pas de coffre en e2e).
- **Résolveur** : le réseau est simulé par le remplacement de `dns.lookup` dans le processus de test (même méthode
  que V7). Le comportement d'un résolveur réel hostile et du fichier des hôtes sous Windows n'est pas essayé.
- **Simulations** : E24, E30 simulent l'échec de l'appel imbriqué par un crochet de test ; E27d et E33 placent le
  retrait par un crochet, au moment le plus tardif possible.
- **Fusions** : e2e non exécutés sur la fusion avec K (`npm run check` seulement) ; L et N seulement par
  `git merge-tree` (aucun fichier commun).
- **`npm run licenses`** : non relancé ; `package.json` et `package-lock.json` sont identiques à l'assemblage.
- **Durées** : machine partagée avec d'autres revues (charge de 2 à 6). Valeurs indicatives.

## Demandes au coordinateur

1. **Intégration** : possible en l'état du point de vue des chevauchements et des vérifications (tête `99d7be8`). Au
   passage :
   - aucune migration à figer en plus (`recordings.0001_init` inchangée) ;
   - registre : `TECH.transport-http` peut citer la règle « ce poste » (littéraux seulement) et le test
     `tests/integration/providers-loopback.test.ts` ;
   - réserves M2R2-M-1 à M2R2-M-4 à passer à « résolu » après l'intégration vérifiée.
2. **Corrections courtes, dans les fichiers de M** (relance suivante ou à la suite, non bloquantes) :
   - M2R3-M-1 : refuser un repère inconnu ou d'une autre réunion, avec un test ;
   - M2R3-M-2 : taille réellement envoyée dans la trace, et nombre de parties dans le message d'une relecture en
     erreur ;
   - M2R3-M-3 : tests « refus puis nouvel accord » et « horloge reculée pendant l'envoi » ;
   - M2R3-M-5 : libellé neutre de la non-conservation.
3. **Décision** : M2R3-M-4 (audio supprimé pendant sa transcription) : accepter et écrire la limite, ou ne pas
   conserver.
4. **K (P-9)** : rappeler le remplacement de `isLiteralLoopback` par `isLoopbackHost` après l'intégration de M (même
   règle) ; l'ancien essai E25 de la revue M2R2 n'est plus à rejouer (remplacé par `access-recordings.test.ts`).
