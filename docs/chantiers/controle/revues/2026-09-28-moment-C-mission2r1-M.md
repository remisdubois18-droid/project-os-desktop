# Revue indépendante — chantier M, relance 1 de la mission 2

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md`. Revue en lecture seule :
  rien de modifié, commité ni poussé dans le dépôt principal. Les copies de travail temporaires sont supprimées à la fin.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`, **tête finale revue `1072359`**. La revue a commencé sur
  `f541723`. `git diff f541723 1072359` ne touche que `docs/chantiers/M-fournisseurs.md` (+5/−1 : résultats de
  vérification). Tête revue précédemment : `27bc3ff`. Travail de la relance : fusion `4cf3896` (coordination `a3da923`),
  puis `95cbd1d` (code et tests), `f541723` et `1072359` (fiche). Code propre à M depuis `27bc3ff` :
  `git diff 4cf3896 1072359` = 11 fichiers, +445/−40.
- **Assemblage** : `origin/claude/cool-curie-c6snmd` est passé de `a3da923` à **`bf6d8f6`** pendant la revue
  (intégration de L : `04c80c2`, `bf6d8f6`). Contrôle et fusions à blanc refaits sur `bf6d8f6`.
- **Référentiel** : revue précédente `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2-M.md` (M2-M-1 à
  M2-M-12) ; demande LIV-20260928-1245-M (reçue dans la fiche, section « Relance 1 de la mission 2 ») ; suite de R-31
  (`REGISTRE_DECISIONS.md`, a3da923) ; REP-20260928-1240-M-5 ; D2-10 révisée.

## Verdict

**À corriger avant intégration.**

Les douze points de la revue précédente sont traités. Sur dix mutations, huit font échouer un test de M. Les deux
autres portent sur les contrôles de M2-M-5 (M2R1-M-3) :
- contrôle retiré à la remise du jeton : seul l'essai E10 de la revue le détecte ;
- contrôle retiré dans `transcribe` seul : aucun test ne le détecte, et l'envoi reste refusé à la remise.

E1 à E8 rejoués : tous conformes. Aucun chevauchement : les 30 fichiers modifiés sont attribués à M, le contrôle automatique ne signale rien (sur `a3da923` et sur `bf6d8f6`), les fusions
à blanc sont propres, et `npm run verify` passe sur M comme sur la fusion assemblage `bf6d8f6` + M. Sur la fusion
assemblage + M + K, le test de K `access-precisions-m.test.ts` réussit.

Il reste un défaut démontré : un **retrait de l'accord d'enregistrement pendant une extraction en plusieurs parties
n'arrête pas l'envoi des parties suivantes** (M2R1-M-1). C'est contraire à la décision M2-M-5 (« aucun envoi externe
tant que l'accord d'enregistrement est retiré »). Autres constats, mineurs ou à trancher :
- une transcription reçue après un retrait est enregistrée (M2R1-M-2, décision à prendre) ;
- le contrôle fait à la remise du jeton n'a pas de test propre à M (M2R1-M-3) ;
- la nouvelle frontière multipart a un coût quadratique sur un fichier fabriqué pour la contenir (M2R1-M-4) ;
- un retrait daté avant l'accord (horloge qui recule) reste sans effet (M2R1-M-5).

## Constats

### M2R1-M-1 — À corriger : retrait pendant une extraction en plusieurs parties, les parties suivantes partent quand même (démontré)

- **Où** :
  - `src/backend/modules/recordings/service.ts:623` : `requireRecordingConsent` n'est appelé **qu'une fois**, avant
    l'envoi ;
  - `:629` : `await this.call('providers.run', …)` ;
  - `src/backend/modules/providers/service.ts:676-677` : la boucle `for (const request of prepared.requests) { await
    sendHttp(…) }` ne refait aucun contrôle entre deux parties ;
  - `recordings/service.ts:631-645` : les propositions et l'extraction sont ensuite enregistrées sans relire l'accord.
- **Preuve (essai E14)** : transcription de plus de 40 000 caractères, donc 3 parties. Le serveur simulé est ralenti
  (`delay`, 300 ms). On retire l'accord dès l'arrivée de la première requête.
  Résultat : `{"parts":3,"sentAtWithdrawal":1,"sentTotal":3,"sentAfterWithdrawal":2,"ok":true,"proposals":2}`.
  Deux parties du texte de la transcription partent **après** le retrait, et deux propositions sont créées.
