# Revue indépendante — chantier M, mission 2

- **Moment** : C (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md` (P-1 à P-10), lecture seule.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`, **tête `27bc3ff`** (dernière tête après `git fetch` du
  2026-09-28). Travail propre à M depuis `3ccf5bb` : `89f7a0d`, `15f716f`, `e8d3201`, `07f603d`, `55f52b6`, fusion
  `70b0a78` (base `2295ec4`, documentation seule), `0078734`, `27bc3ff`. Différence propre à M : `git diff 2295ec4 27bc3ff`
  = **29 fichiers**, 2 745 insertions, 83 suppressions.
- **Assemblage au moment de la revue** : `origin/claude/cool-curie-c6snmd` **`affc8ba`** (= `2295ec4` + une revue de L,
  documentation seule).
- **Référentiel** : mission 2 de la fiche M ; décisions D2-1, D2-2, D2-6, D2-7, D2-10
  (`revue-2026-09-28-moment-A-missions2-KLMN.md`) ; R-31 (`REGISTRE_DECISIONS.md`) ; LIV-20260928-1145-M (point 0) ;
  demande M-5.

## Verdict

**À corriger avant intégration.**

Aucun chemin n'envoie un audio ou une transcription sans accord : les essais sur le jeton (rejeu, autre
enregistrement, autre réunion, autre moteur, expiration) sont tous refusés (démontré). Aucun chevauchement : fichiers
tous attribués à M, contrôle automatique sans constat, fusions à blanc propres. Il reste à corriger : une
transcription « effacée » par la conservation reste lisible dans le fichier de la base (M2-M-1, démontré) ; un
retrait de l'accord pendant la copie d'un import n'empêche pas l'enregistrement (M2-M-2, démontré) ; deux types de
transcription redéclarés hors de `catalog.ts` (M2-M-3, D2-7) ; la demande M-5 est incomplète pour le mode équipe
(M2-M-4). Réunie à la branche de K, la branche de M fait échouer un test de K, car `providers.transcribe` n'est pas
précisé (démontré ; aucun conflit textuel). De plus, selon D2-10, l'intégration attend la précision de K, et K la reporte après l'intégration de M :
c'est une dépendance circulaire que la coordination doit trancher (demande 1).

## Bloquant

Aucun.

## À corriger

### M2-M-1 — Transcription « supprimée » par la conservation : le texte reste lisible dans `workspace.sqlite` (démontré)

- **Où** : `src/backend/modules/recordings/service.ts:228` (`UPDATE recording_transcripts SET text = '', segments = '[]'`) ;
  la base n'active pas `secure_delete` (`src/backend/db/sqlite.ts:51` : seul `journal_mode = DELETE`) ; le rappel affiché
  dit « Appliquer une règle de conservation supprime les éléments de l’espace » (`src/core/recordings/retention.ts:37`).
- **Preuve (essai E5)** : transcription, règle « transcriptions » de 1 jour, horloge à +4 jours, aperçu, puis
  application. `recordings.transcript` rend alors `text: ''`. Après `workspace.close`, on cherche la phrase transcrite
  (« Alice enverra le compte rendu avant le 5 octobre ») dans tous les fichiers de l'espace, hors `files/recordings`.
  Résultat : `{"hits":["workspace.sqlite"],"live":[],"pragma":{"secure_delete":0}}`. Aucune ligne vivante d'aucune table
  ne la contient, mais les octets restent dans les pages libérées du fichier. Une sauvegarde faite **après**
  l'application ne la contient pas (`VACUUM INTO` : `{"inBackup":[]}`).
- **Portée** : R-31 (conservation appliquée). Ce qui est effacé reste lisible dans l'espace (et donc dans une copie
  du dossier) tant que les pages ne sont pas réutilisées ou réorganisées.
- **Action proposée** : M ne peut pas modifier `src/backend/db/**` (coordination). (a) M demande à la coordination
  `PRAGMA secure_delete = ON`, ou un `VACUUM` après une application de conservation ; (b) en attendant, M écrit la
  limite dans `RECORDING_NOTES` et sur l'écran de conservation. Même remarque, plus faible, pour l'audio
  (`rmSync` : suppression ordinaire du système de fichiers, sans effacement des octets). C'est une limite à écrire.

