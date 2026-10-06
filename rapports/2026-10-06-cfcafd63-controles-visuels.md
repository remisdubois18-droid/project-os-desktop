# Project OS — contrôles visuels du 6 octobre 2026

Rapport partiel : les fichiers ont été ouverts réellement ; les captures natives Office et Windows restent bloquées. Les captures de Project OS ci-dessous montrent son interface uniquement. Aucun jugement global d'acceptation n'est attribué.

- Début : 2026-10-06T00:33:34.3761196+02:00. Fin : 2026-10-06T01:56:08.1377355+02:00. Heures locales Europe/Paris.
- Dépôt mis à jour : `cfcafd637386ea81ca3226f176f7ce41fab32970` (claude/cool-curie-c6snmd).
- Application réellement installée et utilisée : 0.8.0, révision `eef4ffcf7403ee294eb2a1f2214b54d1a3cc7fcb`. Le dépôt mis à jour n'a pas été reconstruit ni installé pendant ce contrôle.
- Empreinte SHA-256 du paquet installé : `420737C0FD85EDA1F0877D58E802187F1C5FADAAAAB8E86BB6F0667EC3010D4C`.
- Version de la boîte À propos : « Project OS 0.8.0 » (réponse du propriétaire).
- Profil et espaces : uniquement lancer-A.cmd et parcours-final/A, espace fictif Recette 0.8. Aucun espace personnel ouvert.
- Recette de nuit : Ready au début ; Ready à la clôture ; prochain passage 2026-10-06T02:00:00.0000000+02:00. Tâche inchangée.

