# Chantier STU — Studio et méthodes complètes

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-stu-studio-methodes`,
session lancée par `session_01DicSTsgHcvBZyier39WbgU`). C'est l'état de reprise si la session s'arrête.

**UC** : UC-04 (méthodes prêtes à l'emploi), UC-09, UC-12, UC-13, UC-14 (jalons, simulation, partage, migration) ; UC-17,
UC-18, UC-23, UC-32 seulement par le contenu des méthodes (blocs de modules d'exemple). UC-07, UC-08, UC-10, UC-11 : non
touchés dans leur fonction (lignes restées à leur responsable) ; stu-T1 modifie toutefois le fichier de `UC08.vues-studio`
(`ViewsPhasesEditor.tsx`), passage annoncé (P-6).

Statut : **fiche de conception, version 3.1 (2026-10-23)**, après trois relectures hostiles (v1 : 2 bloquants, 9 majeurs,
12 mineurs ; v2 : 1 bloquant, 8 majeurs, 8 mineurs ; v3 : 0 bloquant, 2 majeurs, 7 mineurs ; suites au §10) et sept réponses du propriétaire (texte des questions
et réponses : annexe A). Aucune ligne de
code modifiée. Légende : **[D]** décision du propriétaire ; **[V]** vérifié dans le code ou par commande ce jour ;
**[H]** hypothèse ; **[P]** proposition de la session ; **[O]** point ouvert.

## Origine et décisions

| Id | Décision (mot pour mot ou résumé fidèle) | Source |
|---|---|---|
| REV-PI-4 [D] | « il me faut des méthodes complète de gestion de projet itil, prince, agile, scrum ... il faut qu'elle soit complète afin d'avoir les méthodes les plus réputé et utilisé pour être opérationnel tout de suite » (fusionnée avec D-Q1 : type Document) | `DECISIONS.md`, Pilotage |
| REV-ST-1 [D] | Un projet peut changer de méthode « vers une copie de sa méthode » | `DECISIONS.md`, Studio |
| REV-ST-2 [D] | Droits du Studio réglables dans la grille ; par défaut Voir pour tous, Modifier (brouillons, packs) pour le Responsable de projet, publier, déprécier et importer pour l'Administrateur | idem |
| REV-ST-3 [D] | Bloc a à g acté (livrables, prérequis, dérogation, clôture réglables ; boutons absents ; import de pack = ligne « Méthodes » ; méthodes importées et packs partagés en équipe ; publication connectée, brouillon jamais écrasé ; rôles de projet = information ; export « sans mon nom ») | idem |
| Q-STU-1 [D, 2026-10-23] | Noms des méthodes en attendant l'avis juridique : **« Mention tout de suite »** (exemple de la question : « Gestion par étapes (inspirée de PRINCE2®, marque de PeopleCert, non affiliée) ») — le propriétaire choisit de ne pas attendre l'avis pour la mention, contre la recommandation (noms neutres). Mise en forme [P] : mention courte dans le nom (limite de 120 caractères, §2), mention complète dans la description | session STU |
| Q-STU-2 [D, 2026-10-23] | **Les huit méthodes** du §3.1 | session STU |
| Q-STU-3 [D, 2026-10-23] | Valeurs d'exemple (échelles des risques, alerte budget, charge) dans les nouvelles méthodes : **« Oui, marquées exemple »** ; la Méthode simple reste sans valeur (dérogation explicite à R-06 pour ces méthodes seulement) | session STU |
| Q-STU-4 [D, 2026-10-23] | Éléments de départ proposés à la création d'un projet : **« Oui, décochables »** | session STU |
| Q-STU-5 [D, 2026-10-23] | Réunions : **« Types propres à chaque méthode »** pour les nouvelles méthodes ; Méthode simple et Méthode par phases gardent leur type unique (précise REV-RE-5 c) | session STU |
| Q-STU-6 [D, 2026-10-23] | Installation : **« Sur demande »** : bibliothèque « Méthodes prêtes à l'emploi » ; l'administrateur ajoute à l'espace celles qu'il veut (contre la recommandation « d'office ») | session STU |
| Q-STU-7 [D, 2026-10-23] | Validation du contenu métier : **« Relecture par l'IA suffit »** (relecture hostile par agent ; méthodes = exemples modifiables) | session STU |

Le type « Document » et un cycle documentaire d'exemple dans ces méthodes relèvent de REV-PI-4 (fusion avec D-Q1, « type
Document ») et de Q-STU-3 ; R-07 (aucun cycle imposé) reste tenue : la méthode est choisie, son cycle est modifiable.

## 1. État réel vérifié (2026-10-23, tête `976bcdce`)

### 1.1 Méthodes fournies

- [V] Trois méthodes fournies : `builtin.simple` 1.3.0 (versions figées 1.0.0 à 1.2.0), `builtin.phases` 1.0.0,
  `builtin.blank` 1.0.0 (`src/core/methods/builtin/index.ts`), installées d'office dans chaque espace
  (`src/backend/modules/core/methods.ts:113-136`), empreintes épinglées (`tests/unit/builtin-frozen.test.ts`).
- [V] Aucune n'a de type Document, risque, ligne budgétaire, charge, rôle de projet, tableau de bord composé ni bloc
  `modules.*`. Les exemples existent à part, appliqués sur demande : `src/core/{risks,finance,documents}/recommended.ts`,
  `src/core/meetings/examples.ts`.
- [V] Le contrat de méthode (`src/core/contracts/method.ts`) porte déjà tout le reste : phases, livrables attendus
  (`deliverableTypes`, affichage seulement : `PhasesTab.tsx:349`), jalons à prérequis (`all_items`, `min_items`, `project`),
  dérogation, clôture, rôles de projet, tableau de bord. Il **ne** porte **pas** d'éléments de départ (Q-STU-4).
- [V] Essais qui s'appliquent à toute méthode fournie et contraignent le contenu : `tests/unit/studio-simulation.test.ts:307-310`
  (zéro alerte de simulation sur `BUILTIN_METHODS`), `tests/unit/risks.test.ts:207-217`.
- [V] Les parcours à l'écran choisissent une méthode par libellé (`/Méthode simple/`, `/Méthode par phases/`,
  `/Méthode vierge/` en mode strict, une vingtaine de fichiers dont `cockpit.spec.ts:15`, `migration.spec.ts:25`) ; le nom
  accessible d'un choix comprend la description (`NewProjectWizard.tsx:195-211`). Aucun essai ne compte les méthodes.

### 1.2 Studio, migration, équipe

| Constat | Source [V] |
|---|---|
| Prérequis, `deliverableTypes`, `exit.derogable`, `closure` non éditables ; bandeau « ces prérequis ne se modifient pas encore ici » | `features/studio/ViewsPhasesEditor.tsx:266-269` |
| Consultation sans livrables ni prérequis | `MethodViewer.tsx:204-219` |
| Validation des prérequis (types et champs connus) existante | `src/core/domain/method-validation.ts:226-250` |
| Simulation : gravités `warning` et `info` seulement ; aucun contrôle des prérequis de jalon ; rôle de projet non cité = alerte | `src/core/studio/simulation.ts:43-44, 336-347` |
| Phrase « rôles = information, aucun droit » déjà à l'écran | `ViewsPhasesEditor.tsx:208-209`, `PhasesTab.tsx:284` |
| Migration limitée à la même clé ; instantané et `project_migrations` sans clé ; annulation sans clé ; historique ne trace que la version ; messages « n'existe plus dans la version X » | `core/project-migration.ts:28-31, 43, 132, 144, 159, 204-258` ; `core/domain/migration.ts:117, 131` ; contrat `contracts/api/core.ts` |
| Calcul d'impact `planMethodMigration` : compare deux définitions quelconques (réutilisable entre clés) | `src/core/domain/migration.ts` |
| Filiation d'une copie non stockée (seulement `draft_created.data.from` au journal) | `methods.ts` `createDraft` |
| Modèles de documents liés à **une** clé : `checkMethodVersion(methodKey, version)` ; `documents.generate` et l'aperçu refusent si la clé du projet diffère de celle du modèle : un changement de clé bloque la régénération | `documents/service.ts:1222-1231, 1353, 1705` ; `contracts/api/documents.ts:601` (zone SD) |
| Tableau de bord personnel rangé par clé de méthode | `renderer/shell/menu/usePreferences.ts:134`, `core/ui/layout.ts:56, 75` |
| `methods.updateDraft` sans révision ; conflits du point limités aux éléments | `core.ts:93`, `methods.ts:258-284`, `src/core/sync/conflicts.ts:1-13` |
| `methods.importDefinition` (définition, pas de chemin) : **captée et répliquée** ; `studio.importPack` (chemin local) appelle `methods.importDefinition` en imbriqué et devient non capturable | `core.ts:104` ; `tests/integration/sync-capacites-equipe.test.ts:485-499` ; `studio.ts:43-47`, `backend/modules/studio/packs.ts:157-178`, `api/dispatcher.ts:242-246` |
| Packs d'éléments non répliqués (module `packs` sans `replication`) ; réplication conçue par SD (T7, 13e de sa file) | `backend/modules/packs/index.ts` ; `origin/claude/chantier-sd-documents:docs/conception/propositions-2026-10-17/sync-documents.md` |
| Rejeu de `projects.create` : la méthode doit exister sur le point ; aucun contrôle de version du logiciel dans le protocole | `core/projects.ts:225-227`, `sync-server/main.ts:39` |
| Boutons du Studio non conditionnés aux droits ; aide existante | `StudioPage.tsx:55-64, 217-223, 258-281` ; `renderer/components/permissions.ts` ; aussi `features/packs/LibraryPage.tsx`, « Insérer depuis un pack » |
| Export « sans mon nom » : contrat et service prêts (`anonymous`), écran absent ; essai de service existant | `contracts/api/studio.ts:28`, `studio/packs.ts:45`, `PackDialogs.tsx:33`, `tests/integration/studio.test.ts:48-52` |
| Publication connectée (D-SD-12/15) : conçue par SD, non construite | `git grep D-SD-12 -- src` vide (assemblage et branche SD) |

### 1.3 Branches non intégrées et chantiers voisins (P-8)

- [V] Aucune branche de domaine (AP, CF, SD, SEC, UC08) ne modifie un fichier du Studio, des méthodes, des packs ou de la
  migration.
- [V] Conçus ailleurs, non construits : SD T7 (`packs.record`) ; AP T11 (proposition de brouillon de méthode, par
  l'emplacement `studioInserts` de `DraftEditor.tsx` et `methods.updateDraft`) ; PIL : prédicat « lit chaque élément du
  projet » partagé avec REGEN d'UC08 (`origin/claude/chantier-pil-pilotage-cr`, fiche PIL l. 280-284, demande D-PIL-2) et
  case « Valider » sur Phases (PIL-B, PIL-V) ; U : ligne `ERGO.ecrans-prioritaires` prévoit « Méthodes (Studio) » après un
  moment B (registre l. 309, fiche U l. 156) ; `NewProjectWizard.tsx`, `MigrationPanel.tsx`, `shell/menu/**` sont à U
  (transfert CH-48).
- [V] La grille des droits n'existe pas dans le code (`src/core/access/presets.ts` : cinq modèles). STU ne la construit pas.
- [V] `node scripts/controle/check-overlaps.mjs --chantier STU` sur la v1 : « vérification incomplète » (section « Fichiers
  attribués » non reconnue, base périmée). Corrigé en v2 (titre exact §5) ; à relancer par la coordination au moment A.

## 2. Licences et noms

Faits relevés le 2026-10-23 par recherche web [H tant que l'avis juridique n'est pas rendu] :

| Référentiel | Constat et source | Conséquence |
|---|---|---|
| ITIL®, PRINCE2® | Marques enregistrées de PeopleCert ; usage des marques et du contenu réservé aux titulaires d'une licence ou d'une autorisation écrite (guide « Third Party Product Licensing », v4.0 du 03/12/2025 : <https://peoplecert.org/Organizations/Services/third-party-product-licensing-service>) | Aucun texte des manuels ; vocabulaire générique ; mention de référence dans le **nom affiché** par choix du propriétaire (Q-STU-1) ; **jamais dans la clé** |
| PMBOK®, PMI® | Marques du Project Management Institute ; ses règles interdisent d'intégrer ses marques au nom d'un produit (<https://www.pmi.org/-/media/pmi/documents/public/pdf/about/press-media/trademark-usage-guidelines-new.pdf>) | Mention « inspirée du PMBOK® Guide » dans le nom affiché soumise au même avis ; termes usuels (initialisation, planification…) |
| Scrum | Guide Scrum 2020 sous CC BY-SA 4.0 (<https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf>) | **Aucune phrase** du guide reprise ; termes courants seulement |
| Kanban, cycle en V, agile | Termes d'usage courant ; « Kanban Method » de tiers [H] | Noms d'usage |

Règles de construction [P] : clés techniques neutres et définitives (`pret.*`, §3.1) ; nom affiché avec une mention courte
« (inspirée de X®) » ; description qui commence par la mention complète « X® est une marque déposée de Y ; cette méthode
n'est ni affiliée ni approuvée par Y ; aucun texte officiel n'est repris. » ; le nom tient en **105 caractères au plus**
(limite du contrat : 120, `contracts/method.ts:37, 451` ; la copie ajoute « (copie) », `CreateDialogs.tsx:39`) et le nom
proposé à la copie retire la parenthèse « (inspirée … ») ; aucune phrase des manuels ou du guide ; un essai vérifie que les
marques n'apparaissent **que** dans le nom et la description (jamais dans clés, types, champs, états, réunions, éléments de
départ), que la mention complète ouvre la description, et la longueur du nom.

Portée réelle d'un repli si l'avis juridique est défavorable (à dire au propriétaire) : une nouvelle version de chaque
méthode retire la mention, mais la version 1.0.0 reste dans les espaces où elle a été ajoutée (une version publiée ne se
supprime pas ; elle peut être dépréciée), les projets épinglés sur elle la gardent jusqu'à leur migration, et les copies et
packs exportés (D-29) gardent la mention dans leur nom et leur description.

Écart au plan validé : `PLAN_REPRISE_2026-10-20.md:33, 73` prévoyait l'avis « avant construction ». Le propriétaire a
répondu le 2026-10-23 « Mention tout de suite » à une question qui lui présentait ce risque : la construction n'attend
pas l'avis ; la question juridique reste posée (demande STU-1).

Proposition de rangée **n° 20** pour `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (fichier de la coordination ; la n° 19
existe) :

> | 20 | Noms des méthodes prêtes à l'emploi inspirées de référentiels connus (REV-PI-4, Q-STU-1) | Le logiciel propose des méthodes **inspirées** de pratiques connues, écrites avec un vocabulaire générique, sans aucun texte des manuels officiels ni du Guide Scrum. Par choix du propriétaire du 2026-10-23, leur nom affiché contient une mention courte « (inspirée de PRINCE2®) » (de même ITIL®, PeopleCert, et PMBOK® Guide, PMI) et leur description commence par « PRINCE2® est une marque déposée de PeopleCert ; cette méthode n'est ni affiliée ni approuvée par PeopleCert ; aucun texte officiel n'est repris. » (1) Ces mentions sont-elles un usage permis d'une marque pour désigner l'objet du produit (règlement (UE) 2017/1001, art. 14 ; CPI, art. L. 713-6), dans un logiciel vendu ou distribué gratuitement (D-29), ou faut-il une licence du titulaire (programme payant de PeopleCert) ? (2) Si elle n'est pas permise, quelle forme l'est (description seulement, aucune mention) ? (3) Les termes « Scrum », « sprint », « carnet de produit », « Kanban », « cycle en V » sont-ils libres ? Le Guide Scrum est sous CC BY-SA 4.0 : sans aucune phrase reprise, aucune obligation n'en découle-t-elle ? (4) Les méthodes exportées par les utilisateurs (D-29) peuvent-elles circuler avec ces mentions ? (5) Le vocabulaire de la méthode « Étapes contrôlées » (« tolérances », « dossier de justification », « plan d'étape », « rapport de fin d'étape », « registre des enseignements », comité qui décide de poursuivre à chaque fin d'étape) est-il libre ? Les termes les plus propres au manuel (« mandat de projet », « rapport d'exception », « autorisation d'initialiser / du projet / de clore ») ont déjà été remplacés par des termes génériques. Même question pour « erreur connue », « plan de management du projet », « registre des parties prenantes » et la définition courte d'un problème (« cause inconnue d'un ou plusieurs incidents ») des méthodes inspirées d'ITIL® et du PMBOK® Guide, ainsi que pour les catégories de changement « standard / normal / urgent », la suite « préparation du service, mise en œuvre, démarrage et amélioration », la suite « initialisation, planification, exécution et maîtrise, clôture » et la « charte de projet ». |

## 3. Contenu : les méthodes prêtes à l'emploi

### 3.1 Les huit méthodes [D : Q-STU-2]

| Clé (neutre, définitive) | Nom affiché | Idée |
|---|---|---|
| `pret.etapes` | Étapes contrôlées (inspirée de PRINCE2®) | Justification continue, étapes avec décision de poursuivre, tolérances d'exemple, registres (risques, problèmes, enseignements), comité de pilotage |
| `pret.services` | Services et changements (inspirée d'ITIL®) | Mise en service d'un service informatique : demandes, incidents, problèmes, changements évalués et autorisés, mises en production, niveaux de service, amélioration continue |
| `pret.iterations_courtes` | Scrum : itérations courtes | Carnet de produit, sprints, tâches, incréments, obstacles |
| `pret.agile` | Agile itératif | Vision, versions, histoires utilisateur, itérations, démonstrations |
| `pret.flux` | Kanban : flux continu | Flux à colonnes, classes de service, durée de traversée calculée, revue du flux |
| `pret.cycle_v` | Cycle en V | Exigences, conceptions, réalisation, tests, intégration, validation, mise en service ; exigences reliées aux cas de test |
| `pret.cinq_temps` | Management de projet (inspirée du PMBOK® Guide) | Initialisation, planification, exécution, maîtrise, clôture ; parties prenantes, lots de travaux, changements, enseignements |
| `pret.hybride` | Hybride : jalons et itérations | Cadrage et clôture par jalons, réalisation en itérations |

Ni règle ni nom Exempleville ; pas de livrable « Expression de besoin » (l'exigence du cycle en V est un type d'élément).
Les noms et descriptions ne contiennent jamais « Méthode simple », « Méthode par phases » ni « Méthode vierge » (sélecteurs
des parcours existants ; essai de garde).

### 3.2 Socle commun (critère de complétude, vérifié par essai)

1. **Actions** : trait `action`, responsable (`roles.assignee`, champ personne), début, échéance, priorité, charge, état
   « Bloquée » signalé, contrôle « échéance ≥ début ».
2. **Décisions** : trait `decision`, instruction (décideur et date exigés pour « Prise »), réouverture motivée.
3. **Réunions** : trait `meeting` + bloc `modules.meetings` avec les types propres à la méthode [D : Q-STU-5].
4. **Documents** : trait `document`, champ « Nature du document » (liste d'exemples propres à la méthode), cycle
   documentaire d'exemple. Les fichiers modèles (Word…) ne sont pas dans la méthode (module Documents, SD ; O-STU-3).
5. **Risques** : trait `risk` + bloc `modules.risks` (valeurs de `ECHELLES.md`, marquées exemple) [D : Q-STU-3].
6. **Budget** : enveloppe du projet, trait `cost`, cycle d'achat, bloc `modules.finance` (alerte d'exemple).
7. **Charge** : bloc `workload` sur le type action (le validateur exige responsable et dates : vérifié par l'essai
   d'intégration avec les modules réels).
8. **Phases et jalons** : au moins une phase avec jalon à prérequis contrôlés et un jalon de clôture ; au moins deux
   phases sauf `pret.flux` (une phase « Fonctionnement » encadrée par une clôture) ; dérogation permise.
9. **Vues** : listes, Kanban des actions, planning, calendrier ; tableau de bord composé.
10. **Rôles de projet** (information), **tous cités** par une phase ou un jalon (sinon alerte de simulation).
11. **Éléments de départ** [D : Q-STU-4] : 3 à 8 par méthode (ex. « Rédiger la charte de projet », « Réunion de
    lancement »), chacun coché ou non par défaut dans la méthode, la personne décochant ce qu'elle ne veut pas (stu-T7) ;
    sans valeur de champ `person` ; valeurs conformes aux champs obligatoires et aux contrôles bloquants. **Le contrat des
    éléments de départ (STU-3) doit être intégré avant de figer les versions 1.0.0** (sinon versions 1.1.0 et migrations).
12. **Marquage « exemple, modifiable »** : description de la méthode, de chaque type porteur de valeurs d'exemple et de
    chaque bloc de module : « Valeurs d'exemple, modifiables dans Méthodes ; aucune n'est une règle de votre organisation. »
13. **Zéro alerte de simulation** (comme les méthodes fournies : `studio-simulation.test.ts:307-310`).

Limites du contrat, assumées [V] : pas de limite d'en-cours par colonne (O-STU-4) ; pas de calcul entre éléments
(vélocité, total des charges) ; pas de date du jour dans les formules ; le sprint est un type d'élément.

## 4. Tranches

Estimations en heures de session et en cycles (R-52). Ordre proposé : stu-T1 ; contrat des éléments de départ (STU-3) ;
stu-T3a (bibliothèque, réservation `pret.`, 4 méthodes, éléments de départ inclus) ; stu-T3b ; stu-T7 (écran de
création, chez U) ; stu-T2 (après le contrat de la grille, comme le veut le plan) ; stu-T4 et stu-T5 selon la file
`core/**` (UC08) et les réponses de SD. Le masquage du bouton « Ajouter » de stu-T3 utilise dès maintenant
`renderer/components/permissions.ts` (capacité `methods.importDefinition`), sans attendre la grille.

### stu-T1 — Jalons au Studio (REV-ST-3 a ; UC-09, UC-12) — 5 à 7 h, 1 cycle

- Éditeur : livrables attendus d'une phase (types cochés), prérequis d'un jalon (« tous les éléments de… », « au moins N
  éléments de… », « fiche du projet… », portée phase ou projet, condition par `condition-builder.ts`), dérogation permise,
  jalon de clôture ; bandeau « ne se modifient pas encore ici » retiré.
- Consultation : livrables, prérequis, dérogation, clôture.
- Simulation : **aucun identifiant de règle nouveau** (choix du moment A, constat NOUVEAU-STU-T1-1 : sinon
  `SimulationPanel.tsx` et la forme des constats de `studio.readPack` changeraient). Un prérequis jamais satisfaisable est
  signalé sous la règle existante `impossible_condition` (gravité `warning`, chemin `phases[i].exit.checks[j]` ou
  `closure.checks[j]`), par **réutilisation** de `impossibleReasons` (`condition-analysis.ts`) avec un champ synthétique
  « Catégorie d'état » limité aux catégories réellement présentes dans le workflow du type : par exemple « terminé » exigé
  d'un type sans état terminé, ou d'un type sans workflow ; valeur hors des options. Pour « tous les éléments », un type
  impossible suffit ; pour « au moins N », il faut que tous les types cités le soient. Le type sans vue reste couvert par
  `type_without_view` (information). Exigence : `builtin.phases@1.0.0` (figée) reste à zéro alerte.
- Rôles de projet (f) : rien à construire (phrase déjà affichée) ; l'essai « décideur sans droit » est laissé à PIL.
- Guide : `docs/guide/05-phases-jalons.md` corrigé (file `docs/guide/**`, à son tour).
- Limites écrites (moment A, NOUVEAU-STU-T1-3 et 4, sans moment B) : un problème de validation sur `closure.*` ouvre
  l'onglet « Général » et non « Phases » (`paths.ts`, non modifié) ; retirer un type, un champ ou un état ne nettoie pas
  les prérequis qui le citent (`editing.ts`, non modifié) : un type ou un champ disparu est signalé par la validation, un
  état ou une option disparus seulement par la simulation et seulement si le prérequis devient impossible ; le texte d'aide de `ConditionsEditor.tsx` parle de « transition » (non modifié) : l'éditeur des
  prérequis l'encadre de sa propre explication.
- Fichiers : `src/core/studio/milestone-editing.ts` (nouveau), `src/core/studio/simulation.ts`,
  `features/studio/ViewsPhasesEditor.tsx`, `features/studio/MilestoneEditor.tsx` (nouveau), `MethodViewer.tsx`,
  `labels.ts`, `studio.css` ; `tests/unit/stu-jalons.test.ts`, cas ajoutés à `tests/unit/studio-simulation.test.ts`,
  `tests/e2e/stu-jalons.spec.ts`.
- Essais capables d'échouer : une méthode faite **de zéro** au Studio, prérequis « au moins 1 livrable terminé » pour
  sortir du Cadrage, publiée ; sur un projet réel, la décision de jalon est refusée, acceptée par dérogation motivée, puis
  acceptée après validation du livrable ; redémarrage, prérequis conservés ; chaque règle de simulation a un cas positif et
  un cas négatif ; rouge vérifié avant correctif (aujourd'hui la définition enregistrée n'a pas de `checks`).

### stu-T3a / stu-T3b — Bibliothèque et méthodes prêtes à l'emploi (REV-PI-4, Q-STU-6 ; UC-04) — 17 à 20 h + 12 à 14 h, 2 cycles chacune

- Bibliothèque [P] : `src/core/methods/library/**` (nouveau) : un fichier figé par méthode et version
  (`<nom>-1.0.0.ts`, littéral autonome, sans dépendance vers `recommended.ts`), un index ; **pas** dans `BUILTIN_METHODS`
  (rien d'installé d'office, Q-STU-6).
- Ajout à l'espace [P] : l'écran « Méthodes » ouvre « Méthodes prêtes à l'emploi » (nom, idée, contenu résumé, mention
  « exemples modifiables », « ajout définitif ; une version ajoutée peut ensuite être dépréciée ») ; « Ajouter à
  l'espace » appelle **au premier niveau** `methods.importDefinition` avec la définition de la bibliothèque : droit
  existant (administration, REV-ST-2), opération captée et répliquée en équipe.
- **Réservation de l'espace de clés `pret.`** (changement de `core/**`, file UC08), **contrôlée seulement à l'appel local de
  premier niveau** : `createDraft` refuse une clé `pret.*` et traite une source `pret.*` comme une source `builtin.*`
  (copie, jamais « nouvelle version », `core/methods.ts:205`) ; `importDefinition` appelé depuis un écran n'accepte une clé
  `pret.*` que si clé, version et empreinte égalent une entrée de la bibliothèque de cette installation ; `studio.importPack`
  (`targetKey`) et `CreateDialogs.tsx` refusent le préfixe ; « Nouvelle version » masquée et refusée pour **toute** méthode
  `pret.*`, quelle que soit son origine (choix de construction, relecture du code : une méthode `pret.*` créée avant la
  réservation se copie). Le refus de `createDraft` sur une clé `pret.*` ne s'applique pas au rejeu.
- **Au rejeu** (opération reçue d'un autre poste, ou sur le point ; `sync/service.ts:2950-2975`), la réservation ne refuse
  que le cas sûr : clé et version **connues** de la bibliothèque locale avec une empreinte différente. Une entrée inconnue
  (bibliothèque locale plus ancienne) est acceptée telle quelle : la définition complète voyage, comme en v2. Un point ou un
  poste antérieur à la réservation n'a aucun contrôle et accepte aussi. Essais : poste N−1 qui reçoit `pret.x@1.1.0` (accepté,
  projet créé ensuite accepté) ; point N−1 (idem) ; rejeu d'une `pret.etapes@1.0.0` falsifiée (refusé et visible).
- Parcours d'un refus en équipe (cas falsifié seulement) : l'ajout s'écrit d'abord sur le poste puis est capté ; un refus du
  point arrive au tirage suivant, dans la liste des refus de la synchronisation et le dossier de récupération (même parcours
  que tout refus du point), jamais dans le dialogue ; la ligne locale reste. **Limite** (relecture du code, sonde S7) : le
  dialogue n'a pas d'état « en conflit avec le point » ; il affiche « Déjà dans l'espace », et la même clé et version a
  alors deux contenus dans l'équipe (O-STU-8). Essai sur ce parcours : refus compté par `sync.syncNow().refused`.
- Origine affichée : enregistrée `imported` (colonne à valeurs fermées, `core/migrations.ts:26`) ; affichée « Prête à
  l'emploi » quand la clé commence par `pret.` (la réservation garantit l'empreinte) : aucune empreinte à ajouter au résumé ;
  libellé du Journal « méthode prête à l'emploi ajoutée » (`core/methods.ts:338-344`, données de l'événement ; libellé dans
  `src/core/journal/action-labels.ts`) ; assistant de
  création (« · méthode de l'espace », `NewProjectWizard.tsx:207`, zone U) : demande STU-7.
- États montrés par le dialogue (lecture de `methods.list({ includeDrafts: true })`, puis `methods.get` pour l'empreinte
  quand la clé et la version existent) : absente → « Ajouter » ; ajoutée (même empreinte) → « Déjà dans l'espace » ;
  dépréciée → « Remettre en service » (`methods.reinstate`, administration) ; **clé déjà prise** par une méthode de l'espace
  (créée avant la réservation, pack importé, sauvegarde ancienne : empreinte différente) → « Clé déjà utilisée par une
  méthode de l'espace », ajout impossible, explication ; pendant la lecture « Lecture… », après un échec « État inconnu »
  (aucune action). « Remettre en service » suit le droit `methods.reinstate`, « Ajouter » le droit
  `methods.importDefinition`.
- Méthodes `pret.*` déjà présentes et différentes de la bibliothèque : affichées avec leur origine réelle (« Importée » ou
  « De l'espace »), pas « Prête à l'emploi » (affichage selon l'empreinte au `methods.get`, la liste se contente du préfixe
  et la fiche de consultation corrige) ; elles ne reçoivent pas de « Nouvelle version » (voir plus haut) ; leur
  publication n'est pas contrôlée (limite : seul un brouillon créé avant la réservation est concerné).
- Un projet passe à une version plus récente de la bibliothèque par la migration habituelle (même clé).
- stu-T3a : bibliothèque, écran, `pret.etapes`, `pret.iterations_courtes`, `pret.flux`, `pret.cycle_v` ; stu-T3b : les
  quatre autres.
- Fichiers : `src/core/methods/library/**`, `src/core/studio/library.ts` (origine, résumé), `features/studio/LibraryDialog.tsx`
  (nouveau), `StudioPage.tsx`, `CreateDialogs.tsx` ; `src/backend/modules/core/methods.ts` et `src/backend/modules/studio/packs.ts`
  (réservation) ; essais ci-dessous ; page du guide « Méthodes prêtes à l'emploi » (file `docs/guide/**`).
- Estimation : stu-T3a 17 à 20 h (réservation, dialogue d'états, essais de rejeu compris).
- Essais capables d'échouer :
  - `tests/unit/stu-bibliotheque.test.ts` : complétude §3.2 point par point pour chaque entrée ; `validateMethodDefinition`
    sans erreur ; **zéro alerte** de simulation ; empreintes épinglées (version figée) et numéros jamais réutilisés ;
    marques seulement dans nom et description, toujours avec la mention complète ; aucune clé `builtin.` ; aucune trace
    « Exempleville », « Expression de besoin », « Méthode simple/par phases/vierge » ; témoin : retirer le bloc `risks` d'une
    copie fait échouer l'essai.
  - `tests/integration/stu-bibliotheque.test.ts` : ajout dans un espace neuf et dans un espace existant (méthodes fournies
    et projets inchangés) ; second ajout sans effet ; `moduleBlockIssues` vide avec les modules réels ; projet créé avec
    chaque méthode : action avec charge, risque coté, ligne budgétaire, réunion d'un type de la méthode, document, jalon
    refusé puis accepté ; ajout répliqué vers un second point simulé, projet créé sur le second poste accepté par le point ;
    **essais négatifs de la réservation** : brouillon `pret.x` refusé, import d'une définition `pret.etapes@1.0.0` modifiée
    refusé, `targetKey` `pret.x` refusé, « Nouvelle version » absente ; ajout d'une version dépréciée → état « dépréciée »
    affiché ; clé `pret.x` déjà prise dans l'espace → état « clé déjà utilisée » ; poste et point N−1 qui reçoivent une
    entrée inconnue → acceptée ; définition `pret.*` falsifiée au rejeu → refus dans la liste des refus de la synchronisation ; deux administrateurs qui ajoutent la même
    méthode hors ligne : le second rejeu est sans effet, et l'écart `created_by`/`created_at` entre postes est mesuré
    (empreintes de tables) et soit corrigé (ajout idempotent qui garde la première trace), soit écrit comme limite.
    **Écrit comme limite** (sonde S8 de la relecture du code) : le second ajout est sans effet, mais `created_at` et
    `created_by` de la ligne `method_versions` diffèrent d'un poste à l'autre, et chaque Journal montre son propre auteur.
  - `tests/e2e/stu-bibliotheque.spec.ts` : Marc ajoute « Scrum » et « Cycle en V », crée un projet de chacune ; onglets
    Risques, Budget, Réunions, Phases alimentés ; redémarrage réel ; Olga (Observatrice) ne voit pas « Ajouter ».
  - Les essais existants qui appliquent une règle à `BUILTIN_METHODS` sont étendus à la bibliothèque (simulation,
    `risks.test.ts:207-217`).

### stu-T7 — Éléments de départ (Q-STU-4) — 5 à 7 h, 1 à 2 cycles ; attend le contrat

- Contrat (coordination, demande STU-3), **avant** le gel des versions 1.0.0 de la bibliothèque. `MethodDefinitionSchema`
  est strict (`contracts/method.ts:446`) : un champ de premier niveau nouveau rendrait la définition « mal formée » pour
  toute installation plus ancienne (point au rejeu, poste, import d'un pack exporté, D-29). Deux options : (A) [P,
  recommandée] bloc `modules.starter`, déjà toléré par les versions plus anciennes (schéma `contracts/method.ts:474`, bloc d'un
  module inconnu conservé sans contrôle, `core/methods.ts:175-185`, migration indifférente) ; validé dans
  `validateMethodDefinition` (les validateurs de blocs sont rangés par module, `workspace/manager.ts:111`) ; identifiant
  `starter` réservé au journal des contrats, avec une garde contre un futur module de ce nom ; `ModulesEditor.tsx:641-695`
  ne le range plus dans « Autres blocs conservés tels quels » (les versions plus anciennes l'y montreront : accepté) ; (B) champ `starterItems` et `formatVersion` 2
  avec migration des définitions stockées. Contenu : type, titre, phase, valeurs d'exemple (aucun champ `person`), coché
  par défaut ou non ; validation croisée : type et phase connus, valeurs conformes aux champs obligatoires et aux contrôles
  bloquants du type.
- Droits : créer les éléments exige le droit de créer dans ce projet ; aujourd'hui rien ne fait du créateur le responsable
  du projet (`core/projects.ts:216-268`) : **dépend de REV-DE-3 b** (« le créateur devient responsable », grille). Le droit
  ne se calcule qu'une fois le projet créé (`permissionFor(method, projectId)`) : l'étape vient **après** `projects.create`
  (le projet existe, la liste est proposée) ; les types que le compte ne peut pas créer y sont grisés avec la raison.
- Échec partiel (N+1 opérations, non atomique) : les éléments sont créés un par un ; un échec n'annule ni le projet ni les
  éléments déjà créés ; l'écran liste ceux qui n'ont pas pu l'être, avec la raison, et propose de les recréer.
- Assistant de création (`NewProjectWizard.tsx`, zone **U**, demande STU-7) : étape « Éléments de départ » ; création par
  `items.create` après `projects.create`, au nom de la personne, avec ses droits ; rien créé si décoché.
- Studio : édition des éléments de départ d'une méthode (`features/studio/`).
- Fichiers : éditeur des éléments de départ au Studio `features/studio/StarterItemsEditor.tsx` (nouveau),
  `src/core/studio/starter-items.ts` (nouveau) ; `NewProjectWizard.tsx` (U).
- Essais : liste proposée, décocher un élément, éléments créés avec phase et valeurs ; refus propre si la personne n'a pas
  le droit de créer ce type ; échec partiel simulé (un type refusé) : projet et autres éléments gardés, liste des échecs ;
  validation refuse une valeur `person` et une valeur contraire à un contrôle bloquant ; méthode sans éléments de départ
  inchangée ; une installation N−1 lit une définition qui porte `modules.starter`.

### stu-T2 — Boutons selon les droits et export sans mon nom (REV-ST-3 b, c, g ; UC-13) — 3 à 4 h, 1 cycle ; après le contrat de la grille

- Chaque bouton du Studio, de la bibliothèque des packs (`features/packs/LibraryPage.tsx`, zone G/COORD : demande) et
  « Insérer depuis un pack » n'apparaît que si le compte a la capacité, via `renderer/components/permissions.ts` ;
  correspondance ligne « Méthodes » → capacités donnée par le contrat de la grille.
- Case « Exporter sans mon nom » dans `PackDialogs.tsx` — **découpée en stu-T2a** (2026-10-24, demande STU-17) : sans lien avec
  les droits, construite avant le contrat de la grille ; e2e `tests/e2e/stu-export-anonyme.spec.ts`. Le reste (boutons selon
  les droits) devient **stu-T2b**, toujours après le contrat de la grille.
- Essais : `tests/e2e/stu-boutons.spec.ts` en équipe : Observatrice avec rôle sur tout l'espace (voit « Exporter »,
  `catalog.ts:222`) puis sur un seul projet (ne le voit pas) ; Responsable (brouillons, pas « Publier ») ; Administrateur
  (tout). Export sans nom **à l'écran** (case cochée, fichier sans auteur ; l'essai de service existant ne suffit pas).

### stu-T4 — Changer de méthode vers une copie (REV-ST-1 ; UC-14) — 12 à 16 h, 2 à 3 cycles

- Filiation par **clé** : colonne `derived_from_key` de `method_versions` (nouvelle migration `core`), remplie à la copie,
  répliquée ; rattrapage des copies existantes depuis `draft_created.data.from` (essai de concordance des empreintes de
  tables, `sync/concordance.ts`). La filiation **n'est pas** écrite dans le pack exporté : le format de pack est strict
  (`core/studio/pack.ts:27`, illisible par une version plus ancienne), l'empreinte ne couvre que la méthode (filiation
  falsifiable, `pack.ts:54, 102`) et une clé `user.*` n'a de sens que dans son espace. Limite écrite : une copie importée
  d'un autre espace n'est pas une cible (O-STU-7).
- Cible permise : méthode dont la filiation remonte, par copies successives, à la méthode du projet ; pas de retour vers
  l'ancêtre (O-STU-1).
- Contrat (STU-3) : `toKey` facultatif sur `projects.migrationPlan` et `projects.migrate`, filiation dans
  `MethodVersionSummary` ; `project_migrations` + instantané avec `from_key`/`to_key` ; l'annulation remet clé, version et
  phase ; historique et messages nomment la méthode, pas seulement la version.
- Modèles de documents : génération et aperçu bloqués après changement de clé (`documents/service.ts:1353, 1705`) → demande à SD (STU-5 b)
  d'accepter un modèle dont la clé est un ancêtre de celle du projet ; d'ici là, l'écran d'examen liste ces modèles et dit
  qu'ils ne pourront plus servir à ce projet (limite écrite) ; **stu-T4 n'est pas déclarée finie sans la réponse de SD**
  (dépendance dure, à placer dans la file de SD par la coordination).
- Tableau de bord personnel : reporté de l'ancienne clé vers la nouvelle à l'acceptation (zone U `shell/menu/**` : demande).
- Droit : migrer exige de voir tout le projet (REV-DR-8) : **réutilisation** du prédicat de PIL (D-PIL-2), pas une copie.
- Version du logiciel : un point plus ancien refuse `toKey` (schéma strict) → message clair « mettez à jour le point
  d'abord » (règle de mise à niveau, demande STU-8).
- Fichiers : `src/backend/modules/core/{methods,project-migration,migrations,handlers,phases,projects}.ts` (file `core/**`),
  `src/core/domain/migration.ts`, `contracts/api/core.ts`, `contracts/entities.ts`,
  `MigrationPanel.tsx` (U) ; `tests/unit/migrations-frozen.test.ts` reste à la coordination (moment A, STU-18) ; essais `tests/integration/stu-migration-copie.test.ts`,
  `tests/e2e/stu-migration-copie.spec.ts`.
- Essais capables d'échouer : Travaux (Méthode simple) → « Méthode Structure » copiée : états à faire correspondre, valeurs
  perdues confirmées, annulation qui rend clé, version et phase ; refus vers une méthode sans filiation ; refus d'annuler
  après modification ; copie importée d'un autre espace refusée comme cible (limite) ; réplication de la migration et de la
  filiation vers un second point simulé (empreintes de tables égales) ; lecteur partiel refusé.

### stu-T5 — Brouillon jamais écrasé, publication connectée (REV-ST-3 e ; UC-13) — 8 à 10 h, 2 cycles ; partie équipe avec SD

- Sur un poste : `methods.updateDraft` reçoit `baseChecksum` **facultatif** (les opérations déjà en file restent
  acceptées) ; si le brouillon a changé, `CONFLICT` avec la version actuelle ; choix « garder la mienne », « prendre la
  sienne », « copier la mienne dans un nouveau brouillon ».
- Entre deux PC hors ligne : le conflit n'apparaît qu'au rejeu sur le point, et la détection des conflits du point ne
  couvre que les éléments (`sync/conflicts.ts`) : demande à SD (STU-5 c) d'un conflit « brouillon de méthode » présenté
  avec le même choix (jamais un refus silencieux vers le dossier de récupération). Sans place dans la file de SD, la
  partie équipe de REV-ST-3 e reste non tenue : écrit comme tel au statut.
- Publication connectée en équipe : mécanisme de D-SD-12/15 réutilisé quand SD l'aura construit.
- Fichiers : `methods.ts` (file `core/**`), `contracts/api/core.ts`, `features/studio/DraftEditor.tsx` (avec AP T11 :
  même fichier et même appel, demande STU-9) ; essais `tests/integration/stu-brouillon-conflit.test.ts` (un poste, puis
  deux points simulés hors ligne), `tests/e2e/stu-brouillon-conflit.spec.ts`.
- **Découpage (2026-10-25, demande STU-20)** : `stu-T5a` (partie sur un poste : contrat `baseChecksum`, contrôle du noyau
  levé au rejeu, choix à l'écran) prend le rang de `stu-T5` dans la file `core/**` ; `stu-T5b` (conflit entre deux PC,
  publication connectée) attend STU-5 c et d chez SD et ne touche pas ces fichiers avant leur réponse.

### stu-T6 — Partage en équipe (REV-ST-3 d) — 3 à 4 h, 1 cycle

- Méthode importée depuis un fichier : l'écran lit le pack (`studio.readPack`, aperçu étendu pour rendre la définition :
  contrat `studio.ts`) puis appelle `methods.importDefinition` **au premier niveau** : captée et répliquée ; `studio.importPack`
  reste pour la compatibilité.
- Packs d'éléments : réplication = SD T7 (demande STU-5 a de l'avancer ; aucune construction par STU).
- Limite : une méthode apportée par une extension passe par `studio.importPack` (`extensions/service.ts:779`, zone SEC) et
  reste sur le poste ; écrite comme limite de REV-ST-3 d, demande STU-9.
- Essai : `tests/integration/stu-partage-import.test.ts` : pack importé sur A, méthode reçue par B, projet créé sur B accepté.
- Droits (construction, relecture du code) : `methods.importDefinition` relève du groupe « Méthodes », `studio.importPack` du
  groupe « Studio ». Un compte qui n'a que le second importe par `studio.importPack` : la méthode reste sur ce poste, et
  l'écran le dit avant et après l'import (aucune régression ; STU-15 (4) reste à trancher avec STU-4).
- Limites : une opération de plus de 4 Mio reste sur le poste (motif « trop volumineuse »), alors qu'un pack peut peser
  jusqu'à 5 Mio (seul un pack compact près de la limite est concerné) ; une même clé et version importée ailleurs avec un autre
  contenu est refusée au point (liste des refus, dossier de récupération) et l'équipe garde deux contenus (comme O-STU-8).

## Fichiers attribués (§5)

Zone demandée à la coordination (moment A, et moment B avec U pour l'écran « Méthodes ») :

- `docs/chantiers/STU-studio-methodes.md`
- `src/core/methods/library/**`
- `src/core/studio/milestone-editing.ts`
- `src/core/studio/library.ts`
- `src/core/studio/starter-items.ts`
- `src/renderer/features/studio/MilestoneEditor.tsx`
- `src/renderer/features/studio/LibraryDialog.tsx`
- `src/renderer/features/studio/StarterItemsEditor.tsx`
- `tests/unit/stu-*.test.ts`
- `tests/integration/stu-*.test.ts`
- `tests/e2e/stu-*.spec.ts`

Partagés, une tranche à la fois, passages annoncés (P-6) selon la table d'ordre de passage (non relevés par le contrôle
automatique s'ils sont seulement cités ici ; à inscrire par la coordination) :

- `src/core/studio/simulation.ts` (COORD ; aussi dans la fiche R) — seulement les passages de stu-T1
- `src/renderer/features/studio/ViewsPhasesEditor.tsx` (COORD : `UC08.vues-studio`, `UC09.phases-studio`, `UC09.date-suggeree` ; aussi dans la fiche R) — seulement les passages de stu-T1
- `src/renderer/features/studio/MethodViewer.tsx` (COORD : `UC38.origine-visible`) — seulement les passages de stu-T1, T3
- `src/renderer/features/studio/StudioPage.tsx` (COORD ; U : `ERGO.gains-rapides`, `ERGO.ecrans-prioritaires`) — seulement les passages de stu-T2, T3, T6
- `src/renderer/features/studio/CreateDialogs.tsx`, `src/renderer/features/studio/PackDialogs.tsx`, `src/renderer/features/studio/labels.ts`, `src/renderer/features/studio/studio.css` (COORD) — seulement les passages de stu-T1, T2, T3, T6
- `src/renderer/features/studio/DraftEditor.tsx` (COORD ; AP T11) — seulement les passages de stu-T5, T7
- `src/core/contracts/api/studio.ts`, `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts` (COORD, journal des contrats) — seulement les passages de stu-T4, T5, T6
- `src/core/domain/migration.ts` (COORD) ; `src/core/domain/method-validation.ts` (COORD ; aussi dans la fiche R) — seulement les passages de stu-T4, T7
- `src/core/contracts/method.ts` (COORD, journal des contrats ; option A retenue) — seulement les passages de stu-C1, stu-T7
- `src/renderer/features/studio/ModulesEditor.tsx` (COORD : `UC17.blocs-studio`) — seulement les passages de stu-T7
- `src/core/journal/action-labels.ts` (COORD) — seulement les passages de stu-T3
- `src/backend/modules/core/methods.ts`, `src/backend/modules/core/project-migration.ts`, `src/backend/modules/core/migrations.ts`, `src/backend/modules/core/handlers.ts`, `src/backend/modules/core/phases.ts`, `src/backend/modules/core/projects.ts` (file `core/**` avec UC08) — seulement les passages de stu-T3, T4, T5
- `src/backend/modules/studio/packs.ts` (COORD) — seulement les passages de stu-T3, T6
- `src/renderer/features/projects/NewProjectWizard.tsx`, `src/renderer/features/projects/MigrationPanel.tsx`, `src/renderer/shell/menu/usePreferences.ts` (U) — seulement les passages de stu-T4, T7, par demande à U
- `src/renderer/features/packs/LibraryPage.tsx` (G) — seulement les passages de stu-T2, par demande
- `tests/unit/studio-simulation.test.ts`, `tests/unit/risks.test.ts`, `tests/integration/studio.test.ts`, `tests/e2e/studio.spec.ts` (`:101, 206-230, 278-280`), `tests/unit/migrations-frozen.test.ts` (COORD) — seulement des cas ajoutés
- `docs/guide/**` (file UC08) — seulement les pages des tranches

Lignes de registre à transférer de COORD à STU : `UC12.simulation`, `UC13.studio-publication-packs` (et `UC09.phases-studio`
si R et COORD l'acceptent) ; lignes nouvelles : `UC04.methodes-pretes`, `UC04.elements-depart`, `UC09.jalons-studio`,
`UC12.simulation-jalons`, `UC13.boutons-droits`, `UC13.export-anonyme`, `UC13.brouillon-conflit`, `UC13.partage-import`,
`UC14.migration-copie`. **Restent à COORD** : `UC07.studio-types-champs`, `UC08.vues-studio`, `UC08.sections-studio`,
`UC10.studio-workflows`, `UC10.modeles-workflow`, `UC11.saisie-formules`, `UC11.ecarts-formules`, `UC12.regle-formulaire`,
`UC13.impact-documentaire`, `UC13.emplacements-packs`, `UC38.origine-visible`, `UC09.date-suggeree`. Hors zone :
`src/core/methods/builtin/**` et `tests/unit/builtin-frozen.test.ts` (rien à changer : Q-STU-6), `src/core/access/**`,
`documents/**`, `sync/**`, `src/backend/modules/packs/**` (G), `tests/e2e/phases.spec.ts`.

## 6. Demandes au coordinateur

| Id | Statut | Objet | Bloque |
|---|---|---|---|
| STU-1 | accepté (REP-20261023-STU-SAV-PIL-SEC §1.1) | Insérer la rangée n° 20 (§2) dans `POINTS_A_VALIDER_LICENCE.md` et la transmettre au propriétaire, avec la portée réelle d'un repli (§2 : la version 1.0.0, les projets épinglés, les copies et packs exportés gardent la mention) et la mise en forme [P] (mention courte dans le nom, complète en description) | rien (mention retirée par nouvelle version si avis défavorable) |
| STU-2 | accepté (REP §1.2) | Moment A : inscrire la zone §5 et les lignes ; moment B avec U pour l'écran « Méthodes » (`ERGO.ecrans-prioritaires`) | toute construction |
| STU-2b | tranché (REP §1.3) : passages conditionnels ; transferts de `UC12.simulation`, `UC13.studio-publication-packs`, `UC09.phases-studio` refusés | Contrôle automatique sur la v3 (`check-overlaps --chantier STU --base origin/claude/cool-curie-c6snmd`, 2026-10-23) : 0 bloquant, 38 « à examiner » ; les fichiers partagés sont cités comme passages conditionnels (« seulement les passages de… »). Décisions de registre attendues : `simulation.ts`, `method-validation.ts`, `ViewsPhasesEditor.tsx`, `core/phases.ts` restent dans la zone du chantier R (actif) : passage partagé ou retrait ; `LibraryPage.tsx` (G) ; `docs/guide/**` (S) ; `NewProjectWizard.tsx`, `MigrationPanel.tsx`, `shell/menu/**` (U) | T1, T2, T4, T7 |
| STU-3 | accepté, option A ; contrat écrit par STU en tranche `stu-C1` avant stu-T3a (REP §1.4) | Contrats : éléments de départ, option A `modules.starter` ou B `formatVersion` 2 (avant le gel des versions 1.0.0, T3, T7) ; `toKey`, filiation, `from_key`/`to_key` (T4) ; `baseChecksum` facultatif (T5) ; rédaction par la coordination ou délégation avec relecture | T4, T5, T7 |
| STU-4 | reporté au contrat de la grille (REP §1.5) | Ligne « Méthodes » de la grille, deux options : (A) Voir = consulter, exporter, lire les packs ; Modifier = brouillons et packs (`packs.create`) ; publier, déprécier, remettre, importer (`methods.importDefinition`, `studio.importPack`, `packs.import`, ajout depuis la bibliothèque) réservés à l'Administrateur par une case « Publier » ou par la ligne administrateur (la grille n'a que Aucun/Voir/Modifier) ; (B) `packs.import` dans Modifier. Recommandé : A (REV-ST-2 « importer pour l'Administrateur »). Pas de case « seulement ce qui le concerne » ; réglages `modules.finance` d'une méthode sur cette ligne | T2 |
| STU-5 | transmis à SD (REP §1.6) | À SD : (a) avancer T7 (packs) ; (b) modèle de document utilisable par un projet dont la méthode descend de celle du modèle ; (c) conflit « brouillon de méthode » au rejeu ; (d) mécanisme de publication connectée réutilisable | T6 (packs), T4 (fin), T5 (équipe) |
| STU-6 | accepté (REP §1.7) | Places de STU dans les files `core/**` et `docs/guide/**` | guide de T1, T3 ; T4, T5 |
| STU-7 | accepté en passages C-3 (REP §1.8) | À U : étape « Éléments de départ » de l'assistant ; report du tableau de bord personnel à la migration ; `MigrationPanel.tsx` | T7, T4 |
| STU-8 | accepté comme règle technique (REP §1.9) | Règle de mise à niveau en équipe (le point d'abord) et message d'un point plus ancien | T3, T4, T5, T6, T7 |
| STU-9 | tranché : `ap-T11`, `stu-T5`, `stu-T7` dans l'ordre de leur moment A (REP §1.10) | À AP et SEC : AP T11 et stu-T1/T5 touchent `DraftEditor.tsx` et `methods.updateDraft` (ordre à fixer) ; nouvelles alertes de simulation visibles dans l'inspection des extensions (`extensions/service.ts:452`, `core/extensions/plan.ts:163`, SEC) ; méthode d'une extension importée par `studio.importPack` (`extensions/service.ts:779`) non partagée en équipe ; une extension qui apporterait une méthode `pret.*` sera refusée par la réservation | T1, T3, T5, T6 |
| STU-10 | accepté : fonction unique du module d'accès, écrite par PIL ou UC08 (REP §1.11) | À PIL : réutiliser le prédicat « lit chaque élément du projet » (D-PIL-2) pour la migration | T4 |
| STU-11 | accepté en partie : report dans `DECISIONS.md` fait ; `QUESTIONS.md` et `ECHELLES.md` reportés (REP §1.12) | Reporter dans `DECISIONS.md` (et `QUESTIONS.md`, canal unique P-10) les réponses Q-STU-1 à Q-STU-7 avec le texte des questions (annexe A) ; noter leurs effets : écart au plan (avis juridique avant construction), dérogation à R-06 pour les méthodes prêtes à l'emploi, précision de REV-RE-5 c ; faire mettre à jour `ERGO.echelles-seuils` et le statut de `docs/ergonomie/ECHELLES.md` (U ou coordination) | avant le moment A |
| STU-12 | transmis à SD (REP §1.13) | Placer dans la file de SD les demandes STU-5 b (dépendance dure de stu-T4) et STU-5 c | fin de T4, partie équipe de T5 |
| STU-14 | nouvelle (moment A de stu-T3b) | Tour de file `docs/guide/**` pour la section « Méthodes prêtes à l'emploi » étendue aux huit méthodes (stu-T3b) ; à défaut, intégrer stu-T3b sans la section du guide (texte gardé dans la fiche) | intégration de stu-T3b |
| STU-20 | nouvelle (moment A de stu-T5a, 2026-10-25) | (1) Découpage de stu-T5 : `stu-T5a` (un poste, `UC13.brouillon-conflit` partie poste) prend le rang de `stu-T5` dans la file `core/**` (registre l. 605) et dans celle de `DraftEditor.tsx` (l. 607 ; `ap-T11` intégrée, sans commit en attente) ; `stu-T5b` (entre deux PC, publication connectée) attend STU-5 c/d chez SD ; le code de stu-T5a ne dépend pas de stu-T4 (vérifié par la relecture : `git apply --check` sur `5f80c27d^`, seul le journal de la fiche diffère) : l'intégrer après stu-T4 si celle-ci l'est, ou seule sinon ; (2) contrat : `baseChecksum` facultatif (64 caractères hexadécimaux) sur `methods.updateDraft`, ajout additif ; CONFLICT avec `details.currentChecksum` seul ; la valeur est retirée des paramètres par le gestionnaire avant toute écriture, donc jamais captée ni répliquée (aucune contrainte de mise à niveau) ; ligne de `docs/CONTRACTS.md` à écrire par la coordination ; un mécanisme déclaratif « paramètre local, non capté » dans la politique de capture serait plus propre (proposition, décision de la coordination) ; (3) signalement au responsable des droits (SEC ou PIL) : `methods.createDraft({ from })` rend le contenu d'un brouillon à un compte qui ne peut pas le lire (antérieur à stu-T5a, relecture F5) ; (4) cas versé à STU-5 c (SD) : deux PC qui modifient le même brouillon gardent des versions différentes (le dernier à écrire rejoue l'écriture reçue de l'autre), essai `stu-brouillon-conflit.test.ts` | intégration de stu-T5a |
| STU-19 | nouvelle (2026-10-25) | PIL-V intégrée (`access/service.ts`, `FULL_VIEW_WRITES`) : ajouter `projects.migrate` et `projects.revertMigration` à la liste (« changer la méthode ou la version du projet demande de voir tous ses éléments », REV-DR-8, fiche §4 stu-T4) ; une ligne dans un fichier de la file d'`access/service.ts` (PIL ou coordination) ; STU fournit l'essai `tests/integration/stu-migration-copie.test.ts` à étendre | fin de stu-T4 (droit) |
| STU-18 | nouvelle (moment A de stu-T4, 2026-10-25) | (1) Ordre : confirmer STU-17 (T2a au rang de T2) ou déroger pour placer stu-T4 avant stu-T2b ; (2) file `core/**` : confirmer que `uc08-ACCEPT` ne touche pas `core/{methods,project-migration,migrations,handlers,phases,projects}.ts`, et placer le passage de stu-T7 (STU-16 (1)) avant stu-T4 ; ordre proposé : ACCEPT (si chevauchement) → passage de T7 → T4 → T5 → `uc08-G1c` ; (3) réserver la migration `core.0011_method_derivation` (colonne `derived_from_key`, figée sur une version publiée par le déclencheur `method_versions_immutable`) ; `migrations-frozen.test.ts` reste à la coordination (`INTEGRATED` et `INTEGRATED_READS`) ; (4) tranche de contrat `stu-C2` (`toKey` sur `projects.migrationPlan` / `projects.migrate`, filiation dans `MethodVersionSummary`) dans la file des contrats, ligne de `docs/CONTRACTS.md` ; (5) avis de SD (sans passage de fichier) sur le rattrapage de la filiation depuis `events` (tronquée ou réduite) et l'empreinte des tables ; (6) le droit « voir tout le projet » attend PIL-V et le contrat D-SEC-4 : stu-T4 sera construite sans lui et le signalera | lancement de stu-T4 |
| STU-17 | nouvelle (moment A de stu-T2a, 2026-10-24) | Découpage de stu-T2 : `stu-T2a` (case « Exporter sans mon nom », `PackDialogs.tsx` seul, ligne `UC13.export-anonyme`) prend le rang de `stu-T2` (registre l. 604) ; `stu-T2b` (boutons selon les droits, ligne `UC13.boutons-droits`) garde ce rang avec les passages G et P (l. 611) et la condition du contrat de la grille | intégration de stu-T2a |
| STU-16 | nouvelle (moment A de stu-T7, 2026-10-24) | (1) Inscrire stu-T7 dans la file `core/**` (registre l. 603) pour brancher `starterBlockIssues` dans `moduleBlockIssues` (`core/methods.ts:179` : validation au Studio, avertissement à l'import, refus à la publication), et la placer par rapport à `uc08-ACCEPT` ; (2) tour dans la file `docs/guide/**` (le guide dit « un projet démarre vide ») ; (3) confirmer O-STU-10 avant l'intégration de stu-T3b et de stu-T7 | branchement du contrôle ; intégration de T7 |
| STU-15 | nouvelle (moment A de stu-T6, 2026-10-24) | (1) Ordre des tranches (registre l. 604 : `T1 → T3a → T3b → T7 → T2 → T4 → T6`) : permettre stu-T6 juste après stu-T3b, ou confirmer l'ordre ; (2) file des contrats (registre l. 606) : ajouter stu-T6 (champ facultatif `definition` de `PackPreview`, `contracts/api/studio.ts`, ajout additif) ; (3) `docs/CONTRACTS.md` §8 : une ligne pour stu-T6 et la ligne de stu-C1, intégré sans ligne au journal ; (4) droits : `methods.importDefinition` (groupe `methods`) remplace `studio.importPack` (groupe `studio`) pour l'import depuis un fichier : un compte délégué par « Studio (packs de méthodes) » perdrait cet import (à traiter avec STU-4) | lancement de stu-T6 |
| STU-13 | en attente d'une réponse | À AP (P-9) : le bloc `modules.starter` (stu-C1) n'est pas un bloc « non reconnu » ; le message de l'assistant d'administration qui l'annonce « non envoyé » devient inexact (revue du moment A de stu-C1, C7) | rien chez STU |

## 7. Questions au propriétaire

Posées et répondues le 2026-10-23 (§ Origine) : Q-STU-1 à Q-STU-7. Aucune autre en attente.

## 8. Points ouverts

- O-STU-1 : retour d'une copie vers la méthode d'origine : non permis par stu-T4 [P] ; à confirmer si un besoin apparaît.
- O-STU-2 : copies faites avant stu-T4 dont le journal a été tronqué (restauration ancienne) : sans filiation.
- O-STU-3 : fichiers modèles (Word…) d'exemple par méthode : tranche de SD, non demandée.
- O-STU-4 : limite d'en-cours Kanban, calculs entre éléments : écarts du noyau à ouvrir (`ECARTS.md`).
- O-STU-5 : recette humaine du Studio sous Windows 11 et à deux vrais PC : jamais faite ; aucun UC « vérifié » sans elle.
- O-STU-6 : avis juridique (STU-1) : si défavorable, nouvelle version de chaque méthode sans mention ; portée réelle du
  repli au §2 (la version 1.0.0, les projets épinglés, les copies et packs exportés gardent la mention).
- O-STU-7 : une copie importée d'un autre espace n'est pas une cible de changement de méthode (filiation non transportée).
- O-STU-8 : un poste qui refuse une opération que le point a déjà acceptée (méthode `pret.*` falsifiée, sonde S7) garde une
  divergence durable avec le point ; la fiche l'accepte comme limite ; décision à confirmer par la coordination ou par SD.
- O-STU-10 : stu-T3a est intégrée avec l'ancien contenu de `pret.iterations_courtes`, `pret.flux` et `pret.cycle_v` en 1.0.0 ;
  stu-T3b change ce contenu **sous le même numéro** (accepté par la coordination le 2026-10-24 : « livre ce correctif dans
  stu-T3b »). Sans danger tant qu'aucun espace réel ne porte l'assemblage du 2026-10-24 au soir. Sinon, un poste à l'ancien contenu
  et un point au nouveau se refuseraient mutuellement l'ajout (contrôle « falsifiée » au rejeu) : il faudrait alors publier ces
  trois corrections en **1.0.1** et rétablir les 1.0.0 intégrées. À confirmer par la coordination avant l'intégration de stu-T3b.
- O-STU-11 : l'export d'un pack d'éléments de la bibliothèque (`features/packs/LibraryPage.tsx:208`, zone G) n'a pas la case
  « Exporter sans mon nom » ; REV-ST-3 g la couvre-t-elle aussi ? À traiter avec le passage de stu-T2b sur ce fichier si oui.
- O-STU-12 : marqueur de format du bloc `modules.starter` : le contrat (stu-C1) exige un marqueur pour tout changement de sens,
  sans en réserver le nom ; une version présente ne peut donc pas reconnaître un bloc d'un format plus récent. Proposition :
  réserver `format` (absent = 1) dans une tranche de contrat, et signaler un problème si `format` est supérieur.
- O-STU-13 : poste plus ancien que le point (règle STU-8 « le point d'abord ») : une opération `projects.migrate` avec `toKey`
  rejouée sur un poste qui a stu-C2 mais pas stu-T4 est refusée (UNSUPPORTED, message « mettez ce poste à jour ») et inscrite
  en échec dans les réceptions ; elle n'est pas rejouée après la mise à jour du poste (même nature qu'un poste d'avant stu-C2,
  refus du schéma strict). À décider avec SD avant l'intégration de stu-T4 : capacité de synchronisation, ou rejeu d'une
  réception en échec après mise à jour.
- O-STU-9 : « valeurs d'exemple » ne peut pas être marqué dans les blocs de modules (risques, budget, réunions) : le contrat
  n'a pas de champ de description pour ces blocs ; seule la description de la méthode et des types porte la mention.

## 9. Modèle et effort des agents (tableau de `docs/chantiers/README.md`)

| Tâche | Modèle, effort |
|---|---|
| Fiche, révision | Opus 5.5, xhigh |
| Relecture hostile (fiche, code, contenu des méthodes ; tient lieu de validation du contenu, Q-STU-7) | Opus 5.5, xhigh |
| Construction (T4, T5 : accès aux données, au moins high) ; rédaction du contenu des méthodes | Opus 5.5, high |
| Sondes, reproduction | Opus 5.5, medium |
| Guide, registre, notes | Sonnet 5.5, medium |
| Relevés mécaniques | Sonnet 5.5, low |

## 10. Suite de la relecture hostile de la v1

| Constat | Suite en v2 |
|---|---|
| B1 avis juridique avant construction ; clés `scrum`/`kanban` | Q-STU-1 répondue (mention tout de suite) ; clés neutres `pret.*` ; essai étendu à toutes les chaînes ; écart au plan écrit (§2) |
| B2 un seul type de réunion (REV-RE-5 c) ; cycle documentaire (R-07) | Q-STU-5 répondue ; type Document par REV-PI-4/D-Q1 et Q-STU-3 |
| M1 modèles de documents bloqués après changement de clé | §1.2, stu-T4, STU-5 b ; limite écrite |
| M2 conflit de brouillon à deux PC | stu-T5 réécrite, STU-5 c, estimation relevée |
| M3 méthodes importées déjà répliquées | §1.2 corrigé ; stu-T6 dans la zone STU ; packs seuls à SD |
| M4 simulation sans gravité « erreur », zéro alerte exigé | critère « zéro alerte » ; règles redéfinies ; `phases@1.0.0` protégée |
| M5 postes et point de versions différentes | bibliothèque par `importDefinition` (définition complète) ; STU-8 pour T4/T5 |
| M6 chevauchement PIL, UC08 | prédicat de PIL réutilisé (STU-10) ; essai de droits laissé à PIL |
| M7 zone contraire à P-1 ; U oublié | §5 réécrit ; lignes restant à COORD listées ; moment B avec U |
| M8 effets oubliés de stu-T4 | annulation, historique, tableau de bord, filiation dans le pack, concordance, fichiers ; 12 à 16 h |
| M9 contenu métier relu par IA seulement | Q-STU-7 répondue : relecture par IA suffit |
| m1 à m12 | §1.1 corrigé ; rangée n° 20 ; sources citées ; essais T2 renforcés, LibraryPage ; essai de garde des sélecteurs ; Q-STU-6 ; exception Kanban écrite ; options de STU-4 ; T2 après la grille, T7 chez U ; titre §5 exact, contrôle à relancer ; AP T11 et SEC (STU-9) ; `phases.spec.ts` et `packs/**` hors zone, UC-07 retiré |

### Relecture de la v2

| Constat | Suite en v3 |
|---|---|
| B1 espace `pret.*` non réservé, « Nouvelle version » ouverte | réservation dans le noyau et le Studio, « Nouvelle version » masquée, essais négatifs (stu-T3) ; « aucune API nouvelle » retiré |
| M1 origine par empreinte impossible avec les résumés | origine déduite du préfixe réservé ; Journal ; assistant (U, STU-7) |
| M2 ajout d'une version dépréciée ou en conflit | dialogue à états, « Remettre en service », essais |
| M3 éléments de départ après le gel ; schéma strict | contrat avant le gel ; option `modules.starter` tolérée par les versions plus anciennes ; STU-8 étendue ; essai N−1 |
| M4 nom > 120 caractères ; repli inexact | mention courte (≤ 105, essai), mention complète en description, nom de copie sans parenthèse ; portée réelle du repli écrite |
| M5 noms nus dans la zone | chemins complets, fichiers partagés listés, contrôle relancé |
| M6 décisions sans trace hors fiche | annexe A (questions et réponses) ; STU-11 |
| M7 filiation dans le pack | retirée ; limite O-STU-7 |
| M8 droit de créer les éléments de départ | dépendance REV-DE-3 b ; validation des valeurs ; échec partiel décrit et essayé |
| m1 à m8 | sept réponses ; UC-08 (fichier) ; masquage de stu-T3 par `permissions.ts` ; éléments cochés par la méthode ; `risks.test.ts` et essais du Studio en partagés, éditeur des éléments listé ; limite des extensions (STU-9) ; ajout hors ligne en double essayé ; `ECHELLES.md` (STU-11) |

### Relecture de la v3

| Constat | Suite en v3.1 |
|---|---|
| M1 réservation dépendante de la version de bibliothèque au rejeu | contrôle complet à l'appel local seulement ; au rejeu, refus du seul cas falsifié ; essais N−1 |
| M2 refus du point attendu dans le dialogue | parcours réel du refus (liste des refus, état « en conflit avec le point ») |
| m1 `modules.starter` incomplet | validation dans `validateMethodDefinition`, identifiant réservé, `ModulesEditor.tsx` et `method.ts` en partagés |
| m2 trous de l'origine déduite | état « clé déjà utilisée », affichage selon l'empreinte, branche `createDraft` alignée sur `builtin.` |
| m3 rangée n° 20 | réécrite avec la forme retenue ; portée du repli portée par STU-1 |
| m4 droit calculé avant le projet | étape après `projects.create` |
| m5 estimation | 17 à 20 h partout |
| m6 fichiers omis | `action-labels.ts`, `ModulesEditor.tsx` ; extensions `pret.*` dans STU-9 |
| m7 STU-2b | réécrite (résultat v3 seul, décisions de registre attendues) |

### Relecture hostile du code de stu-T3a (2026-10-24, sur `9651b371`)

Verdict : « approuvable après corrections », aucun bloquant, 5 majeurs et 11 mineurs ; corrections de contenu faites avant
le gel des 1.0.0 (empreintes ré-épinglées).

| Constat | Suite |
|---|---|
| M1 écran et guide annoncent les éléments de départ | « prévus ; leur proposition à la création d'un projet arrive dans une prochaine version » ; guide : « un projet démarre vide » (stu-T7) |
| M2 Cycle en V : tests contrôlés par phase | contrôles sur tout le projet filtrés par niveau ; au moins un test de validation réussi à la recette ; niveau obligatoire sans valeur par défaut ; tests préparés en miroir (livrables des phases Exigences et Conception) ; essai d'intégration |
| M3 Étapes : pas de décision à chaque fin d'étape | deux phases d'exemple « Étape de livraison 1 et 2 », chacune décidée par le comité (produits de l'étape, aucun problème remonté, justification tenue à jour) ; essai |
| M4 prérequis qui ne vérifient pas la nature du document | condition « validé et de la nature attendue » (Kanban, Cycle en V, Étapes : plan de projet) ; amélioration « en essai » seulement ; essais Kanban et Cycle en V |
| M5 essais manquants | e2e : assistant sans méthode prête avant ajout, onglet Réunions (type de la méthode), projet Cycle en V, Olga observatrice sans « Ajouter » ; intégration : poste B à bibliothèque ancienne qui reçoit puis crée un projet, jalon refusé puis accepté ; S8 écrit comme limite |
| m6 état « en conflit avec le point » | écrit comme limite (§4, O-STU-8) |
| m7 écarts fiche/code | fiche alignée (« Nouvelle version » refusée pour toute `pret.*`) ; refus de `createDraft` levé au rejeu ; publication d'un ancien brouillon `pret.*` : limite |
| m8 marque dans le nom et la clé d'une copie par l'API | fonction commune `copyName` (`core/studio/library.ts`) pour le noyau et l'écran ; essai |
| m9 messages du dialogue de création | préfixes réservés cités ; explication de copie pour une méthode prête à l'emploi |
| m10 défauts du dialogue | états « Lecture… » et « État inconnu » ; texte sur le droit réglable ; « Remettre en service » selon `methods.reinstate` ; nom accessible commençant par le libellé visible ; badge hors du titre |
| m11 Scrum | lancement compte prêts, commencés et terminés ; « Sprint 1 » sans objectif prérempli ; acceptation sans commentaire obligatoire ; durée de sprint 30 jours au plus ; champ « Incrément » du sprint ; accords au masculin. Rôle « Développeurs » non ajouté : un rôle cité par aucune phase est une alerte de simulation (zéro exigé) |
| m12 Kanban | champ « Échéance » distinct de « Fin » (durée de traversée) ; limite d'en-cours sans valeur par défaut |
| m13 Étapes | « Problème » sans le trait « change » (ne vaut plus demande de changement approuvée) ; responsable du traitement distinct de l'émetteur ; produits contrôlés à la clôture |
| m14 vocabulaire propre au manuel | « lettre de mission », « rapport d'écart hors tolérance », « Lancement accepté », « Préparation », « Plan approuvé », « Clôture approuvée », comité sans composition imposée ; question (5) ajoutée à la rangée n° 20 |
| m15 types de réunion de départ | « Comité de lancement » de type comité (Cycle en V, Étapes) |
| m16 essai unitaire | témoin tautologique retiré ; complétude point par point partielle (états, règles) : couverte par les essais d'intégration sur projet réel ; marquage « exemple » des blocs de modules impossible (O-STU-9) |

### Relecture hostile du contenu de stu-T3b (2026-10-24, sur `9b9674df`)

Verdict : « approuvable après corrections », aucun bloquant, 5 majeurs et 7 mineurs (sondes S1 à S10 sur application réelle).

| Constat | Suite |
|---|---|
| M1 Hybride : réalisation passée sans itération | « Au moins une itération est terminée » (Hybride et Agile) |
| M2 jalons de fin vrais à vide, nature non vérifiée | Hybride : procès-verbal de recette et bilan de projet exigés ; Agile : guide utilisateur exigé à la clôture |
| M3 Management de projet : « Livrables acceptés » vrai sans livrable, lot abandonné compté | au moins un livrable accepté ; lots non abandonnés ; procès-verbal d'acceptation exigé |
| M4 Services : mise en service sans changement autorisé, pas d'échec ni de retrait | « Démarrer » une mise en production exige le changement ; au moins un changement clos après revue ; états « Retiré » et « Échoué, retour arrière » ; essai positif et négatif |
| M5 essais trop faibles | essai générique « projet vide : aucun jalon validable directement » sur **les huit méthodes** ; essais Services et charge d'Hybride ; e2e : projet Hybride. Tous en échec sur le contenu précédent (vérifié) |
| m6 trait `change` sur le changement d'exploitation | retiré (comme m13 de stu-T3a) |
| m7 élément de départ qui contourne « Convenir » | cible non préremplie |
| m8 affectation au demandeur | champ « Responsable du changement » / « Responsable de l'instruction » (Services, Management) |
| m9 « standard : préautorisé » contredit le cycle | transition « Autoriser (changement standard) » sans évaluation, plan de retour exigé ; description réécrite |
| m10 charge des actions d'Hybride non comptée | type `action` ajouté au bloc charge |
| m11 vocabulaire des manuels | phases de Services renommées (« Préparation du service », « Mise en œuvre ») ; reste porté par la question (5) de la rangée n° 20 |
| m12 promesses non contrôlées | mesure constatée exigée pour chaque engagement convenu ; charte exigée à l'initialisation ; enseignement « écarté » ne compte plus ; rapport de clôture exigé |

**Correction après livraison de stu-T3a** (non intégrée, aucun espace ne porte ces versions) : l'essai générique a trouvé le même
défaut dans trois de ses méthodes — Scrum (« Sprints », « Clôture »), Kanban (« Fonctionnement »), Cycle en V (« Réalisation »,
« Intégration ») validables sur un projet vide. Ajouts : au moins un sprint terminé, notes de version validées à la clôture ; au
moins une carte terminée ; au moins un test unitaire, puis d'intégration, réussi. Empreintes ré-épinglées.

### Relecture hostile du code de stu-T7 (2026-10-24, sur `a899a4f8`)

Verdict : « approuvable après corrections », aucun bloquant, 3 majeurs et 8 mineurs (sondes unitaires, d'intégration et e2e).

| Constat | Suite |
|---|---|
| M1 étape 3 fermée sans avertir, saisie perdue ; Échap pendant la création | fermeture impossible pendant la création ; Échap, croix ou fond avec des éléments cochés non créés → confirmation ; « Passer cette étape » sans modification → sans confirmation ; e2e |
| M2 champ obligatoire vide envoyé, raison perdue | contrôle des champs demandés avant tout envoi (« Obligatoire. », `aria-invalid`, focus) ; problèmes du noyau affichés et reliés au champ ; bandeau du nombre d'échecs ; focus sur le premier échec ; e2e |
| M3 éditeur qui perd un élément ou une propriété d'une version future | modification sur place (`starterRows`, `withStarterItems` dans `core/studio/starter-items.ts`) : élément illisible conservé (retirable), propriétés inconnues du bloc et des éléments gardées ; essai unitaire |
| m1 le noyau publie un bloc invalide ; guide trop affirmatif | limite assumée (STU-16) ; guide : « au Studio », import par fichier non contrôlé |
| m2 propriété future : publication bloquée sans correction possible | bouton « Retirer ces propriétés » sur l'élément (clé gardée) |
| m3 réunion avec phase rattachée à la phase courante | `thenPhase` : phase donnée par `items.update` après `meetings.schedule` ; essai d'intégration *(remplacé le 2026-12-07 par `meetings.schedule` avec `phase`, un seul appel : MANDAT-AUTONOMIE L1-B, CH-325)* |
| m4 élément « hors phase » indistinct | option « Hors phase (transverse) » au Studio ; « hors phase » dans l'assistant |
| m5 écritures parasites | `checked` absent quand coché ; liste vide retirée (un « non » explicite d'une case oui/non reste une valeur) |
| m6 définition relue pendant l'étape 3 | définition figée au moment de `projects.create` |
| m7 « Enregistrer et fermer » saute l'étape 3 | non proposé quand la méthode a des éléments de départ |
| m8 essais et accessibilité | libellé « <champ> — <élément> » ; bandeau d'erreur de l'éditeur sans `role="alert"` ; types exigeant une référence non proposés ; e2e « date manquante », « Échap » ; guide modifié en attente du tour STU-16 (2) : à retirer de l'intégration si le tour n'est pas accordé. Non couverts par un essai : droits `no`/`partial` à l'écran (mêmes fonctions que les autres écrans), réessai à l'écran (couvert en intégration) |

### Relecture hostile du code de stu-T6 (2026-10-25, sur `12420855`)

Verdict : « approuvable après corrections », 1 majeur et 7 mineurs.

| Constat | Suite |
|---|---|
| M1 compte limité au groupe Studio : import refusé (régression) | droit lu à l'ouverture (`isAllowed('methods.importDefinition')`) ; sans lui, repli sur `studio.importPack`, avec un bandeau avant l'import et « sur ce poste seulement, non partagée » après ; essai d'intégration du compte limité |
| m2 message « onglet Modules » faux | « configurations de modules à revoir (signalées dans les projets et dans une copie de la méthode) » |
| m3 taille 4 à 5 Mio | limite écrite (§4 stu-T6) |
| m4 refus au point d'un contenu différent | limite écrite (§4 stu-T6, comme O-STU-8) |
| m5 définition renvoyée pour un pack invalide | renvoyée seulement sans erreur ; essai |
| m6 phrase du contrat trompeuse | « facultative par précaution : l'écran sait s'en passer » |
| m7 essais fragiles | e2e : `sync.journal` au lieu de la table interne ; renvoi seulement pour le motif `not-registered` ; intégration : cas « déjà présente », « réservé », pack invalide, compte limité. Non fait : `try/finally` de l'e2e (nettoyage en cas d'échec seulement) |
| m8 « alerte(s) » hors du diff | inchangé (antérieur, hors tranche) |

### Relecture hostile du code de stu-T7-b (2026-10-25, sur `901e2896`)

Verdict : « approuvable après corrections », 1 moyen et 5 faibles.

| Constat | Suite |
|---|---|
| 1 élément illisible qui bloque la publication et masque les autres problèmes | décidé : un élément illisible (forme plus récente) est ignoré et conservé, comme à la lecture ; les éléments lisibles sont contrôlés un par un, chemins à l'indice d'origine ; texte de la carte « illisible » de l'éditeur aligné ; essai |
| 2 marqueur de format non réservé | O-STU-12 (tranche de contrat à demander) |
| 3 historique de l'import différent au rejeu | le contrôle s'applique partout ; seul le refus de `publish` est levé au rejeu (avertissements identiques) |
| 4 accords et message de refus | singulier et pluriel de l'éditeur, « Aucun élément de départ » dans la bibliothèque ; refus « Les éléments de départ contiennent des erreurs… » quand seuls eux sont en cause |
| 5 doublon défensif | boucle des validateurs de modules : `starter` sauté |
| 6 navigation vers une valeur interdite | carte de l'élément identifiée (`studio-modules-starter-items-<i>`) |

### Relecture hostile du code de stu-T4 (2026-10-25, sur `73f31266`)

Verdict : « approuvable après corrections », 3 majeurs et 7 mineurs (sondes).

| Constat | Suite |
|---|---|
| M1 rattrapage de 0011 : mauvaise source pour une clé réutilisée | rattrapage version par version (égalité exacte, index `events_entity`, dernier `draft_created`) ; héritage seulement par une nouvelle version de la même clé ; essai (clé réutilisée, version importée) |
| M2 version importée sous la clé d'une copie proposée et acceptée | la version cible doit porter elle-même la filiation (noyau `targetKey`, écran par version) ; essai |
| M3 état des phases incohérent après passage, annulation, nouveau passage | état des phases (`project_phases`) dans l'instantané, rendu à l'annulation ; essai du scénario exact (échoue avec l'ancien code, vérifié) |
| m4 brouillon intermédiaire : écran et noyau en désaccord | écran : filiation calculée brouillons compris ; limite : un brouillon intermédiaire supprimé rompt la filiation (noyau et écran refusent alors) |
| m5 messages qui ne nomment pas la méthode | plan (type ou phase absents de « la méthode « … » v… ») et version dépréciée nommés ; **non fait** : textes de l'historique (`history-text.ts`, zone U : « Version de méthode a → b ») |
| m6 modèles de documents touchés non listés | **limite** : avertissement générique seulement (la liste des modèles d'une méthode relève des documents, zone SD ; à reprendre avec la réponse à STU-5 b) |
| m7 performance de 0011 | réglée par M1 (égalité exacte, index) |
| m8 `role_assignments` hors plan et instantané | **limite** (déjà vraie pour une migration de version) : un rôle retiré par la copie reste attribué |
| m9 essais manquants | ajoutés : valeurs perdues confirmées, version importée refusée, phases (deux scénarios), annulation répliquée et nouveau passage en équipe, lignes répliquées identiques sur A, B et le point (hors horodatages et `event_seq`, voir ci-dessous). Non fait : lecteur partiel (PIL-V, accepté) |
| m10 limites | gardées (STU-5 b, tableau de bord personnel, O-STU-13, O-STU-2) |

Constat incident, antérieur à stu-T4, pour SD : au rejeu, l'heure d'écriture (`created_at`, `published_at`, `at`) d'une
version de méthode ou d'une migration peut différer d'une milliseconde entre postes et point, et `project_migrations.event_seq`
est le numéro local du journal de chaque base : `replicatedFingerprints` diffère donc sur `method_versions` et
`project_migrations` même sans stu-T4 (essai d'équipe de stu-T4 : comparaison hors de ces colonnes).

### Relecture hostile du code de stu-T5a (2026-10-25, sur `21b07966`)

| Id | Gravité | Constat | Suite |
|---|---|---|---|
| F1 | majeur | `baseChecksum` capté dans l'opération : un poste plus ancien la refuse, puis publie son ancien brouillon (même version publiée, deux contenus) | corrigé : retiré des paramètres par le gestionnaire avant toute écriture, jamais capté ; essai sur `sync_ops.params` (mutation vérifiée) ; STU-20 (2) |
| F2 | majeur | « Publier… » sans modification locale publiait la version enregistrée ailleurs, jamais vue à l'écran | corrigé : relecture et comparaison de l'empreinte à l'ouverture et à la confirmation, choix ouvert sinon ; e2e (mutation vérifiée) ; course résiduelle entre relecture et publication (`baseChecksum` sur `methods.publish` : stu-T5b) |
| F3 | majeur | Guide et essai affirmaient la convergence entre deux PC ; le dernier PC à écrire garde sa version | corrigé : limite écrite dans le guide et la fiche, assertion de la limite dans l'essai, cas versé à STU-5 c (STU-20 (4)) |
| F4 | mineur | Sur un poste, rien ne modifie aujourd'hui un brouillon ouvert (instance unique, verrou, synchronisation à la demande) | texte : protection préventive (guide, e2e) ; l'e2e simule l'écriture par le pont, ce n'est pas un parcours réel |
| F5 | mineur | `details.current` rendait le contenu sans contrôle de lecture | corrigé : `currentChecksum` seul, l'écran relit par `methods.get` ; fuite antérieure par `createDraft({from})` signalée (STU-20 (3)) |
| F6 | mineur | Copie en deux appels : brouillon orphelin en cas d'échec, erreur cachée derrière la fenêtre | corrigé : brouillon retiré au mieux, erreur affichée dans la fenêtre |
| F7 | mineur | « celui-ci reprend l'autre version » ambigu | corrigé : « le brouillon ouvert ici reprend l'autre version », libellé complet |
| F8 | remarque | « Décider plus tard » non décrit | corrigé (fenêtre et guide) |
| F9 | remarque | Deux messages après une copie | corrigé : un seul message ; pas de lien vers le nouveau brouillon (catalogue) |
| F10 | remarque | Brouillon publié ou supprimé ailleurs : pas de copie proposée | reporté à stu-T5b |
| F11 | remarque | Brouillon `pret.*` (rejeu d'un poste ancien) : copie non « nouvelle version » | corrigé : bouton de copie absent pour une clé `pret.` |
| F12 | remarque | Essais incomplets (prendre, plus tard, publication, lecture de B) | corrigé sauf « Décider plus tard » (sondé par la relecture, P2) |
| F13 | remarque | Verdict de l'outil absent du journal | corrigé |
| F14 | remarque | Ordre de la file : stu-T4 avant stu-T5 | STU-20 (1) |

### Relecture hostile du code de stu-T4-c (2026-10-25, sur `1700be9b`)

| Id | Gravité | Constat | Suite |
|---|---|---|---|
| F1 | majeur | La portée `dashboard:<clé>` vaut pour tous les projets du compte sur la copie : un projet déjà sur la copie voyait son tableau de bord changé, et l'annulation n'y revenait pas ; texte « vos autres projets gardent la leur » faux | corrigé : reprise seulement si aucun projet de l'espace n'utilise la copie ; texte exact ; annulation qui garde la disposition écrite (écran, guide) ; second e2e (mutation vérifiée) |
| F2 | mineur | À version égale (copie 1.3.0 d'une 1.3.0), aucun bandeau | corrigé : version vue marquée `+reprise`, jamais égale à une version |
| F3 | mineur | Clé de copie longue (portée de plus de 90 caractères) : reprise annoncée puis refusée, cause jetée | corrigé : condition `uiScopeSchema` comme au tableau de bord ; raison montrée dans le message |
| F4 | mineur | e2e sans garde de « copiée, jamais déplacée » ni du cas déjà utilisé | corrigé : disposition d'origine vérifiée après annulation ; second e2e |
| F5 | mineur | Guide : stu-T4 « intégré » sans ses limites, STU-19 absent, source du tableau | corrigé |
| F6 | mineur | Pas d'entrée de livraison au journal | corrigé (ci-dessous) |
| F7 | remarque | Guide sans les conditions (copie non utilisée, mode « poste ») | corrigé |
| F8 | remarque | Nouveau passage après annulation : disposition déjà copiée gardée | accepté (la copie est alors utilisée ou garde la disposition reprise ; « Revenir à la méthode » la retire) |
| F9 | remarque | Disposition de la copie arrivée pendant le passage (synchronisation du même compte) écrasable | accepté (fenêtre très courte, la synchronisation ne tourne pas pendant le dialogue) |
| F10 | remarque | « cette méthode » ambigu | corrigé : « la méthode actuelle » |

## Annexe A — Questions posées au propriétaire le 2026-10-23 et réponses (mot pour mot)

Posées par la session STU (outil de question à choix), options recommandées en premier.

1. « ITIL, PRINCE2 et PMBOK sont des marques déposées. En attendant l'avis d'un juriste, quel nom affiche-t-on pour les
   méthodes fournies ? » — options : « Noms neutres (Recommandé) », « Mention tout de suite » (« Ex. « Gestion par étapes
   (inspirée de PRINCE2®, marque de PeopleCert, non affiliée) ». Plus parlant, mais risque juridique tant que l'avis
   manque. »), « Prendre une licence ». **Réponse : « Mention tout de suite »** (Q-STU-1).
2. « Quelles méthodes complètes faut-il fournir ? (toutes avec actions, décisions, réunions, documents, risques, budget,
   charge, phases et jalons) » — options : « Les huit (Recommandé) », « Seulement les 4 citées », « Les 4 citées + Kanban
   et V ». **Réponse : « Les huit (Recommandé) »** (Q-STU-2).
3. « Le 27 septembre, vous aviez demandé qu'aucun seuil ne soit figé dans les méthodes fournies. Les nouvelles méthodes
   complètes peuvent-elles contenir des valeurs d'exemple (échelles des risques, alerte budget à 90 %, charge en jours) ? »
   — options : « Oui, marquées exemple (Recommandé) », « Non, modules vides ». **Réponse : « Oui, marquées exemple
   (Recommandé) »** (Q-STU-3).
4. « Pour être « opérationnel tout de suite » : à la création d'un projet, la méthode doit-elle proposer quelques éléments
   de départ (ex. « Rédiger la charte de projet », « Réunion de lancement ») ? » — options : « Oui, décochables
   (Recommandé) », « Non ». **Réponse : « Oui, décochables (Recommandé) »** (Q-STU-4).
5. « Le 20 octobre vous avez acté « un seul type de réunion fourni, 3 exemples au Studio ». Une méthode complète (ex. Scrum)
   a naturellement plusieurs réunions (planification, point quotidien, revue, rétrospective). Que fait-on pour les nouvelles
   méthodes ? » — options : « Types propres à chaque méthode (Recommandé) », « Un seul type partout ». **Réponse : « Types
   propres à chaque méthode (Recommandé) »** (Q-STU-5).
6. « Les huit nouvelles méthodes : apparaissent-elles d'office dans tous les espaces (assistant de création avec 11 choix),
   ou l'administrateur les ajoute-t-il ? » — options : « D'office (Recommandé) », « Sur demande ». **Réponse : « Sur
   demande »** (Q-STU-6).
7. « Le contenu de chaque méthode (types, états, prérequis des jalons, réunions, documents) contient des choix métier.
   Comment le valide-t-on avant de le livrer ? » — options : « Je relis une fiche par méthode (Recommandé) », « Relecture
   par l'IA suffit ». **Réponse : « Relecture par l'IA suffit »** (Q-STU-7).

## Journal

- 2026-10-23 : session lancée ; lectures obligatoires faites ; branche avancée sur `origin/claude/cool-curie-c6snmd`
  (`976bcdce`) ; état réel relevé ; fiche v1 poussée.
- 2026-10-23 : relecture hostile de la v1 (agent Opus 5.5, xhigh) : « approuvable après corrections » ; sept questions
  posées au propriétaire et répondues (Q-STU-1 à Q-STU-7) ; fiche v2. Prochaine étape : relecture hostile de la v2, puis
  inscription de la zone par la coordination (STU-2) ; aucune construction avant.
- 2026-10-23 : section « Fichiers attribués » renommée pour le contrôle automatique ; résultat : 1 bloquant (`simulation.ts`, chantier R), 4 à examiner (demande STU-2b).
- 2026-10-23 : relecture hostile de la v2 : « approuvable après corrections » (1 bloquant, 8 majeurs, 8 mineurs) ; fiche v3.
  Brouillon hors dépôt de `pret.etapes` (scratchpad de la session) : validation, blocs risques, budget, réunions sans
  problème, simulation à zéro alerte, avec les validateurs réels (`esbuild` + `node`).
- 2026-10-23 : relecture hostile ciblée de la v3 : « approuvable après corrections », 0 bloquant, 2 majeurs, 7 mineurs ;
  tous traités (v3.1, §10). Fiche prête pour le moment A de la coordination (STU-2).
- 2026-10-23 : contrôle automatique sur la v3 (`check-overlaps --chantier STU --base origin/claude/cool-curie-c6snmd`) :
  **0 bloquant**, 38 « à examiner » (fichiers partagés de COORD, R, S, U, G cités en passages conditionnels « seulement… » ;
  décisions de registre attendues, STU-2 et STU-2b) ; verdict global « vérification incomplète » dû à des branches hors STU
  (`codex/*` introuvables, branches anciennes sans base commune).
- 2026-10-23 15:54Z : LIV-20261023-STU-SAV-PIL-SEC reçu (rappel programmé de la coordination) : zone inscrite, réponses aux
  demandes (§6 mis à jour) ; fusion de `origin/claude/cool-curie-c6snmd` (`70102898`).
- 2026-10-23 : moment A de stu-T1. Contrôle automatique `check-overlaps --chantier STU` : 0 bloquant, 45 à examiner,
  « vérification incomplète » (branches `codex/*` absentes, branches sans base commune). Revue indépendante (agent Opus 5.5,
  xhigh, lecture seule) : « chevauchement à résoudre » limité à un nouvel identifiant de règle de simulation
  (`SimulationPanel.tsx` non inscrit) ; aucune seconde implémentation, fonctions réellement absentes partout. Décision de la
  session : option (b), réutilisation de la règle `impossible_condition` ; `paths.ts`, `editing.ts`, `condition-builder.ts`,
  `ConditionsEditor.tsx`, `condition-analysis.ts`, `DraftEditor.tsx` non modifiés (limites écrites au §4) ; `labels.ts` et
  `studio.css` ouverts à stu-T1 au §5 (NOUVEAU-STU-T1-6) ; §6 mis à jour (NOUVEAU-STU-T1-7). À signaler à la coordination :
  CH-40 à annoter (R/STU), double `CATEGORY_LABELS` (`conditions.ts:38`, `labels.ts:18`) préexistant, e2e de stu-T1 à rejouer
  au moment C de PIL (NOUVEAU-STU-T1-8). Construction de stu-T1 lancée.
- 2026-10-23 : **stu-T1 livrée sur la branche** (commit de livraison ci-après ; commits « en cours » `81108c67`, `d0583353`).
  Fichiers : `src/core/studio/milestone-editing.ts`, `src/renderer/features/studio/MilestoneEditor.tsx` (nouveaux, en propre) ;
  passages annoncés (P-6) : `src/core/studio/simulation.ts` (appel de `milestoneProblems`, règle existante
  `impossible_condition`), `src/renderer/features/studio/ViewsPhasesEditor.tsx` (éléments attendus, jalons, clôture ; bandeau ;
  identifiant du sélecteur de décideur aligné sur `phases[i].exit.deciderRole`), `src/renderer/features/studio/MethodViewer.tsx`
  (éléments attendus, prérequis, clôture), `docs/guide/05-phases-jalons.md` ; essais `tests/unit/stu-jalons.test.ts` (nouveau),
  un cas ajouté à `tests/unit/studio-simulation.test.ts`, `tests/e2e/stu-jalons.spec.ts` (nouveau). Aucun changement de contrat.
  Relecture hostile du code (agent Opus 5.5, xhigh) : « approuvable après corrections », 0 bloquant, 5 majeurs, 12 mineurs ;
  majeurs corrigés (vrai champ `category` : analyse prudente et champ réel proposé ; affirmation fausse du guide et de la fiche
  sur les états et options retirés ; sélecteur « décideur de la clôture » retiré, hors fiche et fonction de R ; messages en
  français ; textes par défaut neutres), mineurs 6 à 10, 11 (aide de la clôture), 13, 14, 15, 17 corrigés ; mineur 12 (faux
  négatifs) en partie (« renseignée » sans workflow, « différent de » impossible) ; mineur 16 : la décision par dérogation
  n'est pas rejouée par l'e2e de stu-T1 (seule l'offre est vérifiée ; la décision reste couverte par `phases.spec.ts`).
  Vérifications exécutées (Linux, conteneur) : essais capables d'échouer vérifiés par mutation (simulation débranchée : 3
  échecs ; catégories non restreintes : 2 échecs ; e2e sur l'ancien `ViewsPhasesEditor.tsx` : échec) ; `npm run check` :
  typage, frontières, chevauchements statiques réussis, essais 5 518 réussis, **7 échecs, tous du lecteur ONE**
  (`documents-one`, `formats-pieces` ×2, `formats-matrix`), **identiques sur la base `70102898` sans STU** (même commande
  sur un arbre détaché : 7 échecs) : environnement du conteneur (lecteur ONE non préparé) ; `npm run test:e2e` : 146 réussis,
  5 ignorés, 1 échec `documents-one.spec.ts` (même cause) ; 14 parcours Studio, phases, rôles, migration, dépréciation
  réussis. Non fait : essai par une personne, Windows. À rejouer au moment C de PIL : `stu-jalons.spec.ts`.
- 2026-10-24 : moment A de stu-C1. Contrôle automatique : 0 bloquant (mêmes « à examiner », verdict « vérification
  incomplète » des branches `codex/*`). Revue indépendante (agent Opus 5.5, xhigh, lecture seule) : « chevauchement à
  résoudre » limité aux passages non inscrits sur `src/core/domain/method-validation.ts` (et `manager.ts` de DATA,
  `core/methods.ts` de la file `core/**`) ; aucune implémentation existante d'éléments de départ ; identifiant `starter` libre ;
  option A confirmée par lecture (bloc d'un module inconnu conservé partout). Décision de la session : **aucun de ces trois
  fichiers n'est touché** ; contrat dans `method.ts` (rangée « contrats », libre) ; contrôle dans `src/core/studio/starter-items.ts`
  (zone propre), branché sur l'avertissement à l'import et le refus à la publication par stu-T7, à son tour dans la file
  `core/**` (sémantique des blocs de modules, écart EC-15).
- 2026-10-24 : **stu-C1 construite** : `StarterItemSchema`, `StarterBlockSchema`, `STARTER_MODULE_ID` (`src/core/contracts/method.ts`,
  schémas tolérant les propriétés inconnues pour les versions futures) ; `starterItems`, `starterBlockIssues`
  (`src/core/studio/starter-items.ts`) : structure, type, phase, type de réunion connus ; interdits (personne, responsable même
  en texte, date, référence, champ calculé, champ inconnu) ; mêmes fonctions que la création d'un élément (`initialFieldValues`,
  `applyFormulas`, `missingRequired`, `evaluateRules`) ; une date obligatoire est demandée à la création du projet (stu-T7).
  Essais : `tests/unit/stu-starter.test.ts` (7, dont la garde « aucun module ni espace d'API nommé `starter` »),
  `tests/integration/stu-starter.test.ts` (2 : brouillon, publication, copie, nouvelle version, migration, import, aller-retour
  de pack) ; capacité d'échouer vérifiée par mutation (interdit « responsable » retiré, contrôles bloquants ignorés : échecs) ;
  **essai réel sur la version précédente** : le même parcours d'intégration, dans un arbre détaché à `70102898` (sans stu-C1),
  passe (2/2) : une installation qui ne connaît pas le bloc le conserve.
  Limites (revue du moment A) : jusqu'à stu-T7, le Studio range `starter` dans « Autres blocs conservés tels quels »
  (`ModulesEditor.tsx`), sans édition ni retrait, et la publication ne contrôle pas encore le bloc (C10) ; une réunion de départ
  sera créée par `meetings.schedule` (type de réunion) et un document sans fichier (C6, à stu-T7) ; l'assistant d'administration
  d'AP annonce « blocs non reconnus : non envoyés » pour `starter` (C7) : à transmettre à AP (demande STU-13).
- 2026-10-24 : relecture hostile de stu-C1 (agent Opus 5.5, xhigh) : « approuvable après corrections », 0 bloquant,
  6 majeurs, 10 mineurs, tous traités : (1) contrôles bloquants évalués comme `items.create`, sans catégorie d'état
  substituée ; (2) contrôles dépendant d'une date ou d'une personne demandée à la création vérifiés à la création ;
  `starterFieldsToAsk` exporté pour stu-T7 ; (3) personne obligatoire demandée à la création comme la date (plus d'impasse),
  référence obligatoire : type refusé ; (4) schéma **strict à l'écriture** (`StarterItemSchema`, `StarterBlockSchema`, type
  sans signature d'index : une faute de frappe est signalée) et **ouvert à la lecture** (`StarterItemReadSchema`,
  `StarterBlockReadSchema`), lecture élément par élément ; règle d'évolution écrite dans le contrat (seules des propriétés
  facultatives ignorables ; sinon marqueur de format) ; (5) **clé stable `key`** obligatoire et unique, `phase: null`
  (élément transverse), ordre du tableau = ordre de création, doublons signalés ; (6) essai « oracle » : chaque élément d'un
  bloc déclaré correct est réellement créé (`items.create`, `meetings.schedule`, valeurs demandées fournies), un refus du
  contrôle est le même que celui de la création ; cas ajoutés (statut, type sans workflow, liste à choix multiples, bloc non
  objet, propriété future d'élément, relecture de la version 1.1.0) ; mineurs : personnes désignées par les modules (propriétaire
  d'un risque, ressource de la charge), `mailto:`, valeurs vides permises, messages français, types de réunion résolus comme
  `meetings.schedule`, contrôles évalués seulement sans autre problème avec le chemin `rules.<clé>`, clés de `fields` contrôlées,
  garde étendue aux modules d'interface, commentaires exacts. Mutations vérifiées (catégorie substituée ; report des contrôles
  retiré ; interdit « responsable » retiré ; contrôles ignorés) : chacune fait échouer un essai.
  Limites restantes (écrites pour stu-T7) : `meetings.schedule` n'a pas de paramètre de phase : une réunion de départ rattachée
  à une autre phase que la courante demandera `meetings.schedule` puis `items.update` (non atomique) ou une évolution du
  contrat des réunions ; une personne écrite dans un texte libre (« participants », description) n'est pas détectable ; les
  réplications vers un point et la sauvegarde-restauration ne sont pas essayées par stu-C1 (bloc dans la définition, déjà
  couverte par ces essais généraux).
  Ligne proposée pour le journal des contrats (format Date | Contrat | Changement | Compatibilité), à inscrire par la
  coordination : `2026-10-24 | src/core/contracts/method.ts | Ajout additif : STARTER_MODULE_ID = 'starter' (identifiant
  réservé, garde par essai), schémas StarterItemSchema / StarterBlockSchema (écriture, stricts) et StarterItemReadSchema /
  StarterBlockReadSchema (lecture, ouverts) du bloc modules.starter (éléments de départ, Q-STU-4) ; exception à « chaque module
  valide son propre bloc » : contrôle par le noyau (core/studio/starter-items.ts), branché à l'import et à la publication par
  stu-T7 | formatVersion inchangé, aucune migration ; une version antérieure conserve le bloc sans contrôle ni effet ; les
  versions présentes ignorent les propriétés futures facultatives (règle d'évolution dans le contrat)`.
- 2026-10-24 20:43Z : message de la coordination reçu (rappel programmé) : **stu-T1 intégrée** (fusion `2cb7f0d5` ; suite 5 591
  réussis, échecs d'environnement connus ; e2e `stu-jalons` vert) ; fusion de l'assemblage `34932a51` dans la branche (`cb8be08c`).
- 2026-10-24 : moment A de stu-T3a. Contrôle automatique : 0 bloquant. Revue indépendante (agent Opus 5.5, xhigh, lecture seule) :
  « chevauchement à résoudre » limité : **file `core/**` libre** (aucune branche active ne touche `src/backend/modules/core/**`) ;
  aucune autre implémentation d'une bibliothèque de méthodes ; **partie bloquée** : figer les versions `pret.*@1.0.0` (contenu
  définitif, empreintes épinglées) et intégrer stu-T3a tant que stu-C1 n'est pas livré, inscrit au journal des contrats et
  intégré ; signature de `journalActionText` (zone SEC) ; contrat `sync` et dossier de récupération (SD) ; toute API nouvelle.
  Choix de construction de la session, suite à la revue : commits de stu-T3a séparés de ceux de stu-C1 ; réservation `pret.`
  contrôlée pour **tout appel qui n'est pas un rejeu, quelle que soit sa profondeur** (une extension passe par `studio.readPack`
  puis `studio.importPack` imbriqués) et état d'installation `reserved` pour une méthode `pret.*` falsifiée, que `plan.ts`
  (zone SEC) refuse déjà, sans modification chez SEC ; au rejeu, refus du seul cas falsifié (clé et version connues de la
  bibliothèque locale, empreinte différente), visible par `sync.syncNow().refused` seulement (aucun appui sur le dossier de
  récupération, non intégré) ; libellé du Journal par un **code d'action distinct** (`library_added`) et une entrée de libellé,
  sans changer la signature de `journalActionText` ; noms distincts de la bibliothèque des modèles de documents
  (`METHOD_LIBRARY`, `MethodLibraryEntry`) ; aucune API nouvelle ; origine affichée par un attribut distinct
  (`data-origin="pret"`), « Fournie » et « Importée » inchangées ; fichiers déclarés (passages conditionnels déjà au §5) :
  `PackDialogs.tsx`, `MethodViewer.tsx`, `labels.ts`. Essais existants : seulement des cas ajoutés ; responsable de
  `tests/unit/risks.test.ts` à confirmer par la coordination (registre : E, clos).
- 2026-10-24 : **stu-C1 livrée sur la branche** (commits `30d4a690`, `8d3d6654`, `469f3a90` et ce commit de livraison ; base
  fusionnée `34932a51`). Fichiers : `src/core/contracts/method.ts` (ajout additif, passage de la rangée « contrats »),
  `src/core/studio/starter-items.ts` (nouveau, en propre), `tests/unit/stu-starter.test.ts`, `tests/integration/stu-starter.test.ts`
  (nouveaux) ; aucun fichier hors de ceux annoncés au moment A. `npm run check` sur l'état fusionné : typage, frontières,
  chevauchements statiques conformes ; 5 558 essais réussis ; **7 échecs, tous du lecteur ONE**, identiques à la base (environnement
  du conteneur). Aucun écran : pas d'e2e propre ; suite e2e non relancée (aucun fichier d'interface touché). Ligne du journal des
  contrats proposée plus haut (à inscrire par la coordination) ; demande STU-13 à transmettre à AP.
- 2026-10-24 : relecture hostile du code de stu-T3a (agent Opus 5.5, xhigh, lecture seule, sondes S1 à S8 sur application et
  point réels) : approuvable après corrections ; suites au §10. Contenu des quatre méthodes corrigé avant le gel ; empreintes
  ré-épinglées. Essais : 6 nouveaux essais d'intégration, tous en échec sur le contenu précédent (vérifié en rétablissant les
  fichiers de `HEAD`) ; e2e `stu-bibliotheque` vert.
- 2026-10-24 : **stu-T3a livrée sur la branche** (commits `f6b0e038`, `04207cc5`, `9651b371`, corrections de la relecture et ce
  commit de livraison). UC-04 (méthodes prêtes à l'emploi, quatre sur huit ; stu-T3b pour les quatre autres). `npm run check` :
  typage, frontières, chevauchements conformes ; 5 598 essais réussis ; **7 échecs, tous du lecteur ONE**, identiques à la base.
  `npm run test:e2e` : 149 réussis, 5 ignorés, **1 échec : `documents-one`** (même cause, connu). Versions 1.0.0 figées
  (empreintes épinglées dans `tests/unit/stu-bibliotheque.test.ts`). **Intégration seulement après celle de stu-C1** (contrat des
  éléments de départ, partie bloquée du moment A). Jamais essayé par une personne ni sous Windows (O-STU-5).
- 2026-10-24 : moment A de stu-T3b. Contrôle automatique : 0 bloquant ; « vérification incomplète » : 7 branches
  `codex/corrections-*` introuvables sur le distant (leurs fiches et lignes au registre ne citent aucun fichier de T3b). Revue
  indépendante (agent Opus 5.5, xhigh, lecture seule) : « chevauchement à résoudre » limité à la dépendance déjà connue — gel
  des empreintes `pret.{services,agile,cinq_temps,hybride}@1.0.0` et intégration après stu-C1 (et stu-T3a) ; construction libre ;
  aucune autre implémentation sur les 126 branches distantes ; fichiers à STU en propre (§5, registre `UC04.methodes-pretes`) ;
  `docs/guide/**` en file partagée → demande STU-14. **Écart à la procédure** : construction commencée pendant la revue (commit
  `9b9674df`, fichiers de la zone STU seulement). Nom de `pret.cinq_temps` aligné dans la fiche (§3.1) sur le code : « Management
  de projet (inspirée du PMBOK® Guide) » (clé inchangée). Question (5) de la rangée n° 20 étendue au vocabulaire ITIL®/PMBOK®.
- 2026-10-24 : relecture hostile du contenu de stu-T3b (agent Opus 5.5, xhigh, lecture seule) : approuvable après corrections ;
  suites au §10, avec une correction des versions 1.0.0 de stu-T3a (livrée, non intégrée) révélée par le nouvel essai générique.

- 2026-10-24 : **stu-T3b livrée sur la branche** (commits `9b9674df`, `5e3da4d4`, `0c6b63fd` et ce commit de livraison), avec la
  correction des 1.0.0 de stu-T3a. UC-04 : les huit méthodes prêtes à l'emploi de Q-STU-2. `npm run check` : typage, frontières,
  chevauchements conformes ; 5 637 essais réussis ; **7 échecs, tous du lecteur ONE** (environnement, identiques à la base).
  E2e : `stu-bibliotheque` vert (projet Hybride compris) ; suite e2e entière non relancée (aucun fichier d'interface touché depuis
  la passe complète de stu-T3a : 149 réussis, 1 échec connu `documents-one`). Versions 1.0.0 des huit méthodes figées (empreintes).
  **Intégration seulement après celle de stu-C1**, avec ou après stu-T3a ; section du guide selon la demande STU-14. Jamais essayé
  par une personne ni sous Windows (O-STU-5).
- 2026-10-24 22:29Z : message de la coordination : **stu-T3a intégrée** (fusion `e1edf134` jusqu'à `f219f7db` ; stu-T3b exclu ;
  REP-20261024-INTEGRATION-SOIR). La correction des 1.0.0 de stu-T3a (Scrum, Kanban, Cycle en V) est livrée dans stu-T3b, sur
  l'assemblage. Assemblage `9cb46cde` fusionné (`02b3c67b`) sans conflit ; typage 0 ; essais STU 106/106.
- 2026-10-24 : moment A de stu-T6 (revue indépendante, agent Opus 5.5, xhigh, lecture seule) : « chevauchement à résoudre — libre »
  côté code (aucun doublon ; `PackPreview` lu par SEC sans comparaison entière ; capture de `methods.importDefinition` au premier
  niveau confirmée ; garde de l'aperçu sans perte), mais **ordre des tranches et file des contrats** à régler par la coordination
  (demande STU-15). stu-T6 n'est pas lancée ; essais prévus revus : passer par `studio.readPack` puis `preview.definition`, contraste
  avec `studio.importPack` resté sur le poste (motif `local-path`), e2e de l'import ; relancer `studio.spec.ts`. Tranche suivante
  dans l'ordre : stu-T7.
- 2026-10-24 : moment A de stu-T7. Contrôle automatique : 0 bloquant (vérification incomplète : 7 branches `codex/*` absentes).
  Revue indépendante (agent Opus 5.5, xhigh, lecture seule) : « chevauchement à résoudre » — **libres** : étape de l'assistant
  (`NewProjectWizard.tsx`, passage C-3), éditeur du Studio (`StarterItemsEditor.tsx`, `ModulesEditor.tsx`, file de STU), essais ;
  **bloqué** : branchement de `starterBlockIssues` dans `core/methods.ts` (stu-T7 absente de la file `core/**`, demande STU-16) ;
  `method-validation.ts` écarté (refuserait l'import d'un bloc futur, contre la règle d'évolution du contrat). REV-DE-3 b (G1c, UC08)
  non construite : droit calculé après `projects.create` ; « partiel » affiché « selon le type », un refus va à la liste des échecs.
  Contraintes : étape montrée seulement si la méthode a des éléments de départ (`ux-premier-projet` attend « Étape 1 sur 2 ») ;
  `ProjectsPage.tsx` et `MyWorkPage.tsx` non modifiés (`onCreated` différé dans l'assistant) ; `module-blocks.ts` non modifié.
  Intégration de T7 après celle de T3b.
- 2026-10-24 : relecture hostile du code de stu-T7 (agent Opus 5.5, xhigh, lecture seule) : approuvable après corrections ;
  suites au §10.

- 2026-10-24 : **stu-T7 livrée sur la branche** (commits `a899a4f8`, `54edd9b0`, `de2714c9` et ce commit de livraison). UC-04
  (`UC04.elements-depart`) : éléments de départ proposés, décochables, à la création d'un projet ; édités au Studio. Fichiers :
  `src/core/studio/starter-items.ts`, `src/renderer/features/studio/StarterItemsEditor.tsx` (nouveau) ; passages
  `NewProjectWizard.tsx` (C-3), `ModulesEditor.tsx`, `DraftEditor.tsx`, `LibraryDialog.tsx` ; guide (en attente du tour STU-16 (2)) ;
  essais `stu-depart` (unitaire, intégration, e2e), `stu-bibliotheque.spec.ts` adapté. `npm run check` : typage, frontières,
  chevauchements conformes ; 6 047 réussis ; 8 échecs : 7 du lecteur ONE (environnement, identiques à la base) et 1 de la règle
  des textes de U (« (s) », causé par cette tranche) **corrigé** ensuite (`de2714c9` ; essai et `tests/unit-web` : 349/349).
  `npm run test:e2e` après correction : 154 réussis, 5 ignorés, 1 échec connu `documents-one`. **Non fait** : contrôle du bloc à
  l'import et à la publication par le noyau (STU-16 (1)). Intégration après celle de stu-T3b (même branche, O-STU-10). Jamais
  essayé par une personne ni sous Windows (O-STU-5).
- 2026-10-24 : moment A de stu-T2a (revue indépendante, agent Sonnet, lecture seule) : « aucun chevauchement » ; aucune autre
  branche ne construit la case ; `PackDialogs.tsx` touché seulement par STU depuis le 2026-10-23 ; rang de stu-T2 atteint (T1, T3a,
  T3b, T7 livrées) ; découpage annoncé ici et demandé à la coordination (STU-17) ; aucun changement de contrat (`anonymous` existe).
- 2026-10-24 : relecture hostile de stu-T2a (agent Sonnet, lecture seule) : approuvable après corrections ; corrigé : texte
  d'introduction (« son auteur, sauf si… »), aide reliée à la case (`aria-describedby`), aide exacte (« le champ auteur reste
  vide ; un nom écrit dans la méthode y reste »), e2e du remplacement d'un fichier existant case cochée ; O-STU-11 ouvert.

- 2026-10-24 : **stu-T2a livrée sur la branche** (commits `610bf41f`, `0b8b21b2` et ce commit de livraison). UC-13
  (`UC13.export-anonyme`, REV-ST-3 g) : case « Exporter sans mon nom » à l'écran. Fichier : `PackDialogs.tsx` (passage de stu-T2) ;
  e2e `stu-export-anonyme` (avec nom, sans nom, remplacement case cochée, aide reliée) et `studio.spec.ts` verts. `npm run check` :
  conformes ; 6 048 réussis ; 7 échecs du lecteur ONE (environnement). Corrections de la relecture faites ensuite (texte et e2e
  seulement ; typage 0, e2e vert). Découpage à confirmer par la coordination (STU-17). Jamais essayé par une personne ni sous
  Windows (O-STU-5).
- 2026-10-25 : moment A de stu-T4 (revue indépendante, agent Opus 5.5, xhigh, lecture seule) : « chevauchement à résoudre ».
  Aucun doublon sur les 126 branches ; aucune branche active ne touche les fichiers de T4 ; réplication de `method_versions` et
  `project_migrations` déjà en place (empreinte `SELECT *`, aucun fichier `sync/**` à changer). **Lancement bloqué** jusqu'aux
  décisions de la coordination (demande STU-18 : ordre, rang dans `core/**`, numéro de migration, tranche de contrat `stu-C2`) ;
  droit « voir tout le projet » bloqué (PIL-V, D-SEC-4) ; fin de tranche bloquée (STU-5 b chez SD) ; message « mettez à jour le
  point d'abord » chez SD (STU-8). `tests/unit/migrations-frozen.test.ts` retiré des fichiers de T4 (reste à la coordination).
  stu-T4 n'est pas lancée. Toutes les tranches restantes de STU attendent une décision ou un contrat d'une autre session :
  T2b (contrat de la grille), T4 (STU-18), T5 (SD, STU-5 c), T6 (STU-15).
- 2026-10-25 00:29Z : message de la coordination : **stu-T3b, stu-T7 et stu-T2a intégrées** (fusion `7075c2a0` jusqu'à `4a3746b7`,
  guide compris ; REP-20261025-INTEGRATION-NUIT §3) ; STU-14, STU-16 (2), STU-15, STU-17 et O-STU-10 acceptés ; STU-16 (1) devient
  la tranche `stu-T7-b` (file `core/**`, ordre des moments A, à situer par rapport à `uc08-ACCEPT`) ; O-STU-11 ouvert. Assemblage
  `08b92ae4` fusionné (`d1540b19`) sans conflit ; typage 0.
- 2026-10-25 : **stu-T6 lancée** (moment A du 2026-10-24, ordre et file des contrats accordés par STU-15). Contrat : champ
  facultatif `definition` de `PackPreview` (`contracts/api/studio.ts`, ajout additif). Ligne proposée pour `docs/CONTRACTS.md` §8 :
  `| 2026-10-25 | stu-T6 (STU) | api/studio.ts | ajout du champ facultatif definition (MethodDefinition) au résultat de
  studio.readPack (PackPreview), pour un import par methods.importDefinition au premier niveau, capté et répliqué | même version ;
  une version plus ancienne ne renvoie pas le champ et l'écran retombe sur studio.importPack |`. Rappel : la ligne de stu-C1
  (method.ts, bloc modules.starter) manque toujours (STU-15 (3)).
- 2026-10-25 : relecture hostile du code de stu-T6 (agent Opus 5.5, high, lecture seule) : approuvable après corrections ; suites au §10.

- 2026-10-25 : **stu-T6 livrée sur la branche** (commits `12420855`, `c2b1fe87` et ce commit de livraison). REV-ST-3 d (UC-13) :
  méthode importée depuis un fichier partagée en équipe. Fichiers : `contracts/api/studio.ts` (champ facultatif `definition`,
  ligne de `docs/CONTRACTS.md` proposée plus haut), `backend/modules/studio/packs.ts`, `features/studio/PackDialogs.tsx` ; essais
  `tests/integration/stu-partage-import.test.ts` (5) et `tests/e2e/stu-partage-import.spec.ts` (écran réel, puis envoi au point ;
  échoue avec l'ancien écran, vérifié) ; `studio.spec.ts` vert. `npm run check` : conformes ; 6 105 réussis ; 7 échecs du lecteur
  ONE (environnement). Limites : §4 stu-T6. Jamais essayé par une personne ni sous Windows (O-STU-5).
- 2026-10-25 02:15Z : message de la coordination : **stu-T6 intégrée** (fusion `6d1f5ef0` jusqu'à `c0b1a18e`) ; réponse à STU-18
  (REP-20261025-POINT-0158 §3) : stu-T4 avant stu-T2b ; file `core/**` provisoire `uc08-ACCEPT` (s'il touche ces fichiers) →
  `stu-T7-b` → `stu-T4` → `stu-T5` → `uc08-G1c` ; migration `core.0011_method_derivation` réservée à stu-T4 ; `stu-C2` acceptée ;
  droit « voir tout le projet » hors de T4, accepté. Assemblage `73a39f98` fusionné sans conflit.
- 2026-10-25 : moment A de **stu-T7-b** (contrôle automatique : 0 bloquant, vérification incomplète pour les 7 branches `codex/*` ;
  revue indépendante, agent Sonnet, lecture seule) : aucun chevauchement ; `uc08-ACCEPT` ne touche aucun fichier de
  `modules/core` (branche UC08 vérifiée), stu-T7-b passe donc en tête de la file ; deux points à régler dans la tranche :
  propriétés futures (règle d'évolution de stu-C1) et rejeu.
- 2026-10-25 : stu-T7-b construite : `starterPublicationIssues` (`core/studio/starter-items.ts`, propriétés inconnues ignorées)
  branché dans `moduleBlockIssues` (`core/methods.ts`) sauf au rejeu ; contrôle de l'écran retiré de `DraftEditor.tsx` (le noyau
  le rend) ; éditeur et dialogue de la bibliothèque alignés. **Correction d'un compte rendu antérieur** : les « (s) » de
  `StarterItemsEditor.tsx` (« Propriété(s) inconnue(s) », « problème(s) ») et de `LibraryDialog.tsx` n'avaient pas été corrigés
  avec `de2714c9` contrairement à ce qui a été dit (seul l'assistant l'était ; l'essai de la règle ne couvre que les fichiers de
  U) : corrigés ici. Essais : `stu-depart` (contrôle par le noyau), `stu-depart-rejeu` (publication d'un poste plus ancien
  appliquée au point ; échoue sans l'exemption, vérifié), `stu-starter` (propriétés futures tolérées) verts.
- 2026-10-25 : relecture hostile du code de stu-T7-b (agent Opus 5.5, high, lecture seule) : approuvable après corrections ; suites
  au §10 ; O-STU-12 ouvert.

- 2026-10-25 : **stu-T7-b livrée sur la branche** (commits `901e2896`, `2971daba` et ce commit de livraison). UC-04
  (`UC04.elements-depart`) : contrôle des éléments de départ par le noyau (Studio, import, publication ; jamais refusé au
  rejeu). Fichiers : `src/core/studio/starter-items.ts`, passage `src/backend/modules/core/methods.ts` (file `core/**`, en tête),
  `DraftEditor.tsx`, `StarterItemsEditor.tsx`, `LibraryDialog.tsx`, guide (tour accordé, STU-16 (2)) ; essais `stu-depart`,
  `stu-depart-rejeu` (nouveau), `stu-starter`. `npm run check` : conformes ; 6 108 réussis ; 7 échecs du lecteur ONE (environnement).
  E2e `stu-depart`, `studio`, `stu-bibliotheque` : 5/5. Ligne proposée pour `docs/CONTRACTS.md` §8 : `| 2026-10-25 | stu-T7-b
  (STU) | backend/modules/core/methods.ts (comportement) | modules.starter contrôlé par le noyau (starterPublicationIssues) :
  problèmes dans methods.validate, avertissement de methods.importDefinition, refus de methods.publish ; propriétés et éléments
  d'une version plus récente ignorés et conservés ; refus jamais au rejeu | plus strict à la publication locale ; formes de
  l'API inchangées |`. Jamais essayé par une personne ni sous Windows (O-STU-5).
- 2026-10-25 : **stu-C2 construite** (tranche de contrat de stu-T4, acceptée dans la file des contrats, STU-18 (4)) :
  `contracts/api/core.ts` (`toKey` facultatif sur `projects.migrationPlan` et `projects.migrate`), `contracts/entities.ts`
  (`MethodVersionSummary.derivedFromKey?`, `MigrationPlan.fromKey?`/`toKey?`, `MigrationRecord.fromKey?`/`toKey?`, tous
  facultatifs) ; garde `assertNoMethodSwitch` dans `core/handlers.ts` (passage `core/**`) : `toKey` refusé (UNSUPPORTED) tant que
  stu-T4 ne le traite pas. Essais : `tests/unit/stu-migration-copie-contrat.test.ts` (3), `tests/integration/stu-migration-copie.test.ts`
  (garde). Ligne proposée pour `docs/CONTRACTS.md` §8 (révisée après relecture) : `| 2026-10-25 | stu-C2 (STU) |
  api/core.ts, entities.ts, domain/migration.ts | toKey facultatif (forme d'une clé de méthode, 120 caractères au plus) sur
  projects.migrationPlan et projects.migrate ; absent ou égal à la clé du projet = même méthode ; MigrationPlan.methodKey désigne
  la méthode d'origine, MigrationPlan.toKey (nouveau, toujours rempli) la destination ; MigrationRecord.fromKey et toKey
  (nouveaux, toujours remplis) ; MethodVersionSummary.derivedFromKey (facultatif : parent direct, porté par toutes les versions
  de la clé) ; toKey différent de la clé du projet refusé (UNSUPPORTED) jusqu'à stu-T4 | additif ; une installation plus
  ancienne refuse toKey (schéma strict) : mettre à jour le point d'abord, puis les postes ; poste plus ancien que le point :
  O-STU-13 |`
- 2026-10-25 : relecture hostile de stu-C2 (agent Opus 5.5, high, lecture seule) : approuvable après corrections. Corrigé :
  `MigrationRecord.fromKey`/`toKey` et `MigrationPlan.toKey` obligatoires et toujours remplis (`methodKey` du plan = origine,
  `domain/migration.ts`, passage de T4) ; `derivedFromKey` défini (parent direct, toutes les versions de la clé) ; `toKey` au
  motif des clés de méthode, égal à la clé du projet = absent ; message de la garde selon l'origine (appel local, rejeu reçu,
  point) ; essais d'exécution (projet inchangé, aucune migration inscrite, plan et historique) à la place d'une tautologie de
  types. O-STU-13 ouvert (rejeu sur un poste plus ancien que le point). 45 essais des migrations verts.

- 2026-10-25 : **stu-C2 livrée sur la branche** (commits `c39a9fa5`, `f0b4c9ab` et ce commit de livraison). Contrat du
  changement de méthode vers une copie (préalable à stu-T4). Fichiers : `contracts/api/core.ts`, `contracts/entities.ts`,
  `core/domain/migration.ts` (passage de T4), `core/project-migration.ts` et `core/handlers.ts` (file `core/**`) ; essais
  `tests/unit/stu-migration-copie-contrat.test.ts`, `tests/integration/stu-migration-copie.test.ts`. `npm run check` : conformes ;
  6 112 réussis ; 7 échecs du lecteur ONE (environnement). E2e `migration`, `phases`, `module-data`, `opening-progress`,
  `finance-capacity-unit`, `sync-capacites` : 11/11. Ligne de `docs/CONTRACTS.md` proposée plus haut (révisée). O-STU-13 à décider
  avec SD avant l'intégration de stu-T4.
- 2026-10-25 : **stu-T4 construite** (moment A du 2026-10-25, STU-18 accepté). Noyau : migration `core.0011_method_derivation`
  (réservée) ; filiation écrite à la copie et héritée par une nouvelle version (`methods.ts`, `ancestorsOf`) ; `toKey` traité par
  `project-migration.ts` (plan, migration, annulation qui rend clé, version et phase, état des phases resynchronisé) ; garde de
  stu-C2 retirée (`handlers.ts`). Écran : `MigrationPanel.tsx` (passage C-3, zone U) : « Changer pour une copie de cette
  méthode », dialogue qui nomme la méthode et avertit pour les modèles de documents, historique avec les deux méthodes. Guide :
  page 03 (tour accordé). Essais : `tests/integration/stu-migration-copie.test.ts` (4, dont équipe : lignes identiques sur A, B et
  le point), `tests/unit/stu-migration-0011.test.ts` (rattrapage, joker « _ », immuabilité, migrations existantes),
  `tests/e2e/stu-migration-copie.spec.ts` ; `migration.spec.ts` vert. **Limites** : droit « voir tout le projet » non appliqué
  (PIL-V, D-SEC-4 ; accepté) ; modèles de documents de l'ancienne méthode inutilisables après le passage (STU-5 b chez SD : la
  tranche n'est pas déclarée finie sans sa réponse) ; tableau de bord personnel non reporté vers la nouvelle clé
  (`usePreferences.ts` non modifié : à faire avec U) ; copie importée d'un autre espace non proposée (O-STU-7) ; poste plus
  ancien que le point (O-STU-13) ; rattrapage de la filiation impossible sur un journal tronqué ou réduit (O-STU-2 ; avis de SD
  demandé).
- 2026-10-25 : relecture hostile du code de stu-T4 (agent Opus 5.5, xhigh, lecture seule, sondes) : approuvable après
  corrections ; suites au §10 ; constat incident pour SD (horodatages et `event_seq` au rejeu).
- 2026-10-25 04:04Z : message de la coordination : **stu-C2 intégrée** (et stu-T7-b), file `core/**` confirmée (UC08 : `uc08-ACCEPT`
  hors de cette rangée). Assemblage `1079ea7f` fusionné (`698f99ff`) sans conflit ; PIL-V y est intégrée (`FULL_VIEW_WRITES`) :
  demande STU-19 pour y ranger la migration de projet.

- 2026-10-25 : **stu-T4 livrée sur la branche, non déclarée finie** (commits `eb93892a`, `73f31266`, `9f26e0c3`, fusion
  `698f99ff` et ce commit de livraison). REV-ST-1 (UC-14) : passage d'un projet à une copie de sa méthode. Migration
  `core.0011_method_derivation` (réservée ; la coordination la fige). Vérifications sur l'état fusionné : `npm run check` :
  typage, frontières, chevauchements conformes ; 6 162 réussis ; 7 échecs du lecteur ONE (environnement) et 1 dépassement de
  délai sous charge de `tests/unit/controle-chevauchements-portee.test.ts` (seul : 4/4, trois fois). E2e entière (avant fusion) :
  160 réussis, 5 ignorés, 1 échec connu `documents-one` ; e2e ciblés après corrections : 8/8. **Non finie** : réponse de SD
  à STU-5 b (modèles de documents) ; droit « voir tout le projet » (demande STU-19, PIL-V désormais intégrée) ; tableau de bord
  personnel (U) ; O-STU-13. Jamais essayé par une personne ni sous Windows (O-STU-5). Ligne de `docs/CONTRACTS.md` : celle de
  stu-C2 (aucun changement de contrat dans stu-T4).

- 2026-10-25 : **moment A de stu-T5a** (« brouillon jamais écrasé », partie sur un poste). Assemblage `1079ea7f` déjà fusionné ;
  `check-overlaps --chantier STU --base origin/claude/cool-curie-c6snmd` : 0 bloquant, 45 « à examiner » (attributions déjà
  connues : R, S, U, G, responsabilités de la coordination sur les fichiers de la file) ; aucune branche non intégrée (UC08, SEC,
  PIL, AP, SD) ne modifie `core/methods.ts`, `core/handlers.ts`, `contracts/api/core.ts` ni `DraftEditor.tsx` ; aucune autre
  implémentation de `baseChecksum` dans les branches (`git log --all -S baseChecksum`). Ligne `UC13.brouillon-conflit` (STU,
  prévu). Demande STU-20 (découpage, contrat, règle du point d'abord).
  Verdict de l'outil : « vérification incomplète » (branches `codex/*` introuvables, branches sans base commune), comme aux
  moments A précédents ; revue humaine du comportement faite (ci-dessus) et relecture hostile indépendante (ci-dessous).
- 2026-10-25 : relecture hostile du code de stu-T5a (agent Opus 5.5, xhigh, lecture seule, sondes) sur `21b07966` :
  « approuvable après corrections » ; suites au §10.
- 2026-10-25 : **stu-T5a livrée sur la branche, non intégrée** (commits `21b07966`, `9c71a15c` et ce commit de livraison).
  REV-ST-3 e, partie sur un poste (UC-13) : `baseChecksum` facultatif sur `methods.updateDraft` (jamais capté), refus
  CONFLICT avec l'empreinte seule, fenêtre « Brouillon modifié ailleurs » (garder, prendre, copier, plus tard), publication
  protégée. Vérifications sur `9c71a15c` : `npm run check` : typage, frontières, chevauchements conformes ; 6 166 réussis ;
  7 échecs du lecteur ONE (environnement, connus). E2e entière : 162 réussis, 5 ignorés, 1 échec connu `documents-one`.
  Mutations vérifiées : contrôle retiré, exemption au rejeu retirée, retrait du paramètre capté, empreinte non envoyée par
  l'écran, relecture avant publication retirée : chacune fait échouer un essai. **Limites** : entre deux PC, aucun choix et
  versions divergentes possibles (STU-5 c, stu-T5b) ; course résiduelle entre la relecture et `methods.publish` ; sur un
  poste, la protection est préventive (aucun parcours d'écran ne modifie aujourd'hui un brouillon ouvert) ; jamais essayé
  par une personne ni sous Windows (O-STU-5). Demande STU-20 (découpage, ligne de `docs/CONTRACTS.md`, signalement de
  `createDraft({from})`).
- 2026-10-25 05:51Z : message de la coordination : **stu-T4 et stu-T5a intégrées** (`cdee1516`, tête `4e343c4a`) ;
  `core.0011_method_derivation` figée ; STU-19 confiée à PIL (`pil-PIL-V2`, après `uc08-HIST`). Assemblage fusionné (avance
  rapide). Le contrat de la grille (C-34) est validé dans son format mais pas encore écrit (G0 d'UC08, corrections D1 à D3,
  chiffrage du propriétaire) : stu-T2b reste en attente.
- 2026-10-25 : **moment A de stu-T4-c** (reprise du tableau de bord personnel au passage à une copie, limite de stu-T4) :
  passage C-3 sur `MigrationPanel.tsx` déjà accordé (STU-7) ; `shell/menu/usePreferences.ts` (U) **non modifié** (lecture et
  enregistrement par `usePrefs()`, API existante) ; `check-overlaps` : 0 bloquant (mêmes « à examiner ») ; aucune branche non
  intégrée ne touche `MigrationPanel.tsx`. Choix [P] : la disposition est **copiée** (jamais déplacée : elle sert encore aux
  autres projets de la méthode d'origine), seulement si la copie n'en a pas déjà une, pour le compte qui fait le passage ;
  version vue gardée, donc la mention « La méthode a changé… » invite à la revoir ; un échec d'enregistrement est signalé
  sans annuler le passage. Limite : les autres comptes ne retrouvent pas leur disposition sur la copie.
- 2026-10-25 : relecture hostile du code de stu-T4-c (agent Opus 5.5, xhigh, lecture seule, sondes) sur `1700be9b` : « à
  reprendre avant intégration » (F1 majeur) ; suites au §10, toutes corrigées ou acceptées.

- 2026-10-25 : **stu-T4-c livrée sur la branche, non intégrée** (commits `1700be9b`, `8ff087df` et ce commit de livraison ;
  `MigrationPanel.tsx`, `tests/e2e/stu-migration-copie.spec.ts`, guide, fiche). Vérifications sur `8ff087df` : `npm run check` :
  typage, frontières, chevauchements conformes ; 6 223 réussis ; 7 échecs du lecteur ONE (environnement, connus). E2e entière :
  163 réussis, 5 ignorés, 1 échec connu `documents-one`. Mutations : enregistrement de la reprise retiré, condition « copie
  inutilisée » retirée : chacune fait échouer l'e2e. **Limites** : seul le compte qui fait le passage retrouve sa disposition ;
  jamais de reprise vers une copie déjà utilisée ; l'annulation garde la disposition reprise ; jamais essayé par une personne
  ni sous Windows (O-STU-5). Restent de stu-T4 : STU-5 b (SD), STU-19 (PIL, `pil-PIL-V2`), O-STU-13.

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à K-LIBRE-COLONNES** (D-63, D3 intégrée) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/K-LIBRE-COLONNES.md` : `src/core/studio/simulation.ts`, `tests/unit/studio-simulation.test.ts`, `tests/e2e/studio.spec.ts` (phrases et appels de `boardMode` seulement). Passage limité à ce que la fiche K-LIBRE écrit (« uniquement … ») ; aucune session ne tourne pour STU-studio-methodes.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL2-MENUS-TABLEAU-COLONNE** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL2-MENUS-TABLEAU-COLONNE.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour STU-studio-methodes.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL3-FILTRES-COMPLETS** (D-63) pour `docs/guide/04-projets-vues.md` (section « Filtrer » et phrases devenues fausses seulement), « uniquement » ce que `docs/chantiers/TL3-FILTRES-COMPLETS.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour STU.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à T4-ARCHIVER** (D-63, lot T4a : cartes ; le lot T4b suivra séparément) pour `docs/guide/04-projets-vues.md` (section « Archiver » et phrases devenues fausses seulement), « uniquement » ce que `docs/chantiers/T4-ARCHIVER.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour STU.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `docs/CONTRACTS.md` (lignes neuves seulement) et `src/backend/modules/core/projects.ts` (appel du garde seulement), « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour STU.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3B-EXPORT-CHOIX** (D-63, suite de TL3 ; D-87 (6) du propriétaire : l'export de la Liste laisse la personne choisir entre tout exporter et seulement ce qui est affiché) pour `docs/guide/04-projets-vues.md` (phrases d'export seulement), « uniquement » ce que `docs/chantiers/TL3B-EXPORT-CHOIX.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour STU.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, suite de F1A, F2 et F3 ; D-87 (4), D-88 et D-94 du propriétaire : les fichiers du projet sont signés) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts` et `src/core/journal/action-labels.ts` (lignes neuves seulement) et `docs/guide/16-partage-de-projet.md` (sections nouvelles et « Limites connues »), « uniquement » ce que `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit dans « Fichiers attribués » (ajouts en fin de liste) ; aucune session ne tourne pour STU.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3C-EXPORT-VUES** (D-63, suite de TL3B ; D-94 (4) du propriétaire : le choix à l'export vaut dans les quatre vues) pour `docs/guide/04-projets-vues.md` (phrases d'export seulement), « uniquement » ce que `docs/chantiers/TL3C-EXPORT-VUES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour STU.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES** (D-63, D-100 ; lot T5a : copier une carte, choisir plusieurs cartes et agir ; le lot T5b suivra séparément) pour `docs/guide/04-projets-vues.md`, `src/core/journal/action-labels.ts` et `tests/unit/migrations-frozen.test.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour STU.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES, lot T5b** (D-63, D-100 ; collage de plusieurs lignes, modèles de carte, migration `boards.0008_card_templates`) pour `docs/guide/04-projets-vues.md`, `src/core/journal/action-labels.ts` et `tests/unit/migrations-frozen.test.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » pour T5b ; aucune session ne tourne pour STU.


2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T6-COLONNES, lot T6a** (D-63, D-100 ; replier, insérer, déplacer et glisser les colonnes, aucune migration) pour `docs/guide/04-projets-vues.md` (section neuve et phrases devenues fausses), « uniquement » ce que `docs/chantiers/T6-COLONNES.md` écrit dans « Fichiers attribués » pour le lot T6a ; aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER (lot T7c), T8-VUES (lots T8a à T8c) et T9-PROJETS-FAVORIS-COPIE (lot T9a)** (D-63, D-109) pour `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T7-LISTES-A-COCHER.md`, `T8-VUES.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent dans « Fichiers attribués » pour ces lots. Ordre pour les fichiers communs : T6 (lots T6b et T6c) d'abord, puis T7c, T8 et T9a dans l'ordre de leur intégration ; le guide 04 est écrit en dernier par chaque lot, après l'intégration de T6. Les lots T7a, T7b, T9b, T9c, T10, T11 et T12 ne sont PAS accordés par cette annonce. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T10-RECHERCHE-GLOBALE, lots T10a et T10b** (D-63, D-111 ; recherche globale dans les projets, cartes, réunions, commentaires, notes) pour `docs/guide/04-projets-vues.md`, « uniquement » ce que `docs/chantiers/T10-RECHERCHE-GLOBALE.md` écrit dans « Fichiers attribués » pour ces lots. T6 est close (D-110). Le lot T10c (cases) n'est PAS accordé : il attend T7a. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER, lots T7a puis T7b** (D-115 ; plusieurs listes à cocher, progression, responsable et échéance par case, conversion en carte ; migrations `checklists.0002_lists` et `checklists.0003_case_details`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que `docs/chantiers/T7-LISTES-A-COCHER.md` écrit pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lot T11a** (D-119 ; socle d'événements, boutons de carte et de tableau) et à **T10-RECHERCHE-GLOBALE, lot T10c** (cases à cocher dans la recherche, aucune méthode neuve) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T10-RECHERCHE-GLOBALE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lots T11b puis T11c** et à **T9-PROJETS-FAVORIS-COPIE, lot T9b** (D-123) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2 (lots T12a, T12b), T9-PROJETS-FAVORIS-COPIE (lot T9c) et T7-LISTES-A-COCHER (étape des rappels des cases)** (D-127) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que leurs fiches écrivent pour ces lots ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2, lot T12c** (D-131 ; commandes sur échéance, migration `rules.0003_due_markers`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md` et les fichiers d'écran que la fiche liste pour ce lot, « uniquement » ce que `docs/chantiers/T12-AUTOMATISATION-2.md` écrit ; ajouts seulement. Aucune session ne tourne pour ce titulaire.
