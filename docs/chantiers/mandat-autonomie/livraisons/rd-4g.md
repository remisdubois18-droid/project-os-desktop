# Livraison rd-4g — transcription annulée ou coupée gardée comme version « partielle » (RD-4g)

- Mandat D-288, vague 9, passage CH-370. Consigne : `consignes/rd-4g.md` (avec `consignes/COMMUN.md` § 6).
- Base : `6a8f3df1860e73a21479901aa3460b4e06a32912` (`claude/mandat-autonomie-cp`).
- Branche : `claude/project-thread-2t9h9g` (branche désignée par la session du fil, COMMUN § 6).
- **Statut : livré après la relance 2** (sur branche ; vérifié avec le moteur factice). Restent à la coordination l'empreinte figée de
  `recordings.0012_partial` et la phrase du guide 09 (section « Relance 2 », qui remplace les phrases proposées plus haut).

## Ce que le chef de projet peut faire

Quand Claire annule la transcription d'un long enregistrement, ou quand le moteur du poste s'arrête (panne, échec, délai),
les passages déjà reçus sont gardés comme une transcription **« Partielle (jusqu’à 12 min) »**, qu'elle relit et corrige.
Relancer refait la transcription complète, qui remplace la partielle (repliée sous « 1 transcription partielle remplacée »)
sans doublon à l'écran.

## Lignes couvertes et preuves