### M2-M-2 — Retrait de l'accord pendant la copie d'un import : l'audio est quand même enregistré (démontré)

- **Où** : `src/backend/modules/recordings/service.ts:391` (accord lu **avant** la copie), `:400` (`await
  copyFileAtomic`, plusieurs tours de boucle), `:402-419` (insertion **sans** relire l'accord).
- **Preuve (essai E4)** : accord accordé, import d'un fichier de 48 Mo lancé ; dès que le fichier temporaire
  `*.project-os-tmp` apparaît, `recordings.recordConsent … withdrawn`. Le retrait se termine avant l'import
  (`withdrawnWhileCopying: true`, `recordingConsent: null`) ; l'import aboutit ensuite (`importOk: true`). Un
  enregistrement est donc créé alors que l'accord est déjà retiré.
- **Action proposée** : relire `currentRecordingConsent(meetingId)` dans la transaction d'insertion. S'il n'est plus
  en vigueur (ou n'est plus le même `consent.id`), refuser et supprimer la copie, comme dans le `catch` actuel. Ajouter
  un test.

### M2-M-3 — D2-7 : types de transcription redéclarés hors de `catalog.ts` ; `TranscriptionRequest` étendu mais inutilisé (lu)

- **Où** : `src/core/providers/catalog.ts:266-274` (`TranscriptionRequest` étendu : `recordingId`, `fileName`,
  `mimeType`, `sizeBytes`, `language`), **aucun usage** dans `src/` ni `tests/` (`grep`). Les mêmes données passent par
  `RedeemedSend` (`src/core/contracts/api/recordings.ts:243-252`, qui ajoute `audioPath` et `sha256`) puis par les
  arguments positionnels de `buildTranscriptionRequest` (`src/core/providers/transcription.ts:31-38`).
  `TranscriptDetail.segments` redéclare en ligne `{ startMs; endMs; text; speaker }`
  (`recordings.ts:217`) au lieu de `TranscriptionSegment`.
- **Portée** : D2-7 dit « étendus, jamais réécrits ailleurs ». Ce n'est pas un second moteur, mais deux déclarations
  des mêmes données, qui peuvent diverger.
- **Action proposée** : `RedeemedSend extends TranscriptionRequest` (plus `audioPath`, `sha256`) et
  `segments: TranscriptionSegment[]` ; ou retirer de `TranscriptionRequest` ce qui n'est pas utilisé. Quelques lignes.

### M2-M-4 — Demande M-5 incomplète pour le mode équipe (lu ; conséquence probable)

- **Où** : `docs/chantiers/M-fournisseurs.md`, M-5 (question exacte, section « M-5 »).
- **Constats** :
  1. `providers.transcribe` n'y figure pas, et il n'a pas non plus de précision dans la branche de K (`17d5552` précise
     les 20 méthodes `providers.*`/`connectors.*` de la demande M-2, pas celle-ci). Il reste donc à la règle par
     défaut (écriture, espace). Si K donne à `recordings.transcribe` la portée « projet » demandée, un membre du projet
     passe le premier contrôle. L'accord d'envoi est alors **tracé** (`service.ts:473-490`), puis l'appel imbriqué
     `providers.transcribe` est refusé (`FORBIDDEN`). Ce n'est pas dangereux, mais l'accord tracé n'est suivi d'aucun
     envoi.
  2. `recordings.importAudio` copie un fichier désigné par `sourcePath`. M-5 ne demande pas `sources: ['sourcePath']`,
     que K applique aux méthodes qui copient un fichier (R2-K-5 ; exemple : `meetings.addAttachment` dans
     `src/core/access/catalog.ts`). Avec une portée « projet » sans ce contrôle, un membre du projet A pourrait copier
     dans une réunion de A un fichier audio de l'espace qui appartient au projet B (pièce jointe, document), puis le
     lire ou l'envoyer.
  3. **Conflit de comportement à venir (démontré)** : sur la fusion locale assemblage + M + K, le test de K
     `tests/integration/access-precisions-m.test.ts:21-22` (« plus aucune méthode de M sous la règle par défaut »,
     20 méthodes attendues) échoue avec `expected 21 to be 20`. `providers.transcribe` est la 21e méthode, sous la règle
     par défaut. Aucun conflit textuel ; ce n'est pas une double attribution (fichiers de K d'un côté, de M de
     l'autre), mais le second des deux intégrés rendra `npm run verify` rouge tant que K n'aura pas précisé
     `providers.transcribe` dans `src/core/access/catalog.ts` et passé son compte à 21.
- **Action proposée** : M complète M-5 avec (1) une précision pour `providers.transcribe`, par exemple portée
  « projet » de l'enregistrement (cible résolue par le module `recordings` ou refus d'appel non imbriqué) et nature
  écriture, et (2) `sources: ['sourcePath']` pour `recordings.importAudio`.

## Mineurs

- **M2-M-5 — Envoi externe possible après le retrait de l'accord d'enregistrement (démontré ; point ouvert).**
  `service.ts:441-459` (`sendContext`) ne regarde pas l'accord d'enregistrement en vigueur. Essai E3 : accord, import,
  retrait, puis aperçu et envoi : la transcription est faite et le serveur simulé reçoit l'audio. R-31 n'en dit rien
  explicitement : l'accord d'envoi est distinct et donné. C'est une décision à prendre (demande 2). Proposition : refuser
  l'envoi tant que l'accord d'enregistrement de la réunion est retiré, ou afficher l'état de cet accord dans l'aperçu
  d'envoi.
- **M2-M-6 — Nom de fichier long : l'extension est perdue (démontré).** `service.ts:397` tronque le nom à
  120 caractères avec `portableFileName` ; `transcription.ts:47` envoie ce nom au moteur. Essai E6 (nom de
  144 caractères finissant par `.wav`) : nom conservé et nom envoyé sans `.wav` (`{ stored: false, sent: false }`),
  alors que `mimeType` reste `audio/wav`. Un service compatible OpenAI qui déduit le format de l'extension peut
  refuser le fichier. Proposition : tronquer la base du nom et garder l'extension.
- **M2-M-7 — Contenu non contrôlé (démontré ; information).** Un texte nommé `notes.mp3` est accepté comme
  `audio/mpeg` (essai E7) et peut être envoyé au moteur après accord. Proposition : contrôler la signature du format
  (RIFF/WAVE, ID3 ou trame MPEG, `fLaC`, `OggS`, EBML, `ftyp`) ou écrire la limite.
- **M2-M-8 — Langue relue dans un libellé (lu).** `service.ts:544` retrouve la langue dans le texte lisible des
  données envoyées (`/langue demandée \(([a-z]{2})\)/`). Si ce libellé change, la langue n'est plus envoyée, sans
  erreur. Proposition : colonne ou champ JSON dédié dans l'accord d'envoi (nouvelle migration si la table est figée).
- **M2-M-9 — Liaison des secrets WebDAV changée sans reprise (lu ; probable).** Correctif R2-M-6 :
  `connectors/service.ts:158-161`, `:309`, `:315`, `:353`, `:674`. Le champ `username` de la liaison porte désormais
  `"<auth>:<identifiant>"`. Un secret enregistré avant la mise à jour (lié à `"alice"`) sera lu contre `"basic:alice"`,
  donc « à ressaisir ». Le sens est sûr (rien n'est envoyé), mais ce n'est écrit ni dans le compte rendu ni dans les
  limites.
- **M2-M-10 — Frontière multipart déterministe (lu ; probable, faible).** `transcription.ts:24-29` calcule la
  frontière à partir d'un échantillon du contenu. Rien ne garantit qu'elle n'apparaisse pas dans l'audio (RFC 2046),
  surtout pour un fichier fabriqué exprès. Proposition : vérifier son absence dans les octets et la varier sinon, ou
  utiliser une frontière aléatoire (et garder la reproductibilité en test par injection).
- **M2-M-11 — Pas de moteur local simulé (lu).** Le point 2 de la mission demande des « moteurs **simulés** local
  et externe pour les tests ». Seul le protocole externe est simulé (serveur sur la boucle locale). Le moteur local
  est « conçu », non activable, et ce refus est testé. Écart à la lettre de la mission, absent des limites.
- **M2-M-12 — Compte rendu inexact sur les jetons.** La fiche dit : « usage unique et expiration … non testés : le
  jeton n'est jamais rendu à l'appelant, le test ne peut pas le rejouer » (`M-fournisseurs.md:565-566`). La revue les a
  testés en interceptant `app.call` (essais E1, E2). Le comportement est **correct**. Proposition : reprendre E1 et E2
  dans `tests/integration/recordings.test.ts` et corriger la phrase.

## Vérifié sans constat

**R-31**
- Rien d'enregistré sans accord : import refusé sans accord, après un refus, après un retrait (test de M, rejoué) ;
  l'accord exige une notice et `participantsInformed` ; accord, refus et retrait tracés dans l'historique
  (`recording_granted/refused/withdrawn`).
- Accord distinct à **chaque** envoi : chaque `recordings.transcribe` crée une ligne `external_send` (auteur, date,
  destination, données envoyées, empreinte de l'aperçu) et un jeton de 32 octets. Seule son empreinte SHA-256 est
  gardée ; il n'est ni journalisé (le dispatcher ne journalise pas les paramètres, `src/backend/api/dispatcher.ts:74-97`),
  ni placé dans l'historique (`data: { recordingId }`), ni rendu à l'écran. `consent: false` est refusé par le schéma
  (E8).
- Jeton (essais E1, E2, **démontré**) :
  - rejeu après un envoi réussi : refusé (`providers.transcribe` et `recordings.redeemSendConsent`), aucun envoi ;
  - jeton valable non utilisé, présenté pour un autre enregistrement de la même réunion, un enregistrement d'une autre
    réunion ou un autre moteur : refusé ;
  - 16 min après l'accord : refusé ; 14 min après : accepté **une fois**, puis refusé ;
  - le serveur simulé ne reçoit rien dans tous les cas refusés.
- Appel direct de `providers.transcribe` avec un jeton inventé : refusé (test de M). Seul un moteur de transcription
  est accepté.
- Conservation :
  - deux réglages séparés (`retention.audio`, `retention.transcript`), **aucune durée par défaut** (réglages `null`,
    champ vide à l'écran), justification obligatoire ;
  - aucun minimum légal codé (`grep` ; `RETENTION_MAX_DAYS` n'est qu'une borne de saisie) ;
  - aperçu à empreinte (`CONFLICT` si la liste change), application explicite tracée (historique `applied` et table
    `recording_retention_runs`), jamais automatique ;
  - l'écran dit que les sauvegardes déjà faites ne sont pas modifiées.
- Notice : champs rédigés par l'organisation, aucun texte juridique. Rien d'activé par défaut.

**D2-2**
- Audio sous `files/recordings/<réunion>/<id>-<nom portable>` par `copyFileAtomic` (`service.ts:400`), avec
  `maxBytes` = 500 Mo (`recordings.ts:26`), taille affichée (`settings.limits`, `RecordingsPage.tsx:379`) ; aucune
  autre copie (`grep` : ni `copyFile`, ni `writeFileSync`, ni `rename` dans `recordings`/`providers`).
- Aucune pièce jointe de réunion (`grep addAttachment` : rien).
- `project_id` enregistré à la création, lu par `meetings.get` via `ctx.app.call` (`service.ts:258-259`) ; aucune table
  d'un autre module lue. Seul le service d'objets du noyau (`s.items.get`) sert au titre et à la cible de repli.
- `resolveAccessTarget` sur `recordings`, `recording_transcripts`, `recording_consents` (`service.ts:603-629`), testé.

**D2-7**
- Types de `catalog.ts` étendus (`transcriptionProtocol`, `TranscriptionResult.text` et `model`) ; aucun second
  moteur (sous réserve de M2-M-3).
- Envoi par `providers.transcribe`, appelé par le dispatcher (`service.ts:493`), qui ne reçoit que `recordingId`,
  `configId` et le jeton. Le chemin arrive par `recordings.redeemSendConsent` (dispatcher) ; il est ensuite vérifié :
  chemin réel sous `files/recordings`, taille, SHA-256 inchangé.
- Réseau par `sendHttp` → `boundedFetch` ; adresse par `checkEndpoint` ; clé par `readBoundSecret` (`secretFor`) ;
  message d'erreur nettoyé par `scrub`.
- Moteur local « conçu », non activable, signalé (`ProvidersPage.tsx:223-226`, catalogue).
- Textes longs : contrat P5 étendu (limite 200 000, `splitForAssistant`, `mergeActions`, empreinte sur toutes les
  parties), aucune seconde logique d'extraction.

**D2-6**
- Extraction par `providers.preview` et `providers.run` (dispatcher) → `s.proposals.create`, `sourceKind: 'ai'`,
  `sourceId` = réunion (test de M) ; extraction répétée signalée (`confirmRepeat`) ; aucune écriture dans les tables ni
  par le service d'un autre module (`grep`).

**Point 0**
- `connectors.create` de genre `spreadsheet` sans `spreadsheet` (ou `calendar` sans `calendar`) →
  `VALIDATION` expliqué (`connectors/service.ts` `configOf`) ; test « R3-K (demande 4) » rejoué dans `npm run check`.

**Mode équipe**
- Décrit dans la fiche et dans `RECORDING_NOTES`.
- Toutes les méthodes `recordings.*` et `providers.transcribe` relèvent de la règle par défaut (`defaultPrecision` :
  écriture, espace), dans l'assemblage comme dans la branche de K. **Aucune méthode dangereuse n'est accessible avec
  une simple lecture.**
- Dans la proposition de M-5, les méthodes « lecture » (`settings`, `previewRetention`, `meeting`, `list`,
  `transcript`, `previewSend`, `previewExtraction`) n'envoient ni n'écrivent rien : leurs appels imbriqués sont
  `meetings.get`, `providers.get` et `providers.preview`, tous en lecture. Voir M2-M-4 pour ce qui manque.

**Migrations et dépendances**
- Migrations : `recordings.0001_init` nouvelle (le module pré-câblé avait `migrations: []`) ; aucune migration figée
  modifiée (`providers`, `connectors` absents du diff) ; `tests/unit/migrations-frozen.test.ts` vert.
- Dépendances : `package.json` et `package-lock.json` inchangés.

**Chevauchements**
- Les 29 fichiers sont attribués à M (mission 1 : `providers`, connecteurs, `tests/helpers/simulated/**` ; mission 2 :
  `recordings`, fiche).
- Aucun fichier de la coordination n'est modifié (`src/backend/util/**`, registres, `meetings`,
  `src/core/contracts/api/{index,meetings}.ts`, `src/backend/modules/registry.ts`, `src/core/access/**`, etc.).
- La fusion `70b0a78` n'ajoute aucune adaptation (diff `2295ec4..27bc3ff` limité aux 29 fichiers).
- Registre : lignes `UC30.enregistrement`, `UC31.transcription` au nom de M.
- Ordre de section 17 libre.

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `git fetch origin` ; `git rev-parse origin/claude/chantier-m-fournisseurs` | `27bc3ff1dd43fa70fcfaffc7de110b8612e6f00f` |
| `git diff --stat 2295ec4 27bc3ff` | 29 fichiers, +2 745 / −83 |
| `npm run check` (copie `27bc3ff`) | **code 0** ; typecheck, `lint:boundaries`, `lint:overlaps` (« aucun chevauchement trouvé ») ; vitest : **92 fichiers réussis, 1 ignoré (93) ; 986 tests réussis, 4 ignorés (990)** ; 78,5 s |
| `npm run verify` (copie `27bc3ff`) | **code 0** ; même `check` (92 fichiers réussis, 1 ignoré ; **986 tests réussis, 4 ignorés**) puis e2e : **56 parcours réussis** (6,1 min), dont `recordings.spec.ts` (5,2 s) |
| `npm run licenses` | **code 0** ; composants distribués inchangés (electron, react, react-dom, scheduler, zod : MIT) ; 288 outils de développement ; `package.json` et `package-lock.json` identiques à `2295ec4` |
| `npx vitest run tests/unit/migrations-frozen.test.ts` | **1 fichier réussi ; 20 tests réussis, 1 ignoré** |
| `node scripts/controle/check-overlaps.mjs --chantier M` (assemblage `affc8ba`) | code 0 ; bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ; **« aucun chevauchement trouvé »** (K : 9 commits non intégrés ; L : 24 ; M : 8 ; N : 21) |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd 27bc3ff` | code 0, arbre `e1e59e5a…`, **aucun conflit** |
| `git merge-tree --write-tree origin/claude/chantier-k-collaboration 27bc3ff` | code 0, arbre `658d3433…`, **aucun conflit** |
| Fusion locale assemblage `affc8ba` + M `27bc3ff` + K `d5b96ea` (copie détachée, rien poussé), `npm run typecheck && npx vitest run` | fusions sans conflit ; typage vert ; vitest : **1 échec** (95 fichiers réussis, 1 échoué, 1 ignoré ; 1 003 tests réussis, 1 échoué, 4 ignorés). Échec : `tests/integration/access-precisions-m.test.ts:21` (K), `expected 21 to be 20`, car `providers.transcribe` (M) relève de la règle par défaut. Voir M2-M-4 et la demande 1 |
| Essais `essais-2026-09-28-mission2-M.test.ts.txt` (8 essais) | 7 réussis ; E5 **échoue volontairement** (constat M2-M-1). E1, E2, E8 : refus attendus confirmés ; E3, E4, E6, E7 : constats confirmés |

Journaux : `scratchpad/gen/revue-m2-M-check.log`, `revue-m2-M-verify.log`, `revue-m2-M-overlaps.log`,
`revue-m2-M-essais.log`, `revue-m2-M-licenses.log`, `revue-m2-M-frozen.log`, `revue-m2-M-triple.log`.

## Non vérifié

- **Service de transcription réel** : compatibilité au-delà du serveur simulé, limites réelles de taille et de
  formats. **Coffre réel** (`safeStorage`) : aucun envoi en e2e, comme M l'écrit. **Windows**.
- **Mode équipe en fonctionnement** : aucune précision `recordings.*` n'existe encore. Les conséquences de M2-M-4
  sont déduites de la lecture du code de K (`resolveCallTarget`, `sources`), pas exécutées.
- **Réutilisation des pages SQLite** : non mesurée ; on ignore après combien d'écritures le texte de M2-M-1 disparaît de
  lui-même.
- **Écran** : lu seulement (case d'accord remise à zéro après chaque envoi, bouton désactivé sans accord). Le parcours
  e2e de M est exécuté par `npm run verify`.
- **Branches L et N** : non fusionnées à blanc avec M. Le contrôle automatique ne signale aucun recouvrement.
- **e2e sur la fusion triple** : non exécutés (seulement typage et vitest).

## Demandes au coordinateur

1. **Dépendance circulaire D2-10 et conflit de comportement K/M.** D2-10 conditionne l'intégration de M à la précision de K. Or K écrit
   (`17d5552`) : « N et recordings.* après leur intégration ». La coordination doit trancher : intégrer M avec la règle
   par défaut (sûre : écriture, espace), puis relancer K ; ou faire préciser K sur la branche de M avant intégration.
   Quoi qu'il en soit, M complète d'abord M-5 (M2-M-4). **Dans les deux ordres d'intégration**, K doit préciser
   `providers.transcribe` et porter son test `access-precisions-m.test.ts` à 21 méthodes. Sinon, l'assemblage qui
   réunit K et M échoue (démontré sur la fusion locale). À transmettre à K (P-9).
2. **R-31, envoi après retrait (M2-M-5).** Faut-il refuser un envoi externe quand l'accord d'enregistrement de la
   réunion est retiré ? Décision au propriétaire ou à la coordination ; R-31 est muette.
3. **Effacement réel (M2-M-1).** `PRAGMA secure_delete = ON` (ou `VACUUM` après une application de conservation) dans
   `src/backend/db/**`, fichiers de la coordination, sur demande de M. À défaut, limite écrite à l'écran.
4. **À l'intégration** : M-5 points 1, 3 et 4 (figer `recordings.0001_init`, libellés du journal, `STATUS.md`,
   `FOURNISSEURS.md`), après les corrections M2-M-1 (limite ou demande), M2-M-2, M2-M-3 et M2-M-4.
