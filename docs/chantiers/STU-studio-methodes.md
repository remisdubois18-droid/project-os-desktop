# Chantier STU — Studio et méthodes complètes

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-stu-studio-methodes`,
session lancée par `session_01DicSTsgHcvBZyier39WbgU`). C'est l'état de reprise si la session s'arrête.

**UC** : UC-04 (méthodes prêtes à l'emploi), UC-09, UC-12, UC-13, UC-14 (jalons, simulation, partage, migration) ; UC-17,
UC-18, UC-23, UC-32 seulement par le contenu des méthodes (blocs de modules d'exemple). UC-07, UC-08, UC-10, UC-11 : non
touchés (lignes restées à leur responsable).

Statut : **fiche de conception, version 2 (2026-10-23)**, après une relecture hostile (verdict « approuvable après
corrections », 2 bloquants, 9 majeurs, 12 mineurs, tous traités au §10) et six réponses du propriétaire. Aucune ligne de
code modifiée. Légende : **[D]** décision du propriétaire ; **[V]** vérifié dans le code ou par commande ce jour ;
**[H]** hypothèse ; **[P]** proposition de la session ; **[O]** point ouvert.

## Origine et décisions

| Id | Décision (mot pour mot ou résumé fidèle) | Source |
|---|---|---|
| REV-PI-4 [D] | « il me faut des méthodes complète de gestion de projet itil, prince, agile, scrum ... il faut qu'elle soit complète afin d'avoir les méthodes les plus réputé et utilisé pour être opérationnel tout de suite » (fusionnée avec D-Q1 : type Document) | `DECISIONS.md`, Pilotage |
| REV-ST-1 [D] | Un projet peut changer de méthode « vers une copie de sa méthode » | `DECISIONS.md`, Studio |
| REV-ST-2 [D] | Droits du Studio réglables dans la grille ; par défaut Voir pour tous, Modifier (brouillons, packs) pour le Responsable de projet, publier, déprécier et importer pour l'Administrateur | idem |
| REV-ST-3 [D] | Bloc a à g acté (livrables, prérequis, dérogation, clôture réglables ; boutons absents ; import de pack = ligne « Méthodes » ; méthodes importées et packs partagés en équipe ; publication connectée, brouillon jamais écrasé ; rôles de projet = information ; export « sans mon nom ») | idem |
| Q-STU-1 [D, 2026-10-23] | Noms des méthodes en attendant l'avis juridique : **« Mention tout de suite »** (ex. « Gestion par étapes (inspirée de PRINCE2®, marque de PeopleCert, non affiliée) ») — le propriétaire choisit de ne pas attendre l'avis pour la mention, contre la recommandation (noms neutres) | session STU |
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

Règles de construction [P] : clés techniques neutres et définitives (`pret.*`, §3.1) ; mention de marque seulement dans le
nom affiché, sous la forme fixe « (inspirée de X®, marque de Y, méthode non affiliée ni approuvée) » ; aucune phrase des
manuels ou du guide ; un essai vérifie que les marques n'apparaissent **que** dans le nom et la description de la méthode
(jamais dans les clés, types, champs, états, réunions) et que la mention complète accompagne chaque occurrence. Si l'avis
juridique est défavorable, une nouvelle version de chaque méthode retire la mention (clés inchangées, rien de cassé).

Écart au plan validé : `PLAN_REPRISE_2026-10-20.md:33, 73` prévoyait l'avis « avant construction ». Le propriétaire a
répondu le 2026-10-23 « Mention tout de suite » à une question qui lui présentait ce risque : la construction n'attend
pas l'avis ; la question juridique reste posée (demande STU-1).

Proposition de rangée **n° 20** pour `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (fichier de la coordination ; la n° 19
existe) :

