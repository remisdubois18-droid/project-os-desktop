# Cartographie de l'existant — L2bis-reunions — Lot 2 bis « Réunions, présentations et diffusion de contenu » (avec les situations 13, 16 et 17)

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule sur /home/user/wt-mandat, tête c45633769. Aucun build, essai ni fichier modifié. Les preuves viennent du code lu, des guides 04, 08, 09, 12 et 15, des noms d'essais, du registre et de DECISIONS.md. Aucun essai n'a été exécuté.

1. Ce qui est déjà couvert (à revérifier par l'écran sur le produit assemblé) :
- console de séance et minuteur ;
- écran public durci, écran noir, notes et diapositive suivante gardées privées (D-42) ;
- diapositives rendues par LibreOffice et pdf.js ;
- invitation dans l'espace (R-48) ;
- propositions validées par un humain ;
- compte rendu versionné et figé ;
- envoi du compte rendu par SMTP ou Microsoft 365, avec aperçu exact et accord unique (pas de second envoi).

2. Anomalies (comportement attendu par le mandat et défaut du code actuel) :
- A5 : une invitation Outlook ne se modifie ni ne s'annule ;
- A7 : IMAP est obligatoire pour une messagerie qui ne fait qu'envoyer ;
- C3 : projeter une V2 du module Documents impose de rejoindre le fichier par son chemin ;
- D1 : pas de clavier ni de télécommande pour les diapositives ;
- D4 : pas de PDF ni d'image dans le volet Diapositives ;
- D8 : aucun traitement du débranchement d'écran (aucun écouteur display-removed ou display-added dans src/main) ;
- D9 : la position de la console est perdue après une interruption.

3. Grands manques, options nouvelles :
- B1 à B10 : éditeur de diaporama (deck-build.ts ne sait faire que titre, puces et tableau, sans image ni notes) ;
- C1 : édition interne d'un PPTX reçu (aujourd'hui « Ouvrir pour modifier », sortie PowerPoint, choix UC-26 que le mandat déclare changé) ;
- D11 à D14 : salle à distance et lien invité sans compte, sans aucune base WebRTC. Leur hébergement est encadré par D-01, D-13 et D-26 (aucun serveur obligatoire) ;
- E4 à E8 : dossier multi-pièces, destinataires réutilisés, aperçu interne ou externe, livraison et lecture.

4. Point de vigilance sur les chantiers et les fichiers :
- MANDAT-AUTONOMIE, tranche L1-B (actif), détient déjà src/backend/modules/meetings/service.ts, meetings/index.ts et src/core/contracts/api/meetings.ts. Les tranches A1, A6, E1 et S17 devront s'enchaîner après L1-B ou passer par un élargissement inscrit au registre.
- CR-MODELE (actif, étape 3 arrêtée) détient MinutesPanel.tsx et minutes-export.ts.
- SD et EQUIPE-DROITS sont actifs mais en pause (D-281, D-282). Ils couvrent sync.fetchCopyAttachment, les droits et pptx-outbound.ts (CH-125).
- Tous les autres fichiers du domaine appartiennent à des chantiers clos : C, SCR-E4, SCR-E5b à E5d, SCR-E6, B1, BAO-7, BAO-9, CONN-M365-2, CF-COURRIEL-SUITES, FMT-PPTX2. Ils sont maintenus par COORD ; un contrôle CTRL-5 est requis avant chaque tranche.

5. Branches non intégrées : aucune ne porte un éditeur de diapositives ni une salle à distance. Recherche faite sur les noms contenant diapo, slide, deck, seance, salle, visio, pptx, m365 et invit. Les branches trouvées sont toutes des chantiers déjà inscrits au registre.

6. Ordre de dépendances proposé :
- tranches courtes, peu de risque : D4, D1, D8, D9, A5, A7, E7, B3, B10, S16 (taille S) ;
- puis B4 (brique image, qui débloque B5, B6 et B8) et A1 avec C3 ;
- puis E1, E4 et E6 ;
- puis B1 et C1 (taille L) ;
- enfin D11, D12 et D13 (taille XL) après réponse du propriétaire sur l'hébergement.

7. Hypothèse à qualifier : Exchange sur site n'annoncerait pas toujours AUTH PLAIN (souvent LOGIN ou NTLM), ce qui toucherait A7 et A8.

8. Dépendances de recette communes :
- poste Windows à deux écrans et télécommande ;
- LibreOffice installé ;
- corpus PPTX réel produit par PowerPoint ;
- serveur SMTP de recette sur site, Exchange sur site ou compte Microsoft 365 réel ;
- deux postes sur des réseaux distincts et un invité dans son navigateur.

