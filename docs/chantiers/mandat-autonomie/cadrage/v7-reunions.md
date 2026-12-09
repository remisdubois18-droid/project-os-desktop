> **Cadrage de la coordination (lecture seule, 2026-12-09, sur `0ff51043f`).** Les réponses du propriétaire D-298 à D-304
> (`docs/DECISIONS.md`, 2026-12-09) prévalent sur les options et questions de ce texte. La consigne de chaque tranche
> (`consignes/<code>.md`) prévaut sur les propositions qui suivent ; les numéros de ligne sont à revérifier.

# Cadrage de la vague 7 — réunions (R-2, RD-1a, RD-2g, RD-1b)

Lecture seule de `/home/user/wt-mandat`, branche `claude/mandat-autonomie-cp`, tête `0ff51043f` (2026-12-09).
`git fetch --all --prune` fait. Aucun essai, aucun build, aucun fichier du dépôt modifié.
Légende : **[F]** fait vérifié (code ou document lu) · **[D]** décision confirmée · **[P]** proposition de ce cadrage ·
**[H]** hypothèse · **[O]** point ouvert.

---

## 0. En bref

- [F] Rien n'existe pour RD-2c, RD-3c (instant et passage), RD-3a (suivi), RD-1a, RD-1b (micro, son, lien) ni RD-2g.
  Ni sur la tête, ni sur les 135 branches distantes non intégrées.
- [F] r1-sources livre la matière : intervalles mesurés (`collection-gaps.ts`, avec `atMs`) et intervenant des passages
  importés. Le compte rendu les perd : `SpokenSegment` n'a pas d'intervenant et `parseSegments` le jette.
- [F] r1-regen rend sûr un changement de forme du texte parlé : la régénération garde les corrections.
- [F] B-1, B-4 et r1-public donnent la console : point courant, diapositive, pièce projetée, état de la collecte.
  Mais la console n'écrit rien dans l'espace. Sa mémoire de reprise est dans le stockage local du poste.
- [F] Deux verrous de règle :
  1. le micro n'est ouvert que pendant une capture armée (`media-gate.ts`). Un test du micro « avant la séance »
     demande une règle nouvelle (question Q2) ;
  2. la transcription du poste passe par l'écran (décodage du son) et par un clic qui vaut accord
     (`transcribeOnPoste`). La lancer d'office à la clôture est la question R-31 (question Q1).
- [P] Quatre tranches, en deux temps :
  - **vague 7** : A `r2-seance` (L) en parallèle de D `r3-micro` (M) ;
  - **vague 7 bis**, après intégration de A et D : B `r2-source` (M) en parallèle de C `r3-avant` (L).
  - Fichiers deux à deux disjoints dans chaque temps. Seule exception : une entrée par méthode neuve dans les fichiers
    de droits et de rejeu (modèle P-6 de l3-6 et r1-sources), lignes distinctes.
- [F] Chevauchements :
  - aucun fichier commun avec J4 ni avec les suites du Studio (D1 à D4) ;
  - avec S36-a : `anonymize.ts`, `backup/export.ts`, `sav-anon-inventaire` (passages à ordonner), plus une règle
    croisée : ni note privée ni lien d'accès dans le dossier du projet ;
  - RD-0e et RD-4g touchent `media-gate` et `recordings` : pas dans la même vague que D.

---

## 1. Faits vérifiés

### 1.1 Ce que les tranches déjà intégrées apportent

**r1-sources (CH-345)**
- [F] Type `CollectionGap { kind, from, to, atMs }` : `src/core/contracts/api/recordings.ts:337-348`. Porté par
  `RecordingSummary.gaps` (l. 371) et `CaptureSummary.gaps` (l. 458). `CaptureSummary.startedAt` : l. 447.
- [F] Colonnes : `recording_captures.started_at`, `recording_id` (`src/backend/modules/recordings/migrations.ts:109-127`) ;
  `recording_captures.gaps` (`recordings.0011_sources`, l. 368-381).
- [F] Règle unique des phrases : `gapSentence`, `gapSentences` (`src/core/recordings/collection-gaps.ts:52-68`).
  Commentaire : « le compte rendu la reprendra (tranche R-2) » (l. 3-4).
- [F] Guide 09, l. 399-400 : « Le compte rendu ne reprend pas encore ces phrases. »
- [F] Intervenant d'un VTT : `<v Nom>`, seulement si une seule voix dans le passage (`src/core/recordings/transcript-import.ts:92-102`).
  Ailleurs `speaker: null`.
- [F] « Nom : texte » est montré dans la transcription seulement (`src/renderer/features/recordings/RecordingsPage.tsx:257-292`).
- [F] Champ `TranscriptionSegment.speaker` : `src/core/providers/catalog.ts:281-285`. Le moteur du poste le rend toujours
  `null` (`src/backend/modules/providers/localEngine.ts:24`).
- [F] Point laissé ouvert par r1-sources : les noms des intervenants des passages ne sont pas relevés par l'export anonymisé
  (note `livraisons/r1-sources.md`, passage 7).

**Perte de l'intervenant et des lacunes dans le compte rendu**
- [F] `SpokenSegment { startMs, endMs, text }`, sans intervenant : `src/core/meetings/spoken.ts:24-28`.
- [F] `parseSegments` ne garde que ces trois champs : `src/backend/modules/meetings/spoken.ts:41-53`.
- [F] `readSpokenTranscripts` ne lit pas `recording_captures` (ni heure de début, ni intervalles) : même fichier, l. 70-101.
- [F] Texte parlé du brouillon : `spokenBlock` (`src/core/meetings/minutes.ts:60`), blocs « faits » (l. 155-167) et
  « incertains » (l. 190-196).

**r1-regen (CH-346)**
- [F] `mergeRegeneratedSections` (`src/core/meetings/merge.ts:113`) reprend `mergeMinutesSections` (l. 47).
  Base durable `generated_sections` (`meetings.0006`, `src/backend/modules/meetings/migrations.ts:170-177`).
  `MinutesDraft.regenerationBase` : `src/core/contracts/api/meetings.ts:211-215`.
- [F] Conséquence pour R-2 : un brouillon corrigé garde ses corrections si le texte parlé change de forme.

