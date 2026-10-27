# Passe complète du 2026-10-27 — quels cas d'usage ne sont pas fonctionnels aujourd'hui

Demandée par le propriétaire (« refais une passe sur tout et dis-moi quel cas n'est pas fonctionnel aujourd'hui, surtout avec les derniers qu'on avait ajoutés »). Rédigée par ORCH. Tête de `claude/scr-integration` au départ : `8f6bfc24` (code identique à `17696dbf`) ; corrections fusionnées pendant la passe : `61d39c03`.

## 0. Ce que ce document est, et ce qu'il n'est pas

- **Résultat vérifié (exécuté)** : sessions V11 sur des conteneurs neufs, composants OneNote et Access préparés. Les e2e complets (132 fichiers) ne montrent aucun échec ; la suite qualité (39 essais) ne montre aucun défaut du produit établi ; une revue d'écrans par captures lues a relevé 22 défauts d'interface sur les écrans récents (aucun bloquant), dont les majeurs ont été corrigés (§4).
- **Audit par lecture (non exécuté, contre-vérifié)** : 17 agents ont audité les 42 cas d'usage contre le code, les essais et les documents ; 55 écarts sérieux ont été contre-vérifiés par un sceptique indépendant (49 confirmés, 6 réfutés ou déjà corrigés). **204 écarts (mineurs ou d'information, ou au-delà du plafond de 4 par groupe) n'ont pas été contre-vérifiés** : ils sont dans le journal du workflow, pas ici. Ce sont des **jugements d'une IA qui lit**, pas une recette.
- **Ce n'est pas une recette humaine** : aucun écran n'a été vu par une personne ; rien n'a été essayé sous Windows, sur deux vrais PC, sur une instance réelle d'un outil, ni avec un vrai fournisseur d'IA.
- Échelle de l'audit : *fonctionnel* = toutes les promesses visibles tenues et prouvées par un essai qui a tourné ; *partiel* = une promesse non tenue ou prouvée seulement par une couche ; *non fonctionnel* = une promesse centrale échoue ; *non prouvé* = impossible de conclure.

## 1. Réponse courte

Sur 42 cas d'usage : **13 fonctionnels, 29 partiels, 0 entièrement non fonctionnel, 0 non prouvé**. « Partiel » couvre des situations très différentes ; il faut les séparer.

**A. Fonction centrale annoncée mais absente ou à moitié (non fonctionnelle pour ce qui manque)**
- **UC-41 — assistants IA** : seul l'assistant « Réunion — actions » existe. Les assistants **Projet** et **Administration** n'existent pas (les trois méthodes `providers.ask*` répondent « non disponible » ; aucun écran n'y mène). Le cas est classé « intégré » et non « vérifié ».
- **UC-42 / UC-27 — plusieurs ordinateurs** : les **documents** (fiches, versions, modèles) et les **packs** ne sont **pas répliqués** entre postes d'une équipe : un document créé sur un poste n'est pas dans l'onglet Documents d'un autre ; le dossier partagé ne partage que les fichiers. Cinq **conflits à deux postes** restent des défauts ouverts connus (§3).
- **UC-40 — fournisseurs de documents** : les adaptateurs de formats sont une liste figée dans le code ; aucun écran de choix ni de remplacement.
- **UC-28 — divergence documentaire** : aucune comparaison pour les présentations (PPTX, ODP…) ; l'écran invite à comparer à la main.
- **UC-08 — vue partielle** : un compte qui ne lit qu'une partie d'un projet voit seulement un bandeau « La vue partielle n'est pas encore disponible sur ce poste » (le contrôle des droits fonctionne ; l'affichage partiel non).

