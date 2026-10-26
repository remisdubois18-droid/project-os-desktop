# Cadrage CONN-L1 — premier lot de connecteurs (lecture seule)

- **Date** : 2026-10-26. **Base lue** : `claude/scr-integration`, tête `52381d61` (vérifiée après `git fetch`). Aucun code, aucun test lancé.
- **Repères** : **[D]** décision du propriétaire ; **[V]** vérifié par lecture du code (fichier:ligne) ; **[C]** lecture de la coordination ; **[P]** proposition ; **[H]** hypothèse ; **[O]** point ouvert.
- **Limite** : je n'ai exécuté aucun essai ; « existe et marche » s'appuie sur la lecture du code et des essais écrits, et sur `docs/STATUS.md` (UC-06, UC-18, UC-39), pas sur une exécution de cette session.

## En une phrase

Le moteur de lecture d'un outil par API REST **est construit et testé, mais vide** : aucun descripteur d'outil n'est livré (`src/core/connectors/descriptors/index.ts:10` = `[]`), donc **aucune connexion réseau à un outil de gestion de projet n'est utilisable aujourd'hui**. Seule la voie fichiers marche. Le premier lot utile = (1) rendre la voie fichiers *praticable pour un outil de gestion de projet réel* (profils d'export + clé du ticket pour les mises à jour), puis (2) livrer **un** premier descripteur REST, en lecture seule.

## 1. Décisions du propriétaire citées

| Id | Citation courte | Effet sur CONN-L1 |
|---|---|---|
| RC-5 [D] | « il faut aussi developper la grosse partie connecteur qui permet de discuter avec les autres applications » | Origine du chantier. |
| RC-3 [D] | « on stop pour le moment » (SD et CF) | Pas de réveil de la session CF ; sessions neuves à périmètre étroit. |
| RC-8 [D] | « tous les logiciels lié a la gestion de projet, comme les kanban, planning, grantt, etc... » | Cible = outils de gestion de projet. |
| RC-11 [D] | « je vais pas intégré un outil dans mon outil qui me concurrence ? » | Portefeuille (PPM) retiré ; les kanban/planning généralistes ne sont qu'une **passerelle de lecture ou d'import** (liste, l. 28-31). |
| RC-12 [D] | « les entreprises on déja tout d'installer de leur côté » | Messagerie, agenda, équipes retirés : aucun OAuth à construire. |
| RC-13 [D] | « je ne vois pas d'outil pour toutes les partie budget » | Famille budget ajoutée, **voie fichiers** (liste, l. 40-59). |
| RC-6, RC-9, RC-10 [D] | la communication se copie-colle | Le canal de sortie vers messagerie/équipes n'est pas un connecteur. |
| D-38 (`docs/DECISIONS.md:46`) | connecteurs (premier lot) à cadrer en premier, « cadrage puis contre-revue avant tout chantier » | Ce document ; **aucun chantier avant contre-revue**. |
| Règle de tri [C] (liste, l. 24-31) | on connecte ce qu'on ne remplace pas ; le propriétaire arbitre outil par outil | Outils non encore choisis (voir D-1). |
| Plan v1, point 5 (`PLAN_V1_RECADREE_2026-10-25.md:18`) | « 2 ou 3 outils choisis par le propriétaire, par la connexion générique », 5 à 10 % [H] | Enveloppe de coût de départ. |

## 2. Existe déjà (preuves)

