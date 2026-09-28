# Contrats communs — référence pour le travail parallèle

Version des contrats : **1** (2026-09-26). Responsable unique de tous les contrats partagés : **la session de
coordination**. Un chantier ne modifie jamais un contrat partagé : il écrit une *demande de modification* dans sa
fiche (`docs/chantiers/<X>.md`, section « Demandes au coordinateur ») et contourne provisoirement dans son module.

## 1. Inventaire des contrats

| Contrat | Fichier(s) | Contenu | Responsable |
|---|---|---|---|
| Modèle de méthode | `src/core/contracts/method.ts` | Format `project-os/method` v1 : champs, types d'objets, traits, rôles, workflows, conditions, vues, phases, blocs `modules` | Coordination |
| Entités d'exécution | `src/core/contracts/entities.ts` | Espace, méthode stockée, projet, objet, provenance, lien, proposition, événement, notification | Coordination |
| Erreurs | `src/core/contracts/errors.ts` | Codes stables, `PosError`, `Issue` | Coordination |
| API du noyau | `src/core/contracts/api/core.ts` | `app.*`, `profile.*`, `workspace.*`, `methods.*`, `projects.*`, `items.*`, `links.*`, `proposals.*`, `history.*` | Coordination |
| API du shell desktop | `src/core/contracts/api/shell.ts` | Dialogues natifs, ouverture de fichiers de l'espace | Coordination |
| API de module | `src/core/contracts/api/<module>.ts` | Méthodes `<module>.*` | **Le chantier du module** |
| Pont interface | `src/core/contracts/bridge.ts` | `window.projectOs` : `invoke`, `on`, événements | Coordination |
| Format d'espace | `src/backend/workspace/layout.ts` | Dossier, manifeste v1, base, `files/`, verrou | Coordination |
| Module backend | `src/backend/modules/types.ts` | `BackendModule` : `id`, `migrations`, `createHandlers`, `onSessionOpen`, `beforeMigrate` (synchrone ou asynchrone, EC-25), `guardApi` (contrôle d'accès de tout appel d'API, appels imbriqués compris, 2026-09-28) | Coordination |
| Coffre des secrets du poste | `src/backend/app/secrets.ts`, `ModuleContext.secrets` | `SecretStore` ; chaque module reçoit dans **son** contexte une vue limitée à ses clés `<module>/…` (`ctx.secrets`) ; le coffre complet n'est conservé ni exposé par l'application ; jamais en clair, jamais dans un espace | Coordination |
| Précisions des capacités | `src/core/access/**` | Libellé, nature, portée des méthodes d'API ; catalogue déduit de `API_PARAM_SCHEMAS` ; règle par défaut (RC-03) | **Chantier K** (seul) |
| Module d'interface | `src/renderer/features/types.ts` | `FeatureModule` : sections d'espace, onglets de projet, `ProjectContext` | Coordination |
| Méthodes fournies | `src/core/methods/builtin/*.ts` | `builtin.simple`, `builtin.blank` | Coordination |

## 2. Modèle de données

Voir `ARCHITECTURE.md` §3. Règles à respecter par tous les modules :

1. **Un objet métier = un `Item`** (identifiant UUID v7, référence lisible). Une réunion, une décision, un risque sont
   des objets de types configurés. Un module peut stocker des *compléments* (ordre du jour, notes, pièces jointes)
   dans ses propres tables, rattachés à l'identifiant de l'objet, mais ne crée pas d'entité concurrente.
2. **Aucune écriture hors transaction ni sans événement** : utiliser `session.tx(() => { …; session.record({...}) })`.
3. **Aucun libellé métier dans le code** : s'appuyer sur les traits, rôles et catégories d'état ; lire les libellés
   dans la définition de méthode.
