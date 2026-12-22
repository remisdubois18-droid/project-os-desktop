# Espace de travail et dossiers de projet — étude sans code

Étude demandée par le propriétaire le 21/12/2026 (audit du 21/12, consigne
`docs/qualite/audit-2112/consignes/etude-espace-projets.md`). Rédigée le 22/12/2026 sur l'état réel de `main`
(révision `6805ee3`, version 0.9.1 en préparation, tous les chantiers de l'audit fusionnés sauf la demande 152).
**Aucun code n'est changé** : ce document décrit, chiffre et pose des questions.

**Réponses du propriétaire (22/12/2026, D-485).** Option A partout, avec deux changements. Question 2 : toute la documentation du
projet reste lisible dans son dossier par une personne qui y a accès, sans Project OS, donc aussi les **comptes rendus** et les
**pièces jointes** ; seules les anciennes versions et la copie complète du projet sont chiffrées. Question 8 : tous les lots
s'enchaînent et l'essai avec le propriétaire se fait à la fin, après un essai automatique sur un partage Windows. Le reste du texte
est celui de l'étude, écrit avant ces réponses : là où il chiffre les pièces jointes ou les comptes rendus, D-485 l'emporte.

Comment lire les étiquettes :

- **[Vérifié]** : lu dans le code ou obtenu en lançant une commande sur `main` ;
- **[Décision confirmée]** : déjà décidé par le propriétaire, avec son numéro ;
- **[Proposition]** : ce que l'étude propose, à accepter ou à refuser ;
- **[Hypothèse]** : plausible, mais pas vérifié ;
- **[Point ouvert]** : à trancher ou à vérifier plus tard.

Mots employés : « Espace de travail », toujours en entier, pour le dossier de l'application ; « volets » pour les huit
parties du menu d'un projet ; « dossier de projet » pour le dossier propre à un projet.

---

## Ce qu'il faut décider

### L'essentiel en dix lignes

1. Aujourd'hui, **tout est dans un seul dossier** : une seule base de données chiffrée (151 tables) qui contient tous
   les projets, les méthodes, les personnes, le portefeuille et le Journal, plus un dossier de fichiers.
2. Ce que vous demandez (un dossier par projet, où l'on veut ; un Espace de travail unique, ailleurs) peut se faire de
   **deux façons** très différentes par leur coût et leur risque.
3. **Forme 1 (recommandée) : le dossier du projet reçoit ses fichiers et son état à jour.** Les documents et pièces
   du projet vivent dans son dossier. L'application y dépose aussi, toute seule, un fichier chiffré qui contient tout le
   projet à jour. Le travail de saisie, lui, se fait sur la copie tenue par l'Espace de travail, sur le disque du PC.
4. **Forme 2 : toute la vie du projet se passe dans son dossier**, sa base de données comprise. C'est la forme la plus
   pure, mais la documentation de la base employée (SQLite) déconseille de la poser sur un dossier réseau, et il faut
   reconstruire toutes les fonctions qui traversent les projets.
5. La forme 1 prolonge une décision que vous avez déjà prise le 29/10/2026 (D-61) : « les documents restent dans le
   dossier partagé du projet ; un fichier du projet y est rangé et permet à l'outil de reconstituer le projet ».
6. La forme 1 se découpe en **dix tranches** (section 10) ; la forme 2 en demande au moins le double, dont plusieurs
   très lourdes, avec un risque sur les données.
7. Les deux formes mènent au travail à plusieurs chefs de projet sans serveur (une personne par projet à la fois). La
   forme 1 y mène avec des outils déjà construits (prêt, reprise, dépôt).
8. Les sujets en suspens se débloquent : clé de secours (FDP-11) et chiffrement des fichiers (FDP-03, RCD-13, FSE-10)
   reçoivent une proposition ci-dessous. La partie sécurité a été relue par un relecteur indépendant.
9. **Jamais rien de tout cela n'a été essayé sur un vrai lecteur réseau sous Windows.** Un essai réel sur un projet est
   proposé avant de généraliser.
10. Passage des Espaces de travail existants : rien ne bouge à la mise à jour ; chaque projet reçoit son dossier quand
    vous le choisissez, avec retour possible.

### Les questions

Chaque question a ses options ; **la première est la recommandation**.

**Question 1 — Que contient le dossier d'un projet ?**

| Option | Avantage | Risque |
|---|---|---|
| **A. Ses fichiers et son état à jour, déposé par l'application** (forme 1). On travaille sur la copie tenue par l'Espace de travail. | Sûr sur un lecteur réseau ; on peut travailler sans le réseau ; peu de choses à reconstruire ; suite de D-61. | Entre deux dépôts, les dernières saisies ne sont que dans l'Espace de travail. Deux endroits à comprendre. |
| B. Tout le projet, sa base comprise, en direct (forme 2). | Le dossier **est** le projet : un seul endroit. | Base sur lecteur réseau déconseillée par son éditeur ; projet inutilisable quand son dossier est injoignable ; reconstruction lourde (au moins le double de travail). |
| C. Rester à un seul dossier, avec seulement les nouveaux mots. | Rien à reconstruire. | Ne répond pas à votre demande ; plusieurs chefs de projet impossible sans serveur. |

**Question 2 — Les documents d'un projet restent-ils lisibles par Word et l'Explorateur dans son dossier ?**

| Option | Avantage | Risque |
|---|---|---|
| **A. Oui pour les documents de travail ; le reste (anciennes versions, pièces jointes, comptes rendus recopiés) est chiffré et gardé une seule fois.** | Le dossier du projet reste un vrai dossier de travail ; les copies internes ne se lisent plus sans l'application (FDP-03, RCD-13) ; leurs doubles disparaissent et la sauvegarde n'emporte qu'une fois un même contenu (FSE-10). | Les documents de travail ne sont protégés que par les droits d'accès du dossier : sur un serveur, le chiffrement du disque de votre PC ne joue pas. La version en cours d'un document reste en deux exemplaires sur le disque (celui que Word modifie, celui qui fait preuve). |
| B. Tout est chiffré, rien ne se lit sans l'application. | Protection la plus forte. | Word n'ouvre plus rien depuis l'Explorateur ; un collègue ne peut rien lire ; des copies en clair temporaires deviennent nécessaires pour modifier. |
| C. Tout reste en clair, comme aujourd'hui. | Aucun travail. | FDP-03 et RCD-13 restent ouverts ; chaque document reste gardé deux fois, sauvegarde comprise. |

**Question 3 — Combien de mots de passe ?**

| Option | Avantage | Risque |
|---|---|---|
| **A. Un seul au quotidien, celui de l'Espace de travail ; un mot de passe propre à un projet seulement quand son dossier est partagé ou remis à quelqu'un.** | Rien de plus à retenir ; partager un projet ne donne accès qu'à lui. | Tant qu'un projet n'a pas son mot de passe, **personne d'autre ne peut le lire ni le reprendre**, pas même vous depuis un second PC sans votre Espace de travail ou votre clé de secours. Un mot de passe de projet donné ne se reprend pas : pour retirer un accès, il faut changer la clé du projet, et ce qui a déjà été copié reste lisible. |
| B. Un mot de passe par projet, toujours. | Chaque dossier de projet s'ouvre seul ; la reprise par un collègue est toujours possible. | Autant de mots de passe que de projets ; oublis probables ; même limite pour retirer un accès. |
| C. Un seul mot de passe commun, sans mot de passe de projet. | Le plus simple. | Partager un projet oblige à donner le mot de passe qui ouvre tout. |

**Question 4 — Clé de secours (FDP-11)**

| Option | Avantage | Risque |
|---|---|---|
| **A. Une clé de secours à imprimer, proposée à la création de l'Espace de travail ; elle ouvre l'Espace de travail et chacun de ses dossiers de projet, même seuls.** | Un mot de passe oublié, ou un PC perdu, n'est plus une perte totale : la feuille et le dossier du projet suffisent. | Qui trouve la feuille ouvre tout : à ranger comme une clé de coffre. Elle ouvre des données qui existent encore ; elle ne remplace pas la sauvegarde. |
| B. La même, plus un dépôt auprès du service informatique (clé de recouvrement posée sur les postes). | Récupération possible même sans la feuille. | Le service informatique peut tout ouvrir, et quiconque peut changer cette clé sur un poste se donne l'accès ; à organiser avec lui. |
| C. Pas de clé de secours : la sauvegarde chiffrée reste le seul recours (état actuel). | Aucun secret de plus. | Mot de passe et sauvegarde perdus : tout est perdu, sauf sur un poste qui se souvient de la clé. |

**Question 5 — Ce qui est aujourd'hui « propre au poste » suit-il le projet dans son dossier ?**
(son des réunions, transcriptions, notes privées, temps passés, affectations et taux des personnes)

Votre choix du 09/12/2026 (D-303) écarte de l'export d'un projet le son, les transcriptions et les notes privées.
L'exclusion des temps passés et des affectations n'était pas votre choix, mais une lecture de la coordination.

| Option | Avantage | Risque |
|---|---|---|
| **A. Non : tout cela reste dans l'Espace de travail.** | Le son, les transcriptions, les notes privées, les temps et les taux ne vont pas sur un dossier que d'autres voient. | Le dossier du projet seul ne suffit pas à tout retrouver : la sauvegarde de l'Espace de travail reste nécessaire. L'état déposé contient quand même, chiffrés, les participants, les parties prenantes, les commentaires et les comptes rendus. |
| B. Les temps passés et les affectations suivent le projet ; le son, les transcriptions et les notes privées restent. | Un projet repris ailleurs garde sa charge et ses temps. | Des données sur des personnes (temps, taux) arrivent dans le dossier du projet : à faire relire pour le RGPD. |
| C. Tout suit le projet, chiffré. | Le dossier est complet. | Revient sur D-303 ; le son alourdit beaucoup le dossier. |

**Question 6 — Que prend la sauvegarde programmée ?**

| Option | Avantage | Risque |
|---|---|---|
| **A. L'ensemble : l'Espace de travail et les dossiers de projet joignables ; 10 dernières gardées ; la dernière copie d'un projet resté injoignable n'est jamais retirée.** | Une seule sauvegarde à surveiller ; rien ne disparaît en silence. | Fichier plus gros ; un projet injoignable ce jour-là est signalé comme non sauvegardé. |
| B. L'Espace de travail seul ; les dossiers de projet sont laissés à la sauvegarde du serveur (règle actuelle du dossier des documents). | Sauvegarde légère et rapide. | Un dossier de projet posé sur un disque du PC n'est sauvegardé par personne. |
| C. Réglage projet par projet. | Le plus souple. | Plus de réglages, donc plus d'oublis. |

**Question 7 — Passage des Espaces de travail existants**

| Option | Avantage | Risque |
|---|---|---|
| **A. Rien ne bouge à la mise à jour ; « Choisir le dossier de ce projet… » déplace un projet quand vous le voulez, avec retour possible.** | Aucun risque le jour de la mise à jour ; essai possible sur un seul projet. | Pendant un temps, des projets sont dans l'Espace de travail et d'autres dans leur dossier. |
| B. Tout déplacer d'un coup vers un dossier « Projets » choisi à la mise à jour. | Situation nette tout de suite. | Une mise à jour longue, qui peut échouer au milieu sur un lecteur réseau. |

**Question 8 — Par quoi commencer ?**

| Option | Avantage | Risque |
|---|---|---|
| **A. Un premier lot court (mots, dossier par projet, déplacement vérifié), puis un essai réel sur un de vos projets et votre lecteur réseau, avant la suite.** | Les surprises du vrai réseau arrivent tôt, sur un seul projet. | Un temps d'attente entre le premier lot et la suite. |
| B. Tout le lot d'affilée, essai réel à la fin. | Plus rapide sur le papier. | Un défaut du vrai réseau peut obliger à refaire. |
| C. Attendre : finir d'abord les chantiers gardés pour plus tard (mots, accessibilité, apparence). | Aucune dispersion. | FDP-11 et FDP-03 restent en suspens. |

**Question 9 — Un mot en double**
« Exporter le dossier d'un projet » existe déjà (une archive à lire, D-302) et va se confondre avec le « dossier de
projet ».

| Option | Avantage | Risque |
|---|---|---|
| **A. Renommer l'export en « Exporter une archive du projet (à lire) ».** | Un mot, une chose. | Guide et captures à reprendre. |
| B. Garder les deux noms. | Aucun travail. | Confusion probable. |

---

## 1. Inventaire : ce que contient aujourd'hui un Espace de travail

### 1.1 Le dossier sur le disque

**[Vérifié]** (`src/backend/workspace/layout.ts`, `src/backend/workspace/keys.ts`, relevé des modules)

| Élément | Rôle | À qui cela appartient |
|---|---|---|
| `project-os-workspace.json` | Fiche d'identité (format, version, identifiant), en clair, non scellée | Espace de travail |
| `workspace.sqlite` | La base de données chiffrée : tous les projets et tout le reste | Mélange (voir 1.2) |
| `project-os-key.json` et `project-os-key.copie.json` | Clé de la base, enfermée par le mot de passe, et sa copie de secours (D-385) | Espace de travail |
| `.project-os.lock` | Verrou d'ouverture : un dossier qui contient un jeton | Espace de travail |
| `.project-os-acl` | Marque du durcissement des droits (Windows) | Espace de travail |
| `fichiers-mis-de-cote/` | Fichiers sans propriétaire mis de côté (D-420) | Espace de travail |
| `files/documents/<document>/…` | Copie de travail, versions et originaux de chaque document | Un projet |
| `files/documents/modeles/…` | Versions des modèles de documents | Commun |
| `files/cards/<carte>/…`, `files/meetings/<réunion>/…` | Pièces jointes des cartes et des réunions | Un projet |
| `files/imports/<lot>/…` | Fichier d'origine d'un import | Un projet, mais gardé sur le poste |
| `files/recordings/<réunion>/…` | Son des réunions | Un projet, mais gardé sur le poste |
| `files/connectors/<connexion>/…` | Copies d'échange des connexions par fichier | Un projet, mais gardé sur le poste |
| `files/extensions/…` | Extensions installées | Commun |
| `files/.contents/<empreinte>` | Magasin des contenus, par empreinte | Commun à tous les projets (ambigu) |
| `files/backup/auto/…` | Sauvegardes de sécurité d'avant mise à jour (3 gardées) | Espace de travail |

**[Vérifié]** Les documents peuvent déjà vivre **hors** de l'Espace de travail : le « Dossier des documents »
(D-33) se règle par poste, pour tout l'Espace de travail à la fois (`documentsFolders` des réglages du poste,
`src/backend/modules/documents/folder.ts`). C'est le précédent le plus proche de votre demande. Il ne porte que les
documents : les pièces jointes des cartes et des réunions n'y vont jamais.

### 1.2 La base de données, table par table

**[Vérifié]** Une base vide construite avec toutes les mises à niveau de `main` compte **151 tables**. Chaque module
déclare à qui appartient chacune de ses tables (`tableScopes` et `stationTables`), et le fichier d'échange d'un projet
s'en sert déjà pour trier (`src/backend/modules/projectfile/select.ts`). Aucune table n'est sans classement.

| Classement déclaré | Nombre | Sens |
|---|---|---|
| Propre à un projet | 61 | Voyage avec le projet dans son fichier d'échange |
| Propre à un projet, mais jamais échangée | 5 | Messagerie du projet (3), notes de priorité, extrémités de liens |
| Commune à tout l'Espace de travail | 24 (+ 2 préférences d'écran) | Méthodes, modèles, portefeuille, jours de travail, extensions |
| « Propre au poste » | 58 | Dans la base, mais jamais échangée ; **15 d'entre elles portent pourtant un projet** |
| Interne | 1 | Suivi des mises à niveau |