| Fonction | État | Preuve |
|---|---|---|
| Tableur d'échange CSV/XLSX, deux sens, maître par champ, conflits, reprise | marche (e2e `connectors.spec.ts:137`, `:310`) ; statut catalogue « testé » | `src/core/connectors/catalog/file-spreadsheet.ts:12` ; `src/backend/modules/connectors/files.ts` (513 l.) ; `src/core/connectors/spreadsheet.ts` (1429 l.) |
| Agenda ICS sortant et entrant | marche (e2e `connectors.spec.ts:67`) | `src/core/connectors/ics.ts` ; `catalog/file-calendar.ts:19` |
| Import de projet (CSV, XLSX, MPX, XML de projet, vCard, ODB, Access) avec **correspondances de colonnes enregistrées** et annulation de lot | marche, vérifié Linux | `docs/STATUS.md:53` ; `src/core/imports/*.ts` ; contrat `imports.mappings.save/list/delete` (`src/core/contracts/api/imports.ts:176-179`) |
| Budget par fichier : export CSV d'un système financier → prévu/engagé/réalisé, second export, mises à jour, annulation | marche sur **export fabriqué** | `tests/e2e/budget-import.spec.ts:1-7` ; `docs/STATUS.md:65` (limite : aucun export d'un outil réel essayé) |
| Moteur de source REST entrante (lecture seule, `GET`, pagination, quotas, empreinte, bornes 10 Mio / 5 000 enregistrements / 50 pages) | construit, testé sur serveur simulé | `src/backend/modules/connectors/sources/rest.ts:130` (`implemented: true`) ; `tests/integration/connectors-rest.test.ts:155` (R-1 de bout en bout) |
| Descripteur REST = donnée validée (pointeurs JSON, pas de code) | construit | `src/core/connectors/descriptor.ts:1-60` |
| Règle d'usage : un genre ou une entrée non testé est refusé partout | marche | `src/backend/modules/connectors/usable.ts:1-41` ; `src/core/providers/status.ts` (R-26) |
| Coffre du poste pour le jeton, empreintes de comparaison, issues si coffre illisible (CF-Ta) | intégré | `docs/STATUS.md:86` ; registre l. 836 |
| Écran Connecteurs (formulaire, synchronisation, historique, bandeau) | marche | `src/renderer/features/connectors/` (ConnectionForm 485 l., SyncPanel 446 l.) |
| Droit d'écriture sur un projet suffit à créer une connexion | marche | `src/core/access/catalog.ts:413` (`connectors.create` = écriture, cible projet) |
| Messagerie IMAP/SMTP, CalDAV, WebDAV | intégrés sur serveurs simulés | `catalog/imap-smtp.ts`, `caldav.ts`, `webdav.ts` (statut `simulated`) |

**Ce qui est dit mais pas vrai en pratique [V]** : la liste (`CONNECTEURS_GESTION_DE_PROJET…md:11-12`) écrit « Sources réseau : REST générique (CF1a) ». Le moteur existe, mais (a) `PROVIDED_DESCRIPTORS` est vide (`descriptors/index.ts:10`) ; (b) toutes les entrées d'outils du catalogue sont `designed`, donc non activables (`catalog/jira.ts:5`, `trello.ts:5`, `github.ts`, `notion.ts`…) ; (c) le formulaire cache « Depuis un outil » tant qu'aucune entrée n'est activable (`source-choice.ts:21-25`) et un e2e **l'impose** (`tests/e2e/connectors-sources.spec.ts:11`) ; (d) un descripteur écrit par l'utilisateur demande CF-S (magasin de descripteurs), non construite. **Donc « le premier lot via le REST générique » n'est pas faisable sans écrire au moins un descripteur fourni et son profil simulé.** Les genres `carddav`, `git`, `ldap`, `feed` sont des coquilles qui refusent tout (`sources/not-tested.ts:5-13`, `sources/carddav.ts:7`).

## 3. Manque

Recherches : `git grep -n -i "openproject\|redmine\|glpi\|trello" -- src tests` (seul résultat utile : `catalog/trello.ts`, entrée `designed`), `git grep -n PROVIDED_DESCRIPTORS`, lecture de `src/core/imports/plan.ts`, `mapping.ts`, et des branches ci-dessous.

