# Décisions encore ouvertes au propriétaire

Une réponse par ligne suffit ; ORCH applique. **Ordre du jour du 2026-11-18** : `docs/revue/ORDRE_DU_JOUR_PROPRIETAIRE_2026-11-18.md` (points encore ouverts, choix d’ORCH à confirmer, points sans objet avec leur preuve). État relu sur la tête e827d538 (2026-11-13). **Mise à jour du 2026-11-17 (D-247)** : sections ajoutées en fin de document jusqu’à D-246, puis D-250 (deux questions de rang (b) sur la sauvegarde programmée, répondues par D-251) ; les recettes Windows hébergées y sont dépouillées ; plus aucune recette n’est demandée. « Recommandation » = celle écrite dans la source, jamais celle de ce document ; quand la source n’en écrit pas, la ligne dit « aucune écrite ».

## (a) À trancher avant la diffusion

> Aussi à trancher avant la diffusion : **migration des secrets** (ligne 4 de la partie « Ajoutés par l’audit avant diffusion », en fin de document).

1. **Nom définitif du produit et signature de l’installateur** (« Project OS » est un nom provisoire de test) — UC-01, UC-22 — options : certificat du commerce, service de signature, signature interne de la DSI — recommandation : aucune écrite — source : `docs/DECISIONS.md` D-28 ; `docs/coordination/REGISTRE_DECISIONS.md` R-24 ; `docs/OPEN_QUESTIONS.md` (« Nom définitif, signature »). Le propriétaire a déjà décidé : aucun achat de certificat, diffusion de test restreinte sans signature (7A).
2. **Marques et éditions des méthodes prêtes à l’emploi** (PRINCE2®, ITIL®, PMBOK®, AgilePM®, SAFe®) — UC-04, UC-13, UC-19, UC-23 — options : (a) relecture du point n° 20 par un conseil juridique ; (b) livrer sous le nom de pratique, sans marque ; (c) livrer en l’état, risque accepté et écrit — recommandation : (a) avant toute diffusion hors du propriétaire ; (b) en repli sans risque — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q2 ; `docs/juridique/POINTS_A_VALIDER_LICENCE.md` n° 20.
3. **Numéro de version** (0.9.0 dans `package.json`, aucune étiquette git) — UC-01 — options : (a) 0.10.0 ; (b) 1.0.0 après l’essai Windows ; (c) 0.9.1 — recommandation : (a) maintenant ; (b) après la recette humaine sous Windows et celle d’une personne non informaticienne — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q7.
4. **Mises à jour de dépendances** (Electron 44.10.2 vers 44.11.1, React 19.3.0 vers 19.3.1, Vite 8.3.5 vers 8.3.8 ; 9 alertes, toutes dans l’outil de construction) — UC-01 — options : (a) un lot de mises à jour avec essai Windows ; (b) attendre `electron-builder` 27 ; (c) ne rien faire — recommandation : (a) avant la diffusion, sur Windows 11 — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q6 ; `docs/studio/AUDIT_DEPENDANCES_SM34.md`.
5. **Preuve du format ODB sur Linux** — UC-06, UC-23 — **règle répondue (D-267 (4))** : preuve écartée hors du profil Debian 13, comme pour Access ; la case `formats:odb:import` est « non éprouvée sur ce poste ». **Restent P1 (prouver avant la diffusion) et P2 (lecteur Windows), ouvertes** — source : `docs/chantiers/bilans-2026-12-05/ODB.md` § 4 ; `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q10 ; `docs/formats/ODB.md`.
   - **P1 — répondue (D-284) : (a), preuve en session cloud.** *Question d'origine :* **Prouver l'import `.odb` avant la diffusion ?** Exemple : Sophie, sous Debian 13, importe « suivi-alpha.odb » ; rien dans le dépôt ne prouve que cela marche encore, la dernière preuve date du 13 octobre 2026 (environnement disparu). Options : **(a) recommandé** : prouver une fois dans une session cloud en autorisant la seule adresse `snapshot.debian.org`, pour fabriquer un Debian 13 figé à une date (rien à fournir, refaisable à l'identique ; limite : pas un vrai bureau, noyau différent) ; (b) prouver sur votre poste ou une machine virtuelle Debian 13 (plus fidèle, vraies polices ; environ 1 à 2 h de votre temps [H]) ; (c) ne pas prouver : « non éprouvée » dans la matrice et à l'écran.
   - **P2 — répondue (D-284) : (a), pas de lecteur `.odb` sous Windows.** *Question d'origine :* **Un lecteur `.odb` sous Windows ?** Exemple : Sophie, sur son PC Windows, choisit « suivi-alpha.odb ». Options : **(a) recommandé** : non ; l'écran dit d'ouvrir la base dans LibreOffice Base, de copier la table dans Calc, de l'enregistrer en XLSX ou CSV, puis de l'importer (déjà affiché, sans nouvelle surface de sécurité) ; (b) étudier un lecteur sans LibreOffice en WebAssembly (HSQLDB 1.8 et Firebird `.fbk` à relire nous-mêmes ; coût et risque élevés, aucune bibliothèque permissive identifiée [H]) ; (c) étudier LibreOffice sous Windows avec un confinement Windows (gros chantier de sécurité, recettes facturables).
6. **Condition de la recette humaine (12B)** — UC-01 — la recette humaine vient après la qualification de l’installateur ; la lecture proposée (recette hébergée verte sur la révision à recetter) est à confirmer. Options (état au 2026-10-17) : recetter `644fd500`, qui remplit la condition mais précède des changements de code ; ou attendre une recette hébergée verte sur `2a2dde1c` ou plus récent, ce qui suppose de régulariser la facturation du compte GitHub. La source ne chiffre aucune option — recommandation : aucune écrite — source : `docs/VERIFICATION_WINDOWS.md` §2, « Point ouvert — condition de 12B ». Cet état date du 2026-10-17 : à revérifier avant de répondre.
7. **Essai par une personne non informaticienne** (Studio) — UC-13 — options : (a) une séance de 45 minutes avec `docs/guide/studio/README.md` ; (b) la reporter après la livraison — recommandation : (a) avant la diffusion, seule preuve d’ergonomie du Studio — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q9 ; `docs/studio/ESSAI_WINDOWS_PROPRIETAIRE.md` §4.
8. **Visibilité d’office des méthodes de référence au format 2** (AgilePM, SAFe, versions 2.0.0 des six autres) — UC-04, UC-13 — options : (a) les montrer d’office ; (b) les laisser derrière « Plus d’options » jusqu’à une relecture humaine des contenus ; (c) ne rien changer — recommandation : (b) tant que personne n’a relu, (a) ensuite — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q5 (ARB-R-11).

## (b) Peut attendre

1. **[Répondu le 2026-11-18, D-253 : thème sombre validé — option (a), chantier UI-SOMBRE]** **Thème sombre** (le plan suppose un thème sombre, l’application n’a qu’un thème clair) — tous les écrans — options : (a) créer un thème sombre dans un lot à part ; (b) retirer l’exigence du plan et le dire dans les notes de version ; (c) garder le thème clair sans rien promettre — recommandation : (b) tant qu’aucune personne n’en a besoin — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q1.
2. **Question rendue obligatoire par une règle de la méthode : bloquer le passage d’étape ?** — UC-10, UC-13 — options : (a) ne jamais bloquer (état actuel) ; (b) bloquer tant que la question est vide, avec une exception justifiée possible comme pour un document ; (c) la montrer comme prérequis « à vérifier » sans bloquer — recommandation : (c) — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q3.
3. **Empreinte d’un modèle de document avec plusieurs versions publiées** — UC-23, UC-24, UC-25 — options : (a) celle de la version du projet ; (b) la plus récente publiée — recommandation : (a) — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q4-1.
4. **Réunion tenue dans une autre étape : compte-t-elle, comme un document ?** — UC-29, UC-30 — options : (a) oui (état actuel) ; (b) non — recommandation : (a) — source : Q4-2.
5. **Retirer un point détache ses réunions et ses documents sans le dire** — UC-25, UC-29, UC-30 — options : (a) le dire avant, avec confirmation ; (b) refuser tant qu’il en a — recommandation : (a) — source : Q4-3.
6. **Filiation déclarée par un fichier de méthode importé** — UC-13 — options : (a) confirmer à l’import ; (b) garder — recommandation : (b), puis (a) si l’import depuis un autre espace devient courant — source : Q4-4.
7. **Retirer une option ou changer le type d’une question lue par une règle** (aujourd’hui non refusé : la règle devient sans effet, avec avertissement) — UC-10, UC-13 — options : (a) refuser, comme pour retirer la question ; (b) garder l’avertissement — recommandation : (a) — source : Q4-5.
8. **Point rattaché à un document mais non appliqué : jamais contrôlé alors que l’écran dit « demandé pour … »** — UC-13, UC-23 — options : (a) changer le texte de l’écran ; (b) contrôler quand même — recommandation : (a) — source : Q4-6.
9. **SAFe : seule la coordination de base est portée, pas le niveau programme** — UC-13, UC-19 — options : (a) garder ; (b) lancer l’étude programme de SM-37 — recommandation : (a) ; (b) est un lot à part — source : Q4-7 ; `docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md`.
10. **Document pour la fin du projet : mène à l’onglet des étapes sans repère sur l’élément** — UC-13, UC-23 — options : (a) ouvrir « Champs du projet » ou la clôture ; (b) garder — recommandation : (a), lot de code étroit — source : Q4-8.
11. **Modèle « abîmé » en équipe, non reproduit** (un poste qui n’a pas reçu le fichier d’un modèle verrait la publication refusée) — UC-24, UC-25, UC-42 — options : (a) reproduire avant de décider ; (b) distinguer « absent » de « abîmé » — recommandation : (a), sur deux postes réels — source : Q4-9.
12. **`projects.migrate` et `revertMigration` sans la garde de prêt** — UC-14, UC-42 — options : (a) ajouter la garde ; (b) garder la limite — recommandation : (a) — source : Q4-10.
13. **Validation des 16 modèles de communications standard** (état BROUILLON) — UC-23, UC-24 — options : aucune écrite — recommandation : aucune écrite — source : `docs/STATUS.md` UC-23 et UC-24 ; `docs/chantiers/COM-1b-communications-suite.md`.
14. **Validation de la méthode de pilotage d’exemple** — UC-19 — options : aucune écrite — recommandation : aucune écrite — source : `docs/STATUS.md` UC-19 (« méthode de pilotage d’exemple non validée (décision humaine) »).
15. **Pack de méthode SCR-P** (réserve, remarque, catégories d’acteur du pack DSI, dérogation) — UC-32 — options : aucune écrite ; il reste en brouillon non validé — recommandation : aucune écrite — source : `docs/DECISIONS.md` D-36.
16. **Règle de lecture de la condition « éléments liés »** (objets supprimés ignorés ; tous les autres comptés, même non lisibles par le compte) — UC-10 — option écrite : la règle retenue, « à confirmer par le propriétaire » — recommandation : aucune écrite — source : `docs/chantiers/SCR-A1-condition-objets-lies.md` (journal du 2026-10-25). Les droits de modification (D-37) sont déjà tranchés.
17. **Écarts « donnée de référence modifiée » d’une présentation** — UC-28 — options : créer un type de contrat neuf dans `src/core/contracts/api/documents.ts`, ou garder la limite dite à l’écran — recommandation : aucune écrite — source : `docs/chantiers/FIN-D-FORMATS.md`, Demande 1 (non lancée).
18. **Choix d’ORCH du 2026-10-27, à confirmer ou renverser** (ils avancent sans réponse) — UC-36, UC-41, UC-42, UC-38 — options : confirmer ou renverser, ligne par ligne — recommandation : celle d’ORCH, écrite dans chaque décision :
    - code par défaut en équipe : O3 (`team = 1` seul déclencheur), O6 (la capacité « Modifier ou désactiver un compte » suffit pour retirer l’exigence), O7 (une ancienne case décochée est lue comme « absent ») — `docs/DECISIONS.md` D-52. Les réponses O1, O2, O4 et O5 du même texte sont déjà celles du propriétaire ;
    - invitation et clé de récupération D-A à D-G (invitation de 72 h par défaut, clé par poste, etc.) — D-53 ; `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` §6 ;
    - conflits à deux postes (« le point gagne en le disant ») — D-48. La v1 simplifiée des assistants, autre point de D-48, est déjà confirmée par vous (« Oui, v1 simplifiée », D-49) ;
    - documents entre postes (DOC-1, version concurrente refusée avec reprise, message « ce poste doit être mis à jour ») — D-51.
19. **Q-AP-9 (non posée, ne bloque rien)** : après le retrait du droit d’une personne, l’assistant continue-t-il pour les autres, avec le conseil de changer la clé chez le fournisseur ? — UC-41 — options : 1 continue avec le conseil ; 2 continue sans le conseil — recommandation : 1 (oui) — source : `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` §4.4 ; `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` Q4. À poser avec Q3 seulement si T19 démarre (T19 : non engagée, hors chemin critique).

## (c) En pause par votre décision du 2026-11-12

À ne pas lire comme des décisions à prendre : vous avez écrit « non on reste sur le périmètre qui n’était pas en pause » (`docs/DECISIONS.md` D-214).

- **Grille complète des droits**, dont la visibilité par vue ou par champ — UC-08, UC-14, UC-15, UC-18, UC-36 — source : D-214 ; `docs/STATUS.md` UC-36.
- **Équipe complète** (SD : documents, versions, imports, packs synchronisés, coédition, verrou, borne en équipe) — UC-25, UC-26, UC-27, UC-42 — source : D-214 ; Q8.
- **Connecteurs par familles** (CF), dont le périmètre du catalogue initial (R-26) — UC-39 — source : D-214, D-216 ; `docs/STATUS.md` UC-39.
- **Clôture des sessions de domaine SD, CF, PIL, SEC, SAV** (question pour ORCH) : (a) les clore, leur travail non terminé passant à COORD ; (b) les relancer plus tard ; (c) les laisser en pause avec leur ligne — recommandation : (c) tant que le propriétaire n’a pas décidé de la suite de l’équipe, de la synchronisation et des connecteurs — source : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` Q8.

## (d) Ce que vous seul pouvez faire, ou sur votre matériel

Aucune option à choisir ici : ces points demandent votre poste, vos comptes ou votre accord.

- **Recette humaine sous Windows 11, compte standard (12B)**, tous les UC : parcours H1 à H13 et ajouts de `docs/VERIFICATION_WINDOWS.md` ; installateur non signé (SmartScreen) ; désinstallation et traces restantes. Essai du Studio : `docs/studio/ESSAI_WINDOWS_PROPRIETAIRE.md` (environ 1 h 30).
- ~~**Facturation du compte GitHub** à régulariser avant toute nouvelle recette hébergée~~ — **réglé de fait** (mise à jour du 2026-11-17) : sept recettes hébergées ont tourné du 2026-11-14 au 2026-11-17 (runs 12 à 18, D-225 à D-246), chacune lancée avec votre accord.
- **Applications réelles** : Word, Excel, PowerPoint, Calc, Visio ; Outlook et Teams ; dialogues natifs de Windows ; LibreOffice sous Windows ; lecteur OneNote sous Windows ; Access sous Windows vu par une personne.
- **Audio** : vrai micro (H6) ; moteur de transcription local réel, mesuré en français sur un poste de 8 Go sans AVX-512, puis choix du modèle (H7.10, REV-RE-3, R-34, M-8) ; transcription externe avec un vrai compte ; notification de bureau réelle.
- **Comptes réels** : fournisseurs d’IA, Ollama, WebDAV ou Nextcloud, CalDAV, IMAP et SMTP, Redmine, GitLab, OpenProject, Azure DevOps Server ; trousseau DPAPI sur compte standard.
- **Exports réels d’outils** (Jira, Project, Smartsheet, Asana, monday.com, Azure DevOps Server) pour confirmer les noms de colonnes : vous ne fournissez pas d’export, la recette vous revient ensuite (D-40).
- **Deux PC réels** : synchronisation, invitation, partage de projet, désactivation d’un compte, dossier de récupération (CH-V).
- **Mesure de performance du Portefeuille** sous Windows ; **machine Debian 13** seulement si P1 (b) est retenue ((a).5).
- **Signature et licences** : éventuel achat de certificat, licences Office et Windows, avis juridique sur les marques (Q2) et sur la coédition Office (T13, T13s).