4. **Valeurs de champs** validées par `applyFieldPatch` / `initialFieldValues` (`src/core/domain/fields.ts`).
5. **Propositions** : tout ce qui vient d'une réunion, d'un import ou d'une IA et doit devenir officiel passe par
   `proposals.create` puis une acceptation humaine explicite (`proposals.accept`). **Import confirmé** (réponse
   H-5 du 2026-09-27, hypothèse réversible) : la confirmation explicite de l'aperçu d'import vaut acceptation
   humaine, à quatre conditions :
   1. l'état visé est montré ligne par ligne ;
   2. une ligne qui arrive dans un état terminé d'un type de trait `decision` est signalée « décision importée comme
      prise » et demande une confirmation distincte ;
   3. la provenance (`import`), le fichier, la ligne et l'auteur de la confirmation sont enregistrés ;
   4. aucune condition de transition n'est contournée.

   **Synchronisation confirmée d'un connecteur** (revue du lancement de J, 2026-09-27, hypothèse réversible) : la
   confirmation explicite de l'application d'une synchronisation (UC-39) vaut acceptation humaine, aux mêmes quatre
   conditions : changements et états visés montrés ligne par ligne, conflits tranchés un à un ; décision arrivant
   dans un état terminé signalée et confirmée à part ; provenance `connector` (connexion, synchronisation, source
   lisible) et auteur de la confirmation enregistrés ; aucune condition de transition contournée.

   **Application par politique** (RC-01, RC-04 du 2026-09-28) : pour un connecteur, un import planifié, une
   extension ou un automatisme **non IA**, une politique explicite (de la connexion, de l'extension), accordée par une
   permission (R-21), peut autoriser l'application **sans confirmation de chaque synchronisation**, aux conditions
   suivantes :
   1. exécution par les services du noyau, avec les mêmes contrôles qu'une saisie ; aucune condition de transition
      contournée ;
   2. provenance (connexion ou extension, source lisible) et compte qui a configuré la politique enregistrés ; trace
      dans l'historique ;
   3. réversible quand c'est possible ;
   4. **confirmation des opérations sensibles**, désignées par la politique ; à défaut de choix, **au minimum** :
      suppression ou archivage d'un objet, écrasement d'une valeur modifiée des deux côtés, décision arrivant dans un
      état terminé ; **plus** celles que fixe la conception du domaine (`conception/FOURNISSEURS.md` §3.1 : premier
      envoi hors du poste, élargissement du périmètre ; `conception/EXTENSIONS_CODE.md` §3.1 : action en masse,
      première écriture hors du périmètre) — valeurs prudentes par défaut, réversibles.

   Sans politique, la confirmation ligne par ligne ci-dessus s'applique. Les **sorties d'IA** passent toujours par
   `proposals.create` et une acceptation humaine (D-08). Qui peut confirmer un import ou une synchronisation, ou
   configurer une politique, relève des droits (R-03, R-21).
6. **Liens** : genres du noyau `relates`, `depends_on`, `produced_by`, `decided_in` ; genres propres à un module
   préfixés (`meetings.agenda_item`).

## 3. Persistance locale

- Migrations : `src/backend/modules/<module>/migrations.ts`, identifiants `<module>.NNNN_nom`, **jamais modifiées
  après fusion** ; tables préfixées par le module (`meeting_…`, `backup_…`).
- Fichiers gérés : sous `files/<module>/…` dans le dossier de l'espace, métadonnées en base.
- Interdits : écrire hors du dossier de l'espace (sauf export explicite choisi par l'utilisateur), modifier
  `events`, modifier une version de méthode publiée, contourner le verrou. Exception consignée (revue du moment C de I,
  C-I-11) : des fichiers de travail peuvent être écrits dans le dossier temporaire du système pendant une opération
  (sauvegarde, inspection et installation d'une extension) et sont supprimés à sa fin, y compris en cas d'échec.
  Connecteurs par fichiers (UC-39) : le fichier d'échange d'une connexion est choisi par l'utilisateur hors de l'espace
  et réécrit à chaque synchronisation confirmée ; l'écriture passe par un fichier temporaire placé à côté
  (`.project-os-tmp`), puis un renommage, la version précédente étant copiée dans l'espace (revue du moment C de J).
- Sauvegarde automatique avant migration : via le crochet `beforeMigrate` (module `backup`), asynchrone depuis l'écart
  EC-25 : progression annoncée à l'ouverture (`workspace.opening`), annulable jusqu'au début des migrations.

## 4. Configuration des méthodes

- Format `project-os/method` v1 (`method.ts`) ; validation structurelle (zod) + cohérence croisée
  (`validateMethodDefinition`).
- Cycle : brouillon (`methods.createDraft`, `updateDraft`) → publication immuable (`methods.publish`) →
  import sans remplacement silencieux (`methods.importDefinition`).
- Configuration propre à un module : bloc `modules.<id>` de la définition, validé par le module ; en son absence, le
  module applique un comportement par défaut documenté.
- Toute modification d'une méthode fournie incrémente sa version (les versions déjà installées restent intactes).

## 5. Interfaces entre modules

### Backend

```ts
// src/backend/modules/<module>/index.ts
export const monModule: BackendModule = {
  id: 'monmodule',
  migrations: [/* monmodule.0001_… */],
  createHandlers: (ctx) => ({ 'monmodule.faire': (p) => ctx.requireSession()… }),
};
```

Un module peut utiliser : les services du noyau (`session.items`, `session.projects`, `session.links`,
`session.proposals`, `session.history`, `session.methods`), `session.db` pour **ses propres tables**, `ctx.app`
(espaces, profil). Il ne peut pas importer un autre module.

### Interface

```ts
// src/renderer/features/<module>/index.tsx
export const monFeature: FeatureModule = {
  id: 'monmodule',
  sections: [{ key: 'monmodule', label: '…', order: 20, render: () => <MaPage /> }],
  projectTabs: [{ key: 'monmodule', label: '…', order: 10, isAvailable: (ctx) => …, render: (ctx) => <MonOnglet ctx={ctx} /> }],
};
```

Un module d'interface appelle l'API par `call('<méthode>', params)` (`src/renderer/api/client.ts`), charge ses données
avec `useQuery` (rechargement automatique après écriture), réutilise `components/` et, en lecture seule,
`features/projects` (ex. `StateBadge`, `ItemEditor` via `ctx.openItem`). Styles : fichier CSS du module, classes
préfixées par l'identifiant du module ; ne pas modifier `styles.css`.

## 6. Critères de qualité (définition de « terminé » technique)

Un chantier ne demande l'intégration que si **tout** est vrai :

1. `npm run verify` passe (types, frontières, tests unitaires/intégration, e2e Electron).
2. Chaque UC revendiqué a **au moins un parcours e2e** dans l'application assemblée et des tests d'intégration des
   règles (cas nominal + erreurs principales + persistance après réouverture quand c'est pertinent).
3. Erreurs : codes du contrat, message compréhensible en français, aucun échec silencieux, aucune écriture partielle.
4. Accessibilité : champs étiquetés, navigation clavier, focus géré dans les dialogues, information jamais portée par
   la seule couleur.
5. Interface en français ; libellés neutres quand ils dépendent d'un type configuré (pas de « Nouvelle risque »).
6. Aucune dépendance nouvelle sans revue de licence consignée (licence permissive pour ce qui est distribué) ;
   `npm run licenses` passe.
7. Aucun appel réseau dans un parcours essentiel ; aucune fonction essentielle dépendante d'une IA.
8. Fiche de chantier à jour : UC couverts, fichiers, commandes exécutées et résultats, limites, questions ouvertes.

Statuts de suivi (`DELIVERY_PLAN.md`) : `non commencé`, `en conception`, `en développement`, `intégré`, `vérifié`,
`bloqué`. **Intégré** = fusionné dans la branche de coordination et tests verts sur l'assemblage ; **vérifié** = en plus,
parcours e2e de l'UC passé sur l'application assemblée (et, pour UC-01, sur Windows).

## 7. Processus de modification d'un contrat

1. Le chantier décrit le besoin dans sa fiche (contexte, proposition, compatibilité).
2. La coordination tranche, modifie le contrat sur la branche de coordination, incrémente le journal ci-dessous.
3. Les chantiers fusionnent la branche de coordination dans leur branche.
Changement additif = même version de contrat ; changement incompatible = nouvelle version + migration.

## 8. Journal des contrats

| Date | Contrat | Changement | Compatibilité |
|---|---|---|---|
| 2026-09-26 | Tous | Version 1 initiale (tranche 1) | — |
| 2026-09-26 | API noyau | Ajout `methods.importDefinition`, `app.startup` | Additif |
| 2026-09-26 | Module backend | Ajout du crochet `beforeMigrate` | Additif |
| 2026-09-26 | Méthode | Ajout de l'indicateur facultatif `blocked` sur les états de workflow (blocages du cockpit, UC-15) | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.1.0 (état « Bloquée » marqué `blocked`) ; 1.0.0 figée et toujours installée ; empreintes des versions figées vérifiées par `tests/unit/builtin-frozen.test.ts` | Additif |
| 2026-09-26 | Méthode | UC-11 : champs calculés (`FieldDef.formula`, expressions déclaratives), comparaison entre champs dans les conditions (`otherField`), contrôles de cohérence par type (`rules`, gravité `error`/`warning`), transitions dérogeables (`derogable`) | Additif |
| 2026-09-26 | API noyau / entités | `items.transition` accepte `derogation: { reason }` ; `TransitionOption.derogable` ; détails `TRANSITION_BLOCKED` : `{ reasons, derogable }` | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.2.0 : durée calculée, contrôle « échéance ≥ début », alerte « action en cours sans responsable » ; 1.1.0 figée | Additif |

| 2026-09-26 | API noyau / entités | UC-14 : `projects.migrationPlan`, `projects.migrate`, `projects.migrations`, `projects.revertMigration` ; entités `MigrationPlan`, `MigrationRecord` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0002_project_migrations` (instantanés de migration de projet) | Additif (appliquée à l'ouverture des espaces existants) |

| 2026-09-26 | Module `backup` | Contrat `backup.*` (9 méthodes) intégré ; format d'archive `project-os/backup` v1 ; export `project-os/export` v1 | Additif (module) |
| 2026-09-26 | Module `meetings` | Contrat `meetings.*` (24 méthodes) intégré ; bloc de méthode `modules.meetings` (`MeetingsConfigSchema`) | Additif (module) |
| 2026-09-26 | Convention d'historique | Les événements d'un module peuvent porter un résumé français dans `data.summary`, affiché par l'historique | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.3.0 : vue liste « Registre des réunions » (l'onglet « Réunions » est celui du module) ; 1.2.0 figée | Additif |
| 2026-09-26 | Noyau | `proposals.reject` refuse désormais un projet clôturé ou archivé (comme `accept`) | Correctif |
| 2026-09-26 | Méthode | Trait `document` (documents gérés : le statut documentaire est le workflow du type) | Additif |
| 2026-09-26 | Registres | Modules pré-câblés pour la vague 4 : `documents` (chantier D), `risks` et `finance` (chantier E) | Additif |
| 2026-09-26 | Méthode | Phases exécutables : `PhaseDef.deliverableTypes`, `PhaseDef.exit` (jalon : prérequis `all_items`/`min_items`/`project`, `derogable`), `MethodDefinition.closure` ; pseudo-champ `category` dans les conditions ; colonne de liste `phase` | Additif |
| 2026-09-26 | Entités / API noyau | `Item.phase`, `Project.currentPhase` ; `phases.overview`, `phases.decide` ; `projects.closureOverview`, `close`, `reopen`, `archive`, `unarchive` ; `items.create/update` acceptent `phase` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0003_phases` (colonnes de phase, `project_phases`, `milestone_decisions` en ajout seul) | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.phases` 1.0.0 « Méthode par phases » (exemple générique : Cadrage, Réalisation, Clôture) ; type « Demande de changement » (trait `change`, arbitrage avec impact obligatoire) ; version figée (empreinte vérifiée) | Additif |
| 2026-09-26 | Entités / API noyau | UC-19 : `baselines.list`, `baselines.capture` (changement lié facultatif, approuvé et unique), `baselines.compare` ; entités `Baseline`, `BaselineItem`, `BaselineComparison` ; événement `baseline_captured` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0004_baselines` (`project_baselines` en ajout seul, déclencheurs `IMMUTABLE`) | Additif (appliquée à l'ouverture des espaces existants) |
| 2026-09-26 | Interface (`features/types.ts`) | `ProjectTab.group` facultatif (`pilotage`, `vues`, `suivi`, `projet` ; défaut `suivi`) : onglets du projet regroupés sous des intitulés, sans défilement horizontal ; Risques, Budget et Charge rangés dans « Pilotage » | Additif |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.4.0 et `builtin.phases` 1.1.0 : configuration recommandée des modules Risques et Finance (types `risque` et `ligne_budgetaire`, workflows `risque` et `achat`, enveloppe du projet, charge des actions, blocs `modules.risks` et `modules.finance`) ; `simple` 1.3.0 et `phases` 1.0.0 figées ; les versions courantes sont aussi épinglées par empreinte | Additif (nouvelles versions ; projets existants inchangés, migration explicite UC-14) |
| 2026-09-26 | Interface (`features/types.ts`) | `FeatureModule.cockpitCards` (encarts de module au tableau de bord, agrégés par `registry.cockpitCards()`), `ProjectContext.showTab(tabKey)` ; composant partagé `DashboardCard` | Additif |
| 2026-09-26 | Cockpit | L'avancement exclut les types de trait `risk` et `cost` (suivis par leurs encarts) | Correctif de présentation |
| 2026-09-26 | Entités / API noyau | UC-21 : `CROSS_PROJECT_LINK_KINDS` (`depends_on`) ; `links.create` accepte une cible d'un autre projet pour ces genres (lien rattaché au projet source), refuse les dépendances circulaires ; `links.list` accepte `includeIncoming` | Additif |
| 2026-09-26 | Registres | Module `portfolio` pré-câblé (chantier F) | Additif |
| 2026-09-26 | Entités / API noyau | B-3 : `methods.deprecate` (motif obligatoire), `methods.reinstate` ; `MethodVersionSummary.deprecation` ; une version dépréciée n'est plus proposée pour un nouveau projet ni comme cible de migration ; une nouvelle version doit dépasser toutes les versions diffusées, dépréciées comprises ; événements `deprecated` / `reinstated` | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0005_method_deprecation` (colonnes de dépréciation ; définition toujours immuable) | Additif (appliquée à l'ouverture des espaces existants) |
| 2026-09-26 | Module `documents` | Contrat `documents.*` (23 méthodes) intégré ; migration `documents.0001_init` ; événements `document` et `document_template` (`data.summary`) | Additif (module) |
| 2026-09-26 | Méthodes fournies | `builtin.simple` 1.5.0 et `builtin.phases` 1.2.0 : type « Document » (trait `document`, préfixe `DOC`, cycle documentaire d'exemple En rédaction → À valider → Validé / Abandonné) ; `simple` 1.4.0 et `phases` 1.1.0 figées en définitions autonomes (littéraux, empreintes inchangées) | Additif (nouvelles versions) |
| 2026-09-26 | Méthode | UC-08 / B-1 : `ObjectTypeDef.form` facultatif (`sections` : clé, libellé, description, champs, `collapsed`) ; validation (section en double, champ absent ou cité deux fois) ; champs non cités affichés dans « Autres informations » ; le Studio retire un champ supprimé des sections | Additif |
| 2026-09-26 | Module `portfolio` | Contrat `portfolio.*` (6 méthodes : `overview`, `dependencies`, `targets`, `workload`, `capacities`, `setCapacity`) intégré ; migration `portfolio.0001_capacities` ; événement `portfolio.capacity_set` (`entityKind: 'portfolio_capacity'`) | Additif (module) |
| 2026-09-26 | Registres | Module `imports` pré-câblé (chantier H, UC-06) | Additif |
| 2026-09-26 | Entités / API noyau | F-3 : `PhaseState.plannedEnd` ; `phases.plan` (date prévue du jalon de sortie d'une phase non passée, `null` pour retirer ; événement `milestone_planned`) | Additif |
| 2026-09-26 | Schéma du noyau | Migration `core.0006_phase_planning` (colonne `project_phases.planned_end`) | Additif (appliquée à l'ouverture des espaces existants) |
| 2026-09-26 | Méthodes fournies | **Retrait avant diffusion** de `builtin.simple` 1.4.0 / 1.5.0 et `builtin.phases` 1.1.0 / 1.2.0 (seuils, catégories et statuts d'exemple non validés, à la demande de l'utilisateur) : versions courantes `simple` 1.3.0 et `phases` 1.0.0 ; numéros retirés réservés (contrôlé par `builtin-frozen.test.ts`) ; exemples applicables explicitement (`risks/recommended.ts`, `finance/recommended.ts`, `documents/recommended.ts`) | Retrait (aucune diffusion concernée) |
| 2026-09-27 | Studio (G) | Intégration du chantier G : `form-layout.ts` (opérations de sections sur `ObjectTypeDef.form`), `module-blocks.ts` (blocs `modules.risks`, `modules.finance`, `modules.meetings`), règle de simulation `form_section` ; aucun contrat partagé modifié | Additif |
| 2026-09-27 | API documents (D) | Relances de D : bibliothèque générique (`documents.library`, `addFromLibrary`), `copyTemplate`, `associateTemplate`, association facultative (`methodKey`/`typeKey` nullables), `anonymize`, `templateVersion` à la génération, `TemplateVersion.notices` ; migration `documents.0002_bibliotheque` | Additif |
| 2026-09-27 | Schéma (règle) | **Migrations livrées figées** : `tests/unit/migrations-frozen.test.ts` fige le SQL des 11 migrations diffusées dans l'installateur 0.3.0 (`cb19038`) ; toute modification ou tout retrait échoue ; un changement de schéma passe par une nouvelle migration | Contrôle ajouté |
| 2026-09-27 | API documents (D) | Relances 3 et 4 : `dissociateTemplate`, `inspectFile`, portée bibliothèque, signaux de catalogue, `DocumentDetail.lastValidatedStateLabel`, provenance `origin` facultative pour `importFile` (H-3) ; migration `documents.0003_portee` | Additif |
| 2026-09-27 | Module imports (H) | Contrat `imports.*` (8 méthodes : `preview`, `execute`, `list`, `get`, `revert`, `exportReport`, `scanDocuments`, `recordDocuments`) ; migration `imports.0001_batches` (tables `import_batches`, `import_rows`) ; événements `entityKind: 'import'` (`created`, `imports.reverted`) avec `data.summary` ; fichiers sources sous `files/imports/<lot>/` en lecture seule ; libellés d'historique ajoutés par la coordination (H-2) ; règle 5 précisée (H-5) | Additif |
| 2026-09-27 | Services du noyau | H-4 : option de service `correlationId` pour `ItemService.update`, `ItemService.transition` et `ItemService.delete` (hors API publique : le schéma strict de `items.update` / `items.transition` la refuse) ; événement relié à l'opération d'ensemble (lot d'import) | Additif |
| 2026-09-27 | Module `backup` (A, relance) | A-11 : `backup.progress` (progression de l'opération en cours : `BackupProgress`, `BackupOperationKind`) et `backup.cancel` (annulation demandée, sans fichier partiel) ; moteur ZIP en flux `modules/backup/stream-zip.ts` (mémoire bornée, ZIP64) pour les sauvegardes, `util/zip.ts` réservé aux petits fichiers Office (réponse A-7) | Additif |
| 2026-09-27 | Erreurs | A-8 : code `CANCELLED` (opération longue annulée à la demande de la personne) ; le module `backup` l'emploie (`details.cancelled` conservé pour compatibilité) | Additif |
| 2026-09-27 | Module `meetings` (C, relance) | C-8 : `meetings.examples` (sans paramètre ni écriture : exemples génériques de types de réunion) ; données des événements `meetings.proposal_accepted` (`alertsAtDecision`, `modified`, `itemRef`) et `meetings.proposal_rejected` (`reason`) ; le Studio part de ces exemples (« Partir de l'exemple recommandé », réponse C-7) | Additif |
| 2026-09-27 | API noyau | F-9 : l'événement de suppression d'une dépendance entre projets porte `data.toProjectId`, comme sa création (aucun événement miroir dans le projet amont) | Additif |
| 2026-09-27 | Noyau (utilitaire) | CSV : une seule écriture, `src/core/domain/csv.ts` (`csvCell`, `csvLines`, `toCsv`), utilisée par le journal (A) et le compte rendu d'import (H) ; `src/core/backup/csv.ts` retiré (contrôle des chevauchements, CH-05) | Interne (aucune API modifiée) |
| 2026-09-27 | Studio | CH-02 : `moveFieldToSection` et `forgetField` retirent une section vidée (jamais de section sans champ, conforme à `FormLayoutSchema`) | Correctif |
| 2026-09-27 | Méthode | EC-11 (réponse D-B3) : `TransitionDef.typeKeys` facultatif — transition d'un workflow partagé limitée à certains types ; moteur (`checkTransition`, `transitionOptions` reçoivent le type), validation (types du workflow, conditions sur leurs seuls champs), simulation et Studio (« Types concernés ») ; sans `typeKeys`, comportement inchangé | Additif |
| 2026-09-27 | Modules backend / API noyau | EC-15 (réponse G-1) : crochet facultatif `BackendModule.validateMethodBlock(bloc, définition)` (modules `risks`, `finance`, `meetings`), transmis à la session (`methodBlockValidators`) ; `methods.publish` refuse un bloc invalide, `methods.validate` le signale, `methods.importDefinition` rend `warnings` sans refuser (événement `imported` avec `moduleWarnings`) ; le Studio n'appelle plus `<module>.validateConfig` : `methods.validate` est sa seule source de validation, la même que la publication | Additif |
| 2026-09-27 | Registres | Modules `extensions` (chantier I, UC-38) et `connectors` (chantier J, UC-39) pré-câblés : contrats vides, backend, interface | Additif |
| 2026-09-27 | Entités | Provenance `{ kind: 'connector', connectionId, syncId, sourceLabel }` (UC-39) affichée dans la fiche de l'objet ; règle 5 étendue à la synchronisation confirmée d'un connecteur (mêmes quatre conditions que l'import) | Additif |
| 2026-09-27 | Noyau (utilitaires) | `roleDate(type, champs, ...rôles)` exporté par `src/core/domain/method-model.ts` : règle unique de date par rôle (tableau de bord, portefeuille, vues, futurs connecteurs ; CH-25) ; `readCsvCell` (relecture d'une cellule écrite par `csvCell`) et nombres jamais préfixés d'une apostrophe (aller-retour d'un fichier d'échange) | Additif |
| 2026-09-27 | Méthode | EC-10 (réponse D-B1) : `MethodDefinition.projectForm` facultatif (sections sur les champs de projet, même forme et mêmes règles de validation que `ObjectTypeDef.form`) ; rendu par `projectFormSections` (règle commune `layoutSections`) ; Studio : `projectLayoutType`, `withProjectForm`, `withProjectFields` (éditeur de sections unique) | Additif |
| 2026-09-27 | API documents | `documents.exportTemplateFile` (copie hors de l'espace du fichier d'une version de modèle, anonymisée à la demande par l'adaptateur du format ; jamais de remplacement d'un fichier existant) : réutilisable par la création d'une extension (contre-revue du lancement de I, NOUVEAU-3) | Additif |
| 2026-09-27 | Modules backend / entités / interface | EC-21 (réponse D-8) : crochet facultatif `BackendModule.hasProjectData(session, projectId)` (module `documents`) ; `ProjectDetail.moduleData` (rendu par `projects.get`) et `ProjectContext.moduleData` : un onglet ou un encart de module peut s'afficher quand le projet a des données du module, même si la méthode ne le configure plus | Additif |
| 2026-09-27 | Module `extensions` (I) | Contrat `extensions.*` (9 méthodes : `inspect`, `install` avec l'empreinte inspectée, `list`, `get`, `disable`, `enable`, `uninstall`, `origins`, `create`) ; format d'archive `project-os/extension` v1 (`extension.json` : identifiant, nom, version semver, compatibilité, permissions vides en v1, contributions `method` et `template` avec SHA-256 ; suffixe `.posext` provisoire, `.zip` accepté) ; migration `extensions.0001_registry` ; événements `entityKind: 'extension'` (`extensions.installed`, `install_interrupted`, `disabled`, `enabled`, `uninstalled`, `created`) avec `data.summary` ; libellés du journal ajoutés par la coordination (I-2) | Additif (module) |
| 2026-09-27 | API Studio | `studio.exportPack` accepte `anonymous` (facultatif) : le pack n'inscrit pas le nom du profil comme auteur (partage d'une extension ; revue du moment C de I, C-I-7) ; définition et empreinte inchangées | Additif |
| 2026-09-27 | Schéma (règle) | Liste figée étendue aux migrations **intégrées** depuis 0.3.0 (`documents.0003_portee`, `imports.0001_batches`, `extensions.0001_registry`) : une migration est figée dès son intégration (règle 11 ; revue C-I-17) | Contrôle étendu |
| 2026-09-27 | Noyau (utilitaire) | `csvVerbatim` (`src/core/domain/csv.ts`) : cellule d'un fichier d'un autre outil réécrite à l'identique, sans apostrophe de neutralisation (seules les valeurs produites par Project OS sont neutralisées ; revue du moment C de J, C-J-6) | Additif |
| 2026-09-27 | Module `connectors` (J) | Contrat `connectors.*` (10 méthodes : `list`, `get`, `inspect`, `create`, `update`, `archive`, `analyse`, `apply`, `syncs`, `getSync`) ; migration `connectors.0001_init` ; événements `entityKind: 'connector'` (actions du noyau) et `'connector_sync'` avec `data.summary` ; crochet `hasProjectData` (onglet de projet « Connecteurs », EC-21) ; libellés du journal ajoutés par la coordination (J-1) ; intégré `1457325` | Additif (module) |
| 2026-09-27 | Entités / noyau | EC-27 (réponse F-10) : `BaselineComparison.milestonesCaptured` et `milestones` (jalons de phase dont la date prévue a changé, écart en jours), `BaselineMilestone` ; l'instantané d'une référence contient `milestones` (JSON, table inchangée) ; `snapshotMilestones`, `compareMilestones` (noyau) | Additif |
| 2026-09-27 | API documents | EC-31 (revue C-I-6) : `documents.inspectFile` rend `activeContent` (contenu actif détecté par `src/core/documents/active-content.ts`) ; `documents.importTemplate` et `documents.importTemplateVersion` acceptent `acceptActiveContent` et refusent sans lui un fichier qui en contient (VALIDATION, `details.activeContent`, rien n'est écrit) ; constats repris dans les avertissements de la version et dans les données de l'événement d'import | Additif (un import de fichier à contenu actif exige désormais une confirmation) |
| 2026-09-27 | Module `finance` | EC-26 (réponse E-8) : `ResourceCapacity.unit` et `period` (unité et période de la saisie, `null` si la charge n'était pas configurée), `WorkloadSummary.ignoredCapacities` (capacités d'une autre unité ou période, jamais converties), `splitCapacities` (noyau) ; migration `finance.0002_capacity_unit` (colonnes `unit`, `period`, reprise de la méthode du projet) ; résumé de l'événement `finance.capacity_set` avec l'unité et la période | Additif (module) |
| 2026-09-27 | Entités / noyau | EC-22 (réponse D-9) : `MigrationPlan.lostTraits` (usages retirés d'un type conservé, avec le nombre d'éléments du type, supprimés compris) : signalés dans l'écran de migration, jamais bloquants, sans confirmation de perte (rien n'est supprimé) ; l'événement `migrated` du projet porte `data.lostTraits` quand des éléments sont concernés ; libellés des usages `TRAIT_LABELS` déplacés du Studio vers `src/core/domain/method-model.ts` (une seule table pour le Studio et la migration) | Additif |
| 2026-09-27 | Module `extensions` (I) | Relance 1 de I (revue du moment C) : événements `extensions.disable_interrupted` et `extensions.enable_interrupted` (interruption tracée, extension laissée dans son état ; `extensions.install_interrupted` aussi pour une remise en service interrompue) ; format `project-os/extension` v1 : champ inconnu de `compatibility` refusé (constat bloquant `unknown_field`, comme les autres champs) ; constats d'inspection `template_active_content` (bloquant, d'après `documents.inspectFile`), `method_simulation` et `template_notice` (alertes de `studio.readPack`, remarques de `documents.inspectFile`) ; motif de dépréciation posé par une désactivation borné à la limite de `methods.deprecate` ; packs d'une extension créée toujours exportés avec `anonymous` | Additif (événements, constats) ; format v1 précisé |
| 2026-09-27 | Module `extensions` (I) | Relance 2 de I (`c339c56`) : événement `extensions.create_failed` (échec de l'écriture de l'archive) ; `extensions.installed` porte `data.findings` (sévérité, code, message : tous les constats non bloquants montrés à la confirmation) au lieu de `data.warnings` ; `extensions.create` refuse (VALIDATION, `details` : modèles et contenu actif) un modèle à contenu actif et passe `forArchive` à `studio.exportPack` ; remarques des modèles lues par leur code (`remarks`) | Additif (événements) ; donnée d'événement renommée (aucun lecteur) |
| 2026-09-27 | Module `extensions` (I) | Relance 3 de I (`22b9997`) : `extensions.create` contrôle toutes les contributions (existence, version publiée, manifeste, modèles : contenu actif et problèmes rendus par `documents.inspectFile`) avant le premier export et refuse sans rien écrire ; tout échec après le premier export est tracé par `extensions.create_failed` (`data.path`, `data.methods`) | Comportement précisé (refus plus tôt, trace complète) |
| 2026-09-27 | API documents | `documents.inspectFile` rend aussi `remarks` (`TemplateRemark` : `code` parmi `active_content`, `identifying_metadata`, `images`, et `message`) ; `notices` reste le texte de ces remarques, dans le même ordre : un appelant écarte ce qu'il couvre déjà sans filtrer sur le texte (revue de la relance 1 de I, C-I-8) | Additif |
| 2026-09-27 | API noyau | `METHOD_DEPRECATION_REASON_MAX` (1000) exporté par `src/core/contracts/api/core.ts` et utilisé par `methods.deprecate` : un module qui compose un motif reprend la limite du contrat au lieu de la recopier (NOUVEAU-R-5, CH-29) | Additif |
| 2026-09-27 | API Studio | `studio.exportPack` accepte `forArchive` (chemin absolu, facultatif) : quand `path` n'est qu'un fichier intermédiaire (création d'une extension), l'événement `exported` de la méthode cite l'archive de destination (`data.forArchive`) avec un résumé lisible (`data.summary`) ; l'appelant trace lui-même la réussite ou l'échec de l'archive (NOUVEAU-R-10) | Additif |
| 2026-09-27 | Schéma (règle) | Version de travail **0.4.0** : les migrations intégrées depuis 0.3.0 (`documents.0003_portee`, `imports.0001_batches`, `extensions.0001_registry`, `finance.0002_capacity_unit`, `connectors.0001_init`) passent dans la liste des migrations diffusées (`RELEASED_0_4_0`) ; la liste `INTEGRATED` repart vide pour les intégrations suivantes | Contrôle inchangé |
| 2026-09-27 | Module `connectors` (J) | Relance 1 de J (revue du moment C) : `ConnectorAnalysis.valueChoices` (`ConnectorValueChoice` : cible, valeur lue, nombre, correspondance automatique, choix humain, valeur reconnue, candidats) et correspondances de valeurs (`valueMappings`) conservées par le formulaire de modification ; `CONNECTOR_MAX_BYTES` et `CONNECTOR_MAX_ROWS` repris d'`IMPORT_MAX_BYTES` et `IMPORT_MAX_ROWS` (même limite à l'écriture qu'à la lecture) ; réécriture du tableur : enregistrements et cellules conservés à l'identique (`csvVerbatim`), séparateur, encodage, BOM et fins de ligne d'origine ; dette connue : calcul des correspondances de valeurs en double de celui de l'import (CH-31) | Additif |
| 2026-09-27 | API imports | `ImportRowPreview.warningDetails` (`ImportRowWarning` : `code` parmi `other_type_ref`, `ambiguous_title`, `unknown_ref`, `duplicate_ref`, `same_title_other_ref`, `duplicate_title`, `already_matched`, `decision_taken`, `method_rule`, et `message`) ; `warnings` reste le texte, dans le même ordre ; le service d'import ne filtre plus un avertissement sur son texte (revue de la relance 1 de J, NOUVEAU-J-3 ; `df4bc71`) | Additif |
| 2026-09-27 | Noyau (import) | `columnValueChoices` (`src/core/imports/convert.ts`) : valeurs lues d'une colonne de statut, de phase ou d'option et leurs correspondances (automatique, choix humain, valeur retenue), règle unique utilisée par `buildPlan` et à adopter par les connecteurs (NOUVEAU-J-1, CH-31) ; `parseCsv(texte, séparateur, { raw: true })` rend aussi le texte exact et la fin de ligne de chaque enregistrement (NOUVEAU-J-4) ; `df4bc71` | Additif |
| 2026-09-27 | Backend (utilitaire) | `src/backend/util/paths.ts` : `realPathOf`, `isWithinDirectory` (chemin réel : liens résolus même pour un chemin encore absent, casse ignorée sous Windows, « ..x » n'est pas un parent) ; utilisé par la sauvegarde (destination dans l'espace refusée, même par un lien ou un dossier « ..x ») et par `shell.openPath` (fichier de l'espace seulement), à adopter par les connecteurs (écart EC-32, CH-29 ; `df4bc71`) | Additif ; sauvegarde plus stricte |
| 2026-09-27 | Module `backup` | Export `project-os/export` v1 complété (écart EC-28, `cdccf8d`) : section `tables` (toutes les tables de l'espace hors sections structurées, ligne à ligne et triées par nom ; tables internes et virtuelles de SQLite exclues ; contenu binaire en base64) décrite par `documentation.tables` ; `ExportResult.counts.tables` | Additif (clé ajoutée au format v1) |
| 2026-09-27 | Noyau (règle) | CH-06 (`7e704e9`) : conversion d'un texte en nombre, date ou oui/non par une règle unique, `src/core/domain/values.ts` (`parseNumber`, `parseDate`, `parseBoolean`, règles de l'import, réexportées par `src/core/imports`) ; `normalizeLabel` déplacé dans `src/core/domain/text.ts` (réexporté) ; la relecture d'un document (`parseDocumentValue`) et `normalizeFieldValue` (nombre reçu en texte) suivent cette règle : mêmes formats acceptés qu'à l'import (`1.234,5`, `05.11.2026`, `oui`/`1`…), mêmes refus expliqués (`0x10`, `.5`, année sur deux chiffres, heure différente de minuit) | Règle unifiée (quelques textes auparavant acceptés sont refusés avec explication) |
| 2026-09-27 | Backend (utilitaire) | `src/backend/util/files.ts` (`628b7d7`) : `writeFileAtomic(cible, contenu, { readOnly?, failure })` (temporaire exclusif `<cible>.part` synchronisé sur le disque puis renommé ; version figée en lecture seule jamais remplacée ; temporaire retiré en cas d'échec) et `makeWritable` ; utilisés par les documents et l'import (copies retirées), à adopter par les connecteurs (C-J-2, CH-11) | Additif |
| 2026-09-27 | Backend (utilitaire) | `writeFileAtomic` corrigé (`197289b`, revue de la relance 3 de J) : temporaire `<cible>.project-os-tmp` (§3), aucun fichier de l'utilisateur voisin de la cible touché ; `replaceReadOnly` (fichiers de l'espace) : sans lui, un fichier protégé en écriture n'est pas remplacé (CONFLICT) ; `TEMP_SUFFIX` exporté ; `documents.exportTemplateFile` et `imports.exportReport` suivent la même règle | Correctif |
| 2026-09-27 | API documents (messages) | Contrôle ciblé R-16 du propriétaire : les messages et commentaires ne disent plus « anonymisé » pour un simple retrait des métadonnées identifiantes (message de validation de `documents.importTemplate` avec `library` et `metadata: 'keep'`, remarque d'inspection `identifying_metadata`, notice de retrait d'une version) ; ils précisent que le contenu visible n'est pas modifié et reste à relire | Aucune forme changée |
| 2026-09-27 | Format de méthode / API noyau / modules backend | EC-09, EC-16 : `ViewDef.columns` accepte une colonne calculée par un module, `<module>.<colonne>` (`MODULE_COLUMN_PATTERN`) : les colonnes existantes restent valides ; catalogue pur `moduleColumns(définition)` (`src/core/domain/view-columns.ts` : `risks.level`, `documents.review`) utilisé par la validation (colonne indisponible, ou qui ne concerne aucun type de la vue, refusée), le Studio et les vues ; API `projects.columnValues({ projectId, keys })` → `ModuleColumnValues` (entités `ModuleColumnDef`, `ModuleCell`) ; crochet facultatif `BackendModule.viewColumnValues(session, projet, définition, colonne)` (modules `risks` et `documents`), transmis à la session (`viewColumnProviders`) | Additif |
| 2026-09-27 | API noyau / entités (espace) | EC-24 (réponse A-6) : `workspace.open` accepte `takeOverLock: { host, since }` (reprise d'un espace ouvert sur un autre poste, après confirmation ; un verrou qui a changé n'est pas repris) ; erreur `WORKSPACE_LOCKED` détaillée (`host`, `since`, `user`, `otherHost`) ; `WorkspaceInfo.networkShare` (dossier réseau reconnu, avertissement non bloquant) ; événement d'historique `lock_taken_over` (entité `workspace`, données `previousHost`, `previousUser`, `previousSince`, `summary`) ; le fichier de verrou porte aussi le nom de la personne | Additif |
| 2026-09-27 | Module `connectors` (J) | Relances 3 et 4 de J (intégrées `bd59c1a`) : type `ConnectorFileOutcome` et champ `fileOutcome` (issue réelle d'un échec : fichier intact, réécrit ou créé), calculé à partir des colonnes existantes, sans migration ni paramètre changé ; limite : une trace antérieure à la relance 3 dont la restauration avait échoué se relit « intact » | Additif |
| 2026-09-27 | Backend (utilitaire) | `writeFileAtomic` (revue des relances 3 et 4 de J) : un fichier remplacé garde les droits de la cible (NOUVEAU-J4-3) ; un temporaire qui serait un dossier n'est ni supprimé ni pris pour le fichier, et l'échec rend le message demandé (NOUVEAU-J4-2) | Comportement précisé, signature inchangée |
| 2026-09-27 | Noyau (règle d'import) | CH-31 : lecture d'une cellule par cible, `readTargetCell(cible, champ, texte, contexte)` et `TITLE_MAX_LENGTH` (`src/core/imports/convert.ts`), règle unique de l'import (`buildPlan`) et des connecteurs (`readTarget`) ; messages inchangés | Additif |
| 2026-09-27 | Module `documents` (adaptateur DOCX) | `anonymizedCopy` : sans métadonnée identifiante à retirer, la copie est le fichier d'origine à l'identique (mêmes octets et mêmes dates des parties) au lieu d'une archive réécrite à l'heure courante ; test d'intégration déterministe | Comportement précisé |
| 2026-09-27 | Module backend | EC-25 (réponse A-9) : `beforeMigrate` peut rendre une promesse, attendue avant les migrations ; `BeforeMigrateInput.progress` (étape affichée, type `BeforeMigrateStep`) et `BeforeMigrateInput.signal` (annulation : lever `CANCELLED`) ; un crochet synchrone reste accepté | Additif |
| 2026-09-27 | Espace (entités, API, pont) | EC-25 : entité `WorkspaceOpening` (étape, sous-étape, volumes, `cancellable`, `cancelling`) ; événement `workspace.opening` (progression, puis `null` à la fin) ; méthode `workspace.cancelOpening` → `{ cancelled }` ; champ `opening` du résultat de `app.startup` ; pendant une ouverture, `workspace.open` et `workspace.create` sont refusés (`CONFLICT`) | Additif |
| 2026-09-27 | Backend (interne) | EC-25 : `WorkspaceManager.open`, `BackendApp.openWorkspace` et `BackendApp.reopenLast` deviennent asynchrones (promesses) ; `backupBeforeMigrate` asynchrone ; `createArchiveSync` et `runSync` retirés (sans usage) | Signature interne changée ; API IPC inchangée |
| 2026-09-27 | Module `extensions` (I) | Relance 5 intégrée (`c10a1df`) : contrat `extensions.ts` inchangé (commentaires seulement) ; l'archive d'une extension est composée dans le dossier temporaire du système puis écrite par `writeFileAtomic` (CH-11, partie I : aucun fichier voisin de l'utilisateur touché) ; taille des packs calculée exactement par `serializePack(buildPack(…))` avant tout export ; identifiants de contribution rendus uniques (`uniqueContributionIds`) | Comportement précisé |
| 2026-09-27 | Backend (utilitaire) | `writeFileAtomic`, limite consignée (revue de la relance 5 de I, NOUVEAU-R5-5) : le temporaire `<cible>.project-os-tmp` allonge le nom de 15 caractères ; une cible dont le nom dépasse environ 240 caractères échoue (nom trop long pour le système de fichiers) avec le message demandé, sans rien laisser | Limite consignée |
| 2026-09-27 | Schéma (règle) | Version de travail **0.5.0** : aucune migration nouvelle depuis 0.4.0 (liste `INTEGRATED` vide) ; un espace ouvert avec 0.5.0 reste lisible par 0.4.0 (même schéma) | Contrôle inchangé |
| 2026-09-27 | Erreurs (contrat) | CH-29 : `errorMessages(e)` (messages lisibles d'une erreur : détails `Issue[]`, raisons d'un blocage, sinon le message), règle unique de l'import et des connecteurs | Additif |
| 2026-09-27 | Noyau (règle d'archive) | CH-29, C-I-10 : `isSafeArchivePath(chemin, longueurMax)` et `isPortableSegment` (`src/core/domain/archive-paths.ts`), adoptés par `isSafeEntryPath` (sauvegardes) et `isSafeEntryName` (extensions) ; refusent en plus, pour les extensions, un segment terminé par un point ou une espace, et pour les deux, les noms de périphériques réservés de Windows : un fichier de l'espace ainsi nommé fait refuser la sauvegarde avec la demande de le renommer ; une extension qui en contient est refusée | Règle durcie |
| 2026-09-27 | Backend (utilitaire) | CH-29 : `requireAbsolute(chemin, exemple)` dans `src/backend/util/paths.ts`, règle unique des packs de méthode et des extensions (messages inchangés) | Additif |
| 2026-09-27 | Méthode (format v1) | EC-13 (UC-08) : bloc facultatif `dashboard` (`DashboardSchema`, `DashboardCardSchema` : encart du logiciel `builtin`, encart de module `module`, liste d'une vue `view` avec titre, catégories d'état et nombre d'éléments) ; contrôles de cohérence dans `validateMethodDefinition` (`checkDashboard`) ; présentation seulement. Compatibilité : une version antérieure relit une définition enregistrée sans en tenir compte (JSON et empreinte), mais refuse à l'import un pack qui contient ce bloc | Additif |
| 2026-09-27 | Interface (contrat des modules) | EC-13 : `ProjectContext.showView(clé de vue)` ; la clé d'un `CockpitCard` est la clé d'encart citée par une composition (`risks`, `finance`, `documents`, catalogue `MODULE_DASHBOARD_CARDS` du noyau, cohérence vérifiée par un test) | Additif |
| 2026-09-27 | Module `documents` (contrat) | EC-33 : type `ContentReview` (texte visible hors emplacements par partie, total, images) ; champ `review` du résultat de `documents.inspectFile` ; méthode `documents.reviewTemplate` (`versionId`, ou `templateId` : dernière version publiée, à défaut la dernière), lecture seule ; `DocumentFormatAdapter.review` ; `textBoxParagraphTexts` et `commentParagraphTexts` (`src/core/documents/wordml.ts`) | Additif |
| 2026-09-27 | Noyau (règle d'archive, révisée) | Revue de la coordination, NOUVEAU-C-1 à C-3 : la rupture introduite par CH-29 (noms réservés de Windows refusés partout, sauvegardes antérieures non restaurables, sauvegarde de l'espace refusée pour un fichier écrit par l'import) est **annulée**. `isSafeArchivePath` ne refuse plus les noms réservés (règle de sécurité seulement : relatif, sans remontée, sans caractère interdit, sans point ni espace final) ; ajouts dans `src/core/domain/archive-paths.ts` : `isWindowsReservedName` (liste alignée : `CON`, `PRN`, `AUX`, `NUL`, `COM0`–`COM9`, `LPT0`–`LPT9`, chiffres en exposant, `CONIN$`, `CONOUT$`, avec ou sans extension, espaces finaux du nom ignorés — hypothèse à confirmer sous Windows), `windowsReservedSegment`, `avoidReservedName`, `portableFileName` (règle unique des noms de fichiers écrits par le logiciel : import, documents, pièces des réunions, extensions) ; `unwritableEntries(chemins, système)` (`src/core/backup/format.ts`) : restauration refusée sous Windows seulement, avant toute écriture ; extensions : nom réservé accepté dans l'archive, contribution lue sous un nom portable | Règle assouplie (compatibilité rétablie) ; noms écrits par le logiciel changés pour les noms réservés seulement |
| 2026-09-27 | API noyau, ouverture d'un espace | Revue de la coordination, NOUVEAU-C-4 à C-8 : `app.startup.reopening` (réouverture du démarrage annoncée, pas encore terminée ; sa fin est toujours signalée par `workspace.opening` à `null`) ; `workspace.close` refusé (`CONFLICT`) pendant une ouverture ; `BackendApp.prepareReopen()` (avant la fenêtre), `reopenLast()` (après son affichage), `shutdown()` (annulation puis fin de l'ouverture attendues, espace fermé ; appelé par `will-quit`), `isOpening` ; l'échec de la réouverture du démarrage est oublié dès qu'une autre ouverture ou création est demandée ; contrat `beforeMigrate` précisé (ce qu'un crochet terminé a produit reste en place en cas d'annulation) | Additif ; `workspace.close` plus strict |
| 2026-09-27 | Noyau (tableau de bord) | Revue de la coordination, NOUVEAU-C-9 à C-12 : `MODULE_DASHBOARD_CARDS[].anyMethod` (encart « Documents à examiner » possible pour toute méthode, affiché selon le projet) ; `OPEN_STATE_CATEGORIES` remplace `DEFAULT_VIEW_CARD_CATEGORIES` (un élément sans catégorie d'état est ouvert, avec ou sans états choisis) ; `withoutViewCards` (`src/core/studio/editing.ts`) : encarts d'une vue disparue retirés avec elle | Additif ; composition des méthodes existantes inchangée |
| 2026-09-27 | API `connectors` | EC-30 : tableur d'échange XLSX. `SpreadsheetConfig.sheet` (facultatif ; nom de feuille, 31 caractères au plus, sans `: \ / ? * [ ]` ; refusé pour un CSV), `connectors.inspect.sheet`, `ConnectorInspection.file` : `format` `csv` ou `xlsx`, `sheets`, `sheet` ; `ConnectorAnalysis.file.format` accepte `xlsx`, `file.sheet` ; `CONNECTOR_DEFAULT_SHEET` ; noyau : `src/core/connectors/xlsx-sheet.ts` (`editSheetXml`, `minimalWorkbook`, `dateToSerial`, `columnLetters`), `SheetPart.line`, `SheetInput.unreadable` (fichier illisible : aucune conclusion sur son contenu) ; `nothingToDo` faux dès qu'un problème bloque. Une version antérieure lit la configuration sans schéma : elle ignore `sheet` et refuse le fichier `.xlsx` avec son message habituel, sans rien écrire | Additif |
| 2026-09-27 | API `connectors`, noyau, utilitaire ZIP | Seconde revue (NOUVEAU-D-1 à D-15) : `SpreadsheetConfig.sheet` n'est plus rogné (jamais vide) et est résolu par le serveur pour un `.xlsx` (création, modification) ; `XlsxSheetResult.blockedRows` ; `encodeXstring` (noyau connecteurs) et `decodeXstring` (lecture XLSX de l'import : textes décodés comme dans le tableur, `t="d"` lu comme une date) ; `requestRecalcOnLoad`, `sheetHasFormula` ; `headerStart` (en-tête sous une ligne de titre, CSV et XLSX) ; `withoutUnavailableCards` remplace `withoutViewCards` (encarts de module compris) ; `ZipReader.fromBytes`, `ZipWriter.inMemory` (`bytes()`), entrée de dossier gardée comme dossier ; `portableFileName` ne dépasse plus sa longueur | Additif ; lecture XLSX de l'import : échappement `_xHHHH_` décodé |
| 2026-09-27 | Schéma (règle) | Version de travail **0.6.0** : aucune migration nouvelle depuis 0.5.0 (même schéma) ; un espace ouvert avec 0.6.0 reste lisible par 0.5.0 : une méthode enregistrée avec un tableau de bord composé y garde le tableau de bord par défaut (définition lue sans schéma), un pack qui en contient un y est refusé ; une connexion à un classeur `.xlsx` y est refusée à l'analyse avec son message habituel, sans rien écrire | Contrôle inchangé |
| 2026-09-27 | API `backup` | EC-35 (décision R-14) : `backup.restore` accepte `copy: { name? }` (restauration comme copie : nouvel identifiant d'espace, nom choisi ou « <nom> (copie) », événement `backup.restored_as_copy` inscrit au journal de la copie avec l'identifiant et le nom d'origine) ; `RestoreResult.copiedFrom` (`null` à l'identique). Sans `copy`, comportement inchangé. Responsable du contrat : coordination (chantier A clos) | Additif |
| 2026-09-27 | Méthode, entités, historique | EC-38 (décision R-11) : `PhaseDef.suggestedDurationDays` (facultatif, entier de 1 à 3 650 jours ; durée indicative servant seulement à suggérer la date du jalon de sortie) ; `PhaseState.suggestedEnd` et `suggestionBasis` (facultatifs, fournis par `phases.overview`) ; données de l'événement `milestone_planned` : `suggestedEnd` et `fromSuggestion` quand une suggestion existe. Règle pure `suggestMilestoneDates` (noyau). `phases.plan` inchangé. Compatibilité : une version antérieure lit la définition enregistrée sans schéma et ignore la durée ; elle refuse un pack de méthode qui en contient une | Additif |
| 2026-09-28 | Modules backend, application, API | Pré-câblage des chantiers K, L, M, N (moment A) : crochet facultatif `BackendModule.guardApi(ctx)` rendant un `ApiGuard` (contrôle d'accès appelé par le dispatcher pour tout appel d'API, après la validation des paramètres, avant le gestionnaire ; refus par erreur `FORBIDDEN` ; une panne d'un contrôle refuse l'appel) ; coffre des secrets du poste `SecretStore` (`BackendAppOptions.secrets`, `BackendApp.secrets` ; `FileSecretStore` chiffré par Electron `safeStorage` dans le processus principal, `MemorySecretStore` pour les tests ; clés `<module>/<nom>` ; jamais en clair, refus sans chiffrement disponible) ; contrats vides `access.*` (responsable : chantier K) et `providers.*` (responsable : chantier M), modules backend et d'interface vides inscrits aux registres. Sans module qui fournit un contrôle, rien ne change | Additif |
| 2026-09-28 | Application, API, règle 5 | Revue du moment A et contre-revue (NOUVEAU-KLMN-2, 10, 11) : `ModuleContext.secrets` remplace l'accès direct au coffre (un contexte par module, vue limitée à ses clés, `FORBIDDEN` sinon ; le coffre complet n'est plus conservé sur l'application ni dans `BackendApp.opts`) ; `safeStorageCipher` (sous Linux, le repli « texte simple » d'Electron ne compte pas comme chiffrement) ; un coffre illisible ou d'une version inconnue n'est jamais réécrit ; une panne d'un contrôle d'accès rend `INTERNAL` (un refus `PosError` est rendu tel quel) ; appels imbriqués `ctx.app.call` contrôlés comme les autres ; règle 5 : troisième régime « application par politique » (RC-04) ; précisions des capacités tenues par K (RC-03) | Additif (le champ `BackendApp.secrets`, pré-câblé le même jour et inutilisé, est retiré ; `BackendApp.opts` n'a plus l'option `secrets`) |
| 2026-09-28 | Modules `access`, `documents` ; formats ; ZIP ; modules backend ; dispatcher | Moment C des chantiers K et L (intégration du 2026-09-28 ; M et N intégrés après leur relance) : **`access.*`** (19 méthodes : statut, passage en équipe et retour, choix du compte, catalogue déduit, préréglages, comptes, rôles, attributions, permissions effectives ; migration `access.0001_initial`, figée ; événements `access.*` avec `data.summary`) et crochet `guardApi` du module `access` (chantier K) ; `TEMPLATE_FORMATS` étendu à `odt` et déclarations des formats `src/core/formats/**` (`FormatDeclaration`, inventaire, matrice générée ; chantier L). Coordination : `ZipWriter.add(…, { store: true })` (demande L-2) ; crochets facultatifs `BackendModule.resolveAccessTarget` (cible d'un appel dont l'identifiant appartient à un module, demande K-3) et `BackendModule.filterApiResult` (filtrage d'un résultat selon les droits, appelé par le dispatcher après le gestionnaire, demande K-4) ; sans module qui les fournit, rien ne change | Additif |

Décision de coordination sur la demande A-3 : la lecture **en lecture seule** des tables du noyau par le module
`backup` (journal, export, résumé de sauvegarde) est tolérée. Toute évolution du schéma du noyau doit donc vérifier
`tests/integration/audit.test.ts` et `backup.test.ts`. Si le couplage devient gênant, les filtres du journal seront
déplacés dans un contrat `history.*` enrichi.

À l'intention du chantier B : l'éditeur du Studio devra, à terme, permettre de saisir formules, contrôles et
transitions dérogeables ; en attendant, il doit **conserver** ces propriétés quand il réécrit une définition.
| 2026-09-28 | Modules `providers`, `connectors` (M) ; application | Intégration du chantier M (`e716b89`, mission 1 et relances 1, 2) : **`providers.*`** (catalogue, fournisseurs, clés par `ctx.secrets`, test de connexion, activation, aperçu et envoi d'un assistant, historique des envois) ; **`connectors.*`** étendu : transport WebDAV du moteur de synchronisation, politique d'écriture (RC-04 : `connectors.setPolicy`, application `mode: 'policy'` tracée avec auteur et date), secret de connexion (`connectors.setSecret`), catalogue des connecteurs ; transport HTTP unique `boundedFetch` et masquage `scrubSecrets` (`src/core/providers/transport.ts`, fonction `TECH.transport-http`, responsable M) ; secrets liés à leur origine (et à l'identifiant WebDAV) ; déclarations de formats `CONNECTORS_FORMATS` (branchement dans la liste agrégée : chantier L) ; migrations **`providers.0001_init`** et **`connectors.0002_transport_politique`** ajoutées et figées (liste `INTEGRATED`, M-3). Coordination : refus par défaut des permissions du navigateur pour l'interface (`src/main/main.ts`, test `tests/e2e/permissions.spec.ts`) | Additif |
| 2026-09-28 | Modules `sync` (K) et `recordings` (M) ; utilitaires de fichiers (coordination) | Pré-câblage des missions 2 (moment A, `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md`) : contrats, modules backend et modules d'interface **vides** `sync.*` (responsable K, UC-42) et `recordings.*` (responsable M, UC-30, UC-31), inscrits dans les registres ; `copyFileAtomic(source, cible, { failure, maxBytes?, readOnly? })` (copie en flux, empreinte SHA-256 et taille, cible jamais remplacée, rien de créé en cas d'échec) et `sha256File` dans `src/backend/util/` | additif ; aucune méthode, aucune migration |
| 2026-09-28 | Module `access` (K) ; `meetings` et utilitaires de chemins (coordination) | Intégration des relances 1 à 3 de K (`4c7b629`) : anti-élévation, administration récupérable, `resolveAccessTarget` et `filterApiResult` utilisés, précision `sources` du catalogue (fichier source d'une copie contrôlé), historique filtré par objet ; `resolveAccessTarget` du module Réunions (EC-43) ; `refuseInsideDirectory(dossier, cible, quoi)` dans `src/backend/util/paths.ts`, utilisée par la sauvegarde, `imports.exportReport` et `studio.exportPack` (destination dans l'espace refusée, R3-K-2) | additif ; nouveau refus explicite (`VALIDATION`) pour une destination d'export dans l'espace |