**Propre à un projet (61 tables).**

- Noyau : `projects`, `items`, `links`, `proposals`, `events` (historique), `ref_counters`, `project_phases`,
  `milestone_decisions`, `project_baselines`, `project_migrations`, `migration_resolutions`.
- Réunions : `meeting_details`, `meeting_agenda`, `meeting_participants`, `meeting_attachments`, `meeting_proposals`,
  `meeting_minutes_drafts`, `meeting_minutes`.
- Documents : `document_details`, `document_versions`, `doc_review_circuits`, `doc_review_reviewers`.
- Tableau : douze tables `board_*`, `labels`, `label_assignments`, `card_comments`, `card_files`, `checklist_lists`,
  `checklist_items`.
- Automatismes et règles : six tables d'automatismes (`automation_buttons`, `automation_settings`, `automation_runs`,
  `automation_due_repeats`, `automation_due_occurrences`, `automation_card_repeats`) et quatre de règles
  (`automation_rules`, `rule_runs`, `rule_settings`, `rule_fired`).
- Divers : `communications`, `mailsend_phrases`, `analyses`, `progress_reports`, `survey_defs`, `survey_responses`,
  `import_batches`, `import_mappings`, `import_rows`, `trash_purges`, `workcal_project_copies` (jours de travail portés
  par un prêt).

**Propre à un projet mais jamais échangée (5).** `connector_mail_accounts`, `connector_mail_proposals`,
`connector_mail_sends` (messagerie du projet), `portfolio_scores` (notes de priorité : « elles restent dans l'Espace
de travail »), `link_ends` (reste du travail en équipe retiré).

**Commune (24 + 2).**

- Méthodes : `method_versions`, `method_draft_archive`, `packs_versions`.
- Modèles de documents : `document_templates`, `document_template_versions`.
- Portefeuille : `portfolio_criteria`, `portfolio_programs`, `portfolio_project_class`, `portfolio_requests`,
  `portfolio_request_scores`, `portfolio_request_decisions`, `portfolio_arbitrations`,
  `portfolio_arbitration_projects`.
