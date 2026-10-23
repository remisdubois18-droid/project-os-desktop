# Chantier STU — Studio et méthodes complètes

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-stu-studio-methodes`,
session lancée par `session_01DicSTsgHcvBZyier39WbgU`). C'est l'état de reprise si la session s'arrête.

**UC** : UC-04 (méthodes fournies), UC-07, UC-09, UC-12, UC-13, UC-14 (Studio, jalons, simulation, partage, migration) ;
UC-17, UC-18, UC-23, UC-32 seulement par le contenu des méthodes fournies (blocs de modules d'exemple).

Statut de ce document : **fiche de conception, version 1 (2026-10-23)**, avant relecture hostile. Aucune ligne de code
modifiée. Légende : **[D]** décision confirmée du propriétaire ; **[V]** vérifié dans le code ou par commande ce jour ;
**[H]** hypothèse ; **[P]** proposition de la session ; **[O]** point ouvert.

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantiers (b) 4 et 6 du plan.

| Id | Décision (mot pour mot ou résumé fidèle) | Source |
|---|---|---|
| REV-PI-4 [D] | « il me faut des méthodes complète de gestion de projet itil, prince, agile, scrum ... il faut qu'elle soit complète afin d'avoir les méthodes les plus réputé et utilisé pour être opérationnel tout de suite » ; lecture de la coordination : méthodes **inspirées**, vocabulaire générique, licences et noms à valider, exemples modifiables, jamais règles du noyau (D-03, D-09) | `DECISIONS.md`, Pilotage |
| REV-ST-1 [D] | Un projet peut changer de méthode « vers une copie de sa méthode » | `DECISIONS.md`, Studio |
| REV-ST-2 [D] | Droits du Studio réglables dans la grille ; par défaut Voir pour tous, Modifier (brouillons, packs) pour le Responsable de projet, publier, déprécier et importer pour l'Administrateur | idem |
| REV-ST-3 [D] | Bloc a à g acté : (a) livrables, prérequis des jalons, dérogation et clôture réglables au Studio, guide corrigé ; (b) boutons absents sans droit ; (c) import de pack = ligne « Méthodes » ; (d) méthodes importées et packs partagés en équipe ; (e) publication connectée, brouillon jamais écrasé sans prévenir ; (f) rôles de projet = information ; (g) export « sans mon nom » | idem |
| REV-DR-8 [D] | « Pour modifier, il faut voir », partout | Droits |
| REV-PI-3 [D] | Champ personne = liste des comptes + saisie libre | Pilotage (chantier **PIL**, pas STU) |
| REV-RE-5 (c) [D] | Un seul type de réunion fourni, 3 exemples au Studio | Réunions |

## 1. État réel vérifié (2026-10-23, tête `976bcdce`)

### 1.1 Méthodes fournies

- [V] Trois méthodes fournies : `builtin.simple` 1.3.0 (et versions figées 1.0.0 à 1.2.0), `builtin.phases` 1.0.0,
  `builtin.blank` 1.0.0 (`src/core/methods/builtin/index.ts`). Empreintes épinglées par `tests/unit/builtin-frozen.test.ts` ;
  numéros `simple` 1.4.0–1.5.0 et `phases` 1.1.0–1.2.0 **réservés** (versions retirées avant diffusion).
- [V] Aucune n'a de type Document, de risque, de ligne budgétaire, de charge, ni de bloc `modules.*` : les exemples
  existent à part et s'appliquent seulement sur demande (`src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`,
  `src/core/documents/recommended.ts`, `src/core/meetings/examples.ts` — trois types de réunion d'exemple).
- [V] `builtin.phases` 1.0.0 montre que le contrat sait déjà porter tout ce que REV-PI-4 demande : phases, livrables
  attendus (`deliverableTypes`), jalons à prérequis (`PhaseCheckSchema` : `all_items`, `min_items`, `project`), dérogation,
  clôture, demandes de changement, rôles de projet, vues liste/Kanban/planning/calendrier, tableau de bord composé.
- [V] Installation : `MethodService.installBuiltins` ajoute à chaque espace les versions absentes, jamais remplacées
  (`src/backend/modules/core/methods.ts:113-136`). Une nouvelle méthode fournie apparaît donc dans les espaces existants
  au prochain démarrage, sans toucher aux projets.
- [V] Décisions antérieures en tension : **R-06** (aucun seuil imposé ; à l'époque les exemples ont été **retirés** des
  méthodes fournies) et **R-07** (aucun cycle documentaire imposé) ; ligne de registre `ERGO.echelles-seuils` :
  `docs/ergonomie/ECHELLES.md` « validée par le propriétaire avant toute nouvelle version des méthodes fournies ».
  Lecture [P] : REV-PI-4 est postérieure et explicite ; une méthode fournie n'est pas imposée (choisie à la création,
  copiable, modifiable) ; les valeurs y sont marquées « exemple, modifiable ». Confirmation demandée (question Q-STU-3).

### 1.2 Studio

| Constat | Source [V] |
|---|---|
| Prérequis des jalons, `deliverableTypes`, `exit.derogable`, `closure` non éditables ; bandeau « ces prérequis ne se modifient pas encore ici » ; seuls libellé, description, durée indicative, rôles pilote/décideur | `src/renderer/features/studio/ViewsPhasesEditor.tsx:266-269` |
| La consultation ne montre ni livrables ni prérequis | `src/renderer/features/studio/MethodViewer.tsx:204-219` |
| La validation contrôle déjà les prérequis (types et champs connus) | `src/core/domain/method-validation.ts:226-250` |
| La simulation ne contrôle aucun prérequis de jalon (seulement les rôles de projet), alors que UC-12 exige « prérequis impossibles » | `src/core/studio/simulation.ts:336-347` |
| Migration limitée à la même clé ; `project_migrations` ne garde que `from_version`/`to_version` (pas la clé) ; `UPDATE projects SET method_version` seulement | `src/backend/modules/core/project-migration.ts:43, 132, 159` ; contrat `src/core/contracts/api/core.ts` (`projects.migrationPlan`, `projects.migrate`) |
| La filiation d'une copie n'est pas stockée : seulement dans l'événement `draft_created` (`data.from`) du journal | `methods.ts` `createDraft` |
| Le calcul d'impact (`planMethodMigration`) compare deux définitions quelconques par clés de types et d'états : réutilisable entre clés | `src/core/domain/migration.ts` |
| Modèles de documents associés à une **clé** de méthode (`document_templates.method_key`) : après un changement de clé, les modèles de l'ancienne ne suivent pas | `src/backend/modules/documents/migrations.ts:15-24` (zone SD) |
| `methods.updateDraft` sans révision : le dernier enregistré remplace l'autre | `core.ts:93`, `methods.ts:258-284` |
| Boutons du Studio non conditionnés aux droits (catalogue : « Importer un pack… », « Nouvelle méthode » ; ligne : Copier, Nouvelle version, Exporter, Modifier, Supprimer ; fiche : Déprécier…) | `StudioPage.tsx:55-64, 217-223, 258-281` |
| Aide existante pour cacher un bouton selon les droits du compte | `src/renderer/components/permissions.ts`, `src/renderer/shell/menu/rights.ts` |
| Export « sans mon nom » : le contrat et le service l'acceptent déjà (`anonymous`), l'écran ne le propose pas | `src/core/contracts/api/studio.ts:28`, `src/backend/modules/studio/packs.ts:45`, `PackDialogs.tsx:33` |
| Rôles de projet = information : `deciderRole`/`ownerRole` ne servent qu'à l'affichage | `src/core/contracts/method.ts` (commentaires), `src/backend/modules/core/phases.ts:166-167, 338` |
| Capacités actuelles du Studio : `methods.*` (création/modification de brouillons = écriture ; publier, déprécier, remettre, importer = administration), `studio.exportPack`/`readPack` (lecture), `studio.importPack` (administration), `packs.*` | `src/core/access/catalog.ts:142-151, 222-234` |
| Méthode importée et packs d'éléments non répliqués en équipe (chemin local non capturé, module `packs` sans `replication`) | domaine-B annexe ; `src/backend/api/dispatcher.ts:66-77`, `src/backend/modules/packs/index.ts` |
| Publication connectée (D-SD-12/15, modèles de documents) : **conçue par SD, non construite** (`git grep D-SD-12` vide dans `src/` de l'assemblage et de la branche SD) | commande du 2026-10-23 |

### 1.3 Branches non intégrées (P-8, `git fetch --all --prune` du 2026-10-23)

- [V] Aucune des branches de domaine (AP, CF, SD, SEC, UC08) ne modifie un fichier du Studio, des méthodes, des packs
  ou de la migration (`git diff --name-only $(git merge-base …)` filtré).
- [V] Conçu ailleurs, non construit : tranche **T7 « packs »** (`packs.record`, réplication des packs) de la fiche SD
  (`origin/claude/chantier-sd-documents`) ; tranche **T11 « proposition de brouillon de méthode »** de la fiche AP. STU
  ne les refait pas (§4, tranche stu-T6 et demandes).
- [V] La grille des droits (REV-DR-3) n'existe pas encore dans le code (`src/core/access/presets.ts` : cinq modèles) ;
  son contrat est fixé par la coordination avec UC08. **STU ne la construit pas** ; il fournit seulement la proposition
  de ligne « Méthodes » (§5, demande STU-4).

## 2. Licences et noms (préalable de REV-PI-4)

Faits relevés le 2026-10-23 (recherche web, à confirmer par l'avis juridique) :

| Référentiel | Titulaire et statut relevé | Conséquence pour la conception [P] |
|---|---|---|
| ITIL®, PRINCE2® | Marques enregistrées du groupe PeopleCert ; usage des marques et du contenu réservé aux titulaires d'une licence (programme payant « Third Party Product Licensing », redevances) ; manuels protégés par le droit d'auteur | Aucun texte des manuels ; vocabulaire générique ; **aucun nom de marque dans le nom ni la clé d'une méthode** tant que l'avis n'est pas rendu |
| PMBOK® Guide, PMI® | Marques enregistrées du Project Management Institute ; ses règles interdisent d'intégrer ses marques au nom d'un produit | Idem ; groupes de processus décrits par des termes usuels (initialisation, planification, exécution, maîtrise, clôture), aussi présents dans des normes générales (ISO 21502) |
| Scrum | Guide Scrum 2020 sous licence **CC BY-SA 4.0** (réutilisation permise avec attribution, et le texte dérivé reste sous la même licence) | Ne reprendre **aucune phrase** du guide (sinon partage à l'identique d'un texte dans un produit propriétaire, à faire juger) ; les termes (sprint, carnet de produit, revue, rétrospective) sont d'usage courant |
| Kanban, cycle en V, agile | Termes génériques ; « Kanban Method » et certaines formations sont des marques de tiers [H, à vérifier par l'avis] | Noms génériques |

Proposition de rangée n° 19 pour `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (fichier de la coordination ; texte prêt,
demande STU-1) :

