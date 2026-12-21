# Consigne d'étude — Espace de travail et dossiers de projet (sans code)

Suite de l'audit du 21/12/2026 (version 0.9.1, construction e1751fd). Étude lancée par la coordination le 21/12/2026,
à la demande du propriétaire (D-292 : un chantier = une conversation).

- Code : `etude-espace-projets`
- Branche : `claude/etude-espace-projets`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Fable, effort élevé. **Niveau 3**, cas (c) : choix d'architecture difficile à défaire ensuite, et
  cas (b) : changement de structure des données. Relecture par un sous-agent Opus distinct, effort élevé, pour la
  partie chiffrement, mot de passe et verrou.
- But : dire au propriétaire, en français simple, ce que demande la façon de ranger qu'il souhaite, ce qu'elle coûte,
  ce qu'elle risque, et comment elle prépare le travail à plusieurs chefs de projet. **Aucun code** : un document et
  des questions.

## Ce que le propriétaire a dit (21/12/2026, conversation de la coordination)

1. **Rangement voulu.** « Les projets doivent pouvoir avoir chacun leur propre dossier, qui ne se situe pas forcément
   au même endroit pour chaque projet. L'espace contient tout ce dont l'application a besoin (méthodes…) ; là, par
   contre, il n'y a qu'un seul dossier, et il est de préférence à un autre endroit que les projets. »
2. **Usage.** L'outil sert d'abord à lui seul. Plus tard, plusieurs chefs de projet, avec un portefeuille commun.
3. **Mots.** « Espace de travail » pour le dossier de l'application, toujours écrit en entier ; « volets » pour les
   huit parties du menu d'un projet (aujourd'hui appelées « espaces », D-443).
4. **En suspens jusqu'à cette étude** : clé de secours (FDP-11) ; chiffrement et stockage unique du magasin de fichiers
   (FDP-03, RCD-13, FSE-10).
5. **Contexte.** Il avait du mal à comprendre à quoi sert l'espace si les projets d'autres personnes n'y sont pas ; il
   pensait qu'il suffirait de « garder le lien vers l'endroit où les documents du projet sont stockés ».

## Ce que l'étude doit établir

Partir de l'état réel de `main` (code, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`) ; séparer résultat vérifié,
hypothèse et proposition.

1. **Inventaire.** Ce que contient aujourd'hui un espace, table par table et dossier par dossier, classé en trois :
   propre à un projet ; commun à tous les projets (méthodes, modèles, personnes, calendriers de travail, réglages,
   journal, portefeuille, programmes et arbitrages, dépendances entre projets, charge et ressources, recherche,
   corbeille, extensions, réglages d'IA) ; propre au poste. Dire ce qui est ambigu.
2. **La cible du propriétaire.** Ce que contiendrait un dossier de projet et l'espace de travail ; comment l'espace de
   travail connaît ses projets ; ce qui se passe quand un dossier de projet est déplacé, introuvable (lecteur réseau
   coupé) ou ouvert par un autre poste ; quelle version de méthode un projet garde quand l'espace de travail change ;
   comment les fonctions qui traversent les projets (portefeuille, dépendances, charge d'une personne sur plusieurs
   projets, recherche, tableau de bord, Journal) lisent plusieurs dossiers, et ce qu'elles montrent quand un projet
   manque.
3. **Dossier de projet sur un dossier réseau.** La base est SQLite : dire ce que sa documentation dit des dossiers
   réseau et ce que l'application fait aujourd'hui (espace sur dossier réseau signalé sans blocage, dossier
   synchronisé signalé). Proposer ce qui est sûr, sans le deviner.
4. **Sécurité.** Mot de passe et chiffrement : un par projet, un commun, ou les deux ; clé de secours (FDP-11) ;
   chiffrement du magasin de fichiers (FDP-03, RCD-13, FSE-10) ; verrou par projet (A-6 modifiée le 21/12 : le verrou
   nomme le compte, pas l'ordinateur ; D-379) ; copie de sécurité autonome gardée (D-315).
5. **Sauvegarde et restauration.** D'un projet, de l'espace de travail, de l'ensemble ; sauvegarde programmée (garder
   les 10 dernières, décidé le 21/12) ; restauration comme copie.
6. **Échange par fichier** (prêt, reprise, dépôt, D-312 (1)) : ce qu'il devient si le dossier du projet peut lui-même
   être remis à quelqu'un.
7. **Passage des espaces existants** à la nouvelle forme, sans perte, avec retour arrière (essai réaliste de la 0.9.0
   déjà fait par Essais et fabrication, RCD-08).
8. **Plus tard, plusieurs chefs de projet.** Comment cette cible y mène (une personne par projet à la fois, portefeuille
   commun qui lit les dossiers de projet d'un serveur), comparée à deux autres voies : (A) un seul dossier comme
   aujourd'hui, avec les nouveaux mots ; (C) un serveur d'équipe (D-26, retiré par D-313). Pour chaque voie : ce que
   la V1 doit éviter pour ne pas la bloquer.
9. **Effets sur l'existant** : décisions touchées (D-04, D-33, D-312, D-313, D-315, D-316, D-379, A-6, D-443 et
   celles que tu trouves) ; demandes ouvertes de l'audit (n° 149 à 160 : ce qui resterait valable, ce qui serait à
   refaire) ; essais et parcours d'écran.
10. **Découpage** en tranches livrables et testées, dans l'ordre, avec un effort relatif (S, M, L, XL) et les risques ;
    modèle et effort conseillés pour chaque tranche selon la grille de `CLAUDE.md`.

## Rendu

- Un document nouveau, `ESPACE_DE_TRAVAIL_ET_PROJETS.md`, rangé dans le dossier `docs/conception`, en français simple, sans jargon ni anglicismes :
  en tête, une page « Ce qu'il faut décider », où chaque question au propriétaire a deux à quatre options courtes,
  la recommandation en premier, avec avantage et risque de chaque option ; ensuite le détail des points 1 à 10.
- Une demande en brouillon vers `main`, sans fusion. `npm run lint:docs` passe (code de sortie vérifié).
- Fichiers : seulement ce document. Aucun fichier de `src/`, `tests/` ou `scripts/`, aucun changement de
  `docs/DECISIONS.md` ni de `docs/STATUS.md` (la coordination les met à jour).
- Les questions au propriétaire ne se posent pas dans ta conversation : écris-les dans le document et dans ton
  message final ; la coordination les lui pose et te renvoie ses réponses.
- Compte rendu de fin en trois lignes (niveau 3 signalé en tête), selon `CLAUDE.md`.