## Déjà tranchées : ne pas redemander

D-31, D-32, D-33, D-44 ; D-37 (droits de la condition « éléments liés ») ; D-42 ; D-191 (confirmation en bloc du 2026-11-10, dont les questions du 2026-10-16 de `docs/OPEN_QUESTIONS.md` : extensions sous Windows (D-55 : extensions à code bloquées, lot W5 différé), durabilité du point, délai de 30 s, sortie d’équipe, WebDAV et CalDAV, point de montage et le reste gardés en l’état ; champ `warnings`, OneNote illisible, refus Windows tracé, anciens verrous retirés, signalement à Electron) ; D-SD-5 (aucune borne de taille en usage individuel) ; R-06 et Q-STU-3 (échelles et seuils d’exemple, marqués exemple) ; option « copie » pour l’association d’un modèle (2026-10-11) ; E-5 (lien ressource-compte : hypothèse réversible).

## Ajoutés par l’audit avant diffusion (AUD-1 à AUD-8, 2026-11-13)

Chaque ligne est prouvée dans la fiche du lot ; rien n’a été changé dans le produit à leur sujet.

1. **Retirer une étape qui porte des documents ou des réunions attendus** — UC-09, UC-12 — aujourd’hui : l’écran prévient avant le retrait, puis les éléments restent sans étape et bloquent la publication — options : (a) les retirer avec l’étape ; (b) les rattacher à l’étape de clôture ; (c) garder le blocage actuel — recommandation : aucune écrite — source : `docs/chantiers/AUD-1-STUDIO.md`, Demande D4. **Peut attendre** (le blocage actuel ne perd rien).
2. **Code d’un projet : « AL » et « al » (ou « É1 » et « é1 ») acceptés ensemble** — UC-05 — options : (a) comparer les codes sans casse ni accents, comme les étiquettes (des codes existants peuvent déjà se ressembler) ; (b) garder la règle actuelle — recommandation : aucune écrite — source : `docs/chantiers/AUD-2-PROJETS.md`, Demande 1. **Peut attendre.**
3. **Pièce jointe : le serveur accepte un chemin de fichier quelconque du poste** (le chemin vient normalement du sélecteur de fichiers) — UC-16 — options : (a) contrôle de provenance commun à toutes les pièces jointes ; (b) garder (application locale, mêmes droits que la personne) — recommandation : aucune écrite — source : `docs/chantiers/AUD-2-PROJETS.md`, Demande 5. **Peut attendre.**
4. **Migration des secrets : quelle valeur l’emporte, celle du coffre ou celle de l’ancien fichier de secrets** — UC-03, UC-40 — constat : une clé de sauvegarde automatique déjà gardée dans le coffre peut être remplacée, et les copies faites depuis deviennent illisibles ; un essai des connecteurs attend aujourd’hui « la clé A remplace B » — options : (a) le coffre l’emporte (jamais d’écrasement) ; (b) l’ancien fichier l’emporte (règle actuelle) — recommandation : aucune écrite — source : `docs/chantiers/AUD-5-PLATEFORME.md`, D-3. **À trancher avant la diffusion** (perte d’accès possible à des copies). **TRANCHÉ par le propriétaire le 2026-11-13 : le coffre l’emporte (option a), jamais d’écrasement — appliqué, D-223.**
5. **Ouverture d’un espace qui échoue** : l’espace ouvert est fermé avant de savoir si l’ouverture réussit, et l’application ne le rouvre pas au lancement suivant — UC-02 — options : (a) garder l’espace courant ouvert tant que le nouveau n’est pas ouvert ; (b) garder le comportement actuel — recommandation : aucune écrite — source : `docs/chantiers/AUD-5-PLATEFORME.md`, D-8. **Peut attendre.**
6. **Trace des assistants** : le titre, l’échéance et le responsable écrits par le modèle sont gardés dans la trace d’exécution — UC-41 — options : (a) ne garder que des comptes et des codes ; (b) garder (utile pour comprendre une proposition) — recommandation : aucune écrite — source : `docs/chantiers/AUD-5-PLATEFORME.md`, D-11. **Peut attendre** (confidentialité).
7. **Modèles d’interface d’équipe publiés deux fois sous le même nom** ; aucun écran pour retirer un modèle publié — UC-08 — options : (a) refuser le doublon de nom à la publication ; (b) offrir « Retirer » (fonction neuve) ; (c) garder — recommandation : aucune écrite — source : `docs/chantiers/AUD-8-INTERFACE.md`, D-8. **Peut attendre.**
8. **Textes des méthodes fournies (figées) avec « (s) »** (contrôles de la méthode « par étapes ») — UC-04 — options : (a) publier une version corrigée des méthodes fournies ; (b) garder les méthodes figées telles quelles — recommandation : aucune écrite — source : `docs/chantiers/AUD-2-PROJETS.md`, Demande 3. **Peut attendre.**
9. **Colonnes d’un tableau de même nom à la casse ou aux accents près** (« Doublon » et « doublon ») — UC-16 — la règle ratifiée permet les doublons exacts de noms de colonnes ; les étiquettes, elles, refusent les quasi-doublons — options : (a) refuser les noms de colonnes égaux à la casse et aux accents près ; (b) garder (doublons permis) — recommandation : aucune écrite — source : `docs/chantiers/V2-2-PROJETS.md`, Demande 1 (et `AUD-2-PROJETS.md`, Demande 4). **Peut attendre.**
10. **Choix d’ORCH à confirmer ou renverser : garde de fermeture de la fenêtre** — UC-08 — une saisie non enregistrée d’une fiche, de l’assistant de nouveau projet ou de « Personnaliser le menu » déclenche maintenant « Quitter sans enregistrer ? » à la fermeture de la fenêtre (avant : seulement le brouillon du Studio) ; ORCH l’a traité comme un défaut (saisie perdue) — options : confirmer ; renverser (revenir à la seule garde du Studio) — recommandation d’ORCH : confirmer — source : `docs/chantiers/AUD-8-INTERFACE.md`, D-9 ; `docs/chantiers/V2-6-INTERFACE.md`, élément 5 ; D-219.

## Ajoutés par la vague 3 de l’audit (W3-1 à W3-6, 2026-11-13, D-221)

Les lignes 1 à 7 sont prouvées dans la fiche du lot et rien n’a été changé dans le produit à leur sujet ; les lignes 8 et 9 sont des choix d’ORCH **déjà appliqués**, à confirmer ou renverser.

1. **Dossier des documents absent : rien ne prévient à l’ouverture de l’espace** (la personne l’apprend à la première écriture d’un document ou en ouvrant la page « Dossier des documents » ; le message de cette page est vrai et rien n’est écrit ailleurs) — UC-02, UC-27 — options : (a) un bandeau à l’ouverture de l’espace (fonction neuve) ; (b) garder — recommandation : aucune écrite — source : `docs/chantiers/W3-4-RESILIENCE.md`, D-2.
2. **Identifiants techniques en bas du détail d’un événement du Journal** (« Identifiant de l’élément : … · Événement … ») — UC-37 — options : (a) les replier sous « Détails techniques » ; (b) les garder (corrélation pour l’assistance) — recommandation : aucune écrite — source : W3-4, D-3.
3. **Projet passé à une nouvelle version : la fiche propose aussi « Examiner la migration vers 1.0.0 »** (retour par une migration ordinaire) à côté de « Annuler la migration » — UC-14 — options : (a) garder les deux chemins ; (b) ne proposer que l’annulation tant qu’elle est possible — recommandation : aucune écrite — source : `docs/chantiers/W3-2-METHODE-PERSONNALISEE.md`, D4.
4. **Sortie d’un poste puis nouvelle jonction dans un dossier neuf : le code du compte, déjà posé sur ce poste, est redemandé** (pas de nouveau code) — UC-42 — options : (a) garder (cohérent avec le code posé par la première jonction) ; (b) proposer d’en poser un nouveau — recommandation : aucune écrite — source : `docs/chantiers/W3-5-EQUIPE-DEUX-POSTES.md`, W3-5-E.
5. **[Répondu le 2026-11-18, D-253 : « À faire cette semaine » validé — chantier MT-SEMAINE]** **« Mon travail » n’a, pour les échéances, que l’encart « En retard »** : une action due aujourd’hui n’y figure pas (les réunions de la semaine, les décisions et les propositions y sont) — UC-15 — options : (a) garder ; (b) ajouter « À faire aujourd’hui » — recommandation : aucune écrite — source : `docs/chantiers/W3-1-PARCOURS-SANS-IA.md`, observations.
6. **Journal : la colonne « Action » des événements de réunion dit seulement « Réunion »** (le détail donne le résumé) — UC-37 — options : (a) un libellé par action ; (b) garder — recommandation : aucune écrite — source : `docs/chantiers/W3-3-REUNION-ASSISTEE.md`, observation.
7. **Pour la reprise de la grille des droits (en pause)** : le refus d’écriture d’un compte en lecture cite le nom de la méthode (« (items.create) ») ; « Mes permissions » et « Membres et rôles » écrivent « accordée(s) » ; le texte d’une capacité dit « dérogation tracée » ; « + Action » est proposé à un compte en lecture, le refus vient après la saisie — UC-36 — options : à traiter avec la reprise de la grille — recommandation : aucune écrite — source : W3-5-A, W3-5-B, W3-5-C ; W3-1, observations.
8. **Choix d’ORCH à confirmer ou renverser : libellés des liens au Journal** (déjà appliqué) — UC-37 — « lien » (lien simple et genre de module inconnu) et « dépendance » sont les libellés de W3-4 (fiche W3-4, défaut W3-1) ; « issu de la réunion » et « décision prise en réunion » ceux de W3-3 ; à la résolution du conflit, ORCH a gardé les quatre, donc « lien » (W3-4) plutôt que « lien simple » (proposé par W3-3, non codé) — options : confirmer, ou donner les libellés — recommandation : celle d’ORCH — source : `docs/DECISIONS.md` D-221.
9. **Choix d’ORCH à confirmer ou renverser : points classés « sans décision métier » et confiés à la vague 4** (déjà décidé, D-222) — UC-14, UC-06, UC-38 — bandeau « Migration impossible en l’état : » affiché comme une information et non comme une erreur quand des éléments restent à trancher (W3-2, D2, qui demandait « décision de mot et de gravité ») ; refus « octets nuls » et « archive ZIP attendue » reformulés en mots simples et refus annoncé comme alerte (W3-6, observations 1 à 3, « à arbitrer par une personne ») — options : confirmer, ou garder l’état d’avant — recommandation : celle d’ORCH — source : `docs/DECISIONS.md` D-222.

## Ajoutés par la vague 4 de l’audit (W4-1 à W4-7, W5-1, 2026-11-14, D-224)

Les lignes 1, 3 et 4 sont prouvées dans la fiche du lot ; la ligne 2 est un choix déjà appliqué, à confirmer ou renverser.

1. **Autres états du bandeau du coffre** (« Coffre applicatif verrouillé », « Risque « sans coffre chiffré » accepté », « Fichier du coffre introuvable ») : ils emploient encore « applicatif », « secrets du poste », « risque … tracé » ; seul l’état « aucun coffre » a été réécrit pour une personne non informaticienne. Les réécrire touche aussi le panneau du coffre et le libellé de l’événement du Journal — UC-03, UC-37 — options : (a) les réécrire comme l’état « aucun coffre » ; (b) garder — recommandation : aucune écrite — source : `docs/chantiers/W4-3-FENETRES-FOCUS.md`, D-W4-3-1.
2. **Choix proposé par W5-1 et appliqué par ORCH, à confirmer ou renverser : « Voir mes projets clôturés ou archivés » ouvre « Projets » sur « Tous »** (déjà appliqué) — UC-04, UC-15 — « Tous » montre clôturés et archivés d’un coup ; « Clôturés » ou « Archivés » en cacherait un — options : confirmer, ou choisir un autre filtre — recommandation : celle d’ORCH — source : `docs/chantiers/W5-1-GARDES-NAVIGATION.md`, W5-1-D1 ; `docs/DECISIONS.md` D-224.
3. **Textes des listes vides et des refus d’import** proposés par la session W4-6 (« Aucun projet actif pour l’instant… », refus d’un fichier qui contient des octets nuls, d’un fichier d’extension illisible) : déjà appliqués, reformulables — UC-06, UC-15, UC-38 — options : garder ou reformuler — recommandation : aucune écrite — source : `docs/chantiers/W4-6-MOTS-REFUS.md`, Demande 1.
4. **Échap sur l’assistant « Rejoindre une équipe »** : l’assistant n’a rien à replier ; qu’Échap le referme serait une fonction neuve — UC-42 — options : (a) l’ajouter ; (b) garder — recommandation : aucune écrite — source : `docs/chantiers/W4-2-EQUIPE.md`, limites (equipe-7).

## Ajoutés par la recette Windows unique (run 43643654092, 2026-11-14, D-226)

La recette autorisée une fois (D-225) a été jouée ; ses défauts sont corrigés sous Linux mais **rien n’a été rejoué sous Windows**. Ces points vous reviennent ; aucun n’a été appliqué à votre place.

