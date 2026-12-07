# Cartographie de l'existant — reunion-distance-CR — « Réunion à distance et compte rendu automatique en équipe » (point de départ, points 1 à 5, tableau Tablettes), « Assistant de réunion chez un tiers et participation du chef de projet » (Teams, Zoom, Google Meet, autres, recette deux organisations), situation 18 et P1 « Prouver la réunion externe ». Arbre lu : /home/user/wt-mandat, branche claude/mandat-autonomie-cp, tête c45633769.

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule faite sur /home/user/wt-mandat (claude/mandat-autonomie-cp, c45633769). Aucun build ni essai exécuté. Les états cités viennent du code, du guide 09 et des noms d'essais.

Point de départ : les quatre contraintes sont confirmées sur la branche.
- Brouillon créé à la clôture : service.ts:1457.
- Classement par repères posés à la main : core/meetings/spoken.ts:90 et guide 09:164-170.
- Résumé IA assisté, facultatif : MinutesAiSummary.tsx.
- En équipe, seul « Mes notes » est proposé : MinutesMode.tsx:27, service.ts:1298-1308, essai intégration c1:304.
- Moteurs et audio simulés : guide 09:10-14. c2-moteur-reel.spec.ts n'a jamais tourné dans le conteneur.

Absents, après recherche dans le code et dans toutes les branches (git log --all) :
- salle à distance : aucun WebRTC, serveur média ou relais média ;
- invité par lien navigateur : l'« invité » actuel est un compte de l'espace ;
- chat public et annotations de séance ;
- horodatage automatique des points et des diapositives (guide 09:76) ;
- import d'une transcription horodatée (.vtt, .srt) ; le .mp4 est refusé (guide 09:330) ;
- assistant de réunion chez un tiers, participation Teams, Zoom ou Meet, flux RTMS.

Anomalies au regard du mandat :
- RD-3g : « Régénérer » remplace les corrections faites à la main, alors qu'une fusion à trois points existe déjà (core/meetings/merge.ts).
- RD-2g, RD-4h, RD-5e : la copie remise à un invité contient les notes par point, les notes générales et le brouillon (meetings.ts:610, 655, 661). Il n'existe aucune notion de « note privée ».

