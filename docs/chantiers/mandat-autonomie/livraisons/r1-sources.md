# Livraison r1-sources — sources de la réunion : transcription d'un tiers importée avec sa provenance, propos non recueillis mesurés, son non gardé (mandat D-288, vague 6, CH-345)

- Branche `claude/mandat-r1-sources`, base `71988ef78e8e39a89adaaefe4d6ea26b84f84088` (consigne `consignes/r1-sources.md`, une tranche = une
  conversation, D-292). Historique complet récupéré (`git fetch --unshallow`, `990da057` présent) : la garde UI-SOMBRE a été jouée.
- Décisions du propriétaire respectées : **D-288** points 1, 2 et 4 (texte dans la consigne) ; **D-289 Q4** (poste seul ; l'import des
  transcriptions officielles d'une réunion tierce reste possible) ; **R-31** inchangée (accords avant l'enregistrement et avant tout envoi
  externe ; conservation sans durée par défaut).
- Données fictives dans tous les essais (Claire, Marie Martin, Paul Durand).
- **Statut : livré sur la branche, non intégré.** Des essais figés hors de mes fichiers attendent les passages de la coordination
  (section « Passages demandés ») ; « terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire importe la transcription qu'un partenaire lui a remise après un COPIL tenu sur Teams, en disant d'où elle vient et qui l'a