**B-1, B-4, r1-public (console de séance)**
- [F] État local de la console : point, minuteur, position des diapositives (`src/renderer/features/meetings/SessionConsole.tsx:170-185`).
  Changement de point : `go()` (l. 326-330). Volet des diapositives : `onPosition={setSlidePos}` (l. 290).
- [F] Mémoire de reprise (B-1) dans le stockage local `project-os.meetings.seance.<réunion>`, sans expiration
  (l. 45-128). Jamais dans l'espace.
- [F] En-tête : « aucune donnée n'est enregistrée par la console » (l. 2-3) ; r1-public : « La console n'écrit toujours
  rien » (l. 15-17). Guide 09, l. 80-81 : « rien n'en est enregistré dans la réunion ».
- [F] État de la collecte lu par `callIfAllowed('recordings.captures')` (l. 137-145), relu sur les événements `recording*`
  (l. 200).
- [F] B-4 : pièce projetée et diapositive à l'instant (`presentedNow`, `src/renderer/features/meetings/SlidesPane.tsx:62-78`).
  Gardées avec la proposition (`PresentedSource`, `meetings.ts:166-178` ; paramètre `createProposal.presented`, l. 511 ;
  relecture `presentedByProposal`, `src/backend/modules/meetings/service.ts:536`). Affichées dans « Version présentée »
  (`MeetingView.tsx:33-46`). Un document du projet projeté n'a pas de version (choix B-4).

### 1.2 Par ligne du registre

**RD-2c — repères de séance automatiques**
- [F] Repères posés à la main seulement : `meetings.setSpokenMark` (`meetings.ts:528` ; `service.ts:1513-1540`).
- [F] Un repère par point et par enregistrement : clé `(agenda_id, recording_id)` de `meeting_spoken_marks`
  (`migrations.ts:156-165`). Table propre au poste (`src/backend/modules/meetings/index.ts:160`), méthode non captée (l. 158).
- [F] `MinutesSourceInfo.marks` n'a pas d'origine (`meetings.ts:371`).
- [F] Les repères entrent dans l'empreinte de la source (`src/core/meetings/fingerprint.ts:25-33`) : un repère ajouté fait
  dire « Données modifiées depuis la génération ».
- [F] Guide 09, l. 190 : « Aucune donnée ne relie encore un point de l'ordre du jour à un instant de l'audio ».
- [F] La conversion heure → instant de l'enregistrement est possible avec `started_at` et `gaps[].atMs`. Aucune fonction
  ne la fait (recherche dans `src`).

**RD-3c — source exacte d'une proposition**
- [F] Extrait d'une note montré sans instant : `src/renderer/features/meetings/ReviewPanel.tsx:137-142`.
- [F] Citations de l'assistant : table propre au poste `recording_excerpts`, écrite par `providers/service.ts:1086,1139`
  (zone AP-FINALISATION). Rendue `{ proposalId, excerpt, createdAt }`, sans instant (`recordings.ts:428`). Affichée par
  `src/renderer/features/recordings/TranscriptExcerpts.tsx:9-23`.
- [F] `recordings.transcript` rend déjà les passages avec leurs instants et intervenants (`recordings.ts:420-428`).
- [F] Version présentée : seulement pour une proposition faite pendant la projection d'une pièce de la réunion (B-4).

**RD-3a — suivre le traitement qui produit le brouillon**
- [F] Brouillon synchrone à la clôture : `generateMinutesOnClosure` (`service.ts:1585-1600`), appelé dans la transaction
  de `items.transition` (`index.ts:131`). Rien d'autre n'est enchaîné.
- [F] Transcription du poste : `transcribeOnPoste` (`src/renderer/features/recordings/transcription-model.ts:191-221`).
  Décodage dans l'écran, aperçu, puis `consent: true`. Commentaire : « la phrase près du bouton tient lieu de case »
  (l. 186-189). Elle ne peut donc pas tourner dans le service seul.
- [F] Avancement : `recordings.transcriptionProgress` (`recordings.ts:178`). Annulation : rien gardé (guide 09, l. 486).
- [F] Extraction des actions à part : `recordings.extractActions` (`recordings/service.ts:1787`).
- [F] L'onglet Compte rendu n'a aucun état de traitement (`MinutesPanel.tsx` : `MinutesMode`, `DraftEditor`, versions).
- [D] D-27 (R-31) : « aucun enregistrement ni envoi externe par défaut » (`docs/DECISIONS.md:35`).

**RD-1a — modalité et lien d'accès**
- [F] `meetings.schedule` n'a ni modalité ni lien (`meetings.ts:406-421`). `meeting_details` n'a pas de colonne
  (`migrations.ts:11-18`). `MeetingDetail` non plus (`meetings.ts:284`).
- [F] « joinUrl, onlineMeeting, lien d'accès, modalité » : aucun résultat dans `src` ni dans les branches.
- [F] Briques réutilisables : `safeRichLink` (https, http signalé, mailto ; `src/core/domain/rich-text-links.ts:36-56`) ;
  `shell.openExternal` avec confirmation (`src/main/shell-handlers.ts:96-113`, droit « toujours », `catalog.ts:190`).
- [D] D-289 Q4 : la salle à distance avec invités par Internet est hors V1.

**RD-1b — bloc « Avant la séance »**
- [F] Préparation : « Répéter avant la séance » (pièces, écran de projection), `PreparationPanel.tsx:284-399`.
  Ni lien, ni micro, ni son, ni moteur.
- [F] Micro : `getUserMedia` seulement dans la capture (`MeetingRecordingPanel.tsx:142`). Aucun `AnalyserNode` dans `src`
  (seul un `AudioContext` de décodage, `decodeAudio.ts:16-37`).
- [F] Garde : micro refusé par défaut, accordé seulement pendant une capture armée par le module `recordings`
  (`src/backend/app/media-gate.ts:1-7, 56-60`). Armement au seul démarrage d'une capture (`recordings/service.ts:809`).
  Décision par le processus principal (`src/main/main.ts:446-450`).
- [F] Moteur : `providers.localEngine` lisible (`catalog.ts:712`) ; `engineView` (`transcription-model.ts:34`) et
  `EngineStatusView` (`EngineStatus.tsx`) déjà utilisés par `TranscriptionPanel.tsx:52`.