- Jours de travail : `workcal_team`, `workcal_team_days`, `workcal_team_rhythms`, `workcal_people`,
  `workcal_person_days`, `workcal_person_rhythms`.
- Extensions : `extensions`, `extension_versions`, `extension_contributions`, `extension_policy`.
- Réglages : `workspace_meta` ; préférences d'écran `ui_preferences`, `ui_team_templates`.

**« Propre au poste » (58).** Elles sont dans la base de l'Espace de travail, mais ne partent jamais dans un fichier
d'échange.

- Personnes et charge : `people`, `people_aliases`, `people_distinct`, `resources_capacities`, `resources_rates`,
  `resources_known_people`, `resources_assignments` *(porte un projet)*.
- Temps passés : `timesheets_entries`, `timesheets_remaining`, `timesheets_review_settings`, `timesheets_visas`
  *(les quatre portent un projet)*.
- Son et transcriptions : neuf tables (`recordings` et huit tables `recording_*`) *(quatre portent un projet)*.
- Réunions : `meeting_private_notes`, `meeting_unsaved_copies`, `meeting_spoken_marks`, `meeting_session_log`,
  `meeting_session_mark_refusals`, `meeting_minutes_choice`.
- Réglages d'IA et exécutions : neuf tables `provider_*` *(deux portent un projet)*.
- Connexions : `connector_connections`, `connector_links`, `connector_syncs`, `connector_m365_accounts`,
  `connector_m365_sends` *(trois portent un projet)*.
- Documents : `document_working_copies`, `document_template_links`, `document_origin_marks`, `template_origin_marks`.
- Extensions : `extension_grants`, `extension_runs`, `extension_calls`, `extension_schedule_state`.
- Échange de projets : `project_relays` *(porte un projet)*, `project_signers`.
- Divers : `actors`, `event_chain` (chaînage de l'historique), `board_models`, `survey_ballot_answers`,
  `survey_ballot_counts`, `activity_seen`, `ui_station_preferences`, `ui_meta`.

### 1.3 Ce qui est vraiment sur le poste, hors de l'Espace de travail

**[Vérifié]** Dans le dossier des réglages de l'application (profil Windows de la personne) : réglages
(`settings.json` : nom, dix derniers Espaces de travail ouverts, dernier ouvert, rappels, mode arrière-plan, dossier
des documents par Espace de travail), clés gardées sur le poste (`workspace-keys.json`), liste des Espaces de travail
connus comme protégés (`protected-workspaces.json`), identifiant du poste pour les verrous (`station-id.json`),
mémoire des fichiers déjà vérifiés, coffre des secrets, programmation et rappels de sauvegarde, journal technique,
taille de la fenêtre, modèle local de transcription, dictionnaires.

### 1.4 Ce qui est ambigu

**[Vérifié]** pour les faits, **[Point ouvert]** pour le rangement à venir.

1. **Les personnes sont « propres au poste »** (D-319, D-328) alors que tout le monde les croit communes. Un champ
   « personne » garde le **nom** de la fiche, pas un identifiant : renommer une personne réécrit ce nom dans tous les
   projets, d'un seul bloc.
2. **Quinze tables « propres au poste » portent un projet** (temps passés, affectations, son, transcriptions,
   connexions). Elles appartiennent à un projet par leur contenu, au poste par la règle d'échange. C'est l'objet de la
   question 5.
3. **Les notes de priorité** (`portfolio_scores`) sont rangées par projet mais appartiennent au portefeuille.
4. **L'historique** (`events`) mélange les événements d'un projet et ceux de l'Espace de travail (sans projet :
   publication d'une méthode, arbitrage, sauvegarde, reprise d'un verrou). Il a un seul numéro d'ordre et un chaînage
   propre au poste (`event_chain`).
5. **Le magasin des contenus** (`files/.contents`) range par empreinte, sans notion de projet : un même contenu peut
   servir à deux projets.
6. **Les liens entre projets** (`links` du genre « dépend de ») sont rangés dans le projet de départ et ne partent pas
   dans le fichier d'échange.
7. **Les arbitrages du portefeuille** gardent une photographie de tous les projets du jour.
8. **La méthode d'un projet** est commune, mais le fichier d'échange en emporte la définition.

### 1.5 Les fonctions qui traversent les projets

**[Vérifié]** (lecture du code des modules ; le détail des lignes est dans les fichiers cités)

| Fonction | Comment elle lit aujourd'hui | Écrit dans plusieurs projets ? |
|---|---|---|
| Portefeuille : vue d'ensemble, dépendances, charge partagée (`src/backend/modules/portfolio/service.ts`) | Une requête par lot de projets dans la base unique | Non |
| Arbitrage enregistré (`src/backend/modules/portfolio/demand.ts`) | Photographie de tous les projets | Oui : un événement par projet cité, d'un bloc |
| Demande acceptée qui crée son projet | Portefeuille et projet | Oui, d'un bloc (D-314, D-320) |
| Renommer ou fusionner une personne (`src/backend/modules/core/person-names.ts`) | Tous les projets | Oui, d'un bloc (D-319) |
| Charge d'une personne, capacités (`src/backend/modules/resources/service.ts`) | Toutes les affectations, tous projets | Oui pour le rapprochement |
| Temps passés à la fusion de deux personnes | Tous les projets | Oui |
| Recherche (`src/backend/modules/search/service.ts`) | Tous les projets, par un index tenu en mémoire | Non |
| Ma journée, rappels (côté écran) | La liste des projets, puis un chargement par projet | Non |
| Journal, contrôle de l'historique (`src/backend/modules/backup/audit.ts`) | Tout l'historique, d'un seul tenant | Non |
| Registre des décisions (`src/backend/modules/decisions/register.ts`) | Tous les projets vivants | Non |
| Effacement définitif d'un projet (`src/backend/modules/trash/purge-project.ts`) | Tout ce qui le cite | Oui : touche l'historique d'autres projets |
| Assistant IA, document de portefeuille, export, sauvegarde | Tous les projets | Non |

**[Vérifié]** Une seule session est ouverte à la fois : l'application ne sait pas tenir deux bases ouvertes
(`src/backend/app/backend-app.ts`, une seule `session`).

---

## 2. La cible du propriétaire

### 2.1 Les deux formes possibles

**[Proposition]** Votre demande tient en deux phrases : chaque projet a son dossier, où l'on veut ; l'Espace de travail
est un dossier unique, ailleurs, qui contient ce dont l'application a besoin. Il reste à dire **où vit la base de
données d'un projet**. C'est le choix le plus difficile à défaire.

| | Forme 1 : fichiers et état à jour dans le dossier | Forme 2 : tout vit dans le dossier |
|---|---|---|
| Base de données du projet | Dans l'Espace de travail (copie de travail), comme aujourd'hui | Dans le dossier du projet, une base par projet |
| Dans le dossier du projet | Documents, pièces jointes, **état complet du projet déposé par l'application**, chiffré et signé | Documents, pièces jointes, base du projet, clé, verrou |
| Ce qui fait foi | Les fichiers : le dossier. Les données : la copie de travail, puis le dernier état déposé | Le dossier, à chaque instant |
| Dossier sur lecteur réseau | Sûr : on n'y écrit que des fichiers entiers | Déconseillé par l'éditeur de la base (voir 3) |
| Sans le réseau | On travaille ; les documents attendent ; le dépôt se fait au retour | Le projet ne s'ouvre pas |

**[Décision confirmée]** D-61 (29/10/2026) : « relais par paquet, un seul écrivain à la fois, jamais de
synchronisation continue » ; « les documents ne voyagent pas, ils restent dans le dossier partagé du projet ; un fichier
du projet est rangé dans ce dossier et permet à l'outil de reconstituer le projet ». La forme 1 applique cette décision
**projet par projet** et rend le dépôt automatique. Aujourd'hui, ce dépôt se fait à la main, dans un seul dossier
partagé commun à tous les projets (`projets-partages`).

### 2.2 Ce que contiendraient les deux dossiers (forme 1)

**[Proposition]**

Dossier d'un projet :

```
<dossier du projet>/
  projet-project-os.json     fiche d'identité : identifiant du projet, nom, Espace de travail d'origine
  Documents/                 les documents du projet, lisibles par Word
  .project-os/               réservé à l'application
    etat/                    état complet du projet, chiffré et signé (le dernier et les trois précédents)
    magasin/                 anciennes versions et pièces jointes, par empreinte, chiffrées (question 2)
    cle-du-projet.json       la clé du projet dans ses enveloppes (voir 4)
    tenu-par/                qui tient le projet en ce moment (compte, depuis quand)
```