1. **Aucun profil d'export d'outil de gestion de projet** (Jira, OpenProject, Redmine, Trello, Asana…) : l'utilisateur doit faire lui-même la correspondance de colonnes ; la mécanique d'enregistrement existe, mais aucun profil n'est fourni [V : aucun résultat de recherche].
2. **Pas de clé externe pour les mises à jour** [V pour le constat, O pour l'ampleur] : le rapprochement d'un import se fait par **référence ProjectOS** (`plan.ts:133,200-208`, cible `ref`, `mapping.ts:22`) ou par **titre** (`plan.ts:215,284` ; budget : « rapprochement par titre », `budget-import.spec.ts:7`). Une clé de ticket d'un autre outil (« PROJ-12 ») n'est pas conservée pour un second export ; si le titre change, la ligne devient un doublon. Côté connecteurs, le réglage « la colonne des références vient d'un autre outil » (CF-E1c) est optionnel et non fait (fiche CF §5 point 16, l. 5164 et suiv.).
3. **Aucun descripteur d'outil livré, aucune entrée de catalogue activable pour un outil de gestion de projet** (voir §2).
4. **Aucun export d'outil réel essayé** (budget comme tickets) : toutes les preuves sont sur fichiers fabriqués ou serveurs simulés [V : `docs/STATUS.md:65,95`].
5. **Aucun mode d'emploi** pour « récupérer l'avancement d'une équipe qui travaille ailleurs » (guide utilisateur) [O : à vérifier dans `docs/guide/`, non lu ici].
6. **Droit de créer une connexion réseau** : la ligne « Importer et connecteurs » / « Régler les connexions » réservée à l'administrateur (CF-G, REV-DR-11) dépend de la grille, **mise de côté** par RC-2/RC-16 (`PLAN_V1…:30`). Aujourd'hui toute personne avec « écriture » sur le projet peut créer une connexion (`access/catalog.ts:413`). À trancher (D-3).

## 4. Branches non intégrées pertinentes

Commande : `git ls-remote --heads origin | grep -i -E "cf|conn|import|budget|rest"`, puis `git fetch` des seules branches citées, `git rev-list --count`, `git merge-base --is-ancestor`. (Les 127 branches annoncées ne sont pas toutes en local : j'en ai récupéré 6 pour lecture.)

| Branche | Apport | Commits / état |
|---|---|---|
| `claude/chantier-cf-connecteurs` | **Rien de code**. 3 commits d'avance sur la base : 2 fusions + `9c7c513` (note de pause de 7 lignes dans la fiche). Dit : CF0, CF-E1a/b, CF-E0, CF-C, CF1a, CF-V (code), CF-Ta, CF-V2 intégrées ; **aucune tranche prête** ; CF-Tb attend `sd-FUITE-PC` sur `recovery-fields.ts` ; CF-G non construite ; CF-R en attente. | `git diff --stat HEAD...` : 1 fichier, +7 |
| `claude/chantier-j-connecteurs`, `claude/chantier-h-import`, `claude/p4a-budget` | Chantiers **clos et intégrés** (J : tableur/ICS ; H : import ; P4a : correspondances enregistrées, tête `bd7be535` déjà dans la base). Rien à reprendre. | `p4a-budget` : 0 commit d'avance, fusionnée |
| `devin/m-connectors-0005`, `devin/r-imports-ton` | Historique **sans base commune** avec la base (travail Devin, arrêté le 2026-10-14 selon `docs/STATUS.md:5`). Non repris, non pertinents. | « no merge base » |
| `claude/chantier-m-fournisseurs` | Fournisseurs/assistants, pas des connecteurs d'outils ; non examinée en détail [O]. | — |

Conclusion : **rien d'utilisable pour le lot n'est caché dans une branche**. Le plan de CF (fiche de 11 169 lignes, 33 à 52 unités [H] au total, `connecteurs-familles.md:5490-5564`) est de la conception ; sa seule partie code utile ici est déjà intégrée (CF1a).

## 5. Mission proposée (1 500 caractères max par session, preuve d'exécution exigée)

Deux missions indépendantes, lancées **une à la fois**, modèle économique, **une seule relecture** chacune, pas de suite complète (suite ciblée + e2e du parcours).

**Mission S1 — « Passerelle fichiers d'un outil de gestion de projet »** *(plus petite tranche livrable de bout en bout)*. Dans l'assistant d'import, ajouter des **profils d'export** fournis (correspondance de colonnes prête pour 1 à 2 outils choisis par le propriétaire) et un **rapprochement par clé externe** : la clé du ticket de l'outil est conservée (champ de la méthode, pas de nouveau contrat si possible) et sert à mettre à jour, au second export, au lieu de dupliquer. Lecture seule vis-à-vis de l'outil ; aucun réseau. Preuve : e2e dans l'application assemblée sur un export fabriqué à partir d'un **vrai export anonymisé fourni par le propriétaire** (D-2) — premier import, second export modifié (statut changé, titre changé, ligne ajoutée), mises à jour sans doublon, annulation du lot ; résultats collés dans la fiche. Hors périmètre : écriture vers l'outil, API, OAuth, Studio.

**Mission S2 — « Premier outil par API, en lecture »**. Livrer **un** descripteur REST fourni (`descriptors/<outil>.ts`), son entrée de catalogue en état « testé sur serveur simulé », un profil de serveur simulé (`tests/helpers/simulated/rest-profiles/<outil>.ts`) et l'ouverture du choix « Depuis un outil » ; réutiliser le moteur `rest.ts` sans le modifier. Jeton dans le coffre du poste ; lecture seule (`direction: 'incoming'`). Preuve : test d'intégration R-1 de l'outil, e2e inversant `connectors-sources.spec.ts:11` (le choix apparaît, création, test de connexion, analyse, application confirmée, relance sans doublon), libellé « testé sur serveur simulé » affiché, jamais « vérifié ». Hors périmètre : écriture (CF-W), OAuth (CF5), CF-S, CF-D, CF-X, assistants IA, CF-Tb (limite écrite).

**Mission S3 (facultative) — profil « temps passés / ressources »** : mêmes profils que S1 pour un outil de temps (Clockify, Kimai, Harvest) vers les champs budget/ressources ; seulement si le propriétaire le demande (D-5).

## 6. Fichiers à attribuer et fichiers partagés à risque

**S1 — attribués (création ou modification, une session)** : `src/core/imports/plan.ts`, `src/core/imports/mapping.ts`, nouveau `src/core/imports/profiles/*.ts`, `src/backend/modules/imports/mappings.ts` (si profils rangés comme correspondances), `src/renderer/features/imports/ImportWizard.tsx`, nouveaux essais `tests/unit|integration/imports-profils*.test.ts`, `tests/e2e/imports-profils.spec.ts`, `tests/fixtures/imports/<outil>/**`, guide `docs/guide/` (chapitre import). Ligne de registre nouvelle à créer (ex. `UC06.profils-outils`).
**S1 — partagés à risque** : `src/core/contracts/api/imports.ts` (contrat : un seul responsable à la fois ; à éviter) ; zone UC06 : responsables **H (clos)** et **R (lot R6 intégré)** — aucun responsable actif, donc la nouvelle session devient l'unique responsable de la ligne ; `ImportWizard.tsx` (chercher dans le registre une tranche active qui le touche avant de lancer) ; `src/core/finance/**` (UC-18, E clos) : ne pas modifier.

**S2 — attribués** : `src/core/connectors/descriptors/<outil>.ts` (nouveau), `descriptors/index.ts` (**une ligne**), `src/core/connectors/catalog/<outil>.ts` (entrée passant à `simulated`, avec `descriptor: {id, version}`, `catalog.ts:57`), `tests/helpers/simulated/rest-profiles/<outil>.ts`, `tests/integration/connectors-<outil>.test.ts`, `tests/e2e/connectors-sources.spec.ts` (inversion voulue du R-12), `tests/unit/connectors-contract.test.ts` et `connectors-verification.test.ts` (comptes du catalogue).
**S2 — partagés à risque** : **tout est dans la zone CF** (`src/core/connectors/**`, `src/backend/modules/connectors/**`, `src/renderer/features/connectors/**`, `tests/helpers/simulated/rest-*`, registre l. 87 et CH-105). **CF est en pause (RC-3)** : il faut un **passage accordé par ORCH**, ligne de registre à l'appui, comme celui déjà donné à SCR-A1 sur `spreadsheet.ts` (fiche CF l. 5061), et un message à la fiche CF pour la reprise éventuelle ; **ne pas réveiller la session CF**. Ne pas toucher : `src/core/contracts/api/connectors.ts` (journal des contrats par COORD), `sources/rest.ts`, `usable.ts`, `src/backend/modules/sync/recovery-fields.ts` (file `sd-FUITE-PC` → CF-Tb), `src/core/access/catalog.ts` (sauf décision D-3 option B), `ProvidersPage.tsx`, `migrations-frozen.test.ts`.

## 7. Décisions requises du propriétaire

| # | Question | Options | Recommandation | Bloquant |
|---|---|---|---|---|
| D-1 | **Quels 2 ou 3 outils** votre entreprise utilise-t-elle vraiment pour la gestion de projet (kanban, planning, tickets) ? | (a) Jira / Azure DevOps / Trello / Asana (nuage) ; (b) OpenProject / Redmine / GLPI (libres, hébergés par l'entreprise) ; (c) Excel/Project seulement | **Nommer les outils réellement utilisés** ; fichiers d'abord (S1), un seul outil par API (S2) | **Oui** pour le contenu de S1 (profils) et pour S2 ; non pour le mécanisme de clé externe |
| D-2 | Pouvez-vous fournir **un export réel anonymisé** par outil (CSV/XLSX) ? | (a) oui ; (b) non, on fabrique d'après la documentation de l'outil | **(a)** : sans lui, les noms de colonnes viennent de la mémoire [N] et le lot reste « essayé sur fichier fabriqué » (limite déjà notée pour le budget) | Non (mais change le niveau de preuve) |
| D-3 | **Qui peut créer une connexion à un outil** (elle enregistre un jeton sur le PC) ? | (a) toute personne avec Modification sur le projet (règle actuelle) ; (b) administrateur seul (CF-G, dépend de la grille mise de côté) | **(a)**, cohérent avec RC-16 ; le jeton reste dans le coffre de chaque PC (à ressaisir sur un autre poste, RC-7) | Oui pour S2 seulement |
| D-4 | Le sens est-il **lecture seule** (passerelle) ? | (a) lecture seule ; (b) écriture retour vers l'outil (CF-W, coûteux) | **(a)**, conforme à la règle de tri et à D-CF-5 | Non (défaut = lecture seule) |
| D-5 | Troisième connecteur « temps passés / ressources » en S3 ? | oui / non / plus tard | **Plus tard**, après mesure du coût de S1 et S2 | Non |
| D-6 | « Testé sur serveur simulé » est-il acceptable à la livraison, la recette sur compte réel étant faite par vous plus tard ? | (a) oui (R-26 actuel) ; (b) attendre la recette | **(a)** : le libellé reste honnête, « vérifié » jamais affirmé | Non |

`peut_demarrer_sans_decision` : **non pour S2** (D-1, D-3) ; **partiellement pour S1** (le mécanisme de clé externe et un profil « tickets générique » peuvent partir sans D-1, mais les profils d'outil attendent D-1 et idéalement D-2).

## 8. Dépendances, estimation, risques

**Dépendances** : S1 ne dépend d'aucun chantier actif. S2 dépend (i) d'un passage ORCH dans la zone CF ; (ii) de D-1 et D-3 ; (iii) de la lecture des pages primaires de l'API de l'outil choisi (la note CF-C a été écrite **sans ouvrir une seule page primaire**, `CONNECTEURS_PRIORITES.md:12-21`) ; (iv) de CF-Ta, intégrée ; **CF-Tb** (sortie « Réinitialiser la comparaison ») reste en attente de `sd-FUITE-PC` : proposition [P] de la livrer comme **limite écrite** pour le lot 1 (cas rare : coffre illisible), à confirmer par la contre-revue. Dépendance d'ordre : S2 après S1 (le même outil peut servir aux deux voies, la voie fichiers étant le repli).

**Estimation [H]** — hypothèses de cadrage, non mesurées ; 1 % du quota hebdomadaire ≈ 20 à 25 $ selon le plan v1 (`PLAN_V1…:6`), modèle Sonnet, effort moyen :

| Mission | Lignes [H] | Heures d'agent [H] | Quota [H] |
|---|---|---|---|
| S1 profils + clé externe + e2e + guide | 400 à 700 (dont essais et fixtures ~60 %) | 2 à 3 h | 1,5 à 3 % |
| S2 un descripteur + catalogue + profil simulé + e2e | 300 à 600 | 2,5 à 4 h (lecture de l'API et de `rest.ts` comprise) | 2 à 4 % |
| S3 (facultative) | 150 à 300 | 1 à 1,5 h | 0,5 à 1 % |
| Contre-revue du cadrage (D-38) + une relecture par mission | — | 1 à 1,5 h | 1 à 2 % |
| **Total lot** (S1 + S2 + relectures) | | **~6 à 9 h** | **≈ 5 à 9 %** de la semaine [H] |

Cohérent avec le plan v1 (5 à 10 %). Le plan complet de CF coûte 40 à 80 % [H] (`RECADRAGE…:39`) : ce lot en prend un dixième en n'en gardant que la partie déjà construite. **Plus petite tranche livrable de bout en bout : S1 réduite à un seul outil** (~1,5 à 2,5 h, **≈ 1 à 2 %** [H]) — un chef de projet importe l'export de son outil, voit les tickets dans ProjectOS, ré-importe un second export sans doublon, annule si besoin.

**Risques** : (1) les noms de colonnes d'export viennent de la mémoire tant que D-2 est « non » [N] ; (2) la clé externe peut exiger un champ absent des méthodes fournies ou, au pire, un attribut nouveau (migration, contrat partagé) → si la session S1 le constate, elle **s'arrête et remonte** plutôt que de toucher le contrat ; (3) l'inversion de l'e2e R-12 est voulue mais touche un test d'un responsable en pause ; (4) l'API de l'outil et ses conditions (licence, jeton, quotas) peuvent changer le choix ; (5) deux PC : le jeton n'est pas répliqué, jamais essayé sur deux vrais PC (`RECADRAGE…:36-37`) ; (6) « lecture seule » : un chef de projet peut croire que la modification dans ProjectOS repart vers l'outil → le texte d'écran doit le dire.

## 9. Ce qui NE doit PAS être fait

- Réveiller la session CF (RC-3), ou lancer une tranche de sa fiche (CF-W, CF-S, CF-D, CF-X, CF-IA, CF5/CF6, CF8, CF-RC, CF-G).
- Aucune connexion interactive (OAuth), aucun connecteur Microsoft 365, Google, Outlook, Teams, Planner, Slack (RC-12) ; **ne pas supprimer** pour autant le code de messagerie/CalDAV déjà intégré (« rien n'est supprimé »).
- Aucun connecteur vers un outil de portefeuille (Planview, Clarity, ServiceNow SPM, Project Online) (RC-11).
- Pas d'écriture vers un outil externe, pas de synchronisation à deux sens, dans ce lot (D-4).
- Pas de cohabitation durable avec un kanban/Gantt généraliste : passerelle de lecture ou d'import seulement (liste, l. 29-31).
- Pas de grille des droits ni de rôle nouveau (RC-2/RC-16) ; pas de CF-G.
- Aucune règle propre à Exempleville dans le noyau ; `Expression_Besoin` n'est pas réintroduit (CLAUDE.md).
- Ne pas dire « vérifié » : aucun compte réel n'a été essayé ; le libellé reste « testé sur serveur simulé » (R-26).
- Ne pas modifier `src/core/contracts/api/connectors.ts`, `sources/rest.ts`, `usable.ts`, `recovery-fields.ts` ; ne pas lancer deux missions de la même zone en parallèle.
- Ne pas déclarer « terminé » sans exécution sur l'application assemblée (e2e) ; pas de suite complète à chaque tranche ; une seule relecture.

## 10. Auto-critique (tentative de réfutation, corrigée avant envoi)

- **Fidélité aux RC** : la consigne demande « voie fichiers d'abord, 2 ou 3 connecteurs au plus ». Je propose **S1 (fichiers) puis S2 (un outil API)**, S3 facultative : 2 connecteurs fermes, un 3ᵉ conditionnel. Je n'ai pas fait de la famille « budget » un chantier séparé : elle est déjà couverte par P4a (e2e `budget-import.spec.ts`), conformément à « voie fichiers » (liste, l. 56-59) ; sa seule faiblesse (rapprochement par titre, aucun export réel) est traitée par la clé externe de S1.
- **« Manque » réellement absent ?** Réfutation tentée par recherche textuelle dans le code et lecture des 6 branches ; la seule zone non lue en entier est `docs/guide/` (manque n°5 marqué [O]) et `claude/chantier-m-fournisseurs`. L'affirmation « clé externe absente » repose sur la lecture de `plan.ts` (rapprochement par `ref` ou titre) ; je n'ai **pas** vérifié si une méthode fournie porte déjà un champ « clé externe » utilisable : c'est le premier contrôle de S1 (risque 2).
- **Chiffres** : toutes les heures, lignes et pourcentages sont des **hypothèses [H]** calées sur les tailles réelles de fichiers (`rest.ts` 134 l., `descriptor.ts` 352 l., `catalog.ts` 147 l.) et sur la table de la fiche CF (CF1b : 0,6 à 0,9 unité ; unité = lot CalDAV de 272 l.) ; aucune n'est mesurée.
- **Fichiers complets ?** La liste de S1 est la moins sûre (le wizard et ses essais peuvent toucher d'autres fichiers) : la mission doit commencer par `git grep` des fichiers touchés et inscrire la ligne de registre avant toute écriture (CTRL-5).
- **Ce que je n'ai pas pu vérifier** : aucun essai exécuté ; aucun export réel ; aucune API d'outil consultée ; l'état exact du responsable de `ImportWizard.tsx` dans le registre actuel.