**B. Ne marche pas sur la cible Windows 11 (limites connues, écrites dans STATUS.md)**
- **OneNote (UC-23, UC-25)** : l'import d'un `.one` est refusé sous Windows (lecteur Linux seulement, non embarqué dans l'installateur).
- **Extensions à code (UC-38)** : refusées sous Windows et macOS ; seules les extensions déclaratives fonctionnent.
- **ODB (UC-06)** : Linux seulement ; non prouvé du tout ici.
- **Installation (UC-01)** : aucun installateur de la version actuelle (0.9.0) n'est livré ; les derniers (0.7.0, 0.8.0) précèdent la plupart des fonctions récentes ; installateur non signé ; recette humaine jamais faite.

**C. Défauts nouveaux trouvés par la passe (non écrits dans STATUS.md, confirmés par contre-vérification)** — voir §5 : dates américaines mal lues à l'import sans avertissement (UC-06), champ « Référence à un élément » inutilisable dans la fiche projet (UC-07), notes de l'orateur décalées après une diapositive masquée (UC-30), propositions d'assistant validées sans alerte de doublon ni de contradiction (UC-34), projet clôturé encore modifiable par l'API des enregistrements (UC-22), et quelques défauts mineurs.

**D. Les derniers ajoutés (ce que vous avez demandé en priorité)**
- **Connexions « Depuis un outil » (UC-39)** : Redmine, GitLab, OpenProject et Azure DevOps Server vont de bout en bout **sur serveur simulé** (création, test, analyse, application, relance, refus 401). La revue d'écrans a trouvé et **fait corriger** l'écran (vocabulaire du fichier, correspondances refusées, message 400). **Jamais essayé sur une instance réelle** ; les points `[N]` d'Azure DevOps Server restent à confirmer.
- **Profils d'import (UC-06)** : Redmine, OpenProject et GitLab lus dans le code ; Jira, MS Project, Smartsheet, Asana, monday.com et Azure DevOps **écrits de mémoire** (`[N]`), jamais essayés sur un export réel. Le menu est maintenant neutre par défaut.
- **Écran public et diapositives (UC-30)** : fonctionne (e2e verts, rendu fidèle vu sur capture) ; trois réserves : diapositive masquée → notes décalées, vignette « Suivante » minuscule, notifications qui recouvrent des commandes.
- **Dossier partagé (UC-02/03)** : accueil, refus d'un mauvais dossier et restauration sur poste neuf fonctionnent (e2e et captures) ; alerte de restauration rendue visible (corrigé) ; réalignement prouvé seulement en intégration à deux postes simulés.
- **Réplication des imports entre postes (UC-42)** : prouvée par essais d'intégration à deux postes simulés, **sans e2e ni deux vrais PC**.
- **OneNote (UC-23/25)** : fonctionne sous Linux avec le composant préparé (e2e et captures) ; lu sur 7 fichiers fictifs seulement, aucun fichier réel ; actions PDF désormais désactivées avec explication (corrigé).

## 2. Résultats exécutés de la passe

| Passe | Résultat | Rapport |
|---|---|---|
| e2e A à L (62 fichiers) | 85 réussis, 3 ignorés, 0 échec | `VERIFICATION_V11B1_2026-10-27.md` |
| e2e M à Z (70 fichiers) | 102 réussis, 1 ignoré, 0 échec | `VERIFICATION_V11B2_2026-10-27.md` |
| Suite qualité, 1re moitié | 12 réussis, 2 échecs = essais périmés après RC-16 (corrigés) | `VERIFICATION_V11Q1_2026-10-27.md` |
| Suite qualité, 2e moitié | 27 réussis ; QA-01 à QA-12 : tests de garde passent sans marque | `VERIFICATION_V11Q2_2026-10-27.md` |
| Revue d'écrans (60 captures lues sur 127) | 0 bloquant, 7 majeurs, 15 mineurs | `VERIFICATION_V11C_2026-10-27.md` |
| vitest complet (V10, même code) | 6 972 réussis, 1 échec connu (ODB réel), 67 ignorés | `VERIFICATION_V10_2026-10-26.md` |
| Après corrections (ORCH) | typecheck des deux projets, 528 + 623 essais ciblés, 7 e2e verts | registre, `TABLEAU_DE_BORD.md` |

Ignorés qui ne prouvent rien : ODB réel (25 essais d'intégration, 2 e2e), `extensions-host` (bac à sable non-root), exécutable empaqueté (DPAPI), propres à Windows, mesures de performance.

## 3. Défauts ouverts connus en collaboration (UC-42, et UC-02, UC-19, UC-29, UC-32, UC-34 qui en dépendent)

Cinq essais `it.fails` de `tests/integration/sync-capacites-equipe.test.ts` figent des défauts **ouverts** (la suite reste verte) : **A2** point d'ordre du jour modifié sur deux postes ; **A3** notes générales d'une réunion modifiées sur deux postes ; **A5** référence de base capturée sur un poste pendant qu'un jalon est planifié sur l'autre ; **A6** rôle de projet, même personne, comptes associés différents ; **RV1** un poste nomme le chef de projet, l'autre le commanditaire. Effet pour une personne : aucun conflit n'est présenté, la seconde écriture passe par-dessus la première, et le second poste **diverge** des autres sans le dire.

## 4. Corrigés pendant la passe (vérifiés par ORCH)

CORR-UC39-ECRAN, CORR-V11C-DOCS, CORR-V11Q-DROITS, CORR-UC06-MENU, CORR-V11C-RESTES (registre) : écran de connexion à un outil, actions PDF d'un `.one`, alerte de restauration, menu « Profil d'outil » neutre, fiche d'une connexion, message de mauvais dossier, essais de droits. **Restes** : seconde alerte à l'accueil en cas de mauvais dossier ; étape 3 de l'import trop large à 1 280 px ; notifications qui recouvrent des commandes ; « Statut » proposé d'office.

## 5. Défauts nouveaux, confirmés, non écrits dans STATUS.md

- **UC-06 (majeur)** — Dates à barre oblique toujours lues JJ/MM/AAAA : « 10/09/2026 » d'un export américain (9 octobre) devient le 10 septembre, sans erreur ni avertissement ; seuls les jours > 12 sont refusés. Risque silencieux d'échéances fausses d'un mois (`src/core/domain/values.ts`).
- **UC-07 (majeur)** — Un champ de la fiche projet de type « Référence à un élément » se publie sans alerte mais n'a aucun choix dans la fiche projet ni dans « Nouveau projet » ; s'il est obligatoire, le projet ne peut plus être créé.
- **UC-30 (majeur)** — Diapositive masquée : les notes de l'orateur sont décalées d'un rang ensuite (les images sont justes).
- **UC-34 (majeur)** — Les propositions d'un assistant se valident par un simple « Valider » sans alerte de doublon ni de contradiction (l'écran de la réunion, lui, les montre).
- **UC-22 (mineur)** — Un projet clôturé reste modifiable pour les enregistrements (accord, import d'audio) par appel direct de l'API ; l'interface ne le permet pas.
- **UC-08 / UC-10 / UC-12 / UC-25 / UC-30 / UC-39 (mineurs)** — vue partielle absente ; simulateur de workflow : « objets liés » toujours « bloqué » ; texte `//` visible dans le Studio ; état du lecteur OneNote affiché nulle part ; console de séance sans point à l'ordre du jour sans bouton « Projeter » ; authentification par défaut « mot de passe d'application » pour des outils qui n'acceptent que le jeton.

## 6. Décisions qui reviennent au propriétaire

1. **Conflits à deux postes (A2, A3, A5, A6, RV1) et documents non répliqués entre postes** : corriger (chantier collaboration), ou accepter pour l'instant ?
2. **Assistants Projet et Administration (UC-41)** : les construire, les reporter, ou les retirer du périmètre annoncé ?
3. **Dates ambiguës à l'import (UC-06)** : refuser avec explication, ou demander le format (jour/mois ou mois/jour) à l'import ?
4. **Priorité Windows 11** (cible) : OneNote, extensions à code, installateur à jour et recette humaine d'abord, ou fonctions manquantes d'abord ?
5. Notifications qui recouvrent des commandes (UC-30 et toute l'application) : disparition automatique ?
6. « Statut » proposé d'office à la création d'une connexion à un outil (120 lignes en erreur jusqu'au choix de la correspondance de valeurs) : ne pas le proposer d'office, ou l'indiquer avant ?
7. Authentification par défaut (UC-36) : code exigé par défaut sur un poste partagé ?
8. Revue humaine des quatre outils sur de vrais serveurs, et sites de documentation (D-45) pour CONN-VERIF-N.

## 7. Tableau des 42 cas d'usage

| UC | Cas d'usage | État annoncé (STATUS.md) | Verdict de l'audit | Écarts majeurs confirmés | Principal écart majeur |
|---|---|---|---|---|---|
| UC-01 | Installer et lancer le logiciel sur un PC | vérifié (Linux) | **partiel** | 0 | — |
| UC-02 | Créer un espace de travail local | vérifié (Linux) | **partiel** | 1 | Conflits entre deux postes non détectés pour cinq écritures : point d'ordre du jour (A2) et notes générales (A3) d'une réunion modifiés sur deux post… |
| UC-03 | Sauvegarder, exporter, restaurer l'espace | vérifié (Linux) | **partiel** | 0 | — |
| UC-04 | Choisir une méthode | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-05 | Créer un projet guidé / expert | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-06 | Importer un projet | vérifié (Linux) pour CSV et XLSX… | **partiel** | 2 | Les dates à barre oblique sont toujours lues JJ/MM/AAAA. Un export au format MM/JJ/AAAA dont jour et mois valent 12 ou moins (« 10/09/2026 » = 9 octo… |
| UC-07 | Objets, champs, relations | vérifié (Linux) | **partiel** | 1 | Un champ de la fiche projet de type « Référence à un élément » peut être ajouté au Studio et publié sans alerte, mais la fiche projet et l'assistant… |
| UC-08 | Formulaires, vues, tableaux de bord | vérifié (Linux), hors visibilité… | **partiel** | 0 | — |
| UC-09 | Phases, livrables, jalons, rôles | vérifié (Linux) hors rôles ; rôle… | **partiel** | 0 | — |
| UC-10 | Administrateur : définir états et transitions du workflow | vérifié (Linux) ; condition « obj… | **partiel** | 0 | — |
| UC-11 | Administrateur : définir règles, calculs, contrôles et dérogations | vérifié (Linux) | **partiel** | 0 | — |
| UC-12 | Administrateur : simuler une méthode avant publication | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-13 | Administrateur : publier, versionner, partager et importer une méthode | vérifié (Linux) | **partiel** | 1 | Brouillon de méthode entre deux PC : aucun choix n'est proposé en cas de modification des deux côtés ; le guide dit que « les deux PC peuvent garder… |
| UC-14 | Chef de projet : examiner une migration de méthode | vérifié (Linux) | **partiel** | 0 | — |
| UC-15 | Chef de projet : consulter un cockpit | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-16 | Équipe : suivre actions et tâches dans plusieurs vues | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-17 | Chef de projet : suivre les risques | vérifié (Linux), sur méthode conf… | **fonctionnel** | 0 | — |
| UC-18 | Chef de projet : suivre budget, achats, ressources et charge | vérifié (Linux), sur méthode conf… | **fonctionnel** | 0 | — |
| UC-19 | Changement majeur (demande, impacts, arbitrage, nouvelle référence) | vérifié (Linux) ; coût dans les r… | **fonctionnel** | 1 | En équipe, le rejeu de baselines.capture recalcule l'instantané (éléments, jalons, budget) sur l'état du poste qui rejoue : si un poste a planifié un… |
| UC-20 | Valider un jalon (prérequis, réserve, refus, dérogation) | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-21 | Suivre le portefeuille (indicateurs, dépendances, charge partagée) | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-22 | Clôturer et archiver | vérifié (Linux) pour clôture, bil… | **partiel** | 0 | — |
| UC-23 | Modèles documentaires | vérifié (Linux) pour DOCX, ODT, b… | **partiel** | 0 | — |
| UC-24 | Lier modèle et champs | vérifié (Linux) | **partiel** | 0 | — |
| UC-25 | Générer un document (génération, aperçu et import de documents dont OneNote) | vérifié (Linux) | **partiel** | 0 | — |
| UC-26 | Ouvrir avec un éditeur (ouverture, retour, aperçu) | intégré | **partiel** | 0 | — |
| UC-27 | Statut, version, recherche et archivage des documents | vérifié (Linux) | **partiel** | 0 | — |
| UC-28 | Divergence documentaire | vérifié (Linux) pour DOCX ; ODF e… | **partiel** | 1 | Aucune modification n'a jamais été faite avec un vrai Word, Excel ou LibreOffice. Dans tous les essais, la retouche est simulée par réécriture du XML… |
| UC-29 | Préparer une réunion | vérifié (Linux) | **partiel** | 1 | Défauts ouverts en équipe : si deux postes modifient en même temps un point de l'ordre du jour (meetings.updateAgendaPoint) ou les notes générales d'… |
| UC-30 | Tenir une réunion (participant : notes, console de séance, écran public, diapositives, réserve rapide, enregistrement facultatif) | vérifié (Linux) sans audio ; enre… | **partiel** | 1 | Diapositive masquée : LibreOffice ne l'exporte pas dans le PDF, mais la lecture des notes compte toutes les diapositives de la présentation. Les note… |
| UC-31 | Transcrire (selon les règles autorisées) | intégré (Linux) : moteur externe… | **partiel** | 0 | — |
| UC-32 | Compte rendu par type de réunion | vérifié (Linux), manuel | **fonctionnel** | 1 | En mode équipe, les notes générales d'une réunion (meetings.updateNotes) ou les notes d'un point d'ordre du jour (meetings.updateAgendaPoint) modifié… |
| UC-33 | Examiner les propositions (actions et décisions) | vérifié (Linux) | **partiel** | 0 | — |
| UC-34 | Source, doublons, contradictions | vérifié (Linux) | **partiel** | 2 | Les propositions d'un assistant (notes de réunion ou transcription) se valident dans l'onglet « Assistants » par un simple bouton « Valider », sans a… |
| UC-35 | Intégrer les éléments validés | vérifié (Linux) | **fonctionnel** | 0 | — |
| UC-36 | Comptes, rôles, droits | intégré (Linux) | **partiel** | 0 | — |
| UC-37 | Historique (Journal de l'espace) | vérifié (Linux) ; e2e Windows héb… | **fonctionnel** | 0 | — |
| UC-38 | Extensions (installer et gérer) | vérifié (Linux) ; code isolé inté… | **partiel** | 1 | L'essai d'évasion par code natif (X4-1) n'a jamais été exécuté : X4 reste « non fait » jusqu'à un poste de recette Linux autorisé (R-43). La sécurité… |
| UC-39 | Expert : connecter un outil externe (connecteurs par fichiers, connexions directes en lecture seule Redmine, GitLab, OpenProject, Azure DevOps Server) | vérifié (Linux) | **partiel** | 0 | — |
| UC-40 | Administrateur : choisir des fournisseurs de stockage, documents, transcription et IA | intégré (Linux) | **partiel** | 1 | Pas de choix ni de remplacement de fournisseurs de DOCUMENTS : les adaptateurs de format sont une liste figée dans le code, aucun écran, aucun contra… |
| UC-41 | Utilisateur : solliciter les assistants Projet, Réunion ou Administration | intégré (Linux) | **partiel** | 2 | Deux des trois assistants nommés par le cas d'usage (Projet, Administration) n'existent pas : les trois méthodes providers.askPreview, providers.ask… |
| UC-42 | Collaboration (même espace depuis plusieurs ordinateurs) | en développement | **partiel** | 3 | Les documents (fiches, versions, modèles) et les packs ne sont pas répliqués entre postes : un document généré ou versionné sur un poste d'équipe res… |

## 8. Détail par cas d'usage (résumés de l'audit)

### UC-01 — Installer et lancer le logiciel sur un PC : partiel

*État annoncé* : vérifié (Linux)

Le lancement sans serveur, sans compte et sans IA fonctionne et est prouvé par un parcours automatisé complet sur le logiciel construit depuis les sources (tranche1.spec.ts : accueil, création de l'espace, travail, fermeture, relance). Ce qui n'est pas prouvé, c'est l'installation elle-même sur la version actuelle : aucun installateur de la tête (0.9.0) n'a été construit ni installé depuis le 16 octobre, l'exécutable empaqueté n'a pas été rejoué depuis les ajouts récents (écran public de la séance), et aucune recette humaine sous Windows n'a eu lieu. Je classe « partiel » : ce qui est prouvé est le logiciel lancé depuis les sources, pas l'installation d'un PC neuf.

### UC-02 — Créer un espace de travail local : partiel

*État annoncé* : vérifié (Linux)

L'espace local individuel fonctionne et est prouvé de bout en bout : création, fermeture, relance avec les données, changement d'espace, refus d'un dossier invalide, reprise confirmée d'un espace ouvert ailleurs. Les ajouts récents de l'accueil (invite du « Dossier des documents » quand les documents sont dans un dossier partagé non réglé) sont aussi prouvés par un parcours automatisé réel, avec dialogue natif simulé. Ce qui ne l'est pas : le besoin confirmé R-03 (même espace sur plusieurs ordinateurs, travail hors ligne) repose sur UC-42 « en développement », avec cinq défauts ouverts connus de conflits entre deux postes et jamais deux vrais PC ; le réalignement de la synchronisation avec dossier partagé n'est prouvé qu'en intégration (deux postes simulés).

### UC-03 — Sauvegarder, exporter, restaurer l'espace : partiel

*État annoncé* : vérifié (Linux)

Le cœur marche et est prouvé de bout en bout sous Linux : sauvegarde chiffrée vérifiée, restauration sur une installation propre depuis l'accueil (données, historique, journal, relance), restauration comme copie, export chiffré ou en clair, mise à jour d'un ancien espace avec sauvegarde de sécurité, sauvegarde programmée (réglage, passage forcé, bandeau « sauvegarde ancienne ») et restauration sur poste neuf avec dossier partagé. Je classe « partiel » à cause de promesses précises des ajouts récents : l'avertissement « copie impossible » n'est prouvé que par un rendu statique d'un sous-composant ; la mention « N documents non inclus » à la sauvegarde n'est qu'une phase de progression éphémère (l'écran de résultat n'en dit rien) ; le dossier partagé donné à la restauration n'est pas contrôlé quant à son contenu ; le déclenchement réel de la sauvegarde programmée à l'heure n'est prouvé qu'avec une horloge simulée. Windows n'a jamais été essayé.

### UC-04 — Choisir une méthode : fonctionnel

*État annoncé* : vérifié (Linux)

Le choix d'une méthode fonctionne de bout en bout dans l'application réelle sous Linux. On choisit explicitement la méthode simple, la méthode vierge ou une méthode prête à l'emploi ajoutée par l'administrateur. La méthode et sa version sont inscrites sur le projet et survivent au redémarrage. La méthode vierge s'utilise sans réglage, et les éléments de départ sont proposés et décochables. Réserves : seules 3 des 8 méthodes prêtes à l'emploi sont choisies par l'écran dans un essai e2e (les 5 autres le sont au niveau du service). La ligne STATUS est en retard sur le code. Windows et la recette humaine ne sont pas faits.

### UC-05 — Créer un projet guidé / expert : fonctionnel

*État annoncé* : vérifié (Linux)

L'assistant « Nouveau projet » fait ce que le critère demande, sous Linux, par des essais Electron qui ont tourné. Il a deux étapes annoncées (trois si la méthode propose des éléments de départ). Le nom seul suffit avec la méthode simple. Les champs obligatoires d'une autre méthode sont nommés puis exigés. Les paramètres avancés (code, version) et « Retour » ne font perdre aucune saisie. Abandonner demande confirmation et ne crée rien. Réserve : l'aide pour débutant est courte et n'a jamais été jugée par un humain. Windows n'est pas refait depuis le 2026-10-16.

### UC-06 — Importer un projet : partiel

*État annoncé* : vérifié (Linux) pour CSV et XLSX ; .vcf, .mpx, XML de projet, Access .mdb/.accdb et ODB (Linux Debian 13 seulement) intégrés ; .mpp binaire non pris en charge

Le cœur marche et est prouvé par des essais Electron qui ont tourné : CSV et XLSX, aperçu sans écriture, rapprochement par numéro de ticket, référence puis titre, provenance, lot annulable, erreurs par ligne et correspondances enregistrées. Les fonctions récentes sont inégales. Les profils d'outils ne sont éprouvés par l'interface que pour Jira, Asana et Redmine, sur des fichiers fabriqués ; 6 profils sur 9 ont des colonnes écrites de mémoire. Un défaut non documenté : une date MM/JJ/AAAA, par exemple d'un export Redmine anglais, est lue JJ/MM sans avertissement. L'ODB n'est prouvé nulle part ici et n'existe pas sous Windows. Access ne passe qu'avec le composant préparé et Java 21 installé à part. La réplication entre postes n'est prouvée qu'en vitest, et deux textes d'écran la contredisent. Aucun essai n'a été relancé pour cet audit, et aucun export réel n'a été utilisé.

### UC-07 — Objets, champs, relations : partiel

*État annoncé* : vérifié (Linux)

L'essentiel marche et est prouvé de bout en bout : on crée un type et des champs au Studio, on publie, et on les utilise dans un projet sans toucher au code. Les valeurs sont conservées après relance et les bornes et champs obligatoires sont contrôlés. La partie « relations » est plus faible. Un champ de type « Référence » ajouté à la fiche projet est proposé par le Studio mais impossible à remplir à l'écran. Les refus de référence ne sont couverts par aucun essai, et les genres de lien sont fixés par le logiciel alors que le guide dit le contraire.

### UC-08 — Formulaires, vues, tableaux de bord : partiel

*État annoncé* : vérifié (Linux), hors visibilité réglée par vue ou par champ

Composer des formulaires en sections, la fiche projet, les colonnes des vues et le tableau de bord de la méthode marche et est prouvé de bout en bout : Studio, publication, projet, relance. La partie « respecte visibilité, lecture et modification » n'est tenue qu'à moitié. Il n'y a ni droit par vue ni droit par champ (décision du propriétaire). Sur le poste qui détient le projet, un compte à lecture partielle ne voit rien du projet : il reçoit seulement un message. Sa vue filtrée n'existe qu'en copie sur un autre poste synchronisé. Le texte « vérifié (Linux) » de STATUS sous-estime cette limite.

### UC-09 — Phases, livrables, jalons, rôles : partiel

*État annoncé* : vérifié (Linux) hors rôles ; rôles de projet intégrés (Linux)

Le cœur marche et est solidement prouvé : une méthode créée au Studio (phases, éléments attendus, prérequis, dérogation, clôture) pilote un vrai projet, sans phase codée en dur. Les décisions de jalon, la date suggérée, la clôture et la réouverture sont jouées et conservées après relance. Les rôles de projet fonctionnent à l'écran, mais leur conservation après relance n'est pas prouvée par un e2e. En équipe, deux défauts d'attribution entre deux postes restent ouverts (essais en échec attendu). La documentation est en retard sur le code à plusieurs endroits.

### UC-10 — Administrateur : définir états et transitions du workflow : partiel

*État annoncé* : vérifié (Linux) ; condition « objets liés » intégrée (Linux, sans e2e)

Le cœur marche et il est prouvé de bout en bout dans l'application : on définit des états et des transitions au Studio, on publie, une transition autorisée passe, une transition bloquée est expliquée dans le Kanban et la fiche, les modèles prédéfinis et la portée par type fonctionnent. La condition « objets liés » (ajoutée le 2026-10-25) n'est prouvée qu'en intégration, sans aucun essai sur son écran. Cet écran affiche un texte parasite (« // Changer de type repart… ») et le simulateur ne sait pas l'évaluer. Je n'ai trouvé aucun défaut bloquant.

### UC-11 — Administrateur : définir règles, calculs, contrôles et dérogations : partiel

*État annoncé* : vérifié (Linux)

À l'exécution tout est prouvé dans l'application : formule guidée au Studio, calcul à la saisie et après redémarrage, contrôle bloquant et alerte au tableau de bord, dérogation justifiée tracée dans l'historique. Ce qu'aucun essai n'exerce : l'édition par l'administrateur, dans le Studio, des contrôles (bloquant ou alerte) et des cases « Dérogation possible » et « Commentaire obligatoire ». Le code existe et paraît correct, mais les essais posent ces réglages par appel d'API ou utilisent les contrôles de la méthode fournie. Écarts mineurs : bouton de transition actif alors qu'un contrôle bloquant la refusera, aucun droit distinct pour déroger.

### UC-12 — Administrateur : simuler une méthode avant publication : fonctionnel

*État annoncé* : vérifié (Linux)

Le simulateur détecte les états inaccessibles, les impasses, les cycles sans issue et les conditions ou prérequis impossibles, et il est branché de bout en bout : onglet Simulation, simulateur interactif, fenêtre de publication qui exige de confirmer les alertes. Le moteur est prouvé par des essais unitaires par règle ; l'interface est prouvée par e2e (une règle vue à l'écran, le simulateur interactif). Le simulateur reste en retrait sur trois points : conditions « objets liés », champs calculés et contrôles bloquants.

### UC-13 — Administrateur : publier, versionner, partager et importer une méthode : partiel

*État annoncé* : vérifié (Linux)

Le cœur marche et est prouvé à l'écran par des essais de bout en bout qui ont tourné : publier une version (confirmation, non modifiable), créer une version suivante sans toucher aux projets existants, déprécier et remettre en service, exporter puis importer un pack de méthode et des packs d'éléments entre deux espaces, avec persistance après redémarrage. Je ne l'ai pas classé « fonctionnel » pour trois raisons précises : le refus d'un import au contenu différent n'est joué qu'au niveau service (pas à l'écran), les « dépendances » du pack de méthode sont toujours vides (les modèles de documents ne voyagent pas avec la méthode, et l'écran ne le dit pas), et en équipe les brouillons entre deux PC et la bibliothèque de packs d'éléments restent sur le poste. Je n'ai trouvé aucune perte de données ni droit contourné sur le chemin d'un seul poste.

### UC-14 — Chef de projet : examiner une migration de méthode : partiel

*État annoncé* : vérifié (Linux)

Le parcours central fonctionne de bout en bout aux essais qui ont tourné : le projet garde sa version tant qu'on n'a pas confirmé, l'écran présente les impacts (nouveaux champs, usages retirés, modèles de documents à revoir), la migration est acceptée, puis le retour arrière rend la version d'origine ; le passage à une copie de la méthode (ajouté le 2026-10-25) est aussi prouvé à l'écran, redémarrage compris. Je le classe « partiel » car les sous-cas qui protègent les données (choix du nouvel état quand un état disparaît, confirmation de la perte de valeurs, blocage si un type utilisé disparaît) ne sont prouvés qu'au niveau service, jamais à l'écran. Les impacts présentés portent sur les données, pas sur la structure (phases, transitions, vues). Les lignes STATUS et guide sont en retard sur le code : le droit « voir tout le projet » est bien exigé et la reprise du tableau de bord est bien intégrée. Les deux vérifications que j'ai relancées (cockpit.test.ts, project-migration.test.ts : 9 essais) ont réussi.

### UC-15 — Chef de projet : consulter un cockpit : fonctionnel

*État annoncé* : vérifié (Linux)

Le cockpit calcule avancement, retards, blocages, prochaine action, décisions attendues, prochaine réunion et prochain jalon directement à partir des éléments réels du projet et de la méthode (une seule règle, src/core/domain/cockpit.ts, réutilisée par « Mon travail » et le portefeuille). Chacune de ces données est prouvée à l'écran par un e2e qui a tourné (cockpit.spec.ts, phases.spec.ts), avec des changements en direct (terminer une action la retire des retards et fait avancer le compteur) ; « Mon travail » (2026-10-24) est aussi prouvé à l'écran. Réserves non bloquantes : la lecture sous droits limités n'affiche pas de cockpit du tout (message explicatif), le prochain jalon « par élément » n'est prouvé que par un essai unitaire, et deux encarts secondaires n'ont pas d'assertion de contenu.

### UC-16 — Équipe : suivre actions et tâches dans plusieurs vues : fonctionnel

*État annoncé* : vérifié (Linux)

Le cas fonctionne. Le parcours tranche1.spec.ts (interface réelle, glisser à la souris, redémarrage) crée une action, la modifie dans la liste, et la retrouve avec la même référence A-1 dans Kanban, planning et calendrier : c'est exactement le critère de USE_CASES.md. Ce parcours, le Kanban au clavier, le Kanban large et le champ personne ont réussi aux passes e2e V8. Il reste de petits défauts relevés à la lecture du code : le calendrier n'affiche que 4 éléments par jour sans moyen d'afficher les autres, l'export des vues Kanban, Planning et Calendrier n'a aucun essai et ne porte pas les dates, et STATUS.md décrit encore l'ancien comportement de remplacement du fichier exporté.

### UC-17 — Chef de projet : suivre les risques : fonctionnel

*État annoncé* : vérifié (Linux), sur méthode configurée

Le cas fonctionne sur une méthode qui configure le module Risques. L'e2e risks.spec.ts montre dans l'interface réelle le même risque dans le registre et la matrice, la cotation modifiée qui déplace la case, l'historique et la persistance après relance ; studio-2.spec.ts montre la configuration (échelles, seuils) par le Studio sans JSON. Les méthodes fournies (Méthode simple) n'ont volontairement ni onglet ni encart Risques (décision R-06) : il faut passer par le Studio ou par les méthodes prêtes à l'emploi, ajoutées par un administrateur. Le texte de STATUS « aucune méthode fournie ne l'active » est périmé pour ces méthodes prêtes à l'emploi.

### UC-18 — Chef de projet : suivre budget, achats, ressources et charge : fonctionnel

*État annoncé* : vérifié (Linux), sur méthode configurée

Le cas fonctionne sur une méthode qui configure le module Finance. L'e2e finance.spec.ts exerce dans l'interface réelle les totaux prévu/engagé/réalisé avec leur explication, les alertes, l'annulation d'une ligne, la charge par ressource, la surcharge, la capacité appliquée nommée et la relance. Les e2e finance-capacity-unit, budget-import (export CSV fabriqué), studio-2 (blocs Budget et charge sans JSON) et pil-boutons-droits complètent le tout, et tous ont réussi aux passes V8. Les limites sont de portée : la ressource reste un nom libre sans lien aux comptes, le cycle d'achat complet n'est prouvé qu'au niveau du service, et aucun export réel d'un outil budgétaire n'a été essayé.

### UC-19 — Changement majeur (demande, impacts, arbitrage, nouvelle référence) : fonctionnel

*État annoncé* : vérifié (Linux) ; coût dans les références : intégré (Linux)

Le parcours central marche de bout en bout dans l'application réelle, avec relance : demande de changement, impact obligatoire avant approbation, arbitrage commenté, nouvelle référence liée au changement, comparaison avec la référence initiale gardée intacte. Les références sont immuables (déclencheurs SQL) et toujours comparables. Je n'ai trouvé aucune impasse de câblage (onglet Références, API, module, base). Réserves : usage individuel sous Linux seulement, et en équipe le défaut A5 laisse une référence différer d'un poste à l'autre. L'onglet n'existe que pour les méthodes qui déclarent le trait « change » (Méthode par phases et « Cinq temps » seulement).

### UC-20 — Valider un jalon (prérequis, réserve, refus, dérogation) : fonctionnel

*État annoncé* : vérifié (Linux)

Le parcours complet est prouvé dans l'application réelle, avec relance : prérequis expliqués avec les éléments en cause, refus motivé, validation avec réserves, dérogation motivée, passage de phase, clôture, réouverture et date prévue dépassée signalée au tableau de bord. Les décisions sont écrites dans une table protégée en modification et suppression, avec auteur, date, motif, réserves et état des prérequis. Les boutons disparaissent avec une note pour un compte sans droit (PIL-B, PIL-V, couverts par e2e). Réserves : aucune preuve qu'une décision prise par un compte d'équipe, ou répliquée entre deux postes, passe par l'écran ; une saisie concurrente de date (phases.plan) n'a pas de contrôle de révision.

### UC-21 — Suivre le portefeuille (indicateurs, dépendances, charge partagée) : fonctionnel

*État annoncé* : vérifié (Linux)

Le parcours est prouvé dans l'application réelle, relance comprise : deux projets de méthodes différentes, dépendance entre projets avec conflit expliqué, tableau d'indicateurs avec « Sans objet » expliqué, clic qui ouvre le projet source sur le bon onglet, charge partagée sommée entre projets avec homonymie signalée, capacité appliquée nommée, surcharge, export du graphe en .vsdx. Le câblage est complet (page, API, service, lecture à la volée) et je n'ai trouvé ni impasse ni texte qui promette plus que le code. Réserves : ouverture réelle dans Visio ou Draw jamais vue, performances sur gros espace mesurées hors dépôt, synthèse « Priorités » et ses filtres jamais cliqués en application réelle.

### UC-22 — Clôturer et archiver : partiel

*État annoncé* : vérifié (Linux) pour clôture, bilan, lecture seule et réouverture ; archivage du projet intégré

La clôture fonctionne de bout en bout dans l'application réelle : contrôles de clôture, bilan, projet en lecture seule, relance de l'application, réouverture motivée (e2e phases.spec.ts, vert en V8). L'archivage et la sortie des archives sont câblés (bouton, appel, module, base) mais prouvés seulement au niveau service, sans parcours e2e (écart déjà écrit dans STATUS). Un essai ciblé que j'ai fait montre en plus qu'un projet clôturé accepte encore l'accord d'enregistrement et l'import d'un audio (module Enregistrements), ce qui contredit la lecture seule promise ; cet écart n'est écrit nulle part.

### UC-23 — Modèles documentaires : partiel

*État annoncé* : vérifié (Linux) pour DOCX, ODT, bibliothèque générique et contenu actif ; autres formats partiels selon docs/formats/MATRICE.md ; Word non vérifié

Le cœur est prouvé en interface réelle sous Linux : importer un modèle DOCX ou ODT, voir ses emplacements, l'aperçu, le publier, le rattacher, générer un document, la bibliothèque générique, le contenu actif et les communications (e2e documents, formats, document-active-content, documents-macros, communications). Les ajouts récents sont partiels : le lecteur OneNote n'existe que sous Linux x64 (absent de l'installateur Windows) et n'a lu que des fichiers fictifs fabriqués par le projet ; la conversion LibreOffice est prouvée en interface avec un convertisseur simulé seulement, le vrai LibreOffice ne l'étant qu'au niveau API ; l'export d'un modèle n'a pas d'écran. Word, Excel, PowerPoint et Windows ne sont pas vérifiés.

### UC-24 — Lier modèle et champs : partiel

*État annoncé* : vérifié (Linux)

L'essentiel est prouvé de bout en bout dans l'application : correspondances explicites avec publication bloquée tant qu'un emplacement n'est pas relié, impact sur les modèles affiché avant la publication d'une version de méthode (confirmation explicite) et avant la migration d'un projet, association volontaire et réversible. Le seul volet prouvé par une couche unique est la mention « évolution du catalogue » (rien n'est retiré, mais la bannière n'a aucun essai d'interface). Les modèles de communications n'entrent pas dans cette détection : leurs variables sont fixes.

### UC-25 — Générer un document (génération, aperçu et import de documents dont OneNote) : partiel

*État annoncé* : vérifié (Linux)

La génération d'un document prérempli depuis un modèle marche de bout en bout dans l'interface (essai e2e réussi sur .docx : la valeur absente est marquée dans le fichier et listée au compte rendu). L'import OneNote marche aussi, mais seulement sous Linux x64 avec le composant préparé et Bubblewrap (essai e2e et 15 essais d'intégration réussis, rejoués ici). Deux défauts restent à la tête : sur une version OneNote (et tout format non convertible, comme .eml), « Aperçu fidèle (PDF) » et « Exporter en PDF… » sont proposés actifs puis échouent avec un message qui montre un identifiant interne ; et le lecteur OneNote est indisponible sous Windows, car le paquet d'installation Windows ne l'embarque pas. Word, Excel et PowerPoint réels, Windows et la lecture à l'écran par un humain n'ont jamais été essayés.

### UC-26 — Ouvrir avec un éditeur (ouverture, retour, aperçu) : partiel

*État annoncé* : intégré

Le parcours ouvrir, modifier dans l'éditeur, revenir dans l'application est prouvé de bout en bout pour un .docx : la modification devient une version « Modifiée hors application » et la version 1 reste intacte. Mais l'ouverture est simulée dans l'essai (shell.openPath), aucun vrai éditeur n'a été lancé, et l'éditeur est toujours celui du système (pas de choix). Pour OneNote, le retour d'une modification n'est prouvé qu'en intégration (aucun essai d'interface), et le bouton « Ouvrir pour modifier » reste actif sans explication sur un document .one importé en texte seul. L'aperçu dans l'application est du texte seul ; l'aperçu fidèle n'existe que par un PDF montré dans son dossier.

### UC-27 — Statut, version, recherche et archivage des documents : partiel

*État annoncé* : vérifié (Linux)

Le statut, la conservation des versions (la version validée reste consultable, la nouvelle ne la remplace pas) et la recherche marchent de bout en bout dans l'interface, y compris après relance (essais e2e réussis). L'archivage et le bouton « Importer une version… » ne sont prouvés qu'au niveau de l'API, sans essai d'écran. En équipe sur plusieurs postes, les documents et leurs versions ne sont pas répliqués (le dossier partagé ne partage que les fichiers), ce qui est écrit dans la ligne UC-42 mais pas dans la ligne UC-27. La ligne UC-27 cite aussi un essai e2e du dossier partagé qui ne couvre pas statut et recherche.

### UC-28 — Divergence documentaire : partiel

*État annoncé* : vérifié (Linux) pour DOCX ; ODF et classeurs prouvés en intégration seulement ; divergences des présentations non prises en charge

Pour un document Word (DOCX) généré depuis un modèle, le parcours fonctionne de bout en bout sur l'interface réelle : après une modification hors application, l'écran « Écarts avec les données de référence » montre la valeur du document, la donnée actuelle, la valeur à la génération et la provenance. Rien n'est corrigé sans confirmation : « Reporter dans la donnée » est tracé, ou on régénère. C'est prouvé par l'essai e2e documents.spec.ts (3 essais réussis le 2026-10-27 sur la tête, rapport V11b1). Mais la « modification dans Word » de cet essai est simulée par réécriture du XML, et jamais avec Word ni LibreOffice réels. Pour ODT, ODS, XLSX, RTF et les formats à plat, la comparaison n'est prouvée qu'en intégration, avec des modifications simulées. Pour les présentations (PPTX, ODP), la fonction n'existe pas : l'écran le dit et renvoie à une comparaison manuelle.

### UC-29 — Préparer une réunion : partiel

*État annoncé* : vérifié (Linux)

Sur un seul poste, le cœur est fonctionnel et prouvé par l'interface réelle : planifier une réunion, voir le dossier de préparation calculé sur les vraies données du projet (actions en retard, à venir, décisions, propositions, suites de la réunion précédente), le reprendre dans l'ordre du jour, ajouter des points libres et les réordonner. L'ordre du jour est figé une fois la réunion tenue, et tout est conservé après relance (meetings.spec.ts, passé le 2026-10-27, V11b2). Les types de réunion personnalisables sont prouvés en deux moitiés (Studio puis API et écran). Le verdict est « partiel » à cause du mode équipe. Deux défauts ouverts (A2, A3) font diverger silencieusement l'ordre du jour et les notes de deux postes qui les modifient en même temps. L'invitation d'un collègue n'a jamais été jouée entre deux vrais PC.

### UC-30 — Tenir une réunion (participant : notes, console de séance, écran public, diapositives, réserve rapide, enregistrement facultatif) : partiel

*État annoncé* : vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié)

Le parcours central tient et il est prouvé par des essais Electron complets sous Linux : console de séance, écran public en seconde fenêtre avec écran noir, diapositives rendues par LibreOffice puis pdf.js, saisie rapide d'une réserve, clôture, compte rendu, enregistrement avec accord (faux micro). Le point faible est la fonction la plus récente, les notes de l'orateur : elles s'affichent sur la mauvaise diapositive si le diaporama contient une diapositive masquée, et elles sont déclarées absentes (« Aucune note pour cette diapositive ») pour les .pptx enregistrés depuis LibreOffice Impress. J'ai vérifié ces deux cas avec le LibreOffice installé ici, et aucun essai du dépôt ne les couvre. Le second écran physique, le micro réel et Windows n'ont jamais été essayés, ce que STATUS.md écrit déjà.

### UC-31 — Transcrire (selon les règles autorisées) : partiel

*État annoncé* : intégré (Linux) : moteur externe (serveur simulé) et moteur local embarqué (parcours e2e avec travailleur factice ; moteur réel sans essai reproductible)

Le parcours sans transcription, l'information des participants, l'accord d'enregistrement et les réglages de conservation fonctionnent et sont prouvés à l'écran. La chaîne est bien câblée de l'écran « Enregistrements » jusqu'à la base, et les accords par envoi sont solides dans les essais de service. Mais l'acte central, transcrire, n'est prouvé que par des couches : le moteur local n'est testé à l'écran qu'avec un travailleur factice, le moteur externe n'a jamais été joué à l'écran (aucun coffre en e2e) ni avec un vrai compte, et l'écran d'extraction d'actions depuis une transcription n'a aucun essai. Le statut « intégré » est donc juste ; on ne peut pas dire « fonctionnel » de bout en bout.

### UC-32 — Compte rendu par type de réunion : fonctionnel

*État annoncé* : vérifié (Linux), manuel

Le compte rendu fonctionne de bout en bout en usage individuel : brouillon par sections selon le type, séparation faits / propositions en attente / points incertains, corrections avant publication, versions figées avec correction motivée, exports HTML et Word. Cela est prouvé par des e2e qui tournent (meetings.spec.ts, scr-seance-compte-rendu.spec.ts), et j'ai relancé 2 fichiers d'intégration ciblés (14 essais verts). Réserves : le choix entre plusieurs types à l'écran n'a pas d'e2e, le Word réel n'est pas vérifié, aucun écran n'a été vu par un humain, et en mode équipe la modification simultanée des notes d'une réunion sur deux postes diverge sans signalement (défaut ouvert A3, absent de STATUS).

### UC-33 — Examiner les propositions (actions et décisions) : partiel

*État annoncé* : vérifié (Linux)

Pour les propositions saisies depuis les notes de réunion, tout marche et est prouvé en e2e : accepter, modifier puis accepter, rejeter avec motif obligatoire, alerte de doublon, proposition périmée refusée, et rien au registre avant le clic (une seule action avant l'examen). Le code confirme que l'assistant et la transcription ne font que créer des propositions. Mais pour les propositions d'IA (issues d'une transcription ou de l'onglet « Assistants »), l'écran n'offre que « Valider » / « Rejeter » avec une note fixe : « modifier » n'existe pas, alors que le critère l'exige pour chaque proposition. La décision entre deux postes repose sur la suite qualité (deux instances), non rejouée dans les faits fournis, et jamais sur deux vrais PC.

### UC-34 — Source, doublons, contradictions : partiel

*État annoncé* : vérifié (Linux)

Le parcours manuel marche de bout en bout dans l'application réelle : depuis les notes d'un point de réunion, la proposition garde son extrait source, les doublons possibles sont signalés sans bloquer et l'acceptation demande une confirmation ; en équipe, les propositions restent cohérentes entre deux instances. Le cas n'est pourtant pas tenu en entier : les propositions d'un assistant (notes ou transcription) se valident dans l'onglet « Assistants » sans aucune alerte de doublon ni de contradiction, la « contradiction » n'est qu'une ressemblance de titre avec une décision déjà prise (aucun essai e2e), et pour une transcription la proposition ne porte qu'une mention, sans renvoi vers le texte. Constats faits par lecture du code et recoupement avec les essais déjà exécutés (aucun essai relancé ; la tête réelle est 82a7da3f, code identique à 8f6bfc24).

### UC-35 — Intégrer les éléments validés : fonctionnel

*État annoncé* : vérifié (Linux)

Le parcours est prouvé de bout en bout dans l'application réelle (e2e meetings.spec.ts, réussi lors des e2e complets V8, code inchangé depuis) : l'action proposée n'entre au registre qu'à l'acceptation, reçoit une référence (A-2), apparaît sous cette référence dans Actions, Kanban, Planning et Calendrier avec sa provenance, est suggérée à la réunion suivante et survit à un redémarrage. Le tableau de bord n'est pas contrôlé dans ce parcours, mais il lit les mêmes objets sans filtre d'origine et cockpit.spec.ts l'exerce sur des actions ordinaires. Restent des détails : clic de provenance jamais essayé, action sans échéance absente du Calendrier. Constats par lecture du code et des essais déjà exécutés (aucun essai relancé).

### UC-36 — Comptes, rôles, droits : partiel

*État annoncé* : intégré (Linux)

L'essentiel marche et est bien prouvé sous Linux : passage en équipe, comptes, rôles personnalisables copiés d'un préréglage, attribution par espace ou projet, refus par défaut expliqué et tracé au Journal, aperçu des permissions effectives, partage simple d'un projet et responsable N+1 ; le mode individuel n'exige aucun compte. Le catalogue couvre chaque méthode de l'API (test unitaire). Mais le cas n'est pas entièrement prouvé ni sûr par défaut : le compte se choisit dans une liste sans authentification (code local facultatif, désactivé par défaut), les portées « type d'objet » et « objet » et les règles conditionnelles ne sont prouvées que par des essais de couche, et deux essais de la suite qualité sur les droits sont périmés depuis RC-16, la fin de N3 n'ayant jamais tourné. Constats par lecture du code et des essais déjà exécutés (aucun essai relancé).

### UC-37 — Historique (Journal de l'espace) : fonctionnel

*État annoncé* : vérifié (Linux) ; e2e Windows hébergé vert ; recette humaine Windows 11 non faite

Le Journal marche de bout en bout dans l'application assemblée : on voit qui a fait quoi et quand, on filtre par projet et par auteur, on ouvre le détail avant/après, l'intégrité est contrôlée et l'export CSV est chiffré. L'impossibilité de modifier le journal est posée par des déclencheurs de base de données, prouvés par un essai d'intégration, et aucune méthode de l'API ne permet d'écrire dans la table. Les réserves sont mineures : les notes et l'ordre du jour des réunions sont inscrits sans valeurs avant/après, et « non modifiable » reste un contrôle (pas de chaînage d'empreintes), limite déjà écrite dans STATUS.md.

### UC-38 — Extensions (installer et gérer) : partiel

*État annoncé* : vérifié (Linux) ; code isolé intégré (Linux) ; code désactivé sous Windows et macOS

Les extensions de contenu (méthodes, modèles, packs) fonctionnent de bout en bout : inspection avec version, permissions, compatibilité et signature, installation confirmée, désactivation, désinstallation sans perte, relance, journal lisible, noyau intact sans extension. Les extensions qui exécutent du code, pourtant le besoin confirmé (R-17, R-29), ne sont pas prouvées à la tête : le seul essai qui lance le vrai bac à sable est ignoré, tous les autres essais d'écran vérifient l'échec explicite ou utilisent un hôte factice, l'essai d'évasion X4-1 n'a jamais été exécuté, et sous Windows (plateforme visée) le code est désactivé par décision. Le cas n'est donc fonctionnel que pour la part déclarative.

### UC-39 — Expert : connecter un outil externe (connecteurs par fichiers, connexions directes en lecture seule Redmine, GitLab, OpenProject, Azure DevOps Server) : partiel

*État annoncé* : vérifié (Linux)

Les connecteurs par fichiers (CSV, XLSX, ICS, WebDAV) sont prouvés de bout en bout par des e2e qui ont tourné. La connexion à un outil (Redmine en premier) va au bout par l'écran « Depuis un outil » (création, clé au coffre, test, analyse, application, relance sans doublon), mais seulement sur serveur simulé, et l'e2e ne le prouve qu'après avoir décoché six champs sur sept. Au HEAD, la première validation avec les correspondances proposées d'office est refusée pour les quatre outils, et l'écran parle comme un connecteur de fichiers (« Serveur WebDAV », « Colonne du fichier », « le fichier sera créé ») alors qu'il est en lecture seule. GitLab, OpenProject et Azure DevOps Server n'ont aucun e2e (intégration seulement) ; la correction CORR-UC39-ECRAN est prévue mais absente du code (aucune branche, texte inchangé).

### UC-40 — Administrateur : choisir des fournisseurs de stockage, documents, transcription et IA : partiel

*État annoncé* : intégré (Linux)

Le choix d'un fournisseur d'IA ou de transcription marche de bout en bout dans l'application : catalogue, réglage, test de connexion, activation seulement après accord, clé au coffre. Les essais qui l'exercent ont tous tourné et réussi, mais contre un serveur simulé : aucun vrai compte (OpenAI, Anthropic, Gemini...) n'a jamais été essayé, et le moteur de transcription locale n'a été joué qu'avec un travailleur factice. En revanche, le titre du cas promet aussi des fournisseurs de stockage et de documents : il n'existe aucun écran pour les choisir ou les remplacer (les formats de documents sont une liste fixe dans le code). Code des fournisseurs identique entre 8f6bfc24 et la tête 82a7da3f (les 24 fichiers modifiés depuis touchent connecteurs, documents, sauvegarde et import, pas les fournisseurs).

### UC-41 — Utilisateur : solliciter les assistants Projet, Réunion ou Administration : partiel

*État annoncé* : intégré (Linux)

Seul l'assistant « Réunion — actions » existe et marche de bout en bout : aperçu exact des données envoyées, envoi, propositions que la personne valide ou rejette, sans rien créer d'office (preuves e2e passées, mais avec un serveur d'assistant simulé uniquement). Les assistants « Projet » (questions et point sur un projet) et « Administration » (questions sur la configuration) ne sont pas disponibles : le code actuel est un bouchon qui répond « non pris en charge », aucun écran ne les propose, et aucun essai ne prouve autre chose que ce refus. Rien dans la branche non intégrée claude/chantier-ap-assistants n'apporte non plus leur moteur (seule la tranche T3, accord par assistant, y est construite, en pause). L'IA désactivée ne gêne pas le reste de l'application.

### UC-42 — Collaboration (même espace depuis plusieurs ordinateurs) : partiel

*État annoncé* : en développement

Le socle d'équipe marche sur un seul ordinateur, en boucle locale : mise en équipe, point de synchronisation, inscription d'un poste, écritures répliquées, droits, conflits présentés et arbitrés, copie partielle en lecture seule. Cela est prouvé par des essais d'interface (e2e) et par la suite qualité à deux instances (27 réussis en V11Q2, 12 sur 14 en V11Q1 dont 2 essais périmés corrigés depuis). Les fonctions récentes (partage des imports, dossier partagé et réalignement, réunions avec invités, partage des transcriptions) ne sont prouvées que par des essais d'intégration, sans interface ni deux vrais PC. Ce qui ne marche pas : les documents, leurs versions et les packs ne sont pas partagés entre postes (le « Dossier des documents » ne partage que l'emplacement des fichiers), 5 conflits à deux postes divergent sans alerte (it.fails ouverts), et deux textes d'écran disent le contraire de ce que fait le code.


## 9. Écarts majeurs et bloquants confirmés par contre-vérification

- **UC-02** — majeure (auditeur : majeure) — Conflits entre deux postes non détectés pour cinq écritures : point d'ordre du jour (A2) et notes générales (A3) d'une réunion modifiés sur deux postes (l'écriture de B est appliquée par-dessus celle de A sans conflit, B diverge), référence de base capturée pendant qu'un jalon est planifié ailleurs (A5), compte associé à un rôl…
  - *Contre-vérification* : Écart réel et reproduit. L'espace de travail local d'UC-02 n'est pas touché : sa ligne STATUS est « vérifié (Linux) ». L'écart relève de la synchronisation à plusieurs postes. Il pèse sur UC-02 uniquement par la clause R-03 de son énoncé (docs/USE_CASES.md:10), et son foyer est UC-42, déjà « en développement ». Le rattacher à UC-02 est donc discutable. Ce qu'une personne verrait, avec deux postes qui modifient la même note de réunion (A2, A3) hors ligne : - Le poste B termine sa synchronisation avec un message de…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:934, 956, 994, 1005, 1016 (it.fails) et en-tête lignes 38-43 ; docs/STATUS.md ligne UC-42 · documenté : oui
- **UC-06** — majeure (auditeur : majeure) — Les dates à barre oblique sont toujours lues JJ/MM/AAAA. Un export au format MM/JJ/AAAA dont jour et mois valent 12 ou moins (« 10/09/2026 » = 9 octobre) est converti en 10 septembre, sans erreur ni avertissement. Seul un jour supérieur à 12 est refusé. Redmine, que le profil annonce « français ou anglais », écrit ses dates ave…
  - *Contre-vérification* : Écart retrouvé et confirmé à tous les points ; je n'ai trouvé ni essai qui le couvre, ni correction postérieure, ni contournement dans l'interface. Ce que verrait une personne : elle importe un export Redmine en anglais (ou tout CSV américain), par exemple « 10/09/2026 » qui signifie 9 octobre. L'aperçu montre « 10/09/2026 » (affichage JJ/MM/AAAA), qui ressemble à la source, sans erreur ni avertissement. L'import écrit le 10 septembre 2026, soit une échéance fausse d'un mois. Elle ne voit un problème que si le jou…
  - *Preuve citée* : src/core/domain/values.ts:58-69 ; tests/unit/imports.test.ts:218-221 (05/03/2026 → 2026-03-05) ; tests/fixtures/imports/redmine/export-en.csv (dates ISO) ; docs/guide/10-import.md:100-103 ; public :… · documenté : non
- **UC-06** — majeure (auditeur : majeure) — Pour Jira, Microsoft Project, Smartsheet, Asana, monday.com et Azure DevOps Server, les noms de colonnes et les statuts sont écrits de mémoire, non lus à la source ; aucun export réel n'a été essayé. Les formats de date propres à ces outils (par exemple « 30/Sep/26 ») sont refusés ligne par ligne, et l'année sur deux chiffres e…
  - *Contre-vérification* : Ce qu'une personne verrait : elle choisit « Profil d'outil » (Jira, MS Project, Smartsheet, Asana, monday.com ou Azure DevOps Server). L'écran affiche seulement « Essayé sur fichier fabriqué : les noms de colonnes sont à confirmer sur un export réel » (src/renderer/features/imports/SavedMappingBar.tsx). Il ne dit rien des formats de date. Si une colonne n'est pas reconnue, elle est listée et non importée, sans donnée fausse. Si l'export CSV écrit ses dates comme « 30/Sep/26 », avec une heure, avec le mois avant le…
  - *Preuve citée* : src/core/imports/profiles.ts:6-10,86,108,123,146,166,263 (sources '[N]') ; src/core/domain/values.ts:59,69-70 ; docs/STATUS.md:53 (Limites) · documenté : oui
- **UC-07** — majeure (auditeur : majeure) — Un champ de la fiche projet de type « Référence à un élément » peut être ajouté au Studio et publié sans alerte, mais la fiche projet et l'assistant « Nouveau projet » n'affichent aucun choix (liste vide « — »). S'il est obligatoire, le projet ne peut plus être créé à l'écran. Le noyau n'applique aucun contrôle d'existence, de…
  - *Contre-vérification* : Un auteur de méthode peut ajouter au Studio un champ de la fiche projet « Référence à un élément » et le publier sans alerte. Ensuite : - Le menu de ce champ est vide, dans la fiche du projet comme dans l'assistant « Nouveau projet » : il n'a que le choix « — ». - Si le champ est obligatoire, l'assistant refuse la création avec « Le champ « X » est obligatoire », sans aucune valeur possible à choisir. Le projet ne peut pas être créé à l'écran. - Si le champ est facultatif, il reste inutilisable à l'écran. - Par l'…
  - *Preuve citée* : ProjectSheet.tsx:84 et NewProjectWizard.tsx:198 et :422 appellent FieldInput sans referenceOptions (git grep referenceOptions : seulement ItemEditor.tsx:359 et trois écrans de réunion) ; FieldInput.t… · documenté : non
- **UC-13** — majeure (auditeur : majeure) — Brouillon de méthode entre deux PC : aucun choix n'est proposé en cas de modification des deux côtés ; le guide dit que « les deux PC peuvent garder des versions différentes », la fiche STU dit que « le dernier PC à écrire garde sa version ». Le travail non publié d'un des deux postes peut donc être écrasé ou diverger sans mess…
  - *Contre-vérification* : L'écart est réel, et je l'ai rejoué moi-même. Quand deux PC d'une même équipe modifient le même brouillon de méthode avant de se synchroniser, aucune fenêtre « Brouillon modifié ailleurs » n'apparaît et aucun message ne s'affiche. La synchronisation réussit sans refus. Une des deux saisies est remplacée sur l'un des PC. Les deux PC peuvent aussi finir avec deux contenus différents du même brouillon, ce qui est le cas dans l'essai d'intégration. Le seul contournement est une consigne dans le guide : ne pas modifier…
  - *Preuve citée* : docs/guide/03-methodes-studio.md (ligne « Brouillon modifié ailleurs ») ; docs/chantiers/STU-studio-methodes.md:356-359 et :669 ; src/backend/modules/sync/recovery-fields.ts:82 ('methods.updateDraft'… · documenté : oui
- **UC-19** — majeure (auditeur : majeure) — En équipe, le rejeu de baselines.capture recalcule l'instantané (éléments, jalons, budget) sur l'état du poste qui rejoue : si un poste a planifié un jalon avant de recevoir la référence de l'autre, les postes et le point gardent des références différentes, sans avertissement. L'essai cible est figé en it.fails.
  - *Contre-vérification* : Écart confirmé, tel que décrit par l'auditeur. Pas de preuve de réfutation : ni essai passant, ni correction, ni contournement. Les lignes de preuve citées sont justes à 8f6bfc24, et HEAD (6db0d182) n'a pas touché ces fichiers. Ce que verrait une personne : A capture une référence, par exemple « Référence initiale », et la synchronise. B a déjà planifié un jalon (cadrage → 2026-11-16) sans avoir tiré. À sa synchronisation, B rejoue la capture sur son propre état, donc la référence de B contient la date de B dans l…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:994 (it.fails « A5 (cible, défaut ouvert) ») ; src/backend/modules/core/baselines.ts:75-90 (instantané construit à l'appel, donc aussi au rejeu) ; docs… · documenté : oui
- **UC-28** — majeure (auditeur : majeure) — Aucune modification n'a jamais été faite avec un vrai Word, Excel ou LibreOffice. Dans tous les essais, la retouche est simulée par réécriture du XML. Si un éditeur réel perd les contrôles balisés (contrôles de contenu DOCX, signets ODF/RTF, noms définis « _pos. » des classeurs), les écarts seraient faux : « Emplacement retiré…
  - *Contre-vérification* : Le texte de l'auditeur est confirmé et même renforcé : la perte n'est plus seulement « non vérifiée », elle est constatée pour les classeurs ODF. Une personne qui ouvre dans LibreOffice Calc un .ods ou .fods généré par Project OS et l'enregistre, sans rien modifier, voit à la synchronisation suivante un faux écart « Emplacement retiré du document » pour chaque emplacement (scalaires et cellules de liste). La détection des divergences est alors inutilisable pour ce format. Rien n'est écrit à tort ni corrompu : les…
  - *Preuve citée* : tests/e2e/documents.spec.ts:153 (editDocx/setControlText, tests/fixtures/documents/docx-builder.ts:79, 94) ; tests/integration/formats-odf.test.ts:46, formats-classeurs.test.ts:49 et :156, formats-rt… · documenté : oui
- **UC-29** — majeure (auditeur : majeure) — Défauts ouverts en équipe : si deux postes modifient en même temps un point de l'ordre du jour (meetings.updateAgendaPoint) ou les notes générales d'une réunion (meetings.updateNotes), aucun conflit n'est présenté. La seconde écriture est appliquée par-dessus la première, puis rejouée en sens inverse. Les deux espaces divergent…
  - *Contre-vérification* : Écart confirmé. Je l'ai retrouvé dans le code (aucun `rev`, événements sans changements par clé) et par l'essai : A2 et A3 sont toujours en échec attendu. Ce que verrait une personne : deux postes d'une équipe modifient en même temps les notes d'un point d'ordre du jour ou les notes générales d'une réunion. Aucun écran de conflit ne s'affiche. La synchronisation indique « ok » sans refus. Après les échanges, un poste affiche le texte de l'autre et la saisie du premier disparaît de son écran. Les empreintes des tab…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:1005 (A2, it.fails) et :1016 (A3, it.fails), commentaire l.1000-1004 ; en-tête du fichier l.37-39 ; docs/STATUS.md ligne UC-42 (« défauts voisins figés… · documenté : oui
- **UC-30** — majeure (auditeur : majeure) — Diapositive masquée : LibreOffice ne l'exporte pas dans le PDF, mais la lecture des notes compte toutes les diapositives de la présentation. Les notes d'une diapositive masquée sont alors affichées sur la diapositive visible suivante, et chaque note suivante est décalée, sans avertissement. Le numéro « Diapositive i sur N » ne…
  - *Contre-vérification* : Ce que verrait la personne : dans la console de séance, sur une présentation contenant une diapositive masquée (courant dans les vrais jeux de diapositives), les images de la diapositive courante et de la suivante sont justes, car le PDF saute la diapositive masquée. En revanche, « Notes de l'orateur » affiche celles de la diapositive masquée, puis chaque note suivante est décalée d'un rang, sans avertissement. Dans le cas du fichier d'essai, les notes de la diapo 1 masquée apparaissent sur la diapo 2, qui en est…
  - *Preuve citée* : Essai hors dépôt avec le soffice local : note.pptx du dépôt (2 diapositives), `show="0"` ajouté à la diapositive 1 → PDF produit de 1 page (la version non modifiée donne 2 pages). Code : src/backend/… · documenté : non
- **UC-32** — majeure (auditeur : majeure) — En mode équipe, les notes générales d'une réunion (meetings.updateNotes) ou les notes d'un point d'ordre du jour (meetings.updateAgendaPoint) modifiées sur deux postes avant synchronisation ne donnent aucun conflit : l'écriture de B est appliquée au point par-dessus celle de A, puis B rejoue celle de A et les trois espaces dive…
  - *Contre-vérification* : Ce que verrait une personne : en équipe, Camille (A) et Lou (B) modifient les mêmes notes avant de se synchroniser. Aucun conflit, aucun refus et aucun message. Lou synchronise : sa saisie devient la valeur du point. Puis son poste reçoit et rejoue celle de Camille par-dessus la sienne. Résultat durable : le point et le poste de Camille affichent le texte de Lou, le poste de Lou affiche celui de Camille. Les notes générales et les notes des points alimentent le compte rendu, que Lou peut donc générer ou publier de…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:995-1024 (A2, A3 en it.fails) ; décrit seulement dans docs/conception/propositions-2026-10-17/sync-documents.md (CA-11, T0m) et docs/revue/domaine-C-20… · documenté : non
- **UC-34** — majeure (auditeur : majeure) — Les propositions d'un assistant (notes de réunion ou transcription) se valident dans l'onglet « Assistants » par un simple bouton « Valider », sans alerte de doublon ni de contradiction et sans confirmation. Un doublon ou une décision opposée passe sans signal. Seul avertissement : « Recommencer quand même (risque de doublons)…
  - *Contre-vérification* : Ce qu'une personne voit : après l'envoi d'une transcription ou de notes à l'assistant, la proposition apparaît dans Projet > Assistants, ou dans le panneau « Propositions des assistants » de la réunion, avec son extrait de justification et deux boutons, Valider et Rejeter. Un clic sur Valider crée l'objet tout de suite. Si une action ouverte presque identique existe déjà, si une autre proposition semblable attend, ou si une décision proche a déjà été prise, aucune alerte n'est montrée. La même proposition saisie d…
  - *Preuve citée* : src/renderer/features/providers/AssistantsTab.tsx:41 (proposals.accept direct) ; src/renderer/features/projects/ProposalsTab.tsx:6 et 22-26 (renvoi vers « alertes propres ») ; src/backend/modules/mee… · documenté : non
- **UC-34** — majeure (auditeur : majeure) — En espace d'équipe, les notes de point d'ordre du jour et les notes générales d'une réunion modifiées en même temps sur deux postes ne produisent aucun conflit et laissent le second poste divergent. Ces notes sont la source des propositions. Défauts figés en it.fails (A2, A3) ; cinq échecs attendus au total dans ce fichier.
  - *Contre-vérification* : Le défaut est réel, ouvert et visible : en équipe, si deux postes modifient en parallèle les notes d'un même point d'ordre du jour ou les notes générales d'une même réunion, aucun conflit n'est présenté. La dernière écriture est rejouée par-dessus l'autre. Selon le commentaire de l'essai (`sync-capacites-equipe.test.ts:~997-1000`, constat [V]), le second poste (B) garde alors le texte de l'autre (Camille) alors que le point et A affichent celui de B (Lou). Je n'ai pas lu moi-même le message d'échec interne : `it.f…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:1005 (A2) et :1016 (A3) ; docs/STATUS.md ligne UC-42 (« défauts voisins figés en it.fails ») · documenté : oui
- **UC-38** — majeure (auditeur : majeure) — L'essai d'évasion par code natif (X4-1) n'a jamais été exécuté : X4 reste « non fait » jusqu'à un poste de recette Linux autorisé (R-43). La sécurité du bac à sable n'a pas reçu sa revue indépendante complète avant diffusion.
  - *Contre-vérification* : Première phrase de l'auditeur : exacte. L'essai X4-1 n'a jamais tourné (refus « Containment Escape » de l'environnement, aucun poste Linux de recette depuis). X4 reste « non fait ». Je n'ai trouvé ni essai, ni correction, ni contournement qui la couvre. Seconde phrase : exacte avec une nuance. Une revue indépendante de X4 existe (docs/chantiers/controle/revues/2026-09-30-revue-independante-X4.md, « satisfait sous réserves, Linux seulement », sans évasion ni bloquant trouvé, X4-1 laissé ouvert). Ce qui manque, c'es…
  - *Preuve citée* : docs/chantiers/controle/revues/2026-10-01-essai-X4-1.md (essai refusé par l'environnement) ; docs/STATUS.md ligne UC-38 (« X4 non fait… R-43 ») ; docs/coordination/ECARTS.md EC-40 · documenté : oui
- **UC-40** — majeure (auditeur : majeure) — Pas de choix ni de remplacement de fournisseurs de DOCUMENTS : les adaptateurs de format sont une liste figée dans le code, aucun écran, aucun contrat de fournisseur branché sur la page Fournisseurs.
  - *Contre-vérification* : Écart retrouvé et exact. Sur la page « Fournisseurs », un administrateur peut choisir, tester et activer des assistants IA, de la transcription et des connecteurs d'outils. Il ne voit rien pour les documents. Les 13 formats (Word, ODF, Excel, PowerPoint, RTF…) sont fixés dans le code. L'écran « Formats pris en charge » montre la matrice sans rien permettre de changer. Il montre aussi l'état du convertisseur LibreOffice facultatif, avec un bouton « Détecter de nouveau » ; ce convertisseur ne se choisit que par la v…
  - *Preuve citée* : src/backend/modules/documents/adapters.ts (const ADAPTERS) ; docs/STATUS.md ligne UC-40 : « Reste : ... fournisseurs « documents » (FORMATS, en développement) » · documenté : oui
- **UC-41** — majeure (auditeur : bloquante) — Deux des trois assistants nommés par le cas d'usage (Projet, Administration) n'existent pas : les trois méthodes providers.askPreview, providers.ask et providers.askRuns répondent toujours UNSUPPORTED (« ne sont pas encore disponibles dans cette version ») et l'interface ne les appelle nulle part. La tranche T0 n'a livré que le…
  - *Contre-vérification* : Écart confirmé : l'assistant « Réunion — actions » existe et marche (onglet de projet « Assistants », aperçu des données, envoi confirmé, propositions à valider, e2e sur serveur simulé). Les assistants « Projet » et « Administration » n'existent pas. Aucun écran ne permet de leur poser une question. Les trois méthodes API répondent UNSUPPORTED si on les appelle directement, mais l'interface ne les appelle pas : l'utilisateur ne voit donc ni erreur ni bouton mort. Il constate seulement l'absence. Le contrat, les dr…
  - *Preuve citée* : src/backend/modules/providers/ask-service.ts (bouchon, l.21 et l.33-43) ; src/core/providers/assistants.ts (ASSISTANT_KINDS = ['meeting-actions']) ; tests/integration/providers-run-ledger.test.ts:385… · documenté : oui
- **UC-41** — majeure (auditeur : majeure) — Aucun assistant n'a été essayé avec un vrai fournisseur (OpenAI, Anthropic, Gemini, Azure, Ollama ou LM Studio réels) : la preuve est un serveur simulé par protocole.
  - *Contre-vérification* : Écart confirmé et déjà documenté : le chemin « Réunion — actions » (aperçu des données, envoi, propositions, validation) n'a été exercé que contre un serveur simulé par protocole. Rien n'a été essayé avec OpenAI, Anthropic, Gemini ou Azure réels. Ollama et LM Studio ne l'ont pas été non plus. Ce qu'une personne verrait : l'interface ne trompe pas. La page Fournisseurs affiche « testé sur serveur simulé » et précise (ProvidersPage.tsx:160) que « la compatibilité avec le service réel reste à vérifier ». Aucun fourni…
  - *Preuve citée* : docs/STATUS.md UC-41 : « Reste : ... essai sur un vrai compte » ; docs/guide/12-connecteurs-assistants.md (« Simulé seulement ») · documenté : oui
- **UC-42** — majeure (auditeur : majeure) — Les documents (fiches, versions, modèles) et les packs ne sont pas répliqués entre postes : un document généré ou versionné sur un poste d'équipe reste sur ce poste. Le « Dossier des documents » ne partage que l'emplacement des fichiers, pas les lignes de documents. Le journal du poste doit le dire (« écrit localement, non sync…
  - *Contre-vérification* : Ce qu'une personne verrait en équipe (deux postes inscrits au même point). Un document généré, importé ou versionné sur le poste A (par exemple « Ajouter depuis la bibliothèque ») n'apparaît jamais sur le poste B. Les modèles de documents et les packs non plus. Le « Dossier des documents » peut partager les fichiers sur un lecteur réseau, mais pas les fiches ni les versions. Le poste B ne verrait donc pas les lignes qui décrivent ces fichiers, même avec le dossier partagé. Le seul signalement est le journal de syn…
  - *Preuve citée* : src/backend/modules/documents/index.ts:247-249 ; src/backend/api/dispatcher.ts:75 ; src/backend/modules/packs/index.ts:30 ; docs/STATUS.md:89 (« Reste à développer ») ; docs/guide/08-documents-modele… · documenté : oui
- **UC-42** — majeure (auditeur : majeure) — Réunions modifiées en même temps sur deux postes (point d'ordre du jour, notes générales) : aucun conflit n'est présenté ; au point l'écriture de B écrase celle de A, puis B rejoue celle de A par-dessus la sienne et diverge. Les trois copies ne convergent pas et une saisie est perdue sans avertissement.
  - *Contre-vérification* : Ce que verrait une personne : deux PC modifient en même temps les notes d'un point d'ordre du jour, ou les notes générales d'une même réunion (l'un n'a pas encore tiré ce que l'autre a envoyé). Le point accepte les deux saisies sans conflit : la seconde écrase la première, et le poste de l'auteur de la première affiche alors la seconde. Le second poste, lui, rejoue la première saisie par-dessus la sienne et garde un texte différent des deux autres, sans conflit, avertissement ni écran d'arbitrage, et il ne se réta…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:1005 (A2) et :1016 (A3), it.fails ; commentaire :1001-1004 ; en-tête :38-40 · documenté : oui
- **UC-42** — majeure (auditeur : majeure) — Référence de base capturée sur A pendant qu'un jalon est planifié sur B : B garde un autre instantané que le point et A. Rôle de projet avec un compte associé différent sur A et B : aucun conflit, B garde son compte alors que le point et A ont celui de A. L'effet sur les droits de B n'est pas établi par mes lectures.
  - *Contre-vérification* : Les deux écarts sont réels et connus : défauts ouverts, figés en `it.fails` et cités dans STATUS. Une correction postérieure ou un contournement dans l'interface, je n'en ai trouvé aucun. A5, le plus lourd : la référence de base de A est rejouée sur B à partir de l'état local de B. Si B a déjà planifié un jalon, son instantané des jalons diffère de celui de A et du point. Dans l'onglet Références du projet, la comparaison aux jalons donne alors des écarts différents selon le poste. Aucun conflit ni divergence n'es…
  - *Preuve citée* : tests/integration/sync-capacites-equipe.test.ts:994 (A5) et :934 (A6), it.fails · documenté : oui

## 10. Écarts réfutés ou déjà corrigés

- **UC-25** — Sur une version .one (et tout format hors des quatre familles convertibles : .eml, XML Word 2003, .mpx…), « Aperçu fidèle (PDF) » et « Exporter en PDF… » sont actifs. L'aperçu échoue avec « le format… → *réfuté ou déjà corrigé* : L'écart décrit existait bien à 8f6bfc24 et à 17696dbf, mais il est corrigé sur la tête réelle 6db0d182. L'affirmation « la correction est seulement lancée, aucun code n'a changé » est fausse : la correction est livrée et fusionnée. Sur une version .one, ou sur tout format hors des quatre familles (.eml, XML Word 2003,…
- **UC-30** — Notes d'un .pptx enregistré depuis LibreOffice Impress : le fichier de notes n'a pas de cadre `<p:ph>`, et la lecture ne retient que `type="body"`. Toutes les notes sortent `null`, et l'écran affiche… → *réfuté ou déjà corrigé* : L'affirmation « seuls les .pptx PowerPoint sont couverts » est fausse. Pour un deck fait dans Impress avec des notes saisies normalement (vue Notes), l'enregistrement en .pptx met les notes dans un cadre « corps » (`type="body"`). Les notes s'affichent alors dans la console. L'écart observé vient de l'échantillon : un…
- **UC-39** — Création par défaut refusée pour les quatre outils : le formulaire coche tous les champs du type et propose pour colonne leur libellé ; le connecteur refuse « Description » (Redmine, OpenProject et G… → *réfuté ou déjà corrigé* : La personne qui ouvre aujourd'hui « Nouvelle connexion » puis « Depuis un outil » voit les colonnes que l'outil ne lit pas décochées (Description pour Redmine, plus Priorité, Début, Échéance pour GitLab, OpenProject et Azure, selon le descripteur). La première validation passe sans décocher à la main. Si elle saisit u…
- **UC-39** — L'écran d'une connexion à un outil emploie le vocabulaire du fichier : « Serveur WebDAV », « Genre : Tableur d'échange », « Colonne du fichier », « (le fichier sera créé) », « Nouvelle ligne du fichi… → *réfuté ou déjà corrigé* : L'écart décrit était vrai à 8f6bfc24 (ConnectionAccess affichait « Serveur WebDAV » sans condition, la liste « Tableur d'échange », etc.). Il est corrigé sur la tête réelle 61d39c03, avec des essais verts. Une personne qui crée ou ouvre une connexion Redmine, GitLab, OpenProject ou Azure DevOps voit maintenant « Accès…
- **UC-39** — Version d'API refusée par l'outil (400, cas Azure) : le message dit seulement « réponse inattendue de l'outil (400) », sans citer la version d'API ni le champ qui la règle. Un serveur sur site plus a… → *réfuté ou déjà corrigé* : L'écart était réel à 8f6bfc24 : une personne y voyait seulement « réponse inattendue de l'outil (400) », sans piste. Il est corrigé à HEAD (61d39c03) par c408fefc, avec un essai d'intégration qui passe. L'écran de test de connexion et la synchronisation affichent désormais la version d'API demandée (« 5.0 » dans l'ess…
- **UC-42** — Au réalignement de la copie (changement de portée des droits), les écritures de ce poste jamais acceptées par le point, dont les documents faits sur ce poste, ne sont plus dans la copie ; elles sont… → *réfuté ou déjà corrigé* : Ce qu'une personne voit : après la perte de droits sur un projet, le bilan de synchronisation le dit, et la page de synchronisation (RecoveryFolder, « Travail non retenu par l'équipe ») liste le document fait sur ce poste avec son titre. Elle peut le consulter, l'exporter avec son fichier ou l'effacer ; rien n'est ret…

## 11. Ce que le critique de complétude ajoute (écrit dans les registres, absent de l'audit)

Méthode : j'ai lu les cinq sources en entier à la tête réelle 61d39c03 (branche claude/scr-integration), qui est 23 commits après 8f6bfc24. `git diff 8f6bfc24..HEAD` est vide pour STATUS.md, ECARTS.md, ANOMALIES.md, l'inventaire des essais ignorés et sync-capacites-equipe.test.ts, donc la comparaison porte sur le même texte. Les 18 fichiers de src/ modifiés depuis (connecteurs, assistant d'import, dialogue de restauration, dossier des documents, ONE, PDF) peuvent avoir rendu périmés certains items de l'audit sur UC-39, UC-06, UC-02 et UC-03 ; je ne l'ai pas examiné. Je n'ai rien rejoué : tout est lu dans les documents et le code. Ce qui figure bien dans l'audit : - (1) Les 5 `it.fails` (A6, RV1, A5, A2, A3) sont couverts : UC-09, UC-19, UC-29, UC-32, UC-34, UC-37, UC-42. Rattachement incomplet : A2 et A3 (notes d'une réunion modifiées sur deux postes) ne sont pas portés par UC-30 (tenue…

- Dernière recette Windows hébergée verte (run 38980506888, 644fd500, 2026-10-17) : le run suivant (38986356989, 2a2dde1c) n'a jamais démarré (paiement GitHub échoué ou plafond de dépenses). Les têtes et portages postérieurs (rejeu Electron à 13 fichiers, PR #11, #13, #14) n'ont donc jamais tourné sous Windows. STATUS dit encore… *(source : docs/qualite/inventaire-essais-ignores-2026-10-16.md:23,60,172-176,428-431 ; docs/STATUS.… ; cas d'usage : UC-01 et toutes les lignes qui citent « Windows hébergé »)*
- Les 7 essais « point HTTPS réel » sont ignorés sous Windows par une garde volontaire (`hasOpenssl` forcé à faux sous win32) : `sync-epinglage` ×5, `sync-contenus-point` ×1, `hosting-certificat` ×1. Ni l'épinglage de certificat, ni `deploy/point/generer-certificat.sh` avec le `sh` de Git pour Windows, ni la résolution de `localh… *(source : docs/qualite/inventaire-essais-ignores-2026-10-16.md:136-142,157,436-437 ; tests/integrat… ; cas d'usage : UC-42, UC-36)*
- Dossier de travail laissé après un succès (export de modèle, export ou aperçu PDF, import exécuté) : seulement tracé sur la sortie d'erreur du poste, faute de champ `warnings` dans les contrats. Décision du propriétaire en attente, recommandation A : ajouter le champ et l'afficher. *(source : docs/STATUS.md:96 (« champ `warnings` des exports (UC-23, UC-25) ») ; détail : docs/OPEN_… ; cas d'usage : UC-23, UC-25, UC-06)*
- Le passage de l'audio par « pièce jointe ou document » (D3-10) n'a jamais été écrit : un audio entré comme pièce jointe ou comme document reste hors accord d'enregistrement et hors règles de conservation. Je n'ai trouvé aucun traitement de l'audio dans `src/backend/modules/documents`, mais je n'ai pas rejoué le parcours. *(source : docs/coordination/ECARTS.md:14 (EC-04 : « audio entré comme pièce jointe ou document : ho… ; cas d'usage : UC-31, UC-30, UC-27)*
- `providers.run` appelé directement n'est pas contrôlé par l'accord d'enregistrement (`recordingGuard`, M2R2-M-5). Un texte lu par `recordings.transcript` peut être envoyé à un assistant sans l'accord distinct d'envoi externe. Seuls `recordings.transcribe` et `recordings.extractActions` sont protégés. Limite écrite, toujours exa… *(source : docs/coordination/ECARTS.md:14 (EC-04, M2R2-M-5) ; docs/chantiers/M-fournisseurs.md:1369,… ; cas d'usage : UC-31, UC-41, UC-40)*
- Chiffrement de la copie locale non fait (ADR-0014 « Proposée », recommandation : s'appuyer sur le chiffrement du disque du poste). Limite écrite : le contrôle d'accès local ne protège pas contre qui détient le fichier de l'espace ni contre un `.posbackup`. *(source : docs/coordination/ECARTS.md:13 (EC-03) et :44 (EC-34 « chiffrement de la copie locale (AD… ; cas d'usage : UC-36, UC-42, UC-03)*
- Packs d'éléments (EC-39, toujours ouvert) : aucun retrait de version par l'interface (la bibliothèque ne retire jamais rien, confirmé : aucun `packs.remove` au contrat) ; un type d'objet entier n'est pas un élément de pack. *(source : docs/coordination/ECARTS.md:49 ; src/core/contracts/api/packs.ts (méthodes list, get, cre… ; cas d'usage : UC-13)*
- Espace sur lecteur réseau (EC-24, fermé avec limites) : un partage non reconnu n'est pas signalé ; le bandeau « une seule personne à la fois » n'a jamais été exercé sous Linux (aucun partage réseau en test) ; le lecteur réseau Windows reste à vérifier. *(source : docs/coordination/ECARTS.md:34 ; cas d'usage : UC-02)*
- Limites écrites d'ouverture et de restauration d'espace : (a) EC-25 : la sauvegarde de sécurité avant mise à jour (`VACUUM INTO`) et l'inventaire des fichiers restent d'un seul tenant, les migrations ne s'annulent pas, et une réouverture ratée depuis un espace ouvert ramène à l'accueil sans message ; (b) EC-35 : un espace resta… *(source : docs/coordination/ECARTS.md:35,45,70 ; cas d'usage : UC-02, UC-03)*
- Portefeuille sur gros espace (EC-19, non fermé) : à 30 000 objets, `portfolio.overview` ≈ 312 ms et `workload` ≈ 307-397 ms dépassent le seuil retenu de 200 ms (F-11). La mesure sous Windows avec des données réelles n'a jamais été faite. L'item de l'audit sur le compte partiel (0,73) est voisin mais ne dit pas cela. *(source : docs/coordination/ECARTS.md:29 ; docs/STATUS.md:68 (« Reste : … mesure de performance ») ; cas d'usage : UC-21)*
- Limites de la synchronisation des capacités (T6) : les postes d'une équipe doivent tous être mis à jour avant d'écrire des capacités (poste d'une version antérieure, essai C8) ; en mode individuel, une saisie égale par l'API change l'heure et l'auteur. Dans le même esprit, ECARTS écrit qu'une version antérieure du logiciel igno… *(source : docs/STATUS.md:89 (UC-42, chantier sync-finance-portefeuille) ; tests/integration/sync-ca… ; cas d'usage : UC-42, UC-18, UC-21, UC-12, UC-20)*
- Dates de jalon suggérées (EC-38) : calcul en jours calendaires seulement (ni jours ouvrés, ni calendrier de fermeture). *(source : docs/coordination/ECARTS.md:48 ; cas d'usage : UC-20, UC-09)*
- Connecteur tableur XLSX (EC-30, fermé avec limites) : archive recompressée (octets différents), objet « Tableau » non étendu aux lignes ajoutées, cellule fusionnée hors ancre écrite mais invisible, « Oui/Non » écrit en texte, `.xlsm`, `.xls`, `.ods` et classeurs protégés non pris en charge. Lecture XLSX : les chaînes partagées… *(source : docs/coordination/ECARTS.md:40,68 ; cas d'usage : UC-39, UC-06)*
- Point de synchronisation : pas de TLS mutuel ; limiteur de tentatives par adresse IP, donc des postes derrière un même proxy ou relais mutualisé partagent la même limite (confirmé dans l'exploitation). *(source : docs/coordination/ECARTS.md:44 (« Limites : pas de TLS mutuel ; limiteur partagé par des… ; cas d'usage : UC-42, UC-36)*
- Contrôle des écritures de services objet par objet (EC-44) : mécanisme coopératif. Un service qui n'appelle pas le crochet `checkServiceWrite` n'est pas contrôlé (COLLABORATION §5.1). N12 n'est vérifié que par lecture. Complément : `BackendApp.dispatcher` n'est privé qu'en TypeScript (SEC-D1, effacé à la compilation), ce qui n'… *(source : docs/coordination/ECARTS.md:54 ; docs/STATUS.md:91 (« `BackendApp.dispatcher` privé en Ty… ; cas d'usage : UC-36, UC-42)*
- Extensions à code (EC-40), limites écrites : le courtier ne peut pas vérifier l'usage des données envoyées au réseau ; le dialogue du système reste ouvert après abandon ; seuls les espaces connus des réglages sont exclus du choix de fichier ; le décompte dépend de la mesure du calcul par Electron. *(source : docs/coordination/ECARTS.md:50 ; cas d'usage : UC-38)*
- Jeton d'accord d'envoi émis par le premier compte d'équipe : il reste valable au retour au mode individuel (même identifiant que le profil du poste). Limite acceptée dans ADR-K1. *(source : docs/coordination/ECARTS.md:13 (EC-03, M2R4-M-6, « limite K-5 ») ; docs/chantiers/K-colla… ; cas d'usage : UC-36, UC-40, UC-41)*
- Rejeu sans droit d'écriture (EC-56) : un objet reçu avant `sync.0007` n'a pas d'auteur connu, seul « prendre acte » est possible au réalignement (MC31-K-5, limite acceptée). La ligne EC-56 se contredit : en-tête « Fermé le 2026-10-02 », fin de ligne « l'écart reste ouvert jusque-là ». *(source : docs/coordination/ECARTS.md:66 ; cas d'usage : UC-42, UC-36)*
- Communications (16 modèles standard) : la « grosse passe » de relecture est reportée à « plus tard » (D-34, D-46). Le collage dans Outlook, Teams et Word réels n'est pas vérifié. La réplication des modèles entre postes n'est prouvée qu'en intégration. D-37 (droits de « objets liés ») est « à vérifier lors de la grosse passe ».… *(source : docs/STATUS.md:91 (« Limites du lot du 2026-10-25 » et du 2026-10-26) ; docs/DECISIONS.md… ; cas d'usage : UC-23, UC-24, UC-25, UC-32)*
- Décisions du 2026-10-26 qui fixent une limite visible : D-32, une personne simplement désignée sur une action à portée partielle ne peut pas cocher les cases de sa liste (droit d'écriture sur le projet exigé) ; D-31, tout compte actif peut créer un projet ; D-36, le pack de méthode SCR-P reste en brouillon non validé (dérogatio… *(source : docs/STATUS.md:91 ; docs/DECISIONS.md:39,40,44 ; cas d'usage : UC-08, UC-36, UC-11, UC-29, UC-30)*
- Décisions du propriétaire encore ouvertes et non reprises : « nom définitif » du produit (7A, avec la signature R-24) ; « périmètre du catalogue initial des connecteurs à vérifier pour la sortie » (UC-39, R-26, hypothèse). *(source : docs/STATUS.md:96 ; cas d'usage : UC-01, UC-39)*
- Application installée, 10 parcours e2e ignorés : `audit-formats`, `documents-pdf`, `local-stt`, `print-port`, `vault:17` et `vault:160` (aiguillages de développement refusés en empaqueté, CH-88), plus `documents-one`, `extensions-host` et `imports-odb` ×2 (jamais joués sous Windows). Deux essais Chromium d'impression PDF sont i… *(source : docs/qualite/inventaire-essais-ignores-2026-10-16.md:97,169-171,241,324-334 ; cas d'usage : UC-01, UC-25, UC-31, UC-23 à UC-28)*
- Registres et écarts à remettre à jour par la coordination : EC-55, `UC01.installation`, `UC19.cout-references`, `UC21.extremites-remplacement`, `UC22.cloture` (archivage), `UC30.capture-micro`, `UC31.actions-extraites-equipe`, `UC36.comptes-droits`, `UC36.ecritures-services`, fiche CORR-IDENTITE. Lignes d'ECARTS périmées : EC-5… *(source : docs/STATUS.md:97 ; docs/coordination/ECARTS.md:49,65 ; docs/chantiers/S-guide.md:577 ; d… ; cas d'usage : UC-01, UC-19, UC-21, UC-22, UC-30, UC-31, UC-36, UC-13)*

## 12. Limites de cette passe

- Les auditeurs ont lu un dépôt qui changeait pendant leur travail (corrections fusionnées entre 07:20 et 07:45 UTC) : plusieurs écarts de l'écran UC-39 et d'OneNote étaient vrais à `8f6bfc24` et sont corrigés à `61d39c03` ; les sceptiques l'ont vérifié (§10).
- 73 agents, 9,48 millions de jetons de sous-agents, 2 657 appels d'outil ; coût en dollars non relevé pour le workflow ; les sessions V11 et CORR coûtent 4,53 $ et 5,42 $.
- Linux seulement ; jamais Windows ; jamais deux PC réels ; jamais une instance réelle ; jamais un vrai fournisseur d'IA ; jamais un vrai Office.
