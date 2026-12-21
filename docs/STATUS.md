# État — cas d'usage, état, preuve

Mis à jour le 2026-12-17 (US-022 de l'audit du 2026-12-11 ; D-356, D-358, D-362 ; D-365 et D-369, chantiers B7 et B8 de l'audit du 2026-12-16 ; lot E, DOC-N04). Ce tableau se tient à jour **à chaque fusion** qui change
l'état d'un cas d'usage : la PR modifie la ligne concernée. L'historique détaillé des livraisons de septembre à
novembre 2026 (l'ancien contenu de ce fichier) est archivé : `git show 36ebb85d1:docs/LIVRAISONS.md`.

**Lire « vérifié (Linux) »** comme : parcours de bout en bout réussi dans l'application assemblée sous Linux, avec
données réelles sur disque et relance de l'application. Ce n'est ni une validation par une personne ni une preuve sous
Windows. La recette Windows de décembre a été jugée bonne par le propriétaire (14/12/2026) sans relevé par cas
d'usage. Les preuves citées sont des fichiers de `tests/e2e/`.

## Cas d'usage

| UC | Intitulé | État | Preuve (parcours e2e) |
|---|---|---|---|
| UC-01 | Installer et lancer | vérifié (Linux) | `tranche1.spec.ts` |
| UC-02 | Espace local | vérifié (Linux) ; ouverture malgré un fichier conservé abîmé (D-372) | `d372-fichiers-a-verifier.spec.ts`, `documents-dossier-accueil.spec.ts`, `documents-dossier-poste-neuf.spec.ts`, `documents-dossier-partage.spec.ts` |
| UC-03 | Sauvegarde, export, restauration | vérifié (Linux) ; copie proposée à la création d’un espace, rappel « jamais sauvegardé » sans programmation (D-371) ; mots de passe des copies, exports et coffre à 12 caractères, mots courants refusés, copies programmées suivant le changement du mot de passe de l’espace (D-466) | `w3-4-a-sauvegarde-restauration.spec.ts` (sauvegarde puis restauration complète), `documents-dossier-poste-neuf.spec.ts`, `sauvegarde-programmee.spec.ts`, `resilience.spec.ts`, `d371-rappel-sauvegarde.spec.ts`, `d466-mots-de-passe-copies.spec.ts` |
| UC-04 | Choisir une méthode | vérifié (Linux) ; méthodes prêtes à l’emploi proposées dans « Nouveau projet » (D-356) ; une phrase par méthode, sans numéro de version, Méthode simple conseillée en tête, détail replié (audit du 18/12, C5) ; Méthode simple 1.15.0 : menu court, outils avancés rangés derrière un réglage, Risques et Planning en version simple (D-479) | `d6-methode-simple.spec.ts`, `tranche1.spec.ts`, `d356-methodes-nouveau-projet.spec.ts`, `c5-nouveau-projet-methodes.spec.ts` |
| UC-05 | Créer un projet guidé/expert | vérifié (Linux) | `ux-six-familles.spec.ts`, `tranche1.spec.ts` |
| UC-06 | Importer un projet | vérifié (Linux) pour CSV et XLSX ; `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (Linux Debian 13 seulement) intégrés ; `.mpp` binaire non pris en charge, dit clairement (pièce et assistant d’import, vérifié Linux) | `fin-d-mpp-non-pris-en-charge.spec.ts`, `imports-profils.spec.ts`, `documents-one.spec.ts` |
| UC-07 | Objets, champs, relations | vérifié (Linux) | `studio.spec.ts` |
| UC-08 | Formulaires, vues, tableaux de bord | vérifié (Linux), hors visibilité réglée par vue ou par champ | `permissions.spec.ts`, `ux-personnalisation.spec.ts`, `forms.spec.ts` |
| UC-09 | Phases, livrables, jalons, rôles | vérifié (Linux), rôles de projet compris | `fin-b1-roles.spec.ts`, `phases.spec.ts`, `milestone-suggestion.spec.ts` |
| UC-10 | États et transitions | vérifié (Linux), condition « objets liés » comprise | `fin-b1-objets-lies.spec.ts`, `studio.spec.ts`, `transition-scope.spec.ts` |
| UC-11 | Règles, calculs, dérogations | vérifié (Linux) | `rules.spec.ts`, `studio.spec.ts` |
| UC-12 | Simuler une méthode | vérifié (Linux) ; rubriques des modèles de documents fournis que la méthode ne remplit pas, montrées au Studio (D-356) | `studio.spec.ts`, `d356-methodes-nouveau-projet.spec.ts` |
| UC-13 | Publier, versionner, importer | vérifié (Linux) | `stu-brouillon-conflit.spec.ts`, `stu-export-anonyme.spec.ts`, `studio.spec.ts` |
| UC-14 | Migration de méthode | vérifié (Linux) ; version de la méthode en une ligne sur la fiche, bouton seulement vers une version plus récente, versions antérieures repliées (D-479) | `stu-migration-copie.spec.ts`, `migration.spec.ts`, `d6-methode-simple.spec.ts` |
| UC-15 | Cockpit | vérifié (Linux) ; « Mon travail » : livrable et réunion sans participant dans « Ce qui me concerne », retards jamais tus, nom pris en compte aussitôt (D-468) ; tableau de bord resserré (audit du 18/12/2026, chantier D2, D-472) : encarts vides masqués et nommés sur une ligne « Rien à signaler », avancement dit une fois, risques dans le premier écran, deux colonnes | `cockpit.spec.ts`, `phases.spec.ts`, `risks.spec.ts`, `u2-mon-travail-juste.spec.ts`, `d2-tableau-de-bord.spec.ts` |
| UC-16 | Actions multi-vues | vérifié (Linux) ; planning en barres revu (D-475 : rouge = retard, colonne « Tâche », frise repliée) ; statut changé depuis la Liste, fiche resserrée (« Plus d'options », D-476) ; mot « Tâche », espace « Tâches » ouvert sur la liste des tâches, fiche de création qui, quand, d’abord, « Ajouter une tâche » dans « Mon travail » (D-477) ; textes de l'écran passés à « tâche » (chantier M1) | `u1-tache-geste-numero-un.spec.ts`, `meetings.spec.ts` (étape 7 : même action dans Actions, Kanban, Planning et Calendrier), `c1-planning-barres.spec.ts`, `t4-archiver-cartes.spec.ts`, `kanban-scroll.spec.ts` (défilement pendant un glisser), `d5-fiche-element.spec.ts` |
| UC-18 | Budget, achats, ressources | vérifié (Linux) ; marchés et achats dans la Méthode par phases fournie (D-352), budget sur méthode configurée ; case « Budget du projet » et phrase du reste sur la page Budget, éléments ouverts d’une personne tous projets depuis la Liste des personnes (audit du 18/12/2026, U5) | `budget-import.spec.ts`, `finance.spec.ts`, `finance-capacity-unit.spec.ts`, `d352-methodes-fournies-parcours.spec.ts`, `u5-personne-budget.spec.ts` |
| UC-17 | Risques, RAID (hypothèses, dépendances) | vérifié (Linux), sur les méthodes fournies simple et par phases (D-352) ; page ouverte sur la liste courte des risques, matrice et cotation repliées, sans section Actions ni second bouton de création (chantier D3 de l’audit du 18/12/2026) | `view-columns.spec.ts`, `risks.spec.ts`, `d335-raid-mep.spec.ts`, `d352-methodes-fournies-parcours.spec.ts` |
| UC-19 | Changement majeur | vérifié (Linux), coût dans les références compris | `fin-b1-cout-references.spec.ts`, `baselines.spec.ts`, `baselines-cost.spec.ts` |
| UC-20 | Valider un jalon | vérifié (Linux) ; éléments restés ouverts d’une étape passée comptés et reportables (D-366) | `mandat-l2-preuve-jalon.spec.ts`, `bao26-jalons.spec.ts`, `b6-jalons-livrables.spec.ts` |
| UC-21 | Portefeuille | vérifié (Linux) ; « Lier deux tâches », seul formulaire de lien (D-475) | `portfolio.spec.ts`, `c1-planning-barres.spec.ts`, `history-amont.spec.ts`, `portfolio-export-vsdx.spec.ts` |
| UC-22 | Clôturer et archiver | vérifié (Linux), archivage du projet compris | `fin-b1-archivage.spec.ts`, `phases.spec.ts` |
| UC-23 | Modèles documentaires | vérifié (Linux) pour DOCX, ODT, bibliothèque générique et contenu actif ; autres formats partiels selon `docs/formats/MATRICE.md` ; Word non vérifié | `communications.spec.ts`, `scr-seance-compte-rendu.spec.ts`, `formats.spec.ts` |
| UC-24 | Lier modèle et champs | vérifié (Linux) | `communications.spec.ts` |
| UC-25 | Générer un document | vérifié (Linux) ; un document par ligne d'une liste XLSX, ODS ou CSV en une action (D-345) | `d345-publipostage.spec.ts`, `documents-dossier-accueil.spec.ts`, `documents-dossier-poste-neuf.spec.ts`, `documents-dossier-partage.spec.ts` |
| UC-26 | Ouvrir avec un éditeur | vérifié (Linux) avec ouverture système simulée | `fin-b1-editeur.spec.ts`, `documents.spec.ts` |
| UC-27 | Statut, version, recherche | vérifié (Linux) | `documents-dossier-partage.spec.ts`, `module-data.spec.ts` |
| UC-28 | Divergence documentaire | vérifié (Linux) pour DOCX, ODT, XLSX et ODS ; présentations : limite dite à l’écran (non prises en charge) | `fin-d-divergence-formats.spec.ts` |
| UC-29 | Préparer une réunion | vérifié (Linux) ; invitation par Outlook ou par la messagerie du projet (D-353) ; page courte, dossier replié, ouverte depuis le tableau de bord (D-474) ; réunions qui se répètent, séances créées d'avance, série modifiable ou arrêtable d'un geste (D-478) ; série sans fin créée par tranches, reprise des participants et de l'ordre du jour, rythme changé avec aperçu, invitation récurrente reprise comme une série (D-480) ; série « jusqu'à la fermeture du projet » (date de fin prévue, créée toute seule à l'ouverture), rythme changé en déplaçant les séances avec leurs saisies, heures d'une invitation récurrente reprises (D-481) | `d4-page-reunion.spec.ts`, `r1-reunions-recurrentes.spec.ts`, `r2-reunions-recurrentes.spec.ts`, `r3-reunions-ajustements.spec.ts`, `meetings.spec.ts`, `studio-2.spec.ts`, `meetings-invite.spec.ts`, `us021-invitation-smtp.spec.ts` |
| UC-30 | Tenir une réunion | vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) | `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts` |
| UC-31 | Transcrire | moteur externe vérifié (Linux, serveur simulé) ; moteur local : parcours vérifié (Linux) avec travailleur factice ; moteur réel sans essai reproductible ; transcription d'un tiers importée en `.vtt`, `.srt`, `.txt` ou Word Teams `.docx` (D-355, jamais essayé sur un vrai fichier Teams) | `fin-b2-transcription-externe.spec.ts`, `providers.spec.ts`, `fin-b2-transcription-locale.spec.ts`, `us041-transcription-teams-docx.spec.ts` |
| UC-32 | Compte rendu par type | vérifié (Linux), manuel | `scr-seance-compte-rendu.spec.ts`, `meetings.spec.ts`, `studio-2.spec.ts` |
| UC-33 | Examiner les propositions | vérifié (Linux) | `scr-seance-compte-rendu.spec.ts`, `meetings.spec.ts`, `proposals.spec.ts` |
| UC-34 | Source, doublons, contradictions | vérifié (Linux) | `meetings.spec.ts` |
| UC-35 | Intégrer les éléments validés | vérifié (Linux) | `meetings.spec.ts`, `cockpit.spec.ts` |
| UC-36 | Comptes, rôles, droits | retiré de la V1 (D-312, D-313) | Un seul utilisateur par poste : comptes, rôles et droits retirés avec le travail en équipe. |
| UC-37 | Historique | vérifié (Linux) | `resilience.spec.ts`, `history-amont.spec.ts` |
| UC-38 | Extensions | vérifié (Linux), code isolé compris (bac à sable réel, compte non root) ; « éditeur vérifié » réservé aux clés approuvées, empreinte approuvée à l’installation (D-378) | `fin-b2-extension-isolee.spec.ts`, `extensions.spec.ts`, `extension-origin.spec.ts` |
| UC-39 | Connecteurs | vérifié (Linux) ; Microsoft 365 contre un Microsoft simulé : connexion sans copier d’adresse, réunion Teams, dépôt et reprise OneDrive/SharePoint, tâches Planner reprises comme actions (D-358) — jamais essayé sur un vrai compte ; agenda : une réunion qui se répète exportée comme une règle de répétition, au choix (D-480 ; lecture par Outlook ou Google non essayée) | `connectors-sources.spec.ts`, `connectors.spec.ts`, `connectors-webdav.spec.ts`, `conn-glpi.spec.ts`, `conn-m365-ecrans.spec.ts`, `d358-m365-suite.spec.ts` |
| UC-40 | Fournisseurs | vérifié (Linux) sur serveur simulé | `fin-b2-fournisseurs.spec.ts`, `providers.spec.ts`, `vault.spec.ts` |
| UC-41 | Assistants IA | vérifié (Linux) sur serveur simulé ; Claude branché (D-318), changements proposés validés un par un (D-324) ; masquage mesuré, rappel 100 % sur 387 cas (77,3 % avant), aperçu exigé avant tout envoi (D-344, `docs/qualite/MESURE_ANONYMISATION.md`) ; vérification complète sur le vrai service, à lancer avec sa clé (D-346) ; compte Claude par Claude Code du poste, compte ChatGPT ou IA du poste au choix, essayés sur service simulé et faux Claude Code (D-430) ; identifiants masqués, mots à majuscule restés en clair surlignés, dix essais d’injection, avis « élément venu de l’extérieur » au remplissage (D-378, `docs/qualite/INJECTIONS_ASSISTANT.md`) | `d346-verification-reelle.spec.ts`, `assistant-ia-claude.spec.ts`, `d430-brancher-assistant.spec.ts`, `assistant-ia-actions.spec.ts`, `fin-b2-fournisseurs.spec.ts` |
| UC-42 | Collaboration à plusieurs postes | retiré de la V1 (D-312, D-313) | Ni synchronisation ni point partagé ; un projet s'échange par fichier (`projectfile`). |

## Fusionné depuis l'audit du 2026-12-11

| PR | Objet | Décision |
|---|---|---|
| 16 | Corrections bloquantes de l'étape 1, retrait du mode équipe | D-312, D-313, D-314 |
| 17 | Recette Windows de décembre : essais portables, workflow remis en état | — |
| 18 | Retrait équipe : balayage du code mort | D-313 |
| 19 | Rappels quotidiens même application fermée | D-316 |
| 20 | Assistant IA branché sur Claude | D-318 |
| 21 | Demandes, programmes et arbitrages du portefeuille | D-320 |
| 22 | Registre unique des décisions | D-317 |
| 23 | Recherche plein texte, PDF compris | D-322 |
| 25 | Un seul lieu par concept, Kanban qui suit le statut | D-321 |
| 26 | Fiches de personnes uniques | D-319 |
| 28 | Recalcul du planning à la manière de Microsoft Project | D-323 |
| 29 | Assistant IA : changements proposés, validés un par un | D-324 |
| 24 | Chiffrement des données de l'espace sur le poste | D-315 |
| 30 | Corbeille commune et suppression définitive | D-326 |
| 31 | Planning : chemin critique, marges et planning de référence | D-329 |
| 32 | Une seule capacité par personne, sur sa fiche | D-328 |
| 33 | Registre : ouvrir la décision elle-même ; responsable proposé par l'assistant | D-332 |
| 37 | Accessibilité mesurée des écrans principaux (axe, clair et sombre) ; espace peuplé, menus et fenêtres ouverts | D-336, D-380 |
| 41 | La fenêtre ne se fige plus : partie locale dans un processus séparé | D-331 |
| 39 | Planning : avancement et référence échangés avec MS Project, retard reporté, avancement dans la fiche | D-337 |
| 43 | Menu par activité, mots simples, coffre proposé au premier secret, fichiers choisis par dialogue | D-340 |
| 55 | Générer un document par ligne d'une liste XLSX, ODS ou CSV, en une action | D-345 |
| 45 | Mise à jour de l'application : avis de version signé, installateur contrôlé (désactivée tant qu'aucune clé n'est posée) | D-338 |
| 50 | Fichiers de code géants découpés par sous-domaine, garde de taille (1 500 lignes) | D-343 |
| 57 | Extensions non signées refusées par défaut ; correcteur sans réseau dans toutes les fenêtres | D-350 |
| 60 | Méthodes fournies complètes : parties prenantes, marchés, recette, note de cadrage remplie, un parcours e2e par méthode | D-352 |
| 58 | Gestes en plusieurs écritures enregistrés d'un bloc ; date d'un jalon protégée contre l'écrasement | D-351 |
| 52 | GLPI : tickets d'un projet lus sans fichier (clé d'accès personnelle, GLPI 10 à 12, simulé) | D-347 |
| — | Transcription Teams téléchargée en Word importée (source de propositions) | D-355 |
| 63 | Assistant pour tous les projets, avec recherche par le sens (22/22 au jeu d’évaluation) | D-354 |
| 71 | Registres des réunions et des marchés dans leur écran (plus en double dans le menu du projet) | D-363 |
| — | Thème sombre : menus déroulants et calendrier lisibles ; la page ne défile plus, seule la zone de contenu (audit du 16/12, B1) | D-367 |
| — | Menu du projet : rubriques du quotidien d'emblée, les autres derrière « Plus » ; réunion ouverte sur Avant / Pendant / Après, outils repliables dessous (audit du 16/12, B2) | D-370 |
| — | Cinq parties (Ma journée, Portefeuille, Projet, Studio, Paramètres), menu du projet à gauche en Piloter / Gouverner / Produire (remplacé par les huit espaces de D-443) | D-348 |
| — | Méthodes prêtes à l’emploi proposées dans « Nouveau projet » ; modèles de documents fournis face à une méthode, au Studio | D-356 |
| 78 | Espace protégé : base en clair refusée, fichiers non chiffrés dits à l’écran | D-368 |
| — | Méthodes fournies simple 1.10.0 et par phases 1.8.0 : descriptions rangées par Piloter / Gouverner / Produire, « rubrique » au lieu de « onglet » (passage sans perte) | D-362 |
| — | Vérifications : Vitest complet (4 parts) sur chaque PR, parcours d'écran Linux (8 parts) lançables d'un clic et rendus verts sur GitHub, recette manuelle Windows 11 écrite (`docs/exploitation/RECETTE_WINDOWS_11.md`) ; aucun passage programmé. Sur GitHub, un parcours rouge est relancé une seule fois : vert à la relance, il est nommé « Parcours instable » (avertissement et résumé du passage), rouge deux fois il reste rouge (ESS-02, audit du 18/12, chantier S5) | D-365 |
| — | Jalons : éléments restés ouverts dans une étape passée comptés, cités et reportables en un geste ; « Créer un livrable… » crée le livrable, validé avec son document | D-366 |
| — | Version 0.9.1 traçable (construction dans « À propos » et l’aide, onglet Nouveautés, étiquette par installateur remis), Electron 44.13.0, Dependabot hebdomadaire, consignes des agents à jour | D-369 |
| — | Un fichier conservé absent ou modifié n’empêche plus d’ouvrir l’espace : « Fichiers à vérifier » le nomme et le remplace depuis une sauvegarde ou une copie, à empreinte égale (audit du 16/12, B4) | D-372 |
| — | Sauvegarde : « Où garder une copie ? » à la création d’un espace (programmation en deux clics), puis rappel « jamais sauvegardé » après 7 jours, reportable de 30 jours (audit du 16/12, B5) | D-371 |
| — | Défauts de la recette Windows du 16/12 : LibreOffice de l'installateur rangé où l'application le cherche (contrôlé par la recette GitHub), PowerPoint du poste plus robuste avec motif affiché, pas de bandeau d'échec quand un espace protégé demande son mot de passe, focus dans le titre d'un risque, taille et état agrandi de la fenêtre gardés | D-373 |
| — | Sûreté des données : verrou resté après un arrêt brutal repris seul ou après confirmation, réouverture rapide quel que soit le volume des fichiers conservés (contrôle en arrière-plan, « Vérifier les fichiers »), effacement définitif d’un projet supprimé, tâches de même nom d’un planning gardées (audit du 16/12, C4) | D-379 |
| — | Sauvegarde jamais bloquée par une pièce perdue sans copie : le refus la nomme et renvoie à « Fichiers à vérifier », où « Je n’ai aucune copie » la déclare perdue (Journal) ; fichier de clé de l’espace doublé d’une copie de secours, et rouvert par la clé du poste si les deux sont perdus (audit du 17/12, F2) | D-385 |
| — | Fichiers reçus : marque « venu d'Internet » reposée à l'ouverture (Windows), avis avant d'ouvrir un document à macros ou à liaison, seuls les types de documents connus sont ouverts (les autres montrés dans leur dossier), Office jamais pour un document qui va chercher hors du poste (audit du 16/12, C2) | D-377 |
| — | Raccords métier : méthodes fournies simple 1.11.0 et par phases 1.9.0 (dates contrôlées, impacts des changements comptés, participants de réunion à une seule source), demande qui remplit la fiche du projet, projets homonymes signalés, recherche dans la fiche et les participants, procès-verbal de recette préparé à la demande, projet clôturé en consultation seule, rappel de ce qui reste ouvert avant de clôturer, réouverture au registre des décisions (audit du 16/12, F3) | D-386 |
| — | Écrans du quotidien : accueil (règle des 8 caractères écrite, erreurs sous leur champ, espaces récents d'abord), tableau de bord qui commence par les retards, Gantt et Frise ouverts sur aujourd'hui, bouton de création propre à la rubrique et « Autre… » rangé par famille, élément créé montré, fiche avec « Statut » en tête, cartes du Kanban compactes (`c5-ecrans-quotidien.spec.ts`) | D-392 |
| — | Haut des écrans (suites de F1 et C5) : Gantt à l'échelle de la durée montrée (jours, semaines au lundi, mois), diagramme à moins de 200 px du haut avec l'annonce d'un geste flottante, aides secondaires de la fiche repliées (`gantt-echelle-annonce.spec.ts`) | D-395 |
| — | Budget générique dans les deux méthodes fournies (simple 1.12.0, par phases 1.10.0) : rubrique Budget, encart du tableau de bord, colonne du portefeuille, commandes et factures reliées à une ligne dans la Méthode par phases, aucun seuil imposé (audit du 16/12, C7, FUN-N17 ; choix du propriétaire) | D-393 |
| — | Portefeuille sur de gros espaces (60 projets de 500 objets) : appels répétés presque immédiats, premier calcul après une modification réduit (synthèse 351 → 182 ms, cibles 166 → 59 ms, charge de la semaine 417 → 292 ms) ; essais `perf-n03-portefeuille-garde.test.ts`, banc RW-R-2 (audit du 16/12, PERF-N03) | D-398 |
| — | Longues colonnes du Kanban dessinées à l'approche de l'écran au-delà de la 40e carte : tableau de 1 500 cartes, mémoire de l'écran 915 → 662 Mo, retour au tableau 282 → 185 ms ; essai `perf-n02-kanban-longue-colonne.spec.ts` (audit du 16/12, PERF-N02) | D-399 |
| — | Un seul bouton bleu par page (audit de simplicité du 17/12, S2) : en-tête du projet sans « + Action » hors sujet ni doublon, un seul bouton bleu dans Budget, Marchés, Décisions, Documents, Fiche projet, Méthodes, Modèles, Sauvegarde, Partage, Jours de travail, Coffre, accueil et réouverture ; boutons de choix enfoncés en teinte douce ; garde `s7-un-bouton-bleu.spec.ts` sur les 60 pages parcourues (S7, règle C1) | D-434 |
| — | Menu du projet en huit espaces bien distincts (audit de simplicité, S6) : seul l'espace ouvert montre ses rubriques, l'espace Planning sans bouton de création ; méthodes fournies simple 1.13.0 et par phases 1.11.0 | D-443 |
| — | « Rechercher ou demander » (audit de simplicité, S8) : une seule entrée dans la barre du haut (et Ctrl + K) ; gestes trouvés sans IA en tête (« Aller à », chemin projet › espace › rubrique), puis les éléments ; « Demander à l’assistant » recopie la question dans l'assistant branché, rien ne part sans relecture | D-444 |
| — | Restes du mode équipe retirés du moteur, premier lot : fausses décisions de droits, prédicat « espace d'équipe », lecteurs partiels, crochets de cible d'accès et déploiement du point de synchronisation ; protections locales (prêt, copie rendue, projet clôturé, corbeille) inchangées (audit du 16/12, ARCH-N02) | D-428 |
| — | Restes du mode équipe retirés de l'écran, deuxième lot : gardes d'appel qui disaient toujours oui (`callIfAllowed`, `callFor`, `decisionFor`, `permissionFor`, compte épinglé) remplacées par l'appel direct, champs de contrat à valeur fixe retirés ; protections locales (projet clôturé, copie, prêt, pause) inchangées (ARCH-N02) | D-428 |
| — | Documents et Recette (audit du 18/12, C2) : « Ajouter un document… » seul bouton bleu de Documents, « Créer à partir d’un modèle… » regroupe générer, générer depuis une liste et créer un livrable ; fenêtre « Générer » sans modèle qui offre le modèle d’exemple ; livrables du projet rappelés dans Documents ; gestes d’une version repliés sous « Plus… », gestes sans objet masqués ; page Recette avec bouton de création (`audit-c2-documents.spec.ts`, `a2-documents-premier-projet.spec.ts`) | — |
| — | Restes du mode équipe nettoyés, troisième lot : essais d'écran sur `call` seul, commentaires qui citaient les fonctions retirées réécrits, neuf méthodes internes de rejeu retirées de l'API, colonnes de compte jamais lues retirées par migration (essai sur une base à l'ancien schéma) ; aucun changement visible | D-460 |
| — | Gabarit de page (audit du 18/12, D1) : bouton bleu « + Nom » en haut à droite dans chaque rubrique du projet (Réunions, Documents, Budget, Marchés, Parties prenantes, Communications, Décisions, Schémas, Sondages), doublon « Nouvel élément : Risque » retiré, cinq tailles de texte, pastille « Bloquée » orange, une ligne d'outils dans le Gantt et le Kanban, « Créer un livrable » en liste à choix ; garde `s7-un-bouton-bleu.spec.ts` étendue aux fenêtres et à la réunion ouverte | D-469 |
| — | Tableaux, fenêtre étroite, cartes du Studio (audit du 18/12/2026, chantier C8 : VIS-08, VIS-14, VIS-16 en partie) : RAID : sections hors risques à six colonnes visibles d'office et « Colonnes… » pour les autres, titre sur 30 % (la liste des risques reste celle de D3) ; Portefeuille et Liste des personnes : noms à 14 px couleur du texte, zéro en gris ; menu de gauche sans barre propre sous 860 px de haut, bas du menu toujours visible ; noms de personne sur une ligne ; carte de méthode à un seul bouton (le nom ouvre, « Copier » sous « Autres choix ▾ ») ; preuve `c8-tableaux-etroit.spec.ts` | — |
| — | Phrases, messages et libellés (audit du 18/12, chantier C4) : boutons au nom clair (« Créer autre chose… », « Actions du tableau », « Autres choix »), rubriques et blocs renommés (« Retards et impacts », « Pendant la réunion », « À valider », « Documents de la réunion », « En salle ou à distance », « Place dans le projet »), mots techniques remplacés (Journal, coffre, exports), aides longues repliées sous « En savoir plus », conseil de conduite dans l'encadré d'erreur (`error-messages.ts`), règle des 20 mots par phrase au lexique et essai `mot-08-longueur-phrases` (plafond par fichier qui ne peut que baisser) | — |
| — | IA « de ce poste » qui relaie en ligne (audit du 18/12, S4, RES-02) : un modèle dont le nom contient « cloud » (Ollama connecté à un compte : `gpt-oss:120b-cloud`, `gemma4:cloud`) est traité comme une connexion hors du poste, même derrière localhost — destination dite hors du poste, masquage des noms, montants et coordonnées avant l'envoi, accord à redonner ; la liste des modèles le signale ; phrase du catalogue corrigée ; toute connexion de ce poste rappelle à l'accord que rien ne sort seulement si le programme fait lui-même le calcul. Essais `res02-modele-en-ligne.test.ts`, `res02-ia-locale-en-ligne.spec.ts` | audit 18/12, RES-02 |
| — | « Nouveau projet » (audit du 18/12, chantier C5 : GES-05, PAR-T06, MOT-07) : une phrase courte par méthode, sans numéro de version ni jargon ; Méthode simple en tête, étiquette « Conseillée si vous débutez » ; contenu replié sous « Que contient-elle ? » ; encart des enseignements montré seulement s'il y en a ; la fenêtre tient sans défiler (1440 × 900) | — |
| — | Vue par personne et budget (audit du 18/12/2026, chantier U5 ; TRV-06, TRV-11) : un nom de la Liste des personnes ouvre ses éléments ouverts de tous les projets ; page Budget avec la case « Budget du projet » (champ d’enveloppe de la fiche) et la phrase « … il reste Z € » ; tri des colonnes de liste dans l’ordre alphabétique français | — |
| — | « Rechercher ou demander » comprend le débutant (audit du 18/12, chantier U3 : TRV-01, TRV-02, TRV-03, GES-03) : hors d'un projet, gestes du dernier projet ouvert (nom du projet dans le chemin) ; mots voisins (créer, nouveau, noter, tâche, copie de sécurité, compte rendu, ordre du jour) ; page dont le nom est tapé en tête ; éléments trouvés par leur genre (« risques », « décision ») et leur état (« en retard », « bloquée », « à faire »), petits mots (« de », « en ») ignorés | D-444 |
| — | Audit du 18/12/2026, chantier C9 : Portefeuille — « Priorités par projet » aligné (nombres sous leur titre, « Blocages » en toutes lettres), compteurs des filtres en projets, « jalon » expliqué, texte des tableaux à 13 px au moins, code seul sur l'axe du graphique d'avancement ; « Mes jours de travail » — même marge pour les deux parties, un seul « En savoir plus », chaque partie dit ses changements non enregistrés ; Aide — six gestes de tous les jours avec un bouton qui y mène, « Chercher dans l’aide » sans IA (PAR-T12, PAR-T13, PAR-T18) | — (`c9-portefeuille-jours-aide.spec.ts`) |
| — | Tableau en colonnes allégé (audit du 18/12/2026, chantier C6, PIL-10 et GES-09) : un seul menu « ⋯ » par carte (« Étiquettes… », « Archiver la carte »), une seule phrase sur la ligne du tableau (« Vos colonnes : à votre idée. » et « Changer… » retirés, le réglage passe au menu du tableau), menu du tableau sans export, historique ni clôture du projet, « Automatisations » renommée « Boutons et cartes qui se répètent », lexique et aide d'accord avec l'écran ; essais `c6-kanban-allege.spec.ts` et `tests/unit-web/c6-kanban-allege.test.ts` | D-470 |
| — | Audit du 18/12/2026, chantier U4 (les mots) : mots de spécialiste renommés, lexique unique repris dans l’Aide et cherchable | D-465 |
| — | Audit du 18/12/2026, chantier C3 (D-473) : Paramètres avec « Avancé » replié (huit rubriques visibles), « Restaurer une sauvegarde… » et l'état de la sauvegarde programmée visibles sans déplier, rubrique « Mots de passe » en deux parties, Enregistrements repliés derrière une ligne « Régler… », jours « par défaut » au lieu de « l'équipe », états des services et lecteurs dits en mots simples (détails repliés), phrase d'envoi lisible sans « {{…}} » | vérifié (Linux) : essais unitaires ; parcours `d348-cinq-parties.spec.ts`, `d421-conservation.spec.ts`, `vault.spec.ts`, `providers.spec.ts`, `bao9-phrase-reglee.spec.ts` (voir le compte rendu du chantier) |
| — | Rangement des pages (audit du 18/12/2026, chantier C7 : REG-04, REG-07, REG-14 en partie, PIL-05) : décisions dans le seul registre (le RAID n'a plus qu'un bouton « Voir les décisions (N) » ; « pourquoi » manquant et « Lier à une réunion » rangés dans le registre) ; une seule page « Demandes de changement » (la liste « Changements » de la méthode y est un onglet, effets repliés) ; « Dates réelles de fin » dans Planning ; « Étapes et jalons » dit ce qu'il reste à faire, bouton bleu « Ouvrir L-1 », « Fait » / « À faire » ; essais `c7-rangement-pages.test.ts`, `raid-decisions.spec.ts`, `s6-espaces-projet.spec.ts`, parcours des changements | D-471 |
| — | Page d'une réunion plus courte (audit du 18/12, D4) : « Préparation » à trois blocs, micro et transcription repliés dans « Pendant la réunion », « Clore la réunion » dans l'en-tête, « Rédiger le compte rendu », un seul bouton bleu, prochaine réunion ouverte d'office ; essai `d4-page-reunion.spec.ts` | D-474 |
| — | Audit du 18/12/2026, chantier E1 : huit essais d'écran remis au vert après la fusion des chantiers (essais alignés sur les changements voulus de C1, C2, C3, D1 et U4 : « + Réunion », gestes de version sous « Plus… », jours de l'équipe sur la même page, format remis au classeur à chaque export, « bascule » mot du lexique) ; Gantt : retour sur aujourd'hui fait dans l'effet du changement d'échelle (essai `gantt-echelle-annonce` intermittent, 4 échecs sur 8 avant, 12 sur 12 après) | — |

Preuves e2e de ces fusions : `demandes-programmes-arbitrages.spec.ts`, `registre-decisions.spec.ts`,
`recherche-plein-texte.spec.ts`, `ep14-rappels-arriere-plan.spec.ts`, `planning-recalcul.spec.ts`,
`assistant-ia-claude.spec.ts`, `assistant-ia-actions.spec.ts`.

## Limites connues

- Volume visé (D-398, choix du propriétaire du 17/12) : 60 projets de 500 objets. Au-delà de ce volume, la charge
  partagée recalculée après une modification dépasse 200 ms (292 ms mesurés) : elle est recalculée en entier, projet par projet.
- **Dernier résultat des vérifications automatiques** (D-365) : badges en tête du README, ou onglet Actions de GitHub
  (« Vérifications automatiques » sur chaque PR ; « Parcours d'écran » et « Recette Windows » à la demande, aucun passage
  programmé par choix du propriétaire). Ces vérifications ne bloquent une fusion qu'une fois les statuts exigés dans la
  règle de protection de `main` (réglage GitHub du propriétaire, QA-N01).
- Remise d'un installateur (OPS-R01, D-387) : `npm run dist:win` refuse un commit qui n'est pas dans main, une étiquette
  publiée sur un autre commit et des sources des logiciels libres absentes en ligne ; sans passage vert des « Parcours
  d'écran » sur ce commit, il demande confirmation (`POS_REMISE_SANS_PARCOURS=1` pour passer outre). Avant une remise :
  lancer « Parcours d'écran » sur main (Actions, « Run workflow ») ; le badge du README montre ce passage. L'étiquette
  `v<version>` est publiée et relue après la construction.
  Audit du 18/12/2026, chantier S6 : la remise refuse aussi un commit dont les « Vérifications automatiques » ou la
  « Sécurité du code » (passages de la fusion sur main) ne sont pas vertes, sans contournement, et un commit dont la
  « Recette Windows » est en échec (dernier passage de chaque tâche jouée, lu tâche par tâche) ; sans passage vert de sa
  tâche « installateur » (recette absente, non autorisée, de portée « tests » seule), confirmation demandée
  (`POS_REMISE_SANS_RECETTE=1` pour passer outre). Après l'étiquette, `scripts/empreinte-remise.mjs` écrit `release/<installateur>.sha256` et publie
  l'empreinte SHA-256 dans la page `v<version>` des publications GitHub du dépôt (jeton d'écriture du propriétaire :
  `GH_TOKEN`, `GITHUB_TOKEN` ou `gh auth login` ; sans jeton, code d'échec et consigne de ne pas remettre ; aucune
  empreinte publiée à ce jour). `assembler-installateur.cmd` renvoie à cette page. Le paquet de recette porte un nom
  distinct, `Project-OS-Setup-<version>-recette.exe`, et le découpage en morceaux le refuse. Inchangé (D-338, D-389) :
  installateur non signé, mise à jour en ligne éteinte faute de clé de publication.
- Moteur (OPS-N03) : Electron **44.13.3** (Chromium 152.0.7977.169 ; dernier correctif de la branche 44 au 2026-12-20 ;
  D-464), version 0.9.1 en préparation. Son éditeur corrige la
  branche 44 jusqu'au **2 mars 2027** environ (date provisoire de son calendrier, relevée le 2026-12-16). Passage à
  Electron 46 (stable annoncée le 5 janvier 2027, corrigée jusqu'en juin 2027 environ) à planifier en janvier, avec la
  recette Windows ; date butoir proposée par l'audit du 18/12 : mi-février 2027 (à confirmer par le propriétaire). Dependabot propose chaque lundi les versions correctives et mineures des composants, en quatre demandes
  (Electron, outils, interface, autres) ; celle d'Electron est rouge par construction et sert d'alerte : il se monte
  à la main avec ses sources (D-387) ; les 11
  vulnérabilités modérées de la chaîne de construction (electron-builder 26.18.1, deux avis : glob et semver) attendent une
  version qui les lève : exceptions datées dans `docs/exploitation/VULNERABILITES_EXCEPTIONS.md`, contrôlées par
  `scripts/check-audit.mjs` (D-426).
- Composants livrés hors npm (LibreOffice, Java, lecteurs MPP, Access, XLSB et OneNote ; audit du 18/12, D-464) : liste
  datée `docs/exploitation/COMPOSANTS_HORS_NPM.md`, contrôlée par `scripts/check-audit.mjs` (version livrée, revue
  au plus mensuelle, échec si la date est dépassée) ; `node scripts/composants-hors-npm.mjs --en-ligne` compare aux
  versions publiées. Relevé du 2026-12-20 : MPXJ 16.12.2, Jackcess 5.0.4, commons-io 2.22.0, commons-collections4 4.6.0,
  commons-codec 1.23.0, log4j-api 2.26.1 et le lecteur OneNote 2.1.1 sont publiés, pas encore livrés ; LibreOffice,
  Java et SheetJS non comparés (sites bloqués dans la session) ; avis de sécurité non lus. Revue mensuelle confiée à la
  session de coordination (choix du propriétaire, 2026-12-20) ; première échéance : 2027-01-15.
- Version installée lancée avec une option de mise au point (`--remote-debugging-port`, `--remote-debugging-pipe`,
  `--inspect*`) : refus au démarrage avec un message, sauf le paquet de recette (débogueur de Node actif par son fusible ;
  D-464). Vérifié sous Linux sur un vrai moteur Electron (`tests/integration/s3-options-mise-au-point.test.ts`) ; la
  boîte de message de Windows n'est pas éprouvée.
- Rien n'est encore vérifié sur un service réel : fournisseurs d'IA, transcription, courriel et connecteurs passent par
  des serveurs simulés dans les essais (aucun compte réel dans les sessions de développement). Pour les IA, la
  vérification complète (D-346, bouton « Vérifier les réponses ») se lance dans l'application avec sa propre clé : elle
  seule fait passer un fournisseur à « vérifié sur un compte réel », avec sa date. Courriel, Microsoft 365 et autres
  connecteurs : pas encore de vérification équivalente. Microsoft 365 (D-358) attend l'inscription de l'application par
  la DSI : liste de ce qu'elle doit fournir dans `docs/exploitation/microsoft-365-dsi.md`.
- Composants facultatifs : OneNote (lecteur WebAssembly à construire), Access (Jackcess), ODB (Debian 13 seulement),
  LibreOffice. Sans eux, les essais concernés sont **ignorés avec leur motif** ; `docs/DEVELOPMENT.md` dit comment
  les préparer. D-341 : l'installateur Windows embarque le lecteur OneNote, le lecteur Access et un runtime Java réduit
  (le paquet est refusé s'ils manquent) ; sans LibreOffice, Word, Excel et PowerPoint du poste font l'aperçu fidèle et
  l'export PDF (lanceur d'essai, jamais essayé avec un vrai Office), **sauf pour un document reçu** (zone 3 ou plus,
  D-467 : aperçu simple du texte, export et import d'un ancien format reçu refusés sans LibreOffice) ; LibreOffice 26.8.3 est embarqué et proposé par une
  case de l'installation. Rien de cela n'est encore essayé sous Windows.
- `.mpp` binaire : lecteur MPXJ livré dans l'installateur Windows (D-341, MPXJ remplaçable), jamais essayé sous
  Windows ; sans lui (paquet Linux), message clair à l'import ; l'échange de l'avancement avec MS Project passe par le XML
  de projet ou le MPX (D-337).
- Points ouverts de l'audit : signature de l'installateur, recette Windows détaillée par cas d'usage ; mise à jour de l'application (D-338) à activer (clé de publication) et à éprouver sous Windows.
- Espace protégé (D-368) : le mot de passe chiffre les données des projets, **pas les fichiers** du dossier de l'espace
  (documents et versions, pièces jointes, enregistrements, imports et exports) : l'écran le dit et conseille BitLocker ;
  chiffrer ces fichiers reste à décider (option C9 de l'audit du 16/12). Une base en clair est refusée dans un espace
  connu comme protégé ; un poste qui n'a jamais ouvert l'espace demande l'accord, avec un avertissement. Depuis D-466,
  un avertissement « Disque non chiffré » paraît quand Windows dit que le disque de l'espace n'est pas chiffré (lecture
  de BitLocker sans droits d'administrateur, signification des valeurs à vérifier sous Windows) ; les noms des fichiers
  des documents gardent leur titre (proposition DON-02 laissée au propriétaire).
- Partie locale séparée (D-331) : processus séparé et clé du poste (DPAPI) non encore éprouvés sur un vrai poste Windows.
- Recette Windows sur machine GitHub (16/12/2026, Windows Server 2022, compte administrateur, sans Office, antivirus ni
  micro) : suite Vitest verte (6 parts) ; parcours sur les sources : 882 verts et 26 rouges à la première passe, les 26
  corrigés et rejoués verts sous Windows (dont trois défauts de saisie perdue pendant un enregistrement) ; installateur
  construit avec les composants de D-341, installé en silence, désinstallé proprement ; passe avec LibreOffice verte
  (15 parcours) ; parcours sur l'application installée : 845 verts, 20 rouges, encore à trier (la plupart reposent sur des
  réglages d'essai que l'application installée ignore). Limite trouvée : un arrêt brutal dans les ~10 s qui suivent le
  tout premier lancement perd la clé de safeStorage (Chromium la range plus tard dans « Local State ») ; le mot de passe
  de l'espace est alors redemandé et les secrets du poste sont à ressaisir. Aucune donnée de projet perdue.
- Accessibilité (D-336, D-380) : mesure automatique axe (WCAG 2.1 A/AA) verte sur les écrans principaux, clair et sombre
  (`acc-ecrans-principaux.spec.ts`), et sur un espace peuplé avec menus et fenêtres ouverts (`acc-donnees-realistes.spec.ts`) ;
  place du clavier gardée après un changement de statut et une vérification de sauvegarde (`acc-focus-apres-geste.spec.ts`) ;
  aucun audit RGAA complet ni parcours avec lecteur d'écran par une personne.
- Guide utilisateur (D-380) : aligné sur l'application locale (travail en équipe archivé) ; `docs/guide/verifier-guide.mjs`
  lancé par les vérifications GitHub. Une PR qui change un état ci-dessous lance `node docs/guide/recopier-etats.mjs`.
- Cinq parties (D-348, remplace le menu par activité de D-340) : le critère de l'audit (5 tâches trouvées en moins de 30 s)
  demande un test avec de vraies personnes, non mené ; guides et textes d'aide mis à jour (D-359 : chapitres 1 et 4
  réécrits, « rubrique » du menu du projet partout, y compris dans les méthodes fournies depuis D-362 ; captures refaites, sauf celles du chapitre 13, sans parcours) ;
  les réglages de menu de la partie locale (module `ui`) ne servent plus à l'écran.

## Mesures à la demande

`npm run mesures` (PERF-N01, D-426) : build, puis banc du Studio et parcours de qualité de `tests/qualite/` (17 essais,
environ 2 min). Lancé à la demande, avant une remise par exemple ; aucun passage programmé ni récurrent (choix du
propriétaire). Aucun budget n'échoue : les chiffres se comparent d'une fois à l'autre. Référence du 2026-12-17, session
Linux à 4 cœurs partagés (médianes) :

| Mesure | Jeu ×1 | Jeu ×3 plafonné |
|---|---|---|
| Page « Méthodes » ouverte (catalogue fourni seul / avec les deux jeux) | 221 ms / 271 ms | — |
| Validation d'une méthode par l'API (aller-retour) | 125 ms | 326 ms |
| Import d'une méthode (validation, empreinte, écriture) | 370 ms | 765 ms |
| Grosse méthode chargée dans le Studio (copie, brouillon validé et simulé) | 542 ms | 939 ms |
| Projet de 200 éléments ouvert depuis la liste | 203 ms | 142 ms |

Non mesurés par ce banc : temps de démarrage et mémoire au repos (aucun budget écrit à ce jour).