- **Portée** : suite de R-31 (décision de la coordination, M2-M-5) : « tant que l'accord d'enregistrement d'une réunion
  est retiré, aucun envoi externe de son audio ou de sa transcription n'est possible ». Une transcription longue compte
  jusqu'à 10 parties (200 000 / 20 000 caractères). Chaque partie peut attendre jusqu'au délai du moteur : la fenêtre
  se compte en minutes.
- **Action proposée** (fichiers de M) :
  - avant **chaque** partie, relire l'état de l'accord d'enregistrement. Par exemple, `providers.run` reçoit de
    `recordings.extractActions` une garde appelée par le dispatcher entre deux parties (`recordings.*`, le module
    `providers` ne lisant pas les tables de `recordings`) ;
  - s'arrêter dès que l'accord n'est plus en vigueur, tracer l'arrêt et ne créer aucune proposition ;
  - reprendre E14 comme test.
  
  À défaut, la coordination accepte explicitement la limite, qui est alors écrite dans `RECORDING_NOTES` et dans la fiche.

### M2R1-M-2 — Mineur, décision à prendre : retrait pendant l'envoi d'une transcription, la transcription est enregistrée après le retrait (démontré)

- **Où** : `recordings/service.ts:535` (`await this.call('providers.transcribe', …)`), puis `:541-566` : insertion dans
  `recording_transcripts` **sans relire** l'accord d'enregistrement. Même situation pour les propositions de l'extraction
  (`:631-645`).
- **Preuve (essai E13)** : serveur ralenti ; l'envoi part, puis l'accord est retiré pendant que la réponse est attendue.
  Résultat : `{"ok":true,"transcriptsStored":1,"createdAt":"2026-10-01T09:01:00.000Z","withdrawnAt":["2026-10-01T09:01:00.000Z"]}`.
  L'envoi, déjà parti, ne peut pas être rappelé : ce n'est pas en cause. En revanche, une **nouvelle** donnée issue de
  l'enregistrement est créée après le retrait.
- **Portée** : R-31 (« rien d'enregistré sans accord ») et la décision M2-M-5 ne tranchent pas ce cas. Le retrait
  garde l'audio déjà importé (« sa suppression suit la règle de conservation », `service.ts:402`). Garder le résultat
  serait donc cohérent, mais ce choix n'est écrit nulle part.
- **Action proposée** : décision de la coordination (demande 2). Soit on relit l'accord avant d'enregistrer (comme pour
  M2-M-2) : on ne garde rien et on trace « résultat reçu après le retrait : non conservé » ; soit on garde le résultat
  et on écrit la limite.

### M2R1-M-3 — Mineur : le contrôle fait à la remise du jeton (jeton émis avant le retrait) n'est couvert par aucun test de M (démontré par mutation)

- **Où** : `recordings/service.ts:581` (`requireRecordingConsent` dans `redeemSendConsent`).
- **Preuve** : mutation M4 (cette ligne retirée) : les 44 tests ciblés passent, sauf l'essai **E10** de la revue.
  E10 : le jeton est émis et tracé, puis l'accord d'enregistrement est retiré avant la remise de l'audio. Le refus
  arrive bien (`VALIDATION` « … est retiré »), rien n'est envoyé, l'accord d'envoi reste « non utilisé ». Le
  comportement est **correct** ; il n'est simplement pas protégé par un test de M. De même, la mutation M3 (contrôle
  retiré de `recordings.transcribe` seul, `:508`) ne fait échouer aucun test. L'envoi reste refusé par la remise, mais
  un accord d'envoi est alors tracé pour rien.
- **Action proposée** : reprendre E10 dans `tests/integration/recordings.test.ts`. Dans E3, vérifier aussi qu'aucun
  accord `external_send` n'est tracé après le refus.

### M2R1-M-4 — Mineur : frontière multipart, coût quadratique sur un audio fabriqué pour contenir les frontières candidates (démontré)

- **Où** : `src/core/providers/transcription.ts:38-45` (`for (let n = 0; ; n++)` : chaque tour parcourt tout l'audio,
  sans borne). Correction de M2-M-10.