> | 19 | Noms des méthodes fournies inspirées de référentiels connus (REV-PI-4) | Le logiciel fournit des méthodes **inspirées** de pratiques connues, écrites avec un vocabulaire générique, sans aucun texte des manuels officiels. (1) Peut-on écrire dans la description d'une méthode une mention de référence, par exemple « inspirée des pratiques de PRINCE2® ; PRINCE2® est une marque déposée de PeopleCert ; méthode non affiliée ni approuvée », de même pour ITIL® (PeopleCert) et PMBOK® (PMI), au titre de l'usage d'une marque pour désigner l'objet du produit (droit des marques de l'UE, règlement 2017/1001, art. 14 ; CPI, art. L. 713-6), dans un logiciel vendu ou distribué gratuitement (D-29) ? Ou faut-il une licence du titulaire (programme payant de PeopleCert) ? (2) Le nom affiché et la clé technique d'une méthode peuvent-ils contenir ces noms ? (3) Les termes « Scrum », « sprint », « carnet de produit », « Kanban », « cycle en V » sont-ils libres ? Le Guide Scrum est sous CC BY-SA 4.0 : si aucune phrase n'en est reprise, aucune obligation n'en découle-t-elle ? (4) Les méthodes, exportables par les utilisateurs (D-29), peuvent-elles circuler avec ces mentions ? |

Conséquence : la construction **n'attend pas** l'avis, parce que tout est construit sous des noms génériques ; seule la
mention de référence (texte de description) attend l'avis et s'ajoute par une nouvelle version de chaque méthode
(changement de description = nouvelle version, empreinte épinglée). Choix d'affichage soumis au propriétaire (Q-STU-1).

## 3. Proposition de contenu : les méthodes complètes (REV-PI-4)

### 3.1 Liste proposée [P] (Q-STU-2)

| Clé proposée | Nom affiché (générique) | Inspirée de | Idée |
|---|---|---|---|
| `builtin.etapes` | Gestion par étapes contrôlées | PRINCE2 | Justification continue, étapes avec décision de poursuivre, gestion par exception (tolérances d'exemple), registres (risques, problèmes, enseignements), comité de pilotage |
| `builtin.services` | Gestion des services et des changements | ITIL | Projet de mise en service d'un service informatique : demandes, incidents, problèmes, changements avec évaluation et autorisation, mises en production, niveaux de service, amélioration continue |
| `builtin.scrum` | Scrum (itérations courtes) | Scrum | Carnet de produit, sprints, tâches, incréments, obstacles ; réunions planification, point quotidien, revue, rétrospective |
| `builtin.agile` | Agile itératif | pratiques agiles | Vision, versions (releases), histoires utilisateur, itérations, démonstrations ; plus léger que Scrum |
| `builtin.kanban` | Kanban (flux continu) | Kanban | Flux à colonnes, classes de service, durée de traversée calculée, revue du flux |
| `builtin.cycle_v` | Cycle en V | cycle en V | Exigences, conceptions, réalisation, tests unitaires, intégration, validation, mise en service ; exigences reliées aux cas de test |
| `builtin.management` | Management de projet en cinq temps | PMBOK, ISO 21502 | Initialisation, planification, exécution, maîtrise, clôture ; parties prenantes, lots de travaux, changements, enseignements |
| `builtin.hybride` | Hybride : jalons et itérations | pratiques mixtes | Cadrage et clôture par jalons, réalisation en itérations (fréquent dans le secteur public) |

Pas de nom Exempleville, pas de livrable « Expression de besoin » autonome (consigne CLAUDE.md) ; l'exigence du cycle en V est
un type d'élément « Exigence », pas un livrable documentaire.

### 3.2 Socle commun de chaque méthode (critère de complétude, vérifié par essai)

Chaque méthode complète contient au moins :

1. **Actions** : type de trait `action`, champ personne responsable (`roles.assignee`), début et échéance, priorité,
   charge (jours), état « Bloquée » signalé ; contrôle « échéance ≥ début ».
2. **Décisions** : type de trait `decision`, workflow d'instruction (décideur et date exigés pour « Prise »).
3. **Réunions** : type de trait `meeting` + bloc `modules.meetings` avec les types de réunion propres à la méthode
   (exemple Scrum : planification, point quotidien, revue, rétrospective), sections de compte rendu et ordre du jour.
4. **Documents** : type de trait `document` avec un champ liste « Nature du document » (exemples propres à la méthode :
   charte de projet, plan de management, rapport d'étape, plan de tests, procès-verbal de recette, rapport de clôture…) ;
   cycle documentaire d'exemple. Les **modèles de fichiers** (Word, etc.) ne sont pas dans la méthode : bibliothèque
   du module Documents (zone SD) ; voir [O] O-STU-3.
5. **Risques** : type de trait `risk` + bloc `modules.risks` (échelles et seuils d'exemple de `ECHELLES.md`).
6. **Budget** : champ « Enveloppe budgétaire » du projet, type de trait `cost`, cycle d'achat + bloc `modules.finance`
   (alerte d'exemple, unité).
7. **Charge** : bloc `workload` sur le type action (jours par semaine).
8. **Phases et jalons** : au moins deux phases (ou une phase « Réalisation » encadrée pour Kanban [P]), chacune avec
   livrables attendus et jalon à prérequis contrôlés, dérogation permise ; jalon de clôture.
9. **Vues** : liste par type, Kanban des actions, planning, calendrier ; tableau de bord composé.
10. **Rôles de projet** (information) : par exemple « Responsable du produit », « Facilitateur » pour Scrum ;
    « Comité de pilotage », « Chef de projet » pour les étapes contrôlées.
11. **Marquage « exemple, modifiable »** : description de la méthode, de chaque type portant une valeur d'exemple et
    de chaque bloc de module ; phrase type : « Valeurs d'exemple, modifiables dans Méthodes ; aucune n'est une règle de
    votre organisation. »

Limites connues du contrat, sans changement de STU [V] : pas de limite d'en-cours par colonne (Kanban : signalée par
une colonne et un contrôle d'alerte par élément seulement ; écart à ouvrir, [O] O-STU-4) ; pas de calcul entre éléments
(vélocité, total des charges) ; pas de date du jour dans les formules (durée de traversée = fin − début saisies) ;
le sprint est un type d'élément (pas une notion du noyau).

### 3.3 Éléments de départ (proposition, hors contrat actuel) [P]

« Opérationnel tout de suite » serait mieux tenu si la méthode proposait, à la création d'un projet, quelques éléments
de départ décochables (par exemple « Rédiger la charte de projet », « Réunion de lancement »). Le contrat
`MethodDefinition` ne le permet pas aujourd'hui ; il faudrait un champ additif (`starterItems`) et une étape dans
l'assistant de création (zone PIL ou coordination). Soumis au propriétaire (Q-STU-4) ; sans accord, rien n'est fait.

## 4. Tranches proposées

Estimations en heures de travail de session et en cycles (R-52) ; ordre recommandé : stu-T1, stu-T2, stu-T3a, puis
stu-T4 et stu-T5 selon la file de `src/backend/modules/core/**` (partagée avec UC08), stu-T3b.

### stu-T1 — Jalons au Studio (REV-ST-3 a, f ; UC-09, UC-12)

- Éditeur des livrables attendus d'une phase (types cochés), des prérequis d'un jalon (« tous les éléments… », « au
  moins N éléments… », « fiche du projet… », portée phase ou projet, condition par le constructeur de conditions
  existant `condition-builder.ts`), de la dérogation permise et du jalon de clôture ; plus de bandeau « ne se modifient
  pas encore ici ».
- Consultation (`MethodViewer`) : livrables, prérequis, dérogation, clôture affichés.
- Simulation : règle nouvelle « prérequis impossible » (type cité sans état de la catégorie exigée, `min` supérieur à ce
  qu'une phase peut porter, condition jamais satisfaisable, type sans phase où le produire) et « type de livrable sans
  vue ».
- Rôles de projet : phrase à l'écran « information, ne donne aucun droit » (REV-ST-3 f) ; essai qui prouve qu'un
  décideur nommé sans le droit ne valide pas un jalon.
- Guide : `docs/guide/05-phases-jalons.md` corrigé.
- Fichiers : `src/core/studio/milestone-editing.ts` (nouveau), `src/core/studio/simulation.ts`,
  `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/renderer/features/studio/MilestoneEditor.tsx` (nouveau),
  `MethodViewer.tsx`, `labels.ts`, `studio.css` ; essais `tests/unit/stu-milestones.test.ts`,
  `tests/unit/studio-simulation.test.ts` (cas ajoutés), `tests/e2e/stu-jalons.spec.ts` ; `docs/guide/05-phases-jalons.md`.
- Aucun changement de contrat (le schéma existe).
- Essais capables d'échouer : une méthode faite **de zéro** au Studio, avec « au moins 1 livrable validé » pour sortir du
  Cadrage, refuse la décision de jalon sur un projet réel tant que le livrable n'est pas validé, puis l'accepte ; même
  parcours par dérogation motivée ; la simulation signale un prérequis sur un type sans état « terminé » ; essai rouge
  vérifié avant correctif (prérequis écrits au Studio absents de la définition enregistrée).
- Estimation : 4 à 6 h ; 1 cycle.

### stu-T2 — Boutons selon les droits et export sans mon nom (REV-ST-3 b, g ; UC-13)

- Studio : chaque bouton n'apparaît que si le compte a la capacité (`methods.createDraft`, `methods.updateDraft`,
  `methods.deleteDraft`, `methods.publish`, `methods.deprecate`, `methods.reinstate`, `studio.importPack`,
  `studio.exportPack`, `packs.*`) via `src/renderer/components/permissions.ts` ; espace individuel : rien ne change.
  Le jour où la grille arrive, la correspondance ligne « Méthodes » → capacités est faite par le contrat de la grille,
  sans retoucher l'écran.
- Export : case « Exporter sans mon nom » (`anonymous`, déjà dans le contrat).
- Fichiers : `StudioPage.tsx`, `PackDialogs.tsx`, `DraftEditor.tsx` (bouton Publier), essais
  `tests/e2e/stu-boutons.spec.ts` (espace d'équipe, comptes Observateur et Administrateur), `tests/integration/stu-export.test.ts`
  (fichier exporté sans auteur ; refus inchangé côté service).
- Essais capables d'échouer : Olga (Observatrice) ne voit ni « Nouvelle méthode » ni « Importer un pack… » mais voit
  « Exporter » ; Marc voit tout ; l'auteur est vide dans le fichier exporté coché « sans mon nom ».
- Estimation : 2 à 3 h ; 1 cycle.

### stu-T3a / stu-T3b — Méthodes complètes (REV-PI-4 ; UC-04)

- stu-T3a : quatre méthodes (`etapes`, `scrum`, `kanban`, `cycle_v`) ; stu-T3b : les quatre autres (`services`,
  `agile`, `management`, `hybride`), ou la liste retenue par le propriétaire.
- Un fichier figé par méthode et version (`src/core/methods/builtin/<nom>-1.0.0.ts`, littéral autonome, aucune
  dépendance vers `recommended.ts` pour que l'empreinte ne bouge pas si l'exemple change), alias courant
  `<nom>.ts`, entrée dans `index.ts`, empreinte épinglée dans `tests/unit/builtin-frozen.test.ts`.
- Document de présentation (pour l'utilisateur et le guide) : `docs/guide/` (une page « Méthodes fournies », demande
  STU-6 pour `docs/guide/**`).
- Essais capables d'échouer :
  - `tests/unit/stu-methodes-completes.test.ts` : pour chaque méthode, critère de complétude §3.2 point par point
    (types porteurs des traits `action`, `decision`, `meeting`, `document`, `risk`, `cost` ; blocs `meetings`, `risks`,
    `finance` avec `workload` ; ≥ 2 phases avec jalon à prérequis ; clôture ; vues ; mention « exemple ») ; aucun
    nom de marque (ITIL, PRINCE2, PMBOK, PMI, PeopleCert, AXELOS) dans les noms et clés tant que l'avis manque ;
    aucune trace Exempleville ni « Expression de besoin » ; `validateMethodDefinition` sans erreur ; simulation sans
    constat de gravité « erreur ».
  - `tests/integration/stu-methodes-completes.test.ts` : installation dans un espace neuf **et** dans un espace qui a déjà
    les trois méthodes (aucune version existante modifiée) ; `moduleBlockIssues` vide avec les modules réels ; projet
    créé avec chaque méthode, une action avec charge, un risque coté, une ligne budgétaire, une réunion d'un type de la
    méthode, un document, une décision de jalon refusée puis acceptée.
  - `tests/e2e/stu-methodes.spec.ts` : création d'un projet « Scrum » et « Cycle en V » à l'écran, onglets Risques,
    Budget, Réunions, Phases présents et alimentés, redémarrage réel, données conservées.
  - Contrôle du témoin : retirer le bloc `risks` d'une méthode doit faire échouer l'essai de complétude.
- Estimation : 3 h par méthode (contenu, essais, relecture du contenu) : stu-T3a 12 à 14 h, stu-T3b 12 à 14 h ;
  2 cycles chacun (une relecture du contenu métier comprise).

### stu-T4 — Changer de méthode vers une copie (REV-ST-1 ; UC-14)

- Filiation stockée : colonne `derived_from_key` (et version) de `method_versions` par une **nouvelle migration** de
  `core` ; remplie à la copie ; rattrapage des copies existantes depuis l'événement `draft_created` du journal ;
  répliquée comme le reste de `method_versions`.
- Contrat (coordination) : `projects.migrationPlan` et `projects.migrate` reçoivent un `toKey` facultatif ; cible
  permise = même clé, ou méthode dont la filiation remonte (directement ou par copies successives) à la méthode du
  projet [P] ; refus clair sinon.
- `project_migrations` : colonnes `from_key`, `to_key` (nouvelle migration) ; l'annulation remet la clé.
- Modèles de documents liés à l'ancienne clé : listés « à revoir » dans l'écran d'examen par `documents.checkMethodVersion`
  (API de SD, réutilisée, aucune modification de `documents/**`) [H : l'API accepte une autre clé ; à vérifier].
- Droit : migrer exige de voir tout le projet (REV-DR-8, proposition du domaine B §6.4) : contrôle par la grille ; d'ici
  là, refus si le compte a une lecture partielle du projet.
- Fichiers : `src/backend/modules/core/{methods,project-migration,migrations}.ts` (file partagée avec UC08),
  `src/core/contracts/api/core.ts` et `src/core/contracts/entities.ts` (coordination), `MigrationPanel.tsx`,
  `tests/unit/migrations-frozen.test.ts` (une entrée), essais `tests/integration/stu-migration-copie.test.ts`,
  `tests/e2e/stu-migration-copie.spec.ts`.
- Essais capables d'échouer : Travaux (Méthode simple) passe à « Méthode Structure » copiée, états à faire correspondre,
  valeurs perdues confirmées, annulation qui rend la clé d'origine ; refus vers une méthode sans filiation ; refus
  après modification ; réplication de la filiation entre deux points simulés.
- Estimation : 7 à 10 h ; 2 cycles.

### stu-T5 — Brouillon jamais écrasé, publication connectée (REV-ST-3 e ; UC-13)

- `methods.updateDraft` reçoit l'empreinte de départ (`baseChecksum`, contrat) ; si le brouillon a changé entre-temps,
  refus `CONFLICT` avec la version actuelle ; l'écran propose « garder la mienne », « prendre la sienne », « copier la
  mienne dans un nouveau brouillon ».
- En équipe, `methods.publish` exige d'être connecté au point commun, par le même mécanisme que la publication des
  modèles de documents (D-SD-12/15) **une fois SD l'a construit** (réutilisation, pas de second mécanisme).
- Fichiers : `methods.ts` (file `core/**`), contrat `core.ts`, `DraftEditor.tsx`, essais
  `tests/integration/stu-brouillon-conflit.test.ts` (deux points simulés), `tests/e2e/stu-brouillon-conflit.spec.ts`.
- Estimation : 4 à 5 h ; 1 cycle ; la partie « publication connectée » attend SD.

### stu-T6 — Partage en équipe des méthodes importées et des packs (REV-ST-3 d)

- Proposition : **pas de construction par STU**. La réplication des packs est la tranche T7 de SD (`packs.record`) et
  la capture des écritures passe par `sync/**` (SD). STU demande (STU-5) que T7 couvre aussi `methods.importDefinition`
  et `studio.importPack` (capture du contenu de la définition, pas du chemin local) et fournit les essais Studio
  à deux points simulés après la livraison de SD.

### Droits du Studio (REV-ST-2, REV-ST-3 c)

Pas de tranche de code : proposition de ligne « Méthodes » à la coordination (demande STU-4), puis adaptation de
stu-T2 à la grille quand son contrat est intégré.

## 5. Fichiers attribués (proposition à inscrire par la coordination)

Zone exclusive demandée :

- `docs/chantiers/STU-studio-methodes.md`
- `src/core/studio/**`
- `src/renderer/features/studio/**`
- `src/backend/modules/studio/**`
- `src/core/methods/builtin/**` (nouveaux fichiers et `index.ts` ; les fichiers figés existants ne sont jamais modifiés)
- `tests/unit/stu-*.test.ts`, `tests/integration/stu-*.test.ts`, `tests/e2e/stu-*.spec.ts`
- essais existants du Studio, pour les cas ajoutés : `tests/unit/studio-*.test.ts`, `tests/integration/studio.test.ts`,
  `tests/e2e/studio*.spec.ts`, `tests/e2e/phases.spec.ts`

Fichiers partagés, une tranche à la fois, selon la table d'ordre de passage du registre :

- `tests/unit/builtin-frozen.test.ts` (lignes d'empreinte des nouvelles méthodes ; coordination)
- `src/backend/modules/core/{methods,project-migration,migrations}.ts` (file `core/**` avec UC08 ; stu-T4, stu-T5)
- `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts` (coordination, journal des contrats ; stu-T4, stu-T5)
- `src/renderer/features/projects/MigrationPanel.tsx` (coordination ou PIL selon le registre ; stu-T4)
- `tests/unit/migrations-frozen.test.ts` (une entrée ; stu-T4)
- `docs/guide/03-methodes-studio.md`, `docs/guide/05-phases-jalons.md`, page nouvelle des méthodes fournies (`docs/guide/**`, file UC08)

Hors zone (réutilisation seulement) : `src/core/access/**` (grille : coordination et UC08), `src/backend/modules/documents/**`
et `sync/**` (SD), `src/backend/modules/packs/**` (coordination ; réplication par SD T7), `src/core/contracts/method.ts`
(coordination ; aucun changement demandé hors Q-STU-4).

## 6. Demandes au coordinateur

| Id | Statut | Objet | Bloque |
|---|---|---|---|
| STU-1 | en attente d'une réponse | Insérer la rangée n° 19 (§2) dans `POINTS_A_VALIDER_LICENCE.md` ; transmettre au propriétaire pour avis juridique | mention de référence seulement (rien d'autre) |
| STU-2 | en attente d'une réponse | Inscrire la zone §5 et les lignes de registre (`UC04.methodes-completes`, `UC09.jalons-studio`, `UC12.simulation-jalons`, `UC13.boutons-droits`, `UC13.export-anonyme`, `UC14.migration-copie`, `UC13.brouillon-conflit`) ; transférer de COORD à STU les lignes `UC04.methodes-fournies` (nouvelles méthodes seulement), `UC09.phases-studio`, `UC12.simulation`, `UC13.studio-publication-packs` | toute construction |
| STU-3 | en attente d'une réponse | Changement de contrat pour stu-T4 (`toKey` ; filiation dans `MethodVersionSummary` ; `from_key`/`to_key` des migrations) et stu-T5 (`baseChecksum`) : rédaction par la coordination ou délégation à STU avec relecture | stu-T4, stu-T5 |
| STU-4 | en attente d'une réponse | Ligne « Méthodes » de la grille (REV-ST-2, REV-ST-3 c), proposition : Voir = `methods.list/get/validate`, `studio.exportPack/readPack`, `packs.list/get/read/resolveTemplates/export` ; Modifier = `methods.createDraft/updateDraft/deleteDraft`, `packs.create/import` ; Administrer (publier, déprécier, importer) = `methods.publish/deprecate/reinstate/importDefinition`, `studio.importPack` ; par défaut Voir pour les neuf modèles, Modifier pour Responsable de projet, tout pour Administrateur ; pas de case « seulement ce qui le concerne » ; réglages `modules.finance` d'une méthode sur cette ligne (domaine B §6.10) | adaptation finale de stu-T2 |
| STU-5 | en attente d'une réponse | À SD : étendre T7 (`packs.record`) à `methods.importDefinition` et `studio.importPack` (contenu capturé, pas le chemin) ; à SD : mécanisme « publication connectée » réutilisable par `methods.publish` | REV-ST-3 d, e (partie publication) |
| STU-6 | en attente d'une réponse | Place de STU dans la file de `docs/guide/**` et de `src/backend/modules/core/**` | guide de stu-T1, stu-T4, stu-T5 |

## 7. Questions au propriétaire

| Id | Question | Recommandation | Statut |
|---|---|---|---|
| Q-STU-1 | Nom affiché des méthodes tant que l'avis juridique manque | Noms génériques ; mention « inspirée de … ® » ajoutée seulement après avis favorable | à poser |
| Q-STU-2 | Liste des méthodes à fournir | Les huit du §3.1 | à poser |
| Q-STU-3 | Valeurs d'exemple (échelles de risque, alerte budget, unités) dans les nouvelles méthodes fournies, malgré R-06 et l'attente de validation de `ECHELLES.md` | Oui, marquées « exemple, modifiable » ; la Méthode simple reste sans valeur | à poser |
| Q-STU-4 | Éléments de départ proposés à la création d'un projet (§3.3) | Oui, proposés et décochables (changement de contrat) | à poser |

## 8. Points ouverts

- O-STU-1 : filiation « transitive » (copie d'une copie) et retour vers la méthode d'origine : la proposition stu-T4
  permet les copies successives, pas le retour vers l'ancêtre ; à confirmer à la relecture.
- O-STU-2 : méthodes déjà copiées avant stu-T4 : filiation reconstituée depuis le journal ; un journal tronqué
  (restauration ancienne) la perd : la copie reste utilisable mais sans changement de méthode.
- O-STU-3 : modèles de documents (fichiers) des méthodes fournies : hors méthode ; une bibliothèque d'exemples par méthode
  serait une tranche de SD (D-14, R-07) ; non demandée tant que le propriétaire ne l'a pas voulue.
- O-STU-4 : limite d'en-cours Kanban et calculs entre éléments : écarts du noyau à ouvrir (`ECARTS.md`) ; les méthodes
  fournies s'en passent.
- O-STU-5 : recette humaine du Studio sous Windows 11 et à deux vrais PC : jamais faite ; aucun UC du domaine ne sera
  « vérifié » sans elle (B3 maintenu).

## 9. Modèle et effort des agents (tableau de `docs/chantiers/README.md`)

| Tâche | Modèle, effort |
|---|---|
| Fiche, révision, questions au propriétaire | Opus 5.5, xhigh |
| Relecture hostile de la fiche, du code, du contenu des méthodes | Opus 5.5, xhigh |
| Construction des tranches (stu-T4 et stu-T5 touchent l'accès aux données : au moins high) | Opus 5.5, high |
| Rédaction du contenu des méthodes (vocabulaire, types, réunions) | Opus 5.5, high (contenu métier relu ensuite) |
| Sondes, reproduction d'un défaut | Opus 5.5, medium |
| Guide, note, registre | Sonnet 5.5, medium |
| Relevés mécaniques | Sonnet 5.5, low |

## Journal

- 2026-10-23 : session lancée ; lectures obligatoires faites (CLAUDE.md et ses lectures, section « Revue complète » de
  `DECISIONS.md`, revue et domaines A, B, C, plan de reprise, README des chantiers, procédure, registre) ; branche
  avancée sur `origin/claude/cool-curie-c6snmd` (`976bcdce`) ; état réel relevé (§1) ; fiche v1 rédigée.