> | 20 | Noms des méthodes prêtes à l'emploi inspirées de référentiels connus (REV-PI-4, Q-STU-1) | Le logiciel propose des méthodes **inspirées** de pratiques connues, écrites avec un vocabulaire générique, sans aucun texte des manuels officiels ni du Guide Scrum. Leur nom affiché contient, par choix du propriétaire du 2026-10-23, une mention du type « (inspirée de PRINCE2®, marque de PeopleCert, méthode non affiliée ni approuvée) », de même pour ITIL® (PeopleCert) et le PMBOK® Guide (PMI). (1) Cette mention est-elle un usage permis d'une marque pour désigner l'objet du produit (règlement (UE) 2017/1001, art. 14 ; CPI, art. L. 713-6), dans un logiciel vendu ou distribué gratuitement (D-29), ou faut-il une licence du titulaire (programme payant de PeopleCert) ? (2) Si elle n'est pas permise, quelle forme l'est (description seulement, aucune mention) ? (3) Les termes « Scrum », « sprint », « carnet de produit », « Kanban », « cycle en V » sont-ils libres ? Le Guide Scrum est sous CC BY-SA 4.0 : sans aucune phrase reprise, aucune obligation n'en découle-t-elle ? (4) Les méthodes exportées par les utilisateurs (D-29) peuvent-elles circuler avec ces mentions ? |

## 3. Contenu : les méthodes prêtes à l'emploi

### 3.1 Les huit méthodes [D : Q-STU-2]

| Clé (neutre, définitive) | Nom affiché | Idée |
|---|---|---|
| `pret.etapes` | Gestion par étapes contrôlées (inspirée de PRINCE2®…) | Justification continue, étapes avec décision de poursuivre, tolérances d'exemple, registres (risques, problèmes, enseignements), comité de pilotage |
| `pret.services` | Gestion des services et des changements (inspirée d'ITIL®…) | Mise en service d'un service informatique : demandes, incidents, problèmes, changements évalués et autorisés, mises en production, niveaux de service, amélioration continue |
| `pret.iterations_courtes` | Scrum : itérations courtes | Carnet de produit, sprints, tâches, incréments, obstacles |
| `pret.agile` | Agile itératif | Vision, versions, histoires utilisateur, itérations, démonstrations |
| `pret.flux` | Kanban : flux continu | Flux à colonnes, classes de service, durée de traversée calculée, revue du flux |
| `pret.cycle_v` | Cycle en V | Exigences, conceptions, réalisation, tests, intégration, validation, mise en service ; exigences reliées aux cas de test |
| `pret.cinq_temps` | Management de projet en cinq temps (inspiré du PMBOK® Guide…) | Initialisation, planification, exécution, maîtrise, clôture ; parties prenantes, lots de travaux, changements, enseignements |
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
    lancement »), proposés décochés ou cochés selon la personne à la création (stu-T7).
12. **Marquage « exemple, modifiable »** : description de la méthode, de chaque type porteur de valeurs d'exemple et de
    chaque bloc de module : « Valeurs d'exemple, modifiables dans Méthodes ; aucune n'est une règle de votre organisation. »
13. **Zéro alerte de simulation** (comme les méthodes fournies : `studio-simulation.test.ts:307-310`).

Limites du contrat, assumées [V] : pas de limite d'en-cours par colonne (O-STU-4) ; pas de calcul entre éléments
(vélocité, total des charges) ; pas de date du jour dans les formules ; le sprint est un type d'élément.

## 4. Tranches

Estimations en heures de session et en cycles (R-52). Ordre proposé : stu-T1 ; stu-T3a (bibliothèque + 4 méthodes) ;
stu-T3b ; stu-T7 (après le contrat) ; stu-T2 (après le contrat de la grille, comme le veut le plan) ; stu-T4 et stu-T5
selon la file `core/**` (UC08) et les réponses de SD.

### stu-T1 — Jalons au Studio (REV-ST-3 a ; UC-09, UC-12) — 5 à 7 h, 1 cycle

- Éditeur : livrables attendus d'une phase (types cochés), prérequis d'un jalon (« tous les éléments de… », « au moins N
  éléments de… », « fiche du projet… », portée phase ou projet, condition par `condition-builder.ts`), dérogation permise,
  jalon de clôture ; bandeau « ne se modifient pas encore ici » retiré.