## L2bis-A1 — Composer un dossier de séance (participants, rôles, ordre du jour, décisions attendues, pièces versionnées) à partir d'un point d'avancement ou de la réunion précédente, en réutilisant les éléments du projet

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : Onglet Réunions > Planifier une réunion > étape Préparation (PreparationPanel.tsx, meetings.preparation)
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/meetings.ts:250-284 (sections open_actions, decisions_pending, proposals_pending, previous_outputs, since_previous ; previousMeeting) ; meetings.addParticipant avec role (meetings.ts ~384) ; meetings.addAttachment par sourcePath/fileRef seulement, aucune version de document (meetings.ts ~415) ; guide 09 § Préparer une réunion (l.44-54) et § Réunion suivante (l.284) ; e2e tests/e2e/meetings.spec.ts. Le point d'avancement (ReportsTab.tsx) n'a aucun lien vers une réunion : « prochaine réunion » n'est qu'un texte du rapport (core/reports/deck.ts:74).
- **Sortie externe** : aucune pour l'ordre du jour ; pièces : copier le chemin d'un fichier (pas de choix d'une version du module Documents)
- **Nature** : option nouvelle
- **Décisions** : UC-29 (R-13 types de réunion) ; D-04 (une action alimente plusieurs vues)
- **Chantiers** : C (clos, fichiers maintenus par COORD) ; MANDAT-AUTONOMIE tranche L1-B (actif) détient src/backend/modules/meetings/service.ts, meetings/index.ts et src/core/contracts/api/meetings.ts ; BAO-7 (clos) pour ReportsTab
- **Dépendance de recette** : aucune (Linux suffit)
- **Tranche minimale** : Depuis un point d'avancement : « Préparer la réunion de comité » qui planifie la réunion, reprend les sections de préparation existantes et joint, par fileRef, le diaporama de comité et des versions choisies du module Documents (référence de version gardée sur la pièce) ; champ « décisions attendues » alimenté par decisions_pending
- **Taille** : M
- **Fichiers** : `src/renderer/features/reports/ReportsTab.tsx`, `src/renderer/features/meetings/PreparationPanel.tsx`, `src/backend/modules/meetings/service.ts`, `src/core/contracts/api/meetings.ts`

## L2bis-A2 — Inviter un membre dans l'espace (sans courriel) et lui donner une copie de lecture de la réunion

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : Préparation > Participants (sélecteur de compte en espace d'équipe) ; côté invité : GuestCopyPanel (meetings.listInvited, meetings.getGuestCopy)
- **Existe** : oui
- **Preuve** : src/core/contracts/api/meetings.ts:333-343 (R-48) ; GuestCopyPanel.tsx:1-30 ; sync.fetchCopyAttachment (src/core/contracts/api/sync.ts:572) ; e2e tests/e2e/meetings-invite.spec.ts « inviter un membre de l'équipe… et retirer l'invitation », « hors espace d'équipe : aucun sélecteur de compte »
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : R-48 (Q-2 l'invité lit seulement, Q-14, Q-21 (b))
- **Chantiers** : C (clos) ; module sync détenu par K, zone SD en pause (D-282) ; EQUIPE-DROITS (actif, en pause D-281/D-282) pour les droits
- **Dépendance de recette** : deux postes en espace d'équipe (point de synchronisation)
- **Tranche minimale** : Aucune tranche : vérifier par le point d'entrée sur le produit assemblé à deux postes
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/GuestCopyPanel.tsx`, `src/renderer/features/meetings/Participants.tsx`

## L2bis-A3 — Envoyer l'invitation par courriel (messagerie du projet, SMTP sur site) avec un événement calendrier reconnu par la messagerie cible

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : aucun (la messagerie du projet n'envoie que les communications et le compte rendu publié)
- **Existe** : non
- **Preuve** : connectors.mailPreviewSend/mailSend (src/core/contracts/api/connectors.ts:241-265, 391-394) : texte + une pièce CR seulement ; mail-wire.ts:619-634 (multipart/mixed, une pièce) ; aucune occurrence de text/calendar ni METHOD:REQUEST dans src (grep) ; seule l'invitation Microsoft 365 existe (MicrosoftMeetingPanel.tsx)
- **Sortie externe** : Outlook ou autre client de messagerie pour inviter hors Microsoft 365
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : BAO-9 et CF-COURRIEL-SUITES (clos) pour mail-service.ts et mail-wire.ts ; CH-138 et CH-304 (passages partagés sur mail-service.ts) ; CONN-M365-2 (clos)
- **Dépendance de recette** : serveur SMTP de recette sur site et client de messagerie cible (Outlook sur Exchange sur site) ; destinataires de recette
- **Tranche minimale** : Invitation iCalendar (iMIP : METHOD:REQUEST, UID stable par réunion, SEQUENCE) jointe en text/calendar à un courriel de la messagerie du projet, avec le même circuit aperçu exact + accord unique ; réutilise core/connectors/ics.ts et buildMessageWithAttachment
- **Taille** : M
- **Fichiers** : `src/backend/modules/connectors/mail-wire.ts`, `src/backend/modules/connectors/mail-service.ts`, `src/core/connectors/ics.ts`, `src/core/contracts/api/connectors.ts`, `src/renderer/features/mailsend/MinutesMailPanel.tsx`

## L2bis-A4 — Mettre à jour le calendrier (agenda) des participants quand la réunion est planifiée ou déplacée

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : Connecteurs > agenda ICS sortant / CalDAV (UC39.connecteurs) ; panneau Outlook > Inviter par Outlook
- **Existe** : partiel
- **Preuve** : src/backend/modules/connectors/caldav.ts:1-17 (PUT/DELETE conditionnels de l'agenda sortant) ; microsoft/service.ts:874 (POST me/events : création seule) ; guide 12 l.459-464 (« une réunion n'a pas d'heure dans Project OS, les heures sont à saisir ») ; e2e tests/e2e/conn-m365-ecrans.spec.ts (serveur simulé)
- **Sortie externe** : Outlook pour suivre les réponses (guide 12 l.495) ; l'agenda des invités n'est pas mis à jour par l'ICS sortant
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : CF (clos) puis CF-FINALISATION (actif) pour les connecteurs ; CONN-M365-2 (clos)
- **Dépendance de recette** : compte Microsoft 365 réel ou Exchange sur site ; serveur CalDAV réel
- **Tranche minimale** : Heure de début et de fin facultatives sur la réunion, reprises par l'invitation et par l'ICS sortant ; même UID pour toute mise à jour
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`, `src/backend/modules/connectors/microsoft/service.ts`

## L2bis-A5 — Modifier ou annuler une réunion et propager le changement aux invitations déjà envoyées

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : Fiche et statut > Annulée (lecture seule) ; aucune commande de modification ou d'annulation d'invitation
- **Existe** : partiel
- **Preuve** : guide 09 l.293-296 (réunion annulée en lecture seule) ; guide 12 l.492 (« une réunion annulée ne propose aucun envoi ») ; microsoft/service.ts:874 POST seulement, aucun PATCH ni cancel (grep) ; e2e meetings.spec.ts (statut annulé)
- **Sortie externe** : Outlook pour modifier ou annuler l'événement envoyé
- **Nature** : anomalie
- **Décisions** : aucune
- **Chantiers** : CONN-M365-2 (clos, fichiers à COORD) ; C (clos)
- **Dépendance de recette** : compte Microsoft 365 réel ; messagerie cible
- **Tranche minimale** : Mémoriser l'identifiant de l'événement Graph renvoyé à l'envoi (déjà rattaché pour ne pas le reproposer) ; « Mettre à jour l'invitation » (PATCH me/events/{id}) et « Annuler l'invitation » (POST …/cancel) avec aperçu + accord ; pour SMTP, METHOD:CANCEL après A3
- **Taille** : S
- **Fichiers** : `src/backend/modules/connectors/microsoft/service.ts`, `src/core/contracts/api/connectors.ts`, `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`

## L2bis-A6 — Distinguer présence et droit d'accès aux pièces (annexes autorisées par participant ou public)

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : Tenue > Participants (Présence) ; copie invitée (pièces à la demande)
- **Existe** : partiel
- **Preuve** : ATTENDANCES (src/core/contracts/api/meetings.ts:82) ; contrôle des présences à la transition Tenue (guide 09 l.108-114) ; GuestCopyPanel.tsx:1-6 (toutes les pièces de la copie, métadonnées puis fetch) ; aucune autorisation par pièce (grep)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : R-48 ; D-275 (droits simples par rubrique) ; D-282 (droits en pause)
- **Chantiers** : EQUIPE-DROITS (actif, en pause) ; SD (actif, en pause) pour sync.fetchCopyAttachment
- **Dépendance de recette** : deux postes en espace d'équipe
- **Tranche minimale** : Case « diffusable aux invités » par pièce jointe, lue par la copie invitée et par le dossier de diffusion (E4)
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`, `src/renderer/features/meetings/GuestCopyPanel.tsx`
- **Question** : Faut-il un droit par pièce (diffusable aux invités oui/non) ou une liste de destinataires autorisés par pièce ?

## L2bis-A7 — Envoyer par la voie SMTP sur site (relais interne, sans boîte IMAP)

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : Page Connecteurs > messagerie du projet (connectors.mailCreate)
- **Existe** : partiel
- **Preuve** : connectors.ts:372-377 (imap obligatoire, smtp facultatif) ; mail-wire.ts:735-738 (sans identifiant : aucune AUTH, relais possible ; sinon AUTH PLAIN seul) ; guide 15 fin de § Envoyer par courriel (« serveurs simulés seulement, jamais contre un serveur réel »)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : Q-23 (imapflow) ; M-18 option (a) (SMTP écrit par le projet)
- **Chantiers** : BAO-9, CF-COURRIEL-SUITES (clos) ; CF-FINALISATION (actif, réseau d'entreprise CF-R)
- **Dépendance de recette** : serveur SMTP de recette sur site (Exchange ou relais), poste Windows sur le réseau de l'organisation
- **Tranche minimale** : Rendre IMAP facultatif à la création d'une messagerie d'envoi seul ; ajouter AUTH LOGIN si le serveur n'annonce pas PLAIN (hypothèse fréquente sur Exchange sur site, à qualifier)
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/connectors.ts`, `src/backend/modules/connectors/mail-service.ts`, `src/backend/modules/connectors/mail-wire.ts`

## L2bis-A8 — Inviter sur une messagerie Exchange sur site (pas Microsoft 365)

- **Source** : Lot 2 bis, Avant la réunion
- **Point d'entrée** : aucun (seul Microsoft Graph est relié)
- **Existe** : non
- **Preuve** : connectors.m365* (connectors.ts:396-460) : Microsoft Graph seulement ; aucune occurrence d'EWS ni d'Exchange sur site dans src ni dans docs/guide (grep) ; le mandat écrit que le connecteur Microsoft 365 ne qualifie pas Exchange sur site
- **Sortie externe** : Outlook
- **Nature** : option nouvelle
- **Décisions** : Q-SD-22/Q-SD-23 (connecteur que l'organisation configure, aucun serveur fourni) par analogie seulement
- **Chantiers** : CF-FINALISATION (actif)
- **Dépendance de recette** : Exchange sur site réel (version), compte de recette, poste Windows du domaine
- **Tranche minimale** : Couvrir par A3 (iMIP sur SMTP, traité par Outlook et Exchange) puis qualifier sur Exchange sur site ; EWS seulement si l'iMIP ne suffit pas
- **Taille** : M
- **Fichiers** : `src/backend/modules/connectors/mail-wire.ts`, `src/backend/modules/connectors/mail-service.ts`
- **Question** : Quelle version d'Exchange sur site est la cible, et l'invitation par courriel iCalendar via le relais SMTP suffit-elle, ou faut-il écrire directement dans l'agenda (EWS) ?

## L2bis-B1 — Créer et modifier les diapositives du projet : réordonner, dupliquer, supprimer, modifier le texte

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Points d'avancement > Exporter le diaporama (report.exportDeck), qui écrit un fichier à un chemin choisi, sans édition
- **Existe** : non
- **Preuve** : src/core/presentations/deck-build.ts:14-17 (DeckSlide : title, bullets, table) et 142 (buildDeck) ; src/core/reports/deck.ts:51-76 (liste figée de diapositives) ; ReportsTab.tsx:31 ; guide 04 l.1207-1212 ; essais tests/unit/bao-7-diaporama.test.ts, e2e tests/e2e/bao-7-diaporama.spec.ts ; aucune méthode slides.* ou deck edit (grep)
- **Sortie externe** : PowerPoint pour toute modification du diaporama
- **Nature** : option nouvelle
- **Décisions** : BAO-7 Question 3 (écrivain neutre, proposition appliquée en attendant) ; UC-26 (ouverture dans l'éditeur du poste, que le mandat déclare changée)
- **Chantiers** : BAO-7 (clos) ; reports/service.ts partagé COORD, BAO-7, COORD-FUITES-D268 (CH-189, CH-201, CH-206)
- **Dépendance de recette** : PowerPoint ou LibreOffice pour relire le fichier produit (contrôle seulement)
- **Tranche minimale** : Diaporama du projet enregistré comme liste de DeckSlide (initialisée depuis reportDeckSlides), éditeur en liste : monter, descendre, dupliquer, supprimer, modifier le texte et les cellules ; export par buildDeck ; une version par enregistrement
- **Taille** : L
- **Fichiers** : `src/core/presentations/deck-build.ts`, `src/core/reports/deck.ts`, `src/backend/modules/reports/service.ts`, `src/core/contracts/api/reports.ts`, `src/renderer/features/reports/ReportsTab.tsx`

## L2bis-B2 — Reprendre la charte de l'organisation (masque, thème, polices, logo) dans le diaporama produit

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : aucun pour le diaporama ; la génération depuis un modèle PPTX existe dans Documents (remplissage d'emplacements seulement)
- **Existe** : non
- **Preuve** : deck-build.ts:1-5 et 39 (police Arial, masque neutre) ; guide 04 l.1209-1210 (« n'utilise pas le modèle PowerPoint de votre organisation ») ; pptx.ts:1-10 (génération : seuls les paragraphes à emplacement changent)
- **Sortie externe** : PowerPoint pour appliquer la charte
- **Nature** : option nouvelle
- **Décisions** : UC-23/UC-25 (modèles)
- **Chantiers** : FORMATS (UC23.formats-presentations, UC25.generation) ; BAO-7 (clos)
- **Dépendance de recette** : modèle .potx réel de l'organisation
- **Tranche minimale** : buildDeck accepte un modèle .potx importé : reprend ses parties masque, dispositions et thème et place les diapositives sur ses dispositions titre / titre et contenu
- **Taille** : M
- **Fichiers** : `src/core/presentations/deck-build.ts`, `src/backend/modules/documents/pptx.ts`, `src/backend/modules/reports/service.ts`

## L2bis-B3 — Inclure un KPI daté (valeur, unité, date de mesure, source)

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Diaporama de comité : la météo et l'avancement sont repris en texte, avec la date du point en sous-titre
- **Existe** : partiel
- **Preuve** : core/reports/deck.ts:56-59 (sous-titre « Point du … · Météo », diapositive « Avancement » en puce)
- **Sortie externe** : PowerPoint pour une tuile KPI
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : BAO-7 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Type de diapositive « kpi » (valeur, unité, date de mesure, source) dans DeckSlide, rempli depuis le cliché du point
- **Taille** : S
- **Fichiers** : `src/core/presentations/deck-build.ts`, `src/core/reports/deck.ts`

## L2bis-B4 — Inclure un graphique (budget, avancement, portefeuille)

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Graphiques ECharts à l'écran (BAO-6) ; aucune insertion dans le diaporama
- **Existe** : non
- **Preuve** : deck-build.ts:4 (« aucune image ») ; src/renderer/components/chart/* sans export d'image (grep getDataURL : seul SlidePage.tsx:57)
- **Sortie externe** : capture d'écran et PowerPoint
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : BAO-6, FINITIONS-D280 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Type de diapositive « image » (p:pic + partie média PNG) dans buildDeck ; image du graphique tirée d'ECharts en PNG. La même brique sert à B5, B6 et B8
- **Taille** : M
- **Fichiers** : `src/core/presentations/deck-build.ts`, `src/renderer/components/chart/loader.ts`

## L2bis-B5 — Inclure une frise (planning)

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Vue Frise > export PDF (documents.exportTimelinePdf) ; aucune insertion dans le diaporama
- **Existe** : non
- **Preuve** : src/core/contracts/api/documents.ts:916 (exportTimelinePdf) ; TimelinePrintDialog.tsx ; deck-build.ts sans image
- **Sortie externe** : PowerPoint
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : COORD (vues)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Après B4 : image PNG de la frise insérée par le type « image »
- **Taille** : S
- **Fichiers** : `src/renderer/features/projects/views/TimelineView.tsx`, `src/core/presentations/deck-build.ts`

## L2bis-B6 — Inclure une photo

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : aucun dans le diaporama (les images PNG ou JPEG existent dans le tableau blanc)
- **Existe** : non
- **Preuve** : deck-build.ts:4 ; TABLEAU-BLANC (images PNG et JPEG bornées, e2e tests/e2e/tableau-blanc-7-images.spec.ts)
- **Sortie externe** : PowerPoint
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : TABLEAU-BLANC (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Après B4 : choisir un fichier image (bornes et contrôles de signature repris du tableau blanc)
- **Taille** : S
- **Fichiers** : `src/core/presentations/deck-build.ts`

## L2bis-B7 — Inclure et modifier un tableau

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Diaporama de comité : tableau des retards généré
- **Existe** : partiel
- **Preuve** : deck-build.ts:17 (kind table) ; core/reports/deck.ts:60-69 ; aucun tableau libre ni modifiable
- **Sortie externe** : PowerPoint pour modifier le tableau
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : BAO-7 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Inclus dans B1 (édition des cellules d'une diapositive table)
- **Taille** : S
- **Fichiers** : `src/core/presentations/deck-build.ts`

## L2bis-B8 — Inclure un schéma (carte d'idées, procédure, tableau blanc)

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Schémas > Exporter en PNG (documents.exportDiagramPng) ; aucune insertion
- **Existe** : non
- **Preuve** : src/core/contracts/api/documents.ts:995 (exportDiagramPng) ; diagrams/ExportActions.tsx
- **Sortie externe** : PowerPoint
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : SCHEMAS, TABLEAU-BLANC (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Après B4 : schéma choisi, PNG produit par exportDiagramPng puis inséré
- **Taille** : S
- **Fichiers** : `src/core/presentations/deck-build.ts`, `src/renderer/features/diagrams/ExportActions.tsx`

## L2bis-B9 — Inclure une décision (objet du projet : intitulé, statut, validation)

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : Diaporama de comité : diapositive « Décisions attendues » (liste)
- **Existe** : partiel
- **Preuve** : core/reports/deck.ts:73 (listSlide 'Décisions attendues')
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-08 (validation humaine)
- **Chantiers** : BAO-7 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Type « décision » relié à un objet (référence, statut, date, validée par), relu au moment de l'export
- **Taille** : S
- **Fichiers** : `src/core/reports/deck.ts`, `src/core/presentations/deck-build.ts`

## L2bis-B10 — Rédiger des notes d'orateur dans le diaporama produit

- **Source** : Lot 2 bis, Création et modification du support
- **Point d'entrée** : aucun pour l'écriture ; la lecture des notes d'un PPTX reçu existe en séance
- **Existe** : partiel
- **Preuve** : deck-build.ts:156 (notesSz seul, aucune partie notesSlide) ; slideNotes pptx.ts:266 ; tests/unit/pptx-notes.test.ts, pptx-notes-masquees.test.ts ; e2e meetings-slides.spec.ts (« notes en console seulement »)
- **Sortie externe** : PowerPoint pour écrire les notes
- **Nature** : option nouvelle
- **Décisions** : D-42 (notes jamais à l'écran public)
- **Chantiers** : BAO-7 (clos) ; CORR-UC30-NOTES-MASQUEE (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Champ notes sur DeckSlide écrit en parties notesSlide avec relation, relu par slideNotes (essai aller-retour)
- **Taille** : S
- **Fichiers** : `src/core/presentations/deck-build.ts`, `tests/unit/bao-7-diaporama.test.ts`

## L2bis-C1 — Modifier le titre d'une diapositive et une cellule de tableau d'un PPTX reçu, dans Project OS

- **Source** : Lot 2 bis, PPTX reçu
- **Point d'entrée** : Documents > Ouvrir pour modifier (éditeur du poste) ; Visionneuse en lecture seule
- **Existe** : non
- **Preuve** : guide 08 l.283-286 (« La visionneuse ne modifie jamais le fichier : pour le modifier, Ouvrir pour modifier reste le chemin ») ; registre UC26.ouverture-editeur ; aucun connecteur de coédition construit (grep onlyoffice, wopi : aucun code)
- **Sortie externe** : PowerPoint
- **Nature** : option nouvelle
- **Décisions** : UC-26 (choix ancien changé par le mandat) ; D-SD-7, Q-SD-17, Q-SD-22, Q-SD-23 (coédition par un connecteur vers un serveur mis en place par l'organisation, aucun serveur fourni)
- **Chantiers** : FORMATS (UC26.ouverture-editeur, UC23.formats-presentations) ; SD (actif, en pause) pour la coédition
- **Dépendance de recette** : corpus PPTX réel produit par PowerPoint (masque, graphiques, notes) ; contrôle d'ouverture dans PowerPoint sous Windows
- **Tranche minimale** : Édition limitée native : liste des zones de texte de titre et des tableaux a:tbl d'une diapositive par le moteur DrawingML, modification en place des seuls paragraphes ou cellules touchés, enregistrement en nouvelle version par le chemin documents.importVersion
- **Taille** : L
- **Fichiers** : `src/backend/modules/documents/pptx.ts`, `src/core/presentations/drawingml.ts`, `src/backend/modules/documents/service.ts`, `src/renderer/components/viewer/DocumentViewer.tsx`
- **Question** : Pour l'édition interne des PPTX reçus, acceptez-vous une édition native limitée (titres, textes, cellules de tableau) plutôt qu'un composant bureautique complet (ONLYOFFICE ou Collabora par connecteur, D-SD-7) ?

## L2bis-C2 — Garder l'original et enregistrer la version modifiée en V2

- **Source** : Lot 2 bis, PPTX reçu
- **Point d'entrée** : Documents > importer une version (versions conservées) ; pièce jointe de réunion non versionnée
- **Existe** : partiel
- **Preuve** : documents.importFile, documents.importVersion (documents.ts:1233-1243) ; UC27.versions-recherche (FORMATS) ; meetings.addAttachment sans version (meetings.ts ~405-420)
- **Sortie externe** : aucune côté Documents
- **Nature** : option nouvelle
- **Décisions** : UC-27
- **Chantiers** : FORMATS ; C (clos) pour les pièces jointes
- **Dépendance de recette** : aucune
- **Tranche minimale** : Inclus dans C1 (V2 par importVersion) et A1 (pièce jointe reliée à une version de document)
- **Taille** : S
- **Fichiers** : `src/backend/modules/documents/service.ts`, `src/backend/modules/meetings/service.ts`

## L2bis-C3 — Projeter la V2 en séance

- **Source** : Lot 2 bis, PPTX reçu
- **Point d'entrée** : Tenue > volet Diapositives (pièces jointes de la réunion seulement)
- **Existe** : partiel
- **Preuve** : SlidesPane.tsx:41-42 (decks = attachments de meetings.get) ; documents.viewVersion (documents.ts:1035) rend déjà une version en PDF ; une version du module Documents doit être rejointe à la réunion par son chemin
- **Sortie externe** : aucune, mais une ressaisie (chemin du fichier)
- **Nature** : anomalie
- **Décisions** : D-42
- **Chantiers** : SCR-E5c (clos, UC30.diapositives-rendues) ; B1-VISIONNEUSE-DOCUMENTS (clos)
- **Dépendance de recette** : LibreOffice installé (convertisseur facultatif)
- **Tranche minimale** : SlidesPane propose aussi les versions de documents reliées à la réunion (après A1) et les rend par documents.viewVersion
- **Taille** : S
- **Fichiers** : `src/renderer/features/meetings/SlidesPane.tsx`

## L2bis-C4 — Indiquer avant l'édition toute perte (dispositions, masque, polices, graphiques, notes) et la vérifier sur un corpus réel

- **Source** : Lot 2 bis, PPTX reçu
- **Point d'entrée** : Inspection d'un modèle (documents.inspectFile, reviewTemplate) ; rien avant une édition
- **Existe** : partiel
- **Preuve** : pptx.ts:95-101 (libellés Diapositives, Notes, Dispositions, Masques) ; summarizeInspection, packageRemarks, unreadableParts (package.ts) ; guide 08 l.312-315 (« Aucun vrai fichier de PowerPoint, Word ou Excel n'a été essayé »)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : FORMATS ; FMT-PPTX (clos)
- **Dépendance de recette** : corpus PPTX réel ou représentatif (masque, SmartArt, graphiques natifs, notes, polices non système) ; PowerPoint sous Windows pour vérifier la fidélité
- **Tranche minimale** : Bilan avant édition tiré de l'inspection existante (parties non lues, graphiques, SmartArt, médias, polices) et essai aller-retour qui compare octet pour octet les parties non touchées
- **Taille** : M
- **Fichiers** : `src/backend/modules/documents/pptx.ts`, `src/backend/modules/documents/package.ts`

## L2bis-C5 — Préserver les données que l'utilisateur n'a pas modifiées

- **Source** : Lot 2 bis, PPTX reçu
- **Point d'entrée** : Génération depuis un modèle (seuls les paragraphes à emplacement changent)
- **Existe** : partiel
- **Preuve** : pptx.ts:1-10 ; replaceInPart, writeEntries (package.ts) ; essais FMT-PPTX (e2e tests/e2e/fmt-pptx-ecarts.spec.ts)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : FORMATS
- **Dépendance de recette** : corpus réel
- **Tranche minimale** : Inclus dans C1 et C4 (essai d'invariance des parties non touchées)
- **Taille** : S
- **Fichiers** : `src/backend/modules/documents/package.ts`

## L2bis-D1 — Piloter la séance depuis la console : point courant, minuteur, clavier ou télécommande pour les diapositives

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Réunion > étape Tenue > SessionConsole (Précédent/Suivant, minuteur) et SlidesPane (boutons)
- **Existe** : partiel
- **Preuve** : SessionConsole.tsx:31-152 ; SlidesPane.tsx:171-181 (boutons seulement, aucun gestionnaire clavier) ; main.ts ~158-162 (Espace et Échap = écran noir dans la fenêtre publique) ; le clavier de DocumentViewer.tsx:149 n'est pas repris ; tests/unit-web/session-console.test.ts
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : D-42 (D4 (a) diapositives et points indépendants)
- **Chantiers** : SCR-S1, SCR-E4, SCR-E5c (clos) ; COORD
- **Dépendance de recette** : télécommande de présentation réelle (émet PageDown/PageUp ou flèches) ; poste Windows
- **Tranche minimale** : Raccourcis flèches, PageUp/PageDown, B (noir) dans la console et relais depuis la fenêtre publique (before-input-event) vers la diapositive suivante ou précédente
- **Taille** : S
- **Fichiers** : `src/renderer/features/meetings/SlidesPane.tsx`, `src/main/main.ts`, `src/main/public-screen.ts`

## L2bis-D2 — Contrôler avant la séance le fichier (rendu de chaque diapositive) et l'écran de projection

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : aucun (les diapositives ne se rendent que dans l'étape Tenue ; écran choisi automatiquement)
- **Existe** : non
- **Preuve** : SessionConsole.tsx:68-90 (projection seulement en Tenue) ; public-screen.ts:106-112 (choosePublicDisplay automatique, aucun choix) ; guide 09 l.86-87 (« choix de l'écran et plein écran physiques pas encore vérifiés sur un poste à deux écrans »)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-42
- **Chantiers** : SCR-E4, SCR-E5c (clos)
- **Dépendance de recette** : poste Windows à deux écrans et vidéoprojecteur réel
- **Tranche minimale** : Bouton « Répéter » dans Préparation : meetings.slideDeck sur chaque présentation jointe (nombre de pages, notes, erreurs) et ouverture d'essai de l'écran public avec choix de l'écran parmi screen.getAllDisplays
- **Taille** : M
- **Fichiers** : `src/renderer/features/meetings/PreparationPanel.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`, `src/main/main.ts`, `src/main/public-screen.ts`

## L2bis-D3 — Projeter sans ouvrir un logiciel externe

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Tenue > Afficher les diapositives puis Projeter
- **Existe** : partiel
- **Preuve** : SlidesPane.tsx:1-8, 155-167 (sans convertisseur : aide LibreOffice et « Ouvrir le .pptx ») ; e2e tests/e2e/meetings-slides.spec.ts « sans convertisseur, message clair et Ouvrir le .pptx »
- **Sortie externe** : PowerPoint ou Impress si LibreOffice est absent ou si le rendu échoue ; LibreOffice doit être installé à part
- **Nature** : besoin à confirmer
- **Décisions** : D-42 (D3 : LibreOffice facultatif et pdf.js Apache-2.0)
- **Chantiers** : SCR-E5b, SCR-E5c, B1-VISIONNEUSE-DOCUMENTS (clos)
- **Dépendance de recette** : Windows sans LibreOffice, puis avec LibreOffice installé
- **Tranche minimale** : Aucun développement si l'installation de LibreOffice sur les postes est acceptée ; sinon une étude du moteur de rendu (fidélité, licence, mémoire, hors ligne), exigée par les conditions transverses
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/SlidesPane.tsx`, `src/backend/modules/documents/converter.ts`
- **Question** : La dépendance à LibreOffice installé à part est-elle acceptée pour la projection, ou faut-il embarquer un moteur de rendu des présentations ?

## L2bis-D4 — Passer en séance entre PPTX, PDF, image, schéma et données du projet

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Volet Diapositives : présentations seulement
- **Existe** : partiel
- **Preuve** : SlidesPane.tsx:20 (isPresentationFile : pptx, ppsx, ppt, pps, odp ; ni pdf ni image) ; l'écran public n'accepte que titre, chronomètre et une image JPEG (public-screen.ts:38-58)
- **Sortie externe** : lecteur PDF ou visionneuse d'images du poste, partagés à la main
- **Nature** : anomalie
- **Décisions** : D-42 (D2 (a) : point et chronomètre seulement ; image de diapositive ajoutée par SCR-E5c)
- **Chantiers** : SCR-E5c, SCR-E6 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Accepter les pièces PDF (rendues par pdf.js, DeckSession, sans convertisseur) et les images JPEG ou PNG (réencodées en JPEG) dans SlidesPane ; ensuite, schémas par exportDiagramPng
- **Taille** : S
- **Fichiers** : `src/renderer/features/meetings/SlidesPane.tsx`, `src/renderer/components/viewer/deck-session.ts`

## L2bis-D5 — Revenir à l'ordre du jour depuis les diapositives

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Fermer les diapositives (l'écran public revient au titre du point et au chronomètre)
- **Existe** : oui
- **Preuve** : SlidesPane.tsx:145-148 ; public.tsx:47-61 ; guide 09 l.92-93 ; e2e meetings-slides.spec.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-42
- **Chantiers** : SCR-E5c (clos)
- **Dépendance de recette** : deux écrans physiques pour la recette finale
- **Tranche minimale** : Aucune
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/SlidesPane.tsx`

## L2bis-D6 — Garder privées les notes de l'orateur et la diapositive suivante

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Console (notes et diapositive suivante) ; l'écran public reçoit l'image courante seulement
- **Existe** : oui
- **Preuve** : public-screen.ts:1-6, 46-58 (champs gardés : titre, minuteur, noir, diapo) ; SessionConsole.tsx:49 ; tests/unit/public-screen.test.ts ; e2e meetings-slides.spec.ts « notes en console seulement »
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-42 (jamais de notes à l'écran public)
- **Chantiers** : SCR-E4, SCR-E5c, SCR-E6 (clos)
- **Dépendance de recette** : deux écrans physiques
- **Tranche minimale** : Aucune
- **Taille** : —
- **Fichiers** : `src/main/public-screen.ts`

## L2bis-D7 — Activer puis désactiver l'écran noir

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Console > Écran noir ; Espace ou Échap dans la fenêtre publique
- **Existe** : oui
- **Preuve** : SessionConsole.tsx:127-129 ; main.ts ~158-162 ; e2e meetings-public-screen.spec.ts « ouverture, titre, noir, fermetures »
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-42
- **Chantiers** : SCR-E4 (clos)
- **Dépendance de recette** : poste Windows à deux écrans (non vérifié physiquement, guide 09 l.86-87)
- **Tranche minimale** : Aucune ; recette physique à faire
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/SessionConsole.tsx`

## L2bis-D8 — Débrancher puis rebrancher l'écran de projection pendant la séance

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : aucun traitement
- **Existe** : non
- **Preuve** : main.ts:123-180 : écran choisi une seule fois à l'ouverture (choosePublicDisplay), aucun écouteur screen display-removed ou display-added (grep src/main)
- **Sortie externe** : réglages d'affichage de Windows pour replacer la fenêtre
- **Nature** : anomalie
- **Décisions** : D-42
- **Chantiers** : SCR-E4 (clos, fichiers à COORD)
- **Dépendance de recette** : poste Windows à deux écrans, débranchement réel du câble
- **Tranche minimale** : Écouter screen display-removed et display-added : replier la fenêtre publique en fenêtre ordinaire (ou l'écran noir) puis la replacer en plein écran sur l'écran rebranché, avec un avis à la console ; essai unitaire de la logique pure
- **Taille** : S
- **Fichiers** : `src/main/main.ts`, `src/main/public-screen.ts`, `tests/unit/public-screen.test.ts`

## L2bis-D9 — Reprendre la séance après une interruption (fermeture, plantage, changement d'étape) au même point et à la même diapositive

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : Saisies non enregistrées retrouvées ; la position de la console n'est pas gardée
- **Existe** : partiel
- **Preuve** : SessionConsole.tsx:32-48 (point, minuteur, diapositive : état local useState) et 58-62 (quitter l'étape Tenue ferme la projection) ; guide 09 l.66-67 (« Reprendre la saisie ») et l.73-76 (rien n'est enregistré du point courant)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : aucune
- **Chantiers** : SCR-S1, SCR-E5c (clos) ; COORD
- **Dépendance de recette** : aucune (Linux) ; arrêt forcé sous Windows pour la recette
- **Tranche minimale** : Mémoriser sur le poste, par réunion, le point courant, la diapositive courante et le minuteur ; les restaurer en revenant à la Tenue avec « Reprendre la projection »
- **Taille** : S
- **Fichiers** : `src/renderer/features/meetings/SessionConsole.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`

## L2bis-D10 — Restituer les animations, transitions et vidéos

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : aucun (images fixes)
- **Existe** : non
- **Preuve** : guide 09 l.89-90 (« image fixe : ni animation, ni transition, ni vidéo ») ; SlidesPane.tsx:1-8
- **Sortie externe** : PowerPoint si une animation est indispensable
- **Nature** : besoin à confirmer
- **Décisions** : D-42 (D6 (a) : images fixes, pas d'animations), qui encadre et contredit une restitution
- **Chantiers** : SCR-E5c (clos)
- **Dépendance de recette** : corpus PPTX animé réel
- **Tranche minimale** : Aucune tant que D-42 D6 (a) tient ; au minimum, signaler avant la séance qu'une diapositive contient une animation, une transition ou une vidéo (lien avec D2)
- **Taille** : S
- **Fichiers** : `src/backend/modules/documents/pptx.ts`
- **Question** : D-42 D6 (a) (images fixes) reste-t-elle valable, ou faut-il restituer animations et vidéos ?

## L2bis-D11 — Ouvrir une salle à distance depuis Project OS : parler, écouter les invités, choisir le contenu public

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : aucune occurrence de RTCPeerConnection, getUserMedia vidéo ou onlineMeeting dans src (la seule occurrence de RTCPeerConnection est dans une liste de blocage, src/main/extension-host/sandbox-page.ts:49) ; public screen fenêtre locale (main.ts:123) ; invitations M365 sans lien Teams (connectors.ts:277-289, sans isOnlineMeeting)
- **Sortie externe** : Teams, Zoom ou un autre outil de partage d'écran
- **Nature** : option nouvelle
- **Décisions** : D-01, D-13, D-26 (aucun serveur ni abonnement obligatoire) qui encadrent l'hébergement du relais média ; R-31 (accords pour l'audio)
- **Chantiers** : MANDAT-AUTONOMIE (section « Réunion à distance », même besoin) ; K/O (point de synchronisation, hosting) ; M (enregistrement) ; SD et EQUIPE-DROITS en pause
- **Dépendance de recette** : deux postes sur des connexions distinctes, micro et casque réels, relais TURN ou SFU, Windows
- **Tranche minimale** : Étude puis tranche : comparer un composant embarqué (WebRTC pair à pair et TURN hébergé par l'équipe), un service auto-hébergé par la DSI (Jitsi ou LiveKit) et une intégration éditeur (lien Teams par Graph), avec coût, licence et exploitation ; puis audio animateur et invités plus diffusion de l'état public
- **Taille** : XL
- **Fichiers** : `src/main/main.ts`, `src/main/public-screen.ts`, `src/backend/sync-server/main.ts`, `src/renderer/features/meetings/SessionConsole.tsx`
- **Question** : Où le relais audio et vidéo doit-il tourner : point de synchronisation de l'équipe, service de la DSI (Jitsi, LiveKit) ou Teams par Microsoft 365 ?

## L2bis-D12 — Faire suivre la séance à un invité par un lien limité à la réunion, dans son navigateur, sans compte permanent

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : aucun (la copie invitée R-48 exige un compte de l'équipe)
- **Existe** : non
- **Preuve** : meetings.ts:333-343 (copie invitée réservée aux comptes) ; PublicScreenRelay.last() (public-screen.ts:61-95) donne déjà l'état public courant ; sync-server existant (hosting.ts:1-25)
- **Sortie externe** : outil de partage d'écran
- **Nature** : option nouvelle
- **Décisions** : R-48 (Q-2 l'invité lit seulement) ; D-13, D-26 ; D-42 (seul l'état public circule)
- **Chantiers** : K/O (sync-server, hosting) ; SD et EQUIPE-DROITS (en pause) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : point joignable depuis l'extérieur avec certificat, navigateur d'un tiers, deux réseaux
- **Tranche minimale** : Page de suivi en lecture seule servie par le point : jeton à durée limitée par réunion, flux de l'état public (titre, chronomètre, image JPEG validée, noir), rien d'autre ; révocation par l'animateur
- **Taille** : L
- **Fichiers** : `src/backend/sync-server/main.ts`, `src/main/public-screen.ts`, `src/renderer/features/meetings/SessionConsole.tsx`
- **Question** : Un lien invité sans compte peut-il être exposé hors du réseau de l'organisation, et avec quelle durée de validité ?

## L2bis-D13 — Gérer l'arrivée tardive et la reconnexion d'un invité (il rejoint la diapositive courante)

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : dépend de D11 et D12 ; le relais garde déjà le dernier état (public-screen.ts:61-72) et la fenêtre publique le relit au chargement (main.ts did-finish-load push)
- **Sortie externe** : outil de partage d'écran
- **Nature** : option nouvelle
- **Décisions** : D-42
- **Chantiers** : comme D12
- **Dépendance de recette** : deux réseaux, coupure réseau réelle
- **Tranche minimale** : Inclus dans D12 : envoi du dernier état à toute connexion nouvelle ou rétablie, sans doublon
- **Taille** : S
- **Fichiers** : `src/main/public-screen.ts`

## L2bis-D14 — Tenir une séance hybride (salle projetée et participants à distance en même temps)

- **Source** : Lot 2 bis, Présentation
- **Point d'entrée** : projection en salle seulement
- **Existe** : partiel
- **Preuve** : SessionConsole.tsx (projection locale) ; aucune voie à distance (D11)
- **Sortie externe** : outil de visioconférence en parallèle
- **Nature** : option nouvelle
- **Décisions** : comme D11
- **Chantiers** : comme D11
- **Dépendance de recette** : salle équipée, micro de salle, participant distant, deux postes
- **Tranche minimale** : Inclus dans D11 et D12 : la même console alimente l'écran public local et le flux distant
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/SessionConsole.tsx`

## L2bis-E1 — Relier chaque action ou décision à son point d'ordre du jour, à son responsable, à son échéance et à la version présentée

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Tenue > Saisir un élément… sous un point (QuickObjectDialog) ; Proposer… (meetings.createProposal avec agendaId)
- **Existe** : partiel
- **Preuve** : meetings.ts ~442-449 (createProposal agendaId, fields) ; guide 09 l.99-106 ; e2e tests/e2e/scr-seance-compte-rendu.spec.ts ; aucune notion de version présentée (grep presentedVersion : aucune)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-08, UC-33
- **Chantiers** : C, SCR-S1 (clos) ; MANDAT-AUTONOMIE L1-B (actif) détient contracts/api/meetings.ts et meetings/service.ts
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter à la source de la proposition ou de l'élément saisi la pièce présentée et le numéro de diapositive affichés à ce moment (fournis par SlidesPane)
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/service.ts`, `src/renderer/features/meetings/QuickObjectDialog.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`

## L2bis-E2 — Faire passer une proposition par la validation humaine existante

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Réunion > Propositions (ReviewPanel) : Accepter, Modifier puis accepter, Rejeter
- **Existe** : oui
- **Preuve** : meetings.acceptProposal, rejectProposal (meetings.ts ~451-457) ; guide 09 l.265-282 ; e2e meetings.spec.ts ; STATUS UC-33 vérifié (Linux)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-08 ; REV-RE-1
- **Chantiers** : COORD (UC33.propositions-noyau), C (UC33.examen)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucune
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/ReviewPanel.tsx`

## L2bis-E3 — Produire le compte rendu corrigeable puis figé (versions, motif de correction)

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Réunion > Compte rendu : brouillon, Publier, correction avec motif
- **Existe** : oui
- **Preuve** : meetings.saveMinutesDraft, publishMinutes (meetings.ts ~478-486) ; UC32.empreinte-source (SCR-A4) ; guide 09 l.127-148 ; e2e scr-seance-compte-rendu.spec.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : REV-RE-4, REV-RE-5
- **Chantiers** : C, SCR-A4 (clos) ; CR-MODELE (actif, étape 3 arrêtée) détient MinutesPanel.tsx et minutes-export.ts
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucune
- **Taille** : —
- **Fichiers** : `src/renderer/features/meetings/MinutesPanel.tsx`

## L2bis-E4 — Composer et envoyer un dossier : CR, diaporama effectivement présenté, annexes autorisées

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Panneaux d'envoi (MinutesMailPanel, MicrosoftMeetingPanel) : une seule pièce, le CR publié
- **Existe** : non
- **Preuve** : connectors.ts:247-265 (M365_MINUTES_FORMATS docx et html, une pièce) ; mail-service.ts:11-15 ; guide 12 l.493-494 (« une seule pièce, le compte rendu publié ») ; M365_ATTACHMENT_MAX_BYTES 2 Mo (connectors.ts:254) ; le PDF par modèle ne se joint pas (connectors.ts:247)
- **Sortie externe** : Outlook pour joindre le diaporama et les annexes
- **Nature** : option nouvelle
- **Décisions** : REV-RE-4 ; D-259 (pas de PDF simple) ; D-282 (contrat v3 de CR-MODELE)
- **Chantiers** : BAO-9, CF-COURRIEL-SUITES, CONN-M365-2 (clos) ; CR-MODELE (actif) pour l'export du CR ; CH-138, CH-145, CH-154 (passages partagés)
- **Dépendance de recette** : serveur SMTP de recette ; compte Microsoft 365 réel pour la borne de taille
- **Tranche minimale** : Plusieurs pièces dans un envoi : CR publié + pièces jointes de la réunion cochées (dont la présentation marquée présentée, E1, et filtrée par A6), une empreinte par pièce dans l'aperçu et la trace ; multipart/mixed à N parties
- **Taille** : M
- **Fichiers** : `src/backend/modules/connectors/mail-wire.ts`, `src/backend/modules/connectors/mail-service.ts`, `src/backend/modules/connectors/minutes-piece.ts`, `src/backend/modules/connectors/microsoft/service.ts`, `src/core/contracts/api/connectors.ts`, `src/renderer/features/mailsend/MinutesMailPanel.tsx`, `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`

## L2bis-E5 — Réutiliser les participants ou des groupes comme destinataires

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : aucun (adresses saisies à chaque envoi)
- **Existe** : non
- **Preuve** : send-choice.ts:54-63 (recipientsOf : texte saisi) ; guide 15 § Envoyer par courriel, Limites (« les adresses saisies ne sont gardées nulle part par l'écran ») ; participants sans adresse (meetings.ts addParticipant : name, role, attendance, accountId)
- **Sortie externe** : carnet d'adresses Outlook (copier-coller)
- **Nature** : option nouvelle
- **Décisions** : D-275 (droits) ; règle de journalisation des adresses (guide 15 : adresses en clair au Journal)
- **Chantiers** : BAO-9, BAO-12 (parties prenantes, clos) ; people (CH-126, CH-291)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Adresse de courriel facultative sur la fiche personne ou partie prenante ; bouton « Ajouter les participants » qui remplit le champ Destinataires (et liste des présents ou des invités)
- **Taille** : M
- **Fichiers** : `src/core/connectors/send-choice.ts`, `src/renderer/features/mailsend/MinutesMailPanel.tsx`, `src/core/contracts/api/people.ts`
- **Question** : Où garder les adresses des participants (fiche personne, partie prenante, participant de la réunion), sachant qu'elles figureront ensuite au Journal du projet ?

## L2bis-E6 — Proposer un aperçu interne ou externe et contrôler les notes privées avant diffusion

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Voir le message exact (aperçu unique)
- **Existe** : non
- **Preuve** : ExactPreview (components/send-by-mail) : aperçu unique ; aucune notion de note privée (grep privateNote : aucune) ; seuls les repères FMT-PPTX sont retirés à la sortie (pptx-outbound.ts, UC28.reperes-sortie)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : R-48 Q-21 (b) (contenu remis à l'invité) ; FMT-PPTX2
- **Chantiers** : FMT-PPTX2 (clos) pour pptx-outbound.ts (CH-125 : SD et FMT-PPTX2) ; SD en pause
- **Dépendance de recette** : aucune
- **Tranche minimale** : Choix « Diffusion externe » à l'envoi : retire les notes de l'orateur des présentations jointes (même passe que pptx-outbound) et les sections du CR marquées internes ; l'aperçu nomme ce qui est retiré
- **Taille** : M
- **Fichiers** : `src/backend/modules/documents/pptx-outbound.ts`, `src/backend/modules/connectors/minutes-piece.ts`, `src/renderer/components/send-by-mail/ExactPreview.tsx`
- **Question** : Que couvre une « note privée » : notes de l'orateur seulement, ou aussi des notes de séance ou des sections du CR marquées internes ?

## L2bis-E7 — Conserver l'édition envoyée, les destinataires et le résultat connu de l'envoi, et rouvrir l'édition envoyée

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Envois pour cette réunion (Outlook) ; page Connecteurs > Envois (messagerie du projet) ; Journal du projet
- **Existe** : partiel
- **Preuve** : MailSendTrace (connectors.ts:847-864 : destinataires, objet, empreinte, issue, pièce) ; guide 12 l.488-492 ; guide 15 (pièce nommée dans la liste des envois) ; la trace SMTP n'est pas listée sous la réunion
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : BAO-9-D11
- **Chantiers** : CF-COURRIEL-SUITES, CONN-M365-2 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Liste unique « Envois de cette réunion » pour les deux voies, avec un lien vers la version de CR envoyée (déjà rangée en pièce CR-<réf>-v<n>)
- **Taille** : S
- **Fichiers** : `src/renderer/features/mailsend/MinutesMailPanel.tsx`, `src/backend/modules/connectors/mail-service.ts`

## L2bis-E8 — Distinguer envoi, livraison et prise de connaissance

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Issue de l'envoi : envoyé, échec ou inconnue
- **Existe** : partiel
- **Preuve** : MailSendTrace.outcome 'sent' | 'failed' (connectors.ts:856) ; OUTCOME_UNKNOWN (mail-wire.ts:660-678) ; aucun DSN ni Disposition-Notification (grep) ; guide 12 l.495 (« la réponse des invités se lit dans Outlook »)
- **Sortie externe** : Outlook pour les réponses et accusés
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : BAO-9, CF-COURRIEL-SUITES (clos)
- **Dépendance de recette** : serveur SMTP réel prenant en charge DSN ; boîte IMAP de retour
- **Tranche minimale** : SMTP : NOTIFY=SUCCESS,FAILURE sur RCPT TO et identifiant d'envoi ; lecture IMAP existante (lecture seule) des rapports DSN ou MDN qui met à jour l'état « livré » ou « lu » de la trace
- **Taille** : M
- **Fichiers** : `src/backend/modules/connectors/mail-wire.ts`, `src/backend/modules/connectors/mail-service.ts`
- **Question** : L'accusé de lecture (prise de connaissance) est-il souhaité, au regard de la vie privée des destinataires, ou la livraison suffit-elle ?

## L2bis-E9 — Empêcher qu'une reprise crée un second envoi involontaire

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Envoyer (case d'accord, empreinte de l'aperçu)
- **Existe** : oui
- **Preuve** : mail-service.ts:41 (RESERVED), 367-422 (accord consommé, refus dans la minute) ; mail-wire.ts:660-678 (issue inconnue : « vérifiez avant tout nouvel envoi ») ; guide 12 l.488-490 ; e2e bao9-compte-rendu-smtp.spec.ts ; limite écrite mail-service.ts:15 (« la garde déjà envoyé ne connaît pas la pièce »)
- **Sortie externe** : vérification auprès des destinataires si l'issue est inconnue
- **Nature** : déjà couvert
- **Décisions** : MC11-M-1, MC12-M-2
- **Chantiers** : BAO-9, CF-COURRIEL-SUITES (clos)
- **Dépendance de recette** : coupure réseau réelle pendant DATA
- **Tranche minimale** : Aucune ; éventuellement inclure l'empreinte de la pièce dans la garde (limite écrite)
- **Taille** : —
- **Fichiers** : `src/backend/modules/connectors/mail-service.ts`

## L2bis-E10 — N'utiliser que des destinataires ou un serveur de recette

- **Source** : Lot 2 bis, Décisions, CR et envoi
- **Point d'entrée** : Connecteurs > messagerie du projet (hôte au choix)
- **Existe** : partiel
- **Preuve** : guide 15 (fin § Envoyer par courriel : essais contre des serveurs simulés seulement) ; e2e connectors-mail.spec.ts, bao9-compte-rendu-smtp.spec.ts (serveur simulé)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : CF-FINALISATION (actif)
- **Dépendance de recette** : serveur SMTP de recette réel et destinataires fictifs
- **Tranche minimale** : Protocole de recette seulement (aucun code) : hôte de recette, comptes fictifs, traces attendues
- **Taille** : S
- **Fichiers** : `docs/guide/15-communications.md`

## L2bis-R — Enchaîner deux comités : support avec KPI, décision et note privée ; tableau d'un PPTX reçu modifié ; PV PDF joint ; second écran, noir et reprise ; participant à distance ; réserve validée au registre ; diffusion V1 puis V2 et réouverture de l'édition envoyée

- **Source** : Lot 2 bis, Recette du comité « Tablettes »
- **Point d'entrée** : parcours composé des entrées B, C, D, E ci-dessus
- **Existe** : à qualifier
- **Preuve** : aucun e2e de bout en bout ; e2e partiels : meetings-slides, meetings-public-screen, scr-seance-compte-rendu, bao9-compte-rendu-smtp, conn-m365-ecrans, bao-7-diaporama
- **Sortie externe** : aujourd'hui PowerPoint (C1, B1), Outlook (E4, A5) et un outil de partage d'écran (D11)
- **Nature** : besoin à confirmer
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE (actif)
- **Dépendance de recette** : deux écrans physiques, deux postes Windows sur des réseaux distincts, invité navigateur, serveur SMTP de recette, PPTX réel, LibreOffice installé
- **Tranche minimale** : Spec e2e tests/e2e/mandat-l2bis-tablettes.spec.ts ajoutée au fil des tranches, puis protocole de recette physique écrit
- **Taille** : M
- **Fichiers** : `tests/e2e/meetings-slides.spec.ts`, `tests/e2e/scr-seance-compte-rendu.spec.ts`

## S13 — Rattacher au projet la réponse d'un métier (conversation et PV corrigé joint), proposer le créneau révisé et garder l'historique sans ouvrir Outlook

- **Source** : Situation 13 · Courriels et calendrier
- **Point d'entrée** : Connecteurs > Messagerie : Lire les messages puis proposer (MailPanel.tsx) ; relevé d'agenda Microsoft 365 ou ICS entrant à confirmer
- **Existe** : partiel
- **Preuve** : MailPanel.tsx:221-268 (connectors.mailMessages, connectors.mailPropose : message → proposition, sans pièce) ; mail-service.ts:1-8 (texte non conservé) ; connectors.m365Agenda (connectors.ts:430-447) et UC39.agenda-entrant ; aucune lecture des pièces IMAP (grep) ; aucun lien message → réunion
- **Sortie externe** : Outlook pour les pièces jointes reçues et les réponses aux invitations
- **Nature** : option nouvelle
- **Décisions** : D-08 (proposition validée par un humain) ; Q-23
- **Chantiers** : CF (clos), CF-FINALISATION (actif) ; CONN-M365-2 (clos)
- **Dépendance de recette** : messagerie cible réelle (Exchange ou Microsoft 365), boîte de recette
- **Tranche minimale** : Depuis un message lu : « Rattacher à la réunion » et « Importer la pièce » (PDF ou DOCX) en nouvelle version d'un document par documents.importVersion ; une date ICS reçue propose de déplacer la réunion (proposition à valider)
- **Taille** : M
- **Fichiers** : `src/backend/modules/connectors/mail-wire.ts`, `src/backend/modules/connectors/mail-service.ts`, `src/renderer/features/connectors/MailPanel.tsx`, `src/core/contracts/api/connectors.ts`

## S16 — Tenir un atelier (tableau blanc, sondage accessible, commentaires ciblés), recevoir la réponse d'un externe après l'atelier et transformer la conclusion validée en exigence ou action sans recopier

- **Source** : Situation 16 · Atelier et consultation
- **Point d'entrée** : Panneau Sondages de la réunion (MeetingSurveysPanel) ; Schémas > tableau blanc ; Propositions
- **Existe** : partiel
- **Preuve** : e2e sondages-reunion.spec.ts (synthèse dans le CR publié), sondages-fichier.spec.ts (réponse écrite sur un autre poste, importée) ; tableau-blanc-5-parcours.spec.ts ; aucun lien tableau blanc ↔ réunion (grep meetingId dans features/diagrams : aucun) ; aucune création de proposition depuis une synthèse de sondage (grep createProposal dans features/surveys : aucun)
- **Sortie externe** : aucune ; une ressaisie (titre de l'action recopié depuis la synthèse)
- **Nature** : option nouvelle
- **Décisions** : D-272, D-273 (sondages et tableau blanc dans les réunions) ; D-08
- **Chantiers** : SONDAGES, SONDAGES-REUNIONS, TABLEAU-BLANC (clos)
- **Dépendance de recette** : second poste ou intervenant externe (fichier de réponse)
- **Tranche minimale** : Bouton « Proposer une action ou une exigence » sur une option ou une réponse de la synthèse : meetings.createProposal avec extrait et point d'origine ; tableau blanc joignable à la réunion (référence)
- **Taille** : S
- **Fichiers** : `src/renderer/features/surveys/MeetingSurveysPanel.tsx`, `src/core/contracts/api/meetings.ts`

## S17 — Direction à distance, référent dans la salle : présenter le dossier autorisé, recueillir les contributions, relire le brouillon, publier CR et support figés ; une question reste ouverte avec un suivi assigné

- **Source** : Situation 17 · Comité organisé par la DSI
- **Point d'entrée** : Tenue (console et écran public en salle) ; brouillon à la clôture ; Propositions ; Publier
- **Existe** : partiel
- **Preuve** : UC30.brouillon-a-la-cloture (SCR-A2b) et e2e scr-seance-compte-rendu.spec.ts ; « Point incertain » (guide 09 l.63) ; projection locale seulement (D11, D12 absents) ; aucun support figé ni version présentée (E1)
- **Sortie externe** : outil de visioconférence pour la direction à distance ; Outlook pour diffuser le support
- **Nature** : option nouvelle
- **Décisions** : D-42 ; R-48 ; D-288
- **Chantiers** : MANDAT-AUTONOMIE (section réunion à distance) ; SCR-A2b (clos) ; CR-MODELE (actif)
- **Dépendance de recette** : deux postes sur des réseaux distincts, salle équipée, voix distante, Windows
- **Tranche minimale** : Après E1 et E4 : à la publication du CR, figer la présentation montrée (copie de la pièce présentée rangée avec la version du CR) ; la question ouverte devient une proposition d'action assignée depuis le point incertain ; la partie à distance relève de D11 et D12
- **Taille** : M
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/renderer/features/meetings/MinutesPanel.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`