1. **[Répondu le 2026-11-15, D-229 : « fait une seconde recette ciblé sur ceux qui ne fonctionnait pas une fois que tout est corrigé » — option (a), une exécution autorisée, lancée après la vérification complète de D-229 : parcours e2e sur les sources et sur l’application installée, fichiers unitaires en échec au run 43643654092 et ceux touchés par les correctifs, témoins des composants]** **Seconde recette Windows facturable** (minutes GitHub Actions du compte ; une minute Windows compte double) — UC-01, UC-42 et la qualification Windows — options : (a) **ciblée** : parcours e2e complets sur les sources et sur l’application installée, plus les seuls fichiers unitaires concernés par la recette (liste `vitest_files` de la demande), estimé à environ 200 minutes d’ouvrier Windows ; (b) **complète** : la même chose plus toute la suite unitaire (15 826 essais) répartie sur plusieurs tâches, estimé à environ 600 minutes d’ouvrier Windows ; (c) pas maintenant — recommandation : (a), qui éprouve d’abord les correctifs de D-226 — source : `docs/DECISIONS.md` D-226, `docs/VERIFICATION_WINDOWS.md` §2.
2. **[Répondu le 2026-11-15, D-227 : « si c’est une fonctionnalité disponible dans l’outil il faut bien la tester » — installé sur l’ouvrier, tranche `D227-RECETTE-COMPOSANTS`]** **LibreOffice sur l’ouvrier Windows** — UC-23, UC-26 — 28 essais unitaires du groupe « (f) LibreOffice réel » exigent LibreOffice et échouent exprès sans lui (« il ne se saute pas ») ; options : (a) installer dans le flux un MSI officiel épinglé par son empreinte (environ 5 minutes de plus par tâche) ; (b) ne pas l’installer et retirer ce fichier des recettes ciblées — recommandation : (b) pour une recette ciblée, (a) pour une recette complète.
3. **[Répondu le 2026-11-15, D-227 (même réponse) : préparé pour la recette, l’activation sous Windows (W3d) reste après une recette verte ; lecture d’ORCH à corriger si besoin]** **Composant OneNote (module WebAssembly) sur l’ouvrier Windows** — UC-23 — 10 essais exigent `build/one/win32-x64`, que le flux ne prépare pas ; options : (a) le préparer (chaîne Rust épinglée, 12 à 30 minutes) ; (b) le laisser hors des recettes ciblées — recommandation : (b) tant que la lecture OneNote sous Windows n’est pas une priorité de la diffusion.
4. **[Ratifié par le propriétaire le 2026-11-15, D-227]** **Risque résiduel de la lecture d’un fichier du projet reçu sous Windows** (déjà écrit dans le code, à ratifier) — UC-42 — un fichier échangé, entre le relevé et l’ouverture, contre un lien vers un fichier de même taille et de même date passe le recoupement ; le fermer demanderait le numéro de nœud, instable sur FAT32 et exFAT ; options : (a) ratifier ; (b) exiger le numéro de nœud là où le volume le rend stable — recommandation : (a).
5. **[Répondu le 2026-11-15, D-227 : « Corriger » — tranche `D227-LISTE-SURE` lancée]** **Liste du dossier partagé** (préexistant, non corrigé) — UC-42 — `projectfile/list.ts` relève les fichiers puis lit leurs en-têtes sans recoupement : sous Windows, un fichier échangé dans l’intervalle contre un lien montrerait dans la liste l’en-tête de la cible (l’aperçu, lui, refuse) ; options : (a) une tranche dédiée qui reprend l’ouverture sûre de `read.ts` ; (b) garder — recommandation : (a).
6. **Pour information : passage en équipe sur un poste Windows** — UC-36 — sur un poste à coffre (tout poste Windows), l’écran ne propose pas « Passer sans code » (D-50) : la personne pose un code, puis peut retirer l’exigence dans les réglages. Les parcours d’essai qui changent de compte sans code passent par le chemin équivalent du produit (passage en équipe puis retrait tracé de l’exigence) et le disent dans leur rapport ; le parcours W3-1 « tout à l’écran » n’est donc pas prouvé à l’écran sur ce point sous Windows. Rien à décider, sauf si ce comportement n’est pas celui voulu.
7. **[Répondu le 2026-11-15, D-229 : « corrige les points 7 et 8 comme tu recommandes » — option (a), tranche `D229-DOSSIER-RESERVE` lancée]** **Dossier réservé remplacé par une jonction pendant la liste** (préexistant, toutes plates-formes, trouvé par la revue de `D227-LISTE-SURE`) — UC-42 — le dossier réservé du dossier partagé n’est contrôlé (« pas un lien ») qu’une fois, au début ; si un membre qui peut renommer ce sous-dossier le remplace ensuite par un lien de dossier (une jonction sous Windows, qui se crée sans privilège : hypothèse non vérifiée sous Windows), la liste montre le nom et l’en-tête d’un fichier `.posprojet` d’un autre dossier lisible par la personne, sous le chemin du dossier réservé ; l’attaquant ne reçoit rien en retour, et l’aperçu puis l’ouverture du fichier gardent leurs propres contrôles — options : (a) **mitigation peu coûteuse** : relever l’identité du dossier réservé (`lstat`, `dev` et `ino`) avant et après la lecture des en-têtes et dire le dossier « injoignable » en cas d’écart, et ratifier le risque restant (échange puis remise en place pendant la lecture, que Node ne permet pas de fermer faute d’`openat`) ; (b) ratifier tel quel — recommandation : (a), en tranche dédiée — source : `docs/DECISIONS.md` D-228 ; `src/backend/modules/projectfile/shared.ts` (contrôle unique), `list.ts` (commentaire de limite).
8. **[Répondu le 2026-11-15, D-229 (même réponse) : option (a), tranche `D229-COPIES-SANS-LIEN` lancée]** **Copie de travail d’un document remplacée par un lien** (préexistant, toutes plates-formes, trouvé par la revue des Demandes de `D228-PORT-1`) — UC-26, UC-42 — quand une copie de travail (le fichier qu’on modifie hors de l’application) est remplacée par un lien vers un autre fichier, le relevé des modifications lit le fichier visé et l’enregistre comme nouvelle version du document ; vérifié sous Linux avec un DOCX. Avec un « Dossier des documents » partagé, un membre qui peut y écrire pourrait faire enregistrer dans le projet un fichier local d’un autre poste (non éprouvé entre deux postes). Seules les copies OneNote refusent déjà le lien (et, sous Windows, ce refus est rendu réel par la tranche `D229-LIEN-BORNE`). Voisin : remettre en écriture une copie en lecture seule (`makeWritable`) suit aussi un lien — options : (a) **étendre le refus du lien à toutes les copies de travail** (lecture de l’empreinte, copie en version et remise en écriture refusent un lien ; un essai DOCX « copie remplacée par un lien → aucune version » d’abord rouge) ; (b) garder tel quel (risque écrit) — recommandation : (a) ; il touche `documents/service.ts`, aussi modifié par le chantier « documents » en pause : la tranche serait courte et isolée — source : `docs/DECISIONS.md` D-229.
9. **[Répondu le 2026-11-15, D-233 : « fait toute tes recommandations », précisé par « a juste la 14 explique toi car sa peut être bloquant de refuser directement » — option (a), risque ratifié]** **Risque du fichier jumeau étendu à la lecture « sans suivre de lien » sous Windows** (nouveau, D-229, `D229-LIEN-BORNE`) — UC-23, UC-26 — Node n’offre pas `O_NOFOLLOW` sous Windows : la lecture bornée et la copie en flux des documents relèvent le fichier, refusent un lien, ouvrent, puis recoupent le descripteur ouvert (type, taille, date) et relèvent à nouveau ; un fichier échangé entre le relevé et l’ouverture contre un lien vers un fichier de même taille et de même date passe ce recoupement, exactement comme pour la lecture d’un fichier du projet reçu (point 4, ratifié) ; options : (a) ratifier l’extension de ce risque ; (b) exiger le numéro de nœud là où le volume le rend stable (NTFS) et refuser ailleurs (FAT32, exFAT) — recommandation : (a), même raisonnement qu’au point 4 — source : `docs/DECISIONS.md` D-229, `src/backend/util/bounded-file.ts`.
10. **[Répondu le 2026-11-15, D-233 (même réponse) : option (a), une seule exécution autorisée, lancée une fois D-232 et D-233 intégrées et vérifiées sous Linux]** **Troisième recette Windows facturable, pour éprouver les correctifs de D-231** (nouveau, D-231) — UC-01, UC-42 et la qualification Windows — la seconde recette (run 43733136882) n’a trouvé aucun défaut du produit ; ses échecs venaient des attentes de six parcours et de six essais du rejeu sous le Node d’Electron, corrigés et vérifiés sous Linux seulement ; les trois tranches de durcissement de D-231 (réception, modèles, copie anonymisée) n’ont jamais tourné sous Windows non plus. La demande ne sait pas cibler les parcours : ils seraient rejoués en entier (environ 30 minutes d’essais, puis deux tâches de parcours d’environ 75 minutes chacune, en parallèle ; une minute Windows compte double) ; options : (a) une troisième exécution ciblée, une fois D-232 intégrée et vérifiée ; (b) pas maintenant (les correctifs restent prouvés sous Linux seulement) — recommandation : (a), qui ferme la qualification Windows hébergée de cette version — source : `docs/revue/RECETTE_WINDOWS_D230_2026-11-15.md`.
11. **[Répondu le 2026-11-15, D-233 (même réponse) : option (b), l’MSI seul épinglé par son SHA-256 dans `scripts/windows/installer-libreoffice.ps1` (`53070bd3`) ; le certificat du signataire reste relevé, non épinglé]** **Épinglage de l’installateur de LibreOffice de la recette** (nouveau, D-231 ; CHAINE-2) — UC-23, UC-26 — le flux installe l’MSI officiel de LibreOffice 24.2.7.2 en ne contraignant que la signature de The Document Foundation ; le script prévoit d’épingler ses empreintes « après revue humaine » ; relevées au run 43733136882 : MSI `cd7cc555ccafcf42d571662fdc29c37c68b49d32d3f8f5b2a113e782145d59e6` (365 019 136 octets, téléchargé de `downloadarchive.documentfoundation.org`), certificat du signataire `6480532A562B36D1BFFFC5B5EACF7C31E74E9B28` (Certum Code Signing 2021 CA, horodaté) ; options : (a) épingler les deux (`-Sha256Attendu`, `-EmpreinteCertificat`) après votre revue ; (b) épingler l’MSI seulement (la version est fixée ; un certificat renouvelé ne casserait rien) ; (c) garder la signature seule — recommandation : (b) — source : `docs/revue/RECETTE_WINDOWS_D230_2026-11-15.md`, `scripts/windows/installer-libreoffice.ps1`.
12. **[Répondu le 2026-11-15, D-233 (« fait toute tes recommandations », lu par ORCH comme l’option (a), à la reprise de la zone « documents »), puis le 2026-11-16, D-234 : « 12 il faut lancer la correction des maintenant » — option (a), lancée tout de suite : tranche `D234-CHANGEMENT-DOSSIER`, par un passage étroit annoncé dans la zone « documents » en pause]** **Changement du « Dossier des documents » qui suit les liens** (nouveau, D-232 ; préexistant, toutes plates-formes, non éprouvé) — UC-02, UC-42 — `changeFolder` (`src/backend/modules/documents/folder.ts`) relève la présence (`existsSync`), compare les empreintes (`hashFile`) et copie (`mkdir` récursif puis `copyFileAtomic`) en suivant les liens, dans l’ancien comme dans le nouveau dossier : un dossier remplacé par un lien ferait lire ou écrire hors du dossier au moment du changement, geste rare fait par la personne elle-même ; options : (a) une tranche dédiée qui reprend les lectures et créations sans lien des tranches D-229 à D-231, à la reprise de la zone ; (b) ratifier — recommandation : (a), sans urgence — source : `docs/DECISIONS.md` D-232.
13. **[Répondu le 2026-11-15, D-233 (même réponse) : option (a), tranche `D233-RECEPTION-SIGNAL`]** **Version reçue non posée : refus silencieux à l’écran** (nouveau, D-232) — UC-26, UC-42 — quand une version reçue n’est pas posée (dossier ou fichier remplacé par un lien, dossier pas à sa place, contenu non vérifiable), l’opération reçue reste acceptée (« le point fait foi ») mais rien ne le dit, ni à l’écran ni dans l’historique (relevé du 2026-11-15 : seul un fichier remplacé par un lien ou d’un autre contenu est compté à l’écran, comme « autre contenu ») ; options : (a) un signal à l’écran, sans jamais refuser l’opération reçue ; (b) l’historique seul — recommandation : (a) — source : `docs/DECISIONS.md` D-232.
14. **[Répondu le 2026-11-15, D-233 : « a juste la 14 explique toi car sa peut être bloquant de refuser directement » (l’option (a) proposée d’abord est retirée), puis « 14c, fait comme tu recommandes mais en laissant le choix car on peut pas ce permettre que suite a une erreur tout le logiciel est bloqué » — option (c), le choix laissé à la personne : le refus ne vise que le dossier en cause, jamais le reste du logiciel, et elle peut le lever pour ce dossier (tranche `D233-DISQUE-SANS-LETTRE`)]** **Jonction vers un disque sans lettre de lecteur** (nouveau, D-232 ; hypothèse lue dans le code source de libuv, non éprouvée sous Windows) — UC-26, UC-42 — trois contrôles de place tiennent pour « à sa place » un dossier dont le chemin réel ne se relève pas, pour ne jamais refuser à tort : le dossier réservé du dossier partagé (`projectfile/shared.ts`), les dossiers d’un document (`documents/service.ts`) et ceux de la réception (`sync/contents.ts`) ; sous Windows, une jonction (créée sans privilège) vers un volume sans lettre n’est pas vue comme un lien par Node et son chemin réel ne se relève pas : elle passe. Le retrait des reliquats d’import (`imports/service.ts`) compare déjà le volume, sans conséquence (seule l’entrée est retirée, jamais parcourue). Il faut un membre qui peut écrire dans le dossier et un volume sans lettre que le compte atteint ; l’auteur ne reçoit rien en retour. Options : (a, retirée) refuser tout dossier d’un autre volume que son parent : bloquerait des installations normales (disque ou NAS monté dans un dossier du projet sous Linux et macOS, disque monté comme dossier sous Windows) ; (b) ratifier ; (c) refuser seulement quand les deux signes sont réunis (autre volume que le dossier parent **et** chemin réel illisible), pour les seuls dossiers que Project OS crée sous la racine, jamais le dossier choisi par la personne : rien ne change sous Linux et macOS ni pour un volume qui a une lettre ; seul cas bloqué, sous Windows, un sous-dossier qui est un disque monté sans lettre, indiscernable de l’attaque (même genre de point de montage), avec un message qui dit quoi faire (donner une lettre au disque ou déplacer le dossier) — recommandation : (c), ou (b) si des disques sans lettre sont montés dans des dossiers partagés de documents — source : `docs/DECISIONS.md` D-232.
15. **[Répondu le 2026-11-16, D-234 : « je comprend pas explique toi mieux », puis, après la nouvelle explication, « 15 et 17 c'est bon je suis tes recommandations » — option (a) : risque ratifié, rien n’est construit ; limite écrite]** **Vraie course du second nom sur une source de modèle** (nouveau, D-232 ; constaté sous Linux, ext4, non éprouvé sous Windows) — UC-23, UC-24 — quand la personne importe un modèle ou une version depuis un fichier situé dans le « Dossier des documents » (ou le dossier de l’espace), Project OS refuse un fichier qui a un autre nom ailleurs sur le disque (lien physique) : cet autre nom peut désigner un fichier hors de l’espace. Le contrôle est fait avant et après la lecture, puis sur le chemin. Mais si un autre programme pose puis retire ce second nom en boucle, le nombre de noms peut se lire « 1 » pendant le retrait : le relecteur l’a fait passer 531 fois sur 200 000 essais. L’import prendrait alors le contenu d’un fichier hors de l’espace. Il faut un programme qui tourne sur le même poste, sur le même disque, et qui a accès au fichier visé ; Node n’offre aucun moyen de fermer cette course (ni `openat`, ni lecture par descripteur de dossier). Options : (a) ratifier ce risque ; (b) une tranche qui lit la source par un module natif ajouté au paquet (nouvelle dépendance compilée, à évaluer avec sa licence) — recommandation : (a), le même genre de course que celles déjà ratifiées aux points 4 et 9 — source : `docs/DECISIONS.md` D-232, `chosenNodeVerdict` dans `src/backend/modules/documents/service.ts`.
16. **[Répondu le 2026-11-16, D-234 : « oui lance le chantier de suite » — option (a) : tranche `D234-IMPORT-DOCUMENT-SANS-LIEN`, lancée tout de suite par un passage étroit annoncé dans la zone « documents » en pause]** **Import d’un document qui suit un lien posé dans le « Dossier des documents »** (nouveau, D-232 ; préexistant, toutes plates-formes, lu dans le code, non éprouvé) — UC-26, UC-42 — l’import d’un fichier comme document (`documents.importFile`, hors fichiers OneNote) copie le fichier choisi en suivant les liens, même quand il se trouve dans le « Dossier des documents », où un membre qui peut y écrire pourrait remplacer un fichier par un lien vers un fichier local d’un autre poste : ce fichier serait enregistré dans le projet. C’est le même genre de défaut que le point 8 (copies de travail) et que celui corrigé pour les modèles en D-232 ; les modèles le refusent désormais, pas les documents. Options : (a) une tranche courte qui reprend pour les documents la lecture de la source des modèles (`readChosenSource` : sans suivre de lien sous la racine, contrôle des dossiers et du second nom, aucun changement hors de la racine) ; (b) ratifier — recommandation : (a) ; elle touche `documents/service.ts`, aussi modifié par le chantier « documents » en pause : la tranche serait courte et isolée, comme au point 8 — source : `docs/DECISIONS.md` D-232.
17. **[Répondu le 2026-11-16, D-234 : « 17 j'ai pas tout compris mais il faut la (b) Pas de raison obligatoire : il y a déjà un avertissement, une case à cocher et une trace (qui, quand, quel dossier). (d) Un fichier que vous choisissez vous-même reste lu comme aujourd’hui : vous l’avez désigné en connaissance de cause. et enfin « tout compte du poste » pour (a). » (message du propriétaire, cité en entier ; les phrases après (b) et (d) reprennent le texte des options proposées) — (a) renversé : tout compte actif de ce poste peut lever le refus, même un compte en lecture seule ou limité à un projet (en mode « Personne seule », la personne le peut toujours) ; correction d’ORCH : ce choix ne demande pas de relever le plafond des méthodes toujours permises (85), le catalogue a déjà la marque « permise à tout compte actif de l’équipe » (`anyAccount`, liste gardée par `tests/unit/partage-projet.test.ts`, qui passe de 9 à 12 méthodes) ; (b) et (d) confirmés ; (c), réexpliqué le 2026-11-16, confirmé : « 15 et 17 c'est bon je suis tes recommandations » (le message ne conseille pas de donner seulement une lettre au disque)]** **Disque monté sans lettre : choix d’ORCH sous votre réponse « 14c, fait comme tu recommandes mais en laissant le choix »** (nouveau, D-233 ; à confirmer, rien n’est irréversible) — UC-26, UC-42 — la tranche `D233-DISQUE-SANS-LETTRE` construit ces choix : (a) **qui peut lever le refus en équipe** : tout compte qui a le droit d’écrire dans l’espace, le même droit que « Régler le dossier des documents de ce poste » ; en mode « Personne seule », la personne peut toujours. Conséquence : un compte en lecture ne peut pas lever le refus sur son propre poste ; l’écran lui dit qu’un compte qui peut modifier l’espace peut l’autoriser, et le bouton est inactif. Autres choix : l’Administrateur seul ; le droit « Modifier ou désactiver un compte » (comme D-50) ; ou « tout compte de ce poste », qui demande de relever le plafond des droits ouverts à tous (85, atteint) ; (b) **pas de raison obligatoire** : l’avertissement, la case à cocher et la trace (qui, quand, quel dossier) suffisent ; autre choix : une raison courte, comme D-50 ; (c) **le message ne conseille pas de donner une lettre seule** : il dit « retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier) », parce qu’un disque avec lettre encore monté dans le dossier est refusé sans levée possible (rien n’est lu à travers un lien, point 8) ; (d) **la source choisie par vous reste hors de la règle** : un fichier que vous choisissez vous-même sous le « Dossier des documents » est lu comme aujourd’hui, même s’il passe par un disque sans lettre ; ce même dossier reste refusé pour les gestes de document. Options : (a) confirmer ces quatre choix ; (b) en changer un, en le nommant — recommandation : (a) — source : `docs/DECISIONS.md` D-233, `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` (« Points ouverts au propriétaire »).