- Consultation : livrables, prérequis, dérogation, clôture.
- Simulation (gravité `warning`) : prérequis sur un type sans état de la catégorie exigée (ex. « terminé ») ; prérequis
  sur un type qu'aucune vue ne montre ; condition jamais satisfaisable (champ `enum` comparé à une option absente) ;
  jalon dérogeable sans prérequis. Exigence : `builtin.phases@1.0.0` (figée) reste à zéro alerte.
- Rôles de projet (f) : rien à construire (phrase déjà affichée) ; l'essai « décideur sans droit » est laissé à PIL.
- Guide : `docs/guide/05-phases-jalons.md` corrigé (file `docs/guide/**`).
- Fichiers : `src/core/studio/milestone-editing.ts` (nouveau), `src/core/studio/simulation.ts`,
  `features/studio/ViewsPhasesEditor.tsx`, `features/studio/MilestoneEditor.tsx` (nouveau), `MethodViewer.tsx`,
  `labels.ts`, `studio.css` ; `tests/unit/stu-jalons.test.ts`, cas ajoutés à `tests/unit/studio-simulation.test.ts`,
  `tests/e2e/stu-jalons.spec.ts`.
- Essais capables d'échouer : une méthode faite **de zéro** au Studio, prérequis « au moins 1 livrable terminé » pour
  sortir du Cadrage, publiée ; sur un projet réel, la décision de jalon est refusée, acceptée par dérogation motivée, puis
  acceptée après validation du livrable ; redémarrage, prérequis conservés ; chaque règle de simulation a un cas positif et
  un cas négatif ; rouge vérifié avant correctif (aujourd'hui la définition enregistrée n'a pas de `checks`).

### stu-T3a / stu-T3b — Bibliothèque et méthodes prêtes à l'emploi (REV-PI-4, Q-STU-6 ; UC-04) — 14 à 17 h + 12 à 14 h, 2 cycles chacune

- Bibliothèque [P] : `src/core/methods/library/**` (nouveau) : un fichier figé par méthode et version
  (`<nom>-1.0.0.ts`, littéral autonome, sans dépendance vers `recommended.ts`), un index ; **pas** dans `BUILTIN_METHODS`
  (rien d'installé d'office, Q-STU-6).
- Ajout à l'espace [P] : l'écran « Méthodes » ouvre « Méthodes prêtes à l'emploi » (nom, idée, contenu résumé, mention
  « exemples modifiables ») ; « Ajouter à l'espace » appelle **au premier niveau** `methods.importDefinition` avec la
  définition de la bibliothèque. Avantages vérifiés : aucune API ni droit nouveaux (ajouter = importer, administrateur,
  REV-ST-2) ; captée et répliquée en équipe ; le point reçoit la **définition complète**, donc un point plus ancien que le
  poste l'accepte (pas de dépendance de version du logiciel). Origine affichée « Prête à l'emploi » quand clé, version et
  empreinte égalent une entrée de la bibliothèque (fonction de `src/core/studio/`, sans colonne nouvelle). Une nouvelle
  version de la bibliothèque s'ajoute de la même façon ; un projet y passe par la migration habituelle (même clé).
- stu-T3a : bibliothèque, écran, `pret.etapes`, `pret.iterations_courtes`, `pret.flux`, `pret.cycle_v` ; stu-T3b : les
  quatre autres.
- Fichiers : `src/core/methods/library/**`, `src/core/studio/library.ts` (origine, résumé), `features/studio/LibraryDialog.tsx`
  (nouveau), `StudioPage.tsx` ; essais ci-dessous ; page du guide « Méthodes prêtes à l'emploi » (file `docs/guide/**`).
