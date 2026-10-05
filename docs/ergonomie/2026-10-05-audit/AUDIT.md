# Audit d'ergonomie et de design — Project OS 0.8.0

- Publication : rapport rendu par un auditeur indépendant de la coordination (agent en lecture seule), reproduit par la coordination sans modification de fond, le 2026-10-05. Demande du propriétaire R-50 (`../../coordination/reponses/REP-20261004-2330-R-50.md`).
- Captures : les 18 captures citées dans la synthèse sont dans `captures/` ; les 90 captures de l'audit étaient dans le dossier de travail de la coordination (non versionné) et se refont avec les scripts de `scripts/` (Playwright sur l'application construite).
- Statut : **propositions, rien n'est décidé ni construit**. Les choix du §7 reviennent au propriétaire.

## 1. En-tête

| Élément | Valeur |
|---|---|
| Date | 2026-10-04 (soir) et 2026-10-05 (nuit), heure UTC |
| Demande | Décision R-50 du propriétaire : « audit d'ergonomie et de design lancé maintenant, plan présenté avant construction » |
| Tête vérifiée | `5b3ee88` (branche `claude/cool-curie-c6snmd`), construite dans un worktree jetable (`node scripts/build.mjs`, sortie 0). Pendant l'audit, la branche est passée à `c6f25a2` (commit de documentation d'un autre acteur) : aucun fichier de `src/` modifié, les constats restent valables. |
| Méthode | Application réelle lancée par Playwright (Electron), profil et dossier d'espaces isolés, données fictives. 7 scripts de parcours (`scripts/tour1.cjs` à `tour7.cjs`), 90 captures regardées une par une, texte de chaque écran relevé mot pour mot (dossier de travail, non versionné). Lecture du code de `src/renderer/` (styles, composants, registre des modules). |
| Critères | 10 heuristiques de Nielsen ; 8 critères de Bastien et Scapin ; WCAG 2.2 (contraste, focus, taille de texte) ; cohérence visuelle ; architecture de l'information |
| Tailles d'écran | 1280 × 800 (portable courant) pour presque tout ; 1920 × 1080 pour 4 captures (90 à 93) |
| Limites | Linux sous serveur X virtuel (xvfb), pas de Windows. Police de substitution : « Segoe UI » absente, remplacée par DejaVu Sans (texte un peu plus large que sous Windows). Champs de date affichés « dd/mm/yyyy » : réglage de langue du poste Linux, à revoir sous Windows. Aucun bouton « Tester la connexion » touché ; aucun service extérieur. Pas de test avec de vrais utilisateurs : les gravités sont l'avis de l'auditeur. Les onglets Risques, Budget, Charge et Documents n'existent dans aucune méthode fournie : pour les voir, une méthode d'exemple des tests (`tests/fixtures/example-methods.ts`, configurations « non validées ») a été importée par l'interface de programmation, comme le font les e2e. |

Légende des statuts utilisés plus bas : **vérifié** (vu à l'écran ou mesuré), **hypothèse** (probable, non prouvé), **proposition** (avis de l'auditeur, à décider), **point ouvert** (choix du propriétaire).

---

## 2. Synthèse pour le propriétaire

1. **Trop d'entrées, mal rangées.** La barre de gauche affiche 17 entrées à la suite, sans groupes. Le travail de tous les jours (Projets) est mélangé avec des réglages techniques (Formats, Point sur ce poste, Packs, Extensions…).
2. **Pas d'écran « Mon travail ».** En ouvrant l'application, on ne voit pas ses actions en retard, ses réunions ou ses décisions à prendre. Il faut ouvrir chaque projet. Dans les listes et le Kanban, une action en retard n'est même pas signalée.
3. **Un écran de projet surchargé.** Un projet a 12 onglets (méthode simple) et jusqu'à 20 (méthode complète), sur 2 ou 3 lignes. Certaines choses existent en double (« Réunions » et « Registre des réunions »).
4. **Un vocabulaire d'informaticien.** On lit à l'écran « builtin.simple », « trait « milestone » », « entités du noyau (C3, C4) », « chantier L », « couvert F3 », « Clé technique », « testé sur serveur simulé ». Plusieurs mots désignent la même chose (élément, objet, objet de travail, type).
5. **Des pièges dans les parcours.** Une décision reste bloquée alors que les champs sont remplis (il faut enregistrer, fermer, rouvrir). Une réunion tenue avec compte rendu publié reste « Planifiée ». Les participants saisis ne sont pas repris dans la fiche. Aucune aide dans l'application.

Bonne nouvelle : la base visuelle est saine (couleurs lisibles, composants communs déjà utilisés). Le gros du travail porte sur le rangement et les mots, pas sur le moteur.

---

## 3. Constats

Gravité : **B** = bloquant pour un débutant ; **G** = gênant ; **C** = cosmétique. Tous les constats ci-dessous sont **vérifiés** sauf mention « hypothèse ».