Ce qui exige un service ou du matériel absent :
- un serveur média (SFU) et un relais TURN opérés par la DSI, avec l'ouverture réseau interne et externe ;
- une salle audiovisuelle (micro de salle, deuxième écran) et un casque ;
- un moteur de transcription français réel : modèle Whisper small d'environ 390 Mo, non présent dans le dépôt ;
- deux PC Windows sur des connexions distinctes et un navigateur invité ;
- des comptes de test Teams (deux locataires, ACS, consentement administrateur), Zoom (application Marketplace, accord de l'hôte) et Google Workspace, dans deux organisations ;
- un serveur SMTP de recette et un Exchange sur site.

Registre : MANDAT-AUTONOMIE actif. CR-MODELE actif détient MinutesPanel.tsx et minutes-export.ts (étape 3 arrêtée par le « stop »). AP-FINALISATION actif détient providers/**. SD et EQUIPE-DROITS sont en pause (D-282) ; ils couvrent la réplication en équipe, la copie remise à l'invité et les droits, et D-288 n'autorise leur modification que par une tranche inscrite. Le module recordings (M) et CONN-M365 sont clos. La ligne UC31.moteur-local reste « en développement » alors que M est clos : ligne à mettre à jour.

Décisions qui encadrent le domaine : D-07, D-08, D-21, D-27, D-42, R-35, R-48, D-288. La consigne CLAUDE.md « aucune dépendance obligatoire à un serveur » s'oppose à une salle intégrée rendue obligatoire. Aucune D-xxx ne tranche le serveur média, le texte parlé en équipe (choix C1 « à ratifier ») ni la conservation du CR publié.

Ordre conseillé des petites tranches, sans matériel :
1. RD-1e (import d'une transcription horodatée) et RD-3g (régénération fusionnée).
2. RD-2c (journal de séance qui pose les repères).
3. RD-0c (après réponse du propriétaire).
4. RD-4f et RD-4b.
5. RD-2g.
6. TI-0.
RD-1c (salle à distance, XL) et TI-2 (XL) passent par une étude, puis une décision.

Questions au propriétaire : RD-0c, RD-1c, RD-2g, RD-3d, RD-4a, TI-1.

## RD-0a — À la clôture (passage à « Tenue »), obtenir un brouillon de CR sans action supplémentaire

- **Source** : Point de départ vérifié (brouillon créé à la clôture)
- **Point d'entrée** : Fiche et statut → Tenue ; onglet Compte rendu (bouton Générer le brouillon en reprise)
- **Existe** : oui
- **Preuve** : src/backend/modules/meetings/service.ts:1452-1472 (generateMinutesOnClosure, échec tracé minutes_generation_failed) ; src/backend/modules/meetings/index.ts:96 (afterItemTransition) ; guide 09:129-131 ; tests/unit/meetings-closure.test.ts ; e2e scr-seance-compte-rendu.spec.ts (brouillon présent après la clôture, STATUS UC-32)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-42 (séance) ; SCR-A2b (D3) ; D-08
- **Chantiers** : MANDAT-AUTONOMIE (actif) ; SCR-A2/A2b clos
- **Dépendance de recette** : aucune pour le brouillon tiré des notes ; Windows non rejoué
- **Tranche minimale** : Aucune : à réutiliser tel quel comme déclencheur du traitement de RD-3a
- **Taille** : —
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/index.ts`

## RD-0b — Classer le texte transcrit par point de l'ODJ et ajouter un résumé IA facultatif

- **Source** : Point de départ vérifié (classement du texte parlé par repères posés à la main ; mode de résumé assisté)
- **Point d'entrée** : Onglet Compte rendu → « Comment préparer ce compte rendu ? » (Mes notes / Le texte parlé / Un résumé rédigé par une IA) ; « Un point commence ici »
- **Existe** : oui
- **Preuve** : Confirmé sur la branche : src/core/meetings/spoken.ts:1-5 et 90 (classifySpoken : dernier repère ≤ début) ; meetings.setSpokenMark (src/core/contracts/api/meetings.ts:465) ; guide 09:150-190 (« Aucune donnée ne relie encore un point de l'ordre du jour à un instant de l'audio : c'est vous qui l'indiquez ») ; résumé IA : MinutesAiSummary.tsx, guide 09:192-217 ; tests/unit/c1-texte-parle.test.ts, tests/integration/c1-compte-rendu-choix.test.ts, tests/*/c1-resume-ia.test.ts, e2e c1-compte-rendu-choix.spec.ts:103
- **Sortie externe** : aucune (service IA facultatif, accord par envoi)
- **Nature** : déjà couvert
- **Décisions** : D-07, D-08, D-27
- **Chantiers** : C1 (clos) ; AP-FINALISATION (actif) détient src/core/providers/** et src/backend/modules/providers/** ; MANDAT-AUTONOMIE
- **Dépendance de recette** : jamais essayé avec un vrai enregistrement, un vrai moteur ni un vrai service d'IA (guide 09:14, 190, 217)
- **Tranche minimale** : Aucune ici ; l'automatisation des repères est traitée en RD-2c
- **Taille** : —
- **Fichiers** : `src/core/meetings/spoken.ts`, `src/renderer/features/meetings/MinutesMode.tsx`, `src/renderer/features/meetings/SpokenText.tsx`, `src/renderer/features/meetings/MinutesAiSummary.tsx`

## RD-0c — En espace d'équipe, préparer le CR à partir du texte parlé ou d'un résumé

- **Source** : Point de départ vérifié (en espace d'équipe, seul « Mes notes » est proposé)
- **Point d'entrée** : Onglet Compte rendu → choix grisés en équipe
- **Existe** : non
- **Preuve** : Confirmé : MinutesMode.tsx:27 (disabledReason : « Espace d'équipe : seul le brouillon tiré de vos notes est proposé ») ; service.ts:1298-1308 (team → transcripts = [], mode forcé notes) ; backend meetings/spoken.ts:17-20 et 72 (isTeamSpace, aucune table d'enregistrement lue) ; core/meetings/spoken.ts:131,138-140 (TEAM_NOTES_ONLY) ; essais tests/integration/c1-compte-rendu-choix.test.ts:304-318 et e2e c1-compte-rendu-choix.spec.ts:164-166 ; guide 09:181-183. Les transcriptions peuvent pourtant être partagées entre postes au choix de l'auteur (recordingShares, R-35 ; recordings-shares.spec.ts)
- **Sortie externe** : aucune, mais ressaisie manuelle des propos dans les notes en équipe
- **Nature** : besoin à confirmer
- **Décisions** : Choix de forme 2 de C1 (« à ratifier », docs/chantiers/C1-COMPTE-RENDU-CHOIX.md:27) ; R-35 (partage des transcriptions au choix de l'auteur) ; D-27 ; D-288 (zones SD et EQUIPE-DROITS en pause, modifiées seulement par tranche inscrite)
- **Chantiers** : MANDAT-AUTONOMIE (actif) ; SD (en pause, D-282 : réplication, copie invité) ; EQUIPE-DROITS (en pause : droits de lecture des sources)
- **Dépendance de recette** : deux postes (sync simulée suffisante pour une première preuve ; deux PC réels pour la recette)
- **Tranche minimale** : En équipe, accepter comme source du texte parlé une transcription partagée (recordingShares) lisible par le compte : mode « texte parlé » ouvert seulement dans ce cas, le texte repris entrant dans le brouillon comme contenu (déjà le cas en individuel), copie invité inchangée (sans texte parlé). Essais : intégration c1 en équipe + e2e w3-5 à deux postes simulés
- **Taille** : M
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/spoken.ts`, `src/core/meetings/spoken.ts`, `src/renderer/features/meetings/MinutesMode.tsx`, `tests/integration/c1-compte-rendu-choix.test.ts`
- **Question** : En espace d'équipe, le texte parlé d'une transcription que son auteur a choisi de partager (R-35) peut-il entrer dans le brouillon du CR, qui voyage vers tous les postes du projet ? Impact : sans oui, aucun CR automatique n'est possible en équipe (critère central du mandat).

## RD-0d — Prouver la transcription et la capture sur matériel et moteur réels

- **Source** : Point de départ vérifié (essais à audio ou moteurs simulés)
- **Point d'entrée** : Panneau Transcription de la réunion
- **Existe** : partiel
- **Preuve** : guide 09:10-14 (« Simulé seulement », faux périphérique Chromium, serveur simulé) ; tests/e2e/c2-moteur-reel.spec.ts:28-29 (sauté si build/engine absent ; « jamais exécuté dans ce conteneur ») ; recordings-micro.spec.ts (faux micro) ; fin-b2-transcription-externe.spec.ts:23 (serveur simulé) ; docs/qualite/ESSAI_REEL_TRANSCRIPTION.md
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : R-34 (moteur local dans l'installateur) ; D-21 ; D-27
- **Chantiers** : registre UC31.moteur-local (« en développement », branche claude/chantier-m-fournisseurs ; M clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : moteur Whisper small (≈390 Mo, scripts/fetch-local-stt.mjs, hôte de téléchargement refusé dans le conteneur), micro réel, poste Windows réel, voix française réelle
- **Tranche minimale** : Aucun code : inscrire « à qualifier » et faire jouer c2-moteur-reel.spec.ts + ESSAI_REEL_TRANSCRIPTION sur un poste Windows avec micro
- **Taille** : S
- **Fichiers** : `tests/e2e/c2-moteur-reel.spec.ts`, `docs/qualite/ESSAI_REEL_TRANSCRIPTION.md`

## RD-1a — Choisir la modalité de la réunion à la planification

- **Source** : Réunion à distance, point 1 (« En salle », « À distance », « Hybride »)
- **Point d'entrée** : aucun (meetings.schedule ne porte ni modalité ni lien)
- **Existe** : non
- **Preuve** : src/core/contracts/api/meetings.ts:356-364 (schedule : projectId, typeKey, title, date, meetingType, fields) ; grep « hybride|à distance|en salle » dans src : seules les méthodes « Hybride : jalons et itérations » (src/core/methods/library/hybride-*.ts) ; aucun écran
- **Sortie externe** : Teams/Zoom/Meet ou autre outil pour créer et tenir la visio
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE (actif) ; contrat meetings.ts : responsable unique à désigner (CR-MODELE actif l'a modifié en v3)
- **Dépendance de recette** : aucune pour le choix ; dépend de RD-1c pour que « À distance » soit opérant
- **Tranche minimale** : Champ « modalité » (salle/distance/hybride) et « lien d'accès » dans meeting_details, saisi à la planification et dans Préparation ; affiché dans la console ; sans effet tant que la salle n'existe pas (le dire)
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/migrations.ts`, `src/renderer/features/meetings/PreparationPanel.tsx`

## RD-1b — Préparer en un seul endroit tout ce qu'il faut pour tenir la séance à distance

- **Source** : Réunion à distance, point 1 (réunir lien, rôles, test micro/son, ODJ, pièces, réglages de transcription)
- **Point d'entrée** : Écran de la réunion : Préparation (ODJ, participants, pièces) ; panneau Transcription (notice, accord, source du son)
- **Existe** : partiel
- **Preuve** : guide 09:44-66 (préparation, participants, pièces) ; guide 09:320-345 (notice, accord, Démarrer l'enregistrement) ; MeetingRecordingPanel.tsx:142 (getUserMedia audio seul) ; aucun test micro/son ni lien d'accès ; e2e meetings.spec.ts, meetings-invite.spec.ts:62
- **Sortie externe** : test micro/son dans le client de visio tiers
- **Nature** : option nouvelle
- **Décisions** : D-27
- **Chantiers** : MANDAT-AUTONOMIE ; recordings (M clos, sans titulaire actif)
- **Dépendance de recette** : micro et haut-parleur réels
- **Tranche minimale** : Bloc « Avant la séance » dans Préparation : lien (RD-1a), rôles existants, vu-mètre micro et son d'essai (getUserMedia déjà employé), état du moteur de transcription repris du panneau Transcription
- **Taille** : M
- **Fichiers** : `src/renderer/features/meetings/PreparationPanel.tsx`, `src/renderer/features/recordings/MeetingRecordingPanel.tsx`

## RD-1c — Ouvrir depuis Project OS une salle à distance : parler, écouter, inviter par lien limité à la réunion, sans compte permanent

- **Source** : Réunion à distance, point 1 (salle audiovisuelle intégrée opérable par la DSI) et Lot 2 bis (salle à distance, invité par lien navigateur)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : grep WebRTC/RTCPeerConnection/jitsi/livekit/mediasoup/SFU : aucun code (seul getUserMedia audio, MeetingRecordingPanel.tsx:142) ; aucune branche ni commit (git log --all) ; seuls serveurs : point de synchronisation (src/backend/sync-server/main.ts:115) et rappel OAuth local (connectors/oauth.ts:190) ; l'« invité » existant est un compte de l'espace (meetings/guests.ts:7-10), pas un navigateur
- **Sortie externe** : Teams, Zoom, Meet ou autre client de visio + partage d'écran
- **Nature** : option nouvelle
- **Décisions** : Consigne CLAUDE.md « aucune dépendance obligatoire à un serveur » (fonctions essentielles) ; D-42 (écran public local) ; aucune décision sur un serveur média
- **Chantiers** : aucun
- **Dépendance de recette** : serveur média (SFU) et relais TURN opérés par la DSI, certificat, ouverture réseau interne/externe, deux postes sur connexions distinctes, navigateur invité, salle audiovisuelle (micro de salle, écran)
- **Tranche minimale** : Étude puis prototype : composant SFU libre auto-hébergé (licence à évaluer) joint au point de synchronisation ; lien signé à durée limitée par réunion ; audio seul d'abord, puis diapositive publique (image fixe existante). Recette réelle inscrite « à qualifier »
- **Taille** : XL
- **Fichiers** : `src/backend/sync-server/server.ts`, `src/main/public-screen.ts`, `src/renderer/public.tsx`, `src/renderer/features/meetings/SessionConsole.tsx`
- **Question** : Acceptez-vous qu'une salle à distance intégrée dépende d'un serveur média et d'un relais opérés par la DSI (hors fonctions essentielles, qui restent utilisables sans), ou préférez-vous réutiliser un service existant de l'organisation (Teams) ? Impact : choix du composant, coût d'exploitation et recette.

## RD-1d — Choisir ce qui est montré aux participants

- **Source** : Réunion à distance, point 1 (le présentateur garde la main ; seuls support autorisé et informations publiques circulent)
- **Point d'entrée** : Console de séance → Projeter, Écran noir, volet Diapositives
- **Existe** : partiel
- **Preuve** : src/main/public-screen.ts:1-7 (relais : titre, minuteur, image de diapo ; jamais de notes) ; guide 09:78-97 ; e2e meetings-public-screen.spec.ts:54,139 ; tests/unit/public-screen.test.ts ; local à l'ordinateur seulement
- **Sortie externe** : partage d'écran d'un outil de visio pour les participants distants
- **Nature** : option nouvelle
- **Décisions** : D-42 (public = point + chrono, images fixes)
- **Chantiers** : MANDAT-AUTONOMIE ; Lot 2 bis (même fichiers)
- **Dépendance de recette** : dépend de RD-1c ; deuxième écran réel
- **Tranche minimale** : Réutiliser l'état publié du relais (PublicState) comme seul flux vers les invités distants de RD-1c
- **Taille** : M
- **Fichiers** : `src/main/public-screen.ts`, `src/renderer/public.tsx`

## RD-1e — Importer la transcription horodatée fournie par Teams/Zoom/Meet et la rattacher à la réunion

- **Source** : Réunion à distance, point 1 (séance d'un tiers : rattacher une transcription autorisée avec horodatages)
- **Point d'entrée** : Panneau Transcription → Importer un fichier audio… (audio seulement)
- **Existe** : non
- **Preuve** : guide 09:330 (formats audio ; « Les fichiers .mp4 (enregistrements de Teams ou de Zoom) ne sont pas acceptés ») ; grep .vtt/webvtt/.srt : aucun lecteur ; le seul texte accepté est le CR « saisi ou collé » pour l'assistant Réunion — actions (src/core/providers/assistants.ts:6), sans horodatage
- **Sortie externe** : téléchargement de la transcription dans Teams/Zoom/Meet puis copier-coller
- **Nature** : option nouvelle
- **Décisions** : D-27 (accord, conservation)
- **Chantiers** : MANDAT-AUTONOMIE ; recordings (M clos)
- **Dépendance de recette** : fichiers .vtt/.docx réels de Teams, Zoom, Meet (comptes de test)
- **Tranche minimale** : « Importer une transcription (.vtt, .srt, .txt) » : lecteur pur → segments {startMs,endMs,text,speaker} enregistrés comme version de transcription d'un enregistrement sans audio, puis réutilisation de SpokenText, des repères et du mode texte parlé ; locuteur du fichier gardé
- **Taille** : M
- **Fichiers** : `src/core/recordings/`, `src/backend/modules/recordings/service.ts`, `src/core/contracts/api/recordings.ts`, `src/renderer/features/recordings/MeetingRecordingPanel.tsx`

## RD-2a — Recueillir toutes les pistes audio permises

- **Source** : Réunion à distance, point 2 (pistes audio des distants + piste de salle, animateur au casque)
- **Point d'entrée** : aucun (une capture micro locale)
- **Existe** : non
- **Preuve** : MeetingRecordingPanel.tsx:142 (un flux micro) ; guide 09:173 (« Un seul enregistrement sert à un compte rendu ») ; aucune capture de sortie audio ni piste distante
- **Sortie externe** : enregistrement par l'outil de visio
- **Nature** : option nouvelle
- **Décisions** : D-27
- **Chantiers** : aucun
- **Dépendance de recette** : RD-1c (pistes par participant au serveur média), casque, micro de salle
- **Tranche minimale** : Après RD-1c : enregistrer côté serveur ou animateur une piste par participant + piste de salle ; accepter plusieurs enregistrements par CR (fusion par horodatage)
- **Taille** : L
- **Fichiers** : `src/backend/modules/recordings/service.ts`, `src/backend/modules/meetings/service.ts`, `src/core/meetings/spoken.ts`

## RD-2b — Attribuer chaque passage à son intervenant quand l'identité est fiable

- **Source** : Réunion à distance, point 2 (transcrire en français ; passage → réunion, instant, intervenant ; « Salle » ; inconnu conservé)
- **Point d'entrée** : Panneau Transcription ; onglet Compte rendu (texte parlé)
- **Existe** : partiel
- **Preuve** : segments horodatés et champ locuteur prévus : src/core/providers/catalog.ts:281-286 (speaker: string | null) ; moteur local rend toujours null : backend/providers/localEngine.ts:24, backend/stt-worker.ts:183 ; aucune notion « Salle » ni « à vérifier »
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-21, D-27
- **Chantiers** : AP-FINALISATION (actif, providers/**) ; recordings (M clos)
- **Dépendance de recette** : moteur de transcription français réel ; pistes séparées (RD-2a) pour une attribution fiable
- **Tranche minimale** : Attribution par piste : locuteur = participant de la piste (RD-2a) ou « Salle » pour le micro commun, « inconnu » sinon ; affichage dans SpokenText et reprise dans le brouillon
- **Taille** : M
- **Fichiers** : `src/core/meetings/spoken.ts`, `src/renderer/features/meetings/SpokenText.tsx`, `src/backend/modules/meetings/spoken.ts`

## RD-2c — Laisser la console marquer le début de chaque point et chaque diapositive

- **Source** : Réunion à distance, point 2 (horodater automatiquement changements de point, de diapositive et version du support)
- **Point d'entrée** : Console de séance (Précédent/Suivant, Diapositive suivante) — sans trace
- **Existe** : non
- **Preuve** : guide 09:76 (« Le point courant et le minuteur ne servent qu'à l'écran : rien n'en est enregistré dans la réunion ») ; repères manuels seulement (meetings.setSpokenMark, meetings.ts:465) ; aucun slideIndex enregistré (grep)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-42 (D4 (a) diapositives et points indépendants)
- **Chantiers** : MANDAT-AUTONOMIE ; Lot 2 bis touche SessionConsole.tsx et SlidesPane.tsx
- **Dépendance de recette** : aucune pour la preuve simulée
- **Tranche minimale** : Journal de séance horodaté (point courant, diapositive, empreinte de la pièce présentée) écrit par la console pendant « Tenue » ; repères proposés automatiquement à partir de ce journal pour l'enregistrement de la même séance (l'humain peut retirer)
- **Taille** : M
- **Fichiers** : `src/renderer/features/meetings/SessionConsole.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`, `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/migrations.ts`, `src/core/contracts/api/meetings.ts`

## RD-2d — Recueillir les messages écrits publics de la séance, rattachés au point courant

- **Source** : Réunion à distance, point 2 (chat public avec provenance)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : grep « chat » dans src : seulement fournisseurs IA (providers/catalog.ts, protocols.ts) ; aucun canal de messages de séance
- **Sortie externe** : chat de Teams/Zoom/Meet
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun ; SD (en pause) si les messages voyagent par le point
- **Dépendance de recette** : deux postes ; invité navigateur (RD-1c)
- **Tranche minimale** : Contributions écrites de séance en espace d'équipe (auteur = compte, horodatage, point courant) répliquées par le point de synchronisation, reprises dans le brouillon sous chaque point ; invité navigateur ensuite via RD-1c
- **Taille** : L
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/core/contracts/api/meetings.ts`, `src/renderer/features/meetings/SessionPanel.tsx`

## RD-2e — Annoter en commun le support pendant la séance, avec provenance

- **Source** : Réunion à distance, point 2 (annotations partagées)
- **Point d'entrée** : aucun pour la séance (tableau blanc existe hors séance)
- **Existe** : non
- **Preuve** : composants tableau blanc src/renderer/components/diagram/whiteboard-*.tsx (D-263), non reliés à la console ni partagés en direct ; aucun « annotation » de séance (grep)
- **Sortie externe** : annotations de l'outil de visio
- **Nature** : option nouvelle
- **Décisions** : D-263 (tableau blanc maison)
- **Chantiers** : aucun actif
- **Dépendance de recette** : RD-1c
- **Tranche minimale** : Reporter après RD-2d : annotations = contributions écrites ancrées sur une diapositive
- **Taille** : L
- **Fichiers** : `src/renderer/components/diagram/whiteboard-canvas.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`

## RD-2f — Saisir en séance une action, décision ou réserve rattachée au point

- **Source** : Réunion à distance, point 2 (intégrer les actions saisies en conservant la provenance)
- **Point d'entrée** : Tenue → « Saisir un élément… » et « Proposer une action ou une décision »
- **Existe** : oui
- **Preuve** : guide 09:99-106 et 116-125 ; meetings.createProposal (meetings.ts:442-449, agendaId, excerpt) ; e2e scr-seance-compte-rendu.spec.ts, meetings.spec.ts ; STATUS UC-33
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-08
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter seulement l'horodatage de séance (RD-2c) à la provenance
- **Taille** : —
- **Fichiers** : `src/backend/modules/meetings/service.ts`

## RD-2g — Garder privées les notes d'orateur et les notes de l'animateur

- **Source** : Réunion à distance, point 2 (écarter notes d'orateur et échanges privés)
- **Point d'entrée** : Console (notes d'orateur) ; Tenue (notes par point, notes générales)
- **Existe** : partiel
- **Preuve** : notes d'orateur jamais relayées : public-screen.ts:4-6, guide 09:86 ; mais la copie d'invité contient les notes de chaque point et les notes générales : meetings.ts:605-612 (guestAgendaPointSchema.notes) et 655 (generalNotes), core/meetings/guest.ts:6-8 (brouillon remis tel quel) ; aucune notion de « note privée »
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : R-48 (Q-1, Q-7, Q-21 b) ; D-SD-8
- **Chantiers** : SD (en pause : remise des copies) ; EQUIPE-DROITS (en pause)
- **Dépendance de recette** : deux postes (compte invité)
- **Tranche minimale** : Marque « note privée » sur une note de point/générale, exclue de buildGuestDocument et des contributions recueillies ; essai : l'invité ne la reçoit pas
- **Taille** : M
- **Fichiers** : `src/core/meetings/guest.ts`, `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`
- **Question** : Les notes tapées pendant la séance doivent-elles rester remises aux comptes invités (règle actuelle R-48) avec une option « note privée », ou devenir privées par défaut ? Impact : comportement des réunions existantes.

## RD-2h — Reprendre au bon point après coupure sans dupliquer les entrées

- **Source** : Réunion à distance, point 2 (reconnexion sans doublon)
- **Point d'entrée** : aucun pour une séance à distance
- **Existe** : partiel
- **Preuve** : reprises locales seulement : « Saisie non enregistrée retrouvée » (guide 09:66), « Réessayer l'ajout à l'ordre du jour » sans double création (guide 09:104-105), capture récupérable (recordings.recoverCapture, recordings.ts:228) ; identifiants imposés au rejeu par le point (recordingShares.ts, K14-13)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : SD (en pause)
- **Dépendance de recette** : RD-1c ; coupure réseau réelle
- **Tranche minimale** : Identifiant client par contribution (RD-2d) et dédoublonnage au point ; état de séance (point, diapo) relu à la reconnexion
- **Taille** : M
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/backend/sync-server/server.ts`

## RD-3a — Suivre depuis la réunion la production du brouillon (transcription, classement, extraction)

- **Source** : Réunion à distance, point 3 (à la clôture, déclencher un traitement suivi depuis la réunion)
- **Point d'entrée** : Clôture → brouillon synchrone ; transcription et extraction lancées à la main
- **Existe** : partiel
- **Preuve** : brouillon synchrone à la clôture (service.ts:1457-1472) ; transcription avec avancement (recordings.transcriptionProgress, recordings.ts:154 ; guide 09:381-383) ; extraction d'actions séparée (recordings.extractActions, recordings.ts:232) ; aucun enchaînement
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-07, D-08
- **Chantiers** : MANDAT-AUTONOMIE ; AP-FINALISATION (extraction)
- **Dépendance de recette** : moteur réel pour mesurer le délai
- **Tranche minimale** : Tâche de clôture : si une transcription autorisée existe, régénérer le brouillon avec repères automatiques (RD-2c) et proposer l'extraction ; état affiché dans l'onglet Compte rendu
- **Taille** : M
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/renderer/features/meetings/MinutesPanel.tsx`

## RD-3b — Obtenir un brouillon structuré par point sans prise de notes

- **Source** : Réunion à distance, point 3 (brouillon par point : remarques, questions, réserves, décisions proposées/confirmées, actions)
- **Point d'entrée** : Onglet Compte rendu
- **Existe** : partiel
- **Preuve** : sections par type de réunion et objets liés (guide 09:129-135 ; tests minutes-items*.test.ts, scr-a3-minutes-items.test.ts) ; texte parlé brut sous chaque point (guide 09:157-161) ; aucune classification remarque/question/réserve à partir du texte
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-07, D-08, D-36 (pack SCR-P réserve/remarque, brouillon non validé)
- **Chantiers** : MANDAT-AUTONOMIE ; AP-FINALISATION ; CR-MODELE (actif, MinutesPanel.tsx)
- **Dépendance de recette** : moteur d'extraction (IA locale ou externe) et transcription réelle
- **Tranche minimale** : Étendre l'assistant « Réunion — actions » à des propositions typées (remarque, question, réserve, décision, action) par point, toujours en propositions validées une à une
- **Taille** : L
- **Fichiers** : `src/core/providers/assistants.ts`, `src/backend/modules/providers/service.ts`, `src/core/meetings/minutes.ts`

## RD-3c — Vérifier la source exacte d'une proposition

- **Source** : Réunion à distance, point 3 (pour chaque proposition : passage horodaté ou message d'origine, version présentée)
- **Point d'entrée** : Onglet Propositions (extrait source)
- **Existe** : partiel
- **Preuve** : extrait source affiché (guide 09:267-268 ; STATUS UC-34) ; extraits de transcription dans recording_excerpts (recordings.ts:376-379 ; tests/unit/recordings-excerpts.test.ts) ; ni instant, ni version du support
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-08
- **Chantiers** : AP-FINALISATION ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune pour la preuve simulée
- **Tranche minimale** : Ajouter startMs/endMs et version de pièce (journal RD-2c) à l'extrait ; lien « écouter/lire le passage » pour un relecteur habilité
- **Taille** : M
- **Fichiers** : `src/backend/modules/recordings/service.ts`, `src/renderer/features/meetings/ReviewPanel.tsx`

## RD-3d — Ne retenir que ce qui a été dit, avec la dernière date énoncée

- **Source** : Réunion à distance, point 3 (responsable/échéance explicites sinon « à confirmer » ; négation, hypothèse, correction orale, date remplacée)
- **Point d'entrée** : Assistant « Réunion — actions »
- **Existe** : non
- **Preuve** : parseMeetingActions (src/core/providers/assistants.ts:276) ne fait que lire la réponse du modèle ; consigne MEETING_ACTIONS_SYSTEM (assistants.ts:221-226) sans règle de négation/correction ; aucun essai sur ces cas
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-07 (IA facultative, locale de préférence), D-08
- **Chantiers** : AP-FINALISATION (actif)
- **Dépendance de recette** : modèle réel (local ou externe) et corpus français ; qualité inconnue (guide 09:216)
- **Tranche minimale** : Champ « à confirmer » obligatoire quand responsable/échéance absents ; jeu d'essais du tableau Tablettes (lundi non validé, mardi→jeudi) sur serveur simulé, puis sur modèle réel
- **Taille** : M
- **Fichiers** : `src/core/providers/assistants.ts`, `tests/unit/`
- **Question** : Le CR automatique peut-il s'appuyer sur un modèle d'IA (local de préférence, D-07) pour extraire décisions et actions, la voie sans IA restant le brouillon tiré des notes ? Impact : sans IA, aucun traitement de la négation ou de la date corrigée n'est atteignable.

## RD-3e — Voir à part les décisions validées et les propositions en attente

- **Source** : Réunion à distance, point 3 (distinguer proposition formulée et décision approuvée)
- **Point d'entrée** : Onglet Compte rendu (sections) et Propositions
- **Existe** : oui
- **Preuve** : guide 09:158-161 (« Décisions et actions validées », « Propositions en attente », « Points incertains ») ; guide 09:122-125 (rien n'entre avant validation) ; e2e meetings.spec.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-08
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucune
- **Taille** : —

## RD-3f — Accepter, modifier ou rejeter chaque proposition sans doublon

- **Source** : Réunion à distance, point 3 (relire, corriger, valider ; action confirmée une seule fois au registre)
- **Point d'entrée** : Onglet Propositions (Accepter, Modifier puis accepter, Rejeter)
- **Existe** : oui
- **Preuve** : guide 09:265-282 ; doublons signalés avec confirmation « J'ai vérifié : accepter » ; STATUS UC-33, UC-34, UC-35 (e2e meetings.spec.ts, proposals.spec.ts)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-08
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune ; Windows humain non rejoué
- **Tranche minimale** : Ajouter au jeu Tablettes l'essai « même action dite deux fois → une seule ligne » (alerte de doublon entre propositions issues de deux sources)
- **Taille** : S
- **Fichiers** : `tests/integration/`

## RD-3g — Recevoir une transcription tardive sans perdre les corrections du brouillon

- **Source** : Réunion à distance, point 3 (protéger les corrections manuelles en cas de transcription tardive ou de relance)
- **Point d'entrée** : Onglet Compte rendu → Régénérer à partir de la réunion
- **Existe** : partiel
- **Preuve** : anomalie au regard du mandat : guide 09:138-141 (« les corrections faites à la main dans le brouillon sont alors remplacées ») ; publication refusée si source modifiée ; une fusion à trois points par section existe déjà pour les éditions concurrentes : src/core/meetings/merge.ts:1-12 (node-diff3) et rememberMinutesBase (service.ts:1508-1525)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : R-48 (lot L4.6, fusion)
- **Chantiers** : MANDAT-AUTONOMIE ; CR-MODELE (actif, MinutesPanel.tsx)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Régénération fusionnée : base = dernier brouillon généré, « mien » = brouillon corrigé, « autre » = nouveau rendu ; conflit présenté par section au lieu d'un remplacement
- **Taille** : M
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/core/meetings/merge.ts`, `src/renderer/features/meetings/MinutesPanel.tsx`

## RD-3h — Publier, choisir le public et diffuser depuis la réunion

- **Source** : Réunion à distance, point 3 (publication fige la version, puis confirmation du public et de la diffusion)
- **Point d'entrée** : Compte rendu → Publier ; export HTML/Word ; envoi SMTP (MinutesMailPanel) ou Outlook (MicrosoftMeetingPanel)
- **Existe** : partiel
- **Preuve** : guide 09:143-148 (versions figées, motif de correction) ; guide 09:219-263 (export, courriel) ; MicrosoftMeetingPanel.tsx:1-7 ; e2e bao9-compte-rendu-smtp.spec.ts, conn-m365-ecrans.spec.ts (Graph simulé) ; pas d'édition par public (interne/externe)
- **Sortie externe** : aucune (SMTP ou Graph intégrés) ; messagerie cible non qualifiée
- **Nature** : option nouvelle
- **Décisions** : D-284 (CR par modèle) ; R-48
- **Chantiers** : CR-MODELE (actif : minutes-export.ts, MinutesPanel.tsx) ; Lot 2 bis
- **Dépendance de recette** : serveur SMTP de recette, Exchange sur site
- **Tranche minimale** : Traitée avec le Lot 2 bis (aperçu interne/externe) ; ici, seulement la confirmation du public après publication
- **Taille** : S
- **Fichiers** : `src/renderer/features/meetings/MinutesPanel.tsx`, `src/renderer/features/mailsend/MinutesMailPanel.tsx`

## RD-4a — Régler les durées de conservation de l'audio, du texte et du CR publié

- **Source** : Réunion à distance, point 4 (paramétrer transcription, accès aux sources, durées distinctes audio/texte/CR publié)
- **Point d'entrée** : Rubrique Enregistrements → Conservation
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/recordings.ts:55 (RETENTION_KINDS = audio, transcript) et 100-114 ; guide 09:307-312 ; aucune durée pour le CR publié (meetings.ts sans retention)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-27 (audio et transcription séparément, justifiés par la finalité)
- **Chantiers** : recordings (M clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter un genre « CR publié » à la conservation, avec aperçu et justification, sans effacer les versions avant décision
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/recordings.ts`, `src/backend/modules/recordings/purge.ts`, `src/backend/modules/meetings/service.ts`
- **Question** : Un CR publié (pièce de gouvernance figée) doit-il pouvoir être effacé par une durée de conservation ? Si oui, qui la fixe ? Impact : contredit l'idée de version figée retrouvable.

## RD-4b — Montrer à tous l'état de la collecte

- **Source** : Réunion à distance, point 4 (état actif, suspendu, en panne visible aux présents et aux nouveaux arrivants)
- **Point d'entrée** : Panneau Transcription (« ● Enregistrement en cours », Pause) — poste de l'animateur seulement
- **Existe** : partiel
- **Preuve** : guide 09:337-339 ; état du moteur (guide 09:390-404) ; rien n'est relayé à l'écran public (public-screen.ts:4-6) ni aux participants
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-27 (« informations visibles »), D-42
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : RD-1c pour les distants
- **Tranche minimale** : Ajouter l'état de collecte (actif/suspendu/en panne) au PublicState relayé et à la page des invités
- **Taille** : S
- **Fichiers** : `src/main/public-screen.ts`, `src/renderer/public.tsx`, `src/renderer/features/meetings/SessionConsole.tsx`

## RD-4c — Donner, refuser, retirer l'accord ; arrêter la collecte au retrait

- **Source** : Réunion à distance, point 4 (respecter accords et retraits prévus par la politique)
- **Point d'entrée** : Panneau Transcription (notice, accord) ; Enregistrements → Retirer l'accord
- **Existe** : oui
- **Preuve** : recordings.recordConsent decision granted/refused/withdrawn (recordings.ts:118-120) ; retrait arrête la capture (guide 09:339) et bloque l'envoi (fin-b2-transcription-externe.spec.ts:23 « aucun envoi après retrait ») ; accord par l'organisateur, pas par chaque participant distant
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-27
- **Chantiers** : recordings (M clos)
- **Dépendance de recette** : politique réelle de l'organisation (texte de notice à compléter, guide 09:313-318)
- **Tranche minimale** : Pour la salle à distance : afficher la notice à l'arrivée de l'invité et tracer son accusé (après RD-1c)
- **Taille** : S
- **Fichiers** : `src/backend/modules/recordings/service.ts`

## RD-4d — Transcrire puis ne pas garder l'audio

- **Source** : Réunion à distance, point 4 (transcrire sans archivage durable du son)
- **Point d'entrée** : Panneau Transcription
- **Existe** : partiel
- **Preuve** : le WAV décodé est effacé après transcription (recordings.ts:141-146) mais l'audio d'origine reste jusqu'à la règle de conservation (guide 09:307-312 ; service.ts:1209 « audio supprimé (conservation) »)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-27
- **Chantiers** : recordings (M clos)
- **Dépendance de recette** : moteur local réel
- **Tranche minimale** : Option par réunion « Supprimer le son après transcription réussie », réutilisant la suppression de la conservation
- **Taille** : S
- **Fichiers** : `src/backend/modules/recordings/service.ts`, `src/backend/modules/recordings/purge.ts`, `src/renderer/features/recordings/MeetingRecordingPanel.tsx`

## RD-4e — Envoyer l'audio à un moteur externe seulement avec accord

- **Source** : Réunion à distance, point 4 (envoi à un fournisseur externe : configuration et autorisation explicites)
- **Point d'entrée** : Fournisseurs ; panneau Transcription (aperçu et case d'accord)
- **Existe** : oui
- **Preuve** : guide 09:355-356 et 405 ; e2e fin-b2-transcription-externe.spec.ts:23 ; STATUS UC-31
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-27, D-21
- **Chantiers** : AP-FINALISATION
- **Dépendance de recette** : service externe réel jamais essayé
- **Tranche minimale** : Aucune
- **Taille** : —

## RD-4f — Poursuivre sans oral et voir la lacune dans le CR

- **Source** : Réunion à distance, point 4 (collecte orale coupée : brouillon depuis l'écrit, intervalle manquant marqué)
- **Point d'entrée** : Onglet Compte rendu
- **Existe** : partiel
- **Preuve** : sans transcription le brouillon est tiré des notes et l'écran le dit (guide 09:178-179) ; aucune notion d'intervalle manquant dans spoken.ts
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : panne simulée suffisante ; moteur réel pour la recette
- **Tranche minimale** : Enregistrer les intervalles suspendu/panne (pause de capture, échec du moteur) et produire une mention « Propos non recueillis de hh:mm à hh:mm » au point concerné
- **Taille** : S
- **Fichiers** : `src/core/meetings/spoken.ts`, `src/backend/modules/meetings/service.ts`

## RD-4g — Garder et signaler une transcription interrompue

- **Source** : Réunion à distance, point 4 (transcription partielle visible comme telle)
- **Point d'entrée** : Panneau Transcription → Annuler
- **Existe** : non
- **Preuve** : guide 09:407-412 (« Transcription annulée : rien n'a été conservé ») ; refus au-delà de 4 h (guide 09:421)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : recordings (M clos) ; AP-FINALISATION
- **Dépendance de recette** : moteur réel
- **Tranche minimale** : Conserver les segments reçus avant l'échec comme version « partielle » marquée, utilisable par le mode texte parlé
- **Taille** : M
- **Fichiers** : `src/backend/modules/recordings/service.ts`, `src/backend/modules/providers/localEngine.ts`

## RD-4h — Réserver les sources et ne diffuser que l'approuvé

- **Source** : Réunion à distance, point 4 (sources aux personnes habilitées ; édition distribuée = contenu approuvé pour ce public)
- **Point d'entrée** : Droits (Enregistrements) ; copie d'invité ; export/courriel du CR publié
- **Existe** : partiel
- **Preuve** : droits sur enregistrements : tests access-recordings.test.ts, access-recording-shares.test.ts ; copie d'invité sans transcription (core/meetings/guest.ts:9-11) ; mais brouillon et notes remis aux invités (meetings.ts:610, 655, 661-663) ; export seulement des versions publiées (guide 09:228)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : R-48 ; D-SD-8 ; D-27
- **Chantiers** : SD (en pause) ; EQUIPE-DROITS (en pause)
- **Dépendance de recette** : deux postes, compte invité
- **Tranche minimale** : Lié à RD-2g : option par réunion « remettre aux invités le CR publié seulement »
- **Taille** : S
- **Fichiers** : `src/core/meetings/guest.ts`

## RD-5 — Rejouer la réunion totalement à distance puis hybride, sans recopie des propos

- **Source** : Réunion à distance, point 5 (cadre de recette Tablettes : espace d'équipe, deux postes physiques, invité navigateur, voix en salle et distante, casque, à distance puis hybride)
- **Point d'entrée** : aucun (dépend de RD-1c)
- **Existe** : non
- **Preuve** : aucun e2e à deux postes réels ; w3-5-equipe-deux-postes.spec.ts et w3-3-reunion-assistee.spec.ts:111 sont simulés et individuels pour l'audio ; RD-0c interdit le texte parlé en équipe
- **Sortie externe** : client de visio tiers aujourd'hui
- **Nature** : besoin à confirmer
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : deux PC Windows sur connexions distinctes, serveur média et relais, invité navigateur, salle audiovisuelle, moteur français réel ; à inscrire « à qualifier » avec version, matériel, topologie, moteur, délais
- **Tranche minimale** : Écrire le scénario Tablettes comme e2e simulé (deux applications, transcription fabriquée) dès RD-0c, RD-2c, RD-2d, RD-3d ; recette réelle ensuite
- **Taille** : M
- **Fichiers** : `tests/e2e/`

## RD-5a — Retenir la réserve et le caractère conditionnel, sans MEP approuvée, extrait accessible

- **Source** : Tableau Tablettes, ligne 1 (« On pourrait déployer lundi » / « Lundi n'est pas validé… »)
- **Point d'entrée** : Compte rendu, Propositions
- **Existe** : non
- **Preuve** : dépend de RD-3b, RD-3c, RD-3d ; aucun essai
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-08
- **Chantiers** : AP-FINALISATION
- **Dépendance de recette** : moteur français et modèle réels
- **Tranche minimale** : Cas d'essai sur serveur simulé dans la tranche RD-3d
- **Taille** : S
- **Fichiers** : `tests/integration/`

## RD-5b — Une seule action, échéance jeudi ; question écrite au bon point

- **Source** : Tableau Tablettes, ligne 2 (mardi puis « finalement jeudi » ; question du chat public)
- **Point d'entrée** : Propositions ; Compte rendu
- **Existe** : non
- **Preuve** : dépend de RD-3d (date remplacée), RD-2b (attribution), RD-2d (chat)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-08
- **Chantiers** : AP-FINALISATION ; MANDAT-AUTONOMIE
- **Dépendance de recette** : modèle réel ; deux postes
- **Tranche minimale** : Cas d'essai des tranches RD-3d et RD-2d
- **Taille** : S
- **Fichiers** : `tests/integration/`

## RD-5c — Rejoindre la diapo courante, sans doublon, voix non identifiées à « Salle »

- **Source** : Tableau Tablettes, ligne 3 (invité déconnecté revient sur une autre diapo ; deux voix au micro commun)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : dépend de RD-1c, RD-1d, RD-2h, RD-2b
- **Sortie externe** : client de visio
- **Nature** : option nouvelle
- **Décisions** : D-42
- **Chantiers** : aucun
- **Dépendance de recette** : serveur média, deux connexions, micro de salle
- **Tranche minimale** : Essai après RD-1c
- **Taille** : S

## RD-5d — Voir l'état et la lacune ; CR sans propos inventés ; rédaction reprise sans écraser

- **Source** : Tableau Tablettes, ligne 4 (transcription suspendue ou moteur en panne ; question écrite pendant la coupure)
- **Point d'entrée** : Panneau Transcription ; Compte rendu
- **Existe** : partiel
- **Preuve** : pause de capture et état du moteur existent (guide 09:337-339, 390-404) ; lacune non marquée (RD-4f) ; corrections écrasées à la régénération (RD-3g)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : panne simulée suffisante
- **Tranche minimale** : Couvert par RD-4f + RD-3g + RD-4b
- **Taille** : S

## RD-5e — Une action au registre, version diffusée retrouvable, correction tracée, aucun accès invité aux notes privées

- **Source** : Tableau Tablettes, ligne 5 (validation, correction, diffusion de l'édition approuvée ; invité tente d'ouvrir les notes privées)
- **Point d'entrée** : Propositions ; Compte rendu (Publier, V2 avec motif) ; envoi
- **Existe** : partiel
- **Preuve** : registre unique et versions publiées (RD-3f, guide 09:143-148) ; envoi SMTP/M365 (bao9-compte-rendu-smtp.spec.ts) ; mais la copie d'invité contient les notes (RD-2g)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : R-48
- **Chantiers** : SD (en pause) ; CR-MODELE (actif)
- **Dépendance de recette** : deux postes ; serveur SMTP de recette
- **Tranche minimale** : Couvert par RD-2g ; essai e2e d'invité
- **Taille** : S

## TI-0 — Transformer l'invitation reçue en réunion du projet, avec lien et plateforme reconnus

- **Source** : Assistant chez un tiers (une invitation de partenaire ouvre une fiche)
- **Point d'entrée** : Connecteurs → Microsoft 365 → relevé d'agenda ; Import → fichier .ics
- **Existe** : partiel
- **Preuve** : connectors.m365Agenda (src/core/contracts/api/connectors.ts:428-449) puis connectors.apply ; identité par occurrence iCalUId et annulation lues (src/core/connectors/microsoft/events.ts:6,50,71) ; lieu repris en description (events.ts:59,131) ; pas de joinUrl/onlineMeeting ($select service.ts:742) ; import .ics refuse les récurrences (src/core/imports/ics.ts:22) ; e2e conn-m365-ecrans.spec.ts (Graph simulé)
- **Sortie externe** : Outlook pour ouvrir le lien de la visio
- **Nature** : option nouvelle
- **Décisions** : aucune propre ; D-255 (CONN-M365)
- **Chantiers** : CONN-M365 (clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : compte Microsoft 365 réel ; Exchange sur site non qualifié
- **Tranche minimale** : Lire onlineMeeting.joinUrl/onlineMeetingProvider et reconnaître le lien (Teams, Zoom, Meet, autre) dans la description ; les ranger dans les champs de RD-1a
- **Taille** : S
- **Fichiers** : `src/backend/modules/connectors/microsoft/service.ts`, `src/core/connectors/microsoft/events.ts`

## TI-1 — Demander l'assistant et suivre son état

- **Source** : Assistant chez un tiers, « Présence de l'agent » (invitation, créneau modifié/annulé, attente, admis, refusé, retiré, terminé ; une seule fois par occurrence)
- **Point d'entrée** : aucun (bouton « Demander l'assistant » absent)
- **Existe** : non
- **Preuve** : grep assistant de réunion/bot/Recall/RTMS : aucun code ni branche ; seule identité d'occurrence disponible : iCalUId (events.ts:6)
- **Sortie externe** : service d'assistant tiers ou aucun
- **Nature** : option nouvelle
- **Décisions** : D-07 (IA facultative), D-27 (envoi externe sur accord)
- **Chantiers** : aucun
- **Dépendance de recette** : service d'assistant (hébergé ou éditeur), comptes de deux organisations
- **Tranche minimale** : Machine d'états et fiche « Présence de l'agent » rattachée à la réunion, clé (plateforme, identifiant de réunion, occurrence), adaptateur simulé ; aucun bouton visible tant qu'aucune voie n'est qualifiée
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`
- **Question** : Quelles plateformes vos partenaires imposent-ils réellement (Teams, Zoom, Meet, autres) et un service d'assistant tiers payant et hébergé hors DSI est-il acceptable ? Impact : choix de la voie à qualifier en premier.

## TI-2 — Participer personnellement depuis Project OS

- **Source** : Assistant chez un tiers, « Ta participation » (rejoindre, entendre, parler, voir le support, présenter, répondre depuis Project OS)
- **Point d'entrée** : aucun (bouton « Rejoindre dans Project OS » absent)
- **Existe** : non
- **Preuve** : aucun SDK de participation ; aucune vue web intégrée de visio (grep) ; le mandat compte l'ouverture du navigateur comme écart
- **Sortie externe** : client Teams/Zoom/Meet ou navigateur
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun
- **Dépendance de recette** : SDK éditeur (ACS, Zoom Meeting SDK) et comptes de deux organisations ; licences à évaluer
- **Tranche minimale** : Étude par plateforme ; écart d'autonomie consigné tant qu'aucune voie n'est qualifiée
- **Taille** : XL

## TI-3 — Voir la provenance et les droits de la source

- **Source** : Assistant chez un tiers, « Sources réellement accessibles » (qui a permis la collecte, début, suspension, arrêt, retrait)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : l'accord tracé existant est local (recordings.recordConsent) ; aucun champ « autorisé par l'hôte »
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-27
- **Chantiers** : aucun
- **Dépendance de recette** : plateforme réelle
- **Tranche minimale** : Champs de provenance (qui, quand, rôle) sur la transcription importée de RD-1e
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/recordings.ts`

## TI-4 — Produire le CR du projet à partir de la source partagée

- **Source** : Assistant chez un tiers, « Compte rendu dans le projet » (brouillon unique à réception des sources)
- **Point d'entrée** : Onglet Compte rendu (mode texte parlé)
- **Existe** : partiel
- **Preuve** : chaîne existante dès qu'une transcription est rattachée (RD-0b) ; brouillon unique par réunion (clé meeting_id, service.ts:1452-1456) ; manque l'import de RD-1e et la levée de RD-0c en équipe
- **Sortie externe** : téléchargement manuel de la transcription chez le tiers
- **Nature** : option nouvelle
- **Décisions** : D-08
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : transcription réelle d'un partenaire
- **Tranche minimale** : Couvert par RD-1e + RD-3g (transcription du lendemain sans écraser)
- **Taille** : S

## TI-5 — Obtenir un CR malgré le refus de l'hôte

- **Source** : Assistant chez un tiers, « Échec ou couverture partielle » (demande de CR à l'hôte, contribution par lien projet, notes dans l'application, passages manquants)
- **Point d'entrée** : Tenue (notes dans l'application) ; envoi d'un courriel (SMTP/M365)
- **Existe** : partiel
- **Preuve** : notes par point et brouillon tiré des notes (guide 09:56-66, 155) ; courriel depuis la réunion (MinutesMailPanel, MicrosoftMeetingPanel) mais aucun modèle « demande de transmission » ; aucun lien de contribution externe
- **Sortie externe** : messagerie si l'envoi intégré n'est pas configuré
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : serveur SMTP de recette
- **Tranche minimale** : Phrase type « Demande de transmission du CR/verbatim » dans l'envoi existant ; mention « Séance sans source orale » dans le brouillon
- **Taille** : S
- **Fichiers** : `src/renderer/features/mailsend/MinutesMailPanel.tsx`, `src/core/meetings/minutes.ts`

## TI-Teams — Participer et obtenir les sources d'une réunion Teams d'un partenaire

- **Source** : Assistant chez un tiers, Teams (intégration de participation Microsoft ; assistant visible accepté ; salle d'attente ; PowerPoint Live ; deux organisations)
- **Point d'entrée** : aucun (le connecteur M365 prépare invitations et courriels seulement)
- **Existe** : non
- **Preuve** : MicrosoftMeetingPanel.tsx:1-7 ; invitation.ts:55 (lieu seulement, pas de réunion en ligne) ; aucun appel Graph onlineMeetings/transcripts
- **Sortie externe** : client Teams
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : CONN-M365 (clos)
- **Dépendance de recette** : deux locataires Microsoft 365 de test, ressource ACS, consentement administrateur
- **Tranche minimale** : D'abord la récupération après séance (Graph transcripts, autorisation du partenaire) vers RD-1e ; participation ACS en étude
- **Taille** : L
- **Fichiers** : `src/backend/modules/connectors/microsoft/service.ts`

## TI-Zoom — Participer et obtenir un flux autorisé d'une réunion Zoom

- **Source** : Assistant chez un tiers, Zoom (client intégré ; flux RTMS autorisés par l'hôte)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : grep zoom/RTMS : aucun code
- **Sortie externe** : client Zoom
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun
- **Dépendance de recette** : compte Zoom partenaire, application Marketplace, accord de l'hôte
- **Tranche minimale** : Étude et preuve de concept RTMS hors produit ; voie après séance : import de la transcription Zoom (.vtt) par RD-1e
- **Taille** : L

## TI-Meet — Lire la transcription officielle d'une réunion Meet

- **Source** : Assistant chez un tiers, Google Meet (transcription officielle ; Media API fermée)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : grep meet/google : seul le fournisseur IA Gemini (providers/catalog.ts:97)
- **Sortie externe** : Google Docs (transcription) ou client Meet
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun
- **Dépendance de recette** : compte Google Workspace partenaire avec droit de lecture
- **Tranche minimale** : Import du document de transcription exporté par RD-1e ; connecteur API seulement après qualification
- **Taille** : M

## TI-Autre — Détecter le type d'invitation et afficher les capacités prouvées

- **Source** : Assistant chez un tiers, « Autre plateforme, portail privé ou téléphone »
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : aucun classement de lien (TI-0)
- **Sortie externe** : portail ou téléphone du tiers
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun
- **Dépendance de recette** : invitations réelles variées
- **Tranche minimale** : Table des capacités par plateforme (prouvé / à qualifier / sans source) affichée sur la fiche, alimentée par TI-0
- **Taille** : S
- **Fichiers** : `src/core/meetings/`

## TI-Recette — Prouver chaque variante et ce que chacun obtient

- **Source** : Assistant chez un tiers, recette sur deux organisations indépendantes (acceptation, refus, attente, retrait, report, annulation, deux occurrences de même nom, reconnexion, transcription du lendemain, séance sans trace)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : aucun essai ; seuls des connecteurs simulés (conn-m365-ecrans.spec.ts)
- **Sortie externe** : clients des plateformes
- **Nature** : besoin à confirmer
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : comptes Teams/Zoom/Meet de test dans deux organisations ; service d'assistant ; à inscrire « à qualifier »
- **Tranche minimale** : Grille de recette par ligne (ce que fait le chef, ce que reçoit l'agent, action de l'hôte, données manquantes, édition de CR) jouée d'abord avec adaptateur simulé (TI-1)
- **Taille** : M
- **Fichiers** : `tests/e2e/`

## S18 — Tenir son rôle dans un COPIL hébergé par le partenaire et finir avec un CR ou une lacune déclarée

- **Source** : Situation 18 · Comité organisé par un tiers (admettre, refuser, retirer l'assistant ; participation en direct et obtention du CR testées séparément)
- **Point d'entrée** : Réunion du projet (notes, propositions, CR) ; aucun accès à la séance tierce
- **Existe** : partiel
- **Preuve** : notes et CR dans l'application (RD-0a, RD-3e, RD-3f) ; aucune participation (TI-2) ni assistant (TI-1) ; pas d'import de source (RD-1e)
- **Sortie externe** : client de visio du partenaire ; téléchargement manuel de la transcription
- **Nature** : option nouvelle
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : comptes partenaires réels
- **Tranche minimale** : RD-1e + TI-0 + TI-5 : fiche depuis l'invitation, notes en séance, import de la transcription autorisée, mention de lacune ; participation et assistant consignés « écart ouvert »
- **Taille** : M
- **Fichiers** : `src/backend/modules/recordings/service.ts`, `src/core/connectors/microsoft/events.ts`

## EXT-P1 — Choisir la voie externe sur des mesures

- **Source** : Découvrir les situations, P1 « Prouver la réunion externe » (comparer intégration éditeur, service d'assistant, récupération officielle)
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : aucune étude dans docs/conception (grep webrtc/recall/RTMS : seulement le mandat et d'anciennes revues de sécurité)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun
- **Dépendance de recette** : comptes et plateformes réellement employés par la DSI
- **Tranche minimale** : Étude comparative (capacités, admission, coût, hébergement, rétention, réversibilité, licences) avant tout code de TI-1/TI-2
- **Taille** : M
- **Fichiers** : `docs/conception/`