- Essais capables d'échouer :
  - `tests/unit/stu-bibliotheque.test.ts` : complétude §3.2 point par point pour chaque entrée ; `validateMethodDefinition`
    sans erreur ; **zéro alerte** de simulation ; empreintes épinglées (version figée) et numéros jamais réutilisés ;
    marques seulement dans nom et description, toujours avec la mention complète ; aucune clé `builtin.` ; aucune trace
    « Exempleville », « Expression de besoin », « Méthode simple/par phases/vierge » ; témoin : retirer le bloc `risks` d'une
    copie fait échouer l'essai.
  - `tests/integration/stu-bibliotheque.test.ts` : ajout dans un espace neuf et dans un espace existant (méthodes fournies
    et projets inchangés) ; second ajout sans effet ; `moduleBlockIssues` vide avec les modules réels ; projet créé avec
    chaque méthode : action avec charge, risque coté, ligne budgétaire, réunion d'un type de la méthode, document, jalon
    refusé puis accepté ; ajout répliqué vers un second point simulé, projet créé sur le second poste accepté par le point.
  - `tests/e2e/stu-bibliotheque.spec.ts` : Marc ajoute « Scrum » et « Cycle en V », crée un projet de chacune ; onglets
    Risques, Budget, Réunions, Phases alimentés ; redémarrage réel ; Olga (Observatrice) ne voit pas « Ajouter ».
  - Les essais existants qui appliquent une règle à `BUILTIN_METHODS` sont étendus à la bibliothèque (simulation,
    `risks.test.ts:207-217`).

### stu-T7 — Éléments de départ (Q-STU-4) — 5 à 7 h, 1 à 2 cycles ; attend le contrat

- Contrat (coordination, demande STU-3) : champ additif facultatif `starterItems` de `MethodDefinition` (type, titre, phase,
  valeurs d'exemple, coché par défaut ou non) ; validation croisée (type et phase connus) dans `method-validation.ts`.
- Assistant de création (`NewProjectWizard.tsx`, zone **U**, demande STU-7) : étape « Éléments de départ » ; création par
  `items.create` après `projects.create`, au nom de la personne, avec ses droits ; rien créé si décoché.
- Studio : édition des éléments de départ d'une méthode (`features/studio/`).
- Essais : liste proposée, décocher un élément, éléments créés avec phase et valeurs ; refus propre si la personne n'a pas
  le droit de créer ce type ; méthode sans éléments de départ inchangée.

### stu-T2 — Boutons selon les droits et export sans mon nom (REV-ST-3 b, c, g ; UC-13) — 3 à 4 h, 1 cycle ; après le contrat de la grille

- Chaque bouton du Studio, de la bibliothèque des packs (`features/packs/LibraryPage.tsx`, zone G/COORD : demande) et
  « Insérer depuis un pack » n'apparaît que si le compte a la capacité, via `renderer/components/permissions.ts` ;
  correspondance ligne « Méthodes » → capacités donnée par le contrat de la grille.
- Case « Exporter sans mon nom » dans `PackDialogs.tsx`.
- Essais : `tests/e2e/stu-boutons.spec.ts` en équipe : Observatrice avec rôle sur tout l'espace (voit « Exporter »,
  `catalog.ts:222`) puis sur un seul projet (ne le voit pas) ; Responsable (brouillons, pas « Publier ») ; Administrateur
  (tout). Export sans nom **à l'écran** (case cochée, fichier sans auteur ; l'essai de service existant ne suffit pas).

### stu-T4 — Changer de méthode vers une copie (REV-ST-1 ; UC-14) — 12 à 16 h, 2 à 3 cycles

- Filiation par **clé** : colonne `derived_from_key` de `method_versions` (nouvelle migration `core`), remplie à la copie,
  répliquée ; rattrapage des copies existantes depuis `draft_created.data.from` (essai de concordance des empreintes de
  tables, `sync/concordance.ts`) ; filiation **aussi** écrite dans le pack exporté (champ facultatif du format de pack,
  `src/core/studio/pack.ts`) pour qu'une copie importée d'un autre espace reste une cible.
- Cible permise : méthode dont la filiation remonte, par copies successives, à la méthode du projet ; pas de retour vers
  l'ancêtre (O-STU-1).
- Contrat (STU-3) : `toKey` facultatif sur `projects.migrationPlan` et `projects.migrate`, filiation dans
  `MethodVersionSummary` ; `project_migrations` + instantané avec `from_key`/`to_key` ; l'annulation remet clé, version et
  phase ; historique et messages nomment la méthode, pas seulement la version.