| N° | Écran | Constat (texte exact entre « ») | Capture | Gravité | Critère enfreint |
|---|---|---|---|---|---|
| 1 | Barre latérale | 17 entrées à plat, sans titre de groupe ni icône : « Projets », « Portefeuille », « Import », « Connecteurs », « Méthodes », « Packs d'éléments », « Extensions », « Fournisseurs », « Enregistrements », « Modèles de documents », « Formats pris en charge », « Mise en place de l'équipe », « Membres et rôles », « Point de synchronisation », « Point sur ce poste », « Journal », « Sauvegarde et restauration ». Réglages rares et travail quotidien au même niveau. | 04, 40 | B | Bastien-Scapin (B-S) : groupement par la localisation ; charge de travail. Nielsen 8 (minimalisme) |
| 2 | Barre latérale | À 1280 × 800, la barre défile dès le premier projet : « Changer d'espace » et le nom du compte sortent de l'écran. Noms de projets tronqués : « Déploiement de la téléph… ». | 11, 61 | G | B-S : lisibilité ; Nielsen 6 |
| 3 | Après ouverture de l'espace | Aucun écran transversal « Mon travail » : l'écran d'arrivée est la liste des projets. Les cartes projet disent « 1 en cours ou à faire · 0 terminé » mais pas le retard. La vision produit (`docs/PRODUCT_VISION.md`) attend pour le débutant « une prochaine action compréhensible ». | 60, 04 | B | Nielsen 6 (reconnaître plutôt que se souvenir) ; B-S : guidage, incitation |
| 4 | Toute l'application | Aucune entrée « Aide », aucun lien vers le guide. Le guide existe pourtant (`docs/guide/`, 13 chapitres) mais hors de l'application. | 04 | B | Nielsen 10 (aide et documentation) |
| 5 | Liste « Actions », Kanban | Action A-1 à échéance « 25/09/2026 » (passée) affichée « À faire » sans aucune marque de retard (vérifié dans le code HTML de la ligne et de la carte). Seuls le tableau de bord et la préparation de réunion la signalent. | 61, 62 | B | Nielsen 1 (visibilité de l'état) ; B-S : guidage (lisibilité, feedback) |
| 6 | Fiche d'une décision | Après saisie du décideur et de la date, le message « Le champ « Décideur » doit être renseigné. » reste affiché et « Enregistrer la décision » reste grisé. Il faut cliquer « Enregistrer » (la fiche se ferme), rouvrir la fiche, puis cliquer « Enregistrer la décision ». Deux boutons « Enregistrer… » de sens différent dans la même fenêtre. | 97, 57, 57b | B | Nielsen 1, 4 (cohérence), 5 (prévention des erreurs) ; B-S : compatibilité, homogénéité |
| 7 | Méthodes fournies | Aucune des 3 méthodes fournies n'a d'onglet Risques, Budget, Charge ou Documents. Un chef de projet ne trouve donc ni risques ni budget sans construire une méthode dans le Studio. (Cause connue : échelles et seuils d'exemple « non validés », en attente d'une décision humaine.) | 11, 77, 78 | B | Nielsen 2 (correspondance avec le monde réel) ; B-S : compatibilité. **Point ouvert** (voir §7) |
| 8 | Écran du projet | 12 onglets (méthode simple), 20 (méthode complète), 8 (méthode vierge), sur 2 à 3 lignes. Les étiquettes de groupe « VUES », « SUIVI », « PROJET » se retrouvent seules en fin de ligne, séparées de leurs onglets. La coupure des lignes change d'un onglet à l'autre (comparer 79a et 79f). | 11, 78, 79a, 79f, 91, 93 | G | B-S : groupement ; Nielsen 8 |
| 9 | Écran du projet | Liste, Kanban, Planning et Calendrier sont 4 onglets alors qu'ils montrent les mêmes actions : ce sont des façons de voir, pas des sujets. | 13 à 16 | G | B-S : groupement/distinction par le format |
| 10 | Réunions | Deux entrées pour la même chose : l'onglet « Registre des réunions » (bouton « + Réunion », formulaire générique) et l'onglet « Réunions » (bouton « Planifier une réunion », formulaire dédié). | 18, 19, 99 | G | Nielsen 4 (cohérence) ; B-S : homogénéité |
| 11 | Réunion, « Fiche et statut » | Participants saisis dans « Tenue » (« Alex Durand », « Sam Leroy ») absents du champ « Participants » de la fiche, qui reste vide : double saisie possible, contraire au principe « une information, pas plusieurs copies ». | 68, 98 | G | B-S : homogénéité ; Nielsen 4 |
| 12 | Réunion | Après la tenue et la publication du compte rendu, la réunion reste « Planifiée », rangée sous « À venir » ; le tableau de bord affiche « Réunions 0 terminé(s) sur 1 ». Le passage à « Tenue » est caché dans « Fiche et statut ». | 71b, 72, 91, 98 | G | Nielsen 1 ; B-S : guidage |
| 13 | Réunion | Le bloc « Enregistrement » (fonction facultative) occupe le haut de l'écran avec un gros bouton bleu grisé « Démarrer l'enregistrement », au-dessus des onglets Préparation / Tenue / Compte rendu. | 66 | G | Nielsen 8 ; B-S : charge de travail |
| 14 | Compte rendu publié | Notifications empilées (5 à l'écran : « Point ajouté à l'ordre du jour » ×2, « Notes enregistrées », « Brouillon généré », « Compte rendu publié : version 1 ») qui cachent le bouton « Publier la version 2 ». | 71, 65 | G | Nielsen 8 ; B-S : charge de travail |
| 15 | Nouveau projet, étape 1 | « Méthode par phases » (la plus riche) est présélectionnée, alors que « Méthode simple » se présente « Pour démarrer vite ». | 05 | G | B-S : incitation, guidage |
| 16 | Nouveau projet, étape 2 | « Paramètres avancés » cache des champs de métier courants (« Objectif », « Responsable du projet », « Date de début », « Date de fin prévue ») mais montre « Version de la méthode » avec « 1.3.0 ». | 10 | G | Nielsen 2 ; B-S : compatibilité |
| 17 | Accueil (premier lancement) | Le formulaire complet « Rejoindre une équipe depuis ce poste » s'affiche dès le premier écran : « Adresse du point à rejoindre », « empreinte SHA-256 donnée par l'administrateur du point (64 caractères hexadécimaux, deux-points et espaces admis) », « Jeton de votre compte … gardé dans le coffre de ce poste ». | 01 | G | Nielsen 8 ; B-S : charge de travail |
| 18 | Tableau de bord d'un projet vide | 9 cartes « Aucun… » sans indiquer quoi faire en premier (pas de « Commencez par ajouter une action »). | 11 | G | B-S : incitation ; Nielsen 10 |
| 19 | Menu « ▾ » à côté de « + Action » | Le menu ne se ferme ni avec Échap ni par un clic ailleurs ; il reste visible derrière la fiche ouverte. Le bouton n'a pas de texte visible (seulement « ▾ »). | 33, 34 | G | Nielsen 3 (contrôle et liberté) ; WCAG 2.1.1 (clavier) |
| 20 | Méthodes | Un clic sur « Méthodes » dans la barre latérale pendant la consultation d'une méthode ne fait rien : l'écran reste sur « Méthode vierge v1.0.0 ». Il faut « Retour au catalogue » ou passer par un autre écran. | 86 | G | Nielsen 3 ; B-S : contrôle explicite |
| 21 | Méthodes | Identifiants techniques sous chaque nom (« builtin.phases », « builtin.simple », « builtin.blank ») ; anciennes versions « 1.2.0 », « 1.1.0 », « 1.0.0 » listées avec 3 boutons chacune (18 boutons) ; séparateurs en gros pointillés. | 44 | G | Nielsen 2, 8 |
| 22 | Nouvelle méthode, Studio | « Clé technique », « Format MAJEUR.MINEUR.CORRECTIF. », « format project-os/method v1 », « user.methode_dsi ». | 87, 88 | G | Nielsen 2 ; B-S : signifiance des codes |
| 23 | Textes de plusieurs écrans | Le mot « Studio » est employé (« À enrichir dans le Studio », « insérés par copie dans un brouillon de méthode depuis le Studio ») alors que le menu s'appelle « Méthodes ». | 05, 45 | G | Nielsen 4 ; B-S : homogénéité |
| 24 | Portefeuille | Chaque carte porte sa règle de calcul : « Objets de travail terminés / objets de travail non annulés, sommés sur les projets (0 / 1) ; même règle que le tableau de bord de chaque projet (risques et lignes budgétaires exclus). » ; « (trait « decision ») » ; « selon le module Finance ». La liste des projets n'arrive qu'après 10 cartes, avec « Non applicable » répété ; tableau plus large que l'écran à 1280 px. | 41, 75, 76, 92 | G | Nielsen 8 ; B-S : densité informationnelle |
| 25 | Portefeuille (tableau) | « Non applicable : La méthode du projet ne définit ni phases ni type de jalon (trait « milestone »). » | 41 (texte) | G | Nielsen 2 ; B-S : signifiance |
| 26 | Dépendances | Vocabulaire « Élément du projet (aval) », « Dépend de (amont) » ; bouton « Exporter le graphe (.vsdx)… » en tête d'un onglet de pilotage. | 12 | G | Nielsen 2 |
| 27 | Fournisseurs | Page de 3 144 px (≈ 4 écrans, 1 067 mots). État de test interne affiché : « testé sur serveur simulé », « Compatibilité avec le service réel à vérifier lors d'une recette avec un compte réel (non faite). », colonne « Protocole » (« openai », « anthropic »), code de décision « (R-31) ». | 47 | G | Nielsen 2, 8 |
| 28 | Formats pris en charge | Page de 5 934 px (≈ 7 écrans, 1 548 mots). Jargon interne : colonnes « Module » (« Documents chantier L »), « Lot » (« FMT-1 », « existant »), pastilles « couvert F3 ». Phrase incohérente pour un lecteur : « 39 format(s) pris en charge sur 34 inventoriés. » ; « L'ouverture réelle dans Word, Excel ou LibreOffice reste à vérifier en recette. » | 50 | G | Nielsen 2, 8 ; B-S : signifiance |
| 29 | Point de synchronisation | « État : testé sur serveur simulé : entités du noyau, droits de l'équipe et conflits (C3, C4) ; fichiers non synchronisés (C5) ». | 53 | G | Nielsen 2 |
| 30 | Point sur ce poste | Le menu dit « Point sur ce poste », le titre dit « Point de synchronisation sur ce poste ». Texte : « (testé (tests automatisés du dépôt) ; Windows et installation chez un exploitant : non vérifiés) » ; champ « Port ». | 54 | G | Nielsen 4 ; B-S : homogénéité |
| 31 | Équipe | Quatre entrées de menu pour un même sujet (« Mise en place de l'équipe », « Membres et rôles », « Point de synchronisation », « Point sur ce poste »), alors qu'en espace individuel trois d'entre elles disent seulement de passer par une autre. | 51 à 54 | G | B-S : groupement ; Nielsen 8 |
| 32 | Enregistrements | Page de 1 769 px ; 6 paragraphes juridiques et techniques en petit texte avant le premier champ : « un fichier audio est supprimé par le système de fichiers, sans écrasement de ses octets sur le disque ». | 48 | G | Nielsen 8 ; B-S : charge de travail |
| 33 | Connecteurs | Deux boutons pour la même action (« Nouvelle connexion » en haut, « Créer une connexion » dans l'état vide). Texte : « IMAP en lecture seule et SMTP (testés sur serveur simulé ; compatibilité avec votre serveur à vérifier par le test). » | 43 | C | Nielsen 4 |
| 34 | Plusieurs écrans | Mots différents pour une même notion : « élément », « objet », « objet de travail », « Type d'objet à importer », « trait ». Ex. « 0 élément(s) », « Objets de travail terminés », « Types d'objets ». | 11, 41, 42, 81 | G | B-S : homogénéité ; Nielsen 4 |
| 35 | Plusieurs écrans | Deux boutons principaux (bleus) en concurrence : « + Action » et « Planifier une réunion » ; « + Action » et « Nouvel élément : Risque » ; « Importer un modèle… » et trois « Ajouter à mes modèles ». | 19, 49, 79a, 79b | C | B-S : distinction ; Nielsen 8 |
| 36 | Plusieurs écrans | Libellés de création hétérogènes : « + Action », « + Ajouter », « Nouvel élément : Risque », « Nouvel élément : Ligne budgétaire », « Planifier une réunion », « Créer une référence… », « Créer un pack… », « Nouvelle méthode ». | 14, 45, 79a, 79b, 85 | C | Nielsen 4 ; B-S : homogénéité |
| 37 | Plusieurs écrans | Pluriels « (s) » : « 0 élément(s) », « 0 terminé(s) sur 3 », « 1 prérequis rempli(s) sur 2 », « 0 dépendance(s) » (233 occurrences dans le code). | 11, 12, 72, 78 | C | B-S : lisibilité |
| 38 | Fiche projet | Mot doublé : « Méthode Méthode simple v1.3.0 · créé par … · révision 1 ». Bloc « Version de la méthode » qui propose « Examiner la migration vers 1.2.0 » (version plus ancienne). | 20 | C | Nielsen 2 |
| 39 | Partout | Numéros de version des méthodes affichés en permanence : « Méthode simple · v1.3.0 ». | 11 | C | Nielsen 8 |
| 40 | Journal | À la création de l'espace, 6 lignes « Installation » techniques : « Méthode · builtin.simple@1.2.0 ». | 55 | C | Nielsen 2, 8 |
| 41 | Sauvegarde | Détails techniques au premier plan : « (.posbackup) », « dans le dossier files/backup/auto de l'espace ». | 56 | C | Nielsen 2 |
| 42 | Clôture d'un projet | La fenêtre « Clôturer le projet » ne propose qu'un choix, déjà coché : « Passage par dérogation ». L'irréversibilité est bien dite (« la décision ne pourra plus être modifiée »). | 80 | G | B-S : guidage ; Nielsen 5 |
| 43 | Confirmations (code) | 10 confirmations passent par la boîte native du système (`window.confirm`), d'autres par une fenêtre de l'application (clôture), d'autres en ligne (« Confirmer le rejet », « Confirmer la régénération »). Trois styles pour un même geste. | 80 ; code | C | Nielsen 4 ; B-S : homogénéité |
| 44 | Écran du projet, planning | Étiquettes de groupe d'onglets à 0,66 rem (≈ 9 px, en majuscules grises) ; jours du planning à 0,72 rem (≈ 10 px). Sous le seuil de confort (12 px). | 11, 15 | G | WCAG 1.4.4 / lisibilité ; B-S : lisibilité |
| 45 | Barre latérale | Contour de focus clavier visible, mais contraste 2,65 : 1 sur le fond sombre (bleu #1f5fd1 sur #1d2533), sous le minimum de 3 : 1. Sur fond clair : 5,37 : 1, correct. | 60, 59 | C | WCAG 1.4.11 / 2.4.7 |
| 46 | Fiche d'action | Le statut est un badge suivi de 4 boutons empilés (« En cours », « Bloquée », « Terminée », « Annulée ») sans titre « Changer le statut » ; espacement serré avec « Provenance ». | 34 | C | B-S : lisibilité, guidage |
| 47 | Kanban, écran large | À 1280 px, la 5e colonne (« Annulée ») est coupée. À 1920 px, le contenu s'arrête à 1 400 px et laisse environ 300 px vides à droite. | 14, 62, 91, 93 | C | Cohérence visuelle |
| 48 | Méthodes et Packs | « Importer un pack… » existe dans « Méthodes » et dans « Packs d'éléments » sans dire la différence. | 44, 45 | C | Nielsen 4 |

**Total : 48 constats — 6 bloquants pour un débutant (n° 1, 3, 4, 5, 6, 7), 29 gênants, 13 cosmétiques.**

Points forts **vérifiés** (à garder) :

- Messages d'erreur clairs et en français simple : « Ce dossier ne contient pas d'espace de travail Project OS. », « Un espace de travail existe déjà dans ce dossier. » (captures 95, 96).
- États vides utiles sur plusieurs écrans : « Aucun projet pour l'instant … Créer mon premier projet » (04), réunions (19), documents (79f).
- Retour après action : « Création enregistrée : A-1 », « Compte rendu publié : version 1 ».
- La préparation de réunion propose seule les actions en retard et à échéance (66) ; le tableau de bord met le retard en rouge (72).
- Les blocages sont expliqués (97), la clôture dit qu'elle est définitive (80).
- Contraste du texte correct partout où il a été mesuré (texte secondaire 5,0 : 1 sur fond gris, boutons bleus 5,8 : 1).

### Mesures (vérifiées)

| Tâche courante | Clics | Détail |
|---|---|---|
| Créer un projet (méthode simple, nom seul) | 4 (+ saisie du nom) | « Nouveau projet » → choisir la méthode → « Continuer » → « Créer le projet ». 3 clics si l'on garde la méthode présélectionnée (par phases). |
| Créer une action | 2 minimum (+ titre) ; 4 avec responsable et échéance | « + Action » → « Créer ». Sur l'onglet Décisions, le bouton devient « + Décision » : il faut passer par « ▾ » (3 clics). |
| Retrouver une action en retard | 2 depuis « Projets », 3 pour ouvrir sa fiche | Carte projet → tableau de bord (carte « En retard ») → action. Depuis le Portefeuille : 2 clics pour arriver au tableau de bord du projet. Aucune liste de tous les retards, tous projets confondus. |
| Planifier une réunion | 3 | Onglet « Réunions » → « Planifier une réunion » → « Planifier ». |
| Tenir une réunion (2 participants, 1 note) | 5 | Onglet « Tenue », 2 × « Ajouter le participant », clic dans la note, « Enregistrer les notes ». |
| Publier le compte rendu | 3 | « Compte rendu » → « Générer le brouillon » → « Publier la version 1 ». Puis 3 de plus pour passer la réunion à « Tenue » (n° 12). |
| Prendre une décision | 5 | Ouvrir → saisir → « Enregistrer » → rouvrir → « Enregistrer la décision » (n° 6). |

| Mesure | Valeur |
|---|---|
| Entrées de la barre latérale | 17 (+ jusqu'à 12 projets en sous-liste) |
| Onglets d'un projet | 8 (vierge), 12 (simple), 20 (méthode complète d'exemple) |
| Écrans les plus longs à 1280 × 800 | Formats 5 934 px / 1 548 mots ; Fournisseurs 3 144 px / 1 067 mots ; Enregistrements 1 769 px ; Portefeuille 1 108 px (vide) |

---

## 4. Architecture de l'information

### 4.1 Ce qui existe (vérifié)

**Barre latérale** (ordre réel, `features/*/index.tsx`, champ `order`) :

1. Projets (+ sous-liste des 12 premiers projets actifs)
2. Portefeuille
3. Import
4. Connecteurs
5. Méthodes
6. Packs d'éléments
7. Extensions
8. Fournisseurs
9. Enregistrements
10. Modèles de documents
11. Formats pris en charge
12. Mise en place de l'équipe
13. Membres et rôles
14. Point de synchronisation
15. Point sur ce poste
16. Journal
17. Sauvegarde et restauration

Pied : « Connecté localement : <nom> Modifier mon nom », « Changer d'espace ».

**Onglets d'un projet** (méthode simple 1.3.0) : PILOTAGE Tableau de bord, Dépendances · VUES Actions, Kanban, Planning, Calendrier, Décisions, Registre des réunions · SUIVI Réunions · PROJET Fiche projet, Historique, Imports.
Méthode complète d'exemple : PILOTAGE Tableau de bord, Phases et jalons, Références, Risques, Budget, Charge, Dépendances · VUES Livrables, Actions, Kanban, Planning, Calendrier, Décisions, Changements, Registre des réunions · SUIVI Réunions, Documents · PROJET Fiche projet, Historique, Imports.

Attention : les onglets du groupe VUES et certains libellés (« Registre des réunions », « Enregistrer la décision ») viennent de la **définition de la méthode** (`src/core/methods/builtin/*.ts`), pas de l'interface. Une version publiée ne change plus : les renommer demande une nouvelle version de méthode, et les projets existants gardent l'ancienne.

### 4.2 Proposition de regroupement (proposition, à décider)

Barre latérale en **6 entrées principales + Aide**, avec des sous-entrées repliables. Rien n'est supprimé : tout est déplacé.

| Nouvelle entrée | Contenu | D'où cela vient |
|---|---|---|
| **Mon travail** (nouvel écran d'arrivée) | Mes actions en retard ; à échéance cette semaine ; mes prochaines réunions ; décisions attendues ; propositions à valider ; tous projets confondus. | Nouveau (données déjà calculées par le tableau de bord de chaque projet) |
| **Projets** | Liste des projets (sous-liste dans la barre) ; bouton « Importer un projet » dans l'écran ; onglet « Vue d'ensemble » = Portefeuille. | Projets, Portefeuille, Import |
| **Réunions** | Toutes les réunions à venir et passées, tous projets ; réglages d'enregistrement dans un onglet « Enregistrement ». | Onglet Réunions des projets (vue transversale nouvelle), Enregistrements |
| **Documents** | Modèles de documents ; lien « Formats pris en charge » vers l'Aide. | Modèles de documents, Formats pris en charge |
| **Équipe** | Un seul écran à onglets : Membres et rôles · Mise en place (assistant) · Synchronisation (point de l'équipe et point sur ce poste). En espace individuel : une seule carte « Travailler à plusieurs » qui lance l'assistant. | Mise en place de l'équipe, Membres et rôles, Point de synchronisation, Point sur ce poste |
| **Réglages** | Méthodes (Studio) · Packs d'éléments · Extensions · Connecteurs · Assistants et services (Fournisseurs) · Sauvegarde et restauration · Journal. | Méthodes, Packs, Extensions, Connecteurs, Fournisseurs, Sauvegarde, Journal |
| **Aide** (en bas) | Guide (chapitres de `docs/guide/` embarqués) · Formats pris en charge · État de vérification des fonctions (ce qui est « testé sur serveur simulé ») · À propos. | Nouveau ; Formats ; textes d'état aujourd'hui dispersés |

**Onglets du projet** (proposition) : 6 onglets au lieu de 12 à 20.

| Onglet | Contenu |
|---|---|
| Synthèse | Tableau de bord (avec une ligne « Prochaine étape » quand le projet est vide) |
| Travail | Actions, Décisions, Livrables, Changements ; sélecteur d'affichage **Liste · Kanban · Planning · Calendrier** au lieu de 4 onglets |
| Pilotage | Phases et jalons, Risques, Budget, Charge, Dépendances, Références (seulement ceux que la méthode prévoit) |
| Réunions | Fusion de « Réunions » et « Registre des réunions » |
| Documents | Documents du projet |
| Projet | Fiche, Historique, Imports |

---

## 5. Socle de design

### 5.1 Ce qui existe (vérifié dans le code)

- **Jetons de couleur** dans `src/renderer/styles.css` (`:root`) : 17 couleurs (`--bg`, `--surface`, `--primary`, `--danger`, `--warning`, `--success`, `--info` et leurs variantes « soft »), `--radius`, `--shadow`, `--sidebar`, une taille de base 14 px. Contrastes corrects.
- **Composants communs** dans `src/renderer/components/ui.tsx` : `Button` (primaire, secondaire, discret, danger, petit), `Badge`, `Spinner`, `EmptyState`, `ErrorBanner`, `FormField`, `Modal` (Échap, focus), `Tabs`, `TabGroups`, `DashboardCard`, `formatDateTime` ; plus `toast.tsx` et `FieldInput.tsx`. Ils sont **réellement utilisés** : 510 `<Button>` contre 58 boutons bruts, 211 `<FormField>`, 157 `<ErrorBanner>`, 116 `<Badge>`, 47 `<Modal>`, 26 écrans avec `<EmptyState>`.
- **Règle d'organisation** : chaque module a sa feuille CSS préfixée (16 fichiers, 1 070 lignes au total avec la feuille de base), et 269 usages de `var(--…)` dans ces feuilles.

Conclusion : **un socle existe**, il est assez bien suivi. Ce n'est pas « chaque écran fait le sien ». Mais il est incomplet.

### 5.2 Ce qui manque (vérifié)

- **Pas d'échelle d'espacements** : 21 valeurs différentes en px (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 36, 48).
- **Pas d'échelle typographique** : une vingtaine de tailles différentes (de 0,66 rem à 2 rem), dont certaines sous 12 px.
- **Couleurs de la barre latérale en dur** (`#1d2533`, `#334055`, `#9aa6b8`, `#2a3445`, `#33415a`, `#c3cad6`, `#b9cdf5`) et 14 couleurs en dur dans les feuilles des modules.
- **Composants absents**, donc refaits ou contournés : en-tête de page (18 écrans écrivent leur propre `page-header`), fenêtre de confirmation (10 `window.confirm` natifs), menu déroulant (sans Échap ni clic extérieur, n° 19), tableau de données (64 `<table>` écrits à la main), pastille d'échéance « en retard », aide contextuelle repliable, accord des pluriels.
- **Aucune icône** (0 SVG) : la barre latérale et les onglets ne reposent que sur des mots.
- **Aucune règle écrite** (pas de document de design dans `docs/`) : nombre de boutons principaux par écran, forme des libellés de création, longueur des textes d'aide, mots interdits à l'écran.

### 5.3 Proposition minimale (proposition)

1. **Jetons** à ajouter dans `styles.css` : espacements (`--space-1` à `--space-6` : 4, 8, 12, 16, 24, 32 px), tailles de texte (`--text-sm` 12 px minimum, `--text-base` 14, `--text-lg` 16, `--text-xl` 20, `--text-2xl` 24), couleurs de la barre latérale, contour de focus clair sur fond sombre.
2. **Six composants** dans `components/` : `PageHeader` (titre, une phrase, une seule action principale), `ConfirmDialog` (remplace les 10 `window.confirm`), `Menu` (Échap, clic extérieur, flèches), `DueDate` (affiche « en retard » en rouge partout), `HelpDisclosure` (« En savoir plus » replié pour les règles de calcul), `plural()` (fin des « (s) »).
3. **Dix règles** d'une page (`docs/conception/DESIGN.md`, à créer seulement si le propriétaire valide) : un seul bouton bleu par écran ; « Nouveau / Nouvelle <objet> » pour créer ; jamais d'identifiant technique hors d'un bloc « Détails techniques » ; deux lignes d'explication au plus, le reste replié ; texte jamais sous 12 px ; un mot par notion (glossaire) ; confirmation toujours par `ConfirmDialog` ; etc.
4. **Un contrôle automatique** (comme `lint:boundaries`) qui refuse une couleur en dur ou un `window.confirm` dans `features/`.

---

## 6. Propositions classées

Les estimations d'effort sont des **hypothèses** de l'auditeur (jours de développement, hors revue). Le risque e2e est **mesuré** : nombre de fichiers `tests/e2e/*.spec.ts` (69 au total) qui citent le libellé visé. Les e2e cliquent sur les libellés visibles : renommer casse ces fichiers jusqu'à leur mise à jour. Le guide (`docs/guide/`) tire ses images des e2e (142 appels `shot`) : toute refonte visible demande de refaire ses captures (chantier S).

### 6.1 Gains rapides (1 à 3 jours chacun)

| # | Proposition | Bénéfice | Effort | Fichiers concernés | Risque e2e |
|---|---|---|---|---|---|
| R1 | Marquer « en retard » (texte rouge + mot « en retard ») dans la liste, le Kanban, le calendrier et la carte projet | Constat 5 levé ; retards visibles partout | 1 j | `features/projects/views/ListView.tsx`, `KanbanView.tsx`, `CalendarView.tsx`, `features/projects/ProjectsPage.tsx`, `styles.css` | Faible : ajout de texte. Vérifier les attentes `toHaveText` exactes sur les lignes (≈ 0 à 3 fichiers) |
| R2 | Décision : réévaluer les conditions pendant la saisie (ou enregistrer puis passer au statut en un clic) ; renommer le bouton « Enregistrer » en « Enregistrer les modifications » | Constat 6 levé | 1 à 2 j | `features/projects/ItemEditor.tsx` | Moyen : « Enregistrer la décision » dans 3 fichiers ; le libellé vient de la méthode (ne pas le changer) ; « Enregistrer » est très utilisé dans les fiches (à compter avant de renommer) |
| R3 | Réunion : proposer « Marquer la réunion comme tenue » à la publication du compte rendu ; recopier les participants de la Tenue dans la fiche | Constats 11, 12 | 1 à 2 j | `features/meetings/MinutesPanel.tsx`, `SessionPanel.tsx`, `MeetingView.tsx` | Faible à moyen : `meetings.spec.ts` et 4 autres fichiers sur l'onglet Réunions ; ajout de bouton sans renommage |
| R4 | Méthode présélectionnée = « Méthode simple » ; sortir Objectif, Responsable, Dates de « Paramètres avancés » ; y laisser seulement Code et Version | Constats 15, 16 | 0,5 j | `features/projects/NewProjectWizard.tsx`, `method-choices.ts` | Moyen : 26 fichiers cochent la méthode explicitement (pas d'effet) ; « Paramètres avancés » dans 2 fichiers (`tranche1`, `migration`) |
| R5 | Masquer les identifiants techniques (« builtin.* », « trait « … » », « (R-31) », « chantier L », « Lot », « C3, C4 ») et les numéros de version dans un bloc « Détails techniques » | Constats 21, 22, 25, 27 à 30, 39, 40 | 2 à 3 j | `features/studio/StudioPage.tsx`, `features/portfolio/IndicatorsPanel.tsx`, `features/providers/ProvidersPage.tsx`, `features/documents/FormatsPage.tsx`, `features/sync/SyncPage.tsx`, `features/hosting/HostingPage.tsx`, `features/history/*` | Moyen : à compter par texte retiré ; les e2e de formats (3 fichiers), fournisseurs (3), synchronisation (5) vérifient des textes d'état |
| R6 | Règles de calcul du Portefeuille repliées (« Comment est-ce calculé ? ») ; tableau des projets en premier | Constat 24 | 1 j | `features/portfolio/IndicatorsPanel.tsx`, `PortfolioPage.tsx` | Faible : `portfolio.spec.ts` (2 fichiers citent « Portefeuille ») ; vérifier les textes de règles attendus |
| R7 | Accueil : replier « Rejoindre une équipe » derrière un bouton | Constat 17 | 0,5 j | `shell/Welcome.tsx`, `features/team-setup/*` | Moyen : `team-setup.spec.ts` et 1 autre fichier ; ne pas toucher « Créer l'espace » / « Nom de l'espace » (63 fichiers) |
| R8 | Menu « ▾ » : Échap et clic extérieur ; libellé visible « Autre… » | Constat 19 | 0,5 j | `features/projects/ProjectPage.tsx` | Faible : le nom accessible « Créer un autre type d'élément » (6 fichiers) peut rester |
| R9 | Notifications : 3 au plus à l'écran, regroupées | Constat 14 | 0,5 j | `components/toast.tsx` | Faible : les e2e masquent déjà `.toasts` sur les captures |
| R10 | Accords de pluriel, mot doublé « Méthode Méthode », textes de 9 à 10 px portés à 12 px, focus clair sur la barre sombre | Constats 37, 38, 44, 45 | 1 j | `styles.css`, `features/projects/ProjectSheet.tsx`, une fonction `plural()` | Moyen : les attentes `toContainText('… élément(s)')` sont à recenser (non compté ici) |
| R11 | État vide du tableau de bord : « Commencez par : ajouter une action · planifier une réunion · compléter la fiche » | Constat 18 | 0,5 j | `features/projects/CockpitView.tsx` | Faible (ajout) |
| R12 | Méthodes : un clic dans la barre latérale ramène au catalogue | Constat 20 | 0,5 j | `features/studio/StudioPage.tsx`, `shell/WorkspaceLayout.tsx` | Faible |

### 6.2 Refonte moyenne (1 à 3 semaines chacune)

| # | Proposition | Bénéfice | Effort | Fichiers concernés | Risque e2e |
|---|---|---|---|---|---|
| M1 | Barre latérale regroupée (§4.2) : groupes titrés, réglages repliés, Équipe en un seul écran à onglets | Constats 1, 2, 31 ; 17 entrées → 6 + Aide | 5 à 8 j | `shell/WorkspaceLayout.tsx`, `features/registry.ts` (responsable : coordination), `features/types.ts` (**contrat partagé** : ajouter un champ `group` à `WorkspaceSection`, un seul responsable), `features/*/index.tsx`, `styles.css` | **Élevé** si les entrées sont repliées par défaut : les e2e cliquent `getByRole('button', { name: 'Méthodes' })` etc. — « Méthodes » 12 fichiers, « Membres et rôles » 8, « Modèles de documents » 7, « Extensions » 7, « Point de synchronisation » 5, « Journal » 5 ; « Projets » exact dans 27 fichiers. Parade : garder les mêmes libellés et une aide de test `openSection(page, 'Méthodes')` qui déplie le groupe |
| M2 | Écran d'arrivée « Mon travail » (tous projets) | Constats 3, 5 ; réponse directe au persona débutant | 8 à 12 j | Nouveau `features/my-work/`, `shell/WorkspaceLayout.tsx`, `shell/navigation.tsx` (nouvelle route), lecture des données déjà servies au tableau de bord (vérifier qu'une requête « tous projets » existe : **hypothèse**, sinon nouveau gestionnaire côté principal) | Moyen : l'écran d'arrivée change. Les e2e qui attendent « Aucun projet pour l'instant » juste après « Créer l'espace » sont à recenser (au moins `tranche1`) |
| M3 | Onglets du projet en 6 entrées, sélecteur Liste / Kanban / Planning / Calendrier, fusion Réunions + Registre des réunions | Constats 8, 9, 10 | 8 à 10 j | `features/projects/ProjectPage.tsx`, `components/ui.tsx` (`TabGroups`), `features/projects/views/*`, `features/meetings/index.tsx` | **Élevé** : `getByRole('tab', …)` apparaît 220 fois dans 46 fichiers. Les vues viennent des méthodes (libellés figés par version) : le sélecteur doit relire les vues de la méthode, sans les renommer |
| M4 | Assistant du premier projet (après création de l'espace : 3 questions — nom, méthode recommandée, première action ou réunion) | Guidage du premier usage | 4 à 6 j | `features/projects/NewProjectWizard.tsx`, `shell/Welcome.tsx` | Moyen : « Nouveau projet » 34 fichiers, « Continuer » et « Créer le projet » 29 fichiers. Parade : l'assistant reste un chemin à côté de « Nouveau projet », pas à sa place |
| M5 | Aide intégrée : entrée « Aide » qui affiche les chapitres de `docs/guide/` ; liens « ? » depuis les écrans | Constat 4 | 4 à 6 j | Nouveau `features/help/`, `scripts/build.mjs` (copie du guide), `electron-builder.yml` (**hypothèse**) | Faible (ajout) |
| M6 | Socle de design complété (§5.3) : jetons, 6 composants, règles, contrôle automatique | Constats 35, 36, 43, 44, 46 ; cohérence durable | 5 à 8 j | `styles.css`, `components/*`, puis passage écran par écran | Moyen : `ConfirmDialog` remplace des boîtes natives que les e2e acceptent par `page.on('dialog')` (à recenser) |
| M7 | Glossaire unique et relecture de tous les libellés (élément / objet / type ; Studio / Méthodes ; point ; coffre ; jeton) | Constats 23, 34, 36 | 3 à 5 j (+ décisions) | Tous les `features/*` ; méthodes fournies (nouvelle version) | **Élevé** : chaque libellé changé casse ses tests ; à faire en un seul lot avec mise à jour des e2e et du guide |

### 6.3 Refonte lourde (plus de 3 semaines)

| # | Proposition | Bénéfice | Effort | Fichiers concernés | Risque e2e |
|---|---|---|---|---|---|
| L1 | Nouvelle version des méthodes fournies (1.4.0, 1.1.0) avec risques, budget et documents de base, et libellés relus ; migration proposée aux projets existants | Constat 7 ; libellés de méthode (« Registre des réunions », « Enregistrer la décision ») | 3 à 4 semaines, **après décision** sur les échelles et seuils | `src/core/methods/builtin/*`, `src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`, `src/core/documents/recommended.ts`, migrations | **Élevé** : « Méthode simple » cité dans 17 fichiers, « v1.3.0 » attendu en clair (ex. `tranche1`) |
| L2 | Deux modes d'interface : « Essentiel » (Mon travail, Projets, Réunions, Documents) et « Complet » (tout) | Débutant protégé, expert servi | 3 à 5 semaines | `shell/*`, `features/registry.ts`, profil de l'utilisateur | Élevé : chaque e2e doit choisir son mode |
| L3 | Refonte visuelle complète (icônes, densité, thème, tests avec 3 à 5 vrais utilisateurs de la collectivité) | Image du produit, adoption | 4 à 6 semaines | Tout `src/renderer/` | Élevé, et captures du guide à refaire |

**Ordre conseillé (proposition)** : R1, R2, R3, R4, R8, R11, R12 (une semaine, peu de risque) ; puis M1 + M2 ensemble (le plus gros gain perçu) ; puis M3 et M6 ; L1 seulement après la décision sur les échelles.

---

## 7. Questions au propriétaire (points ouverts)

1. **Public visé** : l'écran doit-il d'abord servir le chef de projet débutant (vous et des collègues), ou aussi l'administrateur de méthode ? Faut-il deux modes (« Essentiel » / « Complet », L2) ?
2. **Écran d'arrivée** : voulez-vous un écran « Mon travail » tous projets confondus (M2) ? Quelles 4 informations y mettre en premier (retards, réunions de la semaine, décisions à prendre, propositions à valider) ?
3. **Regroupement de la barre** : le découpage Mon travail / Projets / Réunions / Documents / Équipe / Réglages / Aide vous parle-t-il ? Quels mots vos collègues emploient-ils (« Réglages » ou « Paramètres » ; « Portefeuille » ou « Vue d'ensemble » ; « Méthodes » ou « Studio ») ?
4. **États de vérification à l'écran** : les mentions « testé sur serveur simulé », « recette … (non faite) » sont honnêtes mais inquiètent un utilisateur. Les garder sur chaque écran, ou les regrouper dans « Aide > État de vérification » ?
5. **Risques et budget** : acceptez-vous de décider des échelles (probabilité, impact) et des seuils d'alerte d'une configuration de base, pour que les méthodes fournies aient enfin ces onglets (L1) ? Ou bien le Studio reste le seul chemin ?
6. **Ton** : vouvoiement et phrases courtes partout ? Faut-il un vocabulaire « collectivité » (« comité de pilotage », « élu », « service ») dans les exemples et les textes d'aide, sans en faire une règle codée ?
7. **Couleurs et identité** : garder le bleu actuel et la barre sombre, ou suivre une charte (celle de votre organisation, ou une charte neutre au nom provisoire « Project OS ») ?
8. **Priorité des écrans** : parmi Réunions, Portefeuille, Documents, Studio, lesquels comptent le plus pour vous dans les 3 prochains mois ?
9. **Tests avec des utilisateurs** : accepteriez-vous un essai de 30 minutes avec 3 collègues sur une maquette du regroupement avant de le construire ?
10. **Coût des tests** : un regroupement de la barre et des onglets demande de mettre à jour une partie des 69 fichiers e2e et les captures du guide. Acceptez-vous ce coût en un lot, ou préférez-vous des petits pas sans renommage ?

---

## 8. Liste des captures

Dossier de l'audit : 90 captures (1280 × 800 sauf 90 à 93 en 1920 × 1080). Les numéros manquants (09, 23 à 29, 31, 82, 83) correspondent à des états qui n'existent pas (boutons grisés au lieu d'un message d'erreur) ou à une étape refaite sous un autre numéro.

| Capture | Description |
|---|---|
| 01-accueil-premier-lancement | Premier lancement : créer, ouvrir, rejoindre une équipe (formulaire complet visible) |
| 02-accueil-formulaire-vide | Nom de l'espace vidé : bouton « Créer l'espace » grisé, pas de message |
| 03-accueil-formulaire-rempli | Formulaire de création rempli |
| 04-espace-vide-projets | Espace créé : état vide « Aucun projet pour l'instant », barre de 17 entrées |
| 05-nouveau-projet-choix-methode | Choix de la méthode : « Méthode par phases » présélectionnée |
| 06-nouveau-projet-methode-simple-choisie | Méthode simple cochée |
| 07-nouveau-projet-methode-phases-choisie | Méthode par phases cochée, détail du contenu |
| 08-nouveau-projet-informations | Étape 2 : nom seul obligatoire |
| 10-nouveau-projet-parametres-avances | Paramètres avancés ouverts (Objectif, Responsable, Dates, Version) |
| 11-projet-tableau-de-bord-vide | Projet neuf : 12 onglets sur 2 lignes, 9 cartes vides |
| 12-projet-onglet-dependances | Dépendances : « aval / amont », export .vsdx |
| 13-projet-onglet-actions | Liste vide des actions |
| 14-projet-onglet-kanban | Kanban vide, 5e colonne coupée |
| 15-projet-onglet-planning | Planning vide, jours en petit texte |
| 16-projet-onglet-calendrier | Calendrier vide |
| 17-projet-onglet-decisions | Décisions vides, bouton « + Décision » |
| 18-projet-onglet-registre-des-reunions | Registre des réunions, bouton « + Réunion » |
| 19-projet-onglet-reunions | Onglet Réunions : « Planifier une réunion » et « + Action » (deux boutons bleus) |
| 20-projet-onglet-fiche-projet | Fiche projet : « Méthode Méthode simple », migration vers versions antérieures |
| 21-projet-onglet-historique | Historique du projet |
| 22-projet-onglet-imports | Imports du projet (vide) |
| 30-formulaire-nouvelle-action | Formulaire de création d'une action |
| 32-action-creee-liste | Action créée, notification « Création enregistrée : A-1 », retard non signalé |
| 33-menu-autre-type-element | Menu « ▾ » ouvert (reste ouvert après Échap) |
| 34-fiche-action-existante | Fiche d'action ; le menu « ▾ » toujours visible derrière |
| 40-section-projets | Écran Projets avec un projet |
| 41-section-portefeuille | Portefeuille : cartes avec règles de calcul |
| 42-section-import | Import d'un projet déjà commencé (assistant en 4 étapes) |
| 43-section-connecteurs | Connecteurs : deux boutons pour la même action, IMAP/SMTP |
| 44-section-methodes | Catalogue des méthodes : identifiants « builtin.* », 18 boutons |
| 45-section-packs-d-elements | Packs d'éléments vides, mention « Studio » |
| 46-section-extensions | Extensions vides |
| 47-section-fournisseurs | Fournisseurs : « testé sur serveur simulé », recette « non faite » |
| 48-section-enregistrements | Enregistrements : texte juridique et technique dense |
| 49-section-modeles-de-documents | Modèles de documents : 4 boutons bleus |
| 50-section-formats-pris-en-charge | Formats : « chantier L », « FMT-1 », « couvert F3 », « 39 … sur 34 » |
| 51-section-mise-en-place-de-l-equipe | Assistant de mise en place de l'équipe |
| 52-section-membres-et-roles | Membres et rôles en mode individuel |
| 53-section-point-de-synchronisation | Point de synchronisation : « entités du noyau (C3, C4) » |
| 54-section-point-sur-ce-poste | Point sur ce poste : titre différent du menu, champ « Port » |
| 55-section-journal | Journal : « builtin.simple@1.2.0 », intégrité vérifiée |
| 56-section-sauvegarde-et-restauration | Sauvegarde : « .posbackup », « files/backup/auto » |
| 57-fiche-decision-champs-remplis | Décision : champs remplis, message d'erreur toujours affiché, bouton grisé |
| 57b-fiche-decision-apres-enregistrement | Même décision rouverte après « Enregistrer » : bouton enfin actif |
| 58-retard-depuis-portefeuille | Projet ouvert depuis le Portefeuille (arrive sur le tableau de bord) |
| 59-focus-clavier-onglets | Focus clavier visible sur un onglet |
| 60-focus-clavier-barre-laterale | Focus clavier sur la barre sombre (contraste faible) ; écran Projets |
| 61-parcours-trois-actions-liste | Trois actions, dont A-1 en retard sans marque |
| 62-parcours-kanban | Kanban avec les trois actions, A-1 sans marque de retard |
| 63-parcours-planning | Planning avec les trois actions |
| 64-parcours-calendrier | Calendrier d'octobre avec A-2 ; notifications empilées absentes (masquées) |
| 65-parcours-planifier-reunion-formulaire | Formulaire « Planifier une réunion » ; 3 notifications empilées |
| 66-parcours-reunion-preparation | Réunion planifiée : bloc Enregistrement en haut, dossier de préparation |
| 67-parcours-ordre-du-jour | Ordre du jour avec A-1 et un point libre |
| 68-parcours-tenue-reunion | Tenue : participants et notes |
| 69-parcours-compte-rendu-vide | Compte rendu avant génération |
| 70-parcours-compte-rendu-brouillon | Brouillon de compte rendu généré |
| 71-parcours-compte-rendu-publie | Compte rendu publié ; 5 notifications cachent « Publier la version 2 » |
| 71b-parcours-compte-rendu-publie-sans-notif | Même écran sans les notifications |
| 72-parcours-tableau-de-bord | Tableau de bord : carte « En retard » en rouge, réunion « Planifiée » |
| 73-parcours-retard-visible-tableau-de-bord | Arrivée sur le projet depuis la carte projet |
| 74-parcours-retard-ouvert | Fiche de l'action en retard ouverte depuis le tableau de bord |
| 75-parcours-portefeuille | Portefeuille avec 2 projets |
| 76-parcours-portefeuille-tableau-par-projet | Tableau par projet : « Non applicable » répété, défilement horizontal |
| 77-nouveau-projet-quatre-methodes | Choix de méthode avec la méthode d'exemple importée |
| 78-projet-complet-tableau-de-bord | Projet en méthode complète : 20 onglets sur 3 lignes |
| 79a-projet-complet-onglet-risques | Matrice des risques ; deux boutons bleus |
| 79b-projet-complet-onglet-budget | Budget : formules affichées sur chaque carte |
| 79c-projet-complet-onglet-charge | Charge |
| 79d-projet-complet-onglet-livrables | Livrables |
| 79e-projet-complet-onglet-changements | Demandes de changement |
| 79f-projet-complet-onglet-documents | Documents du projet ; coupure des onglets différente de 79a |
| 80-confirmation-cloture-projet | Fenêtre « Clôturer le projet » : un seul choix, « Passage par dérogation » |
| 81-studio-consulter-methode | Consultation de la méthode simple (identifiants techniques des champs) |
| 84-projet-complet-phases-et-jalons | Phases et jalons : prérequis du jalon, dérogation |
| 85-projet-complet-references | Références du projet (état vide) |
| 86-studio-clic-barre-laterale-reste-sur-la-fiche | Après clic sur « Méthodes » : reste sur la fiche de la méthode |
| 87-studio-nouvelle-methode | Fenêtre « Nouvelle méthode » : « Clé technique », « MAJEUR.MINEUR.CORRECTIF » |
| 88-studio-brouillon-editeur | Brouillon de méthode : 9 onglets, « format project-os/method v1 » |
| 89-studio-brouillon-workflows | Onglet Workflows du brouillon |
| 90-1920-tableau-de-bord | 1920 × 1080 : tableau de bord du projet téléphonie |
| 91-1920-reunion | 1920 × 1080 : réunions, « PROJET » seul en fin de ligne d'onglets |
| 92-1920-portefeuille | 1920 × 1080 : portefeuille avec 3 projets |
| 93-1920-projet-complet | 1920 × 1080 : projet complet, 300 px vides à droite |
| 94-accueil-espaces-recents | Accueil après « Changer d'espace » : espaces récents |
| 95-erreur-ouverture-dossier-invalide | Erreur claire : « Ce dossier ne contient pas d'espace de travail Project OS. » |
| 96-erreur-creation-dossier-non-vide | Erreur claire : « Un espace de travail existe déjà dans ce dossier. » |
| 97-fiche-decision-transition-bloquee | Décision : blocage expliqué, deux boutons « Enregistrer… » |
| 98-reunion-fiche-et-statut | Fiche de la réunion : « Participants » vide, statut « Planifiée » |
| 99-registre-des-reunions-avec-r1 | Registre des réunions : R-1 « Planifiée » après publication du compte rendu |

---

*Audit en lecture seule : aucune modification du dépôt. Scripts de parcours : `scripts/tour*.cjs`, `scripts/lib.cjs` (chemin du dossier de travail à adapter, variable `POS_UX_DIR`).*