## Ajoutés par le moment A de D-234 (2026-11-16)

Après vos réponses du 2026-11-16 aux points 12, 15, 16 et 17 (section D-226), ORCH a préparé trois tranches. Les points 1 à 5 sont des choix ou des lectures d’ORCH **à confirmer** : ils sont construits ainsi tant que vous ne dites pas autre chose, et rien n’est irréversible. Les points 6 à 14 sont **pour information** : rien à décider, dites-le si vous voulez autre chose. Ils sont cités ailleurs comme « section D-234, point n » ; le renvoi de la fiche (par exemple « IMP-2 ») est aussi indiqué.

1. **Conduite quand un élément est refusé au changement du « Dossier des documents »** (nouveau, D-234 ; choix d’ORCH, **à confirmer**) — UC-02, UC-42 — quand un dossier ou un fichier de l’ancien ou du nouveau dossier est un lien, mène ailleurs, est un disque monté sans lettre non autorisé ou a un second nom, Project OS n’en lit et n’y écrit rien ; les autres fichiers sont copiés et vérifiés, l’élément est listé avec quoi faire, l’ancien dossier n’est jamais vidé. Le réglage ne change pas si un élément refusé contient un document enregistré qui ne se trouve pas déjà, au même contenu, dans le nouveau dossier, sauf si vous choisissez « Changer quand même » (case à cocher, pas de raison ; trace : qui et quand, avec le nombre d’éléments refusés ; pas le dossier, car le chemin est propre au poste et la trace peut être partagée). Le retour dans l’espace reste refusé s’il manque une version enregistrée dans l’espace. Options : (a) cette conduite ; (b) changer sans demander, en listant ; (c) ne jamais changer tant qu’un élément est refusé — recommandation : (a), rien n’est perdu en silence et une erreur sur un document ne bloque ni le reste ni le logiciel (votre réponse au point 14) — source : `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (choix 2). Renvoi de la fiche : point au propriétaire 1.
2. **Disque monté sans lettre dans le nouveau « Dossier des documents »** (nouveau, D-234 ; choix d’ORCH conforme à votre réponse 14 (c), **à confirmer**) — UC-02, UC-42 — avant le changement, ce dossier n’est pas encore en usage et ne peut pas être autorisé ; il est refusé seul, le reste est copié, et vous gardez le choix : « Changer quand même », puis l’autoriser dans « Disques montés dans un dossier » ; pour y recopier ses documents, revenir à l’ancien dossier puis au nouveau. Options : (a) cette conduite ; (b) le refuser sans possibilité de le lever avant le changement (exception à 14 (c)) — recommandation : (a) — source : `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (choix 4). Renvoi de la fiche : point au propriétaire 2.
3. **Point 15 appliqué aux documents : import d’un document et changement du « Dossier des documents »** (nouveau, D-234 ; lecture d’ORCH, **à confirmer**) — UC-02, UC-26, UC-42 — au point 15 (section D-226), vous avez accepté un risque rare pour l’import d’un **modèle** : un autre programme du même poste, qui pose puis retire très vite un second nom du fichier, peut tromper le contrôle. L’import d’un **document** depuis le « Dossier des documents » et la lecture des fichiers de l’ancien dossier lors d’un changement de « Dossier des documents » passent désormais par le même contrôle et gardent donc le même risque. Options : (a) votre réponse au point 15 vaut aussi pour ces deux cas ; (b) une tranche qui lit la source par un module natif ajouté au paquet (nouvelle dépendance compilée, à évaluer avec sa licence), pour les modèles et les documents — recommandation : (a), même mécanisme et même course — source : `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md` (« Limites », IMP-2) ; `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (« Lectures d’ORCH », point au propriétaire 3).
4. **Disque monté sans lettre : ce que veut dire « tout compte du poste »** (D-234 ; UC-26, UC-42) — votre réponse « tout compte du poste » est construite ainsi : tout compte actif choisi sur ce poste peut autoriser le dossier, même un compte en lecture seule ou limité à un projet ; en mode « Personne seule », vous le pouvez toujours. Deux différences avec le texte de l'option : un poste où aucun compte n'est choisi, ou un compte désactivé, ne peut pas autoriser ; en échange, la trace nomme toujours un compte de l'équipe, jamais le seul nom du poste. Le nombre des droits ouverts à tous (85) n'est pas relevé. Options : (a) confirmer ; (b) ouvrir aussi le poste sans compte choisi (il faut alors relever ce nombre, et la trace porte le nom du poste) — recommandation : (a) — source : `docs/chantiers/D233-DISQUE-SANS-LETTRE.md`, avenant D-234, sections 2 et 3. (à confirmer)
5. **Retirer une autorisation et voir la liste** (D-234 ; UC-26, UC-42) — tout compte actif du poste peut aussi retirer une autorisation, même posée par un autre compte, et voir la liste des dossiers refusés et autorisés ; la trace dit qui a retiré. Options : (a) confirmer ; (b) le retrait reste réservé aux comptes qui peuvent modifier l'espace (le bouton « Retirer l’autorisation » serait alors inactif pour les autres) — recommandation : (a) : retirer rend le poste plus prudent et permet de revenir sur une erreur — source : avenant D-234, choix A10. (à confirmer)
6. **Fichier à deux noms refusé au changement du « Dossier des documents »** (nouveau, D-234 ; **pour information**) — UC-02, UC-42 — un fichier qui a un autre nom ailleurs sur le disque (lien physique) est refusé, comme pour les modèles (D-232). Si un serveur sauvegarde ou dédoublonne par liens physiques, tous les documents auraient deux noms : aucun ne serait copié, et après « Changer quand même » tous seraient introuvables depuis ce poste. Un lien physique ne peut viser qu’un fichier du même volume : la menace ne concerne que des dossiers sur un disque local du poste. Hypothèse non éprouvée — source : `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (choix 5). Renvoi de la fiche : point au propriétaire 4.
7. **Limite du changement du « Dossier des documents » : dossier échangé pendant l’écriture** (nouveau, D-234 ; **pour information**) — UC-02, UC-42 — rien n’est lu ni écrit avant la vérification du fichier ouvert ; un dossier du nouveau dossier échangé contre un lien exactement pendant l’écriture n’est vu qu’avant la publication : la copie (un document de l’espace, déjà vérifié, jamais un fichier pris hors des dossiers) peut avoir été écrite un instant ailleurs, puis retirée ; l’élément est signalé. Node n’offre pas `openat` : même genre de risque que les points 4, 9 et 15 — source : `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (« Limites »). Renvoi de la fiche : point au propriétaire 5.
8. **Limite du changement du « Dossier des documents » : durée** (nouveau, D-234 ; **pour information**) — UC-02 — le changement fait plus de vérifications par fichier (de l’ordre de cinq fois plus d’appels au système qu’aujourd’hui) et ses vérifications tournent dans le processus principal, comme aujourd’hui ; sur un partage réseau il peut être lent, et la fenêtre peut attendre. Ce n’est pas mesuré : mesure demandée à la troisième recette Windows (durée pour un nombre de fichiers donné) — source : `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (choix 17). Renvoi de la fiche : point au propriétaire 6.
9. **Import d’un document : OneNote, anciens formats et Publisher protégés aussi** (D-234, choix d’ORCH, réversible) — UC-26, UC-42 — la tranche `D234-IMPORT-DOCUMENT-SANS-LIEN` (votre réponse au point 16) couvre aussi les fichiers OneNote, les anciens formats (`.doc`, `.xls`, `.ppt`…) et les publications Publisher : eux aussi étaient lus à travers un lien. Un fichier choisi dans le « Dossier des documents » ou le dossier de l’espace qui est un lien, ou qui se trouve dans un dossier lié, est refusé avec le message déjà employé pour les modèles. Pour un petit fichier OneNote, un ancien format ou une publication illisible à cet endroit, le message devient « Fichier introuvable ou illisible. » — rien à décider ; dites-le si vous voulez revenir aux seuls formats courants — source : `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md`. Renvoi de la fiche : IMP-1.
10. **Fichier choisi ailleurs sur le disque : rien ne change** (D-234) — UC-26 — un fichier que vous choisissez hors du « Dossier des documents » et du dossier de l’espace est importé comme aujourd’hui, même si c’est un lien : même règle que pour les modèles. Un fichier atteint par un autre chemin vers ces dossiers (par exemple le chemin réel d’un dossier réglé par un lien) est contrôlé comme s’il était choisi dans le dossier ; pour les modèles aussi — source : `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md`. Renvoi de la fiche : IMP-3.
11. **Modèle dans un ancien format encore lu à travers un lien** (D-234, trouvé en préparant la tranche) — UC-23, UC-24 — un modèle importé dans un ancien format (`.doc`, `.xls`…) depuis le « Dossier des documents » est encore converti à travers un lien. Il relève de votre décision du point 8 (option (a)) ; ORCH le fermera de la même façon, sous cette décision, par une tranche courte préparée après l’intégration de `D234-IMPORT-DOCUMENT-SANS-LIEN` (elle réutilise sa copie contrôlée), avant la troisième recette Windows — source : `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md` (« Points ouverts à ORCH »). Renvoi de la fiche : IMP-4.
12. **Titre d'un document dans la rubrique « Disques montés dans un dossier »** (D-234 ; UC-42) — un compte ne voit le titre d'un document, ou le nom d'un modèle, que s'il peut lire les fichiers de ce document selon la règle déjà appliquée aux fichiers de l'espace ; sinon il voit « Un dossier des documents » ou « Un dossier des modèles ». Par exemple, un compte qui lit les documents de tout l'espace voit les titres ; un compte limité à un projet ne voit que ceux de son projet ; un compte qui ne lit que les modèles voit « Un dossier des modèles ». — source : avenant D-234, choix A2. (pour information)
13. **Ce que reçoit un compte limité à un projet** (D-234 ; UC-42) — depuis D-234, un compte limité à un projet peut ouvrir cette rubrique. Pour le dossier d'un document d'un autre projet, l'écran reçoit, sans l'afficher, le numéro interne de ce dossier : un numéro tiré au hasard, sans titre ni contenu, qui sert à autoriser ou à retirer. Avant D-234, ce compte n'avait pas accès à cette rubrique. — source : avenant D-234, choix A2 (décision O-13 d'ORCH). (pour information)
14. **Titre gardé dans la trace et dans les réglages du poste** (D-234 ; UC-42) — la trace d'une autorisation ou d'un retrait garde le titre du document ; seul un administrateur de l'espace voit cette trace, même s'il ne lit pas ce document. Le fichier des réglages du poste garde aussi ce titre. — source : avenant D-234, choix A3. (pour information)
15. **Changement du « Dossier des documents » : la copie de travail retient le réglage** (D-236 ; choix d’ORCH, **pour information**, précise le point 1) — UC-02, UC-42 — un élément refusé qui est une copie de travail, ou un dossier refusé ou illisible qui en contient une, retient toujours le réglage : Project OS ne peut pas savoir si elle a été modifiée. Vous gardez le choix (« Changer quand même », la copie reste dans l’ancien dossier). Conséquence : revenir à l’ancien dossier, ou aller vers un dossier déjà rempli, demande aussi la case dans ce cas — source : `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` (journal du 2026-11-16).
16. **Course des droits : écrans montés derrière un droit lu par leur parent** (D-236 ; **pour information**, non traité) — UC-36 — la course corrigée (un refus inscrit au Journal pour un compte qui n’a rien tenté, quand le compte change deux fois pendant un chargement) reste possible pour quelques onglets dont le droit est lu par l’écran parent (onglets des comptes, rôles et attributions de la page des membres). Aucune donnée n’est lue à tort ; seul le Journal porte un refus de trop. Correctif possible dans une tranche à part — source : `docs/DECISIONS.md` (D-235, D-236).

## Ajoutés par la troisième recette Windows (run 43980723481, 2026-11-17, D-238)

La troisième recette a tourné une fois, comme convenu. Tous les parcours à l’écran ont réussi sous Windows, sur les sources comme sur l’application installée. Les échecs viennent d’essais écrits pour Linux ; ils sont adaptés, mais pas encore rejoués sous Windows. Le point 1 vous demande **un accord** (c’est une exécution facturable) ; les points 2 et 3 sont **pour information**.

1. **Quatrième recette Windows, ciblée** (nouveau, D-238 ; **accord demandé**, exécution facturable) — UC-26, UC-42 — trois choses n’ont pas été éprouvées sous Windows : la réception d’une version quand le dossier du document est une jonction vers un chemin de volume (l’essai visait par erreur un autre dossier) ; « Autoriser » un disque monté sans lettre (le disque d’essai a été refusé comme « mène ailleurs », cause non établie) ; les échanges de fichiers que les essais adaptés jouent maintenant autrement. Options : (a) **une seule exécution, portée « tests »** (essais unitaires seulement, ni parcours ni installateur) sur les fichiers en cause (les 8 en échec et l’essai Windows des disques sans lettre : 9 fichiers ; « 10 » écrit d’abord par erreur, l’essai Windows du changement de dossier étant déjà parmi les 8), une fois les adaptations vérifiées sous Linux ; durée estimée : de 30 à 45 minutes de machine Windows ; (b) pas maintenant : ces trois points restent « non éprouvés sous Windows » et sont écrits comme tels ; (c) plus tard, avec d’autres changements à éprouver. Recommandation d’ORCH : (a), parce que « Autoriser un disque sans lettre » (votre réponse 14 (c)) n’a encore jamais tourné sous Windows et que la prochaine exécution dira, par le relevé écrit au journal, pourquoi le disque a été refusé. **Réponse du propriétaire (2026-11-17) : « Fait la recette comme ta recommandation » → (a), lancée une fois (D-239).**
2. **Disque monté sans lettre : l’hypothèse de départ peut être fausse** (nouveau, D-238 ; **pour information**) — UC-26, UC-42 — la règle suppose que Windows ne sait pas donner le chemin réel d’un disque monté sans lettre (« chemin illisible »). Sous Windows réel, le disque d’essai a reçu « mène ailleurs », ce qui veut dire que le chemin s’est lu. Si la quatrième recette le confirme, « Autoriser » ne servirait que pour une jonction vers un disque qui n’a ni lettre ni point de montage, et un disque monté dans un dossier serait soit accepté comme un dossier ordinaire, soit refusé sans possibilité d’autoriser. Rien n’est écrit à tort dans les deux cas (le refus est sûr). Une décision vous serait alors proposée, avec les faits relevés.
3. **Durée du changement du « Dossier des documents » mesurée sous Windows** (D-238, suite du point 8 de la section D-234 ; **pour information**) — UC-02 — 25 fichiers copiés et vérifiés en 329 ms sur le disque local de la machine de recette. Un partage réseau n’a pas été mesuré.

