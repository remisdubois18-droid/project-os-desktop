# Analyse d'entrée du moment A du chantier U (ergonomie) : carte des fichiers et chevauchements avec K

- Publication : carte rendue le 2026-10-05 (vers 09:30Z) par un agent de cartographie en lecture seule (tête `e88f533`), recopiée par la coordination sans modification de fond (l'agent n'avait pas le droit d'écrire).
- **Antérieure aux décisions R-51** : sa proposition « préférences sur le poste, ni synchronisées ni sauvegardées » (points 11 et contrat 2) est **remplacée** par R-51 (« me suit partout » : préférences rattachées au compte, dans l'espace). Les questions de son §4 (points 1 à 3 et 6) ont été posées au propriétaire et tranchées par R-51.
- **Calendrier remplacé** : « U intègre son lot Réunions avant L4 » (résumé point 8, §2) est devenu, après la revue du moment A (NOUVEAU-UA-2), « visé avant L4 ; K n'attend pas U pour L0 à L6 ; seul L7 attend les changements d'écran de U ».
- Fiche issue de cette carte : `../U-ergonomie.md` ; revue indépendante du moment A : `revues/2026-10-05-moment-A-U.md`.

> Rapport d'un agent de cartographie en lecture seule (tête `e88f533`), recopié par la coordination depuis son message
> (l'agent n'avait pas le droit d'écrire). Légende : [V] vérifié (chemin et ligne), [H] hypothèse, [P] proposition.
> « Reg. » = `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` ; chemins relatifs à `src/renderer/` sauf mention.

## Résumé

1. La plupart des fichiers d'ergonomie n'ont aucune ligne au registre, donc COORD par défaut (Reg.:77) : `styles.css`, `components/*`, `shell/WorkspaceLayout.tsx`, `Welcome.tsx`, `ProjectsPage.tsx`, `CalendarView.tsx`, `TimelineView.tsx`. [V]
2. Le reste est à COORD ou à des chantiers clos qu'elle entretient : C (réunions), F (portefeuille), E (risques, budget), A (journal, sauvegarde). [V]
3. Une ligne d'un chantier clos ne peut pas repasser à « prévu » ou « en développement » : bloquant `RESPONSABLE_CLOS` (`overlaps-lib.mjs:467-468`). Il faut déplacer ces lignes vers U. [V]
4. Les chantiers actifs gardent leurs écrans : L (Documents), M (Fournisseurs, Connecteurs, Enregistrements), K (Synchronisation, Membres), O (Point sur ce poste), P (Mise en place), N (Extensions), G (Packs). R garde pendant CH-40 `PhasesTab`, `BaselinesTab`, `ProjectHistory`, `ModulesEditor`, `ViewsPhasesEditor`, `features/imports/**` et `core/portfolio/indicators.ts` (Reg.:271). [V]
5. Chaque module déclare son entrée de menu dans son `features/<m>/index.tsx`. Regrouper le menu en éditant ces fichiers toucherait sept chantiers actifs. [V] Proposition : un modèle de menu tenu par U, indexé par les clés de rubrique, sans changer le contrat. [P]
6. Chevauchement principal avec K : lot L4 de l'étude ADR-K11 (`K-collaboration.md:9463`) : `MeetingView.tsx` (COORD), entrée « Réunions où je suis invité » (`:9349`), participant relié à un compte (`:9431`). Même écran que l'écran « Réunions » transversal de l'ergonomie.
7. Frontière proposée [P] : U tient `src/renderer/features/meetings/**`, `MeetingView.tsx` compris. Le responsable du lot L4 (M proposé par K, sinon COORD) tient le serveur, le cœur et le contrat des réunions. K tient droits et synchronisation.
8. Calendrier : les lots L0 à L3, L5 et L6 de K ne touchent aucun écran de réunion ; le chemin critique de K est L0, L1, L2, L7 ; L4 vient après C5 (`:9505`). U intègre son lot « Réunions » avant L4. [V]/[P]
9. Toute nouvelle méthode d'API (préférences, « Mon travail ») est refusée en équipe sans précision dans `src/core/access/catalog.ts` (`:1-7`, fichier de K) : demande à K, comme `profile.get` (`:103`). [V]
10. « Mon travail » peut partir des API par projet existantes (`items.list`, `meetings.list`, `proposals.list` exigent un `projectId`). Le responsable d'une action est un nom libre (`method.ts:49`) : « mes » actions se reconnaissent par le nom. [V]/[H]
11. Préférences : sur le poste, par espace et par compte, dans un fichier séparé de `settings.json`, ni synchronisé ni sauvegardé. [P] Raison : `settings.json` est figé en `version: 1`, retire les clés inconnues et revient aux défauts sur erreur (`settings.ts:9-14`, `:30-35`). [V]
12. e2e [V] : 69 fichiers, 97 tests ; 37 fichiers de chantiers actifs (K 5, M 7, L 8, N 8, O-P-G 3, R 6), 32 de COORD. « Projets » 27 fichiers, « Nouveau projet » 34, `getByRole('tab')` 220 appels dans 46 fichiers, onglet « Actions » 15, « Enregistrer » exact 11, pluriels « (s) » environ 21.
13. R7 (replier « Rejoindre une équipe ») casse `team-setup.spec.ts` (P) et `sync-move-leave.spec.ts` (K). [V]
14. Guide (S) : 108 images tirées des e2e ; l'aide intégrée est hors de la mission de S (`S-guide.md:26`). [P] S garde le contenu, U l'affichage, S refait ses captures après chaque lot visible.
15. R-26 (« un connecteur non testé n'est jamais affiché fonctionnel ») : un badge court reste là où une fonction s'active ; seul le détail part dans Aide. [V]
16. Questions ouvertes pour le propriétaire : la disposition suit-elle la personne d'un poste à l'autre ? Un modèle d'équipe ? Masquer les rubriques selon les droits ? Personnaliser les tableaux de bord des projets ?

## 1. Carte du lot d'ergonomie

### 1.1 Gains rapides R1 à R12 (AUDIT.md:215-226)

| Prop. | Fichier | Responsable (ligne) | Remarques |
|---|---|---|---|
| R1 retard visible | `features/projects/views/ListView.tsx`, `KanbanView.tsx` | COORD (Reg.:124, :224) | Retard déjà calculé dans `src/core/domain/cockpit.ts:128` (COORD), à lire seulement. |
| | `views/CalendarView.tsx`, `views/TimelineView.tsx` | aucune ligne → COORD | Planning oublié par l'audit. |
| | `features/projects/ProjectsPage.tsx`, `styles.css` | aucune ligne → COORD | |
| R2 décision | `features/projects/ItemEditor.tsx` | COORD (Reg.:100, :166) | « Enregistrer la décision » vient des méthodes figées (`simple-1.3.0.ts:136`) ; ne pas renommer ; « Enregistrer » exact dans 11 fichiers e2e. |
| R3 réunion tenue, participants | `features/meetings/MinutesPanel.tsx` (Reg.:161), `SessionPanel.tsx` (Reg.:157) | C clos | Chevauche K. |
| | `features/meetings/MeetingView.tsx` | COORD (Reg.:228) | Cité par K pour L4. |
| R4 méthode par défaut | `features/projects/NewProjectWizard.tsx` (Reg.:90, :171), `method-choices.ts` (CH-24, CH-29, CH-34) | COORD | Défaut `choices[0]` trié par nom → « Méthode par phases » ; `method-choices.ts` partagé avec R et N : ajouts seulement. |
| R5 identifiants techniques | `features/studio/StudioPage.tsx`, `MethodViewer.tsx` | COORD (Reg.:117, :171, :203) | |
| | `features/portfolio/IndicatorsPanel.tsx` | F clos (Reg.:138) | Textes des règles dans `src/core/portfolio/indicators.ts` (R, CH-40). |
| | `features/providers/ProvidersPage.tsx`, `ProviderDialog.tsx` ; `core/providers/status.ts` | M | |
| | `features/connectors/ConnectionForm.tsx:221`, `MailPanel.tsx:307` | M | |
| | `features/documents/FormatsPage.tsx:49` ; `core/formats/matrix.ts:80` | L | |
| | `features/sync/SyncPage.tsx:86` ; `backend/modules/sync/service.ts:433` | K | |
| | `features/hosting/HostingPage.tsx` ; `backend/modules/hosting/service.ts:163` | O | |
| | `features/history/JournalPage.tsx` | A clos, entretenu par COORD (CH-46) | |
| | `features/extensions/{ExtensionPanels,InstallDialog,PolicyPanel}.tsx`, `labels.ts:59` | N | |
| R6 règles repliées | `IndicatorsPanel.tsx`, `features/portfolio/PortfolioPage.tsx` | F clos | Repli à l'écran ; reformulation des règles par R. |
| R7 accueil | `shell/Welcome.tsx`, `welcome-actions.tsx` | aucune ligne → COORD | Formulaire rendu par `features/team-setup/JoinWizard.tsx` (P) ; e2e de P et K visent la région. |
| R8 menu « ▾ » | `features/projects/ProjectPage.tsx:156-157` | COORD (Reg.:232) | |
| R9 notifications | `components/toast.tsx` | aucune ligne → COORD | |
| R10 pluriels, focus | `styles.css`, `features/projects/ProjectSheet.tsx:69` | COORD | `plural()` seulement dans les fichiers de U (≈21 fichiers e2e attendent les « (s) »). |
| R11 tableau de bord vide | `features/projects/CockpitView.tsx` | COORD (Reg.:122, :128) | |
| R12 retour au catalogue | `features/studio/StudioPage.tsx`, `shell/WorkspaceLayout.tsx:94` | COORD | |

### 1.2 Écran « Mon travail »

- Fichiers : nouveau `features/my-work/**` [P] ; `shell/WorkspaceLayout.tsx:15` (route d'arrivée) ; `shell/navigation.tsx` (Reg.:229) ; `features/registry.ts`, `features/types.ts` (COORD). [V]
- Données : `items.list`, `proposals.list`, `meetings.list` exigent un `projectId` ; `portfolio.overview` donne retards et décisions par projet ; aucune requête « tous projets ». [V]
- « Mes » : compte via `access.status` ou `profile.get` ; `assignee` = nom libre → correspondance par le nom. [V]/[H]
- Contraintes : panneaux d'espace des extensions (N) dans `ProjectsPage.tsx:83`, à garder visibles ; nouvelle méthode d'API → précision dans `catalog.ts` (K). [V]

### 1.3 Menu personnalisable, modèles « Essentiel » et « Complet »

- `shell/WorkspaceLayout.tsx:88-99` : liste plate triée par `order` (`registry.ts:41-43`) ; contrat `WorkspaceSection` (`types.ts:11-17`, COORD). [V]
- Entrées déclarées par leur responsable : Portefeuille (F clos), Import (R), Connecteurs (M), Méthodes (COORD), Packs (G), Extensions (N), Fournisseurs (M), Enregistrements (M), Modèles de documents et Formats (L), Mise en place de l'équipe (P), Membres et rôles (K), Point de synchronisation (K), Point sur ce poste (O), Journal (A clos), Sauvegarde (A clos). [V]
- Préférences : `src/backend/app/settings.ts` (COORD), schéma figé `version: 1` ; gestionnaires `backend/modules/core/handlers.ts` (COORD) ; précision `catalog.ts:103` (K). [V]

### 1.4 Onglets du projet et vue « Travail »

- `features/projects/ProjectPage.tsx:98-124` (COORD, Reg.:232) ; `components/ui.tsx` (`TabGroups`). Vues des méthodes figées (`simple-1.3.0.ts:177-178`). [V]
- Onglets de modules : risques et finance (E clos), portefeuille (F clos), import (R), connecteurs et fournisseurs (M), réunions (C clos), documents (L). Fichiers de R dans l'écran du projet : `PhasesTab`, `BaselinesTab`, `ProjectHistory` (CH-40), non touchés. [V]

### 1.5 Aide › État de vérification

- Nouveau `features/help/**` [P] ; copie du guide : `scripts/build.mjs`, `electron-builder.yml` (COORD). Contenu `docs/guide/**`, `etats.md` (S). Textes à raccourcir chez leurs responsables (liste R5, plus `BackupPage.tsx:54` A clos, `WorkloadPanel.tsx:295` F clos, `DraftEditor.tsx:59` COORD, `TemplatesPage.tsx` L). R-26 : badge court conservé. [V]

### 1.6 Ton, 1.7 Charte

- Ton : chaque fichier chez son responsable ; libellés des méthodes figées → nouvelle version (COORD) ; `core/journal/action-labels.ts` (COORD) ; guide (S). [V]
- Charte : `styles.css` (56 couleurs en dur dans 368 lignes, COORD) ; couleurs en dur dans `connectors.css` (M), `documents.css` (L), `extensions.css` (N), `finance.css` (E clos), `imports.css` (R), `meetings.css` (C clos), `portfolio.css` (F clos), `recordings.css` (M), `studio.css` (COORD). [V]

### 1.8 Écrans prioritaires

- Réunions : `features/meetings/**` C clos (Reg.:156-164) ; `MeetingView.tsx` COORD (Reg.:228) ; panneaux de M (`recordings/MeetingRecordingPanel.tsx`, `providers/MeetingProposalsPanel.tsx`) ; serveur `backend/modules/meetings/**` C clos ; `core/meetings/config.ts`, `similarity.ts` R. [V]
- Portefeuille : `features/portfolio/**` F clos ; `ExportDependenciesAction.tsx` COORD ; calcul R (CH-40). [V]
- Documents : `features/documents/**` L. [V]
- Méthodes : `features/studio/**` COORD sauf `ModulesEditor`, `ViewsPhasesEditor` (R) ; packs G. [V]

### 1.9 Échelles et seuils

- Proposition documentaire d'abord ; ensuite `core/risks/recommended.ts`, `core/finance/recommended.ts` (E clos), méthodes fournies (COORD, test `builtin-frozen`), écrans `RisksTab.tsx`, `BudgetTab.tsx` (E), `core/finance/budget.ts` (R). [V]

## 2. Chevauchements avec K (R-48)

| # | Point de contact | Responsable proposé [P] | Frontière [P] |
|---|---|---|---|
| 1 | `features/meetings/**`, `MeetingView.tsx` | U pour les écrans ; serveur, cœur et `api/meetings.ts` au responsable du lot L4 (M ou COORD, C-1) ; K droits et synchronisation | K et L4 décrivent les écrans attendus au lot L0, U les réalise ; ou panneaux de K/M via `meetingPanels` (`types.ts:108-120`). |
| 2 | Écran « Réunions » transversal et « Mon travail » | U, un seul écran | `meetings.list` par projet ; nouvelle méthode « réunions où je suis invité » figée au lot L0, vide en mode individuel. |
| 3 | Copie reçue sans projet | U affichage, K et L4 données | Forme du document d'invité figée au lot L0 ; variante de `MeetingPanelContext` sans `ProjectContext`. |
| 4 | Participants | U écran, L4 données | R3 réduit à l'affichage des participants de la Tenue, sans écrire le champ ; « tenue » par `items.transition`. |
| 5 | `features/types.ts`, `registry.ts` | COORD | Ajouts seulement, un à la fois, avec test. |
| 6 | `core/access/catalog.ts` | K | U n'y touche pas ; demande de précisions `always` « POSTE » pour les préférences. |
| 7 | `features/sync/**`, `sync/service.ts` | K | U regroupe dans son modèle de menu ; K écrit texte court + détails. |
| 8 | `features/access/**` | K | Idem. |
| 9 | `features/hosting/**` | O | Texte court + détail chez O. |
| 10 | Projet ou éléments en lecture seule (Q-10) | U écran, K données | Mode lecture seule hors `ProjectContext` au lot L0 [H]. |
| 11 | Dépendances et portefeuille (Q-13) | U écran, COORD et K données | Forme de l'extrémité figée au lot L5 ; `isMaskedEnd` existe. |
| 12 | `tests/e2e/app.ts` | COORD | Ajouts seulement. |
| 13 | `tests/e2e/meetings.spec.ts` | U une fois l'écran repris | K ajoute des fichiers. |
| 14 | Guide, chapitres 9 et 13 | S | Captures refaites après chaque lot intégré. |

Calendrier [P] : U réalise R3 et l'écran « Réunions » pendant les lots L0, L1, L2, L3, L5, L6 de K ; L4 démarre après l'intégration du lot « Réunions » de U.

## 3. Organisation proposée [P]

- Nouveau chantier **U — ergonomie**, branche `claude/chantier-u-ergonomie`, fiche `docs/chantiers/U-ergonomie.md`.
- **Transferts à U** :
  - depuis COORD : `styles.css`, `components/**`, `shell/WorkspaceLayout.tsx`, `navigation.tsx`, `Welcome.tsx`, `welcome-actions.tsx` ;
  - fichiers de l'écran du projet : `ProjectPage`, `ProjectsPage`, `CockpitView`, `ItemEditor`, `ProjectSheet`, `FormSections`, `NewProjectWizard`, `StateBadge`, `ClosurePanel`, `MigrationPanel`, `ProposalsTab`, et `views/*` sauf `view-actions.tsx` ; `method-choices.ts` en ajouts seulement ;
  - `features/studio/**` au lot « Méthodes » seulement, sans les fichiers de R.
- **Restent à COORD** : `LockTakeOver`, `NetworkShareNotice`, `OpeningOverlay`, `App.tsx`, `features/types.ts`, `registry.ts`, `src/core/**`, `src/backend/**`.
- **Lignes déplacées depuis des chantiers clos** :
  - C : `features/meetings/**` (interface seulement) + `MeetingView.tsx` ;
  - F : `features/portfolio/**` ;
  - E : `features/risks/**`, `finance/**` ;
  - A : `features/history/**`, `backup/**` ;
  - H (`features/imports/**`) : après la mission de R.
- **Nouveaux fichiers de U** : `features/my-work/**`, `features/help/**`, `shell/menu/**`, `tests/e2e/ux-*.spec.ts`, `tests/unit-web/ux-*.test.ts`, `docs/ergonomie/**`, et les e2e des écrans repris.
- **Demandes aux chantiers actifs** :
  - K : précisions de droits, textes d'état courts, version 4 de l'étude avec la frontière ;
  - L : écran Documents avec les composants de U et « Détails techniques » ;
  - M : textes de vérification, page Enregistrements allégée, panneau d'enregistrement placé par U, lot L4 si C-1 lui revient ;
  - N : mentions de vérification, panneaux toujours affichés ;
  - O : titre et état court ;
  - P : mode compact de `JoinWizard` (R7) et son e2e ;
  - G : « Importer un pack… » ;
  - R : reformulation des règles du portefeuille ;
  - Q : essais exploratoires de la personnalisation ;
  - S : guide et captures après chaque lot visible.
- **Contrats à figer d'abord (lot 0, COORD)** :
  1. rubriques du menu (clés stables, modèle de menu tenu par U, clé inconnue → « Autres rubriques », test « Toutes les rubriques ») ;
  2. préférences d'interface (espace × compte, sur le poste, fichier séparé versionné, API `ui.getPreferences`/`ui.setPreferences` pré-câblée, précision de K) ;
  3. écran d'arrivée (`Route` `home`, même bouton « Nouveau projet », panneaux de N, point d'extension des cartes) ;
  4. réunions (frontière, document d'invité au lot L0, emplacement de panneau facultatif) ;
  5. harnais e2e (`launch(s, { modele: 'complet' })`, `openSection`) ;
  6. vérification (badge court R-26, page d'état) ;
  7. écriture (guide du ton, glossaire, `plural()`).
- **Effet e2e** : gains rapides surtout additifs ; menu sans effet si les e2e démarrent en « Complet » ; onglets : garder les noms des vues comme onglets de second niveau ; lot complet tests et guide avec autorisation bornée de U sur les lignes de navigation des e2e des autres chantiers (comme CH-23, CH-47) ; S refait ≈145 appels `shot` (108 images).
- **Ordre** :
  1. lot 0 (COORD) ;
  2. U1 gains rapides ;
  3. U2 socle visuel et propositions (charte, ton) ;
  4. U3 menu, modèles, « Toutes les rubriques », « Mon travail », Aide, « Équipe » ;
  5. U4 écran du projet en six onglets ;
  6. U5 écrans prioritaires (Réunions avant L4, Portefeuille, Documents avec L, Méthodes) ;
  7. U6 échelles et seuils validés, nouvelles versions des méthodes ;
  8. T lot complet tests et guide.

## 4. Risques et questions ouvertes [H]

1. Poste ou compte : la disposition suit-elle la personne ? (copie synchronisée = portée L0, lignes visibles de l'équipe, conflits).
2. Modèle d'équipe proposé, jamais imposé ?
3. Droits : masquer une rubrique n'est pas une sécurité ; masquer les rubriques inutilisables ?
4. Jamais masqué :
   - compte et « Changer d'espace », Aide, « Toutes les rubriques » ;
   - bandeaux (verrou, lecteur réseau, ouverture, saisie récupérée, conflits), « Aucun compte choisi » ;
   - refus expliqués, badges R-26, accords d'enregistrement (R-31) ;
   - avertissements de contenu actif (R-16) et d'irréversibilité ;
   - notifications d'erreur, panneaux d'extension.
5. Évolution : rubrique nouvelle ou retirée sans casse ; clé par compte (Q-4) ; préférences hors sauvegarde, à dire.
6. Tableaux de bord des projets composés par la méthode (Reg.:128) : surcouche personnelle et migration ; proposition : seul « Mon travail » en phase 1.
7. « Mes actions » par nom libre : ambiguïtés ; coût de plusieurs appels par projet.
8. R-26 et Q4 : ne jamais faire paraître fonctionnel un état « conçu ».
9. Fichiers de R au milieu de l'écran du projet et du Studio ; fin de la mission de R non datée.
10. Fiche de U sans recouvrement avec K ni M (lot L4) ; décider C-1 avant le moment A de K.
11. Libellés des méthodes figés par version : renommer demande de nouvelles versions et une migration proposée.
12. Q1 et Q3 classés « refonte lourde » (3 à 5 semaines, AUDIT.md:245) : à chiffrer.

Non vérifié : exécution des e2e et de `check-overlaps` ; branches non intégrées des chantiers.