- Modèles de documents : régénération bloquée après changement de clé (`documents/service.ts:1705`) → demande à SD (STU-5 b)
  d'accepter un modèle dont la clé est un ancêtre de celle du projet ; d'ici là, l'écran d'examen liste ces modèles et dit
  qu'ils ne pourront plus servir à ce projet (limite écrite), et la tranche n'est pas déclarée finie.
- Tableau de bord personnel : reporté de l'ancienne clé vers la nouvelle à l'acceptation (zone U `shell/menu/**` : demande).
- Droit : migrer exige de voir tout le projet (REV-DR-8) : **réutilisation** du prédicat de PIL (D-PIL-2), pas une copie.
- Version du logiciel : un point plus ancien refuse `toKey` (schéma strict) → message clair « mettez à jour le point
  d'abord » (règle de mise à niveau, demande STU-8).
- Fichiers : `src/backend/modules/core/{methods,project-migration,migrations,handlers,phases,projects}.ts` (file `core/**`),
  `src/core/domain/migration.ts`, `src/core/studio/pack.ts`, `contracts/api/core.ts`, `contracts/entities.ts`,
  `MigrationPanel.tsx` (U), `tests/unit/migrations-frozen.test.ts` ; essais `tests/integration/stu-migration-copie.test.ts`,
  `tests/e2e/stu-migration-copie.spec.ts`.
- Essais capables d'échouer : Travaux (Méthode simple) → « Méthode Structure » copiée : états à faire correspondre, valeurs
  perdues confirmées, annulation qui rend clé, version et phase ; refus vers une méthode sans filiation ; refus d'annuler
  après modification ; copie importée d'un autre espace acceptée comme cible ; réplication de la migration et de la
  filiation vers un second point simulé (empreintes de tables égales) ; lecteur partiel refusé.

### stu-T5 — Brouillon jamais écrasé, publication connectée (REV-ST-3 e ; UC-13) — 8 à 10 h, 2 cycles ; partie équipe avec SD

- Sur un poste : `methods.updateDraft` reçoit `baseChecksum` **facultatif** (les opérations déjà en file restent
  acceptées) ; si le brouillon a changé, `CONFLICT` avec la version actuelle ; choix « garder la mienne », « prendre la
  sienne », « copier la mienne dans un nouveau brouillon ».
- Entre deux PC hors ligne : le conflit n'apparaît qu'au rejeu sur le point, et la détection des conflits du point ne
  couvre que les éléments (`sync/conflicts.ts`) : demande à SD (STU-5 c) d'un conflit « brouillon de méthode » présenté
  avec le même choix (jamais un refus silencieux vers le dossier de récupération).
- Publication connectée en équipe : mécanisme de D-SD-12/15 réutilisé quand SD l'aura construit.
- Fichiers : `methods.ts` (file `core/**`), `contracts/api/core.ts`, `features/studio/DraftEditor.tsx` (avec AP T11 :
  même fichier et même appel, demande STU-9) ; essais `tests/integration/stu-brouillon-conflit.test.ts` (un poste, puis
  deux points simulés hors ligne), `tests/e2e/stu-brouillon-conflit.spec.ts`.

### stu-T6 — Partage en équipe (REV-ST-3 d) — 3 à 4 h, 1 cycle

- Méthode importée depuis un fichier : l'écran lit le pack (`studio.readPack`, aperçu étendu pour rendre la définition :
  contrat `studio.ts`) puis appelle `methods.importDefinition` **au premier niveau** : captée et répliquée ; `studio.importPack`
  reste pour la compatibilité.
- Packs d'éléments : réplication = SD T7 (demande STU-5 a de l'avancer ; aucune construction par STU).
- Essai : `tests/integration/stu-partage-import.test.ts` : pack importé sur A, méthode reçue par B, projet créé sur B accepté.

## Fichiers attribués (§5)