- [F] Rôles : colonne « Rôle » des participants (`Participants.tsx:58,71,119`) ; reprise de la réunion précédente (B-4,
  `PreparationPanel.tsx:39-58`).

**RD-2g — notes privées de l'animateur**
- [F] Aucune notion de note privée (recherche dans `src` et les branches).
- [F] Les notes vont partout aujourd'hui :
  - brouillon : `minutes.ts:155-167, 190-196` ; empreinte : `fingerprint.ts:43-44` ;
  - copie invité : notes et brouillon (`src/core/meetings/guest.ts:84-91, 110-112`) ;
  - Journal, texte avant et après : `service.ts:707-716` (`notes_updated`), `803-845` (`agenda_updated`) ;
  - recherche : `src/backend/modules/search/sources.ts:25-26, 52-54` ;
  - réplication : `index.ts:154` ; journal d'opérations (`recovery-fields.ts:137, 141`, classées `whole`) ;
  - « Proposer… » préremplit l'extrait avec la note : `SessionPanel.tsx:47, 81`.
- [F] Notes de l'orateur : déjà jamais à l'écran public (guide 09, l. 105).
- [F] `meetings.get` est lu par d'autres modules (`recordings/service.ts:511`, `recordings/shares.ts:412,452`,
  `access/service.ts:232`). Une note privée ne doit donc pas entrer dans `MeetingDetail`.
- [D] D-289 Q4 : invités hors V1. SUIVI, ligne RD-2g : « parties invités hors V1 ».

**RD-4g — transcription interrompue (rappel, hors de ce découpage)**
- [F] Annulation : rien gardé (guide 09, l. 486). Le moteur ne rend que l'avancement, pas de passages partiels
  (`localEngine.ts:31, 148-151`). Zone AP-FINALISATION et `stt-worker.ts`.

### 1.3 Droits, essais figés, export
- [F] Catalogue des réunions : `src/core/access/catalog.ts:335-359`.
- [F] `MEETING_WRITES` : 40 méthodes (`src/core/access/partial-write.ts:34-79`), liste figée par
  `tests/unit/acces-lecture-seule-regle.test.ts:65-76`.
- [F] Inventaire fermé G1 : `tests/integration/acces-canaux-reunion.test.ts:877-991`.
- [F] Totaux : 683, « rubrique reunions » 38 (`tests/unit/equipe-droits-s2b-totaux.test.ts:30-36`) ; écritures réunions 37
  (`equipe-droits-s2c-liste.test.ts:18`).
- [F] Export anonymisé : inventaire fermé des tables (`tests/integration/sav-anon-inventaire.test.ts:51-57`) ;
  `PERSON_NAME_TABLE_COLUMNS` (`src/backend/modules/backup/anonymize.ts:203-223`) ; `STATION_ONLY_TABLES` :
  « jamais dans un export, complet ou anonymisé ; la sauvegarde complète les garde, et l'écran de sauvegarde le dit »
  (`src/backend/modules/backup/export.ts:54-60`).
- [F] Fichier du projet : une table propre au poste n'y entre jamais (`tests/unit/f1a-classement-tables.test.ts:53-56`).
- [F] Attentes figées que R-2 rendra fausses : `tests/integration/mandat-r1-sources.test.ts:181-182` et
  `tests/e2e/mandat-r1-sources.spec.ts:128-129`. Le VTT fictif porte `<v Marie Martin>` et `<v Paul Durand>`
  (`tests/fixtures/mandat-r1-sources/copil-partenaire.vtt:7-12`).

### 1.4 Branches distantes non intégrées
- [F] 135 branches. `git grep` dans `src` de « createAnalyser, journal de séance, sessionLog, joinUrl, onlineMeeting,
  lien d'accès, note privée, privateNote, vu-mètre » : aucun résultat.
- [F] Celles qui touchent les réunions ou les enregistrements datent d'avant le 2026-10-15 (chantiers C, K, M, SEC, UI…).
- [F] Aucune branche `claude/mandat-*` non intégrée. S36-a et J4 ne sont pas commencées.

---

## 2. Gestes, critères d'acceptation, décidé et ouvert

### RD-2c — repères de séance horodatés (tranche A)
- **Geste.** Claire ouvre la Tenue, démarre l'enregistrement, projette « COPIL-v2.pdf ». Elle passe au point suivant
  (**Suivant**, Page suivante, télécommande) et change de diapositive. Elle arrête et conserve, puis transcrit.
  Dans **Compte rendu → Le texte parlé** : « 4 points sur 4 ont un repère (3 posés par la séance) ». Chaque repère dit
  « commence à 12:30 — posé par la séance (passage au point à 10:14) » avec **Retirer le repère**.
- **Critère.**
  - Journal écrit pendant la Tenue : heure, point courant, pièce de la réunion projetée (nom, empreinte), diapositive.
    Ni note, ni titre, ni image.
  - Un repère par point : première entrée dans le point après le début de la capture. Point courant au début de la
    capture : repère à 0:00.
  - Heure convertie en instant de l'enregistrement, pauses retirées (`started_at`, `gaps[].atMs`).
  - Repère manuel jamais remplacé. Repère retiré jamais reproposé, même après relance de l'application.
  - Aucun repère après une interruption sans heure, ni au-delà de la fin du texte.
  - Aucun repère pour un son importé ou une transcription importée ; l'écran le dit.
  - La console n'arrive pas à écrire : la séance continue, rien n'est bloqué.
- **Décidé.** [D] Registre : « repères proposés automatiquement, que la personne peut retirer » ; plan : « repères
  manuels gardés ». D-42 (points et diapositives indépendants). D-289 Q4 (poste seul).
- **Ouvert.** [O] Point revisité : un seul repère par point (clé de la table) ; [P] la première entrée compte, le texte
  d'un retour va au point d'avant (limite écrite). [O] Durée de garde du journal ([P] avec la réunion, aucune donnée
  vocale). [O] Document du projet projeté : sans version (choix B-4 gardé).

### Intervenant et « Propos non recueillis » dans le compte rendu (tranche A)
- **Geste.** Claire importe le VTT d'un COPIL Teams (r1-sources) ou capte la séance, choisit **Le texte parlé**, génère.
  Sous « 2. Budget » : « Texte parlé : Paul Durand : Le budget révisé est prêt… ». Au point concerné :
  « Propos non recueillis de 10:12 à 10:19 (pause) ».
