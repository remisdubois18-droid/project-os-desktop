# Consigne de la tranche r1-sources (mandat D-288, réunion à distance, vague 6)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r1-sources`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r1-sources.md`.
- Taille : L (trois étapes, un commit chacune au moins : 4.1 et 4.2, puis 4.3, puis 4.4 à 4.6).
- Passage au registre : CH-345.
- Cadrage : coordination, en lecture seule, sur `3a8b4169a`. Les numéros de ligne ci-dessous ont été lus sur cette révision :
  revérifie-les.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md` et dans le mandat) :
- **D-288, point 1** : « Pour une séance organisée par un tiers, proposer le rattachement d'une transcription autorisée avec ses
  horodatages si elle est disponible. »
- **D-288, point 2** : « Transcrire en français et associer chaque passage à la réunion, à son instant et, lorsque l'identité
  est fiable, à l'intervenant. […] Conserver l'auteur inconnu comme tel. »
- **D-288, point 4** : « Paramétrer la transcription, les accès aux sources et les durées distinctes de conservation de l'audio,
  du texte et du CR publié. […] Prévoir la transcription sans archivage durable du son lorsque le moteur le permet. […] Marquer
  l'intervalle manquant et ses conséquences. »
- **D-289 Q4** : la V1 est un poste Windows pour le chef de projet seul, sans serveur ni comptes. Lecture de la coordination :
  « l'import des transcriptions officielles d'une réunion tierce reste possible » (`docs/DECISIONS.md:297`). Rien pour des
  invités à distance.
- **R-31** (accords avant l'enregistrement et avant tout envoi externe ; conservation sans durée par défaut) : inchangée.

**Tranches parallèles.** r1-regen (CH-346) et r1-public (CH-347) avancent en même temps, sur des fichiers disjoints. Ne touche
pas à leurs fichiers : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/**`, `src/core/meetings/**`,
`src/renderer/features/meetings/**`, `src/main/public-screen.ts`, `src/renderer/public.tsx`. Tu es la seule tranche qui modifie
`src/core/contracts/api/recordings.ts`. Le guide 09 est à toi ; les phrases des deux autres tranches passent par la coordination.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Accord.** Importer une transcription exige l'accord d'enregistrement en vigueur de la réunion (le même geste qu'un import
  audio), **en plus** de la provenance saisie.
- **Aucune copie du fichier source.** Project OS garde seulement son nom, sa taille et son empreinte. Le texte suit la règle de
  conservation « Transcriptions ».
- **Locuteur.** Seulement quand le format le marque sans doute possible : la balise `<v Nom>` du WebVTT. Ailleurs, le locuteur
  reste inconnu (`speaker: null`) et le texte est gardé tel quel. Jamais un nom deviné.
- **Intervalles non recueillis.** Seulement ceux que Project OS mesure : pause, arrêt du périphérique, interruption. Une
  capture ancienne sans relevé ne fait rien dire. Jamais une heure inventée.
- **Son non gardé.** Case décochée par défaut. Le son est supprimé seulement après une transcription réussie et enregistrée.
- **Compte rendu publié (RD-4a).** Affichage seulement : « Compte rendu publié : conservé, jamais supprimé par Project OS ».
  Aucun effacement, aucun réglage.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Sources de la réunion : transcription d'un tiers importée avec sa provenance, propos non recueillis mesurés, son
non gardé ».

**Geste.**
- Claire a participé au COPIL d'un partenaire, tenu sur Teams. Elle a reçu le fichier `copil-partenaire.vtt`.
- Dans l'écran de la réunion, panneau « Transcription », elle clique « Importer une transcription… ».
- Elle choisit le fichier, puis indique : « Teams », « autorisée par Marie Martin (hôte) », « le 08/12/2026 ».
- Elle choisit « Le texte parlé », pose deux repères, génère le brouillon. Les propos sont sous chaque point. « Paul Durand »
  est nommé dans la transcription quand le fichier le dit.
- Sur sa propre réunion, elle met la capture en pause de 10:12 à 10:19. La carte de l'enregistrement dit « Propos non recueillis
  de 10:12 à 10:19 (pause) ».
- Elle transcrit en cochant « Ne pas garder le son après la transcription ». Le texte reste ; le son est supprimé.
- Dans « Réglages », elle lit : « Compte rendu publié : conservé, jamais supprimé par Project OS ».