Espace de travail : la base (méthodes, modèles, personnes, jours de travail, portefeuille, réglages, Journal, copie de
travail de chaque projet, **liste des dossiers de projet**), les modèles, les extensions, les sauvegardes de sécurité,
et ce qui reste « propre au poste » (son, transcriptions, notes privées, temps passés, réglages d'IA).

### 2.3 Les réponses, forme par forme

| Sujet | Forme 1 | Forme 2 |
|---|---|---|
| **Comment l'Espace de travail connaît ses projets** | Une liste dans sa base : pour chaque projet, le chemin de son dossier et le dernier état déposé. La fiche d'identité du dossier porte l'identifiant du projet : elle prouve que c'est le bon dossier. | La même liste, plus un résumé de chaque projet, puisque ses données ne sont plus dans la base commune. |
| **Dossier déplacé** | Le projet reste ouvert et modifiable ; ses documents sont dits « introuvables ». « Retrouver le dossier… » : vous montrez le nouvel endroit, l'application vérifie la fiche d'identité, puis reprend. | Le projet ne s'ouvre plus tant que vous n'avez pas montré le nouvel endroit. |
| **Dossier introuvable (lecteur réseau coupé)** | On travaille ; les documents ne s'ouvrent pas ; l'écran dit « dépôt en attente depuis le … ». « Fichiers à vérifier » ne doit **pas** prendre un dossier injoignable pour des fichiers perdus (règle déjà écrite pour le dossier des documents, D-372). | Le projet est grisé partout. |
| **Dossier ouvert par un autre poste** | La marque « tenu par » nomme le compte. Un second poste qui a le mot de passe du projet peut lire l'état déposé, ou « Reprendre » le projet (geste existant, motif obligatoire). Règle à construire (4.5) : un dépôt ne remplace jamais un état qu'il ne prolonge pas ; deux suites différentes restent côte à côte, sont montrées, et ne se fusionnent pas. | Verrou strict : un seul poste ouvre la base. Le second attend ou reprend le verrou après confirmation (règle actuelle, D-379, D-471). |
| **Version de méthode quand l'Espace de travail change** | **[Vérifié]** Le projet garde sa version (`method_key` et `method_version`), protégée par la base ; une nouvelle version publiée ne le touche pas (UC-14). L'état déposé emporte la définition de sa méthode : un autre Espace de travail la reçoit comme « importée », et refuse une version de même numéro mais de contenu différent. | Pareil, mais la définition doit être recopiée dans chaque base de projet. |
| **Portefeuille, dépendances, charge, recherche, Ma journée, Journal** | Inchangés pour vos projets : ils lisent la base de l'Espace de travail. | À reconstruire : chacune doit lire N bases, ou un résumé tenu à jour. Les écritures « d'un seul bloc » sur plusieurs projets (renommer une personne, arbitrage, demande acceptée) ne sont plus garanties d'un seul bloc. |
| **Quand un projet manque** | Ne se produit pas pour vos projets. Plus tard, pour le projet d'un collègue : dernier état déposé, avec sa date. | Derniers chiffres connus, avec leur date, mis à part des totaux. |

### 2.4 Ce que la forme 1 ne fait pas

**[Proposition]**, à dire clairement à l'écran :

- Le dossier du projet n'est à jour qu'**au dernier dépôt** (à la fermeture du projet, de l'application, après un temps
  sans saisie, ou à la demande). L'écran montre « déposé le … à … ».
- Le dossier du projet **ne remplace pas la sauvegarde de l'Espace de travail** : ce qui est « propre au poste » n'y
  est pas (question 5).
- Supprimer le dossier d'un projet ne supprime pas le projet : il reste dans l'Espace de travail, sans ses fichiers.
- Tant qu'un projet n'a pas son mot de passe, personne d'autre ne peut le lire dans son dossier (question 3).

---

## 3. Dossier de projet sur un dossier réseau

### 3.1 Ce que dit la documentation de la base (SQLite)

Pages de sqlite.org lues le 22/12/2026 par un index de documentation (le site n'était pas joignable depuis la session
de travail ; **[Point ouvert]** : à relire à la source avant toute décision qui s'appuierait sur un mot précis).
Traductions :

- *Quand l'employer* (`whentouse.html`) : la base fonctionne sur un système de fichiers réseau, mais lentement ; « la
  logique de verrouillage des fichiers est défaillante dans beaucoup de systèmes de fichiers réseau (sous Unix comme
  sous Windows) » ; si le verrouillage ne marche pas, deux programmes peuvent modifier la même partie de la base en
  même temps, « ce qui la corrompt » ; « il n'y a rien que SQLite puisse faire pour l'empêcher ».
- *Validation atomique* (`atomiccommit.html`, 9.1) : « il vous est conseillé d'éviter SQLite sur un système de fichiers
  réseau » ; « si vous devez le faire, envisagez un second mécanisme de verrouillage » pour empêcher deux écritures
  simultanées.
- *Par le réseau* (`useovernet.html`) : la mise sur disque demandée par la base (« sync ») peut être moins sûre sur un
  système de fichiers réseau que sur un disque local ; « fiez-vous-y à vos risques et périls ». Recommandations : un
  moteur avec serveur ; ou un seul poste qui lit et écrit ; ou le mode à journal classique, avec plusieurs lecteurs
  **ou** un seul écrivain.
- *Journal d'écriture anticipée* (`wal.html`) : ce mode ne fonctionne pas sur un système de fichiers réseau.
- *Comment corrompre une base* (`howtocorrupt.html`, 2.1) et *Verrouillage* (`lockingv3.html`, 6.0) : « votre
  meilleure défense est de ne pas utiliser SQLite pour des fichiers sur un système de fichiers réseau ».

### 3.2 Ce que l'application fait aujourd'hui

**[Vérifié]**

- La base est en journal classique (`journal_mode = DELETE`) avec mise sur disque complète (`synchronous = FULL`) :
  le mode déconseillé sur réseau n'est jamais employé (`src/backend/db/sqlite.ts`).
- L'application a déjà son **second verrou** : `.project-os.lock`, un dossier publié d'un seul geste, avec un jeton
  propre à chaque ouverture ; un verrou d'un autre poste n'est repris qu'après une confirmation qui le cite ; avant
  d'écrire, l'application vérifie qu'elle tient encore son jeton (`src/backend/workspace/lock.ts`).
- Un Espace de travail sur un dossier réseau reconnu est **signalé, jamais refusé** (`src/backend/workspace/network.ts`
  : chemin de serveur, lecteur réseau de Windows, systèmes de fichiers réseau connus sous Linux). Un partage non
  reconnu n'est pas signalé.
- Un dossier synchronisé (OneDrive, Dropbox, Google Drive, iCloud Drive, Nextcloud, ownCloud, pCloud, Box) est signalé
  à la création, à la restauration et pour la destination d'une sauvegarde ; à la création, l'écran demande une
  confirmation (`src/backend/modules/backup/synced-folder.ts`, `src/renderer/shell/Welcome.tsx`). La partie locale ne
  refuse rien.
- **Rien de tout cela n'a été essayé sur un vrai dossier réseau ni entre deux ordinateurs réels** (limite écrite dans
  `docs/formats/POSPROJET.md` et `docs/STATUS.md`).

### 3.3 Ce qui est sûr

**[Proposition]**

1. **Ne jamais poser une base vivante sur un dossier réseau.** La forme 1 le respecte par construction : dans le
   dossier du projet, l'application n'écrit que des **fichiers entiers** (un document, un état), d'abord sous un nom
   provisoire, puis renommés ; l'état déposé est relu et contrôlé avant que l'ancien soit retiré, comme une sauvegarde.
2. **Garder les trois états précédents** : une écriture ratée ou une coupure ne coûte jamais le dernier bon état.
3. **Ne jamais lire en direct la base d'un autre poste.** Un portefeuille commun lit les états déposés, jamais une
   base ouverte ailleurs.
4. **Dire l'état du dossier** : joignable, injoignable, introuvable, dépôt en attente. Jamais « vide ».
5. **Garder le signalement** des dossiers réseau et synchronisés, pour l'Espace de travail comme pour chaque dossier de
   projet. Pour l'Espace de travail, qui porte la base : **[Proposition]** le refuser sur un dossier synchronisé et
   demander une confirmation sur un dossier réseau (aujourd'hui : simple signalement). Sur un dossier que d'autres
   lisent, son fichier de clé serait exposé aux essais de mot de passe (4.7).

**[Hypothèse]** Le renommage d'un dossier ou d'un fichier, sur lequel reposent le verrou et les écritures sûres, se
comporte sur un partage Windows comme sur un disque local. C'est le premier point de l'essai réel (question 8).

Si la forme 2 était choisie malgré tout : **[Proposition]** travailler sur une copie locale de la base et la
redéposer à la fermeture. Cela revient à la forme 1 pour les données, avec le coût de la forme 2 en plus.

---

## 4. Sécurité : mot de passe, chiffrement, clé de secours, verrou

*Partie relue le 22/12/2026 par un sous-agent Opus distinct, effort élevé, qui n'a pas écrit ce document. Il a relevé
six défauts bloquants et quatorze points importants ; tous sont repris ci-dessous, et ce qui reste fragile est dit en
4.7. Il a contrôlé sans réserve les faits de 4.1.*

### 4.1 Ce qui existe

**[Vérifié]** (`docs/formats/WORKSPACE_KEY.md`, `src/backend/workspace/keys.ts`, `docs/formats/POSENC.md`)

- La base est chiffrée par une clé tirée au hasard (256 bits). Cette clé est gardée dans le dossier de l'Espace de
  travail, enfermée par le mot de passe (12 caractères au moins et mots courants refusés pour un nouveau mot de
  passe) ; et, si « Se souvenir sur ce poste » est coché, sur le poste, protégée par Windows.
- L'attente imposée après trois essais manqués ne vaut **que dans l'application** : quelqu'un qui copie le fichier de
  clé peut essayer des mots de passe ailleurs, freiné seulement par le coût du calcul.
- **Les fichiers ne sont pas chiffrés** (documents, pièces jointes, son, fichiers d'échange) : l'écran le dit (D-368).
- **[Décision confirmée]** La sauvegarde faite depuis l'écran est toujours chiffrée par un mot de passe (le sien, ou
  celui de l'Espace de travail pour la copie proposée à la création, D-371) et emporte la clé de la base : elle se
  restaure seule, n'importe où (D-315, maintenue par D-467). Les sauvegardes de sécurité d'avant mise à jour, elles,
  ne se rouvrent que sur le poste qui les a faites.
- Le fichier d'échange d'un projet est signé par le poste qui le fabrique, mais **en clair** (FDP-01, laissé ainsi
  « pour l'instant » par D-467). La clé qui signe vit dans le coffre du poste ; elle n'est jamais dans une sauvegarde.
- **[Décision confirmée]** Le verrou nomme le compte, jamais l'ordinateur (D-471, qui modifie A-6) ; un verrou resté
  après un arrêt brutal est repris seul si le redémarrage est prouvé, sinon après confirmation (D-379).
- Aucune clé de secours (FDP-11). Verrouillage à l'inactivité choisi mais pas construit (FDP-04, D-465).

### 4.2 Une clé par projet, plusieurs enveloppes

**[Proposition]**

- **Chaque projet a sa propre clé**, tirée au hasard. Elle chiffre ce que l'application dépose dans son dossier :
  l'état du projet et le magasin interne. Sans clé par projet, partager un projet reviendrait à donner la clé de tout.
- Cette clé est rangée dans le dossier du projet, enfermée dans des **enveloppes** ; chaque enveloppe s'ouvre par un
  moyen différent :
  1. **l'enveloppe de l'Espace de travail**, fermée par une « clé des projets » tirée au hasard une fois et gardée
     **dans la base chiffrée** de l'Espace de travail. Elle suit donc d'elle-même le mot de passe, « Se souvenir sur ce
     poste », la sauvegarde et la remise en état du fichier de clé (D-385). C'est elle qui sert tous les jours : ouvrir
     l'Espace de travail ouvre ses projets, sans rien demander de plus ;
  2. **l'enveloppe de la clé de secours** (4.3) ;
  3. **l'enveloppe « mot de passe du projet »**, absente d'origine, créée quand le dossier du projet est partagé ou
     remis (mêmes règles : 12 caractères, mots courants refusés) ;
  4. plus tard, **une enveloppe par personne** autorisée (question des droits, hors V1).
- L'Espace de travail garde **une copie du fichier des enveloppes** de chaque projet : si quelqu'un l'efface dans le
  dossier, le projet reste lisible.
- **Ce que cela protège.** Tant qu'un projet n'a pas de mot de passe propre, **ses enveloppes** ne peuvent pas être
  devinées par essais : elles sont fermées par des clés au hasard, pas par un mot de passe. Cela ne vaut que si
  l'Espace de travail et ses sauvegardes ne sont pas eux-mêmes lisibles par d'autres : leur protection, elle, repose
  sur un mot de passe. D'où la règle de 3.3 : l'Espace de travail sur le PC, pas sur le réseau.
- **Ce que cela ne permet pas.** Sans mot de passe de projet, personne d'autre ne lit ni ne reprend le projet.
  **[Point ouvert]** D-61 (2) permet la reprise sans accord par « toute personne inscrite au dossier » : avec le
  chiffrement, cela devient « toute personne qui a le mot de passe du projet ». À confirmer.
- **Un accès donné ne se reprend pas.** Qui a eu le mot de passe d'un projet, ou l'a ouvert une fois, en garde la clé
  et lira aussi les états futurs. Pour retirer un accès : « Changer la clé du projet » (états et magasin chiffrés de
  nouveau, enveloppes refaites). Ce qui a déjà été copié reste lisible avec l'ancienne clé.
- L'état déposé reste **signé** par le poste, comme aujourd'hui (la signature couvre l'en-tête, qui porte l'empreinte
  du contenu), puis chiffré : cela règle FDP-01 pour le dépôt automatique.
- **Format de chiffrement.** Celui des sauvegardes tire une clé neuve pour chaque fichier, à partir d'un sel neuf ; son
  compteur interne n'est sûr qu'à cette condition. **Cette propriété doit être gardée** : une clé dérivée par fichier,
  jamais la clé du projet employée telle quelle pour deux fichiers.
- **Postes reconnus.** Sur un PC neuf, vos propres états déposés seraient refusés comme venant d'un « signataire
  inconnu », puisque la clé qui signe ne quitte jamais le poste. L'Espace de travail doit donc garder, dans sa base,
  l'empreinte de vos propres postes.
- **Dépôt en attente.** Signer demande le coffre du poste : coffre verrouillé ou inutilisable, rien n'est déposé, et
  l'écran le dit comme pour un dossier injoignable.
- L'application retient, dans l'Espace de travail, **le dernier état connu de chaque projet** (son dernier événement
  et son empreinte). Un état plus ancien remis dans le dossier, ou un dossier remplacé par un autre, est **signalé**,
  jamais appliqué en silence. C'est une détection, pas une réparation : qui peut écrire dans le dossier peut aussi tout
  y effacer. Le remède reste la sauvegarde.
- Changer le mot de passe de l'Espace de travail, ou renouveler la clé de sa base (D-396), ne touche pas les projets.
  Renouveler la « clé des projets » oblige à refaire l'enveloppe de chaque dossier ; un dossier injoignable est mis en
  attente. Une sauvegarde plus ancienne n'ouvre plus les enveloppes refaites : l'application garde donc l'ancienne
  enveloppe jusqu'à la sauvegarde suivante, et le dit.

### 4.3 Clé de secours (FDP-11)

**[Proposition]** (question 4)

- À la création de l'Espace de travail, l'application propose une **clé de secours** : une suite de mots à imprimer
  ou à recopier. C'est une paire : la feuille porte la partie secrète, que l'application ne garde jamais ;
  l'application garde la partie publique, qui sert seulement à **fermer** des enveloppes.
- Avec cette partie publique, l'application ferme une enveloppe de plus dans le fichier de clé de l'Espace de travail
  (nouvelle version du format, la version 1 étant stricte) **et dans chaque dossier de projet**. La feuille ouvre donc
  l'Espace de travail, et aussi un dossier de projet seul : PC perdu sans sauvegarde, les états déposés sur le serveur
  restent lisibles.
- Renouveler une clé ou changer un mot de passe ne demande pas de réimprimer la feuille : l'application referme les
  enveloppes avec la partie publique.
- Elle vaut le mot de passe : l'écran doit le dire. La refaire ferme de nouvelles enveloppes ; **les anciennes copies**
  du fichier de clé et les anciennes sauvegardes s'ouvrent encore avec l'ancienne feuille.
- Option pour un parc géré : une enveloppe de plus, fermée par une clé publique du service informatique posée sur les
  postes (comme l'agent de récupération de BitLocker). Qui peut changer cette clé sur un poste se donne l'accès : à ne
  construire que si vous le voulez, avec le service informatique.
- **[Point ouvert]** Un Espace de travail déjà créé reçoit sa clé de secours depuis « Coffre des secrets », mot de
  passe exigé.

### 4.4 Chiffrement des fichiers et stockage unique (FDP-03, RCD-13, FSE-10)

**[Vérifié]** Un document est aujourd'hui gardé en clair, en une copie de travail et une version figée
(`files/documents/<document>/` et son sous-dossier `versions`). Constats de l'audit, non rejoués ici : une pièce jointe
de compte rendu est gardée dans `files/meetings` et dans le magasin (FDP-03) ; un import de 150 Mio produit une
sauvegarde de 317 Mo (FSE-10).

**[Proposition]** (question 2) Deux zones dans le dossier d'un projet :

| Zone | Contenu | Protection |
|---|---|---|
| `Documents/` | Les documents de travail, sous leur nom | En clair, pour Word, l'Explorateur et les collègues ; protégés par les droits d'accès du dossier |
| `.project-os/magasin/` | Versions figées, originaux, pièces jointes des cartes et des réunions | Chiffrés par la clé du projet ; **un contenu gardé une seule fois** |

- **Nom des fichiers du magasin.** Pas l'empreinte simple du contenu : quelqu'un qui lit le dossier pourrait calculer
  l'empreinte d'un document qu'il soupçonne et vérifier qu'il y est, ou reconnaître un même document dans deux projets.
  Le nom est une empreinte **calculée avec la clé du projet**, sans titre.
- **Ce qui disparaît** : les doubles du magasin (pièce jointe gardée deux fois).
- **Ce qui reste** : deux exemplaires de la version en cours d'un document, celui que Word modifie et celui qui fait
  preuve. C'est le double mesuré par FSE-10. **[Proposition]** La sauvegarde n'emporte qu'une fois un contenu
  identique : c'est là que le gain de taille se fait.
- Ouvrir une pièce chiffrée demande une copie en clair, écrite dans un dossier privé du poste et effacée à la
  fermeture. Limites à dire : l'indexation de Windows et l'antivirus peuvent la lire ; Word écrit ses propres fichiers
  temporaires ; sur un disque moderne, effacer ne garantit pas que rien ne reste. **[Point ouvert]** L'effacement après
  un arrêt brutal est à prévoir à l'ouverture suivante.
- Le son des réunions reste dans l'Espace de travail (question 5). **[Proposition]** Il y reçoit le même chiffrement,
  par une clé de l'Espace de travail.
- L'aperçu, la recherche dans le texte des pièces, « Fichiers à vérifier » (D-372) et la sauvegarde doivent lire à
  travers le chiffrement : c'est le gros du travail de ce lot.

### 4.5 Verrou par projet

**[Vérifié]** Ce qui existe : à la **reprise** d'un projet déjà présent, l'application compare les historiques et
refuse un fichier plus ancien ou qui a divergé (`src/backend/modules/projectfile/update.ts`), si ce poste a gardé la
trace du prêt ou du don. Au **dépôt**, elle ne compare rien : elle n'écrase jamais un fichier et ne réécrit pas un
contenu identique (`src/backend/modules/projectfile/shared.ts`).

**[Proposition]**

- Forme 1 : pas de verrou de base dans le dossier du projet, puisqu'aucune base n'y vit. La marque **« tenu par »** dit
  **qui tient le projet**, pas « qui l'a ouvert en ce moment ». Elle ne reprend du verrou actuel que la publication en
  un geste et le jeton, avec le compte du système nommé, jamais l'ordinateur. Les preuves d'arrêt du verrou (numéro de
  processus, durée depuis le démarrage) n'ont pas de sens pour une marque qui survit à la fermeture.
- La marque n'est qu'un avis. La sûreté doit venir de **règles nouvelles au dépôt** : un nom de fichier par poste ;
  comparaison avec le dernier état du dossier avant d'écrire ; la règle des trois états ne retire que des états dont le
  nouveau est la suite. Sans cela, deux postes qui déposent en même temps pourraient retirer l'état l'un de l'autre.
- **Deux suites différentes ne se fusionnent pas** (D-61 (1)) : elles restent côte à côte, l'écran les montre, et le
  travail de l'une est à refaire à la main dans l'autre.
- L'Espace de travail garde son verrou actuel, inchangé (D-379, D-471).
- **Mode arrière-plan et verrouillage.** D-316 laisse l'Espace de travail ouvert toute la journée ; D-465 revient
  dessus (verrouillage choisi, pas construit). En forme 1, tenir un projet n'empêche pas un collègue de lire son
  dernier état. **[Point ouvert]** Le dépôt doit se faire **avant** le verrouillage, tant que les clés sont en mémoire.
- Forme 2 : un verrou par dossier de projet, avec la mécanique actuelle. Deux difficultés nouvelles : l'application
  garde le projet verrouillé tant qu'elle tourne en arrière-plan ; et ce verrou devient la **seule** protection de la
  base sur le réseau, alors que, dans le doute, le contrôle actuel répond « je tiens encore le verrou ».
- **[Hypothèse]** Le serveur de fichiers montre sans retard le contenu d'un dossier à tous les postes. Windows peut
  garder un moment une image ancienne d'un dossier partagé : à mettre à l'essai réel.

### 4.6 Copie de sécurité autonome (D-315)

**[Décision confirmée]**, gardée. **[Proposition]** La sauvegarde de l'Espace de travail emporte, sous son mot de
passe, la clé de sa base, et donc la « clé des projets » qui y est rangée. À dire à l'écran : « qui a ce fichier et
son mot de passe ouvre l'Espace de travail et tous ses projets ». Avec « garder les 10 dernières », dix fichiers de ce
genre existent, chacun avec le mot de passe du moment. La sauvegarde d'un seul projet n'emporte que la clé de ce
projet.

**[Proposition]** Une restauration « comme copie » est **détachée** des dossiers de projet : elle ne dépose rien dans
les dossiers de l'Espace de travail d'origine tant que vous ne l'avez pas rattachée, projet par projet. Sinon deux
Espaces de travail écriraient dans les mêmes dossiers.

### 4.7 Ce qui reste fragile

**[Point ouvert]**, à garder en tête :

- **Ce que voit encore quelqu'un qui lit le dossier d'un projet** : le nom du projet et de l'Espace de travail
  d'origine (fiche d'identité en clair), les titres et le contenu de `Documents/`, le nombre, la taille et la date des
  fichiers chiffrés, le compte et la date de « tenu par ». Ce sont des données personnelles : à écrire dans la page
  RGPD (`docs/exploitation/RGPD.md`).
- **Qui peut écrire dans le dossier** peut effacer ou remplacer : l'application le détecte, la sauvegarde répare.
- **Effacement définitif** (D-326, D-379) : les copies que le serveur garde de son côté (versions précédentes,
  sauvegardes du service informatique) échappent à l'application.
- Un poste laissé ouvert donne accès à tout (FDP-04, choisi, pas construit).
- La signature d'un état dit de quel poste il vient, pas que ce poste est sain.
- Un état plus ancien n'est détecté que par un Espace de travail qui a déjà vu plus récent.
- Un Espace de travail posé lui-même sur un dossier réseau expose son fichier de clé aux essais de mot de passe.
- La protection de la clé gardée sur le poste par Windows n'a jamais été éprouvée sur un vrai poste (limite de D-315).

---

## 5. Sauvegarde et restauration

**[Vérifié]** Aujourd'hui : une sauvegarde prend tout l'Espace de travail (base et fichiers), est toujours chiffrée,
relue et contrôlée avant d'être gardée ; elle se restaure dans un dossier vide, « à l'identique » ou « comme copie »
(proposé par défaut : nouvel identifiant, historique gardé) ; les documents rangés dans le dossier des documents
partagé n'y sont **pas** (une note le dit dans la base) ; la sauvegarde programmée tourne tant que l'application est
ouverte et un nouveau réglage propose de garder les 10 dernières (D-468).

**[Proposition]** (forme 1)

| Sauvegarde | Contient | Restauration |
|---|---|---|
| **De l'Espace de travail** | Sa base (donc les données de tous les projets), les modèles, les extensions, les clés | Comme aujourd'hui. Les dossiers de projet sont retrouvés à leur place, ou montrés un à un (« Retrouver le dossier… »). |
| **D'un projet** | Son dossier (documents, magasin, dernier état) et sa clé | « Comme copie » : nouveau projet, nouveau dossier choisi, historique gardé. Jamais par-dessus un projet présent. |
| **De l'ensemble** | L'Espace de travail et tous les dossiers de projet joignables | Tout, dans des dossiers choisis ; un projet absent de la sauvegarde est nommé. |

Règles proposées :

1. La sauvegarde programmée prend **l'ensemble** (question 6) et garde les 10 dernières.
2. Un dossier de projet injoignable ne bloque pas la sauvegarde : il est **nommé** dans le compte rendu et à l'écran.
3. La sauvegarde qui contient la **dernière copie des fichiers d'un projet** n'est jamais retirée par la règle des
   10 dernières (même esprit que D-385 : rien ne disparaît en silence).
4. Le rappel « jamais sauvegardé » (D-371) compte l'ensemble.
5. La sauvegarde n'emporte qu'une fois un contenu identique (4.4) : c'est ce qui réduit sa taille.
6. Une restauration « comme copie » est détachée des dossiers de projet de l'Espace de travail d'origine (4.6).

**[Point ouvert]** En forme 2, une sauvegarde de l'ensemble photographie N bases à des instants différents : un lien
entre deux projets peut y être incohérent. La forme 1 n'a pas ce défaut (une seule base).

---

## 6. Échange par fichier (prêt, reprise, dépôt)

**[Décision confirmée]** D-312 (1) : l'échange d'un projet par fichier entre postes est gardé.

**[Proposition]** (forme 1) Il devient le cœur du rangement :

- **Dépôt** : automatique, dans le dossier du projet (et non plus dans un sous-dossier commun `projets-partages`),
  chiffré, avec trois états gardés au lieu d'une accumulation sans fin (seconde moitié de FDP-01).
- **« Les documents ne voyagent pas »** (D-61) devient vrai sans effort : ils sont déjà dans le dossier, avec les
  pièces jointes, qui aujourd'hui ne sont jamais partagées.
- **Remettre un projet à quelqu'un** : lui donner accès au dossier et le mot de passe du projet ; son poste doit
  aussi reconnaître le vôtre (règle actuelle des signataires). « Donner », « Prêter »,
  « Rendre », « Reprendre » gardent leur sens et leurs gardes (motif, historique comparé, jamais d'écrasement).
- **Envoyer un projet hors du réseau** (clé USB, courriel) : le fichier d'échange reste, chiffré par mot de passe.
- **Limites actuelles du fichier d'échange à lever** : 64 Mio et 250 000 lignes au plus ; les deux postes doivent
  avoir exactement les mêmes mises à niveau. **[Proposition]** L'état déposé pour soi-même lève la borne de taille ; la
  règle des mises à niveau reste pour une reprise par un autre poste, avec le message actuel.

En forme 2, le fichier d'échange ne sert plus qu'à sortir un projet du réseau ; le prêt et le retour sont à repenser
(remettre le dossier suffit).

---

## 7. Passage des Espaces de travail existants

**[Vérifié]** Avant toute mise à niveau de la base, une sauvegarde de sécurité est faite et contrôlée ; si elle
échoue, l'ouverture est annulée ; un Espace de travail plus récent que le logiciel est refusé sans être modifié. Le
chantier Essais et fabrication (demande 152, RCD-08) apporte un Espace de travail réaliste de la 0.9.0 pour éprouver
les mises à niveau.

**[Proposition]** (forme 1, question 7 option A)

1. **À la mise à jour, rien ne bouge.** La base reçoit seulement une table de plus : la liste des dossiers de projet,
   vide. Chaque projet est dit « rangé dans l'Espace de travail ». Les mots changent à l'écran.
2. **« Choisir le dossier de ce projet… »** : l'application copie les fichiers du projet dans le dossier choisi,
   contrôle chaque empreinte, bascule, puis met les anciens de côté (jamais effacés avant contrôle ; `fichiers-mis-de-cote`
   existe déjà). Elle dépose le premier état.
3. **Retour arrière par projet** : « Ramener dans l'Espace de travail » fait le chemin inverse.
4. **Retour arrière complet** : la sauvegarde de sécurité d'avant mise à jour, avec la version précédente du logiciel
   (procédure existante). Tant qu'aucun projet n'a été déplacé, rien d'autre n'a changé.
5. Le dossier des documents partagé déjà réglé (D-33) est repris tel quel : il devient le dossier commun des projets
   qui n'ont pas encore le leur.
6. Preuve à exiger : sur l'Espace de travail réaliste de la 0.9.0, déplacer chaque projet puis le ramener, et
   comparer toutes les lignes et toutes les empreintes avant et après.

En forme 2, le passage **découpe la base** : chaque projet est recopié dans une base neuve, ligne par ligne, puis
retiré de la base commune. C'est un changement de format sans retour autre que la sauvegarde ; une version plus
ancienne du logiciel ne rouvre plus rien.

---

## 8. Plus tard, plusieurs chefs de projet

### 8.1 Les trois voies

| | Voie A : un seul dossier, nouveaux mots | Voie B : un dossier par projet (formes 1 ou 2) | Voie C : serveur d'équipe (D-26, retiré par D-313) |
|---|---|---|---|
| Plusieurs personnes en même temps | Non : une seule personne ouvre **tout** | Oui, sur des projets différents ; une personne par projet | Oui, sur le même projet |
| Infrastructure | Aucune | Un dossier partagé sur un serveur de fichiers | Un serveur à installer, sauvegarder, mettre à jour |
| Portefeuille commun | Impossible | Lit les états déposés (forme 1) ou des résumés (forme 2) | Direct |
| Deux personnes sur le même projet | Non | Non : l'une attend, ou reprend | Oui |
| Coût | Nul | Moyen (forme 1) à très élevé (forme 2) | Très élevé ; modules retirés en décembre à refaire |
| Accord avec « aucun serveur obligatoire » | Oui | Oui | Non pour le travail à plusieurs |

### 8.2 Comment la forme 1 y mène

**[Proposition]**, rien à construire en V1 :

- Chaque chef de projet a **son** Espace de travail, sur son PC. Les dossiers de projet sont sur le serveur.
- **Une personne par projet à la fois** : celle que nomme « tenu par ». Passer la main : « Donner » ou « Reprendre »,
  déjà construits.
- **Portefeuille commun** : l'application lit les états déposés des projets d'un dossier du serveur, pour ceux dont
  elle a la clé (mot de passe du projet, puis enveloppe par personne), et les montre en lecture seule (la notion de « copie rendue » existe déjà), chacun avec la date de son dépôt.
- **Ce qui est commun** (méthodes, modèles, critères du portefeuille, programmes, arbitrages) : publié par **une**
  personne dans un dossier commun et reçu par les autres ; les paquets de méthodes et les extensions savent déjà
  voyager ainsi. **[Point ouvert]** Les personnes et les jours de travail, aujourd'hui propres à chaque poste, devront
  être décidés : communs, ou personnels.

### 8.3 Ce que la V1 doit éviter pour ne bloquer aucune voie

| Pour ne pas bloquer… | La V1 doit éviter | État |
|---|---|---|
| La voie B | Un identifiant qui ne vaut que dans un seul Espace de travail | **[Vérifié]** tenu : identifiants uniques partout |
| La voie B | Une seule clé pour tous les projets | **[Proposition]** une clé par projet (4.2) |
| La voie B | Un projet qui ne peut pas être reconstitué sans son Espace de travail d'origine | **[Vérifié]** tenu : le fichier d'échange emporte sa méthode |
| La voie B | De nouvelles écritures « d'un seul bloc » sur plusieurs projets | **[Point ouvert]** il y en a six aujourd'hui (1.5) : ne pas en ajouter |
| La voie B | Des fonctions transverses qui échouent quand un projet manque | **[Proposition]** à écrire comme règle pour tout nouvel écran |
| La voie C | Une vérité tranchée en silence quand deux versions divergent | **[Vérifié]** à la reprise d'un projet (refus) ; **[Proposition]** au dépôt (4.5) |
| La voie C | Un historique qui n'est pas en ajout seul | **[Vérifié]** tenu |
| La voie C | Des règles métier dans l'écran plutôt que dans la partie locale | **[Vérifié]** en grande partie ; Ma journée et les rappels chargent projet par projet côté écran |
| La voie A | Rien : c'est l'état actuel | — |

**[Point ouvert]** Les droits (qui voit quoi dans le portefeuille commun) sont retirés de la V1 (D-313). La clé par
projet et ses enveloppes permettent d'y revenir sans changer le format.

---

## 9. Effets sur l'existant

### 9.1 Décisions touchées

| Décision | Effet (forme 1) |
|---|---|
| D-04 « Un seul espace pour tous les usages du projet » | Inchangée dans son sens (une même action alimente plusieurs vues) ; le mot « espace » y devient ambigu : à réécrire |
| D-33 Dossier des documents réglé à l'accueil | Généralisée : un dossier par projet ; le réglage actuel reste comme dossier commun |
| D-61 Partage par relais, documents dans le dossier partagé du projet | Appliquée projet par projet ; dépôt rendu automatique ; point (2), reprise sans accord, à relire avec le mot de passe du projet (4.2) |
| D-302, D-303 Export du dossier d'un projet | Contenu gardé ; sort des temps passés et des affectations à décider (question 5) ; nom à changer (question 9) |
| D-312 (1) Échange par fichier gardé | Gardée ; devient le socle |
| D-313 V1 sans équipe | Inchangée |
| D-315 Chiffrement, copie autonome | Étendue : clé par projet, enveloppes ; copie autonome gardée |
| D-316 Mode arrière-plan, D-465 verrouillage | Le dépôt doit précéder le verrouillage (4.5) ; forme 2 : verrou tenu toute la journée, à revoir |
| D-319, D-328 Personnes et capacité propres au poste | Inchangées ; à redécider pour le travail à plusieurs |
| D-322 Recherche | Inchangée ; doit lire à travers le chiffrement du magasin |
| D-326, D-379 Effacement définitif | À étendre au dossier du projet (fichiers, états déposés) ; les copies gardées par le serveur échappent à l'application |
| D-368 Ce que le mot de passe protège | Textes d'écran à réécrire |
| D-371, D-468 (et D-30) Rappel et sauvegarde programmée | Portée à redéfinir (question 6) ; règle de la dernière copie |
| D-372, D-385 Fichiers à vérifier, pièce perdue | Un dossier injoignable n'est pas une pièce perdue |
| D-379, D-471, A-6 Verrou | Inchangés pour l'Espace de travail ; mécanique reprise pour « tenu par » |
| D-396 Mot de passe, renouvellement de clé | Renouvellement étendu aux enveloppes des projets |
| D-420 Fichiers sans propriétaire | À étendre aux dossiers de projet |
| D-427 Fiche « Déplacer » | À réécrire |
| D-443 « Huit espaces » du menu | Mot remplacé par « volets » ; rien d'autre |
| D-461, D-465 Dossiers trop larges refusés | Règle reprise pour le choix d'un dossier de projet |
| D-467 Suspens sur FDP-11 et FDP-03 | Levé par les questions 2 à 4 |

### 9.2 Demandes de l'audit (n° 149 à 161)

Toutes sont fusionnées dans `main`, sauf la n° 152.

| Demande | Reste valable (forme 1) | À reprendre |
|---|---|---|
| 149 Studio, éditeur | Tout | Rien |
| 150 Chiffrement | Tout ; règles de mot de passe réutilisées | Fichier de clé : nouvelle version pour la clé de secours ; format de chiffrement à étendre sans perdre « une clé par fichier » |
| 151 Qualité du code 1 | Tout | Rien |
| 152 Essais et fabrication (non fusionnée) | Tout ; son Espace de travail réaliste de la 0.9.0 est **nécessaire** au passage | À fusionner avant le premier lot |
| 153 Fichiers reçus | Tout | Les gardes de chemin doivent connaître les dossiers de projet |
| 154 Installation, sauvegarde | Programmation, liste des copies | Portée de la sauvegarde, règle de la dernière copie, guide du service informatique |
| 155 Durcissement | Tout ; refus des dossiers trop larges réutilisé | Plan du verrouillage (FDP-04) : y ajouter le dépôt avant verrouillage |
| 156, 161 Fiabilité | Tout (verrou, garde des saisies) | Rien ; mécanique du verrou réutilisée |
| 157 Premiers pas | Tout | Mots de l'accueil ; une étape « où ranger vos projets » |
| 158 Studio, assistant | Tout | Rien |
| 159 Données personnelles | Tout | Page RGPD : où sont les données quand un dossier de projet est sur un serveur |
| 160 Navigation | Tout | « Volets » dans les textes ; état du dossier dans la Fiche projet |

En forme 2, les demandes 150, 154, 156 et 161 seraient à refaire en grande partie (clé, sauvegarde et verrou par
dossier de projet), et toutes les fonctions de 1.5.

### 9.3 Essais et parcours d'écran

**[Vérifié]** Le dépôt compte 549 fichiers de parcours d'écran et 858 fichiers d'essais d'intégration.

- Forme 1 : les essais existants restent valables tant que le projet est « rangé dans l'Espace de travail » (état par
  défaut). S'ajoutent des essais pour chaque état d'un dossier, le déplacement et le retour, le dépôt, la reprise, la
  sauvegarde de l'ensemble. À reprendre : les parcours du dossier des documents (`documents-dossier-*`), du partage
  (`f3*`), de la sauvegarde, et les textes changés par les nouveaux mots.
- Forme 2 : presque tous passent par « créer un Espace de travail, puis un projet » ; les aides communes absorbent une
  partie du choc, mais chaque essai qui lit la base directement est à reprendre.
- Dans les deux cas : **recette sur un vrai lecteur réseau sous Windows**, jamais faite à ce jour.

---

## 10. Découpage en tranches

Forme 1, dans l'ordre. Effort relatif : S, M, L, XL. Modèle et effort selon la grille de `CLAUDE.md`. Chaque tranche
touchant aux données ou à la sécurité est relue par un sous-agent Opus distinct.

| N° | Tranche | Cas d'usage | Effort | Risques | Modèle, effort |
|---|---|---|---|---|---|
| 0 | Fusionner la demande 152 ; garder l'Espace de travail réaliste de la 0.9.0 comme jeu d'essai du passage | UC-03 | S | Aucun | Coordination |
| 1 | **Mots** : « Espace de travail », « volets », renommage de l'export (question 9) ; écran, aide, guide | — | M | Beaucoup de textes et de parcours touchés | Niveau 1 : Sonnet, effort moyen, par lots |
| 2 | **Liste des dossiers de projet** : table de plus, fiche d'identité, contrat, états (dans l'Espace de travail, joignable, injoignable, introuvable, autre projet), « Retrouver le dossier… », refus des dossiers trop larges, signalement réseau et synchronisé. Aucun fichier ne bouge encore | UC-02 | M | Le contrat et la fiche d'identité sont difficiles à changer ensuite | **Niveau 3, cas (c)** : Fable, effort moyen, pour le contrat ; Opus moyen pour le reste |
| 3 | **Fichiers du projet dans son dossier** : documents, puis pièces jointes des cartes et des réunions ; déplacement contrôlé par empreinte, retour ; « Fichiers à vérifier » distingue injoignable et perdu | UC-02, UC-27 | L | Perte de fichier au déplacement ; chemins longs de Windows ; fichier tenu par Word ; antivirus | Niveau 2 : Opus, effort élevé |
| — | **Essai réel** sur un projet et le vrai lecteur réseau (question 8) | UC-02 | S | Découvertes | Propriétaire, avec une liste de gestes écrite |
| 4 | **Clé du projet et enveloppes ; format de l'état déposé**, chiffré et signé (contrat) ; « Changer la clé du projet » | UC-03 | M à L | Format de sécurité difficile à changer ; une clé par fichier à garder | Sécurité : Opus, effort élevé |
| 5 | **Dépôt automatique** : à la fermeture, après un temps sans saisie, à la demande ; contrôle après écriture ; comparaison avant écriture, un nom par poste, trois états gardés ; « déposé le … » ; attente si injoignable ou coffre fermé ; marque « tenu par » | UC-02, UC-03 | L | Dépôt cru fait alors qu'il a échoué ; deux postes qui déposent en même temps ; lenteur à la fermeture | Niveau 2 : Opus, effort élevé |
| 6 | **Reprendre un projet depuis son dossier** (PC neuf, second poste), sur les gardes existantes ; postes de la même personne reconnus | UC-02, UC-42 | M | Deux suites divergentes, jamais fusionnées | Niveau 2 : Opus, effort moyen à élevé |
| 7 | **Sauvegarde et restauration** : projet, Espace de travail, ensemble ; règle de la dernière copie ; restauration comme copie, détachée des dossiers ; contenu identique emporté une fois | UC-03 | L | Conservation et effacement des copies | Niveau 2 : Opus, effort élevé |
| 8 | **Clé de secours** (FDP-11), en paire, avec une enveloppe dans chaque dossier de projet | UC-03 | M | Secret mal gardé par la personne ; anciennes copies encore ouvertes par l'ancienne feuille | Sécurité : Opus, effort élevé |
| 9 | **Magasin interne chiffré, contenu gardé une fois** (FDP-03, RCD-13, FSE-10) ; passage des fichiers existants | UC-27 | L à XL | Changement de structure des fichiers ; noms calculés avec la clé ; aperçu, recherche, vérification et sauvegarde à faire lire à travers le chiffrement ; copies temporaires en clair | Sécurité et structure : Opus, effort élevé |
| 10 | **Exploitation** : guide, fiches « Déplacer » et service informatique, page RGPD, recette Windows sur lecteur réseau | UC-01 à UC-03 | M | Aucun pour les données | Niveau 1 : Sonnet ; recette par le propriétaire |
| Plus tard | Portefeuille commun qui lit les états déposés ; bibliothèque commune des méthodes | UC-21, UC-42 | L à XL | Hors V1 | À choisir le moment venu |

Les tranches 4 à 9 ne commencent qu'après l'essai réel. Les tranches 8 et 9 ne dépendent pas des tranches 5 à 7 et
peuvent avancer en même temps, sur des fichiers différents.

Pour comparaison, la forme 2 ajouterait : découpe de la base et passage sans retour (XL, niveau 3 cas b) ; réécriture
des fonctions de 1.5 (XL) ; mises à niveau, clé et verrou par dossier de projet (L chacun) ; copie locale de travail
pour le réseau (L) ; reprise de la plupart des essais (XL).

---

## Limites de cette étude

- Aucun essai n'a été fait sous Windows ni sur un vrai dossier réseau ; l'étude s'appuie sur le code et la
  documentation.
- La documentation de SQLite a été lue par un index, pas à la source (3.1).
- Les efforts sont relatifs, pas des durées.
- Les recherches dans le code ont été faites en partie par des sous-agents ; les points qui portent une
  recommandation (classement des 151 tables, session unique, verrou, clés, dossier des documents, formats d'échange,
  D-61) ont été relus directement.