- **Critère.**
  - Intervenant repris seulement quand le passage le porte. Changement d'intervenant : nouveau paragraphe « Nom : ».
    Jamais « inconnu ».
  - Phrase d'intervalle = `gapSentence` (une seule règle, CH-12), placée par `atMs` comme un passage ; interruption à la
    fin du point courant.
  - Un brouillon corrigé garde ses corrections à la régénération (r1-regen).
- **Décidé.** [D] RD-4f : « au point concerné ; aucun propos inventé ». Choix r1-sources n° 3 (intervenant du seul `<v>`).
- **Ouvert.** [P] Seulement en mode « texte parlé » ; « Mes notes » inchangé. [O] Noms des intervenants à l'export
  anonymisé (passage SAV, section 4).

### RD-3c — source exacte d'une proposition (tranche B)
- **Geste.** Onglet **Propositions** : « Source : proposée à 10:21, à 0:07:12 de l'enregistrement, point « Budget »,
  pendant COPIL-v2.pdf, diapositive 4 (empreinte 3f2a…) — **Lire le passage** ». Le lien ouvre le texte parlé à ce
  passage. Action extraite par l'assistant : dans la transcription, « Citations des actions extraites » ajoute
  « 0:12:30–0:12:41 · diapositive 4 de COPIL-v2.pdf · Lire le passage ».
- **Critère.**
  - Instant jamais inventé : « instant inconnu » avant la capture ou dans une interruption sans heure.
  - Passage = passages qui couvrent l'instant. Citation retrouvée dans la version citée, sinon « passage non retrouvé
    dans la version n ».
  - Version de la pièce = empreinte au moment, lue dans le journal de A.
  - Citations toujours propres au poste (Q3, ADK9-6). Transcription vidée par la conservation : rien.
- **Décidé.** [D] D-08 ; B-4 (pièce de la réunion seulement).
- **Ouvert.** [P] Fenêtre du passage autour d'un instant (par exemple ± 15 s), à confirmer.

### RD-3a — suivre le traitement depuis la réunion (tranche B)
- **Geste.** Après la clôture, onglet **Compte rendu**, bloc « Préparer le compte rendu » :
  1. Enregistrement : conservé (12 min) ;
  2. Transcription : à faire (**Transcrire sur ce poste**), en cours 42 % (**Annuler**), faite (v1), ou échec (motif,
     **Réessayer**) ;
  3. Repères : 4 sur 4 (3 par la séance) ;
  4. Brouillon : tiré de vos notes à 10:45 — **Régénérer avec le texte parlé** ;
  5. Actions : **Extraire les actions** (facultatif, assistant).
  Selon Q1 : soit la transcription part seule à la clôture, soit un seul clic **Transcrire et préparer le brouillon**.
- **Critère.** État juste à chaque étape, relu après fermeture et réouverture. Corrections du brouillon gardées.
  Rien n'est publié. Jamais d'envoi à un service en ligne sans aperçu et case. Échec dit avec son motif.
- **Décidé.** [D] RD-0a (brouillon à la clôture), r1-regen (fusion), D-27.
- **Ouvert.** [O] **Q1 (R-31) : transcription et brouillon lancés d'office à la clôture.** [P] Le mode « Mes notes »
  ne bascule jamais seul vers « texte parlé ». [F] La chaîne tourne dans l'écran : une clôture faite ailleurs que dans
  l'écran de la réunion, ou une application fermée, laisse « à faire » ([P] dit au retour).

### RD-1a — modalité et lien d'accès (tranche C)
- **Geste.** **Planifier une réunion** (ou Préparation → « Avant la séance ») : **Modalité** (En salle, À distance,
  Hybride) et **Lien d'accès** (lien Teams, Zoom ou Meet collé). En Tenue, la console dit « À distance » avec
  **Ouvrir le lien** et **Copier le lien**. Phrase : « La séance se tient dans l'outil du lien ; Project OS capte le
  micro de ce poste. »
- **Critère.** Lien jugé par `safeRichLink` (refus de `javascript:`, `file:`…). Ouverture par `shell.openExternal`
  (confirmation). Modalité visible à la fiche et à la console. Lien jamais au compte rendu ni à l'écran public.
  Réunion existante : « Non précisé ».
- **Décidé.** [D] D-289 Q4 : aucune salle intégrée en V1.
- **Ouvert.** [O] Lien dans l'invitation iCalendar (zone des connecteurs, suite). [P] Lien retiré de l'export anonymisé
  (il peut porter un code de réunion) et du dossier du projet (S36-a).

### RD-2g — notes privées de l'animateur, partie V1 (tranche C)
- **Geste.** En Tenue, sous chaque point : **Notes privées (jamais dans le compte rendu)**, et « Notes privées
  générales ». **Enregistrer**. Dans Compte rendu, à côté du brouillon : « Vos notes privées (non reprises) », en lecture.
- **Critère : exclue de quoi exactement** ([P], lecture de la coordination à inscrire) :
  - brouillon (tous les modes, génération, régénération, fusion), donc versions publiées, exports HTML, DOCX, ODT, PDF
    (avec ou sans modèle) et envoi par courriel ;
  - empreinte de la source (aucun bandeau « Données modifiées ») ;
  - extrait d'une proposition : pas de bouton « Proposer… » sur la zone privée ;
  - Journal : aucun texte (rien, ou « notes privées modifiées » sans contenu) ;
  - journal des opérations et réplication : méthode non captée, table propre au poste ;
  - fichier du projet et dossier du projet (S36-a) ;
  - export des données, complet et anonymisé (`STATION_ONLY_TABLES`) ;
  - écran public, copie invité (par construction), recherche, contextes de l'IA (lecture à part, jamais dans
    `meetings.get`).
  - **Gardée** dans la sauvegarde complète du poste (restauration sur un PC neuf) ; l'écran de sauvegarde le dit
    (précédent D-260).
- **Décidé.** [D] SUIVI RD-2g : « jamais dans le CR diffusé » ; parties invités hors V1 (D-289 Q4).
- **Ouvert.** [O] La liste ci-dessus n'est décidée par personne. [P] Zone séparée plutôt qu'une case « privée » sur la
  note existante : les notes actuelles gardent leur rôle (elles font le brouillon « Mes notes »), aucune réunion existante
  ne change. [O] Recherche des notes privées par le chef de projet ([P] non en V1).