| Règle | Preuve |
|---|---|
| Annulation après N passages : partielle gardée, fin signalée, texte relisible, aucun fichier de travail laissé | intégration `mandat-rd-4g-partielle.test.ts` (1) ; e2e étape 1 |
| Panne du moteur (arrêt brutal, `crashed`) et échec rendu (`inference_failed`) : partielle gardée, genre gardé | intégration (3), (4) ; e2e étape 2 |
| Aucun passage reçu, ou passages sans texte : rien n'est gardé, message inchangé | intégration (2), (5) |
| Passage rendu deux fois : gardé une fois (ordre du son, sans doublon) | intégration (6) |
| Accord d'enregistrement retiré pendant la transcription : partielle non gardée (même règle que le résultat complet, `stoppedDuringSend`) | intégration (7) |
| Relance complète : nouvelle version complète, la partielle porte `replacedBy` ; aucun passage en double | intégration (8) ; e2e étape 3 |
| Une complète déjà là n'est jamais devancée par une partielle (rien de gardé) | intégration (9) |
| Partielle remplacée : correction refusée ; complète supprimée par la conservation : ne remplace pas | intégration (10) |
| Correction à la main d'une partielle : la nouvelle version reste partielle | intégration (11) |
| Droits (espace d'équipe simulé) : un compte en lecture voit la partielle signalée, ne peut pas la corriger (`FORBIDDEN`) ; aucun droit nouveau | intégration (12) |
| Libellés « jusqu’à 12 min / 45 s / 1 h 05 min », badge et phrases | unitaire `tests/unit-web/mandat-rd-4g-partielle.test.ts` (4) |

**Non couvert, avec motif :**
- Le moteur réel (`stt-worker.ts` émet `{passage}` après chaque passage) n'est pas joué : aucun modèle dans le conteneur (Q12, R-8).
- Délai maximal dépassé (`timeout`) : même chemin que la panne, non essayé (attente trop longue pour l'essai).
- Fermeture de l'application pendant la transcription : rien n'est gardé (le relevé est effacé à la réouverture par `cleanEngineWorkDir`). Choix prudent, à confirmer.
- Compte rendu et partage : voir « Passages demandés ».

## Changements visibles

- En-tête d'une transcription partielle : badge **« Partielle (jusqu’à 12 min) »** et phrase « Transcription interrompue : seuls les
  passages reçus avant l’arrêt sont là (jusqu’à 12 min). Relancez la transcription pour obtenir le texte complet ; elle remplacera celle-ci. »
- Partielles remplacées : repliées sous « 1 transcription partielle remplacée » ou « 2 transcriptions partielles remplacées » (`plural`), phrase « Transcription partielle,
  remplacée par la transcription complète n° 3. »
- Erreur rendue par `recordings.transcribe` quand une partielle est gardée : code inchangé (`CANCELLED` ou `CONFLICT`, `kind` gardé),
  message « Transcription annulée : les passages reçus sont gardés comme transcription partielle n° 1 (jusqu’à 12 min). Relancez… » ;
  détails `partialTranscriptId`, `partialVersion`, `partialUntilMs`.
- Journal : action nouvelle `partial` (« Transcription partielle v1 de « … » gardée, jusqu’à 12 min : 4 passages reçus, … caractères ») ;
  les traces `cancelled` et `failed` disent « passages reçus gardés comme transcription partielle v1 (…) » au lieu de « rien n’a été enregistré ».
- Comportement des projets existants : inchangé tant qu'aucun passage n'est reçu (toutes les transcriptions existantes sont complètes).

## Contrat et migration

- Contrat `src/core/contracts/api/recordings.ts`, ajout seul : `TranscriptSummary.partialUntilMs?`, `TranscriptSummary.replacedBy?`,
  interface `PartialTranscriptKept`, constante `LOCAL_STT_PASSAGES_SUFFIX`, fonction `partialUntilLabel`.
  Ligne proposée pour `docs/CONTRACTS.md` § 8 : « rd-4g (CH-370) : `TranscriptSummary.partialUntilMs`, `replacedBy` (transcription partielle
  gardée et sa remplaçante), détails `PartialTranscriptKept` de l'erreur de `recordings.transcribe`, `LOCAL_STT_PASSAGES_SUFFIX`, `partialUntilLabel` ; ajout seul. »
- Migration `recordings.0012_partial` : `ALTER TABLE recording_transcripts ADD COLUMN partial_until_ms INTEGER;` (nullable, NULL = complète).
  Empreintes pour `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`) : SQL `d8251dea73394acba4c64580c4890c19c7c57ce6076b2e0ed599cfd9d51eccab` ;
  texte (`INTEGRATED_SOURCES`, si la coordination l'y inscrit) `d58f5930901892760241e00a36a81622babfb8b565915015ef3a3fc916524858`.

## Fichiers modifiés

`src/backend/stt-worker.ts` (ligne `{passage}`), `src/backend/modules/providers/localEngine.ts` (relevé par passage, arrêté à l'issue),
`src/backend/modules/recordings/service.ts`, `src/backend/modules/recordings/migrations.ts`, `src/core/contracts/api/recordings.ts`,
`src/renderer/features/recordings/RecordingsPage.tsx`, `src/renderer/features/recordings/transcription-progress.ts` ; essais neufs
`tests/integration/mandat-rd-4g-partielle.test.ts`, `tests/unit-web/mandat-rd-4g-partielle.test.ts`, `tests/e2e/mandat-rd-4g-partielle.spec.ts`,
`tests/helpers/mandat-rd-4g-stt-stub.cjs` ; cette note. `TranscriptionPanel.tsx` n'a pas eu besoin d'être touché.

## Commandes et résultats

- Préparation COMMUN § 6 + complément de la coordination (wasm, bubblewrap) : toutes réussies ; `990da057` présent.
- Rouges sur la base (worktree de `6a8f3df18` + essais neufs seuls) : 10 rouges (6 intégration, 4 unitaires), 3 gardes vertes (aucun passage, passages vides, accord retiré).
- `npx vitest run tests/integration/mandat-rd-4g-partielle.test.ts` : 12/12.
- Voisins `mandat-r1-*`, `mandat-r3-*`, `recordings*`, `c1-*`, `c2-*`, `ap-fin*`, `local-transcription`, `access-recordings`, `migrations-frozen`, essais rd-4g
  (48 fichiers, unitaires, intégration, unit-web) : 733 verts, 1 sauté, **1 rouge attendu** : `migrations-frozen` (complétude : `recordings.0012_partial`
  absente des listes figées, passage ci-dessous).
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement.
- `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <23 fichiers> --trace off` (rd-4g, c1-*, c2-* sauf moteur réel,
  local-stt, fin-b2-transcription-*, mandat-r1-*, mandat-r3-*, recordings-*) : 23/23. L'e2e rd-4g n'a pas été joué sur la base (essai neuf, rouge par construction).

## Mutations (une à la fois, essai d'intégration)

| Mutation | Résultat |
|---|---|
| M1 relevé des passages coupé (`localEngine.ts`) | 6 rouges |
| M2 contrôle d'arrêt de l'envoi retiré pour la partielle | 1 rouge (accord retiré) |
| M3 `replacedBy` toujours nul | 1 rouge |
| M4 correction sans `partial_until_ms` | 1 rouge |
| M5 dédoublonnage du relevé retiré | 1 rouge (après ajout de l'essai « rendu deux fois » ; survivait d'abord) |
| M6 relevé non effacé dans `finally` | 3 rouges |
| M7 partielle gardée malgré une complète | 1 rouge |
| M8 correction d'une partielle remplacée permise | 1 rouge |
| M9 complète supprimée comptée comme remplaçante | 1 rouge |

Toutes restaurées.

## Commits

- `fe5812c986678b8daf79a56379d6da43f9711ff1` transcription partielle gardée et signalée
- `34d2a406b0ea69445b53ecc5fdd1f69719178137` dédoublonnage en une règle, essai du passage rendu deux fois
- `ff87f880c89f8bf2fa9373954d75f5a559ce6728` e2e typé
- `83aaffd021867d8a5955459c52fb5741d428ddb7` suites de la relecture
- (commit de cette note : voir la tête de la branche)

## CTRL-5

AP-FINALISATION (`stt-worker.ts`, `localEngine.ts`) : branches `claude/ap-fin-a`, `-b1`, `-b2`, `-c`, `-e` toutes ancêtres de la base ; aucune
modification non intégrée de ces fichiers ni de `recordings/**`. Aucune autre tranche de la vague 9 ne touche ces fichiers.

## Choix de la session, à confirmer

1. **Relevé sur disque.** `providers/service.ts` (non attribué) ne transmet pas de rappel par passage jusqu'au module des enregistrements ; le
   pilote du moteur écrit donc chaque passage dans `<fichier de travail>.passages.jsonl`, au même endroit et pour la même durée que le son de
   travail (effacé dans le `finally` de `transcribe`, et à l'ouverture de l'espace). Variante plus propre en mémoire : passage n° 4 ci-dessous.
2. **Relance = nouvelle version.** La partielle n'est pas effacée : elle reste en historique, marquée « remplacée » et repliée. Seule une
   version **complète** non supprimée remplace ; une seconde partielle ne remplace pas la première.
3. **Une complète existante n'est jamais devancée** : une relance annulée après une transcription complète ne garde rien.
4. **Partielle remplacée non corrigible** (sa correction deviendrait la dernière version, devant la complète).
5. Langue de la partielle : la langue demandée (`preview.language`), pas celle détectée par le moteur (elle n'arrive qu'avec le résultat final).
6. Fermeture de l'application pendant la transcription : rien n'est gardé.
7. Le son n'est jamais supprimé après une partielle (RD-4d inchangé : seulement après une transcription complète réussie).

## Passages demandés à la coordination

1. **`src/backend/modules/meetings/spoken.ts`** (`readSpokenTranscripts`, `SpokenTranscript`) et le texte de la source du compte rendu
   (`meetings/service.ts`, `minutesSource`) : lire `t.partial_until_ms` (colonne présente seulement après `recordings.0012_partial`, lecture
   tolérante comme `corrected_from`) et exposer `partialUntilMs` ; le compte rendu préparé depuis une partielle dit « Transcription partielle
   (jusqu’à 12 min) » avec `partialUntilLabel`. **Sans ce passage, une partielle seule alimente le compte rendu sans le dire** (critère RD-4g).
2. **`src/renderer/features/recordings/TranscribeStep.tsx`** (l. 240 et la confirmation « Le travail déjà fait sera perdu. », avec `transcription-text.ts`) :
   quand l'erreur porte `details.partialTranscriptId`, afficher le message rendu (« Transcription annulée : les passages reçus sont gardés… »)
   au lieu de « rien n’a été conservé », et appeler `onChanged()` après l'annulation (l. 353 et 385). Confirmation proposée : « Annuler la
   transcription ? Les passages déjà reçus seront gardés comme transcription partielle. ». Aujourd'hui l'e2e relève la phrase inexacte
   « Transcription annulée : rien n’a été conservé. » juste au-dessus de la partielle affichée.
3. **`src/backend/modules/recordings/shares.ts`** (`latestVersion`, l. ~474, et l'aperçu du partage) : dire qu'une version partagée est partielle.
4. Facultatif : rappel en mémoire plutôt que le relevé sur disque : `providers/service.ts` (`transcribeLocal`) passe un `hooks.passage` qui
   alimente `util/transcription-run.ts`, lu par `recordings.transcribe`.
5. `tests/unit/migrations-frozen.test.ts` : empreinte de `recordings.0012_partial` (ci-dessus) ; vérifier aussi les totaux figés de colonnes
   (`sav-anon-inventaire`, sauvegarde) qui compteraient `partial_until_ms` (non rouges dans les voisins joués).

## Phrases du guide pour la coordination

Guide 09 (`docs/guide/09-reunions-enregistrements.md`), § « Annuler » (l. ~581-585), remplacer la phrase sur l'annulation par :

« L’annulation arrête le moteur. Les passages déjà reçus ne sont pas perdus : ils forment une transcription **partielle**, signalée
« Partielle (jusqu’à 12 min) », que vous relisez et corrigez comme les autres. Si aucun passage n’a été reçu, rien n’est conservé. Une panne
du moteur garde de même les passages reçus. Relancez la transcription pour obtenir le texte complet : elle remplace la partielle, qui reste
consultable, repliée sous « transcription partielle remplacée ». Une transcription complète déjà enregistrée n’est jamais remplacée par
une partielle. »

## Questions pour le propriétaire

Aucune bloquante. Les choix 1 à 6 ci-dessus sont réversibles.

## Limites

- Q12 : aucun poste Windows, aucun fichier Office réel, aucun moteur réel joué ; preuve par moteur factice seulement.
- Un passage arrivé après la fin du processus (sortie standard livrée après `exit`) est perdu, jamais écrit hors délai (relevé arrêté à l'issue).
- Critère « la partielle n'alimente jamais un compte rendu sans le dire » : **non tenu** tant que le passage n° 1 n'est pas fait.

## Relance 1 (coordination, 2026-12-10)

Passages 1 à 3 attribués à la tranche ; passage 4 (rappel en mémoire) laissé en choix à confirmer ; passage 5 (empreinte) à la coordination.

**Ce que le chef de projet voit en plus.**
- Compte rendu préparé depuis une partielle (mode « transcription ») : la phrase « Transcription partielle (jusqu’à 6 min) : la suite de
  la réunion n’a pas été transcrite. » suit le dernier passage reçu, dans le texte parlé du brouillon. Après la relance complète, elle disparaît.
- Partage d'une partielle (espace d'équipe) : l'aperçu la dit en tête de ses limites ; la copie partagée commence par la même phrase.
- Étape « Transcrire » : confirmation « Annuler la transcription ? Les passages déjà reçus seront gardés comme transcription partielle. » ;
  après l'annulation, « Transcription annulée : les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1 (jusqu’à 12 min).
  Relancez la transcription pour obtenir le texte complet. » ; après une panne, la même phrase sous l'échec. Sans partielle gardée,
  « rien n’a été conservé » reste dit (inchangé). La liste se relit après une annulation ou un échec (`onChanged`).

**Fichiers modifiés (relance 1).** `src/backend/modules/meetings/spoken.ts` (`SpokenTranscript.partialUntilMs`, lecture tolérante de
`partial_until_ms` par `pragma_table_info`), `src/backend/modules/meetings/service.ts` (seulement la source du compte rendu dans
`spokenState` et la fonction neuve `partialSource` ; ni `generateMinutes`, ni `publishMinutes`, ni les méthodes de ti-invitation),
`src/backend/modules/recordings/shares.ts` (`envelopeOf`, `preview`, fonction neuve `partialUntilOf`), `src/core/contracts/api/recordings.ts`
(ajout : `partialSpokenSentence`), `src/renderer/features/recordings/TranscribeStep.tsx`, `transcription-text.ts` (`CANCEL_CONFIRM.question`),
`transcription-progress.ts` (`keptPartialSentence`) ; essais `mandat-rd-4g-partielle` (intégration, unit-web, e2e).
`minutesSource` n'a pas eu besoin d'être touché : il calcule l'effet depuis la même source (la phrase y est comptée). Le contrat `meetings.ts`
(tenu par ti-invitation) et `recordingShares.ts` ne sont pas modifiés : l'écran de la source du compte rendu ne nomme donc pas la partielle
dans sa liste d'enregistrements (limite, ajout possible de `MinutesSourceRecording.partialUntilMs` après la vague).

**Commandes et résultats.**
- Rouges sur la tête `0600a0e11` avec les seuls essais neufs : 7 rouges (2 intégration : compte rendu, partage ; 5 unit-web).
- `mandat-rd-4g-partielle` intégration + unit-web : 23/23.
- Voisins (69 fichiers : `meetings*`, `mandat-r1-*`, `mandat-r2-*`, `mandat-r3-*`, `recordings*`, `shares*`, `c1-*`, `c2-*`, `ap-fin*`,
  `local-transcription`, `access-recordings`, `backup-restore-lecture-seule`, `migrations-frozen`, rd-4g) : 967 verts, 1 sauté, **3 rouges attendus** :
  `migrations-frozen` (empreinte, passage 5), `tests/unit-web/c2-panneau-etats.test.ts:154` (ancienne confirmation),
  `tests/unit-web/c2-procedure.test.ts` (le guide 09 cite l'ancienne confirmation : phrase du guide ci-dessous).
- `npm run typecheck` vert ; `lint:boundaries` conformes ; `lint:overlaps` aucun chevauchement.
- e2e (16 fichiers, 28 essais : rd-4g, c1-*, c2-* sauf moteur réel, local-stt, fin-b2-transcription-*, mandat-r1-*, mandat-r2-*, mandat-r3-*,
  recordings-*) : 27 verts, **1 rouge attendu** `tests/e2e/c2-transcription.spec.ts:189` (ancienne confirmation). Rejoué avec les lignes 189
  et 193 remplacées par la nouvelle phrase (copie locale non validée, restaurée) : 2/2 verts.

**Mutations (relance 1).**

| Mutation | Résultat |
|---|---|
| R1 source du compte rendu sans la phrase (`segments: selected.segments`) | 1 rouge |
| R2 `spoken.ts` lit toujours `NULL` pour la partielle | 1 rouge |
| R3 copie partagée sans la phrase en tête | 1 rouge |
| R4 aperçu du partage sans la limite | 1 rouge |
| R5 étape « Transcrire » : phrase de la partielle ignorée après l'annulation | 1 rouge |
| R6 `keptPartialSentence` sans la borne `versionBefore` | 1 rouge |
| R7 `keptPartialSentence` compte une partielle remplacée | 1 rouge |

Non couvert par mutation : l'appel `onChanged()` après l'annulation et l'échec (prouvé par l'e2e : la partielle s'affiche sans recharger).

**Passages demandés à la coordination (relance 1).**
1. `tests/unit-web/c2-panneau-etats.test.ts:154` et `tests/e2e/c2-transcription.spec.ts:189` et `:193` : remplacer « Annuler la transcription ? Le
   travail déjà fait sera perdu. » par « Annuler la transcription ? Les passages déjà reçus seront gardés comme transcription partielle. ».
2. `tests/unit/migrations-frozen.test.ts` : empreintes de `recordings.0012_partial` (section « Contrat et migration »).
3. `src/renderer/features/meetings/MinutesProcessing.tsx:299` (« annulée : rien n’a été conservé », hors relance) : reste exact quand la
   transcription annulée n'a rien gardé ; à revoir avec son responsable si l'état de la réunion doit nommer la partielle.

**Phrase du guide 09 (remplace celle proposée plus haut, § « Annuler », l. ~581-585).**

« Pendant la transcription, **Annuler la transcription** demande confirmation dans la ligne (« Annuler la transcription ? Les passages déjà
reçus seront gardés comme transcription partielle. », **Oui, annuler** ou **Continuer**). L’annulation arrête le moteur. Les passages déjà
reçus ne sont pas perdus : ils forment une transcription **partielle**, signalée « Partielle (jusqu’à 12 min) », que vous relisez et corrigez
comme les autres ; l’écran dit « Transcription annulée : les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1
(jusqu’à 12 min). Relancez la transcription pour obtenir le texte complet. ». Si aucun passage n’a été reçu, rien n’est conservé et l’écran dit
« Transcription annulée : rien n’a été conservé. Vous pouvez recommencer quand vous voulez. ». Une panne du moteur garde de même les passages
reçus. Un compte rendu préparé depuis une partielle le dit après le dernier passage reçu, et une copie partagée le dit en tête. Relancez la
transcription pour obtenir le texte complet : elle remplace la partielle, qui reste consultable, repliée. Une transcription complète déjà
enregistrée n’est jamais remplacée par une partielle. Un service en ligne ne peut pas être arrêté une fois l’envoi parti. Si vous quittez
la réunion pendant une transcription, elle continue : au retour, le panneau se rattache et la barre reprend. »

**Choix de la session, à confirmer (relance 1).**
8. La phrase du compte rendu est un passage ajouté à l'instant de fin de la partielle : elle suit le dernier passage dans le même paragraphe
   (règle de paragraphe de `classifySpoken` non modifiée).
9. La copie partagée porte la phrase en tête du texte (aucun champ nouveau dans l'enveloppe ni dans le contrat des partages).

## Relance 2 (coordination, 2026-12-11)

Base de la relance : `9fa83371a`. Les huit points de la relance sont traités ; l'empreinte figée reste à la coordination.

**Ce que le chef de projet voit en plus.**
- Deux annulations (ou pannes) successives : la nouvelle partielle ne remplace la précédente que si elle va **au moins aussi loin**.
  Sinon rien de nouveau n'est gardé et le message le dit : « Transcription annulée : la transcription partielle n° 1, qui va plus loin
  (jusqu’à 12 min), reste gardée ; les passages reçus cette fois ne le sont pas. ». L'étape « Transcrire » dit alors « Rien de nouveau
  n’est gardé ; la transcription partielle n° 1 (jusqu’à 12 min) reste la dernière. Relancez la transcription pour obtenir le texte complet. »
  (jamais « rien n’a été conservé » au-dessus d'une partielle). Une partielle remplacée par une autre le dit, repliée : « Transcription
  partielle, remplacée par la transcription partielle n° 2, qui va au moins aussi loin. ».
- « Préparer le compte rendu » (réunion tenue) : l'étape dit « Transcription : partielle (jusqu’à 15 min, version 2) : relancez la
  transcription pour obtenir le texte complet » (à faire, jamais « faite ») ; le bouton reste « Transcrire et préparer le brouillon », qui relance
  la transcription complète (il ne prépare pas le brouillon depuis la partielle).
- Compte rendu « résumé par une IA » d'une partielle : la phrase de la partielle est ajoutée aux notes générales du brouillon, hors du texte
  transmis à l'IA (vérifié avec l'assistant simulé : le corps envoyé ne la contient pas, le brouillon la contient).
- Confirmation : « Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle. ».

**Fonctions touchées au-delà de `transcribe` (point 8).**
- `recordings/service.ts` : `correctTranscript` (refus de corriger une partielle remplacée, message « partielle » ou « complète » selon la
  remplaçante ; porte `partial_until_ms` dans la version corrigée, depuis l'origine) ; `toTranscriptSummary` et `partialOf` (remplaçante :
  première version plus récente, non supprimée, rendue par le moteur — pas une correction —, complète ou partielle allant au moins aussi loin ;
  `replacedByPartial`) ; `transcribe` (règle « au moins aussi loin » et message).
- `recordings/shares.ts` : `envelopeOf` et `partialUntilOf` listent leurs colonnes (`text, deleted_at, partial_until_ms` ;
  `partial_until_ms`) au lieu de `SELECT *`.
- `meetings/service.ts` : `minutesInput` (mode « ia » : phrase dans `generalNotes`), en plus de `spokenState`/`partialSource` (relance 1).
- `providers/localEngine.ts` : `spawnWorker` (issue tranchée à `close`).
- `src/renderer/features/meetings/MinutesProcessing.tsx` : `processingView`, `processingInput`, le bouton du bloc (`startClosure`).
- `src/renderer/features/recordings/transcription-progress.ts` : `partialView`, `keptPartialSentence` ; `transcription-text.ts` : `CANCEL_CONFIRM`.
- Contrat `recordings.ts` (ajout seul) : `TranscriptSummary.replacedByPartial?`. Le contrat `meetings.ts` n'est pas touché.

**Moteur local, `close` au lieu de `exit` (point 5).** L'issue est tranchée une fois la sortie lue en entier : à `close`. `exit` ne tranche que
si la sortie du processus est déjà finie (`readableEnded`) ou n'est pas un flux : l'enfant simulé de `tests/unit/packaged-env.test.ts`
(non attribué) n'émet que `exit` et restait sinon bloqué (2 rouges vus aux voisins, corrigés sans toucher ce test).

**Essais existants mis à jour (point 3).** `tests/unit-web/c2-panneau-etats.test.ts:154`, `tests/e2e/c2-transcription.spec.ts:189` et `:193` :
nouvelle confirmation. L'e2e `mandat-rd-4g-partielle` suit désormais : annulation (12 min) → panne à 6 min (rien de nouveau, la n° 1 reste)
→ panne à 15 min (n° 2 remplace la n° 1) → réunion tenue, « Préparer le compte rendu » dit la partielle et relance → complète n° 3.

**Commandes et résultats.**
- Rouges sur `9fa83371a` avec les seuls essais mis à jour : 8 rouges (confirmation ×2, bloc de préparation, phrase « remplacée par la
  partielle », annulation refusée à un autre compte, deux annulations successives ×2, compte rendu par IA), 50 verts.
- `mandat-rd-4g-partielle` intégration + unit-web : 31/31 ; `c2-panneau-etats` vert.
- Voisins (157 fichiers : tout essai d'intégration ou unitaire citant les enregistrements, la transcription, le moteur local, le compte rendu
  ou les partages, plus `migrations-frozen`) : 1 982 verts, 2 sautés, **2 rouges attendus** : `migrations-frozen` (empreinte, à la
  coordination) et `tests/unit-web/c2-procedure.test.ts` (le guide 09 cite l'ancienne confirmation : phrase ci-dessous). Après le correctif
  `close`/`exit`, `packaged-env` et les essais du moteur local rejoués : 67/67.
- `npm run typecheck` vert ; `lint:boundaries` et `lint:overlaps` sans écart.
- e2e après construction : `mandat-rd-4g-partielle`, `c2-transcription` (2), `mandat-r2-source` (3) : 6/6 verts.

**Mutations (relance 2, une à la fois).**

| Mutation | Résultat |
|---|---|
| M1 règle « au moins aussi loin » retirée | 1 rouge |
| M2 `>` remplacé par `>=` (même longueur refusée) | 1 rouge |
| M3 `partialOf` compte une correction comme remplaçante | 1 rouge |
| M4 `partialOf` compte une partielle plus courte | 1 rouge |
| M5 `replacedByPartial` toujours faux | 1 rouge |
| M6 compte rendu par IA sans la phrase dans les notes | 1 rouge |
| M7 bloc de préparation : partielle prise pour complète | 1 rouge |
| M8 étape « partielle » marquée faite / texte « faite » | 1 rouge chacune |
| M9 `processingInput` perd `partialUntilMs` | e2e rouge |
| M10 bouton du bloc : partielle prise pour complète (pas de relance) | e2e rouge |
| M12 `keptPartialSentence` ne nomme jamais la partielle restée la dernière | 1 rouge |
| M13 … compte une version supprimée | 1 rouge |
| M14 … nomme une complète | 1 rouge |

Non couvert par mutation : `close` contre `exit` (une course entre la fin du processus et la dernière ligne lue, non reproductible de façon
sûre) ; le choix est expliqué dans le code.

**Phrase du guide 09 (remplace celles proposées plus haut, § « Annuler », l. ~581-585).**

« Pendant la transcription, **Annuler la transcription** demande confirmation dans la ligne (« Annuler la transcription ? Les passages déjà
reçus, s’il y en a, seront gardés comme transcription partielle. », **Oui, annuler** ou **Continuer**). L’annulation arrête le moteur. Les
passages déjà reçus ne sont pas perdus : ils forment une transcription **partielle**, signalée « Partielle (jusqu’à 12 min) », que vous relisez et
corrigez comme les autres ; l’écran dit « Transcription annulée : les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1
(jusqu’à 12 min). Relancez la transcription pour obtenir le texte complet. ». Si aucun passage n’a été reçu, rien n’est conservé et l’écran dit
« Transcription annulée : rien n’a été conservé. Vous pouvez recommencer quand vous voulez. ». Une panne du moteur garde de même les passages
reçus. Une nouvelle partielle ne remplace la précédente que si elle va au moins aussi loin ; sinon la précédente reste la dernière et l’écran
le dit. Un compte rendu préparé depuis une partielle le dit, et une copie partagée le dit en tête ; « Préparer le compte rendu » propose alors
de relancer la transcription. Relancez la transcription pour obtenir le texte complet : elle remplace la partielle, qui reste consultable,
repliée. Une transcription complète déjà enregistrée n’est jamais remplacée par une partielle. Un service en ligne ne peut pas être arrêté une
fois l’envoi parti. Si vous quittez la réunion pendant une transcription, elle continue : au retour, le panneau se rattache et la barre reprend. »

**Choix de la session, à confirmer (relance 2).**
10. « Au moins aussi loin » se mesure à la fin du dernier passage reçu (`partial_until_ms`) ; à égalité, la plus récente remplace.
11. Une partielle plus longue supprimée par la conservation ne compte plus : la suivante, plus courte, est gardée (sans la « remplacer »).
12. L'étape « Transcrire » nomme la partielle restée la dernière quand rien de nouveau n'est gardé (phrase ajoutée par la session, pour ne
    jamais dire « rien n’a été conservé » au-dessus d'une partielle).

**Commits (relance 2).** `5f8ba239f`, `35f5afe15`, `b364ad2e0`, `d225bbcea`, puis la note.