## Ajoutés par la quatrième recette Windows (run 44005515555, 2026-11-17, D-240)

La quatrième recette a tourné une fois. Presque tout passe sous Windows ; elle a trouvé un défaut du produit, corrigé et vérifié sous Linux. Le point 1 vous demande **un accord** (exécution facturable) ; les points 2 à 4 sont **pour information**.

1. **Cinquième recette Windows, ciblée** (nouveau, D-240 ; **accord demandé**, exécution facturable) — UC-26, UC-42 — le correctif de la règle de place (disque monté dans un dossier) n’a pas encore tourné sous Windows, ni le parcours « Autoriser » d’un disque sans lettre. Options : (a) **une seule exécution, portée « tests »** (ni parcours ni installateur) sur 11 fichiers : les deux essais Windows des disques sans lettre, les deux essais de la règle de place, et les 7 fichiers voisins qui passent par cette règle (réception, copies de travail, dossier réservé, import, modèles, changement de dossier, descripteur), plus les témoins ajoutés d’office ; durée estimée : de 35 à 45 minutes de machine Windows ; (b) pas maintenant : le correctif reste « vérifié sous Linux seulement » ; (c) plus tard, avec d’autres changements. Recommandation d’ORCH : (a), parce que la règle touche la sécurité des fichiers de tous les documents et que votre choix 14 (c) n’a jamais tourné sous Windows. **Réponse du propriétaire (2026-11-17) : « Fait la recette comme ta recommandation » → (a), lancée une fois (D-241).**
2. **Disque monté comme dossier sous Windows : accepté** (nouveau, D-240 ; **pour information**) — UC-26, UC-42 — conformément à votre réponse 14 (option (a) retirée : ne pas bloquer un disque monté comme dossier), un disque monté dans un dossier de documents par un administrateur (`mountvol`, gestion des disques) est maintenant tenu pour à sa place : les documents y sont écrits, rien n’est à autoriser. Le refus que vous pouvez lever (« Autoriser ») reste pour un dossier dont Windows ne sait pas dire où il mène (jonction vers un disque sans lettre ni point de montage). Un dossier qui mène ailleurs reste refusé sans possibilité de le lever.
3. **Quitter un « Dossier des documents » qui contient un disque monté** (nouveau, D-240 ; **pour information**, hypothèse) — UC-02 — la racine d’un disque NTFS porte souvent un dossier du système que personne ne peut lire (« System Volume Information ») ; au changement de dossier, il serait listé comme « illisible » et il faudrait cocher « Changer quand même ». Rien n’est perdu (l’ancien dossier n’est jamais vidé). Si la cinquième recette le confirme, une option vous sera proposée (ignorer ces dossiers du système, ou garder le refus).
4. **Dossiers privés de Project OS sur un autre disque** (D-240 ; **pour information**) — UC-26 — les dossiers temporaires de l’import et de la copie anonymisée refusent toujours un dossier situé sur un autre disque que son parent (installation anormale pour un dossier privé) ; inchangé.

## Ajoutés par la cinquième recette Windows (run 44052977016, 2026-11-17, D-242)

La cinquième recette a tourné une fois. La règle de place corrigée passe sous Windows réel, et un disque monté comme dossier est bien accepté. Le parcours « Autoriser » n’a pas pu être joué : Windows a refusé de créer les disques d’essai suivants. Le point 1 vous demande **un accord** (exécution facturable) ; le point 2 est **pour information**.

1. **Sixième recette Windows, ciblée** (nouveau, D-242 ; **accord demandé**, exécution facturable) — UC-26, UC-42 — reste à éprouver : « Autoriser » un disque monté sans lettre (votre choix 14 (c)), par une jonction vers un disque qui n’a ni lettre ni point de montage. L’aide d’essai crée maintenant le disque en trois tentatives au plus, avec une pause après chaque détachement. Options : (a) **une seule exécution, portée « tests »**, sur 3 fichiers (`d233-disque-sans-lettre-windows`, `d234-changement-dossier-windows`, `d233-place-regle`), plus les témoins ajoutés d’office ; durée estimée : de 15 à 25 minutes de machine Windows ; (b) pas maintenant : « Autoriser » reste « non éprouvé sous Windows » ; le refus, lui, reste sûr ; (c) plus tard, avec d’autres changements. Recommandation d’ORCH : (a), parce que c’est le dernier point de votre choix 14 (c) qui n’a jamais tourné sous Windows. **Réponse du propriétaire (2026-11-17) : « Fait la recette comme ta recommandation » → (a), lancée une fois (D-243).**
2. **Quitter un dossier qui contient un disque monté : pas de gêne observée** (D-242, suite du point 3 de la section D-240 ; **pour information**) — UC-02 — sous Windows réel, le retour vers l’ancien dossier depuis un dossier qui contient un disque monté a réussi sans « Changer quand même » : le dossier du système redouté n’a pas gêné sur ce disque d’essai.

## Ajoutés par la sixième recette Windows (run 44070117118, 2026-11-17, D-244)

La sixième recette a tourné une fois et s’est terminée sans échec, mais le parcours « Autoriser » a encore été **sauté** : Windows a refusé de créer le second disque d’essai. La cause est maintenant établie par le journal (un réglage de montage automatique que le premier disque désactivait pour tout le poste) et corrigée dans l’aide d’essai. Le point 1 vous demande **un accord** (exécution facturable).

1. **Septième recette Windows, ciblée** (nouveau, D-244 ; **accord demandé**, exécution facturable) — UC-26, UC-42 — reste à éprouver : « Autoriser » un disque monté sans lettre (votre choix 14 (c)), par une jonction vers un disque qui n’a ni lettre ni point de montage. Options : (a) **une seule exécution, portée « tests »**, sur 2 fichiers (`d233-disque-sans-lettre-windows`, `d234-changement-dossier-windows`), plus les témoins ajoutés d’office ; durée estimée : de 25 à 35 minutes de machine Windows (les témoins en prennent l’essentiel) ; (b) arrêter là : « Autoriser » reste écrit « non éprouvé sous Windows » ; le refus reste sûr et un disque monté comme dossier est déjà éprouvé « à sa place » ; (c) plus tard, avec d’autres changements. Recommandation d’ORCH : (a), une dernière fois, parce que la cause est établie ; si le second disque était encore refusé, ORCH vous proposerait (b) plutôt qu’une huitième exécution. **Réponse du propriétaire (2026-11-17) : « Fait la recette comme ta recommandation » → (a), lancée une fois (D-245).**

## Résultat de la septième recette Windows (run 44087969949, 2026-11-17, D-246) — **pour information**

1. **« Autoriser » un disque monté sans lettre : éprouvé sous Windows réel** (D-246 ; **pour information**, rien à décider) — UC-26, UC-42 — votre choix 14 (c) fonctionne sous Windows dans ses trois cas : un disque monté comme dossier est accepté (installation normale) ; un dossier dont Windows ne sait pas dire où il mène (jonction vers un disque sans lettre ni point de montage) est refusé seul, et vous pouvez l’autoriser, puis retirer l’autorisation ; un dossier qui mène ailleurs (le même disque une fois doté d’une lettre) reste refusé sans possibilité de le lever. Plus aucune recette n’est demandée pour ce point.

## Ajoutés par la fin de la sauvegarde programmée (SAV-4, 2026-11-17, D-250)

Deux questions, **pour décision quand vous voulez** (rang (b), peut attendre). Rien n’est bloqué en attendant.

1. **[Répondu le 2026-11-17, D-251 : « 1 : oui » — option (b), faite (`0dd474f8`)]** **Rappel « Sauvegarde ancienne » : quand s’affiche-t-il, et une sauvegarde faite à la main compte-t-elle ?** (D-250 ; **décision demandée**) — UC-03 — la fiche SAV (§ 4.A 8) prévoit le rappel même sans programmation (« Cet espace n’a jamais été sauvegardé » après 7 jours) et y compte une sauvegarde chiffrée faite à la main ; le produit ne l’affiche que si une programmation est réglée, et ne compte que les sauvegardes programmées (le guide, ch. 2, dit ce comportement). Options : (a) garder le produit tel quel ; (b) compter aussi une sauvegarde chiffrée faite à la main, rappel toujours lié à une programmation ; (c) appliquer la fiche entière (rappel pour tout espace jamais sauvegardé depuis 7 jours, même sans programmation). Recommandation d’ORCH : (b) : une sauvegarde faite à la main est une vraie sauvegarde, et le rappel reste lié à l’option que la personne a choisie ; (c) afficherait un rappel à chaque espace d’essai.
2. **[Répondu le 2026-11-17, D-251 : « 2 : oui » — option (a), gardé tel quel]** **« Annuler » une opération lancée par un autre compte sur le même poste** (D-250 ; **décision demandée**) — UC-03, UC-36 — en équipe, après un changement de compte sur le même poste, un compte sans le droit de sauvegarder peut annuler une sauvegarde, une restauration ou un export faits à la main par un autre compte (le catalogue dit « opération lancée sur ce poste » ; seule la sauvegarde programmée est réservée). Rien n’est perdu : aucun fichier partiel n’est gardé, l’opération est à refaire. Options : (a) garder ; (b) réserver l’annulation au compte qui a lancé l’opération ou à qui a le droit de la lancer. Recommandation d’ORCH : (a) : le poste est partagé physiquement, l’annulation ne détruit rien, et (b) ajoute un suivi du compte lanceur dans le noyau.

## Ajoutés par les chantiers de D-253 (2026-11-18, D-255)

Questions laissées par les huit chantiers intégrés le 2026-11-18. **Rien n'est bloqué** : chaque fois, le choix le plus prudent est
appliqué en attendant votre réponse (rang (b), peut attendre, sauf mention).

**Briques libres (BAO-0)** — UC-16, UC-21, UC-37 — document `docs/conception/BRIQUES_LIBRES_2026-11-18.md`.
1. **[Répondu le 2026-11-18, D-255 : « ECharts »]** **Graphiques** : ECharts (+172 Kio), Recharts (+118 Kio) ou Chart.js (+52 Kio) ? Aucun n'est ajouté avant votre choix.
2. **[Répondu le 2026-11-18, D-255 : « SVAR React Gantt »]** **Gantt** : affichage par SVAR React Gantt (gratuit ; l'édition PRO n'est pas retenue) ou frise maison étendue ?
3. **[Répondu le 2026-11-18, D-255 : « Lexical »]** **Éditeur de texte riche** : en veut-on un, sachant que le format des sections publiées change ? Si oui, TipTap ou Lexical
   (présentés à égalité) ?
