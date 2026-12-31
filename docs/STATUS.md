# État — cas d'usage, état, preuve

Mis à jour le 2026-12-17 (US-022 de l'audit du 2026-12-11 ; D-356, D-358, D-362 ; D-365 et D-369, chantiers B7 et B8 de l'audit du 2026-12-16 ; lot E, DOC-N04). Ce tableau se tient à jour **à chaque fusion** qui change
l'état d'un cas d'usage : la PR modifie la ligne concernée. L'historique détaillé des livraisons de septembre à
novembre 2026 (l'ancien contenu de ce fichier) est archivé : `git show fb9fcbcf9:docs/LIVRAISONS.md`.

**Lire « vérifié (Linux) »** comme : parcours de bout en bout réussi dans l'application assemblée sous Linux, avec
données réelles sur disque et relance de l'application. Ce n'est ni une validation par une personne ni une preuve sous
Windows. La recette Windows de décembre a été jugée bonne par le propriétaire (14/12/2026) sans relevé par cas
d'usage. Les preuves citées sont des fichiers de `tests/e2e/`.

## Cas d'usage

| UC | Intitulé | État | Preuve (parcours e2e) |
|---|---|---|---|
| UC-01 | Installer et lancer | vérifié (Linux) | `tranche1.spec.ts` |
| UC-02 | Espace local | vérifié (Linux) ; ouverture malgré un fichier conservé abîmé (D-372) | `d372-fichiers-a-verifier.spec.ts`, `documents-dossier-accueil.spec.ts`, `documents-dossier-poste-neuf.spec.ts`, `documents-dossier-partage.spec.ts` |
| UC-03 | Sauvegarde, export, restauration | vérifié (Linux) ; copie proposée à la création d’un Espace de travail, rappel « jamais sauvegardé » sans programmation (D-371) ; copie chiffrée d’un projet déposée toute seule dans son dossier, reprise depuis ce dossier et mot de passe du projet (D-485, D-502, D-505) | `w3-4-a-sauvegarde-restauration.spec.ts` (sauvegarde puis restauration complète), `documents-dossier-poste-neuf.spec.ts`, `sauvegarde-programmee.spec.ts`, `resilience.spec.ts`, `d371-rappel-sauvegarde.spec.ts`, `d485-copie-projet.spec.ts`, `d485-reprise-projet.spec.ts`, `d485-partage-projet.spec.ts` |
| UC-04 | Choisir une méthode | vérifié (Linux) ; méthodes prêtes à l’emploi proposées dans « Nouveau projet » (D-356) | `tranche1.spec.ts`, `d356-methodes-nouveau-projet.spec.ts` |
| UC-05 | Créer un projet guidé/expert | vérifié (Linux) | `ux-six-familles.spec.ts`, `tranche1.spec.ts` |
| UC-06 | Importer un projet | vérifié (Linux) pour CSV et XLSX ; `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (sans LibreOffice, D-751) intégrés ; `.mpp` binaire non pris en charge, dit clairement (pièce et assistant d’import, vérifié Linux) | `fin-d-mpp-non-pris-en-charge.spec.ts`, `imports-profils.spec.ts`, `documents-one.spec.ts` |
| UC-07 | Objets, champs, relations | vérifié (Linux) | `studio.spec.ts` |
| UC-08 | Formulaires, vues, tableaux de bord | vérifié (Linux), hors visibilité réglée par vue ou par champ | `permissions.spec.ts`, `ux-personnalisation.spec.ts`, `forms.spec.ts` |
| UC-09 | Phases, livrables, jalons, rôles | vérifié (Linux), rôles de projet compris | `fin-b1-roles.spec.ts`, `phases.spec.ts`, `milestone-suggestion.spec.ts` |
| UC-10 | États et transitions | vérifié (Linux), condition « objets liés » comprise | `fin-b1-objets-lies.spec.ts`, `studio.spec.ts`, `transition-scope.spec.ts` |
| UC-11 | Règles, calculs, dérogations | vérifié (Linux) | `rules.spec.ts`, `studio.spec.ts` |
| UC-12 | Simuler une méthode | vérifié (Linux) ; rubriques des modèles de documents fournis que la méthode ne remplit pas, montrées au Studio (D-356) | `studio.spec.ts`, `d356-methodes-nouveau-projet.spec.ts` |
| UC-13 | Publier, versionner, importer | vérifié (Linux) | `stu-brouillon-conflit.spec.ts`, `stu-export-anonyme.spec.ts`, `studio.spec.ts` |
| UC-14 | Migration de méthode | vérifié (Linux) | `stu-migration-copie.spec.ts`, `migration.spec.ts` |
| UC-15 | Cockpit | vérifié (Linux) | `cockpit.spec.ts`, `phases.spec.ts`, `risks.spec.ts` |
| UC-16 | Actions multi-vues | vérifié (Linux) | `meetings.spec.ts` (étape 7 : même action dans Actions, Kanban, Planning et Calendrier), `t4-archiver-cartes.spec.ts`, `kanban-scroll.spec.ts` (défilement pendant un glisser), `d555-tableau-planning.spec.ts`, `d557-calendrier-barres.spec.ts`, `d558-plan-equipe.spec.ts`, `d709-preparer-clore-sprint.spec.ts`, `d780-deploiement.spec.ts` (déploiement par vagues, parent à terminer ; D-779 à D-781), `d1340-journal-chantier.spec.ts` (journal de chantier ; D-1340 à D-1343) |
| UC-17 | Risques, RAID (hypothèses, dépendances) | vérifié (Linux), sur les méthodes fournies simple et par phases (D-352) | `view-columns.spec.ts`, `risks.spec.ts`, `d335-raid-mep.spec.ts`, `d352-methodes-fournies-parcours.spec.ts`, `d773-achats-recus-payes.spec.ts` |
| UC-18 | Budget, achats, ressources | vérifié (Linux) ; marchés et achats dans la Méthode par phases fournie (D-352), budget sur méthode configurée ; TVA gérée au choix du projet, montants en HT ou en TTC (D-1150 à D-1154) ; avoirs, paiements à leur date, factures sans ligne signalées (D-1215 à D-1223) ; facture électronique Factur-X lue depuis son PDF (D-1330 à D-1332) | `budget-import.spec.ts`, `finance.spec.ts`, `finance-capacity-unit.spec.ts`, `d352-methodes-fournies-parcours.spec.ts`, `d1150-tva.spec.ts`, `d1330-facture-electronique.spec.ts` |
| UC-19 | Changement majeur | vérifié (Linux), coût dans les références compris | `fin-b1-cout-references.spec.ts`, `baselines.spec.ts`, `baselines-cost.spec.ts` |
| UC-20 | Valider un jalon | vérifié (Linux) ; éléments restés ouverts d’une étape passée comptés et reportables (D-366) | `mandat-l2-preuve-jalon.spec.ts`, `bao26-jalons.spec.ts`, `b6-jalons-livrables.spec.ts` |
| UC-21 | Portefeuille | vérifié (Linux) | `portfolio.spec.ts`, `history-amont.spec.ts`, `portfolio-export-vsdx.spec.ts` |
| UC-22 | Clôturer et archiver | vérifié (Linux), archivage du projet compris | `fin-b1-archivage.spec.ts`, `phases.spec.ts` |
| UC-23 | Modèles documentaires | vérifié (Linux) pour DOCX, ODT, bibliothèque générique et contenu actif ; autres formats partiels selon `docs/formats/MATRICE.md` ; Word non vérifié | `communications.spec.ts`, `scr-seance-compte-rendu.spec.ts`, `formats.spec.ts` |
| UC-24 | Lier modèle et champs | vérifié (Linux) | `communications.spec.ts` |
| UC-25 | Générer un document | vérifié (Linux) ; un document par ligne d'une liste XLSX, ODS ou CSV en une action (D-345) | `d345-publipostage.spec.ts`, `documents-dossier-accueil.spec.ts`, `documents-dossier-poste-neuf.spec.ts`, `documents-dossier-partage.spec.ts` |
| UC-26 | Ouvrir avec un éditeur | vérifié (Linux) avec ouverture système simulée | `fin-b1-editeur.spec.ts`, `documents.spec.ts` |
| UC-27 | Statut, version, recherche | vérifié (Linux) | `documents-dossier-partage.spec.ts`, `module-data.spec.ts` |
| UC-28 | Divergence documentaire | vérifié (Linux) pour DOCX, ODT, XLSX et ODS ; présentations : limite dite à l’écran (non prises en charge) | `fin-d-divergence-formats.spec.ts` |
| UC-29 | Préparer une réunion | vérifié (Linux) ; invitation par Outlook ou par la messagerie du projet (D-353) | `meetings.spec.ts`, `reunions-series.spec.ts`, `studio-2.spec.ts`, `meetings-invite.spec.ts`, `us021-invitation-smtp.spec.ts` |
| UC-30 | Tenir une réunion | vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) | `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts` |
| UC-31 | Transcrire | moteur externe vérifié (Linux, serveur simulé) ; moteur local : parcours vérifié (Linux) avec travailleur factice ; moteur réel sans essai reproductible ; transcription d'un tiers importée en `.vtt`, `.srt`, `.txt` ou Word Teams `.docx` (D-355, jamais essayé sur un vrai fichier Teams) | `fin-b2-transcription-externe.spec.ts`, `providers.spec.ts`, `fin-b2-transcription-locale.spec.ts`, `us041-transcription-teams-docx.spec.ts` |
| UC-32 | Compte rendu par type | vérifié (Linux), manuel | `scr-seance-compte-rendu.spec.ts`, `meetings.spec.ts`, `studio-2.spec.ts` |
| UC-33 | Examiner les propositions | vérifié (Linux) | `scr-seance-compte-rendu.spec.ts`, `meetings.spec.ts`, `proposals.spec.ts` |
| UC-34 | Source, doublons, contradictions | vérifié (Linux) | `meetings.spec.ts` |
| UC-35 | Intégrer les éléments validés | vérifié (Linux) | `meetings.spec.ts`, `cockpit.spec.ts` |
| UC-36 | Comptes, rôles, droits | version 2 : fait, essayé sur deux Windows séparés (D-535) | Un projet partagé a un responsable et des droits par rubrique ; un projet non partagé reste à une seule personne, sans compte. Retiré de la V1 (D-312, D-313). |
| UC-37 | Historique | vérifié (Linux) | `resilience.spec.ts`, `history-amont.spec.ts` |
| UC-38 | Extensions | vérifié (Linux), code isolé compris (bac à sable réel, compte non root) ; « éditeur vérifié » réservé aux clés approuvées, empreinte approuvée à l’installation (D-378) | `fin-b2-extension-isolee.spec.ts`, `extensions.spec.ts`, `extension-origin.spec.ts` |
| UC-39 | Connecteurs | vérifié (Linux) ; Microsoft 365 contre un Microsoft simulé : connexion sans copier d’adresse, réunion Teams, dépôt et reprise OneDrive/SharePoint, tâches Planner reprises comme actions (D-358) — jamais essayé sur un vrai compte | `connectors-sources.spec.ts`, `connectors.spec.ts`, `connectors-webdav.spec.ts`, `conn-glpi.spec.ts`, `conn-m365-ecrans.spec.ts`, `d358-m365-suite.spec.ts` |
| UC-40 | Fournisseurs | vérifié (Linux) sur serveur simulé | `fin-b2-fournisseurs.spec.ts`, `providers.spec.ts`, `vault.spec.ts` |
| UC-41 | Assistants IA | vérifié (Linux) sur serveur simulé ; Claude branché (D-318), changements proposés validés un par un (D-324) ; masquage mesuré, rappel 100 % sur 387 cas (77,3 % avant), aperçu exigé avant tout envoi (D-344, `docs/qualite/MESURE_ANONYMISATION.md`) ; vérification complète sur le vrai service, à lancer avec sa clé (D-346) ; compte Claude par Claude Code du poste, compte ChatGPT ou IA du poste au choix, essayés sur service simulé et faux Claude Code (D-430) ; identifiants masqués, mots à majuscule restés en clair surlignés, dix essais d’injection, avis « élément venu de l’extérieur » au remplissage (D-378, `docs/qualite/INJECTIONS_ASSISTANT.md`) ; lecture de projets choisis par l’application Claude ou ChatGPT du même ordinateur, coupée par défaut, essayée sans ces applications (D-740 à D-743) ; propositions de changement déposées par ces applications, permises à part, acceptées une par une (D-1140 à D-1142) | `d346-verification-reelle.spec.ts`, `assistant-ia-claude.spec.ts`, `d430-brancher-assistant.spec.ts`, `assistant-ia-actions.spec.ts`, `fin-b2-fournisseurs.spec.ts`, `lecture-application-d740.spec.ts`, `d1140-propositions-application.spec.ts` |
| UC-42 | Collaboration à plusieurs postes | version 2 : fait, essayé sur deux Windows séparés (D-531 à D-548) | Équipe par dossier partagé ou petit serveur, au choix ([recette](qualite/RECETTE_EQUIPE.md)). Retiré de la V1 (D-312, D-313) : un projet s'échange par fichier (`projectfile`). |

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
| — | Vérifications : Vitest complet (4 parts) sur chaque PR, parcours d'écran Linux (8 parts) lançables d'un clic et rendus verts sur GitHub, recette manuelle Windows 11 écrite (`docs/exploitation/RECETTE_WINDOWS_11.md`) ; aucun passage programmé | D-365 |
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
| — | Restes du mode équipe nettoyés, troisième lot : essais d'écran sur `call` seul, commentaires qui citaient les fonctions retirées réécrits, neuf méthodes internes de rejeu retirées de l'API, colonnes de compte jamais lues retirées par migration (essai sur une base à l'ancien schéma) ; aucun changement visible | D-460 |
| — | Demandes chiffrées et suivies (branche `version-2`) : responsable, réponse promise et son retard, coût, charge, tableau par statut, demandes proches signalées, export PDF et Excel | D-575 |
| — | Choix selon le budget (branche `version-2`) : essais sous un budget et des jours disponibles, projets imposés ou écartés, comparaison, courbe, décision gardée comme arbitrage, export PDF et Excel | D-576 |
| — | Rapports sur tous les projets (branche `version-2`) : trois modèles, cadres à composer, filtres reliés, lignes d’origine de chaque valeur, export PDF et Excel | D-577 |
| — | Programmes et objectifs (branche `version-2`) : fiche d’un programme, enveloppe face aux budgets, objectifs mesurés dans le temps, calendrier de ses projets, export PDF et Excel | D-578 |
| — | Studio (branche `version-2`) : accueil « Créer », modèles Word, Excel et PowerPoint écrits et publiés dans Project OS, modèles de messages communs à tous les projets | D-622 à D-625 |
| — | Studio, suite (branche `version-2`) : aperçu avec la mise en page, images et logo dans PowerPoint, données par leur nom et en-tête ou pied de page dans Word | D-675 à D-678 |
| — | Studio graphique (branche `version-2`) : parcours des statuts dessiné à la souris, modèles de cartes d’idées, de procédures et de tableaux blancs repris dans les projets | D-686 à D-688 |
| — | « Modèles » (branche `version-2`) : tous les modèles créés, cherchés et rangés dans une page ; éditeurs de page, rapport, sondage et tâche ; versions précédentes ; export et import d’un modèle | D-735 à D-739 |
| — | Éditeur de modèles Word, Excel et PowerPoint (branche `version-2`) : blocs et données à glisser, vraie page, réglages ; modèle créé depuis sa méthode et publié avec elle | D-753 à D-756 |
| — | Création d’office (branche `version-2`) : une méthode crée elle-même ses documents et ses réunions attendus, au début d’une étape ou quand ils deviennent obligatoires ; date proposée à vérifier, reprise de ce qui manque | D-767 à D-769 |
| — | Achats jusqu’au paiement (branche `version-2`) : accord avant commande, articles et livraisons partielles, matériel remis, bon à payer, échéance, retenue de garantie ; contrôle à la clôture | D-773 à D-778 |
| — | Déploiement par vagues (branche `version-2`) : une ligne par site, poste ou service, une étape par colonne, blocages, courbe ; matériel reçu suivi dans la grille ; un parent dont tout est fini se propose à terminer | D-779 à D-782 ; `d780-deploiement.spec.ts` |
| — | Ajouter une rubrique à un projet en cours (branche `version-2`) : aperçu, copie ou nouvelle version de la méthode, retour en arrière | D-783 à D-785 ; `d783-ajouter-un-espace.spec.ts` |
| — | Fournisseurs communs à tous les projets (branche `version-2`) : annuaire avec téléphone et courriel, retrouvé par le nom ; marchés, montants et alertes de tous les projets, export PDF et Excel | D-786 à D-788 |
| — | Argent à recevoir et offres (branche `version-2`) : financements, versements, factures aux clients, prix d’une journée, justificatifs ; devis comparés, offre retenue avec son motif | D-795 à D-798 |
| — | Déroulés heure par heure (branche `version-2`) : étapes, points de décision, retour en arrière, heures réelles, copie, PDF et Excel ; étapes dans « Ma journée » et les rappels, déroulé préparé depuis une vague ; étape annoncée dix minutes avant, déroulé qui suit la date de sa vague | D-789, D-790, D-819, D-832, D-833 ; `d832-deroule-previent-et-suit.spec.ts` |
| — | Documents et schémas après l’audit du 29/12 (branche `version-2`) : fichier abîmé repéré, ancienne version reprise, donnée vide au choix, titres répétés à l’impression, export Visio fidèle | D-880 à D-884 ; `d880-document-abime.spec.ts` |
| — | Réserves, visites et suites (branche `version-2`) : entreprise, lieu, photos, endroit sur un plan, compte rendu de visite ; à la clôture, garanties, contrats et réserves gardés, modifiables et rappelés | D-791 à D-794 |
| — | Réunions et visites (branche `version-2`) : salle dès la planification, page à lire avant, notes enregistrées seules, voix séparées sur le poste, recherche dans ce qui s’est dit, vidéo .mp4 ; réserves notées sur le plan, qui s’agrandit, points contrôlés, lot de photos ; compte rendu en PDF, risque ou réserve proposés, séries numérotées, enregistrements réunis ; non essayé sous Windows | D-1070 à D-1078, D-1258, D-1259, D-1261, D-1405, D-1407 à D-1409 ; `d1070-reunions-visites.spec.ts` |
| — | Fichiers et courriels glissés (branche `version-2`) : rangés, joints ou repris en tâche ; non essayé sous Windows | D-930 à D-932 ; `d930-fichiers-glisses.spec.ts` |
| — | Téléphone, sans serveur (branche `version-2`) : page « Noter en visite » à remplir hors réseau, photos comprises, puis reprise après relecture ; page « Ma journée » à relire ; accueil d’un événement tenu à la porte ; essayé à la taille d’un téléphone, pas sur un vrai téléphone | D-1130, D-1131, D-1256, D-1257, D-1406 ; `d1130-telephone.spec.ts`, `d1406-accueil-telephone.spec.ts` |
| — | Exigences, preuves et formations (branche `version-2`) : fin de validité, renouvellement, contrôles ; sessions, places, inscriptions, présences, feuille à signer ; rappels, encarts, export | D-799 à D-802 |
| — | Anomalies, versions et enseignements (branche `version-2`) : anomalies et versions dans les méthodes agiles, registre commun des enseignements, relus à la création d’un projet | D-803 à D-805 |
| — | Matériel et salles partagés (branche `version-2`) : fiches communes à tous les projets, réservation à l'heure ou à la journée, conflits montrés, équipe ; plusieurs dates en une fois, réservation qui suit sa réunion, conflit rappelé | D-806 à D-808, D-820 à D-822 ; `d806-materiel-salles.spec.ts`, `d820-reservations-series.spec.ts` |
| — | Recherche des fournisseurs, salles, matériel et déroulés (branche `version-2`) : trois familles de plus dans « Rechercher ou demander », ouvertes à leur place ; rien de plus ne part vers une IA | D-830, D-831 ; `d830-trouver-communs.spec.ts` |
| — | Reprise d’un tableau Trello ou Planner entier depuis un fichier (branche `version-2`) : colonnes, statuts, étiquettes, cases, personnes, dates, commentaires ; bilan avant d’enregistrer, seconde reprise, annulation ; vrais exports non essayés | D-1530 à D-1534 |

Preuves e2e de ces fusions : `demandes-programmes-arbitrages.spec.ts`, `registre-decisions.spec.ts`,
`recherche-plein-texte.spec.ts`, `ep14-rappels-arriere-plan.spec.ts`, `planning-recalcul.spec.ts`,
`assistant-ia-claude.spec.ts`, `assistant-ia-actions.spec.ts`.

## Limites connues

- Volume visé (D-398, choix du propriétaire du 17/12) : 60 projets de 500 objets. Au-delà de ce volume, la charge
  partagée recalculée après une modification dépasse 200 ms (292 ms mesurés) : elle est recalculée en entier, projet par projet.
- **Dernier résultat des vérifications automatiques** (D-365) : badges en tête du README, ou onglet Actions de GitHub
  (« Vérifications automatiques » sur chaque PR, dont un court lot de « parcours de fumée » (P1, 21/12/2026) ; le lot complet
  « Parcours d'écran » et « Recette Windows » à la demande, aucun passage programmé par choix du propriétaire). Ces vérifications ne bloquent une fusion qu'une fois les statuts exigés dans la
  règle de protection de `main` (réglage GitHub du propriétaire, QA-N01).
- Remise d'un installateur (P2, décision du propriétaire du 21/12/2026 ; OPS-R01, D-387) : `npm run remise:github` refuse
  un commit qui n'est pas dans main, une étiquette publiée sur un autre commit et des sources des logiciels libres absentes
  en ligne ; sans passage vert des « Parcours d'écran » sur ce commit, il demande confirmation (`POS_REMISE_SANS_PARCOURS=1`
  pour passer outre). Il publie ensuite l'étiquette `v<version>`, qui lance la fabrication des deux installateurs sur
  GitHub, avec attestation d'origine (flux « Fabrication de l'installateur »). `npm run dist:win` sur le poste reste la voie
  de secours (mêmes contrôles). Procédure : `docs/exploitation/REMISE_INSTALLATEUR.md`. Flux de fabrication
  essayé le 23/12/2026 sur `main` (73502c026, passage 51236488345) : les deux installateurs sont construits, non signés, pas encore installés.
- Moteur (OPS-N03) : Electron **44.13.3** (Chromium 152.0.7977.169), version 0.10.12 en préparation. Son éditeur corrige la
  branche 44 jusqu'au **2 mars 2027** environ (date provisoire de son calendrier, relevée le 2026-12-16). Passage à
  Electron 46 (stable annoncée le 5 janvier 2027, corrigée jusqu'en juin 2027 environ) à planifier en janvier, avec la
  recette Windows. Dependabot propose chaque lundi les versions correctives et mineures des composants, en quatre demandes
  (Electron, outils, interface, autres) ; celle d'Electron est rouge par construction et sert d'alerte : il se monte
  à la main avec ses sources (D-387) ; les 5
  vulnérabilités modérées de la chaîne de construction (electron-builder 26.18.1, un avis : semver ; celui de glob n'est
  plus signalé par `npm audit` depuis le 21/12/2026 et sa ligne est retirée) attendent une
  version qui les lève : exceptions datées dans `docs/exploitation/VULNERABILITES_EXCEPTIONS.md`, contrôlées par
  `scripts/check-audit.mjs` (D-426).
- Rien n'est encore vérifié sur un service réel : fournisseurs d'IA, transcription, courriel et connecteurs passent par
  des serveurs simulés dans les essais (aucun compte réel dans les sessions de développement). Pour les IA, la
  vérification complète (D-346, bouton « Vérifier les réponses ») se lance dans l'application avec sa propre clé : elle
  seule fait passer un fournisseur à « vérifié sur un compte réel », avec sa date. Courriel, Microsoft 365 et autres
  connecteurs : pas encore de vérification équivalente. Microsoft 365 (D-358) attend l'inscription de l'application par
  la DSI : liste de ce qu'elle doit fournir dans `docs/exploitation/microsoft-365-dsi.md`.
- Composants facultatifs : OneNote (lecteur WebAssembly à construire), Access (Jackcess), LibreOffice. ODB n'en est plus
  un : Project OS le lit lui-même (D-751). Sans eux, les essais concernés sont **ignorés avec leur motif** ; `docs/DEVELOPMENT.md` dit comment
  les préparer. D-341 : l'installateur Windows embarque le lecteur OneNote, le lecteur Access et un runtime Java réduit
  (le paquet est refusé s'ils manquent) ; sans LibreOffice, Word, Excel et PowerPoint du poste font l'aperçu fidèle et
  l'export PDF (lanceur d'essai, jamais essayé avec un vrai Office) ; LibreOffice n'est plus
  livré (décision du propriétaire du 22/12/2026) mais sert s'il est installé. Rien de cela n'est encore essayé sous Windows.
- `.mpp` binaire : lecteur MPXJ livré dans l'installateur Windows (D-341, MPXJ remplaçable), jamais essayé sous
  Windows ; sans lui (paquet Linux), message clair à l'import ; l'échange de l'avancement avec MS Project passe par le XML
  de projet ou le MPX (D-337).
- Points ouverts de l'audit : signature de l'installateur, recette Windows détaillée par cas d'usage ; mise à jour de l'application (D-338) à activer (clé de publication) et à éprouver sous Windows.
- Espace protégé (D-368) : le mot de passe chiffre les données des projets, pas tous les fichiers du dossier de l'espace.
  Les anciennes versions, les modèles, les originaux des pièces jointes et des documents, le son des réunions et les fichiers importés sont
  chiffrés (D-500), ceux d'avant en arrière-plan. Restent en clair les documents en cours et les pièces jointes : l'écran conseille BitLocker. Une base en clair est refusée dans un espace
  connu comme protégé ; un poste qui n'a jamais ouvert l'espace demande l'accord, avec un avertissement.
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
- Guide utilisateur (D-380) : aligné sur la version 2, travail en équipe compris, et lu avec ses images dans l'Aide ; `docs/guide/verifier-guide.mjs`
  lancé par les vérifications GitHub. Une PR qui change un état ci-dessous lance `node docs/guide/recopier-etats.mjs`.
- Cinq parties (D-348, remplace le menu par activité de D-340) : le critère de l'audit (5 tâches trouvées en moins de 30 s)
  demande un test avec de vraies personnes, non mené ; guides et textes d'aide mis à jour (D-359 : chapitres 1 et 4
  réécrits, « rubrique » du menu du projet partout, y compris dans les méthodes fournies depuis D-362 ; captures refaites, sauf celles du chapitre 13, sans parcours) ;
  les réglages de menu de la partie locale (module `ui`) ne servent plus à l'écran.
- Points d'avancement : « Fermer » le panneau du diaporama puis « Diffuser… » très vite peut afficher « modifié
  entre-temps » au lieu d'ouvrir la fenêtre (enregistrement du diaporama lancé deux fois sur la même révision) ; relevé
  par la demande 152 (audit du 21/12/2026), pas encore corrigé.

## Mesures à la demande

Couverture des essais (EFC-14, audit du 21/12/2026) : part du code exercée par les essais unitaires, publiée par dossier
dans le résumé des passages « Vérifications automatiques » lancés par une fusion ou à la main (tâche « couverture des essais », D-667),
sans seuil pour commencer. Les essais d'intégration n'y sont pas comptés. Un `test.only` oublié fait échouer les parcours d'écran sur GitHub (`forbidOnly`).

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

Gros espace (D-621) : 60 projets de 500 éléments et un de 3 000. `node scripts/build.mjs`, puis
`MESURE_ESPACE=<dossier neuf> node scripts/run-e2e.mjs gros-espace --config tests/qualite/playwright.config.ts --trace off` :
2 min pour fabriquer l'espace la première fois, puis 4 min ; `MESURE_SEULEMENT` ne garde que quelques écrans. Un passage avant et un
après le 2026-12-26, session Linux à 4 cœurs ; à quelques dixièmes de seconde près d'un passage à l'autre :

| Écran, jusqu'à ce que plus rien ne bouge | Avant | Après |
|---|---|---|
| « Mon travail », première visite / visites suivantes | 3,9 s / 2,9 s | 2,6 s / 2,0 s |
| « Mon travail » ouvert, après une écriture dans un projet de 500 éléments / dans celui de 3 000 | 3,3 s / 1,4 s | 0,5 s / 0,7 s |
| Journal, première visite / visites suivantes | 2,0 s / 1,0 s | 1,2 s / 0,4 s |
| Portefeuille, Dépendances (4 400 liens) ; plus long blocage de l'écran | 2,5 s ; 1,8 s | 0,5 s ; 0,1 s |
| Registre des décisions, première visite / visites suivantes | 1,3 s / 0,6 s | 1,4 s / 0,4 s |

Sans correction : lancement 2 s environ, « Toutes les tâches » 1,2 à 1,5 s, ouverture du projet de 3 000 éléments 0,4 s, recherche 0,6 s, autres
écrans une seconde environ, ou moins.

Seuils (D-1123) : ce passage échoue si un écran dépasse le sien deux fois de suite (`tests/qualite/seuils-vitesse.ts`) et nomme les écrans trop
lents. À la demande seulement. `MESURE_TOLERANCE=2` double les seuils pour un ordinateur plus lent. Le 2026-12-29, tous les écrans tiennent leur seuil.

Lectures de la base (D-665, D-666), même espace, un passage avant et un après le 2026-12-27 :

| Écran, jusqu'à ce que plus rien ne bouge | Avant | Après |
|---|---|---|
| Lancement, jusqu'à l'espace rouvert | 2,4 s | 2,0 s |
| « Mon travail » / « Toutes les tâches », première visite | 1,3 s / 1,1 s | 1,1 s / 0,8 s |
| Projets / Journal, première visite | 0,8 s / 1,0 s | 0,5 s / 0,7 s |
| Projet de 3 000 éléments : ouverture / Registre des décisions | 0,6 s / 1,7 s | 0,3 s / 1,0 s |
| Vue d'ensemble ouverte, après une écriture | 0,4 s | 0,2 s |

Mémoire, même espace, avant D-665 : aucune fuite sur huit tours de tous les écrans ; 1,1 Go environ pour tous les processus, dont 300 à 390 Mo
pour la partie locale et 340 à 520 Mo pour l'écran. Au repos, 2 % d'un cœur au plus par processus. D-665 ajoute quelques dizaines de Mo au plus. Non mesuré sous Windows.

Rouvrir un petit espace par la partie locale (D-668, médiane de 11 ouvertures, trois passages avant et trois après) : 94 ms, puis 41 ms.

Audit de vitesse du 29/12/2026 (D-895 à D-897), sous Linux, avant puis après : export du Journal de 110 000 éléments, 97 s puis 6 s, sans bloquer
l'application ; 40 écritures à la suite avec « Mon travail » ouvert sur 54 000 éléments, 27 s puis 7 s ; « Temps » d'un projet de 1 500 tâches, 5,2 s
puis 1 s au plus. « Mon travail » relit toujours tous les projets à chaque visite : 4 à 5 s sur cet espace. Non mesuré sous Windows.
Coupure de courant (D-1033, `npm run essai:coupure`), sous Linux, le 29/12/2026 : dix coupures de suite, 128 tâches, 109 pièces jointes, 123 documents et
dix commentaires en cours confirmés, aucune perte. Avec les écritures non forcées sur le disque, le même essai échoue à chaque tour. Non joué sous Windows.
Coupure pendant ou juste après une restauration (D-1281, D-1282), sous Linux, le 30/12/2026 : 31 coupures, aucune restauration annoncée puis perdue, aucun
reste après la suivante. Non joué sous Windows.
« Déploiement » de 2 000 lignes en 40 vagues (D-898) : ouverture de 11 à 14 s ramenée à 1,5 s au plus, une ligne cochée de 2,5 s à 0,2 s au plus.
Suite du même audit (D-1120 à D-1122), espace de 110 000 éléments, avant puis après : plus long moment où l'application ne répond pas pendant une
sauvegarde, 4,7 s puis 0,7 s ; pendant le contrôle du Journal, 1,9 s puis 0,4 s ; RAID d'un projet de 10 000 éléments, 3,3 s puis 0,8 s.