**Lignes couvertes.** RD-1e ; RD-4f, partie collecte (intervalles mesurés et montrés) ; RD-4d ; RD-4a, affichage seulement.
UC-30, UC-31, UC-32.

**Non couvert ici** (écris-le dans ta note) :
- le locuteur dans le brouillon du compte rendu (le texte parlé l'écarte : `src/backend/modules/meetings/spoken.ts:41-49`) → R-2 ;
- la phrase « Propos non recueillis » dans le compte rendu → R-2 ;
- la transcription partielle après une annulation (RD-4g) → plus tard, avec AP-FINALISATION ;
- le son du poste (voix des autres participants entendues dans le casque) → hors tranche.

## 2. Fichiers attribués

**Code.**
- `src/core/contracts/api/recordings.ts` (ajout seul).
- `src/backend/modules/recordings/service.ts`.
- `src/backend/modules/recordings/index.ts` (gestionnaire de la méthode nouvelle, l. 197-227).
- `src/backend/modules/recordings/migrations.ts` (une migration ajoutée, après `recordings.0010`, l. 359-366).
- `src/backend/modules/recordings/shares.ts` (`audioEnvelopeOf`, l. 431-440, seulement : refus pour une source sans son).
- `src/core/recordings/transcript-import.ts` (neuf : lecteur pur).
- `src/core/recordings/collection-gaps.ts` (neuf : règle pure des intervalles et de leur phrase).
- `src/renderer/features/recordings/TranscriptionPanel.tsx`.
- `src/renderer/features/recordings/TranscriptImportDialog.tsx` (neuf).
- `src/renderer/features/recordings/RecordingsPage.tsx` : `RetentionBlock` et sa boucle (l. 88-214, 620-627), `TranscriptPanel`
  (l. 240), `RecordingCard` (l. 427 et suivantes). Annonce P-6 à AP-FINALISATION : faite par la coordination.
- `src/renderer/features/recordings/TranscribeStep.tsx` (case du son ; appel l. 401).
- `src/renderer/features/recordings/transcription-model.ts` (l. 208-212 : le même paramètre pour le moteur du poste).
- `src/renderer/features/recordings/MeetingRecordingPanel.tsx` (l. 150-158 seulement : cause « panne » de la pause).
- `src/renderer/features/recordings/r1-sources.css` (neuve, seulement si une règle de style est nécessaire : garde UI-SOMBRE).

**Droits et rejeu**, une entrée par méthode nouvelle, comme la tranche l3-6. La coordination fait les transferts P-6 depuis
EQUIPE-DROITS et SD, en pause.
- `src/core/access/catalog.ts` (près de `recordings.importAudio`, l. 817).
- `src/core/access/domains.ts` (clé `enregistrements:edit`, l. 192-195).
- `src/core/access/profiles.ts` (une raison près de l. 469 ; recalage, en texte seulement, des numéros de ligne de
  `recordings/service.ts` cités l. 468-476 si ton code les déplace).
- `src/backend/modules/sync/recovery-fields.ts` (entrée `station(STATION_RECORDING)`, près de l. 349).
- `src/core/journal/action-labels.ts` (l. 77-95, seulement pour une action nouvelle du Journal).

**Guide.** `docs/guide/09-reunions-enregistrements.md` : § « Enregistrer une réunion (facultatif) » (l. 308-370) et § « Transcrire
depuis l'écran de la réunion » (l. 372-450). Tu es le seul responsable du guide 09 pendant cette vague.

**Essais neufs.**
- `tests/unit/mandat-r1-sources-import.test.ts`, `tests/unit/mandat-r1-sources-intervalles.test.ts`.
- `tests/integration/mandat-r1-sources.test.ts`.
- `tests/unit-web/mandat-r1-sources-ecrans.test.ts`.
- `tests/e2e/mandat-r1-sources.spec.ts`.
- `tests/fixtures/mandat-r1-sources/` : fichiers fictifs (un `.vtt` façon Teams avec `<v Nom>`, un `.vtt` façon Zoom avec
  « Nom: » dans le texte, un `.srt`, un `.txt` horodaté, un `.txt` sans horodatage, un fichier mal formé).

**Note.** `docs/chantiers/mandat-autonomie/livraisons/r1-sources.md`.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule.**
- `src/backend/modules/meetings/spoken.ts:70-95` : le texte parlé lit toute transcription d'une ligne `recordings` de la réunion
  (jointure l. 76). Ton import doit y être lu tel quel, sans changer ce fichier (r1-regen).
- `src/backend/modules/meetings/service.ts:1415` : `hasTimings` vaut faux quand aucun passage n'a de durée.
- `src/backend/app/media-gate.ts` : inchangé.
- `src/backend/modules/providers/**`, `src/backend/stt-worker.ts` (AP-FINALISATION) : inchangés.
- `src/backend/modules/recordings/purge.ts` : `retryAudioPurges` (l. 30-61) appelé tel quel.
- `src/core/access/partial-write.ts:73-77` : inchangé. La méthode nouvelle reste refusée à un compte partiel (refus par défaut,
  règle 8 de l'en-tête). Écris-le comme choix.
- **`src/backend/modules/sync/realign.ts`, vérification en lecture** (`stationFileOwner`, l. 498 et suivantes ; son
  commentaire, l. 491-497, cite `recordings` et `recording_captures`). Une ligne
  `recordings` sans son (chemin vide, rien sous `files/recordings`) ne doit ni faire retirer un fichier d'un autre projet, ni
  bloquer le réalignement. Écris ton constat dans la note. Si un changement y est nécessaire, c'est un passage (zone SD).

**Passages à demander**, avec la valeur exacte dans ta note :
- `tests/unit/migrations-frozen.test.ts` : empreintes de ta migration dans `INTEGRATED` et `INTEGRATED_SOURCES`
  (près des l. 372-373 et 442).
- `tests/integration/sav-anon-inventaire.test.ts` et `src/backend/modules/backup/anonymize.ts` : classement de chaque colonne
  neuve. Le nom saisi de la personne qui a autorisé va dans `PERSON_NAME_TABLE_COLUMNS`. Les intervalles sont techniques.
- `tests/unit/f1a-classement-tables.test.ts` : seulement si une table neuve apparaît (le choix du § 4.2 n'en crée pas).
- Totaux figés des droits : `tests/unit/equipe-droits-g1a-compilation.test.ts`, `equipe-droits-s2b-totaux.test.ts`,
  `equipe-droits-s2c-liste.test.ts`, `equipe-droits-s2c-relecture.test.ts`. Donne chaque nombre avant et après.
- `docs/CONTRACTS.md` § 8 : la ligne proposée.
- Tout autre essai existant qui devient faux : n'y touche pas ; écris fichier, ligne, attente et raison.

## 4. Instructions d'implémentation

### 4.1 Lecteur pur (`transcript-import.ts`)

Une fonction prend le nom et les octets du fichier. Elle rend le format et les passages `{ startMs, endMs, text, speaker }`
(type `TranscriptionSegment`, `src/core/providers/catalog.ts:281-286`), ou un refus qui nomme la ligne fautive.
- Codage UTF-8 seulement, marque BOM acceptée. Autre codage : refus.
- `.vtt` : en-tête `WEBVTT` ; blocs `NOTE`, `STYLE` et `REGION` ignorés ; identifiant de bloc facultatif ; horodatage
  `hh:mm:ss.mmm` ou `mm:ss.mmm` ; réglages après l'horodatage ignorés ; `<v Nom>` donne le locuteur ; les autres balises sont
  retirées du texte.
- `.srt` : numéro, `hh:mm:ss,mmm --> hh:mm:ss,mmm`, texte.
- `.txt` : une ligne qui commence par `hh:mm:ss` ou `[hh:mm:ss]` ouvre un passage. Sans aucun horodatage : un seul passage avec
  `startMs = endMs = 0`, que le texte parlé traite comme « sans repère de temps ».
- Passages rangés par début. Fin avant début : refus. Texte vide : passage ignoré.
- Bornes : celles de la correction, 20 000 passages et 500 000 caractères (`recordings.ts:186-196`). Fichier de 10 Mio au plus
  (choix à confirmer).
- Aucune bibliothèque nouvelle.

### 4.2 Stockage : une ligne `recordings` sans son

Raison : le texte parlé, la correction, l'extraction et la conservation « Transcriptions » marchent alors sans changement.
Aujourd'hui, le stockage impose un son : `recordings.file_path` et `consent_id` sont NOT NULL ; `recording_transcripts.recording_id`
et `send_consent_id` aussi (`migrations.ts:40-79`) ; le genre d'un accord est `recording` ou `external_send` (l. 23).

Migration `recordings.0011_sources`, tables propres au poste, ajout seul :

```sql
ALTER TABLE recordings ADD COLUMN source_kind TEXT;      -- NULL : un son ; 'transcript' : transcription importée, sans son
ALTER TABLE recordings ADD COLUMN source_platform TEXT;  -- Teams, Zoom, Meet ou Autre (texte court saisi)
ALTER TABLE recordings ADD COLUMN authorized_by TEXT;    -- qui a autorisé la collecte (nom saisi)
ALTER TABLE recordings ADD COLUMN authorized_on TEXT;    -- date de l'autorisation (AAAA-MM-JJ), facultative
ALTER TABLE recording_captures ADD COLUMN gaps TEXT;     -- intervalles mesurés (JSON) ; NULL : aucun relevé
```

Des colonnes simples plutôt qu'un JSON pour la provenance : l'export anonymisé traite ainsi le nom.

**Méthode `recordings.importTranscript`** : paramètres `{ meetingId, sourcePath, platform, authorizedBy, authorizedOn?, language? }` ;
résultat `RecordingSummary`. Premier niveau, comme `importAudio` (`sources: ['sourcePath']`).
- Projet modifiable (`assertProjectWritable`) et accord d'enregistrement en vigueur (`requireRecordingConsent`), sinon refus et
  rien n'est écrit.
- Ligne `recordings` : `source_kind = 'transcript'` ; nom, taille et empreinte du fichier source ; type selon le format
  (`text/vtt`, `application/x-subrip`, `text/plain`) ; `file_path` vide (aucune copie) ; `consent_id` = l'accord en vigueur.
- Ligne `recording_transcripts`, version 1 : texte et passages ; `provider_label` « Import (Teams) » ; `model` = le format ;
  `destination` « aucune (fichier importé) » ; `send_consent_id` = le même accord. Ne crée aucun accord d'envoi.
- Une seule transaction. Journal : action `imported` (elle existe), résumé « Transcription « … » importée (Teams, autorisée
  par …) ».

**Gardes pour une ligne sans son.** Chaque refus dit : « Cette source est une transcription importée : elle n'a pas de son. »
- `previewSend`, `transcribe`, `audioData`, `redeemSendConsent` (`service.ts` l. 1206-1504) : refus.
- Conservation « Audio » : la ligne n'est jamais candidate (`retentionItems`, l. 345-361). Aucune ligne `recording_audio_purges`
  pour elle : sinon `retryAudioPurges` échouerait à chaque ouverture.
- Partage du son (`shares.ts:431-440`) : refus. Partage de la transcription : inchangé (hors V1 ; écris la limite).
- Correction (`correctTranscript`) et extraction : inchangées ; elles doivent marcher sur une transcription importée.

**Contrat** (ajout seul) : `recordings.importTranscript` ; `RecordingSummary.source?: 'audio' | 'transcript'` ;
`RecordingSummary.provenance?: { platform: string; authorizedBy: string; authorizedOn: string | null } | null`.

**Écran.**
- Bouton « Importer une transcription… » à côté de « Importer un fichier audio… » (`TranscriptionPanel.tsx:106-117`).
- Même règle d'accord au premier geste que l'import audio (`ensureConsent`, l. 68-72).
- Dialogue : fichier, plateforme, « Autorisée par », date. Refus dit dans le dialogue, sans le fermer.
- Carte : badge « Transcription importée (sans son) » et provenance ; aucune étape « Transcrire » (aujourd'hui elle est montrée
  quand le son n'est pas supprimé, `RecordingsPage.tsx:451`).
- Locuteur montré dans la transcription (`TranscriptPanel`, l. 240) ; « Locuteur inconnu » n'est jamais écrit à la place du texte.

### 4.3 Intervalles non recueillis (RD-4f, partie collecte)

Aujourd'hui, l'heure d'une pause n'est qu'en mémoire (`pausedAt`, `service.ts:240`, `856`), et `recording_captures` ne garde
aucun intervalle (`migrations.ts:109-128`).
- Pause (`pauseCapture`, l. 850-863) : ajoute à `gaps` `{ kind: 'pause' | 'panne', from: <heure>, atMs: <durée déjà captée> }`.
- Reprise (l. 865-883) : ferme l'intervalle ouvert avec `to`.
- Cause « panne » : paramètre facultatif `cause: 'device'` de `recordings.pauseCapture` (ajout seul). Il n'est envoyé que par
  l'arrêt du périphérique (`MeetingRecordingPanel.tsx:150-158`, qui appelle déjà `pauseCapture`).
- Interruption (`markInterruptedCaptures`, l. 1033-1064) : `{ kind: 'interruption', from: null, atMs }`. Un intervalle resté
  ouvert garde `to: null`.
- Règle pure `collection-gaps.ts` : la phrase, par exemple :
  - « Propos non recueillis de 10:12 à 10:19 (pause) » ;
  - « Propos non recueillis à partir de 10:12 (capture interrompue) » ;
  - « Propos non recueillis après 00:42:10 d'enregistrement (capture interrompue) » quand l'heure manque.
  Une seule règle : R-2 la reprendra pour le compte rendu (CH-12).
- Contrat (ajout seul) : `CaptureSummary.gaps?` et `RecordingSummary.gaps?` (les intervalles de la capture qui a produit
  l'enregistrement).
- Écran : la capture en cours et la carte de l'enregistrement listent les intervalles.

### 4.4 Son non gardé (RD-4d)

- `recordings.transcribe` reçoit `dropAudio?: true` (ajout seul).
- Seulement après la transaction qui enregistre la transcription (`service.ts` l. 1326-1352) : demande de purge
  (`recording_audio_purges`, `run_id` NULL), `audio_deleted_at` et `audio_deleted_by`, puis `retryAudioPurges`.
- Jamais après un échec, une annulation ou un résultat non conservé (l. 1300-1324).
- Refus avant l'envoi si un partage du son de cet enregistrement est publié (`recording_shares`).
- Journal : une ligne « Son supprimé après la transcription (choix de la personne) ».
- Écran : case « Ne pas garder le son après la transcription », décochée, dans l'étape « Transcrire » (`TranscribeStep.tsx` ;
  moteur du poste : `transcription-model.ts:208-212`).
- Le badge de la carte dit « Son supprimé après la transcription », et non « Audio supprimé (conservation) »
  (`RecordingsPage.tsx:449`). Contrat : `RecordingSummary.audioDeletedBy?: 'retention' | 'after_transcription'`.

### 4.5 Conservation du compte rendu publié (RD-4a)

- Dans « Réglages », sous les deux blocs de conservation (`RecordingsPage.tsx:620-627`), une ligne en lecture : « Compte rendu
  publié : conservé, jamais supprimé par Project OS. Ses versions publiées sont figées. »
- Aucune méthode, aucun réglage, aucun effacement.
- Écris dans ta note la question au propriétaire : « Un compte rendu publié doit-il pouvoir être effacé au bout d'une durée ? Si
  oui, qui la fixe ? ».

### 4.6 Droits et rejeu

- `recordings.importTranscript` : `w('Importer une transcription', 'recordings', item('meetingId'), { sources: ['sourcePath'] })`,
  dans `enregistrements:edit` ; raison dans `profiles.ts` ; `recovery-fields.ts` : `station(STATION_RECORDING)`.
- Les autres changements sont des paramètres ajoutés : aucune entrée nouvelle.
- Suis `recordings.importAudio` partout où il paraît dans `src/core/access/**` (grep). Nomme chaque endroit dans ta note.
- Aucune capacité nouvelle.

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.

**Unitaire** `tests/unit/mandat-r1-sources-import.test.ts` :
- VTT façon Teams avec `<v Nom>` (locuteur) ; VTT façon Zoom avec « Nom: » dans le texte (locuteur nul, texte intact) ;
  horodatages au-delà d'une heure ; blocs `NOTE` et `STYLE` ; BOM ; fins de ligne CRLF ;
- SRT (virgule) ; TXT horodaté ; TXT sans horodatage (un passage, `startMs = endMs = 0`) ;
- horodatage illisible (la ligne est nommée) ; fin avant début ; bornes ; fichier vide ; codage non UTF-8.

**Unitaire** `tests/unit/mandat-r1-sources-intervalles.test.ts` : pause fermée ; pause ouverte puis interruption ; panne ;
interruption sans heure ; phrases exactes.

**Intégration** `tests/integration/mandat-r1-sources.test.ts`, par les appels publics :
- sans accord, ou accord retiré : refus, rien n'est écrit ;
- import : une ligne et une version 1 avec provenance ; `meetings.minutesSource` la propose ; le brouillon « texte parlé » la
  reprend par point ;
- refus sur les quatre chemins du son et sur le partage du son ; conservation « Audio » : jamais candidate ; « Transcriptions » :
  effacée ;
- correction et extraction marchent sur une transcription importée ;
- pause, reprise, panne, interruption (fermeture puis réouverture de l'espace) : intervalles relus ;
- son non gardé : supprimé après un succès ; gardé après un échec, une annulation ou un refus tardif ; refusé si le son est
  partagé ; projet clôturé : refus ;
- espace d'équipe simulé : un compte sans droit d'écriture sur les enregistrements est refusé.

**Écrans (unit-web)** `tests/unit-web/mandat-r1-sources-ecrans.test.ts` : dialogue (champs exigés, refus dit) ; carte (badge,
provenance, aucune étape « Transcrire ») ; phrase des intervalles ; ligne de conservation ; case du son décochée.

**e2e** `tests/e2e/mandat-r1-sources.spec.ts` :
- (a) Import du VTT fictif, « Le texte parlé », deux repères, brouillon : passages sous chaque point ; provenance visible.
- (b) Panne : fichier mal formé, refus qui nomme la ligne, rien d'ajouté.
- (c) Faux micro (comme `recordings-micro.spec.ts`) : capture, pause, reprise, arrêt ; « Propos non recueillis de … à … ».
- (d) Fermeture brutale pendant une capture (comme `audit-audio-interruption.spec.ts`), puis réouverture : capture interrompue et
  intervalle dit ; la transcription importée et sa provenance sont toujours là.
- (e) Transcription simulée avec « Ne pas garder le son » : « Son supprimé après la transcription », le texte reste.
- (f) « Réglages » : la ligne du compte rendu publié.

**Mutations**, une à une : balise `<v>` ignorée ; accord non exigé ; ligne sans son candidate à la conservation audio ; son
supprimé avant l'enregistrement de la transcription ; intervalle fermé sans `to` ; refus du partage du son retiré.

**Essais voisins à rejouer.**
- unit : `recordings`, `c1-texte-parle`, `c2-*`, `local-stt`, `access-recording-shares`, `recordings-shares-declaration`,
  `access`, `t12-historique-texte`, `recovery-fields-ecrans`, `migrations-frozen` et `equipe-droits-*` (rouges attendus :
  passages).
- unit-web : `recordings-*`, `c2-*`, `c1-compte-rendu-choix`.
- intégration : `recordings*`, `c1-*`, `c2-*`, `d229-capture-*`, `fin-a-accord-retire`, `audit-audio-purge`,
  `recovery-fields-inventory`, `sav-anon-*`, `f1a-*`, `meetings`, `equipe-droits-*`.
- e2e : les tiens, `recordings`, `recordings-micro`, `recordings-shares`, `audit-audio-interruption`, `c2-transcription`,
  `c1-compte-rendu-choix`, `fin-b2-transcription-externe`, `fin-b2-transcription-locale`, `w3-3-reunion-assistee`.
- `node docs/guide/verifier-guide.mjs`.

**Recette réelle** : vrais fichiers de Teams, Zoom et Meet, poste Windows, micro. « À qualifier » (Q12).

## 6. Contrat, migration, droit, taille

- **Contrat** `recordings.ts`, ajout seul : `recordings.importTranscript` ; `transcribe.dropAudio?` ; `pauseCapture.cause?` ;
  `RecordingSummary.source?`, `provenance?`, `gaps?`, `audioDeletedBy?` ; `CaptureSummary.gaps?`.
- **Migration** : une, `recordings.0011_sources`, ajout seul, tables propres au poste. Empreintes dans ta note.
- **Droit** : une méthode d'écriture nouvelle, rangée avec `recordings.importAudio`. Aucune capacité nouvelle.
- **Taille : L.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats, choix à confirmer, passages, phrases du guide reçues,
   question RD-4a, limites.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