Le message Word au nom mal encodé n'était plus présent au début. Aucun clic OK n'est revendiqué. DOC-1 et DOC-4 ont été régénérés avec la valeur fictive Recette Word, en conservant leurs anciennes versions. [debut.json](2026-10-06-cfcafd63-controles-visuels-preuves/debut.json) ; [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

Reprise de publication le 06/10/2026 à 08:15 : tâche nocturne terminée, état Ready. La nuit sur cfcafd63 a enregistré cinq échecs de tests et n’a pas remplacé le paquet installé (empreinte inchangée). Son résumé est conservé dans DERNIER.txt ; preuve : [nuit-reprise.json](2026-10-06-cfcafd63-controles-visuels-preuves/nuit-reprise.json).

## Message Word initial

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| Message Word initial | Recherche du message resté ouvert de la recette précédente. | Message sur Document Word gÃ©nÃ©rÃ©.docx ; clic OK. | Message absent au début ; aucun clic OK exécuté ni revendiqué. | NON FAIT | Sans objet : fenêtre absente. |

Preuve textuelle limitée : [debut.json](2026-10-06-cfcafd63-controles-visuels-preuves/debut.json).

## Version

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| Version | Lecture app.info et demande au propriétaire d’ouvrir Aide → À propos de Project OS. | Version affichée relevée. | API : 0.8.0. Réponse du propriétaire : « Project OS 0.8.0 ». Aucun texte de cette boîte récupéré par le contrôle natif. | OK | Capture native BLOQUÉ ; confirmation du propriétaire. |

Preuve textuelle limitée : [version-affichee.json](2026-10-06-cfcafd63-controles-visuels-preuves/version-affichee.json).

## B6

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| B6 | Régénération DOC-1 avec Recette Word, puis Ouvrir pour modifier dans Word. | Projet : Recette Word ; marqueur [Valeur absente : Document — Rédacteur] surligné ; pas de réparation. | Word : « DOC-1 Modèle recette - Word ». Texte du contrôle de contenu : « [Valeur absente : Document — Rédacteur] ». Surlignage et absence complète de réparation non prouvés visuellement. Question propriétaire sans réponse. | HUMAIN | Capture Office BLOQUÉ. Image ci-dessous : versions dans Project OS uniquement. |

Preuve textuelle limitée : [B6-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/B6-interface.json).

![Interface Project OS uniquement — B6](2026-10-06-cfcafd63-controles-visuels-captures/B6-versions-project-os.png)

Reprise par le propriétaire : Ouvrir DOC-1 depuis Recette Word → Documents ; vérifier Projet : Recette Word, le marqueur surligné et toute réparation ; dire si l’affichage est correct.

## B12

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| B12 | Ouvrir pour modifier DOC-2 Note générique recette dans Word ; tentative Fichier → Informations au clavier. | Auteur et Société vides ; pas de réparation. | « DOC-2 Note générique recette  -  Mode de compatibilité - Word ». Informations non atteint ; le raccourci essayé a ouvert Exporter en PDF. Auteur affiché : NON RELEVÉ ; Société affichée : NON RELEVÉ. Indice technique séparé : propriétés Auteur/Société absentes du fichier. Cela ne prouve pas les champs affichés par Word. | HUMAIN | Capture Office BLOQUÉ. Image : versions dans Project OS uniquement. |

Preuve textuelle limitée : [B12-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/B12-interface.json).

![Interface Project OS uniquement — B12](2026-10-06-cfcafd63-controles-visuels-captures/B12-versions-project-os.png)

Reprise par le propriétaire : Dans Word, ouvrir Fichier → Informations pour DOC-2, recopier Auteur et Société exactement ; signaler toute réparation et juger l’affichage.

## C2

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| C2 | Ouverture réelle d’agenda-essai.ics par association Windows. | A-1 le 5 octobre 2026 en journée entière ; aucun compte créé. | Outlook : « Ouverture -Microsoft Outlook », « Office LTSC », « Chargement du profil ». Événement non affiché dans l’observation. Aucune demande de compte observée et aucun compte créé. Le fichier ICS porte DTSTART 20261005 et DTEND 20261006. | BLOQUÉ | Capture native indisponible. |

Preuve textuelle limitée : [C2-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/C2-interface.json).

Reprise par le propriétaire : Ouvrir agenda-essai.ics dans Outlook ou Calendrier ; vérifier A-1 le 5 octobre 2026 en journée entière. Si un compte est demandé, ne pas en créer et rapporter la demande.

## C5

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| C5 | Ouverture réelle de suivi-essai.xlsx dans Excel. | A2 A-1 ; Statut En cours ; =1+1 conservée et résultat 2 ; ligne 1 en gras ; pas de réparation. | « suivi-essai - Excel ». Cellules accessibles : A2 « A-1 », C2 « En cours », D2 « 2 ». Le fichier contient la formule 1+1 et une police grasse ; le gras de la ligne 1 n’a pas été jugé à l’écran. Aucune réparation dans l’arbre de la fenêtre sélectionnée, ce qui ne prouve pas l’absence visuelle complète. Réponse propriétaire non reçue. | HUMAIN | Capture Office BLOQUÉ. |

Preuve textuelle limitée : [C5-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/C5-interface.json).

Reprise par le propriétaire : Ouvrir suivi-essai.xlsx dans Excel ; sélectionner D2 pour vérifier =1+1, vérifier la ligne 1 en gras et signaler toute réparation ; juger l’affichage.

## F2

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F2 | Ouvrir pour modifier DOC-3 issu du DOTX ; sélection du texte dans Word. | Fichier DOCX nommé, pas Document1 ; Projet : Recette Word ; pas de réparation. | « DOC-3 Modèle recette dotx - Word », fichier de travail DOC-3 Modèle recette dotx.docx. Texte sélectionné : « Projet : Recette Word » puis « Rédacteur : [Valeur absente : Document — Rédacteur] ». Réponse visuelle propriétaire non reçue. | HUMAIN | Capture Office BLOQUÉ. Image : versions dans Project OS uniquement. |

Preuve textuelle limitée : [F2-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F2-interface.json).

![Interface Project OS uniquement — F2](2026-10-06-cfcafd63-controles-visuels-captures/F2-versions-project-os.png)

Reprise par le propriétaire : Ouvrir DOC-3 depuis Project OS ; confirmer le document nommé et Projet : Recette Word, toute réparation et le jugement d’affichage.

## F4

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F4 | Régénération DOC-4 avec Recette Word puis ouverture dans Excel. | B1 Recette Word ; B2 marqueur absent non surligné ; B3 2 ; colonne A en gras ; pas de réparation. | « DOC-4 Classeur recette - Excel ». B1 « Recette Word », B2 « [Valeur absente : Document — Rédacteur] », B3 « 2 » lus dans Excel. Indice fichier : formule 1+1. Gras et absence de surlignage non jugés visuellement. Question propriétaire sans réponse. | HUMAIN | Capture Office BLOQUÉ. Image : versions dans Project OS uniquement. |

Preuve textuelle limitée : [F4-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F4-interface.json).

![Interface Project OS uniquement — F4](2026-10-06-cfcafd63-controles-visuels-captures/F4-versions-project-os.png)

Reprise par le propriétaire : Ouvrir DOC-4 ; vérifier colonne A en gras, B2 sans surlignage, B3 = 2 et toute réparation ; juger l’affichage.

## F6

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F6 | Ouvrir pour modifier le document ODT généré. | S’ouvre sans erreur ; logiciel relevé. | Logiciel : Microsoft Word. « DOC-5 Modèle recette odt - Word ». Texte accessible : « Projet : Recette Word » puis « Rédacteur : [Valeur absente : Document — Rédacteur] ». Aucune réponse visuelle propriétaire. | HUMAIN | Capture Office BLOQUÉ. Image : versions dans Project OS uniquement. |

Preuve textuelle limitée : [F6-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F6-interface.json).

![Interface Project OS uniquement — F6](2026-10-06-cfcafd63-controles-visuels-captures/F6-versions-project-os.png)

Reprise par le propriétaire : Ouvrir DOC-5 ODT ; décrire toute erreur ou réparation et dire si l’affichage est correct.

## F7

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F7 | Ouvrir pour modifier le PPTX généré dans PowerPoint. | Recette Word sur la diapositive ; pas de réparation. | « DOC-6 Présentation recette - PowerPoint ». Texte de diapositive accessible : « Recette Word ». Réponse propriétaire non reçue ; disposition et absence de réparation restent à confirmer. | HUMAIN | Capture PowerPoint BLOQUÉ. Image : versions dans Project OS uniquement. |

Preuve textuelle limitée : [F7-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F7-interface.json).

![Interface Project OS uniquement — F7](2026-10-06-cfcafd63-controles-visuels-captures/F7-versions-project-os.png)

Reprise par le propriétaire : Ouvrir DOC-6 PPTX ; regarder Recette Word et la disposition ; signaler toute réparation et juger l’affichage.

## F8

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F8 | Ouvrir pour modifier le RTF généré dans Word. | Ouverture sans erreur ; affichage correct. | « DOC-7 Modèle recette RTF  -  Mode de compatibilité - Word ». Texte accessible : « Projet : Recette Word » et marqueur du rédacteur. Réponse propriétaire à la question sur l’affichage et la réparation : « Oui, affichage correct ». | OK | Capture Office BLOQUÉ ; constat du propriétaire. Image : versions dans Project OS uniquement. |

Preuve textuelle limitée : [F8-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F8-interface.json).

![Interface Project OS uniquement — F8](2026-10-06-cfcafd63-controles-visuels-captures/F8-versions-project-os.png)

## F9

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F9 | Export XLSX réel par documents.exportView ; ouverture par association dans Excel. Première fenêtre disparue avant observation, seconde ouverture observée. | Six en-têtes puis A-1 ; aucune formule ; pas de réparation. | Excel expose Réf., Titre, Statut, Responsable, Priorité, Échéance ; A2 A-1, B2 Première action, C2 En cours, E2 Normale, F2 05/10/2026. Aucune formule dans le XML du fichier. Réponse propriétaire : « Oui, affichage correct ». Le parcours natif de sauvegarde initial n’a pas été fait ; export via API déclaré. | OK | Capture Office BLOQUÉ ; confirmation du propriétaire. |

Preuve textuelle limitée : [F9-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F9-interface.json).

## F10-ODS

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F10-ODS | Export ODS réel par API ; ouverture par association Windows, équivalent double-clic, dans Excel. | ODS sans erreur ; affichage correct. | Excel expose actions.ods et six colonnes, puis A-1 / Première action / En cours. Réponse propriétaire : « Oui, affichage correct ». | OK | Capture Office BLOQUÉ ; confirmation du propriétaire. |

Preuve textuelle limitée : [F10-ODS-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F10-ODS-interface.json).

## F10-CSV

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F10-CSV | Export CSV réel par API ; ouverture par association Windows dans Excel. | Une colonne par champ ; accents corrects. | Excel expose actions.csv ; A1 Réf., E1 Priorité, F1 Échéance, B2 Première action. Réponse propriétaire : « Oui, colonnes et accents corrects ». | OK | Capture Office BLOQUÉ ; confirmation du propriétaire. |

Preuve textuelle limitée : [F10-CSV-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F10-CSV-interface.json).

## F11

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| F11 | Essai réel depuis Essai → Actions → Exporter… → Classeur Excel (.xlsx) → Choisir l’emplacement et exporter. Champ Nom du fichier saisi vers actions.xlsx fictif existant. | Confirmation native remplacer ; capture puis Oui ; Vue exportée : 1 ligne(s), 6 colonne(s) ; fichier existant remplacé — <chemin>. | Enregistrer sous véritable lu après reconnexion. Chemin fictif complet vérifié dans le champ. Return envoyé ; confirmation remplacer inaccessible. Fichier inchangé au relevé suivant ; aucun remplacement confirmé. Escape envoyé ; export annulé, aucun message de remplacement observé. Réponse propriétaire non reçue. | BLOQUÉ | Capture native BLOQUÉ. Image ci-dessous : choix du format dans Project OS, pas la confirmation Windows. |

Preuve textuelle limitée : [F11-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/F11-interface.json).

![Interface Project OS uniquement — F11](2026-10-06-cfcafd63-controles-visuels-captures/F11-export-project-os.png)

Reprise par le propriétaire : Dans Essai → Actions, exporter XLSX vers le même actions.xlsx fictif ; capturer la confirmation Windows avant Oui ; recopier le message final et juger l’affichage.

## M6

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| M6 | Journal affiché ; export réel backup.auditExportCsv, ouvert dans Excel. Tentative supplémentaire du bouton Exporter en CSV… et du vrai Enregistrer sous. | Action en français ; Code de l’action en dernière colonne ; accents corrects. | 61 événements exportés. Excel : H1 « Action », L1 « Code de l’action » ; H8 « Création ». Le CSV contient aussi « Clé enregistrée » et key_set. Dialogue natif lu, mais saisie refusée : element 527 is not available in cached app state for Project OS.exe. Annulation ; seul journal.csv exporté via API a été ouvert. Réponse propriétaire non reçue. | HUMAIN | Capture Excel BLOQUÉ. Image ci-dessous : Journal dans Project OS uniquement. |

Preuve textuelle limitée : [M6-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/M6-interface.json).

![Interface Project OS uniquement — M6](2026-10-06-cfcafd63-controles-visuels-captures/M6-journal-project-os.png)

Reprise par le propriétaire : Dans Excel, regarder journal.csv : colonnes séparées, Action en français, Code de l’action dernière colonne, accents ; donner le jugement d’affichage. Pour le parcours complet, refaire l’export depuis le bouton Journal.

## A1

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| A1 | Dernier installateur local lancé sans /S. Deux pages lues ; Escape pour Annuler sur la page du dossier ; fenêtre absente ensuite. | Juste pour moi ; dossier %LOCALAPPDATA%/Programs/Project OS ; Annuler sans installer. | Project OS 0.8.0. Première page : « Pour qui cette application doit-elle être installée ? », « Juste pour moi » et installation par utilisateur existante. Réponse exacte : « pour tous les utilsiateurs ou juste pour toi ». Deuxième : « Choisissez le dossier d’installation », chemin AppData/Local/Programs/Project OS. Réponse : « Oui, chemin et affichage corrects ». Bouton encore « Suivant > » ; aucun clic pour installer. Annulation observée par disparition de la fenêtre. Empreinte app.asar identique avant/après. | OK | Les deux captures natives BLOQUÉ ; aucune image d’installateur publiée. |

Preuve textuelle limitée : [A1-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/A1-interface.json).

## §0.5 — W2-ouvrir-238 / W2-migration-210 / workspace-chemin-long

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| §0.5 — W2-ouvrir-238 / W2-migration-210 / workspace-chemin-long | Lecture DERNIER.txt distant et comparaison du paquet installé. | Exécuter seulement après installation d’une révision cfcafd6 ou postérieure. | Au contrôle initial, installation eef4ffcf. Reprise à 08:15 : la nuit a vérifié les sources cfcafd63, puis s’est arrêtée sur cinq échecs unitaires/intégration (2770 réussis, 70 ignorés). Aucune nouvelle installation attestée ; empreinte installée toujours identique à eef4ffcf. La condition pour les trois essais du §0.5 reste non remplie. Résumé nocturne préservé dans DERNIER.txt. | NON FAIT | Sans objet : condition non remplie. |

Preuve textuelle limitée : [debut.json](2026-10-06-cfcafd63-controles-visuels-preuves/debut.json).

Reprise par le propriétaire : Après qu’un rapport de nuit atteste l’installation de cfcafd6 ou plus récent, reprendre les trois essais du §0.5 en profil isolé, avec retour du dossier à un chemin court.

## H1 facultatif

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| H1 facultatif | Pas de nouvel essai de migration pendant cette mission. | Capture de Mise à jour de l’espace. | Les preuves de la recette précédente ne sont pas présentées comme une nouvelle exécution. Contrôle facultatif laissé à reprendre. | NON FAIT | Aucune nouvelle capture. |

Reprise par le propriétaire : Si nécessaire, reprendre H1 sur un espace fictif de l’ancienne version et capturer sa mise à jour ; ne jamais utiliser un espace personnel.

## W8

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| W8 | Aucune mise en veille déclenchée. | Accord explicite ; veille une minute puis application utilisable. | Autorisation globale reçue au départ du propriétaire : « je dois aller me coucher fait la suite tout seul sans demander mon accord je valide tout ». Essai non exécuté : propriétaire absent pour juger le résultat ; captures natives indisponibles ; créneau de nuit à préserver. Aucun réglage changé. | NON FAIT | Aucune. |

Reprise par le propriétaire : Lors d’une reprise avec le propriétaire présent, mettre le PC en veille une minute, puis constater le retour de l’application fictive.

## W10

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| W10 | Aucun changement d’échelle. | Accord explicite ; affichage à 150 % lisible. | Autorisation globale reçue au départ du propriétaire : « je dois aller me coucher fait la suite tout seul sans demander mon accord je valide tout ». Essai non exécuté : propriétaire absent pour juger le résultat ; captures natives indisponibles ; créneau de nuit à préserver. Aucun réglage changé. | NON FAIT | Aucune. |

Reprise par le propriétaire : Lors d’une reprise avec le propriétaire présent, examiner trois écrans à 150 %, puis remettre le réglage habituel.

## W12 / SmartScreen

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| W12 / SmartScreen | Aucune décision sur pare-feu, sécurité ou SmartScreen. | Accord explicite et jugement du propriétaire devant une invite réelle. | Aucune invite réelle de pare-feu ou SmartScreen observée pendant cette mission ; aucun réglage changé. | NON FAIT | Aucune. |

Reprise par le propriétaire : Si une invite réelle apparaît lors d’un essai autorisé, la décrire et décider soi-même ; ne pas provoquer une alerte ni changer la sécurité pour obtenir une capture.

## E5

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E5 | Notice fictive et accord dans Enregistrements, après confirmation du micro physique. | Accord préalable, démarrage disponible. | Réponse : « Oui, micro physique et je suis prêt ». Accord enregistré le 06/10/2026 01:39. Deux octrois figurent finalement dans l’historique ; un seul appel E-accorder par cet agent, auteur du second geste non établi. | OK | Aucune capture native disponible. |

Preuve textuelle limitée : [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

## E6

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E6 | Démarrage réel depuis R-1. | Micro physique ; capture en cours. | Périphérique par défaut : Default - Casque (Beoplay H4 Hands-Free AG Audio) (Bluetooth). Steam existe dans la liste mais n’est pas le périphérique par défaut. Interface : « Enregistrement en cours — 00:01 — 0 Ko écrits ». Icône micro Windows non observée. | OK | Interface Project OS uniquement ; indicateur Windows non capturé. |

Preuve textuelle limitée : [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

![Interface Project OS uniquement — E6](2026-10-06-cfcafd63-controles-visuels-captures/E6-demarrer-project-os.png)

## E7

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E7 | Pause réelle. | Micro coupé pendant la pause. | Interface : « Capture en pause (micro coupé) — 00:29 — 460 Ko écrits ». Indicateur Windows et silence du fichier pendant cette phase non confirmés séparément. | HUMAIN | Interface Project OS uniquement ; indicateur Windows non capturé. |

Preuve textuelle limitée : [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

![Interface Project OS uniquement — E7](2026-10-06-cfcafd63-controles-visuels-captures/E7-pause-project-os.png)

Reprise par le propriétaire : Écouter le premier fichier local et vérifier spécifiquement le silence pendant la pause ; observer l’indicateur micro Windows lors d’un nouvel essai.

## E8

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E8 | Reprendre, puis Arrêter et conserver. | Reprise puis fichier local conservé ; micro arrêté. | Reprise : 00:30 — 476 Ko écrits. Premier fichier : 849125 octets, 54 blocs, 53 secondes actives. Les délais de pilotage ont dépassé la durée prévue ; aucun essai limité à 10 + 5 secondes n’est revendiqué. Retour au bouton Démarrer. | OK | Interface Project OS uniquement ; indicateur Windows non capturé. |

Preuve textuelle limitée : [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

![Interface Project OS uniquement — E8](2026-10-06-cfcafd63-controles-visuels-captures/E8-arreter-project-os.png)

## E9

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E9 | Premier fichier local ouvert dans Edge InPrivate, écoute par le propriétaire. | Phrase audible avant/après ; silence en pause. | Réponse exacte : « Oui, la voix est correcte avant et après ». Le propriétaire a confirmé la voix avant/après ; absence de voix pendant la pause et icône Windows non confirmées séparément. Agent sans écoute du contenu ; aucun audio publié. | HUMAIN | Aucune capture native disponible. |

Preuve textuelle limitée : [E9-ouverture.json](2026-10-06-cfcafd63-controles-visuels-preuves/E9-ouverture.json).

Reprise par le propriétaire : Écouter spécifiquement la portion de pause du fichier terminé par 23-41-16.webm et confirmer son silence.

## E10

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E10 | Nouvelle courte capture, puis Abandonner. | Aucun nouvel enregistrement conservé. | Quatre enregistrements avant et après. Le relevé immédiat indiquait interrupted ; le relevé ultérieur donne aborted et « fichier partiel retiré ». La tentative de nettoyage supplémentaire a été refusée : « Cette capture n’est pas interrompue. » L’état initial transitoire ne constitue pas un défaut établi. | OK | Interface Project OS uniquement ; indicateur Windows non capturé. |

Preuve textuelle limitée : [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

![Interface Project OS uniquement — E10](2026-10-06-cfcafd63-controles-visuels-captures/E10-abandon-project-os.png)

## E11

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E11 | Capture puis arrêt brutal du seul processus isolé, relance par lancer-A.cmd et conservation du fragment. | Capture interrompue récupérable ; aucun redémarrage automatique du micro. | Arrêt par commande de processus, pas par le Gestionnaire des tâches. À la relance : « Capture interrompue le 06/10/2026 01:50 : 12 Ko déjà écrits sur le disque ». Fragment conservé : 11308 octets, capture-2026-10-05-23-50-partielle.webm. Métadonnée secondes = 0 ; durée réelle et contenu non jugés. Aucun nouvel enregistrement après le départ du propriétaire. Trois autres captures terminées et un second accord avaient été observés pendant des interactions concurrentes ; leur auteur n’est pas établi. | OK | Interface Project OS uniquement ; indicateur Windows non capturé. |

Preuve textuelle limitée : [actions-project-os.json](2026-10-06-cfcafd63-controles-visuels-preuves/actions-project-os.json).

![Interface Project OS uniquement — E11](2026-10-06-cfcafd63-controles-visuels-captures/E5-accord-panel-project-os.png)

## E12

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| E12 | Retirer l’accord ; vérifier Démarrer désactivé. | Aucun accord actif ; historique attendu de deux décisions. | recordingConsent = null ; « Aucun accord d’enregistrement en vigueur » ; bouton Démarrer désactivé vérifié. Historique des accords (3), avec deux octrois et un retrait, au lieu des deux décisions attendues pour le parcours minimal. Origine de l’octroi supplémentaire non établie ; aucun défaut produit attribué. Cinq fichiers locaux conservés dont le fragment récupéré. | ÉCART | Interface Project OS uniquement ; indicateur Windows non capturé. |

Preuve textuelle limitée : [E12-final.json](2026-10-06-cfcafd63-controles-visuels-preuves/E12-final.json).

![Interface Project OS uniquement — E12](2026-10-06-cfcafd63-controles-visuels-captures/E12-retire-project-os.png)

## J11

| N° | Action exécutée | Attendu | Observé exact et limites | Verdict | Capture |
|---|---|---|---|---|---|
| J11 | Copie du jeton fictif via API publique, attente supérieure à 60 secondes, appel de nettoyage. | Effacement temporisé ; propriétaire juge Win+V. | Copie à 01:51:47 : clearAfterSeconds = 60. Nettoyage à 01:55:14 : cleared = false, compatible avec une expiration déjà passée mais ne prouvant pas le contenu du presse-papiers. Historique jamais ouvert par l’agent. Propriétaire parti ; réponse Win+V absente. | HUMAIN | Aucune capture native disponible. |

Preuve textuelle limitée : [J11-interface.json](2026-10-06-cfcafd63-controles-visuels-preuves/J11-interface.json).

Reprise par le propriétaire : Le propriétaire peut ouvrir Win+V lui-même et vérifier si la valeur fictive RECETTE-FAUX-J11-20261006 est encore présente.

Autorisation finale du propriétaire : « je dois aller me coucher fait la suite tout seul sans demander mon accord je valide tout ». La suite a été terminée sans nouvelle question. Le micro est arrêté, l’accord retiré et l’application isolée fermée avant le passage de nuit. Les vérifications qui demandent un regard ou une écoute restent sans jugement quand la réponse manque.

## Réponses du propriétaire

Les réponses reçues pendant cette mission sont recopiées mot pour mot. Une absence de réponse ne vaut pas accord.

- **B6** — Question : « Le document « DOC-1 Modèle recette » est ouvert dans Word. Voyez-vous « Projet : Recette Word » et le marqueur « [Valeur absente : Document — Rédacteur] » surligné, sans message de réparation ? Jugez-vous l’affichage correct ? »
  Réponse : aucune reçue.
- **B12** — Question : « La « Note générique recette » est ouverte dans Word. Dans Fichier → Informations, que voyez-vous pour Auteur et Société ? L’affichage est-il correct, sans message de réparation ? »
  Réponse : aucune reçue.
- **C2** — Question : « Outlook affiche « Chargement du profil » après l’ouverture d’agenda-essai.ics. Voyez-vous ensuite A-1 le 5 octobre 2026 en journée entière, ou une demande de compte ? Ne créez pas de compte pour cet essai. »
  Réponse : aucune reçue.
- **C5** — Question : « « suivi-essai » est ouvert dans Excel : A2 indique A-1, C2 « En cours » et D2 affiche 2. Voyez-vous la ligne 1 en gras et un affichage correct, sans message de réparation ? En sélectionnant D2, la barre de formule doit montrer =1+1. »
  Réponse : aucune reçue.
- **F2** — Question : « Word affiche maintenant « DOC-3 Modèle recette dotx ». Le document montre-t-il « Projet : Recette Word », avec un affichage correct et sans message de réparation ? »
  Réponse : aucune reçue.
- **F4** — Question : « « DOC-4 Classeur recette » est ouvert dans Excel. Voyez-vous B1 « Recette Word », B2 « [Valeur absente : Document — Rédacteur] » sans surlignage, B3 = 2 et la colonne A en gras, sans réparation ? Jugez-vous l’affichage correct ? »
  Réponse : aucune reçue.
- **F6** — Question : « Le document ODT « DOC-5 Modèle recette odt » est ouvert dans Word. Son affichage vous paraît-il correct, sans erreur ni demande de réparation ? »
  Réponse : aucune reçue.
- **F7** — Question : « « DOC-6 Présentation recette » est ouvert dans PowerPoint ; le texte de la diapositive est « Recette Word ». L’affichage vous paraît-il correct, sans message de réparation ? »
  Réponse : aucune reçue.
- **F8** — Question : « Le fichier RTF « DOC-7 Modèle recette RTF » est ouvert dans Word en mode de compatibilité. Son affichage vous paraît-il correct, sans erreur ni demande de réparation ? »
  Réponse : « Oui, affichage correct »
- **F9** — Question : « L’export « actions » est ouvert dans Excel : six colonnes, puis A-1 / Première action / En cours. L’affichage vous paraît-il correct, sans message de réparation ? »
  Réponse : « Oui, affichage correct »
- **F10-ODS** — Question : « L’export ODS « actions » est maintenant ouvert dans Excel. Voyez-vous les six colonnes et A-1 avec un affichage correct, sans erreur ni demande de réparation ? »
  Réponse : « Oui, affichage correct »
- **F10-CSV** — Question : « Le CSV « actions » est ouvert dans Excel. Voyez-vous une colonne par champ, notamment « Réf. », « Priorité », « Échéance » et « Première action », avec des accents corrects et un affichage correct ? »
  Réponse : « Oui, colonnes et accents corrects »
- **F11** — Question : « L’export XLSX a demandé la fenêtre Windows « Enregistrer sous », mais elle n’est pas accessible à mon outil. Si elle est visible, choisissez le fichier fictif outputs/controles-visuels-2026-10-06-cfcafd63/fichiers/actions.xlsx. Windows demande-t-il de le remplacer ? Vous pouvez répondre « Oui », puis recopier le message affiché par Project OS. »
  Réponse : aucune reçue.
- **M6** — Question : « « journal » est ouvert dans Excel. Voyez-vous les colonnes séparées, « Action » en français et « Code de l’action » en dernière colonne, avec des accents corrects ? Jugez-vous l’affichage correct ? »
  Réponse : aucune reçue.
- **A1-page1** — Question : « L’installateur affiche « Pour qui cette application doit-elle être installée ? » et « Juste pour moi », avec une installation personnelle déjà présente. Voyez-vous cette page avec un affichage correct ? Je passerai ensuite à la page du dossier, puis j’annulerai sans installer. »
  Réponse : « pour tous les utilsiateurs ou juste pour toi »
- **A1-page2** — Question : « La page du dossier affiche C:\Users\<COMPTE_ANONYMISE>\AppData\Local\Programs\Project OS. Voyez-vous ce chemin et un affichage correct ? Ne cliquez pas sur Installer ou Suivant : je vais annuler. »
  Réponse : « Oui, chemin et affichage corrects »
- **Version** — Question : « Dans Project OS, ouvrez le menu « Aide » tout en haut, puis « À propos de Project OS ». Quelle version voyez-vous dans cette boîte ? »
  Réponse : « Project OS 0.8.0 »
- **E-micro** — Question : « La réunion fictive R-1 est affichée, sans enregistrement démarré. Confirmez-vous un vrai micro physique (pas Steam ni un micro virtuel), votre présence et votre accord pour prononcer seulement « essai de recette, un, deux, trois » pendant l’essai, puis écouter le fichier local ? »
  Réponse : « Oui, micro physique et je suis prêt »
- **E9** — Question : « Le premier fichier audio est ouvert dans Edge InPrivate (nom terminé par 23-41-16.webm). Lancez sa lecture. Entendez-vous votre phrase avant et après la pause, sans voix pendant la pause ? »
  Réponse : « Oui, la voix est correcte avant et après »

## Ce qui reste à faire

- **B6** : Ouvrir DOC-1 depuis Recette Word → Documents ; vérifier Projet : Recette Word, le marqueur surligné et toute réparation ; dire si l’affichage est correct.
- **B12** : Dans Word, ouvrir Fichier → Informations pour DOC-2, recopier Auteur et Société exactement ; signaler toute réparation et juger l’affichage.
- **C2** : Ouvrir agenda-essai.ics dans Outlook ou Calendrier ; vérifier A-1 le 5 octobre 2026 en journée entière. Si un compte est demandé, ne pas en créer et rapporter la demande.
- **C5** : Ouvrir suivi-essai.xlsx dans Excel ; sélectionner D2 pour vérifier =1+1, vérifier la ligne 1 en gras et signaler toute réparation ; juger l’affichage.
- **F2** : Ouvrir DOC-3 depuis Project OS ; confirmer le document nommé et Projet : Recette Word, toute réparation et le jugement d’affichage.
- **F4** : Ouvrir DOC-4 ; vérifier colonne A en gras, B2 sans surlignage, B3 = 2 et toute réparation ; juger l’affichage.
- **F6** : Ouvrir DOC-5 ODT ; décrire toute erreur ou réparation et dire si l’affichage est correct.
- **F7** : Ouvrir DOC-6 PPTX ; regarder Recette Word et la disposition ; signaler toute réparation et juger l’affichage.
- **F11** : Dans Essai → Actions, exporter XLSX vers le même actions.xlsx fictif ; capturer la confirmation Windows avant Oui ; recopier le message final et juger l’affichage.
- **M6** : Dans Excel, regarder journal.csv : colonnes séparées, Action en français, Code de l’action dernière colonne, accents ; donner le jugement d’affichage. Pour le parcours complet, refaire l’export depuis le bouton Journal.
- **§0.5 — W2-ouvrir-238 / W2-migration-210 / workspace-chemin-long** : Après qu’un rapport de nuit atteste l’installation de cfcafd6 ou plus récent, reprendre les trois essais du §0.5 en profil isolé, avec retour du dossier à un chemin court.
- **H1 facultatif** : Si nécessaire, reprendre H1 sur un espace fictif de l’ancienne version et capturer sa mise à jour ; ne jamais utiliser un espace personnel.
- **W8** : Lors d’une reprise avec le propriétaire présent, mettre le PC en veille une minute, puis constater le retour de l’application fictive.
- **W10** : Lors d’une reprise avec le propriétaire présent, examiner trois écrans à 150 %, puis remettre le réglage habituel.
- **W12 / SmartScreen** : Si une invite réelle apparaît lors d’un essai autorisé, la décrire et décider soi-même ; ne pas provoquer une alerte ni changer la sécurité pour obtenir une capture.
- **E7** : Écouter le premier fichier local et vérifier spécifiquement le silence pendant la pause ; observer l’indicateur micro Windows lors d’un nouvel essai.
- **E9** : Écouter spécifiquement la portion de pause du fichier terminé par 23-41-16.webm et confirmer son silence.
- **J11** : Le propriétaire peut ouvrir Win+V lui-même et vérifier si la valeur fictive RECETTE-FAUX-J11-20261006 est encore présente.

## Limites et confidentialité

Les fenêtres Office ont été lancées par Ouvrir pour modifier, ou par l'association Windows des seuls fichiers fictifs. Les exports initiaux F9/F10 et Journal ont été créés par les API publiques de l'application installée ; ce complément ne prouve pas la navigation native Enregistrer sous. F11 a réellement demandé le dialogue natif depuis Exporter… : son résultat est détaillé séparément. Les formules et métadonnées des fichiers ont été lues comme indices techniques, sans les présenter comme des observations visuelles.

Computer Use a donné « FrameArrived timed out: timed out waiting on channel », « window capture timed out: timed out waiting on channel » et, temporairement, « Computer Use app approval timed out ». Les clics ont échoué avec « coordinate input geometry is unavailable ». Après reconnexion, la lecture de certains dialogues a repris, sans capture native exploitable. Aucune image Office, Outlook, confirmation Windows ou installateur n'a été reconstruite à partir d'un PDF, de COM ou de HTML. Les captures publiées sont celles de Project OS, inspectées et limitées à ses données fictives.

Chaque fichier texte publié, y compris ce rapport et DERNIER.txt, a réellement passé scripts/windows/anonymiser.ps1 vers une copie distincte avec code de sortie 0. Le compte Office et les adresses sont masqués avant ce passage. Aucun installateur, fichier Office, sauvegarde, jetons.txt, audio ou arbre complet des documents récents Office n'est publié. Captures : 18 fichiers, 581741 octets, largeur maximale 1600 px.