Zone demandée à la coordination (moment A, et moment B avec U pour l'écran « Méthodes ») :

- `docs/chantiers/STU-studio-methodes.md`
- `src/core/methods/library/**` (nouveau)
- `src/core/studio/milestone-editing.ts`, `src/core/studio/library.ts` (nouveaux) ; `src/core/studio/simulation.ts` ; `src/core/studio/pack.ts` (stu-T4)
- `src/renderer/features/studio/MilestoneEditor.tsx`, `src/renderer/features/studio/LibraryDialog.tsx` (nouveaux) ;
  `ViewsPhasesEditor.tsx`, `MethodViewer.tsx`, `StudioPage.tsx`, `PackDialogs.tsx`, `DraftEditor.tsx`, `labels.ts`, `studio.css`
- `src/core/contracts/api/studio.ts` (aperçu de `studio.readPack`, stu-T6 ; journal par la coordination)
- `tests/unit/stu-*.test.ts`, `tests/integration/stu-*.test.ts`, `tests/e2e/stu-*.spec.ts` ; cas ajoutés à
  `tests/unit/studio-simulation.test.ts`, `tests/unit/risks.test.ts` (extension à la bibliothèque)

Partagés, une tranche à la fois, selon la table d'ordre de passage : `src/backend/modules/core/**` (UC08 ; stu-T4, T5) ;
`src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts`, `src/core/contracts/method.ts` (coordination ; T4, T5,
T7) ; `src/core/domain/migration.ts`, `src/core/domain/method-validation.ts` (coordination ; T4, T7) ;
`tests/unit/migrations-frozen.test.ts` ; `docs/guide/**` (file UC08) ; `NewProjectWizard.tsx`, `MigrationPanel.tsx`,
`shell/menu/**` (U ; T4, T7) ; `features/packs/LibraryPage.tsx` (G/COORD ; T2).

Lignes de registre à transférer de COORD à STU : `UC09.phases-studio`, `UC12.simulation`, `UC13.studio-publication-packs` ;
lignes nouvelles : `UC04.methodes-pretes`, `UC04.elements-depart`, `UC09.jalons-studio`, `UC12.simulation-jalons`,
`UC13.boutons-droits`, `UC13.export-anonyme`, `UC13.brouillon-conflit`, `UC13.partage-import`, `UC14.migration-copie`.
**Restent à COORD** (fichiers communs, P-1) : `UC07.studio-types-champs`, `UC08.vues-studio`, `UC08.sections-studio`,
`UC10.studio-workflows`, `UC10.modeles-workflow`, `UC11.saisie-formules`, `UC11.ecarts-formules`, `UC12.regle-formulaire`,
`UC13.impact-documentaire`, `UC13.emplacements-packs`, `UC38.origine-visible` : STU modifie leurs fichiers seulement aux
endroits de ses tranches, annoncés (P-6). Hors zone : `src/core/methods/builtin/**` et `tests/unit/builtin-frozen.test.ts`
(rien à changer : Q-STU-6), `src/core/access/**`, `documents/**`, `sync/**`, `backend/modules/packs/**`, `tests/e2e/phases.spec.ts`.

## 6. Demandes au coordinateur

| Id | Statut | Objet | Bloque |
|---|---|---|---|
| STU-1 | en attente d'une réponse | Insérer la rangée n° 20 (§2) dans `POINTS_A_VALIDER_LICENCE.md` et la transmettre au propriétaire | rien (mention retirée par nouvelle version si avis défavorable) |
| STU-2 | en attente d'une réponse | Moment A : inscrire la zone §5 et les lignes ; moment B avec U pour l'écran « Méthodes » (`ERGO.ecrans-prioritaires`) | toute construction |
| STU-2b | en attente d'une réponse | Contrôle automatique sur la v2 (`check-overlaps --chantier STU --base origin/claude/cool-curie-c6snmd`, 2026-10-23) : bloquant `ATTRIBUTION_DOUBLE` sur `src/core/studio/simulation.ts` (aussi dans la fiche du chantier R, rôles de projet, intégré) : retirer de R ou marquer « partagé, une tranche à la fois » ; à examiner `FICHIER_ATTRIBUE_AILLEURS` sur `simulation.ts` (UC12.simulation, UC12.regle-formulaire), `pack.ts` (UC13.studio-publication-packs), `MethodViewer.tsx` (UC38.origine-visible) : réglés par les transferts de STU-2 ou par un passage annoncé (P-6) | T1, T4 |
| STU-3 | en attente d'une réponse | Contrats : `starterItems` (T7) ; `toKey`, filiation, `from_key`/`to_key` (T4) ; `baseChecksum` facultatif (T5) ; rédaction par la coordination ou délégation avec relecture | T4, T5, T7 |
| STU-4 | en attente d'une réponse | Ligne « Méthodes » de la grille, deux options : (A) Voir = consulter, exporter, lire les packs ; Modifier = brouillons et packs (`packs.create`) ; publier, déprécier, remettre, importer (`methods.importDefinition`, `studio.importPack`, `packs.import`, ajout depuis la bibliothèque) réservés à l'Administrateur par une case « Publier » ou par la ligne administrateur (la grille n'a que Aucun/Voir/Modifier) ; (B) `packs.import` dans Modifier. Recommandé : A (REV-ST-2 « importer pour l'Administrateur »). Pas de case « seulement ce qui le concerne » ; réglages `modules.finance` d'une méthode sur cette ligne | T2 |
| STU-5 | en attente d'une réponse | À SD : (a) avancer T7 (packs) ; (b) modèle de document utilisable par un projet dont la méthode descend de celle du modèle ; (c) conflit « brouillon de méthode » au rejeu ; (d) mécanisme de publication connectée réutilisable | T6 (packs), T4 (fin), T5 (équipe) |
| STU-6 | en attente d'une réponse | Places de STU dans les files `core/**` et `docs/guide/**` | guide de T1, T3 ; T4, T5 |
| STU-7 | en attente d'une réponse | À U : étape « Éléments de départ » de l'assistant ; report du tableau de bord personnel à la migration ; `MigrationPanel.tsx` | T7, T4 |
| STU-8 | en attente d'une réponse | Règle de mise à niveau en équipe (le point d'abord) et message d'un point plus ancien | T4, T5 |
| STU-9 | en attente d'une réponse | À AP et SEC : AP T11 et stu-T1/T5 touchent `DraftEditor.tsx` et `methods.updateDraft` (ordre à fixer) ; nouvelles alertes de simulation visibles dans l'inspection des extensions (`extensions/service.ts:452`, `core/extensions/plan.ts:163`, SEC) | T1, T5 |
| STU-10 | en attente d'une réponse | À PIL : réutiliser le prédicat « lit chaque élément du projet » (D-PIL-2) pour la migration | T4 |

