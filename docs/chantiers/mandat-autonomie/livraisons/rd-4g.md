# Livraison rd-4g — transcription annulée ou coupée gardée comme version « partielle » (RD-4g)

- Mandat D-288, vague 9, passage CH-370. Consigne : `consignes/rd-4g.md` (avec `consignes/COMMUN.md` § 6).
- Base : `6a8f3df1860e73a21479901aa3460b4e06a32912` (`claude/mandat-autonomie-cp`).
- Branche : `claude/project-thread-2t9h9g` (branche désignée par la session du fil, COMMUN § 6).
- **Statut : partiel.** Le geste est livré et vérifié de bout en bout (moteur factice). Deux passages de la coordination
  manquent pour que le critère soit entièrement tenu (compte rendu et phrase de l'étape « Transcrire », voir plus bas).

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