4. **[Répondu le 2026-11-18, D-255 : « si possible les 3 laisser le choix a l'utilisateur »]** **Schémas** : par quoi commencer (carte mentale, organigramme des tâches, tableau blanc, BPMN) ?
5. **[Répondu le 2026-11-18, D-255 : « Construire nous-mêmes »]** **Sondages** : accord pour du code maison sur les formulaires existants plutôt que SurveyJS ?

**Jira (CONN-JT)** — UC-39.
6. **[Répondu le 2026-11-18, D-255 : « Exiger un projet »]** **Requête par défaut** : sans requête, la connexion lit tous les tickets que le compte voit. Faut-il exiger un projet ?
7. **Identifiant d'un ticket** : le numéro interne (stable) est gardé ; la clé « ABC-12 » est montrée. D'accord ?
8. **[Répondu le 2026-11-18, D-255 : « Clé et jeton au coffre »]** **Trello** : accepter une connexion « clé et jeton » (deux secrets au coffre) ? Trello reste « conçu » en attendant.
9. **Essai réel** : un essai sur votre compte Jira Cloud gratuit est nécessaire avant de dire « vérifié ».

**Outlook et Microsoft 365 (CONN-M365)** — UC-39, UC-29, UC-32 — moteur intégré, **écrans pas encore visibles**.
10. **[Répondu le 2026-11-18, D-255 : « Aussi les chefs de projet »]** **Qui relie un compte et envoie ?** Aujourd'hui : l'administration seulement, chaque compte Microsoft pour la personne qui
    l'a relié.
11. **Trace d'un envoi** : faut-il que l'équipe la voie ? Aujourd'hui la trace détaillée reste sur le poste ; seul un résumé
    (auteur, destinataires, objet, jamais le texte) va dans l'historique du projet.
12. **[Répondu le 2026-11-18, D-255 : « Adresses complètes »]** **Adresses des destinataires** dans ce résumé partagé : les garder, ou ne garder que leur nombre ?
13. **[Répondu le 2026-11-18, D-255 : « Oui, les écarter »]** **Agenda** : les rendez-vous privés, personnels ou confidentiels sont écartés par défaut, et chaque réunion se choisit ligne
    à ligne. D'accord ?
14. **Déconnexion** : elle efface les jetons de ce poste ; Microsoft ne permet pas de retirer un jeton à distance. Suffisant ?
15. **[Répondu le 2026-11-18, D-255 : « Joindre le document »]** **Compte rendu envoyé par courriel** : texte collé, sans pièce jointe. Faut-il joindre le document ?
16. **Essai réel** : il faut un annuaire d'essai et une application déclarée par votre service informatique.

**Écarts dans les présentations (FMT-PPTX)** — UC-28.
17. **[Répondu le 2026-11-18, D-255 : « Les retirer »]** **Caractères invisibles** : chaque valeur d'une présentation `.pptx` générée est entourée de repères invisibles ; ils
    suivent un copier-coller. Faut-il les retirer à l'export PDF et à la copie ?
18. **PowerPoint** : à essayer sous Windows (générer, modifier, enregistrer, relire) avant de dire « vérifié ».
19. **[Répondu le 2026-11-18, D-255 : « Plus tard »]** **`.pptm`** : étendre la relecture à ce format ?

**Lecteur des fichiers .mpp (IMP-MPP)** — UC-06.
20. **[Répondu le 2026-11-18, D-255 : « À part, comme Access »]** **Livrer le lecteur dans l'installateur ?** (rang (a) avant diffusion) Aujourd'hui il se prépare sur le poste seulement.
    Le livrer exigerait un avis juridique (bibliothèque MPXJ sous LGPL ; empreintes figées à revoir pour permettre son
    remplacement).
21. **Fichiers d'essai `.mpp`** : ils portent des noms réels ; ils restent téléchargés et non versés au dépôt. D'accord ?

**Données envoyées à l'IA (AP-T15)** — UC-41.
22. **[Répondu le 2026-11-18, D-255 : « si possible on envoi pas ces données on anonymise au maximum et l'ia créer les formules par exemple juste ou renseigne un champs mais ne garde rien en mémoire elle ecrit directement »]** **« Montants »** = prévu, engagé, réalisé des lignes budgétaires seulement. D'accord ?
23. **« Personnes »** = champs « personne » des éléments ; ni auteurs, ni chef de projet. D'accord ?
24. **« Textes longs »** = champs de texte long des éléments, coupés à 1 500 caractères. D'accord ?
25. **Classe cochée sans accord de la connexion** : la demande est refusée. D'accord ?
26. **[Répondu le 2026-11-18, D-255 : « Comptes de l'assistant »]** **Qui lit le réglage ?** Aujourd'hui, seuls les comptes qui ont droit à l'assistant (règle stricte, choix de
    l'orchestrateur en attendant).
27. **[Répondu le 2026-11-18, D-255 : « Un accord par classe »]** **Forme de l'accord** : un accord par classe et par connexion (plus strict que prévu). À ratifier.
    Limite : la trace d'un envoi réussi ne nomme pas encore les classes parties (suite prévue).

**Planning en PDF (PLAN-PDF)** — UC-16.
28. **[Répondu le 2026-11-18, D-255 : « Oui, A4 suffit »]** **Frise imprimée en tableau** (barres « █ »), pas en dessin : d'accord pour commencer ? Format A3 plus tard ?
29. **Frise de plus de 400 unités** refusée avec une phrase qui propose une échelle plus large. Seuil d'accord ?

**« À faire cette semaine » (MT-SEMAINE)** — UC-15.
30. **[Répondu le 2026-11-18, D-255 : « 7 jours glissants »]** **Semaine** = aujourd'hui et les six jours suivants (comme « Réunions de la semaine »), pas du lundi au dimanche. D'accord ?

**Thème sombre (UI-SOMBRE)** — transversal.
31. **[Répondu le 2026-11-18, D-255 : « Clair »]** Thème au premier lancement.
32. **[Répondu le 2026-11-18, D-255 : « Corriger »]** Contraste des barres de frise « à faire » et « annulé » en thème clair (sous le seuil AA
    depuis avant le chantier) : correction à faire (suite).
33. **Thème gardé par poste ou par compte ?** Aujourd'hui par poste (un thème suit l'écran). À dire seulement si vous voulez autre chose.

**Personnes (RES-PERS)** — UC-18, UC-16.
34. **[Répondu le 2026-11-18, D-255 : « Aussi les chefs de projet »]** Qui tient la liste des personnes et confirme une fusion (suite à faire).
35. **[Répondu le 2026-11-18, D-255 : « Oui, ne plus proposer »]** Une proposition « deux personnes différentes » est mémorisée (suite à faire).
36. **Capacité saisie sous deux écritures d'une même personne** : la question n'était pas claire (« j'ai pas compris ») ; la règle prudente reste :
    jamais d'addition, la capacité du nom principal s'applique et l'écran le dit. Rien à décider.
37. **Saisie libre d'un nom** dans un champ « personne » : toujours permise (la liste est proposée). À dire seulement si vous voulez l'interdire.

## Ajoutés par les fiches de D-256 (2026-11-18)

Questions repérées en écrivant les fiches des onze chantiers de D-256. **Rien n'est bloqué** : chaque session applique la
proposition écrite ci-dessous (« proposé ») en attendant votre réponse (rang (b), peut attendre). Une réponse différente
arrivera dans une relance de la session concernée.

**Personnes (RES-PERS2)** — UC-18.
1. **[Répondu le 2026-11-18, D-256 : « Oui, eux aussi » — à appliquer par une relance de RES-PERS2]** Les responsables de projet peuvent-ils aussi **retirer** une personne de la liste ? Proposé : non, réservé à l'Administrateur.
2. **[Répondu le 2026-11-18, D-256 : « Oui, ça me va »]** Un responsable de projet nommé sur **un seul projet** tiendra la liste des personnes de **tout l'espace** (comme tout rôle fait
   main qui donne « toutes les écritures », même limité à un seul élément ou un seul type). Cela vous convient-il ? Proposé : oui.

**Jira (CONN-JT2)** — UC-39.
3. **[Répondu le 2026-11-18, D-256 : « Reste dans le projet »]** Une requête Jira (JQL) saisie en plus du projet : **remplace** la requête du projet ou **s'y ajoute** ? Proposé : s'y ajoute
   (la lecture reste dans le projet choisi, comme « Exiger un projet »).

**Gantt (BAO-3)** — UC-16.
4. **[Répondu le 2026-11-18, D-256 : « Bascule dans Planning »]** Où voir le Gantt : une bascule « Frise | Gantt » dans le Planning (frise par défaut) ou un onglet séparé ? Proposé : la bascule.
5. **[Répondu le 2026-11-18, D-256 : « Ceux de la personne en charge il faut que sa reste le plus près de la réalité » — à appliquer par une relance de BAO-3]** Marges de la vue Gantt : jours de travail de l'équipe ou de la personne responsable de chaque tâche ? Proposé : l'équipe.
6. **[Répondu le 2026-11-18, D-256 : « Oui, à prévoir » — suite à ouvrir après l'intégration de BAO-3]** Ouvrir plus tard une suite pour les liens typés avec décalage et le recalcul des tâches suivantes (change le contrat des liens) ?
   Proposé : plus tard, pas dans cette vague.

**IA sans données nominatives (IA-ANON)** — UC-41.
7. **[Répondu le 2026-11-18, D-256 : « Étiquette seule »]** Montants masqués : « Montant A » seul, ou avec un ordre de grandeur (ex. « entre 10 et 50 k€ ») ? Proposé : « Montant A » seul.
8. **[Répondu le 2026-11-18, D-256 : « Non, inutile »]** Masquer aussi quand l'IA tourne **sur le PC** (Ollama, LM Studio) ? Proposé : non (rien ne sort du PC).
9. **[Répondu le 2026-11-18, D-256 : « Oui, les masquer »]** Masquer aussi les **adresses postales** ? Proposé : oui quand elles sont reconnues, sans promettre de toutes les trouver.
10. **[Répondu le 2026-11-18, D-256 : « Tous les champs » (champ « personne » compris) — à appliquer par une relance d'IA-ANON]** Quels champs l'assistant peut-il remplir ? Un champ « personne » est-il permis ? Proposé : seulement les textes (court et long) ; aucun champ « personne ».
11. **[Répondu le 2026-11-18, D-256 : « Je vérifie d'abord » (brouillon, relu et validé par une personne)]** Où poser une formule proposée par l'IA : brouillon du Studio, ou colonne calculée d'une vue ? Proposé : brouillon du Studio.
12. **[Répondu le 2026-11-18, D-256 : « Oui, ça me va »]** En équipe, la marque « rempli par l'assistant » reste propre au PC qui l'a faite. Cela vous convient-il ? Proposé : oui.

**Présentations (FMT-PPTX2)** — UC-28.
13. **[Répondu le 2026-11-18, D-256 : « Pas maintenant »]** Faut-il un bouton « Exporter une copie sans repères (.pptx) » ? Il demande une méthode nouvelle. Proposé : non construit
    pour l'instant ; le guide dit la limite.

**Microsoft 365 (CONN-M365-2)** — UC-39, UC-32.
14. **[Répondu le 2026-11-18, D-256 : « Word ou page web »]** Compte rendu joint au courriel : Word seulement, ou le choix entre Word et page web ? Proposé : Word, page web en second choix.
15. **[Répondu le 2026-11-18, D-256 : « Seulement le sien »]** Un responsable de projet voit-il les comptes Microsoft 365 des autres personnes du poste (adresses comprises), ou
    seulement le sien ? Proposé : seulement le sien ; l'Administrateur voit tout.
16. **[Répondu le 2026-11-18, D-256 : « Prévenir avant » — avertissement avant l'envoi de la voix, à appliquer par une relance d'IA-ANON]** **IA (IA-ANON)** : la transcription en ligne envoie la voix, donc les noms prononcés, sans masquage possible. La réserver
    au moteur du PC, ou seulement le dire avant l'envoi ? Proposé : rien ne change pour l'instant, la limite est écrite au guide.

**Questions des relectures des études et d'IA-ANON (2026-11-19)** — toutes répondues.
17. **[Répondu le 2026-11-19, D-256 : « Non, anonymat total »]** Sondage « anonyme » : l'organisateur peut-il savoir qui a envoyé un fichier ?
    → Aucune réponse par fichier dans un sondage anonyme.
18. **[Répondu le 2026-11-19, D-256 : « Non il faut créer son propre tableau blanc du coup tu reprends ce qui fonctionne et on améliore »]**
    Tableau blanc (Excalidraw : licences et failles) → tableau blanc construit par nous, composants libres relus.
19. **[Répondu le 2026-11-19, D-256 : « Ajouter souligné et liens »]** Éditeur riche : format des descriptions → souligné et liens ajoutés.
20. **[Répondu le 2026-11-19, D-256 : « Oui, 4 lettres et + »]** IA : nom de famille seul d'une personne connue masqué (4 lettres et plus).

## Ajoutés par l'intégration de D-256 (2026-11-19, D-257)

Questions restées ouvertes dans les chantiers intégrés. **Rien n'est bloqué** : le choix prudent écrit ci-dessous est appliqué en
attendant votre réponse (rang (b), peut attendre).

**IA sans données nominatives (IA-ANON)** — UC-41.
21. **[Répondu le 2026-11-19, D-257 : « Non, ça suffit »]** Faut-il une case d'accord propre au **remplissage d'un champ** et à la **demande de formule** (aujourd'hui, ils passent sous
    l'accord « Projet » ou « Administration » de la connexion) ? Appliqué : pas de case de plus.
22. **[Répondu le 2026-11-19, D-257 : « Oui, masquer »]** **Montant connu écrit sans devise** : tout nombre égal à un montant d'une ligne budgétaire du projet est masqué, même hors
    budget (« 50 » dans « 50 jours » si une ligne vaut 50). Appliqué : ce masquage prudent.
23. **[Répondu le 2026-11-19, D-257 : « Non, l'ouvrir » — suite à ouvrir : le champ « référence » rempli par l'assistant, liste des éléments envoyée masquée]** **Champ qui désigne un autre élément** (« référence ») : le remplir demanderait d'envoyer à l'IA la liste des autres éléments
    (masquée). Appliqué : ce champ n'est pas rempli par l'assistant, et l'écran le dit.
24. **IA de ce poste** : rien n'est masqué ; une réponse qui contient un texte en forme d'étiquette (« Personne 1 ») est refusée,
    pour ne jamais écrire une étiquette dans un champ. Appliqué : ce refus.

**Décisions prises par la coordination pendant l'intégration (à revoir si vous le souhaitez)**
25. **[Répondu le 2026-11-19, D-257 : « Oui, ça me va »]** **Nom de famille seul** : seul le dernier mot du nom est pris pour le nom de famille, sauf écriture « MARTIN Jean » ou
    « Martin, Jean ». Un nom enregistré « Martin Jean » sans capitales fait prendre « Jean » pour le nom de famille (limite écrite
    au guide : écrire « MARTIN Jean »). Raison : masquer chaque mot faisait disparaître « chef », « projet » ou « test » de tous les
    textes envoyés dès qu'un compte s'appelait « Chef Projet ».
26. **[Répondu le 2026-11-19, D-257 : « Oui, ne pas exporter »]** **Présentation illisible** : une présentation qu'on ne peut pas ouvrir n'est pas exportée (on ne peut pas vérifier qu'elle ne
    porte pas de repères) ; le message le dit. Une présentation lisible sans repère sort comme avant, quelle que soit sa taille.
27. **[Répondu le 2026-11-19, D-257 : « Oui, corriger » — correction à ouvrir dans la zone de la sauvegarde]** **Export anonymisé** : les adresses des destinataires des courriels envoyés (Microsoft 365 et messagerie) restent en clair dans
    l'export anonymisé ; c'est écrit comme limite au guide. Une correction du côté de la sauvegarde est à ouvrir.

## Ajoutés par le moment A de D-258 (2026-11-19)

Questions posées avant le lancement des suites de D-257 (réponses par boutons dans la conversation).

**Schémas (SCHEMAS)** — UC-16, UC-21.
1. **[Répondu le 2026-11-19, D-258 : « React Flow (Recommandé) »]** Carte d'idées : React Flow (commun avec la procédure) ou Mind Elixir ?
2. **[Répondu le 2026-11-19, D-258 : « Schéma simple (Recommandé) »]** Procédure : schéma simple (étapes, décisions, couloirs) ou BPMN normé ?
3. **[Répondu le 2026-11-19, D-258 : « il faut les deux ou alors j'ai pas compris la question »]** Carte d'idées reliée aux tâches :
   carte libre d'abord, ou reliée dès le début ? → Lecture de la coordination : les deux dès la première tranche (une branche
   reste libre ou désigne une tâche existante ; on peut créer une tâche depuis une branche) ; la hiérarchie de sous-tâches vient
   avec BAO-2. À corriger si ce n'est pas ce que vous vouliez.

**Gantt (GANTT-LIENS)** — UC-16, UC-20.
4. **[Répondu le 2026-11-19, D-258 : « Non, seulement repousser (Recommandé) »]** Quand une tâche est avancée, ses suivantes
   avancent-elles aussi toutes seules ? → Non : les suivantes ne sont repoussées que si un lien n'est plus respecté ; avancer reste
   un geste volontaire.

**Sondages (SONDAGES)** — UC-22.
5. **[Répondu le 2026-11-19, D-258 : « Oui, les afficher (Recommandé) »]** Limites de l'anonymat contre l'organisateur qui tient
   l'urne (il voit qui passe, peut recopier des bulletins papier ; réponse unanime ou commentaire reconnaissable), écrites à
   l'écran et au guide.
6. **[Répondu le 2026-11-19, D-258 : « Oui (Recommandé) »]** En équipe, les bulletins d'un sondage anonyme restent sur le seul
   poste qui a ouvert l'urne, et seul ce poste clôt (poste perdu avant la clôture = bulletins perdus, écrit à l'écran).
7. Seuil avant de montrer une synthèse anonyme : appliqué : 5 réponses, par sondage **et par question**, réglable vers le haut.
8. Synthèse anonyme visible seulement après la clôture, sans réouverture : appliqué : oui (une copie du sondage reste possible).
9. Réponses nominatives dans le fichier du projet : appliqué : oui ; réponses anonymes jamais ; la synthèse toujours.
10. Conservation : appliqué : réponses nominatives gardées (suppression manuelle) ; **bulletins anonymes bruts supprimés à la
    clôture**.
11. Lecture des réponses nominatives une à une : appliqué : seulement qui peut modifier le projet ; les autres voient la synthèse.
12. Commentaires libres en anonyme : appliqué : permis avec avertissement, montrés seuls dans un ordre mélangé, sous le seuil par
    question, jamais envoyés à une IA.

**IA, champ « référence » (IA-REF)** — UC-41.
13. **[Répondu le 2026-11-19, D-258 : « Accepter, avec mention (Recommandé) »]** Les titres des autres éléments partent à l'IA ;
    seuls les noms, montants et coordonnées connus du poste sont masqués ; l'aperçu le dit (« relisez la liste »).
14. Borne de la liste envoyée : appliqué : 200 éléments du type visé, les plus récemment modifiés, titres coupés à 120 signes
    après masquage ; l'aperçu le dit.

**Éditeur de texte (EDITEUR)** — UC-16.
15. **[Répondu le 2026-11-19, D-258 : « Oui, avec un avertissement »]** Les adresses `http://` deviennent des liens ; leur
    confirmation dit « adresse non chiffrée ».

**Export anonymisé (SAV-ANON-COURRIELS)** — UC-03, UC-39.
16. Libellé d'un compte (Microsoft 365, messagerie, connexion) : appliqué : remplacé partout (le guide conseille un libellé
    distinctif).
17. Objet d'un courriel envoyé : appliqué : gardé, noms connus et adresses masqués (un nom inconnu de l'espace reste).
18. Noms venus de Jira ou Trello rangés en texte (auteur, responsable) : appliqué : limite écrite dans ce chantier ; traitement
    dans un chantier à part.

**Gantt (GANTT-LIENS)** — UC-16, UC-21.
19. Jours du décalage : appliqué : ceux de la personne responsable du successeur, sinon ceux de l'équipe avec mention.
20. Portefeuille, lien typé : appliqué : « supprimé », « annulé » et « en retard » gardés, dates non comparées ; mention à l'écran.
21. Repoussement des successeurs : appliqué : seulement depuis le Gantt (les autres vues ne repoussent rien).

**Schémas (SCHEMAS)** — UC-16, UC-21.
22. Mention « React Flow » à l'écran : appliqué : gardée, sans abonnement, libellé en français, aucune ouverture de page.

## Choix du 2026-11-19 sur la boîte à outils (D-259)

Réponses par boutons dans la conversation, mot pour mot : outils primordiaux (★★★) : « Sous-tâches (WBS),Temps et
ressources,Météo et budget complet,Courriel et marchés » ; outils utiles (★★) : « RAID et changements,Parties prenantes,
livrables,Exports et portefeuille,Duplication, agile, alertes » ; partage avec l'équipe et grille complète des droits : « on
verra une fois tout le reste terminé » ; outils secondaires (★) : « Maintenant aussi ». Libellés des options cochées, tels que posés : « Temps et ressources » = BAO-4 + BAO-5 ; « Météo et budget complet » = BAO-7 + BAO-8 ; « Courriel et marchés » = BAO-9 + BAO-10 ; « RAID et changements » = BAO-11 + BAO-15 ; « Parties prenantes, livrables » = BAO-12 + BAO-13 ; « Exports et portefeuille » = BAO-16 + BAO-17 ; « Duplication, agile, alertes » = « BAO-18 + BAO-19 + BAO-21 (+ BAO-14 recette) » (la recette est donc choisie) ; outils secondaires = analyse SWOT/Ishikawa (BAO-22), valeur acquise (BAO-24), petits compléments (BAO-26), congés avec motif (BAO-27). Fiches en préparation au moment A de
D-259 ; BAO-1 attend la validation humaine de la méthode de pilotage d'exemple ((a) n° 8 et (b) n° 14 de l'ordre du jour).

Réponses du 2026-11-19 sur quatre outils de la boîte à outils (D-259, par boutons, mot pour mot) :
1. **[Répondu : « Sans motif, sur un poste »]** Congés (BAO-27) : demande et validation entre comptes d'un même poste, toujours
   sans motif (« jamais de motif » de D-136 gardé) ; rien ne passe entre postes tant que le partage en équipe est reporté.
2. **[Répondu : « Oui, elle compte (Recommandé) »]** Répétition d'une action à statuts (BAO-18) : l'action suivante est une vraie
   action du projet (avancement, retards, rappels, tableau de bord) ; l'action terminée reste visible ; rien n'est créé sans le
   geste d'une personne.
3. **[Répondu : « Non, garder « avec modèle » (Recommandé) »]** Compte rendu en PDF (BAO-16) : le choix d'octobre (REV-RE-4,
   « avec un modèle ») reste ; pas de PDF simple sans modèle.
4. **[Répondu : « Oui, « inscrit par » (Recommandé) »]** Visa d'un document (BAO-21) : la personne qui a ouvert le circuit peut
   inscrire le visa reçu d'un relecteur sans compte, marqué « inscrit par », source obligatoire ; un relecteur qui a un compte
   vise toujours lui-même.

Les autres questions des fiches de D-259 gardent la proposition prudente écrite dans chaque fiche (section « Questions au
propriétaire ») en attendant votre réponse ; elles ne bloquent aucun lancement.

## Ajoutés par l'intégration de D-258 et D-259 (2026-11-20, D-260)

Intégration des 25 chantiers des vagues D-258 et D-259 sur la branche `integ-g54`. Vérification complète faite sur le produit assemblé (têtes `dc298f39` puis `1d3fc579`, sous Linux ; voir `docs/STATUS.md` et D-260). Les questions ci-dessous restent ouvertes : rien n'y est dit décidé à la place du propriétaire. Chaque question reste ouverte avec le choix prudent déjà appliqué (rang (b), peut attendre) ; sources : sections « Questions au propriétaire » des fiches et journaux des relances 1 à 3.

**Réponses reçues du propriétaire (D-260), recopiées mot pour mot**

1. **[Répondu le 2026-11-19, D-260 : « Garder et prévenir »]** Sondage anonyme encore ouvert et sauvegarde complète du poste de l'urne (SONDAGES, question 7 et défaut B1 de la relecture) : les bulletins bruts restent dans la sauvegarde complète. Appliqué : avertissement à l'écran de sauvegarde et au guide ; l'export (ordinaire et anonymisé) garde l'exclusion (`STATION_ONLY_TABLES`).
2. **[Répondu le 2026-11-19, D-260 : « Garder et le dire (Recommandé) »]** Demandes d'absence (BAO-27, question 4) dans la sauvegarde complète. Appliqué : elles y restent, l'écran de sauvegarde et le guide le disent ; jamais dans l'export.
3. **[Répondu le 2026-11-19, D-260 : « Garder (Recommandé) »]** Taux d'une personne retirée de la liste des personnes (BAO-5, question 5). Appliqué : il n'est plus affiché ni appliqué, et n'est pas effacé.
4. **[Répondu le 2026-11-19, D-260 : « Non, lecture seule (Recommandé) »]** Un compte Observateur peut-il saisir ses propres temps passés (BAO-4, question 1) ? Appliqué (relance 2 de BAO-4) : `timesheets.set` et `timesheets.setRemaining` sont réservés aux comptes qui modifient les éléments du projet.
5. **[Répondu, D-260 : « Menu « Plus » (Recommandé) »]** Barre d'onglets d'un projet (question posée le 2026-11-19) : « Les onglets principaux restent visibles ; les autres vont dans un menu « Plus » au bout de la barre. Tout reste accessible et la barre tient sur une ligne. Petit chantier d'interface à lancer. » → chantier ONGLETS-PLUS (fiche `docs/chantiers/ONGLETS-PLUS.md`).
6. **[Répondu le 2026-11-20, D-260 : « En deux temps (Recommandé) »]** Coût du menu « Plus » (environ 160 essais e2e à adapter) : « D'abord une petite aide d'essai partagée, intégrée seule (les autres chantiers l'adoptent tout de suite) ; ensuite la barre avec le menu « Plus ». »
7. **[Répondu le 2026-11-20, D-260 : « Trait à la place (Recommandé) »]** Quand la place manque, intitulés des familles d'onglets : « Sur un écran étroit, l'intitulé de famille devient un simple trait : environ deux onglets de plus restent visibles. »
8. **[Répondu le 2026-11-20, D-260 : « Ordre proposé (Recommandé) »]** Onglets visibles en priorité : « Onglet ouvert, puis Tableau de bord, vues de travail (Liste, Kanban…), Réunions, Documents, Fiche projet, Étapes et jalons, Historique, puis le reste, tant que ça tient sur la ligne. »

**À confirmer à la suite de ces réponses**

9. **[Répondu le 2026-11-20, D-261 : « Oui, ses propres temps »]** **Valideur et temps passés (BAO-4).** Option choisie : « Un Valideur saisit ses temps à lui (pas ceux des autres), même sans droit de modifier les éléments. » Mise en œuvre confiée à la relance 3 de BAO-4 (lancée le 2026-11-20). Texte de la question, tel que relevé à l'intégration : Depuis la réponse « Observateur » (n° 4), le rôle prédéfini « Valideur » (qui ne tient que le droit de passer un élément d'un état à l'autre) ne saisit plus de temps passés : conséquence de la règle, non demandée telle quelle au propriétaire (relance 2 et relecture de suivi de BAO-4) ; à confirmer. Appliqué en attendant : lecture seule pour ce rôle ; les autres règles (chacun voit les siens, le Responsable saisit pour une autre personne) inchangées. Point voisin : `timesheets.setFor` reste dans le groupe « Budget et charge » ; un rôle sur mesure qui tiendrait ce droit sans celui d'écrire les éléments saisirait encore pour autrui (aucun rôle prédéfini n'est dans ce cas).
10. **Fichiers `.posprojet` d'avant la mise à jour (information).** Un fichier de projet fait avant une migration nouvelle (`core.0018`, `core.0019`, `workcal.0005`, `surveys.0001`, `analyses.0001`, `portfolio.0002`…) est refusé par un poste à jour : règle générale du fichier du projet, constatée à la relecture, pas une régression ; à dire au propriétaire ; une tolérance des migrations additives serait une décision de coordination (à vérifier).

**Décisions prises en attendant par l'export anonymisé (journal de SAV-ANON-COURRIELS, intégration D-260 ; six passages de l'orchestrateur, le dernier relu « conforme »)**

11. `sync_ops.params` retiré de l'export anonymisé pour toute opération jamais envoyée (pas seulement les taux et les temps) ; la base du poste, la sauvegarde complète et l'export complet gardent ces paramètres (zone SD).
12. Montant d'un taux et empreinte d'un nom (`resources_rates.amount`, `resources_known_people.name_key`) rendus vides, la ligne est gardée.
13. Titre d'une partie prenante remplacé **partout** où il est écrit, quelle que soit sa forme (nom d'une personne ou d'un groupe), sous le même pseudonyme (décision de l'orchestrateur après la relecture du deuxième passage : le plus strict) ; un titre fait d'un seul signe, d'un nombre d'un à trois chiffres ou d'un petit mot courant n'est remplacé que là où il sert de titre ; un titre fait de mots courants (« Le Maire ») fait remplacer ces mots partout où ils se suivent.
14. Matricule ou téléphone servant d'identifiant remplacé partout (même effet que la question 4 de SAV-ANON) ; le nom du répondant d'un sondage est lié au compte du répondant, sauf si c'est le compte de l'exportateur.

**Questions encore ouvertes des 25 fiches** (chantier, question, proposition prudente appliquée en attendant)

*Export anonymisé (SAV-ANON-COURRIELS)* — UC-03, UC-39.
15. SAV-ANON Q1 : libellé d'un compte ou d'une connexion (Microsoft 365, messagerie, Jira, Trello) remplacé partout ou seulement dans sa colonne ? Appliqué : partout (un libellé fait d'un mot courant, « Outlook », fait remplacer ce mot ; le guide conseille un libellé distinctif).
16. SAV-ANON Q2 : objet d'un courriel envoyé gardé ou remplacé en entier ? Appliqué : gardé, noms connus et adresses masqués (un nom inconnu de l'espace reste).
17. SAV-ANON Q3 : noms venus de Jira ou Trello (auteur, responsable rangés en texte) laissés ou relevés comme noms ? Appliqué : laissés, limite écrite au guide et à l'inventaire.
18. SAV-ANON Q4 : identifiant de connexion qui n'est pas une adresse (`h.lemoine`, `admin`) remplacé partout ou seulement dans son JSON ? Appliqué : partout (un identifiant fait d'un mot courant fait remplacer ce mot).
19. SAV-ANON Q5 : forme des adresses fictives. Appliqué : `personne-N@anonyme.invalid` (à confirmer).