autorisée ; le texte sert à son compte rendu, point par point, et l'intervenant est nommé quand le fichier le dit. Sur ses propres
réunions, elle voit quand le son n'a pas été recueilli (pause, panne du micro, capture interrompue), et peut ne pas garder le son une fois
le texte obtenu.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| **RD-1e** (transcription d'un tiers rattachée avec sa provenance) ; UC-30, UC-31 | unit `mandat-r1-sources-import` (18 : VTT façon Teams `<v Nom>`, façon Zoom « Nom: » laissé dans le texte, > 1 h, NOTE/STYLE/REGION, BOM, CRLF, SRT, TXT horodaté et non horodaté, refus nommant la ligne, fin avant début, bornes, vide, non UTF-8, passage trop long découpé) ; intégration `mandat-r1-sources` (accord exigé, une ligne et une version 1, provenance, Journal, aucune copie du fichier, réouverture et sauvegarde de l'espace) ; e2e (a), (b) |
| UC-32 (texte d'un tiers repris par point du compte rendu) | intégration (`meetings.minutesSource` la propose ; brouillon « texte parlé » par point) ; e2e (a) : deux repères, brouillon |
| Ligne sans son : chemins du son refusés, conservation « Audio » jamais candidate, « Transcriptions » appliquée, correction et extraction inchangées | intégration (`previewSend`, `transcribe`, `audioData`, `redeemSendConsent`, enveloppe du partage du son ; conservation ; correction v2 avec locuteur gardé ; extraction `proposed`) |
| **RD-4f**, partie collecte (intervalles mesurés et montrés) | unit `mandat-r1-sources-intervalles` (8 : pause fermée, ouverte, panne, pause ouverte puis interruption, interruption sans heure, phrases exactes, lecture) ; intégration (pause/reprise/panne/arrêt ; fermeture puis réouverture : pause ouverte gardée et interruption ajoutée ; interruption datée par la dernière écriture du partiel ; partiel absent : durée seule ; capture ancienne `NULL` : rien) ; e2e (c), (d) |
| **RD-4d** (son non gardé) | intégration (supprimé après un succès, texte gardé, purge `run_id` NULL faite, Journal ; gardé après échec du moteur, annulation, refus tardif ; refusé si le son est partagé ; partage publié pendant la transcription : son gardé, Journal ; projet clôturé ; distinction « conservation » / « après la transcription ») ; unit-web (case décochée) ; e2e (e) |
| **RD-4a**, affichage seulement | unit-web (ligne, aucun champ ni bouton) ; e2e (f) |
| Espace d'équipe simulé (accès limité) | intégration : compte en lecture seule refusé (`FORBIDDEN`), rien d'écrit |

**Non couvert ici** (consigne § 1) : le locuteur dans le brouillon du compte rendu (le texte parlé l'écarte, `meetings/spoken.ts`) → R-2 ; la phrase « Propos non recueillis » dans le compte rendu → R-2 (la règle `core/recordings/collection-gaps.ts` est prête à être reprise, CH-12) ; la transcription partielle après une annulation (RD-4g) → AP-FINALISATION ; le son du poste (voix des autres participants dans le casque) → hors tranche.

## Changements visibles (justifiés, testés)

- Panneau « Transcription » : bouton **Importer une transcription…** (dialogue : fichier, Plateforme, Autorisée par, Date de l'autorisation ; refus dit dans le dialogue, qui reste ouvert).
- Carte d'une transcription importée : badge « Transcription importée (sans son) », ligne « Provenance : Teams — autorisée par … le JJ/MM/AAAA », aucune étape « Transcrire ».
- Transcription : quand le fichier marque l'intervenant, chaque passage est écrit « Nom : texte » ; sinon le texte seul (jamais « Locuteur inconnu »). Change aussi l'affichage d'une transcription d'un moteur qui rendrait des locuteurs (aucun moteur actuel n'en rend).
- Captures en cours et cartes : lignes « Propos non recueillis … ».
- Étape « Transcrire » : case « Ne pas garder le son après la transcription », décochée ; badge « Son supprimé après la transcription ».
- Réglages : ligne « Compte rendu publié : conservé, jamais supprimé par Project OS. Ses versions publiées sont figées. »
- Journal : actions nouvelles `audio_dropped` (« Son supprimé après la transcription ») et `audio_kept` (« Son gardé (partagé pendant la transcription) ») ; pause par arrêt du micro dite « (arrêt du micro) ».
- Messages : un son supprimé après la transcription n'est plus dit « (conservation) » dans `previewSend`/`transcribe` et `audioData`.

## Contrat et migration

- Contrat `src/core/contracts/api/recordings.ts`, ajout seul : `recordings.importTranscript` ; `recordings.transcribe.dropAudio?: true` ; `recordings.pauseCapture.cause?: 'device'` ; types `CollectionGap`, `CollectionGapKind` ; `RecordingSummary.source?`, `provenance?`, `gaps?`, `audioDeletedBy?` ; `CaptureSummary.gaps?`.
- **Ligne proposée pour `docs/CONTRACTS.md` § 8** : « r1-sources (CH-345, mandat D-288) — `recordings` : ajout de `recordings.importTranscript` (transcription d'un tiers, accord d'enregistrement en vigueur et provenance saisie, aucune copie du fichier, ligne `recordings` sans son `source: 'transcript'`) ; paramètres ajoutés `transcribe.dropAudio`, `pauseCapture.cause` ; champs ajoutés `RecordingSummary.source`, `provenance`, `gaps`, `audioDeletedBy`, `CaptureSummary.gaps` (intervalles non recueillis mesurés). Ajout seul. »
- Migration `recordings.0011_sources` (ajout seul, tables propres au poste) : `recordings.source_kind`, `source_platform`, `authorized_by`, `authorized_on` ; `recording_captures.gaps`. Aucune table neuve.
  - empreinte SQL (`INTEGRATED`) : `98a861a5f7cf87df7622e94b981756b3761328b220f71578da70c678f96c3e52` ;
  - empreinte du texte (`INTEGRATED_SOURCES`) : `9f5e94d544a4ca481b512d2c195dbba5b100242bac9420e73c02da41fdd96db3` ;
  - vérifiées sur une copie jetable de `migrations-frozen.test.ts` portant ces deux lignes : 181 verts, 1 sauté.

## Fichiers modifiés

Code : `src/core/contracts/api/recordings.ts` ; `src/core/recordings/transcript-import.ts` (neuf) ; `src/core/recordings/collection-gaps.ts` (neuf) ; `src/backend/modules/recordings/service.ts`, `index.ts` (gestionnaire), `migrations.ts` (0011), `shares.ts` (`audioEnvelopeOf` seulement) ; `src/renderer/features/recordings/TranscriptImportDialog.tsx` (neuf), `TranscriptionPanel.tsx`, `RecordingsPage.tsx` (`RecordingCard`, `TranscriptPanel`, ligne du compte rendu publié sous les blocs de conservation), `TranscribeStep.tsx`, `transcription-model.ts` (paramètre `dropAudio`), `MeetingRecordingPanel.tsx` (l. 150-158 : `cause: 'device'`) ; droits et rejeu : `src/core/access/catalog.ts`, `domains.ts`, `profiles.ts` (raison de `importTranscript`), `src/backend/modules/sync/recovery-fields.ts`, `src/core/journal/action-labels.ts`. Aucune feuille de style (aucune règle neuve nécessaire).
Guide : `docs/guide/09-reunions-enregistrements.md` (§ « Enregistrer une réunion » : nouvelle sous-partie « Importer la transcription d'une séance organisée par un tiers », « Propos non recueillis » ; § « Transcrire depuis l'écran de la réunion » : « Ne pas garder le son », « Compte rendu publié »).
Essais neufs : `tests/unit/mandat-r1-sources-import.test.ts`, `tests/unit/mandat-r1-sources-intervalles.test.ts`, `tests/integration/mandat-r1-sources.test.ts`, `tests/unit-web/mandat-r1-sources-ecrans.test.ts`, `tests/e2e/mandat-r1-sources.spec.ts`, `tests/fixtures/mandat-r1-sources/` (six fichiers fictifs).

`recordings.importAudio` suivi partout dans `src/core/access/**` : `catalog.ts` (l. 818, à côté), `domains.ts` (`enregistrements:edit`), `profiles.ts` (raison), `partial-write.ts` (**non ajouté** : refusée par défaut à un compte partiel, choix ci-dessous).

## Commandes exécutées et résultats (Linux, historique complet)

- Essais rouges d'abord, sur la base `71988ef7` avec les seuls fichiers d'essai : unit et unit-web : modules absents (3 fichiers rouges) ; intégration : 15 rouges sur 16 (le 16e, « projet clôturé », passait par un refus quelconque).
- Essais neufs, tête de branche : **53 verts / 53** (unit 26, intégration 18, unit-web 9).
- Intégration voisine (`recordings*`, `c1-*`, `c2-*`, `d229-capture-*`, `fin-a-accord-retire`, `audit-audio-purge`, `recovery-fields-inventory`, `sav-anon-*`, `f1a-*`, `meetings*`, `equipe-droits-*`) : **75 fichiers, 731 verts, 2 sautés, 0 rouge** (avant la reprise de relecture) ; après la reprise, les 14 fichiers d'enregistrement : **202 verts, 1 sauté**.
- Unit voisins et unit-web (48 fichiers) : **708 verts, 6 rouges attendus** (passages : `migrations-frozen` complétude ; `equipe-droits-g1a-compilation`, `-s2b-totaux`, `-s2c-liste` ×2, `-s2c-relecture-2b`). Unit-web `c2-procedure` : vert après réécriture du guide sans citation composée.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-r1-sources` **3 / 3** (rejoué après la reprise) ; voisins `recordings`, `recordings-micro`, `recordings-shares`, `audit-audio-interruption` (4), `c1-compte-rendu-choix`, `fin-b2-transcription-externe`, `fin-b2-transcription-locale` : verts ; **`c2-transcription` rouge** (passage n° 6 : la case nouvelle sur la carte) ; **`w3-3-reunion-assistee` rouge, préexistant** : même échec, même localisateur (`li.meetings-point` caché, l. 298), rejoué sur la base `71988ef7` construite à part (worktree jetable).
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement.
- `node docs/guide/verifier-guide.mjs` : sortie identique à celle de la base (3 erreurs préexistantes du chapitre 04, liens « … » et « adresse » ; rien pour le 09), joué sans `test-results/screens` partiel.

## Mutations (une à la fois, restaurée par `git checkout -- <fichier>`)

| Mutation | Effet |
|---|---|
| balise `<v>` ignorée | rouge (2 essais unit) |
| accord non exigé à l'import | rouge (intégration « sans accord ») |
| ligne sans son candidate à la conservation audio : filtre retiré seul | **survit** : doublé par la marque « aucun son conservé » posée à l'import |
| marque « aucun son conservé » retirée seule | rouge (réouverture et sauvegarde de l'espace) |
| filtre et marque retirés ensemble | rouge (réouverture ; conservation « Audio » candidate) |
| son supprimé avant l'enregistrement de la transcription | rouge (2 essais : succès, refus tardif) |
| intervalle fermé sans `to` | rouge (3 unit, 2 intégration) |
| refus du partage du son retiré | rouge (intégration « aucun son ») |
| rechargement du dialogue après un refus retiré (reprise de relecture) | **survit** : le panneau se recharge déjà sur l'événement « recording » de l'accord ; gardé par prudence |

## Commits

- `22d39f6aefd67c210cf70b67f7fc4978062fa8cc` — étape 1 (4.1, 4.2)
- `c533316fea798daec2baedd00fcd76ef18260fdf` — étape 2 (4.3)
- `1217a9310b7d1891355e44d6720c0960889b1a61` — étape 3 (4.4 à 4.6)
- `4f5461063daf3c18ac6c887225f16c91817d6079` — réouverture et sauvegarde avec une transcription importée ; guide ; e2e
- `aa0a0fc5cdfb81d0ae0dfc879ecadb18b53b2100` — guide sans citation composée ; début de la note
- `9d1c7673d7ad44d7ed8acf972a50e1bd00bb2da2` — reprise après relecture indépendante
- la note complète (commit suivant, tête de branche)

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Retenus et corrigés : (1) passage de plus de 20 000 caractères impossible à corriger → découpé aux blancs, mêmes instants ; (2) dialogue relancé après un refus → rechargement explicite (constat non reproduit, voir mutations) ; (4) partage du son publié pendant la transcription → relu dans la transaction de suppression, son gardé, Journal ; (5) panne de purge après succès → n'efface plus le succès ; (6) `redeemSendConsent` → le jeton est contrôlé avant le refus « sans son » ; messages « (conservation) » faux pour un son supprimé par la personne → corrigés dans le module.
Non retenus ou renvoyés : (3) le chemin public `recordingShares.preview` refuse une transcription importée avec « L'audio … a été supprimé (conservation) » avant `audioEnvelopeOf`, et `RecordingShares.tsx` montre encore « Partager l'audio… » sur sa carte : fichiers hors de ma liste → passage n° 5 (le refus existe, seul le message est imprécis ; l'essai d'intégration appelle `audioEnvelopeOf` directement, limite écrite) ; (7) recalage des numéros de ligne de `profiles.ts` → passage n° 4 (un essai figé en dépend) ; (8) cas limites `.txt`/`.srt` → limites ci-dessous ; (9) marque `audio_deleted_at` à l'import → choix à confirmer ; (10) essais faibles notés.

## Choix de la session, à confirmer

1. **Accord** : importer une transcription exige l'accord d'enregistrement en vigueur (même geste que l'import d'un son), en plus de la provenance (lecture de la coordination).
2. **Aucune copie du fichier source** : nom, taille, empreinte ; le texte suit la règle « Transcriptions ».
3. **Locuteur** : seulement `<v Nom>` du WebVTT, et seulement si toutes les voix du passage sont la même personne ; ailleurs `speaker: null`.
4. **Fichier de 10 Mio au plus** ; UTF-8 seulement (BOM accepté) ; **passage de plus de 20 000 caractères découpé** aux blancs (mêmes instants) pour que la correction reste possible.
5. **Ligne sans son marquée « aucun son conservé »** : `audio_deleted_at` posé à l'import (jamais montré : `audioDeletedAt: null`), `audio_deleted_by` = « transcription importée (sans son) ». Raison : `workspace/integrity.ts` exigerait sinon un fichier pour le chemin vide et refuserait l'ouverture et la sauvegarde de l'espace (essai rouge écrit d'abord). **Effet** : la colonne interne dit « son supprimé » pour une ligne qui n'en a jamais eu ; tout code qui lit `audio_deleted_at` sans `source_kind` la traite comme un son supprimé (c'est le cas du partage, corrigé par la garde « sans son » placée avant ; c'est sans effet pour la conservation et les purges, qui l'ignorent). **Voie propre, hors de ma tranche** : `src/backend/workspace/integrity.ts`, environ l. 116, n'exigerait pas de fichier pour une transcription importée (`source_kind = 'transcript'`) ; on cesserait alors de poser `audio_deleted_at` à l'import (passage n° 3).
6. **Heure d'une interruption** : celle de la dernière écriture du fichier partiel (système de fichiers), seulement si elle suit la dernière reprise ; sinon `from: null` et la durée déjà comptée. Une pause ouverte puis interrompue ne donne qu'une phrase, datée de la pause.
7. **Arrêt pendant une pause ou une panne** : l'intervalle se ferme à l'heure de l'arrêt.
8. **Son non gardé** : case décochée ; refus avant l'envoi si un partage du son est actif ; si un partage est publié pendant la transcription, le son est gardé et le Journal le dit ; purge sans règle (`run_id` NULL), reprise à l'ouverture en cas de panne.
9. **`recordings.importTranscript` refusée à un compte partiel** (refus par défaut, règle 8 de `partial-write.ts`, inchangé).
10. `recordings.transcribe` avec `dropAudio` **reste une Modification** (choix de la personne sur son propre enregistrement, comme `abortCapture`) ; aucune capacité nouvelle.
11. **Compte rendu publié (RD-4a)** : affichage seulement.

## Passages demandés à la coordination

1. `tests/unit/migrations-frozen.test.ts` : `INTEGRATED` (près de l. 373, après `recordings.0010_transcript_correction`) : `'recordings.0011_sources': '98a861a5f7cf87df7622e94b981756b3761328b220f71578da70c678f96c3e52',` ; `INTEGRATED_SOURCES` (l. 430 et suivantes) : `'recordings.0011_sources': '9f5e94d544a4ca481b512d2c195dbba5b100242bac9420e73c02da41fdd96db3',`.
2. Totaux figés des droits (une méthode d'écriture nouvelle, rubrique réunions, ouverte par la Modification) :
   - `equipe-droits-s2b-totaux.test.ts` : `TOTAL` 682 → **683** ; `'rubrique reunions'` 37 → **38** ;
   - `equipe-droits-s2c-liste.test.ts` : `'rubrique reunions'` 36 → **37** ; 193 → **194** écritures ; partage hors S2c-1 85 → **86** (S2c-1 reste 108) ; libellés des `it` à suivre ;
   - `equipe-droits-s2c-relecture-2b.test.ts` : place `rubrique reunions`, `count` 36 → **37** (raison écrite dans `profiles.ts`) ;
   - `equipe-droits-g1a-compilation.test.ts` l. 133 : ajouter `'recordings.importTranscript'` après `'recordings.importAudio'` dans `enregistrements:edit` ;
   - `equipe-droits-s2c-liste-fermee.test.ts` : vert, rien à faire.
3. (Facultatif, propre) `src/backend/workspace/integrity.ts` l. 116 : ne pas exiger de fichier pour `recordings.source_kind = 'transcript'` ; permettrait de ne plus poser `audio_deleted_at` à l'import (choix 5).
4. `src/core/access/profiles.ts` : **recalage des numéros de ligne, passage de la coordination** (je ne le fais pas : l'essai figé `equipe-droits-s2c-relecture-2b.test.ts` l. 134 cite « (l. 985-992) » et deviendrait rouge). Valeurs à la tête après la relance 1 : `startCapture` 753-807 → **792-846** ; `appendCapture` 809-848 → **848-887** ; `pauseCapture` 850-863 → **889-905** ; `resumeCapture` 865-882 → **907-925** ; `stopCapture` 918-966 → **961-1011** ; `abortCapture` 968-975 → **1013-1020**, `endWithoutRecording` 734-746 → **773-785** ; `recoverCapture` 978-1026 → **1023-1071** ; `recordConsent` 1078-1119 → **1139-1180**, `endCapturesOf` 1067-1076 → **1128-1137** ; `importAudio` 1123-1179 → **1184-1240** ; `transcribe` 1235-1374 → **1385-1558** ; `correctTranscript` 1515-1558 → **1702-1745** ; `extractActions` (l. 390) 1600-1643 → **1787-1830**. Les sous-références internes (« l. 739-740 », etc.) sont à relire de même. La raison de `recordings.transcribe` dit déjà le paramètre `dropAudio` (relance 1) ; celle de `importTranscript` cite l. 1248-1323.
5. Partage du son d'une transcription importée : `src/backend/modules/recordings/shares.ts` (`preview`/`publish`, vers l. 1148) refuse aujourd'hui par « audio supprimé (conservation) » avant `audioEnvelopeOf` ; proposer le refus « Cette source est une transcription importée : elle n'a pas de son. » ; `src/renderer/features/recordings/RecordingShares.tsx` l. 266 : ne pas montrer « Partager l'audio… » quand `rec.source === 'transcript'`. Rien n'est partagé aujourd'hui ; seul le message et le bouton sont imprécis.
6. `tests/e2e/c2-transcription.spec.ts` (vers l. 150) **et `tests/e2e/local-stt.spec.ts` l. 100** (`card.getByRole('checkbox')` → 0) : l'attente « aucune case sur la carte du moteur du poste » devient fausse : la consigne ajoute la case « Ne pas garder le son après la transcription » (décochée). Proposition : attendre exactement cette case-là (`getByRole('checkbox')` → nom « Ne pas garder le son après la transcription », non cochée), et aucune autre. L'intention de ces essais et de `tests/unit-web/c2-panneau-etats.test.ts` (« ni aperçu ni case », l. 112-116) reste vraie : **aucune case d'accord** pour le moteur du poste (D-27) ; la case nouvelle n'est pas un accord mais un choix facultatif sur la conservation du son. `c2-panneau-etats` reste vert tel quel (la vue n'affiche la case que si le conteneur lui passe `onDropAudio`).
7. Export anonymisé (vérifié par une sonde : le nom saisi sort en clair) — classement de chaque colonne neuve :
   - `recordings.authorized_by` : **nom d'une personne** → `src/backend/modules/backup/anonymize.ts`, `PERSON_NAME_TABLE_COLUMNS` : `recordings: new Set(['authorized_by'])` ;
   - intervenants de `recording_transcripts.segments` (`segments[].speaker`) : **noms de personnes** (aujourd'hui en clair, comme le texte libre d'une transcription) : à traiter comme des noms ;
   - `recordings.source_kind`, `recordings.source_platform`, `recordings.authorized_on`, `recording_captures.gaps` : **techniques** ;
   - `recordings.audio_deleted_by` (déjà classée « nom ») porte, pour une ligne importée, le texte fixe « transcription importée (sans son) » ;
   - `tests/integration/sav-anon-inventaire.test.ts` ne classe pas les colonnes de `recordings` : y ajouter ce classement et un cas d'essai.
8. `tests/unit/f1a-classement-tables.test.ts` : rien (aucune table neuve).
9. Constat `src/backend/modules/sync/realign.ts` (lecture, `stationFileOwner`) : une ligne `recordings` au chemin vide ne correspond à aucun `files/recordings/<entrée>/%` ; elle ne fait retirer aucun fichier d'un autre projet et ne bloque rien. Aucun changement nécessaire.

## Phrases du guide pour la coordination

Aucune : seul le guide 09 est touché, et il est à cette tranche.

## Questions pour le propriétaire

- **RD-4a** : « Un compte rendu publié doit-il pouvoir être effacé au bout d'une durée ? Si oui, qui la fixe ? » Choix prudent retenu : conservé, jamais supprimé par Project OS (affichage seulement).

## Relance 1 (moment C, consigne `consignes/r1-sources-relance1.md` sur `1c1c948d1`, verdict « prête avec corrections »)

**Bloquants.**
- **B1 — son jamais supprimé après une transcription vide** : `service.ts` (bloc `dropAudio`) : si le texte est vide après retrait des blancs, le son est gardé et le Journal écrit « Son gardé : aucun propos reconnu » (action `audio_kept`, libellé « Son gardé après la transcription »). Essai d'intégration « texte vide » (serveur simulé rendant `''`). Mutation (garde retirée) : rouge.
- **B2 — intervalles des seules captures vivantes** : `CaptureGapsView` ne garde que `active`, `paused`, `interrupted` (et sans enregistrement). Essai d'écran : `aborted`, `discarded`, `finished`, `recovered` ne disent rien. Mutation : rouge.

**Non-bloquants.**
1. WebVTT : passage collé à l'en-tête coupé à sa ligne « --> » et lu ; cas unitaire. Mutation : rouge.
2. Dialogue : `ready` passé au dialogue ; « Importer » grisé et une phrase tant que l'accord n'est ni en vigueur ni prêt ; refus aussi dans le geste. Cas d'écran. Mutation : rouge.
3. CH-12 : `provenanceText` emploie `formatDateFr`.
4. Date d'autorisation : contrat `refine(isIsoDate)` ; formulaire `isIsoDate`. « 2026-13-45 » refusée (intégration, écran).
5. UTF-16 sans marque : caractère nul refusé en nommant la ligne ; cas unitaire. Mutation : rouge.
6. Cause vraie d'un son supprimé : `goneBy` dans `service.ts` (contrôle tardif, remise, `previewSend`/`transcribe`, `audioData`) et `shares.ts` (`audioEnvelopeOf`, aperçu) : « (conservation) » seulement pour la règle de conservation (texte inchangé, les essais existants le figent) ; « après la transcription, au choix de la personne » sinon ; transcription importée : « Cette source est une transcription importée : elle n'a pas de son. ». Nouvelle cause de la liste fermée : « audio supprimé après la transcription ».
7. Partage d'une transcription importée : `recordingShares.preview` (kind `audio`) refuse avec la phrase « sans son » (avant les contrôles d'équipe) ; `publish` passe par `audioEnvelopeOf` (même refus) ; « Partager l'audio… » masqué quand `rec.source === 'transcript'`. Cas d'intégration (chemin public `recordingShares.preview`) et cas d'écran (`ShareBlock`). Mutations : rouges.
8. Essais précisés : « projet clôturé » vise `FORBIDDEN` et « Ce projet est clôturé ou archivé : il est consultable mais plus modifiable. » pour la transcription et l'import ; la garde « sans son » de `redeemSendConsent` est atteinte avec un jeton valable (accord d'envoi écrit en base) : `VALIDATION`, message « sans son », cause `source sans son`.
9. `profiles.ts` : raison de `recordings.transcribe` complétée (`dropAudio`) ; recalage des numéros : passage n° 4.
10. Note : hash complet de `aa0a0fc5c…` ; classement anonymisation (passage n° 7) ; passage `local-stt.spec.ts:100` et intention de `c2-panneau-etats` (passage n° 6) ; effet du choix 5 et voie propre (`integrity.ts`).

**Commandes et résultats de la relance (Linux, historique complet, tête `ceefdfb32` puis cette note).**
- Essais de la tranche : **58 / 58** (unit import 20, intervalles 8, intégration 19, unit-web 11).
- Mutations de la relance, une à la fois : B1, B2, 1 (en-tête), 2 (« Importer » sans accord prêt), 5 (caractère nul), 7 (aperçu « sans son »), 7 (bouton masqué) : **toutes rouges** ; fichiers restaurés, arbre propre.
- `npx vitest run tests/unit/` : **774 fichiers, 11 426 verts, 7 rouges, 49 sautés**. Les 7 rouges sont des inventaires figés hors de mes fichiers : les 6 attendus (passages 1 et 2) et **`acces-lecture-seule-regle.test.ts`** (« toute écriture meetings.* ou recordings.* visant un projet est classée » : `recordings.importTranscript` n'est pas dans `MEETING_WRITES` de `src/core/access/partial-write.ts`, laissé inchangé par la consigne) → passage n° 10.
- `npx vitest run tests/unit-web/` (dont `history-libelles`) : **506 fichiers, 5 093 verts, 0 rouge**.
- `npx vitest run tests/integration/` : **1 070 fichiers, 10 291 verts, 1 rouge, 2 échecs attendus, 81 sautés**. Le rouge : **`acces-canaux-reunion.test.ts`** (G1, inventaire fermé des méthodes des réunions et enregistrements, `recordings.importTranscript` non classé) → passage n° 10.
- e2e voisins du § 5 et `local-stt` (11 fichiers, après `node scripts/build.mjs`) : **18 verts, 3 rouges** : `c2-transcription` et `local-stt` (la case nouvelle : `getByRole('checkbox')` → 1, passage n° 6) ; `w3-3-reunion-assistee` (préexistant, identique sur la base). `mandat-r1-sources` : 3 / 3.
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement.

**Passage n° 10 (nouveau, relevé par la suite complète).** `recordings.importTranscript` dans les inventaires d'accès des réunions :
- `src/core/access/partial-write.ts` : décider si elle rejoint `MEETING_WRITES` (comme `recordings.importAudio`, l. 74 ; ce serait l'ouvrir à un compte partiel) ou reste refusée par défaut (mon choix 9) ; dans les deux cas, `tests/unit/acces-lecture-seule-regle.test.ts` l. 65-76 (liste et total 39) doit suivre ;
- `tests/integration/acces-canaux-reunion.test.ts` l. 942 : ajouter `'recordings.importTranscript': 'recording',` (aucun élément du projet rendu, comme `importAudio`).

## Limites

- **Q12** : aucun vrai fichier de Teams, Zoom ou Meet importé ; aucun poste Windows ni micro réel ; faux micro Chromium et moteur factice seulement.
- `.txt` : le dernier passage horodaté a une durée nulle ; un `.txt` à un seul horodatage est traité « sans repère de temps » par le compte rendu (`hasTimings` faux) ; un horodatage sans deux chiffres (« 9:5:30 ») fait refuser le fichier. `.srt` : une ligne vide à l'intérieur d'un sous-titre est refusée ; les balises `<i>` ou `{\an8}` restent dans le texte.
- L'heure d'une interruption dépend de l'horloge du système de fichiers du poste.
- L'essai du refus du partage du son appelle `audioEnvelopeOf` directement (le chemin public `preview` exige un espace d'équipe autorisé) ; le chemin public refuse aussi, avec un autre message (passage n° 5).
- La case « Ne pas garder le son » n'est essayée qu'en rendu statique pour sa valeur par défaut de la vue ; le conteneur part de `false` (lecture du code) et l'e2e (e) la trouve décochée.
- Partage de la transcription d'une source importée : inchangé, hors V1.