### RD-1b — bloc « Avant la séance » (tranches D puis C)
- **Geste.** Préparation → « Avant la séance » :
  - modalité et lien (**Ouvrir le lien**) ;
  - rôles (participants ; « Reprendre de la réunion précédente », existant) ;
  - **Tester le micro** : barre de niveau, « Rien n'est enregistré », arrêt au bout de 30 s ou sur **Arrêter le test** ;
  - **Jouer un son d'essai** ;
  - « Moteur de transcription : prêt / à préparer » (même vue que le panneau Transcription) ;
  - accord d'enregistrement et notice : prêts ou non ; mode du compte rendu choisi (et choix de Q1) ;
  - **Répéter** et écran de projection (existants).
- **Critère.** Test du micro sans aucune écriture (ni ligne, ni fichier). Micro rendu à l'arrêt. Refus clair si le micro
  manque ou est refusé. Son d'essai joué. État du moteur = `engineView` (une seule règle). Le bloc se lit sans écrire.
- **Décidé.** [D] D-27 (accord avant tout enregistrement).
- **Ouvert.** [O] **Q2 : ouvrir le micro pour un test, hors capture armée.**

---

## 3. Découpage

### 3.1 Vue d'ensemble et ordre

| Temps | Tranche | Lignes | Contrat (seul responsable) | Migration | Taille |
|---|---|---|---|---|---|
| Vague 7 | **A `r2-seance`** | RD-2c, RD-4f (compte rendu), intervenant au CR, RD-2f (heure de séance) | `meetings.ts` | `meetings.0007_session_log` | L |
| Vague 7 | **D `r3-micro`** | RD-1b (micro, son) | `recordings.ts` | aucune | M |
| Vague 7 bis | **B `r2-source`** | RD-3c, RD-3a | aucun | aucune | M |
| Vague 7 bis | **C `r3-avant`** | RD-1a, RD-1b (bloc), RD-2g (V1) | `meetings.ts` | `meetings.0008_access_private_notes` | L |