*IA, champ « référence » (IA-REF)* — UC-41.
20. IA-REF Q1 : borne de la liste envoyée pour un champ « référence ». Appliqué : 200 éléments du type visé, les plus récemment modifiés, dit à l'aperçu (déjà inscrite en n° 14 du moment A de D-258 comme appliquée).
21. IA-REF Q2 : un nom inconnu du poste, écrit dans un titre de la liste, n'est pas masqué (jusqu'à 200 titres, donc jusqu'à 200 noms en clair si le type visé a des titres qui sont des noms). Appliqué : accepté avec la mention fixe de l'aperçu (la mention a reçu « Accepter, avec mention (Recommandé) », n° 13 du moment A de D-258 ; la relecture demande de redire le risque des noms).
22. IA-REF Q3 : « Annuler » quand l'élément désigné avant a été supprimé depuis. Appliqué : refus, rien n'est écrit ; la personne choisit la valeur à la main.

*Sondages (SONDAGES)* — UC-22. (Les questions 7 et 8 de la fiche ont reçu une réponse en D-258, n° 5 et 6 du moment A.)
23. SONDAGES Q1 : seuil des petits groupes. Appliqué : 5, par sondage et par question, réglable vers le haut seulement (la migration porte la garde `threshold >= 5`).
24. SONDAGES Q2 : synthèse anonyme visible seulement après la clôture, sans réouverture. Appliqué : oui (une copie du sondage reste possible).
25. SONDAGES Q3 : réponses nominatives dans le fichier du projet donné ou relayé. Appliqué : oui ; réponses anonymes jamais ; synthèse toujours.
26. SONDAGES Q4 : conservation des réponses brutes. Appliqué : nominatives gardées (suppression manuelle) ; bulletins anonymes bruts supprimés à la clôture.
27. SONDAGES Q5 : qui lit les réponses nominatives une à une. Appliqué : seulement qui peut modifier le projet ; les autres voient la synthèse.
28. SONDAGES Q6 : commentaires libres en anonyme. Appliqué : permis avec avertissement, montrés seuls dans un ordre mélangé, jamais envoyés à une IA.
29. SONDAGES Q9 : commentaires d'un sondage nominatif : qui lit le projet lit les textes sans les noms. Appliqué : oui ; autre voie : textes réservés à qui peut modifier le projet.
30. SONDAGES Q10 : clôture sous le seuil. Appliqué : aucune synthèse, bulletins supprimés, pas de réouverture, une confirmation avec la phrase « Sous N réponses, aucune synthèse ne sera montrée » (autre voie : refuser de clore sans seconde confirmation).

*Éditeur de texte (EDITEUR)* — UC-16. (La question 1, adresses `http://`, a reçu « Oui, avec un avertissement » en D-258.)
31. EDITEUR Q2 : où ouvre-t-on un lien d'une carte ? Appliqué : ouverture directe sur l'éditeur ; un lien s'ouvre par Ctrl+K puis « Ouvrir le lien actuel » (autre voie : afficher la description en lecture d'abord).
32. EDITEUR Q3 : une image écrite `![texte](adresse)` reste du texte, sans lien. Appliqué : oui.

*Schémas (SCHEMAS)* — UC-16, UC-21.
33. SCHEMAS Q1 : mention « React Flow » à l'écran (déjà n° 22 du moment A de D-258). Appliqué : gardée, sans abonnement, libellé français, aucune ouverture de page.
34. SCHEMAS Q2 : carte reliée aux tâches, lecture de la réponse « il faut les deux » (déjà n° 3 du moment A de D-258). Appliqué : branche libre, tâche existante ou tâche créée depuis une branche (ajout retirable).
35. SCHEMAS Q3 : export pour Visio : le `.vsdx` garde nœuds, liens et libellés mais pas le dessin. Appliqué : suffisant ; un export fidèle serait un travail en plus.
36. SCHEMAS Q4 : un type « Schéma » dans les méthodes fournies ? Appliqué : non (choix de méthode, rien ajouté).

*Gantt (GANTT-LIENS)* — UC-16, UC-20, UC-21.
37. GANTT-LIENS Q1 : jours du décalage (déjà n° 19 du moment A de D-258). Appliqué : ceux de la personne responsable du successeur, sinon ceux de l'équipe avec mention.
38. GANTT-LIENS Q2 : portefeuille et liens typés (déjà n° 20). Appliqué : « supprimé », « annulé » et « en retard » gardés, dates non comparées pour un lien autre que « fin → début, 0 jour ».
39. GANTT-LIENS Q3 : où le repoussement s'applique (déjà n° 21). Appliqué : seulement depuis le Gantt.
40. GANTT-LIENS Q4 : lien « début → fin » sans décalage. Appliqué : S peut finir la veille du début de P (même lecture des instants que « fin → début ») ; autre voie : un jour de chevauchement obligatoire.
41. GANTT-LIENS Q5 : retard déjà là quand on touche un prédécesseur. Appliqué : chaque lien qui part d'un élément déplacé est respecté, un successeur déjà en retard est donc repoussé aussi, jamais avancé.
42. GANTT-LIENS Q6 : lien ajouté ou changé dans le Gantt. Appliqué : seul ce lien est suivi depuis le prédécesseur ; les autres ne sont pas rouverts.
43. **GANTT-LIENS Q7 (règle de départage).** Même lien posé sur deux postes : lequel garder ? Appliqué : le lien de plus petit identifiant reste (avec son type et son décalage), sans lien avec l'heure ; un retrait efface, pour la même paire, tout lien posé au plus tard à son heure ; un lien posé après le retrait reste ; parmi les liens restants, le plus petit identifiant reste. Autre voie : garder le premier reçu par le point (changement de la synchronisation, zone SD). Dépend des heures des postes.