## 7. Questions au propriétaire

Posées et répondues le 2026-10-23 (§ Origine) : Q-STU-1 à Q-STU-7. Aucune autre en attente.

## 8. Points ouverts

- O-STU-1 : retour d'une copie vers la méthode d'origine : non permis par stu-T4 [P] ; à confirmer si un besoin apparaît.
- O-STU-2 : copies faites avant stu-T4 dont le journal a été tronqué (restauration ancienne) : sans filiation.
- O-STU-3 : fichiers modèles (Word…) d'exemple par méthode : tranche de SD, non demandée.
- O-STU-4 : limite d'en-cours Kanban, calculs entre éléments : écarts du noyau à ouvrir (`ECARTS.md`).
- O-STU-5 : recette humaine du Studio sous Windows 11 et à deux vrais PC : jamais faite ; aucun UC « vérifié » sans elle.
- O-STU-6 : avis juridique (STU-1) : si défavorable, nouvelle version de chaque méthode sans mention.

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

## Journal

- 2026-10-23 : session lancée ; lectures obligatoires faites ; branche avancée sur `origin/claude/cool-curie-c6snmd`
  (`976bcdce`) ; état réel relevé ; fiche v1 poussée.
- 2026-10-23 : relecture hostile de la v1 (agent Opus 5.5, xhigh) : « approuvable après corrections » ; sept questions
  posées au propriétaire et répondues (Q-STU-1 à Q-STU-7) ; fiche v2. Prochaine étape : relecture hostile de la v2, puis
  inscription de la zone par la coordination (STU-2) ; aucune construction avant.
- 2026-10-23 : section « Fichiers attribués » renommée pour le contrôle automatique ; résultat : 1 bloquant (`simulation.ts`, chantier R), 4 à examiner (demande STU-2b).