Dépendances [P] :
- A avant B : B importe `src/core/meetings/session-log.ts` et lit `MinutesSourceInfo.session` et l'origine des repères.
- A avant C : même contrat, même `service.ts`, migration 0007 puis 0008, `SessionConsole.tsx`, guide 09.
- D avant C : C place le composant de test du micro de D dans le bloc.
- Q1 avant A (stockage du choix) et avant B. Q2 avant D. Sans réponse : A sans stockage, B avec un clic seulement ;
  D avec la variante prudente (test seulement sous accord d'enregistrement en vigueur).

Fichiers communs autorisés (lignes distinctes, modèle P-6) : une entrée par méthode neuve dans `src/core/access/catalog.ts`,
`domains.ts`, `profiles.ts` et `src/backend/modules/sync/recovery-fields.ts`. Tout le reste est disjoint dans chaque temps
(tableau 3.6).

### 3.2 Tranche A — `r2-seance` (L), vague 7

**Fichiers attribués**
- `src/core/contracts/api/meetings.ts` (ajout seul ; seul responsable de ce contrat en vague 7).
- `src/core/meetings/session-log.ts` (nouveau, pur : entrées, heure → instant avec pauses, repères de séance, pièce
  projetée à un instant).
- `src/core/meetings/spoken.ts` (intervenant facultatif, intervalles classés) ; `src/core/meetings/minutes.ts`
  (`spokenBlock`, blocs « faits » et « incertains », `reservedSpokenBody`) ; `src/core/meetings/fingerprint.ts` (clé
  `spoken.gaps` écrite seulement s'il y a des intervalles : aucun brouillon existant déclaré périmé).
- `src/backend/modules/meetings/spoken.ts` (garder l'intervenant ; lire `started_at` et `gaps` de la capture qui a
  produit l'enregistrement).
- `src/backend/modules/meetings/service.ts` : `spokenState`, `minutesSource`, `minutesInput`, `setSpokenMark`, méthode
  neuve `logSession`. Pas `generateMinutes` ni ses aides.
- `src/backend/modules/meetings/migrations.ts` (`meetings.0007_session_log` seulement).
- `src/backend/modules/meetings/index.ts` (gestionnaire, `stationTables`, `uncapturedMethods`).
- `src/renderer/features/meetings/SessionConsole.tsx` (écrire le journal) ; `SpokenText.tsx` (origine, retrait).
- Une entrée pour `meetings.logSession` dans `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`
  (`station(...)`).
- `docs/guide/09-reunions-enregistrements.md` (seul responsable en vague 7) : § « Le point courant et le minuteur »
  (l. 75-81), § « Choisir comment préparer » (l. 190-195), « Propos non recueillis » (l. 394-400).
- Essais neufs `mandat-r2-seance*` ; attentes rendues fausses : `tests/integration/mandat-r1-sources.test.ts`
  (l. 181-182), `tests/e2e/mandat-r1-sources.spec.ts` (l. 128-129).

**Contrat (ajout seul) [P]**
- `meetings.logSession { meetingId, kind: 'point' | 'slide' | 'slides_closed', agendaId?, attachmentId?, slide? }`.
  Heure posée par le service. Nom et empreinte de la pièce relus par le service (jamais envoyés par l'écran).
- `SessionLogEntry { at, kind, agendaId, attachmentId, fileName, sha256, slide }`.
- `MinutesSourceInfo.marks[].origin?: 'manual' | 'session'` ; `MinutesSourceInfo.session?: { entries, capture:
  { startedAt, gaps } | null, refused: string[] }`. Lecture pour B sans nouvelle méthode de lecture.
- Si Q1 = « Oui, si choisi » : `meetings.setMinutesMode.transcribeOnClose?` et `MinutesSourceInfo.transcribeOnClose?`.

**Migration** `meetings.0007_session_log` (ajout seul, tables propres au poste) : `meeting_session_log`,
`meeting_session_mark_refusals` ; colonne `meeting_minutes_choice.transcribe_on_close` si Q1. Empreinte à figer
(`migrations-frozen`, passage).

**Droits** (passages de la coordination)
- `meetings.logSession` : écriture des réunions, `item('meetingId')`, non captée.
- Totaux : 683 → 684 ; « rubrique reunions » 38 → 39 ; écritures réunions 37 → 38 ; `reunions:edit` de
  `equipe-droits-g1a-compilation` +1.
- `partial-write.ts` : [P] dans `MEETING_WRITES`, comme `setSpokenMark` (40 → 41, `acces-lecture-seule-regle`).
- `acces-canaux-reunion` G1 : `'meetings.logSession': 'minutes'`.

**Export anonymisé** (passages)
- Deux tables neuves dans `TABLES_FIGEES` ; colonnes techniques, sauf `file_name` (texte libre).
- Noms des intervenants des passages relevés comme noms dans `anonymize.ts` : R-2 les recopie dans les brouillons et
  les versions publiées.

**Essais**
- Unitaire : conversion avec pause, panne, interruption sans heure ; première entrée ; refus gardé ; intervenant ;
  phrase au bon point. Mutations sur chaque règle.
- Intégration : journal écrit et relu après réouverture ; repères calculés ; manuel prioritaire ; refus gardé ; brouillon
  avec intervenants et lacunes ; empreinte ; compte en lecture seule refusé ; projet clôturé.
- Unit-web : `SpokenText` dit « posé par la séance ».
- E2e `tests/e2e/mandat-r2-seance.spec.ts` : faux micro, moteur factice ; Démarrer l'enregistrement, Projeter, Suivant,
  diapositive, Arrêter et conserver, Transcrire ; repères « posés par la séance » ; Retirer ; relance : non reproposé ;
  VTT de r1-sources : « Marie Martin : … » au brouillon.
- Voisins : e2e `mandat-b1-console`, `mandat-r1-public`, `mandat-r1-sources`, `mandat-r1-regen`, `c1-compte-rendu-choix`,
  `meetings-slides`, `mandat-b4-dossier-seance`, `w3-3-reunion-assistee`, `scr-seance-compte-rendu`,
  `providers-meeting-source` ; unitaires `c1-texte-parle`, `meetings-merge`, `minutes-*`, `migrations-frozen` ;
  intégration `c1-*`, `meetings*`, `mandat-r1-*`, `f1a-*`, `sav-anon-*`, `recovery-fields-inventory`.

### 3.3 Tranche D — `r3-micro` (M), vague 7, en parallèle de A

**Fichiers attribués**
- `src/core/contracts/api/recordings.ts` (ajout seul ; seul responsable en vague 7).
- `src/backend/modules/recordings/service.ts` (méthode neuve seulement) ; `src/backend/modules/recordings/index.ts`.
- `src/core/recordings/mic-level.ts` (nouveau, pur : niveau → « bon », « faible », « aucun son »).
- `src/renderer/features/recordings/MicrophoneTest.tsx` (nouveau) ; `microphone-test.css` (nouvelle).
- `src/renderer/features/recordings/TranscriptionPanel.tsx` (étape « Source du son » : **Tester le micro**).
- Une entrée pour la méthode dans `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`.
- Essais `mandat-r3-micro*`.
- Non touchés : `media-gate.ts` (l'armement par identifiant suffit : `armMicrophone(id, ttl)` et refus « Une autre
  capture utilise déjà le micro », l. 27-36) ; `src/main/main.ts`.

**Contrat [P]** `recordings.testMicrophone { meetingId, action: 'start' | 'stop', testId? }` → `{ testId, until }`.
Armement de 30 s au plus, non renouvelé. Refus pendant une capture. Rien écrit. Selon Q2 : sans accord, ou accord exigé.

**Migration** : aucune. **Export** : rien.

**Droits** (passages) : +1 au total et à la rubrique réunions ; `enregistrements:edit` +1 ; [P] `MEETING_WRITES` +1 (comme
`startCapture`) ; G1 `'recordings.testMicrophone': 'recording'`.

**Guide 09** : phrases données à A (§ « Capturer le micro »).

**Essais**
- Unitaire : seuils de niveau.
- Intégration : armé puis désarmé ; refus pendant une capture ; tables identiques avant et après ; projet clôturé ;
  compte sans droit.
- Unit-web : « Rien n'est enregistré ».
- E2e `tests/e2e/mandat-r3-micro.spec.ts` : faux micro, niveau > 0 ; Arrêter le test ; puis une capture démarre ; sans
  test, `getUserMedia` reste refusé.
- Voisins : `recordings-micro`, `c2-transcription`, `local-stt`, `audit-audio-interruption`, `mandat-r1-sources` ; unitaires
  de la garde du micro.

### 3.4 Tranche B — `r2-source` (M), vague 7 bis, après A

**Fichiers attribués**
- `src/core/meetings/proposal-source.ts` (nouveau, pur : instant d'une proposition, passage autour d'un instant,
  citation retrouvée, pièce projetée à l'instant ; importe `session-log.ts` de A).
- `src/renderer/features/meetings/ReviewPanel.tsx` ; `MeetingView.tsx` (bloc « Version présentée » ; déclenchement à la
  clôture si Q1) ; `SpokenText.tsx` (ouvrir au passage) ; `MinutesMode.tsx` (case de Q1) ;
  `MinutesProcessing.tsx` (nouveau) ; `minutes-processing.css` (nouvelle) ; `MinutesPanel.tsx` (fonction `MinutesPanel`
  seulement : insertion du bloc).
- `src/renderer/features/recordings/TranscriptExcerpts.tsx`.
- Essais `mandat-r2-source*`.

**Contrat** : aucun. Lectures existantes (`meetings.get`, `meetings.minutesSource` avec `session`, `recordings.captures`,
`recordings.transcript`, `recordings.transcriptionProgress`). Écritures existantes (`transcribeOnPoste`,
`meetings.setMinutesMode`, `meetings.generateMinutes`, `recordings.extractActions`).
**Migration, droits, export** : rien. **Guide 09** : phrases données à C.

**Essais**
- Unitaire : instant avant la capture, dans une pause, après une interruption ; citation trouvée ou non ; pièce à
  l'instant. Mutations.
- Unit-web : chaque état du bloc de suivi.
- Intégration : lectures, projet clôturé.
- E2e `tests/e2e/mandat-r2-source.spec.ts` : proposition faite pendant la projection → source avec instant et
  diapositive, **Lire le passage** ; clôture → bloc ; **Transcrire et préparer le brouillon** (moteur factice) →
  transcription, repères, brouillon régénéré, correction gardée ; application fermée pendant la transcription → au retour,
  « interrompue, Relancer ».
- Voisins : `mandat-r2-seance`, `mandat-r1-regen`, `c1-compte-rendu-choix`, `scr-seance-compte-rendu`, `proposals`,
  `fin-b2-transcription-locale`, `mandat-b4-dossier-seance`.

### 3.5 Tranche C — `r3-avant` (L), vague 7 bis, après A et D

**Fichiers attribués**
- `src/core/contracts/api/meetings.ts` (ajout seul ; seul responsable en vague 7 bis).
- `src/backend/modules/meetings/service.ts` : `schedule`, détail de la réunion, méthodes neuves `setAccess`,
  `savePrivateNotes`, `privateNotes`. `migrations.ts` (`meetings.0008_access_private_notes` seulement). `index.ts`.
- `src/renderer/features/meetings/MeetingsTab.tsx` (dialogue « Planifier une réunion ») ; `PreparationPanel.tsx`
  (insertion du bloc) ; `BeforeSession.tsx` (nouveau) ; `before-session.css` (nouvelle) ; `SessionPanel.tsx`
  (`PointNotes`, `GeneralNotes`) ; `PrivateNotes.tsx` (nouveau) ; `SessionConsole.tsx` (en-tête : modalité et lien
  seulement).
- Une entrée par méthode neuve dans `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`.
- `docs/guide/09-reunions-enregistrements.md` (seul responsable en vague 7 bis).
- Essais `mandat-r3-avant*`, `mandat-r3-notes-privees*`.

**Contrat (ajout seul) [P]**
- `meetings.schedule` : `modality?`, `accessLink?`.
- `meetings.setAccess { meetingId, modality: 'room' | 'remote' | 'hybrid' | null, accessLink: string | null }`.
- `MeetingDetail.modality?`, `MeetingDetail.accessLink?`.
- `meetings.savePrivateNotes { meetingId, agendaId: id | null, text }` (non captée).
- `meetings.privateNotes { meetingId }` → `{ general, points: { agendaId, text }[] }`. Lecture à part, jamais dans
  `meetings.get`.

**Migration** `meetings.0008_access_private_notes` : `meeting_details.modality`, `meeting_details.access_link` (table
répliquée) ; table propre au poste `meeting_private_notes`.

**Droits** (passages) : +3 (deux écritures, une lecture). [P] `setAccess` et `savePrivateNotes` dans `MEETING_WRITES`.
G1 +3. `recovery-fields` : `setAccess` en `none()` (le lien peut porter un code) ; `savePrivateNotes` en `station(...)`.

**Export anonymisé** (passages) : `meeting_private_notes` dans `STATION_ONLY_TABLES` (`backup/export.ts`) et phrase de
l'écran de sauvegarde ; `meeting_details.access_link` dans `WITHHELD_COLUMNS` ; `modality` technique ; table neuve dans
`TABLES_FIGEES`.

**Essais**
- Unitaire : lien jugé par `safeRichLink`.
- Intégration : modalité et lien ; lien refusé (`javascript:`, `file:`) ; réunion existante « Non précisé » ; note
  privée absente du brouillon, de la régénération, de la version publiée, des exports HTML et DOCX, de l'empreinte, du
  Journal, de `sync_ops`, du fichier du projet, de la copie invité, de la recherche, de l'export JSON complet et
  anonymisé ; présente après sauvegarde et restauration.
- Unit-web : bloc « Avant la séance », zone privée.
- E2e `tests/e2e/mandat-r3-avant-seance.spec.ts` : planifier « À distance » avec un lien fictif ; Avant la séance :
  Ouvrir le lien (confirmation), Tester le micro, son d'essai, moteur ; console « À distance » ; note privée tapée ;
  brouillon généré, publié, exporté : note absente ; relance : note relue.
- Voisins : `meetings`, `mandat-l1-b2`, `mandat-b4-dossier-seance`, `mandat-b1-console`, `scr-seance-compte-rendu`,
  `meetings-invite`, `sav-anon-*`, `f1a-*`, `cr-modele-*`.

### 3.6 Disjonction des fichiers (hors entrées de droits)

| Fichier | Vague 7 | Vague 7 bis |
|---|---|---|
| `contracts/api/meetings.ts` | A | C |
| `contracts/api/recordings.ts` | D | — |
| `core/meetings/{spoken,minutes,fingerprint,session-log}.ts` | A | — |
| `core/meetings/proposal-source.ts` (neuf) | — | B |
| `backend/modules/meetings/{service,migrations,index,spoken}.ts` | A | C (sans `spoken.ts`) |
| `backend/modules/recordings/{service,index}.ts` | D | — |
| `SessionConsole.tsx` | A | C |
| `SpokenText.tsx` | A | B |
| `TranscriptionPanel.tsx`, `MicrophoneTest.tsx` | D | — |
| `ReviewPanel.tsx`, `MeetingView.tsx`, `MinutesMode.tsx`, `MinutesPanel.tsx` (racine), `MinutesProcessing.tsx`, `TranscriptExcerpts.tsx` | — | B |
| `MeetingsTab.tsx`, `PreparationPanel.tsx`, `SessionPanel.tsx`, `BeforeSession.tsx`, `PrivateNotes.tsx` | — | C |
| `docs/guide/09` | A | C |

---

## 4. Chevauchements

**Registre** (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`, CH-345 à CH-349)
- [F] Zones réunions et enregistrements tenues par MANDAT-AUTONOMIE depuis la vague 6 ; `recordings` « sans responsable
  actif » transférée à r1-sources. [P] Nouveaux transferts à A et D (vague 7), puis B et C.
- [F] CR-MODELE (en pause) garde `MinutesPanel.tsx` hors `DraftEditor` (transfert limité CH-346). [P] B demande un
  transfert limité à la fonction `MinutesPanel` (CTRL-5).
- [F] AP-FINALISATION garde `providers/**`. Aucune des quatre tranches n'y touche (B retrouve la citation à la lecture).
- [F] SD (en pause) garde `guest.ts` et la synchronisation. C n'y touche pas (note privée dans une table à part).
  Une ligne de `recovery-fields.ts` par méthode : transfert P-6.
- [F] EQUIPE-DROITS (en pause) garde `catalog.ts`, `domains.ts`, `profiles.ts` : une entrée par méthode, transfert P-6.

**S36-a (export du dossier d'un projet, `backup/**`)**
- Fichiers communs avec nos passages : `src/backend/modules/backup/anonymize.ts`, `backup/export.ts`,
  `tests/integration/sav-anon-inventaire.test.ts`, peut-être `BackupPage.tsx` (phrase des notes privées).
- [P] Ordre : la coordination pose les passages d'export de A après l'intégration de S36-a ; ceux de C en vague 7 bis.
- [P] Règle croisée à écrire dans la consigne de S36-a : le dossier du projet ne prend aucune table propre au poste
  (`meeting_private_notes`, `meeting_session_log`), ni `meeting_details.access_link` ; les intervenants des passages
  y sont traités comme des noms.

**J4 (délégation datée, visas : `obligations.ts`, docReviews)**
- [F] Aucun fichier des réunions. Communs possibles : entrées de droits et totaux figés `equipe-droits-*` si J4 ajoute
  une méthode ; `docs/CONTRACTS.md`. [P] Totaux recalculés par la coordination à chaque intégration.

**Suites du Studio (D1 à D4)**
- [F] `src/renderer/features/studio/RuleSentence.tsx`, `src/core/studio/rule-editing.ts`, `StepMeetings.tsx`,
  `TypesEditor.tsx`, `PhasesTab.tsx` (note `livraisons/s05.md:160-171`). Aucun fichier commun.

**Autres lignes en attente**
- RD-0e (son du poste) : `media-gate.ts:56-60`, capture, contrat `recordings.ts`. Chevauche D. [P] Après D.
- RD-4g (transcription partielle) : `recordings/service.ts` (transcription), `recordings.ts`, `localEngine.ts`,
  `stt-worker.ts` (AP-FINALISATION). Chevauche D. [P] Après D, avec AP-FINALISATION.

**Contrôle** : `npm run lint:overlaps` (statique) et inscription CH-35x avant lancement (CTRL-5).

---

## 5. Risques, limites de preuve, questions

### Risques
- **Base de temps.** `started_at` est posé avant que l'enregistreur démarre ; écart probable d'une à deux secondes.
  Un intervalle sans heure de début bloque tout repère après lui. [P] Limite écrite, jamais d'heure inventée.
- **Point revisité.** Un seul repère par point : le texte d'un retour est rangé au point d'avant.
- **Forme du texte parlé.** L'intervenant change le texte des brouillons. r1-regen garde les corrections. Deux essais
  figés de r1-sources changent. Les noms passent dans les versions publiées : sans passage SAV, ils sortent en clair à
  l'export anonymisé.
- **La console écrit.** Principe de B-1 et r1-public levé. Écriture par `callIfAllowed`, sans bloquer la séance ni la
  projection ; beaucoup de diapositives = beaucoup de lignes ([P] borne par réunion).
- **Chaîne de clôture dans l'écran.** Elle s'arrête si l'application se ferme ou si la clôture est faite ailleurs.
- **Notes privées.** Chemins de fuite existants : Journal (texte avant et après), `sync_ops`, recherche, `meetings.get`,
  export. D'où table à part, méthode non captée, lecture à part. Risque d'usage : une note confidentielle tapée dans la
  zone normale. [P] Libellés très clairs.
- **Lien d'accès.** Il peut porter un code de réunion. Colonne répliquée : elle voyage dans le fichier du projet.
- **Charge de la vague.** A (L) en même temps que S36-a (L) et J4 (M).

### Limites de preuve
- Linux seulement, fenêtres sous Xvfb. Faux micro Chromium. Moteur de transcription factice. Aucun vrai fichier Teams,
  Zoom ou Meet. Aucun projecteur réel. Rien sous Windows (réglages de confidentialité du micro compris).
- Moteur réel jamais lancé (RD-0d) : délai de la chaîne de clôture non mesuré.
- Heures dites selon le fuseau du poste : essais à fuseau fixé.
- « Terminé » seulement après intégration et vérification sur le produit assemblé.

### Questions au propriétaire (deux)

**Q1 (R-31). À la clôture d'une réunion enregistrée, Project OS lance-t-il seul la transcription sur ce poste, puis
refait le brouillon avec le texte parlé ?**
- Options : « Oui, si choisi pour la réunion (Recommandé) » · « Toujours, dès qu'un enregistrement existe » ·
  « Non, un clic suffit ».
- Recommandation : « Oui, si choisi pour la réunion ». Une case dans « Comment préparer ce compte rendu ? »
  (« Transcrire dès la clôture, sur ce poste »), réglable avant la séance. Jamais un service en ligne sans aperçu ni
  case. Le choix vaut le clic d'aujourd'hui, et le Journal le trace.
- Impact : fixe le stockage du choix (A, migration 0007) et le déclenchement (B). Sans réponse : un clic seulement.

**Q2 (R-31, garde du micro). Peut-on ouvrir le micro pour un test avant la séance, sans accord d'enregistrement ?**
- Détail : rien n'est enregistré ; 30 secondes au plus ; voyant visible ; seul le niveau est montré.
- Options : « Oui, sans accord (Recommandé) » · « Seulement avec l'accord en vigueur » · « Non, pas de test ».
- Recommandation : « Oui, sans accord ». Un test n'est ni un enregistrement ni un envoi (D-27). L'accord se donne
  souvent au début de la séance, trop tard pour un test.
- Impact : change la règle « micro seulement pendant une capture armée » (`media-gate.ts`). Fixe la portée de D.
  Sans réponse : test seulement sous accord en vigueur, donc peu utile avant la séance.

### Lectures de la coordination à inscrire (pas des questions)
- Note privée : zone séparée, propre au poste, liste d'exclusions de la section 2, gardée par la sauvegarde complète.
- Repère de séance : première entrée dans le point ; retiré, jamais reproposé ; manuel prioritaire ; enregistrements
  captés seulement.
- Intervenant et « Propos non recueillis » : mode « texte parlé » seulement.
- Lien d'accès : règle `safeRichLink` ; jamais au compte rendu ni à l'écran public ; retiré de l'export anonymisé.
- Le mode du compte rendu ne bascule jamais seul.