*Sous-tâches (BAO-2)* — UC-06, UC-16, UC-18, UC-42.
44. BAO-2 Q1 : charge d'un parent. Appliqué : cumul = somme des sous-éléments, valeur propre du parent montrée à côté avec mention de l'écart (un parent chargé dont les sous-éléments sont chargés est encore compté deux fois dans l'onglet « Charge » : limite écrite).
45. BAO-2 Q2 : dates d'un parent. Appliqué : calculées et montrées, jamais écrites.
46. BAO-2 Q3 : avancement d'un parent. Appliqué : part des sous-éléments sans enfants terminés, annulés exclus ; part pondérée par la charge montrée en plus si la méthode suit la charge.
47. BAO-2 Q4 : supprimer un parent. Appliqué : permis, les sous-éléments remontent à la racine avec « parent supprimé » ; restaurer le parent les remet en place.
48. BAO-2 Q5 : quels éléments peuvent avoir un parent. Appliqué : tout élément du même projet, quel que soit son type.
49. BAO-2 Q7 : où voir l'arbre. Appliqué : bascule « Liste » / « Arbre » dans chaque vue Liste, liste par défaut.
50. BAO-2 Q8 : élément annulé qui a des sous-éléments. Appliqué : chaque élément annulé est hors des cumuls pour lui-même ; ses sous-éléments vivants comptent encore dans les cumuls de ses ancêtres. (La question 6, 10 niveaux au plus, est une décision de la coordination.)

*Temps passés (BAO-4)* — UC-18.
51. BAO-4 Q1 (reste de la question) : qui saisit et qui voit les temps d'une personne. Appliqué : chacun voit les siens ; le Responsable de projet et l'Administrateur saisissent pour une personne du projet et voient tout ; les autres comptes voient le total cumulé par élément ; l'Observateur ne saisit pas (n° 4).
52. BAO-4 Q2 : reste à faire calculé ou réestimé. Appliqué : calculé (prévu − réalisé, jamais négatif) tant que personne ne l'a réestimé ; la réestimation passe avant.
53. BAO-4 Q3 : valider les feuilles de temps. Appliqué : aucune validation ; un temps saisi compte tout de suite.
54. BAO-4 Q4 : reste à faire d'un élément en retard. Appliqué : compté « non planifié », dit à l'écran.
55. BAO-4 Q5 : note libre par temps saisi. Appliqué : non (minimisation).
56. BAO-4 Q6 : qui peut rattacher une personne de la liste à un compte (aujourd'hui tout responsable de projet, sans trace au Journal). Appliqué : rien de changé hors du chantier ; l'écran dit pour quelle personne il saisit et le serveur refuse si le rattachement a changé.
57. BAO-4 Q7 : le Journal du projet dit-il à tout lecteur qui a saisi des temps et pour qui ? Appliqué : oui, une ligne par enregistrement, sans jour ni quantité.
58. BAO-4 Q8 : total du tableau, élément annulé. Appliqué : son prévu et son réalisé entrent dans les totaux, il n'a ni reste ni écart.
59. BAO-4 Q9 : saisie sur un élément terminé ou annulé. Appliqué (le plus strict) : refusée, à l'écran et par appel direct ; il faut rouvrir l'élément.

*Ressources (BAO-5)* — UC-18, UC-21. (La question 5, taux d'une personne retirée, a reçu « Garder (Recommandé) », n° 3.)
60. BAO-5 Q1 : taux par personne ou par profil. Appliqué : un taux par personne, un seul en vigueur, sans date d'effet.
61. BAO-5 Q2 et 2 bis : qui voit les taux et tout coût (par personne, par élément, total du projet). Appliqué : l'Administrateur et le Responsable de projet seulement ; les autres voient la charge.
62. BAO-5 Q3 : compétences dans la fiche ressource. Appliqué : non construites (minimisation).
63. BAO-5 Q4 : l'export anonymisé garde-t-il les taux ? Appliqué : non, le montant est retiré ; affectations sous pseudonyme.
64. BAO-5 Q6 : part d'une personne retirée de la liste. Appliqué : reste comptée dans la charge, « sans ressource » et sans coût.
65. BAO-5 Q7 : l'événement d'une affectation nomme les personnes et leurs parts (historique du poste, lecteurs de l'élément). Appliqué : écrit ; autre voie : « Affectations de A-1 modifiées ».

*Météo et rapport (BAO-7)* — UC-15, UC-21, UC-29.
66. BAO-7 Q1 : météo, niveaux, mots et qui la pose. Appliqué : trois niveaux (« Bon », « À surveiller », « En difficulté »), symbole et mot, posée par une personne qui peut modifier le projet, jamais calculée.
67. BAO-7 Q2 : rapport de comité comme texte de plus dans « Communications ». Appliqué : oui, dix-septième texte, brouillon à valider.
68. BAO-7 Q3 : diaporama de comité neutre ou modèle de l'organisation. Appliqué : présentation neutre générée par le produit.

*Budget complet (BAO-8)* — UC-18.
69. BAO-8 Q1 : atterrissage sans montant saisi. Appliqué : le plus grand de prévu, engagé et réalisé, champ « Atterrissage » facultatif.
70. BAO-8 Q2 : plusieurs années. Appliqué : année civile de la date de chaque ligne ; pas d'enveloppe annuelle.
71. BAO-8 Q3 : nature (investissement, fonctionnement) et forme de l'export ; montants écrits en texte dans le classeur (brique commune). Appliqué : champ liste de la méthode ; une feuille par blocs ; texte.
72. BAO-8 Q4 : « reste à faire » du budget. Appliqué : reste à engager, reste à payer montré à côté.

*Envoi par courriel (BAO-9)* — UC-25, UC-32, UC-39. (La question 1 est retirée.)
73. BAO-9 Q2 : envoi quand il reste une valeur « à compléter ». Appliqué : envoi bloqué avec la liste des valeurs manquantes (« Copier » reste permis).
74. BAO-9 Q3 : liste de destinataires gardée par communication. Appliqué : non.
74 bis. BAO-9-D7 : adresses des destinataires dans le résumé d'envoi (`sent`, `send_failed`) de la messagerie du projet au Journal. Appliqué : gardées, comme D-255 (« Adresses complètes ») pour Microsoft 365 ; choix de la coordination par analogie, 2026-12-04 (à confirmer).

*Marchés et achats (BAO-10)* — UC-08, UC-15, UC-18.
75. BAO-10 Q1 : commandes et factures liées à une ligne budgétaire qui a déjà un montant saisi. Appliqué : pièces montrées à côté, valeur saisie jamais remplacée, alerte d'écart.
76. BAO-10 Q2 : fournisseurs communs à tous les projets. Appliqué : un type « Fournisseur » par projet, aucun annuaire partagé.
77. BAO-10 Q3 : marché qui sert plusieurs projets. Appliqué : un marché appartient à un projet ; un autre le cite par un lien ordinaire.

*RAID (BAO-11)* — UC-15, UC-16, UC-17, UC-35.
78. BAO-11 Q1 : « registre des problèmes » d'office dans les méthodes fournies. Appliqué : non, exemple à ajouter dans le Studio ; aucune méthode fournie changée.

*Parties prenantes (BAO-12)* — UC-07, UC-08, UC-09, UC-16.
79. BAO-12 Q1 : coordonnées dans le registre. Appliqué : non dans l'exemple recommandé (minimisation).
80. BAO-12 Q2 : règle « un seul A » de la RACI. Appliqué : avertissement, jamais un refus.
81. BAO-12 Q3 : qui voit influence et intérêt. Appliqué : droits ordinaires du type d'élément.
82. BAO-12 Q4 : reprise des appréciations d'un autre projet. Appliqué : titre et personne repris ; appréciations reprises seulement sur choix explicite.

*Modèles de livrables (BAO-13)* — UC-22 à UC-25.
83. BAO-13 Q1 : jusqu'où va le « bilan généré ». Appliqué : étape 1 seulement (fiche projet et listes d'éléments) ; étapes, jalons et chiffres avec l'étape 2, si demandée.

*Recette (BAO-14)* — UC-11, UC-16, UC-20, UC-25.
84. BAO-14 Q1 : réserves d'une décision de jalon suivies une à une. Appliqué : non, l'onglet les cite en lecture.
85. BAO-14 Q2 : forme de la réserve (pack SCR-P, point 15 déjà ouvert). Appliqué : l'exemple reprend la forme du type « Réserve » du pack, marquée « exemple, à valider ».

*Changements (BAO-15)* — UC-16, UC-18, UC-19, UC-20.
86. BAO-15 Q1 : impacts réglés dans la méthode fournie « par phases ». Appliqué : non, réglage au Studio ; aucune méthode fournie changée.
87. BAO-15 Q2 : report au budget. Appliqué : ligne budgétaire nouvelle, montant prévu = impact, annulable ; enveloppe jamais changée (étape 4, non livrée).
88. BAO-15 Q3 : report au planning et jalons d'étape. Appliqué : non, jalons en lecture (étape 3, non livrée).
89. BAO-15 Q4 : « date réelle de fin ». Appliqué : déduite de l'historique, en lecture seule.
90. BAO-15 Q5 : unité de l'impact sur le délai. Appliqué : jours de travail.

*Portefeuille (BAO-17)* — UC-21, UC-36, UC-42.
91. BAO-17 Q1 : critères proposés d'office. Appliqué : aucun.
92. BAO-17 Q2 : les notes d'un projet voyagent-elles avec son fichier. Appliqué : non.
93. BAO-17 Q3 : garder l'arbitrage retenu. Appliqué : non ; l'arbitrage se consigne comme une décision.

*Duplication et répétition (BAO-18)* — UC-04, UC-05, UC-16, UC-36, UC-42. (La question 1, élargie, a reçu « Oui, elle compte (Recommandé) » en D-259.)
94. BAO-18 Q2 : dupliquer un projet qu'on n'a pas en propre (prêté, copie partielle, copie rendue). Appliqué : refusé.
95. BAO-18 Q3 : galerie de modèles de projet. Appliqué : non ; un projet clos ou archivé sert de modèle.

*Agile (BAO-19)* — UC-07, UC-11, UC-16.
96. BAO-19 Q1 : burndown, périmètre. Appliqué : (a) éléments et points actuels du sprint, phrase sous le graphique.
97. BAO-19 Q2 : bloc agile d'office dans les méthodes fournies. Appliqué : non, par l'emplacement « Suivi agile » du Studio.
98. BAO-19 Q3 : nom de l'onglet. Appliqué : « Suivi des sprints ».

*Notifications et visa (BAO-21)* — UC-16, UC-27, UC-36, UC-37, UC-42. (La question 1 a reçu « Oui, « inscrit par » (Recommandé) » en D-259 ; les questions 2 et 3 sont retirées.)
99. BAO-21 Q4 : « Pour vous » change-t-il le nombre du bouton « Rappels » ou la notification de bureau ? Appliqué : non, compteur distinct « Pour vous N ».
100. BAO-21 Q5 : mots du visa. Appliqué : « Favorable », « Favorable avec réserves », « Défavorable » ; motif obligatoire pour les deux derniers (étape 3, non livrée).
101. BAO-21 Q6 : compte qui ne lit qu'une partie d'un projet. Appliqué : « Pour vous » saute ce projet et le dit ; à trancher avant l'étape 3.

*Analyses (BAO-22)* — UC-17, UC-18, UC-19.
102. BAO-22 Q1 : Ishikawa et matrice en tableau ou en dessin. Appliqué : tableaux.
103. BAO-22 Q2 : où voir les analyses. Appliqué : onglet « Analyses » dans chaque projet, groupe « Pilotage ».
104. BAO-22 Q3 : Pareto, plus de 50 catégories. Appliqué : comptage refusé tout de suite avec une phrase, rien n'est regroupé.
105. BAO-22 Q4 : historique d'une modification, garder le nouveau contenu ou le résumé seul. Appliqué : contenu nouveau gardé dans `changes` (64 Kio au plus) ; proposition à confirmer : résumé seul, à vérifier avec le responsable de SD.

*Compléments (BAO-26)* — UC-09, UC-15, UC-16, UC-18.
106. BAO-26 Q1 : estimation à trois points et type « Jalon » dans les méthodes fournies. Appliqué : non, aide du Studio.
107. BAO-26 Q2 : glisser une date dans le calendrier. Appliqué : seule la date change ; bouton « Repousser les suivantes ».
108. BAO-26 Q3 : lissage de la charge. Appliqué : propose dans les marges ; ce qui repousse la fin est montré à part, décoché.

*Congés (BAO-27)* — UC-03, UC-18, UC-36, UC-37.
109. BAO-27 Q1 : qui valide une demande d'absence. Appliqué : un Administrateur, ou le responsable (N+1) du compte.
110. BAO-27 Q2 : la demande est-elle obligatoire. Appliqué : non.
111. BAO-27 Q3 : qui voit qu'une demande a été faite, retirée ou refusée. Appliqué : la personne et qui valide ; rien au Journal de l'espace.
112. BAO-27 Q4 : demandes exclues de l'export ordinaire et de l'export anonymisé. Appliqué : oui ; seule la sauvegarde complète les garde (n° 2).

*Barre d'onglets (ONGLETS-PLUS)* — ergonomie de l'écran du projet.
113. ONGLETS-PLUS : le menu « Plus » ne montre pas le nom des familles (un séparateur entre familles). Proposition du moment A gardée ; voisine de la réponse n° 7 (« Trait à la place (Recommandé) »).
114. ONGLETS-PLUS (décision d'ORCH, à confirmer) : l'onglet « Schémas », sans famille, passe dans la famille « Documents » à l'étape 2 (passage sur `projectNavAdapter.ts` et `features/diagrams/index.tsx`) ; il tombe aujourd'hui dans la famille de repli « Suivi ».

*Export anonymisé (troisième à sixième passages, décisions de l'orchestrateur en attendant, le plus strict ; à confirmer)*
115. Nom ou titre relevé collé à « - » ou à « _ », après une élision (« d’ », « qu’ »…), entre apostrophes ou suivi de « ’s » : remplacé aussi ; un nombre collé à « - » est gardé (dates à tirets, références).
116. Clé d'objet qui porte un nom relevé : remplacée (deux clés sur le même pseudonyme : suffixe « (2) », « (3) ») ; un segment d'identifiant technique égal à un titre relevé est remplacé lui aussi (titre « people » → `Personne N_aliases`). L'export anonymisé n'est pas fait pour être réimporté.
117. Nom de plusieurs mots reconnu en toute casse et tout blanc (insécable, espaces multiples, tabulation, retour à la ligne) ; une autre casse d'un nom de compte prend le numéro du compte, sauf dans la liste des personnes et les jours de travail (`people`, `people_aliases`, `people_distinct`, `workcal_people`, `workcal_project_copies`), où elle garde son propre numéro.
118. Nom d'un seul mot : casse exacte dans un texte libre (« presse » n'est pas remplacé pour le titre « Presse ») ; une autre casse n'est remplacée que dans un champ « personne » ou un titre. Proposition voisine, plus stricte : remplacer aussi toute casse pour les noms de comptes.
119. Nom de l'exportateur qui chevauche un nom relevé : abîmé dans ce seul cas (« Marie Noémie Durand » avec le titre « Marie Noémie » → « Personne 4 Durand »).
120. Coût : environ 0,2 s pour 3 000 noms sur 200 000 caractères ; plusieurs secondes si des milliers de noms relevés partagent le même premier mot (cas d'école, écrit en limite).

*Sondages (relances 4 et 5, choix de la coordination en attendant ; à confirmer)*
121. Bulletins bruts supprimés à toute clôture nominative, faite ici ou reçue ; leur nombre est gardé et dit, la confirmation le dit avant.
122. Phrase « En équipe : une réponse saisie sur ce poste et refusée… » affichée en permanence sur un sondage nominatif d'un poste inscrit, tant que la synchronisation ne dit pas les refus par objet.
123. Retrait refusé au point : le sondage reste absent du poste qui l'avait retiré jusqu'à son réalignement (limite écrite).
124. `definition` facultative dans `survey.open`, `survey.close` et `survey.remove` : l'écran l'envoie toujours ; obligatoire, les opérations anciennes du journal ne se rejoueraient plus. `Survey.uncountedRaw` (oui ou non seulement) accepté.

*Synchronisation (orchestrateur, à l'intégration)*
125. Écritures en attente rejouées **avec leur juge** après un réalignement : `analysis.update`, `analysis.archive`, `analysis.restore`, `survey.update`, `survey.open`, `survey.close`, `survey.remove` (à côté de `automation.saveRepeat` et `automation.setDueRepeat`) ; refusées, elles restent « à appliquer au retour ».
126. Archivage d'une analyse reçu sur un poste qui l'a déjà archivée (son archivage refusé au point) : la date et l'auteur de l'archivage deviennent ceux du point.
