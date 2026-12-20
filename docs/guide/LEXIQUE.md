# Lexique de l'interface — un mot par chose

Page de référence pour écrire les textes de Project OS (UX-N09, audit du 16/12/2026, décision provisoire D-423). C'est la
**seule référence** du vocabulaire de l'écran depuis l'audit du 18/12/2026 (chantier U4, MOT-15) : l'ancien glossaire de
l'ergonomie (`docs/ergonomie/GLOSSAIRE.md`) est historique. Statut : lignes du tableau d'avant le 18/12 **validées par le
propriétaire le 18/12/2026** (règle : « il faut que ça reste explicite pour tout le monde et simple », D-462) ; lignes marquées
« U4 » **appliquées, à relire par le propriétaire** ; aucune règle métier n'y est fixée.

La section « Les mots du projet » plus bas est reprise telle quelle dans l'application (Aide › Les mots du projet) et
trouvée par « Rechercher ou demander » (« c'est quoi un jalon ») : la modifier ici change l'écran.

## Les mots

| Chose | Mot à l'écran | À éviter | Remarque |
|---|---|---|---|
| Ce que contient un projet (action, décision, réunion, risque…) | **élément** | objet, entité, carte (hors Kanban) | « Copier l'élément », « Éléments archivés » |
| Le travail à faire dans un projet | **tâche** | action (ancien nom, gardé par les projets créés avant le 18/12/2026 et les méthodes de la bibliothèque) | espace « Tâches », bouton « + Tâche », « Ajouter une tâche » (D-477, confirmé le 20/12/2026) |
| Écran qui montre et modifie un élément | **fiche** | formulaire, détail | « Ouvrir la fiche » |
| Un élément posé dans une colonne du tableau Kanban | **carte** | — | seulement dans le tableau Kanban, ses menus et ses colonnes |
| Colonne d'un tableau Kanban | **colonne** | étape | par défaut, déplacer une carte dans une colonne qui porte un statut change son statut (réglage du tableau, D-293 Q28) ; une colonne ajoutée ne fait que ranger. La ligne du tableau le dit en une phrase |
| Liste, Kanban, Planning, Calendrier | **vue** | affichage | |
| Entrée du menu de gauche | **rubrique** | section, onglet | |
| Cinq choix de la barre du haut (Ma journée, Portefeuille, Projet, Studio, Paramètres) | **partie** | espace, module | |
| Façon de travailler d'un projet | **méthode** | méthodologie, modèle | se règle dans le Studio, rubrique Méthodes |
| L'ordinateur | **poste** | machine, nœud | l'application s'utilise seule, sur un poste ; un projet se passe à quelqu'un **par fichier** |
| Copie complète de l'espace | **sauvegarde** | backup, export complet | |
| Statuts ou formulaires que l'on copie d'une méthode pour les réutiliser dans une autre | **éléments réutilisables** (un seul : « un ensemble d'éléments réutilisables ») | pack, pack d'éléments | bouton « Éléments réutilisables » de la page Méthodes ; « Insérer … depuis un ensemble d'éléments réutilisables » |
| Une méthode enregistrée dans un fichier pour la passer à quelqu'un | **fichier de méthode** | pack de méthode, pack | « Importer un fichier de méthode », « Exporter la méthode » |
| Modèle d'une carte du Kanban | **modèle de carte** | modèle seul (réservé aux modèles de documents et d'interface) | comme « carte », seulement autour du tableau Kanban ; « Garder comme modèle de carte » reste le bouton de la fiche |
| Total d'un montant (budget, marchés) | **Total « Montant prévu » sur 3 lignes** | « Somme du champ … de … non annulées liées » | une phrase courte ; les lignes annulées ou sans montant sont dites à part (« 1 ligne annulée, non comptée ») |
| Chose à faire dans un projet (A-1, A-2…) | **action** | tâche (sauf le nom de l'espace « Tâches », choix D-443, et les tâches importées de Microsoft Project ou Planner) | U4 ; « élément » quand on parle de plusieurs sortes à la fois |
| Où en est un élément (À faire, En cours, Terminée…) | **statut** | état | U4 ; colonnes « Statut », journal « Changement de statut » ; « état » reste pour les choses qui ne sont pas des éléments (connexion, extension, fichier) |
| Partie du déroulé d'un projet (Cadrage, Réalisation, Clôture) | **étape** | phase (sauf le nom de la « Méthode par phases », fixé par la méthode publiée) | U4 ; les fenêtres en plusieurs écrans disent « Page 1 sur 2 », jamais « Étape 1 sur 2 » |
| Point de contrôle à la fin d'une étape | **jalon** | — | U4 ; mot gardé, défini dans « Les mots du projet » |
| Personne qui porte un élément | **responsable** | porteur, assigné | U4 ; le RAID dit encore « Personne en charge » (chantier D3) |
| Risques, hypothèses, problèmes et dépendances d'un projet | **Risques et points ouverts** (rubrique) | RAID seul | U4 (REG-03) ; la page rappelle une fois « Ancien nom de la rubrique : « RAID » » |
| Tableau des rôles R, A, C, I par activité | **Qui fait quoi** | matrice RACI | U4 (REG-03) ; la légende dit une fois « méthode dite « RACI » » |
| Les deux bouts d'une dépendance | **élément attendu** (doit finir avant) / **élément qui attend** | amont, aval | U4 (REG-03, MOT-01) ; même mots que la rubrique des risques |
| Règle passée outre avec une raison écrite | **exception justifiée** | dérogation | U4 ; mot gardé (glossaire A1), défini dans « Les mots du projet » |
| Probabilité × impact d'un risque | **criticité** | — | U4 ; mot gardé, défini ; « gravité » (proposé par l'audit) n'est pas retenu : il se confond avec l'impact |
| Photo des dates prévues prise pour comparer | **référence** | baseline, base de référence | U4 |
| Méthode d'un projet dans l'en-tête | **le nom seul** (« Méthode simple ») | « Méthode simple · v1.13.0 » | le numéro de version se lit dans la bulle d'aide du repère, dans la fiche du projet et dans la page Méthodes |
| Méthode proposée dans « Nouveau projet » | **le nom seul et une phrase courte** (« Méthode simple — Pour démarrer vite… ») | « Méthode simple v1.13.0 », liste des rubriques | la version se choisit dans « Paramètres avancés » de l'étape 2 ; le contenu se lit sous « Que contient-elle ? » (audit du 18/12, C5) |
| Ce que l'on fait d'un clic (bouton, entrée de menu) | **action**, **choix** (« Ajouter une action » dans un bouton automatique du Kanban) | geste | « Autres choix » replie les actions rares d'une page ; « 2 raccourcis proposés » dans « Rechercher ou demander » |
| Code qui permet de vérifier qu'un fichier ou le Journal n'a pas changé | **code de contrôle** | empreinte, hash | « Comparer au code de contrôle noté… » (Journal) |
| Contrôle du Journal | **Aucune modification détectée** / **Journal à vérifier** | intégrité vérifiée, anomalie d'intégrité | |
| Clé secrète qui chiffre la base de l'espace (pas les fichiers, D-368) | **clé secrète qui chiffre la base** (au long, au moins la première fois) | clé seule | « Changer aussi la clé secrète qui chiffre la base » |
| Rangement des mots de passe des services | **coffre à mots de passe** | coffre applicatif | le fichier « .posvault » se nomme seulement là où on le choisit |
| Coffre de Windows ou du système pour une clé | **coffre du système** (à écrire à la place de trousseau) | trousseau | reste à appliquer aux messages du moteur (point ouvert) |
| Bouton qui ouvre la liste d'actions d'un menu | **Actions … ▾** (« Actions du tableau ▾ », « Actions ▾ » d'une colonne), **Créer autre chose… ▾** | Menu ▾, Autre…, Plus ▾ | le nom lu commence par le texte visible |
| Format d'un fichier | le nom du logiciel d'abord, l'extension entre parenthèses à la fin | « Exporter en CSV », « (.vsdx) » seul | « Exporter pour Excel (CSV)… », « Exporter le schéma pour Visio (.vsdx)… », « Importer une invitation de calendrier (.ics)… » |

## Façon d'écrire

- **Phrases courtes : 20 mots au plus par phrase affichée** (MOT-08, audit du 18/12/2026). Commencer par ce que la personne
  doit faire. Une aide tient en une phrase visible ; le reste se replie sous « En savoir plus » (composant `MoreHelp`). L'essai
  `tests/unit-web/mot-08-longueur-phrases.test.ts` compte les mots des fichiers de phrases (`*-messages.ts`, `*-text.ts`) ; les
  phrases plus longues d'avant la règle y sont tolérées fichier par fichier, avec un plafond qui ne peut que baisser.
- Un message d'erreur dit quoi faire. L'encadré d'erreur commun ajoute une conduite à tenir pour une erreur imprévue
  (`src/renderer/components/error-messages.ts`) ; « Échec inattendu. » n'est plus employé.
- Dire ce que la personne peut faire, pas comment le logiciel fonctionne : « Les montants ne sont pas comparés au budget »
  plutôt que « champ non désigné ».
- Les détails techniques (numéros de format, contrôles de la base, identifiants) vont derrière un bouton « Détails ».
- Pas de mots d'équipe : l'application n'a pas de mode équipe. Les tournures « en équipe », « autres postes », « autre
  poste » et « point de synchronisation » sont refusées par un essai (`tests/unit-web/vocabulaire-poste-seul.test.ts`),
  sauf exceptions justifiées dans cet essai (passer un projet par fichier, rouvrir l'espace sur un nouveau PC).

## Décisions du 18/12/2026 (D-462)

- « Packs d'éléments » devient **« Éléments réutilisables »** (écran, boutons, messages, journal, guide). Les identifiants du
  code (`packs.*`, tables, fichiers) ne changent pas.
- Le numéro de version de la méthode quitte l'en-tête du projet.
- Les phrases de calcul sous les montants disent « Total « … » sur N lignes ».
- « Carte » reste le mot du tableau Kanban et de ce qui s'y rattache (modèle de carte, carte d'exemple, créer une carte depuis
  une case, rappels « Cartes du tableau ») ; partout ailleurs, la fiche et les listes disent « élément ».

## Les mots du projet

Repris dans l'Aide. Une ligne par mot : `- **Mot** (autres mots : …) : une ou deux phrases.` Les « autres mots » servent à la
recherche (on peut taper « RAID » ou « amont ») et sont montrés à côté du mot.

- **Action** (autres mots : tâche) : une chose à faire dans le projet, avec un responsable et une échéance. Les actions se suivent en liste, au Kanban et au calendrier.
- **Élément** : tout ce que contient un projet (action, risque, décision, réunion, livrable…). Le mot sert quand on parle de plusieurs sortes à la fois.
- **Statut** (autres mots : état) : où en est un élément : à faire, en cours, terminé, annulé… Il se change dans la fiche de l'élément.
- **Étape** (autres mots : phase) : une grande partie du déroulé du projet, par exemple Cadrage, Réalisation, Clôture.
- **Jalon** (autres mots : point de validation, passage) : le point de contrôle à la fin d'une étape. On vérifie que ce qui était prévu est fait, puis une personne décide de passer à l'étape suivante.
- **Livrable** : ce que le projet doit produire et remettre (un document, un logiciel, un service).
- **Responsable** (autres mots : personne en charge) : la personne qui porte un élément et le fait avancer.
- **Risques et points ouverts** (autres mots : RAID) : la rubrique qui réunit les risques, les hypothèses, les problèmes et les dépendances du projet. On l'appelle souvent « RAID ».
- **Risque** : un événement qui pourrait arriver et gêner le projet. On le note par sa probabilité et son impact.
- **Criticité** (autres mots : niveau du risque, matrice) : la note d'un risque, probabilité multipliée par impact. Plus elle est haute, plus le risque est à traiter vite.
- **Hypothèse** : ce que le projet tient pour vrai sans l'avoir encore vérifié. Si elle se révèle fausse, elle peut devenir un risque.
- **Problème** : une difficulté déjà là, qui gêne le projet maintenant (à la différence du risque, qui n'est pas encore arrivé).
- **Dépendance** (autres mots : amont, aval, prédécesseur, successeur) : un lien entre deux éléments : l'élément attendu doit finir avant que l'élément qui attend puisse avancer.
- **Décision** : un choix fait pendant le projet, noté avec sa raison, pour pouvoir le retrouver plus tard.
- **Exception justifiée** : passer outre une règle de la méthode en écrivant pourquoi. La raison reste dans l'historique.
- **Partie prenante** : une personne ou un service concerné par le projet, qui y participe ou qui en subit les effets.
- **Qui fait quoi** (autres mots : RACI, matrice) : le tableau qui dit, pour chaque activité, qui réalise (R), qui approuve (A), qui est consulté (C) et qui est informé (I).
- **Référence** (autres mots : baseline) : une photo des dates et des coûts prévus, prise à un moment, pour comparer plus tard avec ce qui s'est vraiment passé.
- **Recette** (autres mots : test) : la vérification que ce qui est livré marche comme prévu, avant de l'accepter : cas de test, campagnes, anomalies, réserves.
- **Mise en production** (autres mots : bascule, MEP) : le moment où ce que le projet a construit est mis en service pour de vrai, avec sa liste de vérifications et sa période de garantie.
- **Gantt** (autres mots : planning en barres) : le planning où chaque élément est une barre sur un calendrier ; les flèches montrent les dépendances.
- **Kanban** (autres mots : tableau, carte, colonne) : un tableau en colonnes (à faire, en cours, terminé) où chaque élément est une carte que l'on déplace.
- **Chemin critique** : la suite d'éléments qui fixe la date de fin du projet : si l'un d'eux prend du retard, tout le projet finit plus tard.
- **Marge** (autres mots : marge totale, marge libre) : le retard qu'un élément peut prendre sans décaler la fin du projet (marge totale) ou sans décaler l'élément suivant (marge libre).
- **Méthode** : la façon de travailler d'un projet : ses sortes d'éléments, leurs statuts, ses étapes et ses rubriques. Elle se choisit à la création du projet.

## Reste à relire (points ouverts)

- Audit du 18/12/2026 (chantier C4) : « Références » du planning garde son nom (son écran dit « référence » partout) ; une
  phrase dit maintenant ce que c'est. Renommer la rubrique et ses écrans ensemble reste à décider.
- Le mot « geste » reste dans des aides et messages moins vus (schémas, budget, enregistrements) ; « trousseau » reste dans
  les messages du coffre et du moteur ; « empreinte » reste dans les messages des extensions et des imports.
- Lignes « U4 » du tableau et section « Les mots du projet » (audit du 18/12/2026, chantier U4) : appliquées à l'écran, à
  valider par le propriétaire (D-462 ne couvre que les lignes d'avant).
- Nom de l'espace « Tâches », qui contient des « Actions » (D-443, choix du propriétaire) : l'audit propose « Actions » ;
  à rouvrir par le propriétaire.
- Les méthodes fournies déjà publiées (simple 1.13.0, par phases 1.11.0) disent encore « RAID », « phases » et « rubrique
  « RAID » » dans leurs descriptions : ces textes ne changent qu'avec une nouvelle version de méthode (fenêtre « Nouveau
  projet », chantier C5).

- Les textes techniques d'historique déjà enregistrés (ancien « Pack d'éléments … créé ») gardent leur ancien libellé : ils ne
  sont pas réécrits.