- **Preuve (essai E16, `revue-m2r1-M-essai-E16.test.ts.txt`)** : audio WAV de 4 Mo. Les frontières candidates `x0` à
  `xN` sont placées hors des octets échantillonnés par l'empreinte, qui ne change donc pas. Temps de `boundaryFor` :
  0 → 2 ms ; 1 000 → 118 ms ; 2 000 → 304 ms ; 4 000 → 1 273 ms ; 8 000 → 4 988 ms (×4 à chaque doublement).
  Extrapolation (non mesurée) : un fichier de 4 Mo peut contenir environ 100 000 candidates, soit une dizaine de
  minutes ; un fichier de 100 Mo (limite d'envoi), bien davantage. Le backend tourne dans le processus principal
  (`src/main/main.ts:150`) : l'application se fige.
- **Portée** : il faut qu'une personne importe un fichier fabriqué, puis demande sa transcription vers un moteur
  activé. Déni de service local, sans perte de données.
- **Action proposée** : borner le nombre d'essais (par exemple 16), puis refuser explicitement ; ou utiliser une
  frontière aléatoire, injectable dans les tests pour qu'ils restent reproductibles.

### M2R1-M-5 — Mineur : décisions d'accord ordonnées par l'horloge, un retrait daté avant l'accord reste sans effet (démontré)

- **Où** : `recordings/service.ts:291` et `:297` (`ORDER BY at DESC, rowid DESC`), et `:386-400`. Le retrait est
  accepté (un accord est en vigueur), puis inséré avec `at = now()`.
- **Preuve (essai E15)** : accord donné à 09:00, puis l'horloge du poste recule de 2 minutes (réglage manuel, correction
  de l'heure) et on retire l'accord. Résultat :
  `{"recordingConsentAfterWithdrawal":"granted","importOkAfterWithdrawal":true}`. L'historique dit « retiré », mais
  l'accord reste en vigueur et un import est accepté.
- **Portée** : R-31, retrait effectif. Le cas est rare sur un seul poste. En mode équipe avec synchronisation (K,
  horodatage logique hybride), l'ordre des décisions devra suivre le modèle de K.
- **Action proposée** : ordonner les décisions par ordre d'insertion (`rowid`), ou refuser ou relever un `at` antérieur
  à la dernière décision ; ajouter un test. Aucune modification du schéma n'est nécessaire. Ce défaut existait déjà à
  `27bc3ff` : la revue précédente ne l'avait pas relevé.

### M2R1-M-6 — Information : un jeton émis avant un retrait redevient utilisable après un nouvel accord, dans les 15 minutes (démontré)

- **Preuve (essai E11)** : jeton émis (panne simulée avant la remise), retrait, nouvel accord à +5 min, puis le jeton
  est présenté directement : `{"oldTokenAcceptedAfterRegrant":true,"uploads":1}`.
- **Portée** : non exploitable en l'état. Le jeton n'est jamais rendu à l'appelant ; seule son empreinte est gardée ;
  l'essai l'intercepte dans le test. L'accord d'envoi avait été donné pour cet enregistrement et ce moteur, et l'accord
  d'enregistrement est de nouveau en vigueur.
- **Proposition (facultative, défense en profondeur)** : faire expirer au retrait les accords d'envoi non utilisés de
  la réunion.

### M2R1-M-7 — Information : compte rendu de la fiche

- `docs/chantiers/M-fournisseurs.md:634-636` : « `check-overlaps` … "Verdict : vérification incomplète" (A à H et
  CTRL : aucune base commune) ». Lancé depuis l'assemblage (`a3da923`, puis `bf6d8f6`), le même contrôle donne
  « aucun chevauchement trouvé » (code 0). L'écart vient sans doute d'une copie partielle de l'historique dans la
  session de M ; ce n'est pas un défaut du code.
- `:241-242` (M-5) : « K compte alors 21 méthodes de M sous précision ». Ce point est obsolète : le test de K
  (`2d1838c`) ne compte plus de total (« aucun total : une méthode ajoutée ne fait rien échouer »).

## Vérifié sans constat

**Points de la demande LIV-20260928-1245-M**

- **M2-M-1** :
  - test « E5 » de M (`tests/integration/recordings.test.ts:423`) : après fermeture, la phrase n'est dans aucun
    fichier de l'espace hors `files/recordings`. Il ne reste que `project-os-workspace.json` et `workspace.sqlite` ;
    aucun journal ne subsiste ;
  - le test **échoue sans** `secure_delete` (mutation M2 : E5 de M, E5 de la revue et le test unitaire de la
    coordination échouent) ;
  - limite de l'audio écrite dans `RECORDING_NOTES` (`src/core/recordings/retention.ts:37`) et sur l'écran de
    conservation (`RecordingsPage.tsx:124-129`).
- **M2-M-2** : l'accord est relu dans la transaction, avec le même `consent.id` (`service.ts:437-440`) ; en cas de
  changement, `CONFLICT` et `rmSync` de la copie (`:459`). E4 de M et de la revue : retrait pendant la copie
  (`withdrawnWhileCopying: true`), `CONFLICT`, rien enregistré, dossier vide. Le test **échoue sans** la relecture
  (mutation M1).
- **M2-M-3** : `RedeemedSend extends TranscriptionRequest` (`src/core/contracts/api/recordings.ts:258`),
  `segments: TranscriptionSegment[]` (`:230`), `buildTranscriptionRequest(…, req: Pick<TranscriptionRequest, …>)`
  (`transcription.ts:52`). Recherche (`grep`) : aucune autre déclaration de ces données hors de `catalog.ts`.
  `TranscriptionRequest` est désormais utilisé.
- **M2-M-4** : M-5 complétée (fiche, `:234-243`), avec `providers.transcribe`, `recordings.importAudio`
  (`sources: ['sourcePath']`) et `recordings.redeemSendConsent`. Voir la demande 3 pour les ambiguïtés restantes.
- **M2-M-5** : contrôles dans `recordings.transcribe` (`:508`, avant l'émission du jeton), `redeemSendConsent`
  (`:581`) et `extractActions` (`:623`). « Refusé ensuite » est traité comme « retiré » (E12). L'état de l'accord
  figure dans les deux aperçus (`recordingConsent`) et les boutons sont désactivés (`RecordingsPage.tsx:230`, `:311`).
  Essais : E3 (retrait, puis aperçu et envoi) et E9 (retrait **entre** l'aperçu et l'envoi, transcription et
  extraction) sont refusés sans aucune requête ; E10 (jeton émis puis retrait avant la remise) est refusé, rien
  n'est envoyé. Mutations M5 et M6 détectées par E3 de M. Restent les constats M2R1-M-1 à M2R1-M-3.
- **M2-M-6** : `audioStoredName` (`src/core/recordings/audio.ts:40-43`). E6 : nom conservé et nom envoyé finissent
  par `.wav`. Mutation M8 (ancien nommage) détectée.
- **M2-M-7** : signature lue avant la copie (`service.ts:417-429`). E7 : texte nommé `.mp3` refusé, rien copié.
  Mutation M9 détectée. Limite écrite : seule la signature est contrôlée.
- **M2-M-8** : colonne `recording_consents.language`, lue à la remise (`service.ts:587`). Mutation M10 (langue perdue)
  détectée par le test `:229` (`language: 'fr'` reçu par le serveur).
- **M2-M-9** et **M2-M-11** : limites écrites dans la fiche.
- **M2-M-10** : la frontière varie tant qu'elle apparaît dans l'audio ; test unitaire ; mutation M7 détectée. Voir
  aussi M2R1-M-4.
- **M2-M-12** : E1 et E2 repris dans les tests de M (`:276`, `:289`) ; phrase de la fiche corrigée. Rejoués par la
  revue : rejeu, détournement vers un autre enregistrement, une autre réunion ou un autre moteur, expiration à 16 min,
  jeton valable à 14 min accepté une seule fois ; E8 (`consent: false`) refusé par le schéma.

**Autres chemins d'envoi ou d'enregistrement cherchés**

- Aucun autre chemin n'envoie l'audio ou la transcription :
  - le connecteur WebDAV n'envoie qu'un fichier construit à partir des éléments du projet, jamais un fichier de
    `files/` ;
  - `providers.transcribe` n'accepte qu'un jeton ;
  - `recordings.previewSend` et `previewExtraction` n'envoient rien (`providers.get` et `providers.preview` seulement).
- Retrait **entre** l'aperçu et l'envoi : refusé (E9). Jeton émis **avant** le retrait : refusé à la remise (E10).
  Retrait **pendant** l'envoi : voir M2R1-M-1 et M2R1-M-2.

**Migration**

- `recordings.0001_init` : migration finale proposée. Seul changement depuis `27bc3ff` : l'ajout de `language TEXT`,
  permis avant la première intégration. Empreinte à figer : **`8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5`**.
  Les corrections proposées (M2R1-M-1 à M2R1-M-5) ne demandent aucun changement de schéma.
- Aucune migration figée modifiée : `git diff a3da923 1072359` ne touche pas les migrations de `providers` ni de
  `connectors`, et `tests/unit/migrations-frozen.test.ts` passe.

**Chevauchements**

- Les 30 fichiers de `git diff a3da923 1072359` sont tous attribués à M : `providers`, `connectors`,
  `tests/helpers/simulated/**`, `recordings` (dont le nouveau `src/core/recordings/audio.ts`) et la fiche.
- Aucun fichier de la coordination (`src/backend/db/**`, `src/backend/util/**`, registres, `meetings`,
  `docs/coordination/**`) ni de K (`src/core/access/**`, `src/backend/modules/access/**`, `sync`).
- Intersection vide avec les 23 fichiers de K (`a3da923..2d1838c`) et avec les 46 fichiers de l'intégration de L
  (`a3da923..bf6d8f6`).
- Fusion `4cf3896` sans adaptation : son arbre est identique à la fusion automatique `27bc3ff` + `a3da923`
  (`7ffea97…`).
- Dépendances : `package.json` et `package-lock.json` inchangés.

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `git fetch --all --prune` ; têtes | M `1072359` ; assemblage `a3da923`, puis **`bf6d8f6`** ; K `2d1838c` ; L `aa8b1b8` ; N `b7dc725` |
| `git diff --stat f541723 1072359` | 1 fichier (`docs/chantiers/M-fournisseurs.md`), +5/−1 |
| `npm run check` (copie `1072359`) | **code 0** ; typage, `lint:boundaries` (« conformes »), `lint:overlaps` (« aucun chevauchement trouvé » : 0 bloquant ; 2 « à examiner » concernent L, `src/core/presentations/**` et `src/core/spreadsheets/**`) ; vitest : **96 fichiers réussis, 1 ignoré (97) ; 1 046 tests réussis, 4 ignorés (1 050)** ; 1 min 15 s |
| `npm run verify` (copie `1072359`) | **code 0** ; même `check` (96 fichiers réussis, 1 ignoré ; **1 046 tests réussis, 4 ignorés**), puis e2e : **58 parcours réussis, 1 ignoré** (`extensions-host.spec.ts:190`, utilisateur non root), dont `recordings.spec.ts` ; 6 min 11 s |
| `npm run licenses` | **code 0** ; composants distribués inchangés (electron, react, react-dom, scheduler, zod : MIT) ; 288 outils de développement |
| `npx vitest run tests/unit/migrations-frozen.test.ts` | **1 fichier ; 21 tests réussis, 1 ignoré** |
| `node scripts/controle/check-overlaps.mjs --chantier M` (assemblage `a3da923`) | code 0 ; bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ; **« aucun chevauchement trouvé »** |
| idem (assemblage **`bf6d8f6`**) | code 0 ; 0 / 0 / 0 / 0 ; **« aucun chevauchement trouvé »** (K : 13 commits non intégrés ; L : 1 ; M : 12 ; N : 5) |
| `git merge-tree --write-tree origin/claude/cool-curie-c6snmd 1072359` (`bf6d8f6`) | code 0, arbre `722e467…`, **aucun conflit** |
| `git merge-tree --write-tree origin/claude/chantier-k-collaboration 1072359` | code 0, arbre `cedd740…`, **aucun conflit** |
| Fusion à blanc assemblage `bf6d8f6` + M (arbre `722e467`, copie détachée, aucun commit), `npm run verify` | **code 0** ; typage, frontières, chevauchements (« aucun chevauchement trouvé ») ; vitest : **98 fichiers réussis, 1 ignoré (99) ; 1 092 tests réussis, 4 ignorés (1 096)** ; e2e : **58 parcours réussis, 1 ignoré** (même parcours non root), dont `recordings.spec.ts` ; 7 min 44 s |
| Fusion à blanc assemblage `bf6d8f6` + M + K `2d1838c` (arbre `c99aa53`, fusion à trois voies d'arbres, aucun commit), `npm run typecheck && npx vitest run` | **code 0** ; typage vert ; aucun fichier non fusionné (53 fichiers : 30 de M, 23 de K) ; vitest : **104 fichiers réussis, 1 ignoré (105) ; 1 118 tests réussis, 4 ignorés (1 122)**. `tests/integration/access-precisions-m.test.ts` (K) : **2 tests réussis** |
| Essais de la revue (`revue-m2r1-M-essais.test.ts.txt`, 15 essais) | **15 réussis**. E1 à E12 : comportement attendu confirmé. E13, E14, E15 : constats M2R1-M-2, M2R1-M-1, M2R1-M-5 (diagnostics ci-dessus) |
| Essai E16 (`revue-m2r1-M-essai-E16.test.ts.txt`) | temps de `boundaryFor` : 2, 118, 304, 1 273, 4 988 ms (M2R1-M-4) |
| Mutations (`revue-m2r1-M-mutations.py`, 4 fichiers de tests ciblés, 44 tests) | M1 (relecture de l'import) : 2 échecs (E4 de M, E4 de la revue) ; M2 (`secure_delete`) : 3 (E5 de M) ; **M3** (contrôle de `transcribe` seul) : **0** ; **M4** (contrôle de la remise) : **1, E10 de la revue seulement** ; M5 (contrôle de l'extraction) : 3 (E3 de M) ; M6 (état toujours en vigueur) : 5 (E3 de M) ; M7 (frontière) : 1 ; M8 (nom) : 3 ; M9 (signature) : 2 ; M10 (langue) : 1. Copie restaurée après chaque mutation |

Journaux (`scratchpad/gen/`) :
- `revue-m2r1-M-check.log`, `revue-m2r1-M-verify.log`, `revue-m2r1-M-fusion-verify.log`, `revue-m2r1-M-triple.log`,
  `revue-m2r1-M-triple-precisions.log` ;
- `revue-m2r1-M-overlaps.log`, `revue-m2r1-M-overlaps-bf6d8f6.log`, `revue-m2r1-M-licenses.log`,
  `revue-m2r1-M-frozen.log`, `revue-m2r1-M-fp.json` ;
- `revue-m2r1-M-essais.log`, `revue-m2r1-M-essais.test.ts.txt`, `revue-m2r1-M-essai-E16.test.ts.txt` ;
- `revue-m2r1-M-mutations.py`, `revue-m2r1-M-mutations.out` ;
- `revue-m2r1-M-fichiers.txt`, `revue-m2r1-M-k-files.txt`, `revue-m2r1-M-assemblage-delta.txt`.

## Non vérifié

- **Service de transcription réel**, **coffre réel** (`safeStorage`), **Windows** : non vérifiés, comme l'écrit M.
- **Mode équipe en fonctionnement** : aucune précision `recordings.*` n'existe encore, ni dans l'assemblage ni chez K
  (règle par défaut : écriture, portée espace, D2-10 révisée).
- **Journal de retour arrière de SQLite** (lu, non démontré) : en `journal_mode = DELETE`
  (`src/backend/db/sqlite.ts:51`), la page qui contient le texte avant l'effacement est copiée dans
  `workspace.sqlite-journal`, puis ce fichier est supprimé par le système de fichiers, sans écrasement. C'est la même
  classe de limite que l'audio ; elle n'est pas écrite. Aucun reste dans l'espace après fermeture (E5).
- **Signature audio** (lu) : elle est lue sur la source avant la copie, pas sur la copie. Un fichier modifié pendant la
  copie n'est pas recontrôlé. Portée d'information.
- **Écran** : état de l'accord et boutons désactivés lus seulement ; le parcours e2e de M ne couvre pas l'envoi (pas de
  coffre en e2e).
- **e2e sur la fusion triple** (assemblage + M + K) : non exécutés (typage et vitest seulement). Branche N : non
  fusionnée à blanc avec M ; le contrôle automatique ne signale aucun recouvrement.

## Demandes au coordinateur

1. **M2R1-M-1 à corriger par M** (retrait pendant une extraction en plusieurs parties), ou limite acceptée
   explicitement par la coordination et écrite. Avec la correction : reprendre E14 et E10 comme tests (M2R1-M-3) ;
   M2R1-M-4 et M2R1-M-5 sont des corrections courtes, souhaitables dans la même relance.
2. **Décision (suite de R-31, M2R1-M-2)** : un résultat (transcription, propositions) reçu après un retrait de
   l'accord d'enregistrement doit-il être conservé ? Proposition : ne pas le conserver et tracer « reçu après le
   retrait : non conservé », ou le conserver et écrire la limite.
3. **Précisions demandées à K par M-5** (point 2 de la question exacte et complément de la relance 1, à transmettre
   selon P-9, après l'intégration de M selon D2-10 révisée). Liste exacte :
   - « administration, portée espace » : `recordings.setRetention`, `recordings.applyRetention`, `recordings.setNotice` ;
   - « lecture » : `recordings.settings`, `recordings.previewRetention`, `recordings.meeting`, `recordings.list`,
     `recordings.transcript`, `recordings.previewSend`, `recordings.previewExtraction` ;
   - portée « projet », cible résolue par `resolveAccessTarget` du module (`resolveRecordingsAccessTarget`) : « les
     autres méthodes `recordings.*` », soit d'après le contrat `recordings.recordConsent`, `recordings.importAudio`,
     `recordings.transcribe`, `recordings.redeemSendConsent`, `recordings.extractActions` ;
   - `recordings.importAudio` : en plus, `sources: ['sourcePath']` (comme `meetings.addAttachment`, R2-K-5) ;
   - `providers.transcribe` : **appel imbriqué seulement** (refus d'un appel direct de l'interface). À défaut :
     « écriture », portée « projet » de l'enregistrement (`recordingId` → table `recordings`, résolution par le module
     `recordings`). Le jeton d'accord d'envoi reste toujours exigé ;
   - `recordings.redeemSendConsent` : **appel imbriqué seulement** (depuis `providers.transcribe`).

   **Ambiguïtés à lever avant la transmission** :
   - (a) la nature des « autres méthodes » n'est pas dite (écriture, sans doute) ;
   - (b) la portée des sept méthodes « lecture » n'est pas dite. `settings` et `previewRetention` n'ont pas de projet
     (espace ; `previewRetention` montre des titres de réunions de tous les projets). `recordings.list` a un
     `projectId` facultatif (`optionalProject`, comme `providers.runs` chez K, ou résultat filtré). Les autres ont un
     projet ;
   - (c) « appel imbriqué seulement » n'existe pas dans le modèle de K (`git grep` sur `2d1838c` : aucune notion de ce
     genre). Il faut une nouvelle notion (K, ou le dispatcher de la coordination) ou la solution de repli. Pour
     `redeemSendConsent`, aucun repli n'est donné : la règle par défaut s'applique ;
   - (d) la phrase « K compte alors 21 méthodes » est obsolète (M2R1-M-7).
4. **À l'intégration de M** (M-5, points 1 et 4) :
   - ajouter `recordings.0001_init` à `INTEGRATED` avec l'empreinte `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5`,
     à recalculer si la migration change encore (aucune des corrections proposées ne l'exige) ;
   - `STATUS.md` (UC-30, UC-31) ; `FOURNISSEURS.md` (transcription externe « testée sur serveur simulé », moteur local
     « conçu »).
5. **Effacement (coordination, `src/backend/db/sqlite.ts`)** : compléter la limite écrite avec le journal de retour
   arrière (supprimé par le système de fichiers, sans écrasement), ou envisager `journal_mode = TRUNCATE` accompagné
   d'un écrasement. À évaluer, rien n'est démontré.
6. **Test de K sur la fusion** : `tests/integration/access-precisions-m.test.ts` **réussit** sur la fusion assemblage `bf6d8f6` + M `1072359` + K `2d1838c` (2 tests réussis). K l'a rendu robuste : plus de total, une vérification méthode par méthode. L'échec « expected 21 to be 20 » de la revue précédente ne se reproduit plus. Rien à demander à K sur ce point.
