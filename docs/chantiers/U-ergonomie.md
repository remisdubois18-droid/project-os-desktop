# Chantier U — Ergonomie : interface simple, rangée et personnalisable (R-50, R-51)

- **Branche** : `claude/chantier-u-ergonomie` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : transversal (ergonomie de tous les écrans ; aucune fonction métier nouvelle)
- **Écrans prioritaires** (R-50 Q8) : réunions, portefeuille, documents (avec L), méthodes (Studio) ; décisions R-50,
  R-51 (et R-26, R-31, R-16 pour ce qui ne doit jamais être masqué)
- **État** : actif, lancé le 2026-10-05 à 10:42:47Z (LIV-20261005-LANCE-U ; `session_01WbM7LBBHw2vnKr7Ap5gqPh`, base
  `4b34514`) ; moment A du 2026-10-05 (revue `controle/revues/2026-10-05-moment-A-U.md` : levée sous réserves) ; moment
  C MC69 (U1 à corriger avant intégration)
- **Dépend de** (lecture seule) :
  - contrats d'interface de la coordination : `src/renderer/features/types.ts`, `src/renderer/features/registry.ts`,
    `src/renderer/App.tsx` ;
  - harnais e2e `tests/e2e/app.ts` (coordination) ;
  - noyau `src/core/**` et serveur `src/backend/**` de la coordination ;
  - catalogue des droits `src/core/access/catalog.ts` (K) ;
  - écrans des chantiers actifs (K, L, M, N, O, P, G, R) ;
  - guide `docs/guide/**` (S).

## Sources

- Audit : `docs/ergonomie/2026-10-05-audit/AUDIT.md` (48 constats, propositions R1 à R12, M1 à M7, L1 à L3).
- Choix du propriétaire :
  - `docs/coordination/reponses/REP-20261005-0900-R-50-choix.md` (Q0 à Q10) ;
  - `docs/coordination/reponses/REP-20261005-0945-R-51.md` (personnalisation) ;
  - `docs/coordination/REGISTRE_DECISIONS.md` § R-50, R-51.
- Partage des réunions (R-48), construit **en parallèle** par K : `REP-20261005-0900-R-48-choix.md`, étude ADR-K11 dans
  `docs/chantiers/K-collaboration.md`.

## Principes (décidés par le propriétaire ; [H] = interprétation de la coordination, à confirmer avec la construction)

- **Rien n'est supprimé, tout est rangé.** Une fonction déplacée reste accessible (recherche, « Toutes les rubriques »).
- **Deux modes d'interface**, « Essentiel » et « Complet » (R-50 Q1), qui deviennent **deux modèles de départ** [H]
  (R-50 Q3). Chacun personnalise ensuite pour soi : menu, écran « Mon travail », tableaux de bord des projets (R-50 Q3,
  R-51).
- La disposition d'une personne **la suit d'un poste à l'autre** par le serveur d'équipe (R-51). En espace individuel,
  elle reste dans l'espace et dans ses sauvegardes [H].
- Un responsable peut **proposer** un modèle d'équipe, jamais l'imposer (R-51).
- Les rubriques qu'une personne n'a pas le droit d'utiliser sont **masquées par défaut**, toujours accessibles dans
  « Toutes les rubriques » avec le refus expliqué. Masquer n'est pas une protection : les droits restent contrôlés par
  le noyau (R-51).
- **Jamais masqués** (liste proposée par la coordination [P], d'après R-51 ; confirmée avec l'ADR-U1) :
  - compte, « Choisir mon compte », « Changer d'espace », Aide, « Toutes les rubriques » ;
  - bandeaux (verrou, lecteur réseau, ouverture, saisie récupérée, conflits de synchronisation), « Aucun compte
    choisi » ;
  - refus expliqués ;
  - badges d'état d'une fonction là où elle s'active (R-26 : rien d'« conçu » n'est affiché comme fonctionnel) ;
  - accords d'enregistrement (R-31) ;
  - avertissements de contenu actif (R-16) et d'irréversibilité ;
  - notifications d'erreur ;
  - panneaux d'extension.
- **Écriture (R-50 Q6)** : vouvoiement, phrases courtes, exemples neutres ; aucun identifiant technique à l'écran
  (`builtin.*`, codes de lot, « chantier X »). Le détail technique passe dans un bloc « Détails techniques » replié ou
  dans Aide › État de vérification (R-50 Q4).
- **Aucune règle métier inventée** (CLAUDE.md). Les échelles et seuils de risque et de budget sont **proposés** au
  propriétaire, qui les valide (R-50 Q5) ; la méthodologie Exempleville reste un pack facultatif.
- **Charte neutre proposée** au propriétaire avant d'être appliquée (R-50 Q7).
- **Construction directe**, sans maquette (R-50 Q9), et **un lot complet** pour les tests et le guide (R-50 Q10).
- Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou une IA.

## Mission

### U0 — Contrats et étude, d'abord (documentation et contrat seul)

1. **ADR-U1 — Personnalisation**. Étude de conception, relue par la coordination avant toute construction de U3 :
   - stockage des préférences : par espace et par compte, dans l'espace, pour qu'elles suivent la personne (R-51 ;
     lieu de stockage : interprétation de la coordination [H]) ;
   - synchronisation : aujourd'hui tout l'espace est copié sur les postes de l'équipe ; demain, portée « par compte »
     demandée à K dans le lot de contrat de R-48 ;
   - conflits entre deux postes ;
   - modèles fournis et modèle d'équipe proposé (qui peut le publier : droit à demander à K) ;
   - masquage selon les droits (lecture des droits sans en créer) ;
   - personnalisation des tableaux de bord des projets, aujourd'hui composés par la méthode (EC-13) : comportement à une
     mise à jour de méthode (surcouche gardée, adaptée ou signalée) ;
   - évolution : rubrique nouvelle ou retirée, extension retirée, sans casser une disposition ;
   - ce qui ne doit jamais être masqué ;
   - coût par lot.
2. **Contrat `ui.*`** (préférences du compte courant et modèles) : **aucune méthode avant la relecture de l'ADR-U1** ;
   l'ADR-U1 contient les signatures proposées. Après la relecture, U ajoute les méthodes et leurs gestionnaires dans ses
   fichiers (`Handlers<>` exige un gestionnaire par méthode). `ui.*` ne porte que des préférences et des modèles :
   jamais une donnée métier, jamais une requête « tous projets ». U n'emploie jamais `ui.render` ni `ui.panel`
   (capacités du courtier des extensions de N) comme noms de méthode.
3. **Guide du ton et glossaire** (`docs/ergonomie/TON.md`, `docs/ergonomie/GLOSSAIRE.md`) : un mot par notion
   (élément, objet, type…), libellés de référence.

### U1 — Gains rapides (R-50 Q0 ; audit R1 à R12), dans les fichiers de U

- **R1** : « en retard » visible partout (liste, Kanban, calendrier, planning, carte du projet), à partir du calcul
  existant du noyau.
- **R2** : la fiche de décision se débloque sans fermer et rouvrir. Le libellé « Enregistrer la décision », qui vient
  des méthodes figées, ne change pas.
- **R3** : « Marquer la réunion comme tenue » proposé à la publication du compte rendu (`items.transition`). Les
  participants saisis pendant la réunion sont **affichés** dans la fiche, sans écrire le champ « Participants » : une
  seule source. Voir la frontière avec K plus bas.
- **R4** : méthode simple présélectionnée ; Objectif, Responsable et Dates sortis des paramètres avancés.
  `method-choices.ts` reste à la coordination : un tri ou un défaut nouveau lui est demandé.
- **R6** : règles du portefeuille repliées à l'écran ; leur reformulation (`src/core/portfolio/indicators.ts`) est
  demandée à R par la coordination.
- **R8** : menu « ▾ » (Échap, clic ailleurs).
- **R9** : notifications d'erreur conservées.
- **R10** : pluriels, mot doublé, tailles, focus, dans les fichiers de U seulement. **Une seule** `plural()` exportée
  pour l'interface, dans `components/` ; U retire sa copie de `features/backup/common.tsx` ; la copie de
  `features/projects/content-review.tsx` (coordination) est reprise sur demande. Le noyau n'importe pas l'interface :
  la copie de `src/core/portfolio/indicators.ts` (R) ne peut rejoindre qu'une fonction du noyau
  (`src/core/domain/text.ts`, R, CH-40), sur demande.
- **R11** : tableau de bord vide guidé.
- **R12** : retour au catalogue des méthodes, par `shell/WorkspaceLayout.tsx` (fichier de U) ; un changement de
  `features/studio/StudioPage.tsx` (coordination) passe par une demande, jusqu'au moment B du Studio (U5).
- **R5** (identifiants techniques) et **R7** (accueil, « Rejoindre une équipe ») touchent des fichiers d'autres
  chantiers : U les écrit en « Demandes au coordinateur », avec le texte proposé.

### U2 — Socle visuel

- Jetons de couleur, d'espacement et de typographie ; composants communs (`components/**`).
- Proposition de **charte neutre** (`docs/ergonomie/CHARTE.md`, captures avant et après), présentée au propriétaire par
  la coordination avant d'être appliquée.

### U3 — Menu, « Mon travail », Aide, personnalisation (après la relecture de l'ADR-U1)

- **Modèle de menu tenu par U**, indexé par les clés de rubrique (`WorkspaceSection.key`) :
  - groupes et modèles « Essentiel » et « Complet » ;
  - entrées propres au shell (Mon travail, Projets, Aide) ;
  - une clé inconnue va dans « Autres rubriques » : un nouveau module n'édite jamais un fichier de U ;
  - « Toutes les rubriques », avec recherche.
- **« Mon travail »**, écran d'arrivée (R-50 Q2) : retards, réunions de la semaine, décisions à prendre, propositions à
  valider, tous projets. Le bouton « Nouveau projet » garde son nom. Les panneaux d'espace des extensions restent
  visibles. **Données** : API existantes seulement (`portfolio.overview`, `items.list`, `proposals.list`,
  `meetings.list` par projet ; retard calculé par le noyau, `computeCockpit`) ; une requête « tous projets » est
  demandée à son responsable (coordination pour le noyau, responsable du module des réunions pour `meetings.*`),
  jamais écrite dans `ui.*` ni recalculée à l'écran.
- **Aide › État de vérification** (R-50 Q4). Le contenu vient du guide de S (`docs/guide/etats.md`) ; sa copie dans le
  paquet (`scripts/build.mjs`, `electron-builder.yml`) et le menu natif « Aide » (`src/main/main.ts`) restent à la
  coordination (demandes). Un badge court reste là où la fonction s'active (R-26).
- **Personnalisation** du menu, de « Mon travail » et des tableaux de bord des projets, **dans le même lot** (R-51) ;
  préférences et modèles selon l'ADR-U1.

### U4 — Écran du projet

- **Choix réversible de la coordination (R-42)**, proposition M3 de l'audit, non décidée par le propriétaire : présentée
  avec des captures avant et après, ajustable par la personnalisation (R-51).
- Six onglets : Synthèse, Travail, Pilotage, Réunions, Documents, Projet, par correspondance des clés d'onglet existantes
  (contrat `ProjectTabGroup` de `features/types.ts`, coordination : évolution demandée si nécessaire, par ajout).
- « Travail » regroupe Liste, Kanban, Planning et Calendrier, gardés comme onglets de second niveau sous leurs noms
  actuels.
- Fusion de « Réunions » et « Registre des réunions » à l'écran seulement : la vue « Registre des réunions » des
  méthodes figées n'est ni retirée ni renommée.
- Les fichiers de R (`PhasesTab.tsx`, `BaselinesTab.tsx`, `ProjectHistory.tsx`) ne sont pas modifiés.

### U5 — Écrans prioritaires (R-50 Q8)

- **Réunions** : écran transversal (toutes les réunions, tous projets, mêmes règles de données que « Mon travail ») et
  écran d'une réunion. Ce lot ne dépend ni de U3 ni de U4 : il peut suivre U1 et U2. U vise à l'intégrer avant le
  lot L4 de K, mais **K n'attend pas U pour L0 à L6** (frontière ci-dessous).
- **Portefeuille**.
- **Documents** : cahier d'écran de U ; réalisation par L avec les composants de U, sur demande de la coordination (part
  de L inscrite au registre par un moment B). U ne modifie pas `features/documents/**`.
- **Méthodes (Studio)** : transfert des fichiers du Studio à U au début de ce lot, par un moment B. Ceux de R restent à R.

### U6 — Échelles et seuils de risque et de budget (R-50 Q5)

- Proposition **documentaire** (`docs/ergonomie/ECHELLES.md`) : probabilité, impact, seuils d'alerte du budget,
  neutres, à partir des exemples existants (`src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`) ; elle
  répond à l'écart EC-12 (« selon vos échelles et cycles »). La coordination la présente au propriétaire.
- Après sa validation, les nouvelles versions des méthodes fournies sont publiées par la coordination. U adapte les
  écrans.

### T — Lot complet tests et guide (R-50 Q10), après U3 et U4

- Mise à jour des parcours e2e touchés par le menu et les onglets.
- Lignes de navigation des e2e des autres chantiers : seulement par une autorisation bornée, inscrite au registre au
  moment B de ce lot.
- Le guide (S) refait ses captures après chaque lot visible ; U lui transmet la liste des écrans changés.

**Critères de chaque lot** :
- `npm run verify` vert ;
- les 97 parcours e2e restent verts, ou sont mis à jour dans le lot T ;
- captures avant et après dans `docs/ergonomie/` ;
- rien de ce qui est « non vérifié sous Windows » n'est présenté comme vérifié ;
- aucune fonction retirée.

**Hors mission** :
- droits, synchronisation et réplication (K) ; l'**affichage** de R-48 dans les écrans de U reste à U (frontière
  ci-dessous) ;
- serveur, cœur et contrat des réunions (K, mission 4, CH-49 ; moment A de la construction de R-48,
  REP-20261006-1400-K-R48) ;
- textes et écrans des chantiers actifs : L (documents, formats), M (fournisseurs, connecteurs, enregistrements),
  N (extensions), O (point sur ce poste), P (mise en place de l'équipe), G (packs) ;
- calculs du noyau (coordination, R) ;
- guide (S) ;
- toute décision métier.

## Frontière avec K (R-48, construit en parallèle)

- **U** tient les fichiers d'écran des réunions : `src/renderer/features/meetings/**`, `MeetingView.tsx` compris.
- **K** tient les droits, la synchronisation et la réplication.
- Le **serveur, le cœur et le contrat des réunions** vont à **K** (mission 4, CH-49 ; moment A de la construction de
  R-48, REP-20261006-1400-K-R48) ; une éventuelle `meetings.listAcross` (réponse U-10 (c)) se demande à K. K propose
  en L0 la portée des tables du module `ui` et l'accord écrit sur l'ADR-U1 ; la coordination transmet à U la
  déclaration à ajouter dans `ui/index.ts`.
- K décrit dans son lot de contrat (L0) :
  - le « document d'invité » ;
  - la méthode « réunions où je suis invité » ;
  - le mode lecture seule.

  U les réalise à l'écran.
- Un panneau propre à K ou à M passe par le point d'extension `meetingPanels` de la coordination, dans **leurs**
  dossiers.
- **K n'attend pas U pour les lots L0 à L6** : le lot L4 (serveur, contrat, données) avance sans U. U vise à intégrer
  la refonte des écrans des réunions avant L4 ; sinon, les changements de R-48 se font sur l'écran tel qu'il est alors.
  Seul L7 (preuve de bout en bout) attend les changements d'écran de U ; si U tarde, la coordination les confie à un
  autre responsable par un moment B.
- **Changements d'écran demandés par R-48** (étude ADR-K11 v4, §G, tableau « Fichiers d'écran que R-48 doit modifier
  hors des écrans de K ») : U en est le **seul responsable** pendant sa mission (CH-48), et les réalise **après** que
  K a livré la méthode d'API et la donnée (L4 pour les réunions, L5 pour les extrémités
  de dépendance, C-7 pour un projet en copie partielle). Fichiers concernés : `SessionPanel.tsx` (participant
  « membre de l'équipe » ou « nom libre », mention « invité (lecture) »), `MeetingView.tsx` (copie d'une réunion en
  lecture seule pour l'invité), `MeetingsTab.tsx` (« Réunions où je suis invité »), `MinutesPanel.tsx` (brouillon
  partagé avec les participants), `ItemEditor.tsx` et `portfolio/DependenciesTab.tsx` (extrémité de remplacement :
  titre et état, non ouvrable), écrans du projet dans les fichiers de U (copie partielle en lecture seule ; les autres
  fichiers de `features/projects/` par demande à leur responsable), « Mon travail » (réunions où l'on
  est invité). Ordre : l'écran refait par U d'abord quand il est prêt, les ajouts de R-48 ensuite ; L7 (preuve de bout en bout avec
  un invité) vient après ces changements.
- **Essai partagé avec K** : `tests/unit-web/portfolio-extremite-masquee.test.ts` (à U) lit `src/core/access/masking.ts`
  (K). Quand K change les libellés masqués (L5, Q-13 : titre et état), K prévient par la coordination et U adapte
  l'essai dans le même cycle.

## Fichiers attribués (seuls modifiables)

- `src/renderer/styles.css`, `src/renderer/components/leave-guard.ts` / `src/renderer/components/text.ts` / `src/renderer/components/icons.tsx` / `src/renderer/components/FieldInput.tsx` / `src/renderer/components/overdue.tsx` / `src/renderer/components/token-forget.ts` / `src/renderer/components/attendance.ts` / `src/renderer/components/Menu.tsx` / `src/renderer/components/ui.tsx` / `src/renderer/components/toast.tsx`
- `src/renderer/shell/WorkspaceLayout.tsx`, `src/renderer/shell/navigation.tsx`, `src/renderer/shell/Welcome.tsx`, `src/renderer/shell/welcome-actions.tsx`, `src/renderer/shell/menu/**`
- `src/renderer/features/projects/ProjectPage.tsx`, `src/renderer/features/projects/ProjectsPage.tsx`, `src/renderer/features/projects/CockpitView.tsx`, `src/renderer/features/projects/ItemEditor.tsx`, `src/renderer/features/projects/ProjectSheet.tsx`, `src/renderer/features/projects/FormSections.tsx`, `src/renderer/features/projects/NewProjectWizard.tsx`, `src/renderer/features/projects/StateBadge.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`, `src/renderer/features/projects/MigrationPanel.tsx`, `src/renderer/features/projects/ProposalsTab.tsx`
- `src/renderer/features/projects/views/CalendarView.tsx`, `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/ListView.tsx`, `src/renderer/features/projects/views/TimelineView.tsx`
- `src/renderer/features/meetings/**`, `src/renderer/features/portfolio/**`, `src/renderer/features/risks/**`, `src/renderer/features/finance/**`, `src/renderer/features/history/**`, `src/renderer/features/backup/**` — uniquement hors des fonctions et fichiers cédés à SCR-A1b / SCR-A4 le 2026-10-25 (passage accordé par ORCH, P-6 ; chantier sans commit non intégré sur ces fichiers ; à prévenir à la reprise)
- chemin transféré le 2026-10-12 (voir CORR-DATA/IDENTITE/AUDIO), `src/renderer/features/help/**`
- `src/core/contracts/api/ui.ts`, `src/core/ui/**`, `src/backend/modules/ui/**` (migrations `ui.NNNN_nom`)
- `tests/unit/ui-*.test.ts`, `tests/unit-web/ux-*.test.ts`, `tests/integration/ui-*.test.ts`, `tests/e2e/ux-six-familles.spec.ts`, `tests/e2e/ux-gains-rapides.spec.ts`, `tests/e2e/ux-charte-captures.spec.ts`, `tests/e2e/ux-garde-sortie.spec.ts`, `tests/e2e/ux-personnalisation.spec.ts`, `tests/e2e/ux-mon-travail-liste.spec.ts`
- `tests/unit-web/welcome-actions.test.ts`, `tests/unit-web/portfolio-extremite-masquee.test.ts`
- (transféré à QA, correction QA-004), `tests/e2e/portfolio.spec.ts`, `tests/e2e/risks.spec.ts`, `tests/e2e/finance.spec.ts`, `tests/e2e/cockpit.spec.ts`, `tests/e2e/dashboard.spec.ts`, `tests/e2e/kanban-scroll.spec.ts`, `tests/e2e/resilience.spec.ts`
- Mission MC119 (2026-10-09, arbitrage `REP-20261009-2200-K-U-VUE-PARTIELLE`, coordination) : `src/renderer/features/projects/copy*.ts*`, `src/renderer/features/projects/remote-history.tsx`, `src/renderer/features/projects/history-text.ts`, `src/renderer/features/projects/ProjectHistory.tsx` (extraction de la table d'historique pour la vue copie, autorisée par la coordination — la limite U4 « fichiers de R non modifiés » est levée pour cette extraction seule), (transféré à QA, correction QA-004), `tests/unit-web/ux-copie-partielle.test.ts`
- `docs/ergonomie/**` (sans modifier l'audit publié `docs/ergonomie/2026-10-05-audit/**`), `docs/chantiers/U-ergonomie.md`

Registre : transfert CH-48 (fichiers de la coordination et des chantiers clos A, C, E, F confiés à U pour la durée de
sa mission) ; lignes `ERGO.*`.

**Déclarations de capture et de réplication du module `ui`** (`src/backend/modules/ui/index.ts`, migrations) : écrites
seulement après la relecture de l'ADR-U1 par la coordination et K (la portée « par compte » dépend du lot L0 de R-48).

## Fichiers partagés avec les autres chantiers (règles)

**Composants communs** (`src/renderer/components/**`, `src/renderer/shell/navigation.tsx`,
`src/renderer/styles.css`) : une cinquantaine d'écrans d'autres chantiers et le Studio les importent. Règle :
- exports gardés compatibles (`Button`, `Modal`, `TabGroups`, `FieldInput`, `useToast` avec `success`, `error` et `info`, `Route`,
  `useNavigation`, classes CSS employées ailleurs), **par ajouts seulement** ;
- un changement cassant (renommage, retrait, sens changé) passe par un moment B annoncé par la coordination, avec les
  chantiers touchés ;
- essais d'autres chantiers qui en dépendent, à garder verts sans les modifier : `tests/unit/extensions-panel.test.ts`
  et `tests/fixtures/extensions/ui-harness/entry.jsx` (N), `tests/unit-web/sync-page-empreinte.test.ts` (K).

**Libellés des genres du Journal** (`KIND_LABELS` de `features/history/JournalPage.tsx`) : les demandes de K, M et G
passent par la coordination, qui les transmet à U ; leur déplacement dans `src/core/journal/` est une suite de la
coordination (revue du moment A, NOUVEAU-UA-12).

## Fichiers non attribués à U (lecture seule, demande au coordinateur pour tout changement)

Restent à la coordination :

1. `src/renderer/App.tsx`, `src/renderer/main.tsx`.
2. `src/renderer/features/types.ts`, `src/renderer/features/registry.ts`.
3. `src/renderer/shell/LockTakeOver.tsx`, `NetworkShareNotice.tsx`, `OpeningOverlay.tsx`.
4. Dans `src/renderer/features/projects/` : `action-labels.ts`, `history-text.ts`, `extension-origins.ts`,
   `module-panels.tsx`, `module-panel-list.tsx`, `method-choices.ts`, `content-review.tsx`.
5. Dans `src/renderer/features/projects/views/` : `view-actions.tsx`, `common.ts`, `module-columns.tsx`.
6. `src/core/**` et `src/backend/**`, hors `src/core/contracts/api/ui.ts`, `src/core/ui/**` et
   `src/backend/modules/ui/**` ; `src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts` compris
   (le module `ui` y est inscrit par le pré-câblage P-U1).
7. `tests/e2e/app.ts`, `tests/e2e/tranche1.spec.ts`.

Restent aux autres chantiers : fichiers de R (CH-40), écrans de K, L, M, N, O, P, G, guide de S.

## Pré-câblage P-U1 (coordination, moment A)

Module `ui` vide, inscrit comme le module `hosting` (P7-1) : `src/core/contracts/api/ui.ts` (aucune méthode),
`src/backend/modules/ui/index.ts` (aucune migration, aucun gestionnaire), inscriptions dans
`src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts`. U y ajoute ses méthodes dans ses propres
fichiers. Les précisions d'accès des méthodes `ui.*` sont demandées à K (`src/core/access/catalog.ts`).

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md`. Attendues dès U0 :
- précisions de droits des méthodes `ui.*` (catalogue de K) ;
- clés et emplacements dans `features/types.ts` et `registry.ts` (« Mon travail », « Aide », point d'extension des
  cartes de « Mon travail ») ;
- harnais e2e (`openSection`, modèle par défaut des essais) ;
- textes R5 et R7 à transmettre aux chantiers concernés (R7 : mode compact de `JoinWizard`, chantier P) ;
- R6 (reformulation des règles du portefeuille, R) ; R12 si `StudioPage.tsx` doit changer (coordination) ;
- Aide : copie du guide dans le paquet et menu natif (coordination), contenu (S) ;
- Documents : cahier d'écran à remettre à L par la coordination ;
- `plural()` : reprise de la copie de la coordination ; fonction du noyau éventuelle chez R ;
- toute requête « tous projets » pour « Mon travail » et l'écran des réunions.

### U-1 — Relecture de l'ADR-U1 et précisions d'accès des méthodes `ui.*` (K)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination et K relisent-ils l'ADR-U1 (`docs/ergonomie/ADR-U1.md`), et K accepte-t-il d'inscrire au catalogue (`src/core/access/catalog.ts`) les précisions du §10 : `ui.getPreferences`, `ui.setPreferences`, `ui.resetPreferences`, `ui.listTemplates` toujours permises (préférences du compte courant, modèles de présentation), `ui.publishTeamTemplate` et `ui.retireTeamTemplate` sous une permission explicite « Publier un modèle d'équipe » (groupe « Espace et poste », préréglage administrateur de l'espace) ; et d'ajouter une portée « compte » pour `ui_preferences` au lot L0 de R-48 ? »
- Contexte : R-51 : préférences rattachées au compte, dans l'espace, copiées par le serveur d'équipe ; modèle d'équipe proposé, jamais imposé. Fiche U0 : aucune méthode `ui.*`, migration ni déclaration de capture avant la relecture. Points ouverts de l'ADR §12 (dernière écriture gagne pour les préférences personnelles au rejeu ; modèle par défaut ; surcouche par méthode).
- Options : (a) ADR acceptée telle quelle ; (b) acceptée avec corrections (lesquelles) ; (c) autre stockage (motif).
- Bloqué : U3 (contrat `ui.*`, module, menu personnalisable, « Mon travail » personnalisable, tableaux de bord) et la déclaration de réplication.
- Peut continuer : U1 (gains rapides), U2 (socle visuel, charte proposée), U5 (lot Réunions), U6 (proposition documentaire).
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune
- Complément (2026-10-05T16:26Z, MC73-UA-5, pour la demande à K déjà faite sous MC71-UC-15) : sans précision au
  catalogue, les huit méthodes `ui.*` suivent la règle par défaut (`catalog.ts`) : permises par leur nom, par le groupe
  `default` ou par « toutes les capacités », jamais par une nature. Constat du relecteur (E3, MC73) : un compte qui a le
  groupe `default` publie un modèle d'équipe ; un compte qui a la nature `admin` est refusé. La publication n'est donc
  pas liée aujourd'hui à la nature `admin` voulue par l'ADR-U1 §10.

### U-2 — Clés réservées du shell et point d'extension des encarts de « Mon travail » (`features/types.ts`, `registry.ts`)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle d'ajouter au contrat `src/renderer/features/types.ts`, par ajouts seulement : (1) les clés réservées `shell:my-work`, `shell:projects`, `shell:meetings`, `shell:all`, `shell:help`, qu'aucun module ne peut prendre comme `WorkspaceSection.key` (essai qui le vérifie) ; (2) un point d'extension facultatif `myWorkCards?: MyWorkCard[]` sur `FeatureModule` (forme proposée : `{ key: string; order: number; render(ctx: { openItem(projectId: string, itemId: string): void }): ReactNode }`, contexte minimal comme `ModulePanelContext`) avec la fonction `myWorkCards()` dans `registry.ts` ? »
- Contexte : Fiche U3 : modèle de menu tenu par U, indexé par les clés de rubrique, entrées propres au shell (Mon travail, Projets, Réunions, Toutes les rubriques, Aide) ; une clé inconnue va dans « Autres rubriques ». Les routes (`shell/navigation.tsx`) sont à U et s'ajoutent sans changer le contrat.
- Options : (a) les deux ajouts ; (b) clés réservées seulement, encarts de modules plus tard ; (c) autre forme.
- Bloqué : Menu groupé (U3-b) et encarts de modules sur « Mon travail » (U3-c).
- Peut continuer : « Mon travail » avec les encarts propres à U ; tout U1, U2, U5.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-3 — Harnais e2e : `openSection` et modèle par défaut des essais (`tests/e2e/app.ts`)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle d'ajouter au harnais `tests/e2e/app.ts` : (1) une aide `openSection(page, label)` qui ouvre une rubrique par son libellé, en dépliant son groupe ou en passant par « Toutes les rubriques » si elle n'est pas dans le menu ; (2) une option de lancement `modele?: 'complet' | 'essentiel'`, `'complet'` par défaut, transmise par une variable d'environnement (par exemple `PROJECT_OS_UI_MODEL`) lue par l'interface pour un espace sans disposition enregistrée ? »
- Contexte : Carte d'entrée (point 12, contrat 5) : 97 parcours e2e cliquent les rubriques par leur libellé ; démarrer en « Complet » garde les libellés et les entrées visibles. Fiche T : lignes de navigation des e2e des autres chantiers par autorisation bornée au moment B du lot T.
- Options : (a) les deux ajouts maintenant (sans effet tant que le menu n'a pas changé) ; (b) au moment B du lot T ; (c) autre mécanisme (variable lue par le processus principal).
- Bloqué : Intégration du menu groupé (U3-b) sans casser les e2e.
- Peut continuer : Tout le reste ; U3-b se construit derrière le modèle « Complet » qui garde toutes les rubriques visibles.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-4 — R5 — textes d'écran sans identifiants techniques, chez leurs responsables
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination transmet-elle aux responsables les textes proposés ci-dessous (R5 de l'audit : identifiants techniques et mentions de vérification déplacés dans un bloc replié « Détails techniques » ou dans Aide › État de vérification, badge court gardé là où la fonction s'active, R-26) ? »
- Contexte : Textes proposés (guide du ton `docs/ergonomie/TON.md`) : Studio (coordination, `features/studio/StudioPage.tsx`, `MethodViewer.tsx`) : sous le nom de la méthode, retirer « builtin.* » de la ligne visible et l'afficher dans « Détails techniques » ; anciennes versions repliées sous « Versions précédentes (n) ». Fournisseurs (M, `ProvidersPage.tsx`) : badge « Testé sur serveur simulé » là où la fonction s'active (règle 6 du guide du ton : trois états distincts, « Conçu », « Testé sur serveur simulé », « Non vérifié sous Windows » ; correction MC71-UC-14), détail de la recette dans l'Aide ; colonne « Protocole » et « (R-31) » dans « Détails techniques ». Formats (L, `FormatsPage.tsx`, `core/formats/matrix.ts`) : colonnes « Module » et « Lot », pastilles « couvert F3 » dans « Détails techniques » ; phrase « 39 format(s) pris en charge sur 34 inventoriés » à reformuler (« 39 formats pris en charge »). Synchronisation (K, texte produit par `src/backend/modules/sync/service.ts:433` et affiché par `SyncPage.tsx` ; des essais de K et de M attendent « serveur simulé », à aligner par leurs responsables) : « État : testé sur serveur simulé : entités du noyau, droits de l'équipe et conflits (C3, C4) ; fichiers non synchronisés (C5) » → badge « Testé sur serveur simulé » (état réel de la fonction, règle 6 du guide du ton) ; détail (entités, conflits, fichiers C5) dans l'Aide ; « Non vérifié sous Windows » seulement là où c'est l'état (correction MC71-UC-14). Point sur ce poste (O, `HostingPage.tsx`) : titre identique au menu (« Point sur ce poste ») ; état de test dans l'Aide. Extensions (N) : mentions de vérification dans l'Aide, panneaux toujours affichés. Journal (U, fait par U dans `history/**`).
- Options : (a) transmission telle quelle ; (b) transmission après la page Aide › État de vérification (U3) ; (c) autre.
- Bloqué : Rien chez U (les textes de U sont repris dans ses fichiers).
- Peut continuer : Tout.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-5 — R7 — accueil : « Rejoindre une équipe » replié (chantier P, `JoinWizard`)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination demande-t-elle à P un mode compact de `features/team-setup/JoinWizard.tsx` (prop `where="welcome"` existante ; proposition : un seul bouton « Rejoindre une équipe… » qui déplie le formulaire actuel, avec les mêmes libellés une fois déplié) et la mise à jour de `team-setup.spec.ts` (P, lignes 376 et 447), seul essai qui vise la région (`sync-move-leave.spec.ts` n'attend qu'un texte d'aide, correction MC69-UA-20) ? »
- Contexte : Audit, constat 17 : le formulaire complet (adresse, empreinte SHA-256, jeton) s'affiche au premier lancement. `shell/Welcome.tsx` et `welcome-actions.tsx` sont à U, mais le formulaire est rendu par P (point d'extension `welcomeActions`). U ne replie pas le panneau d'un autre module depuis l'hôte (panneau d'extension jamais masqué, R-51).
- Options : (a) mode compact chez P ; (b) repli par l'hôte (U) dans `welcome-actions.tsx`, avec mise à jour des deux e2e par leurs responsables ; (c) rien.
- Bloqué : R7 seulement.
- Peut continuer : Tout le reste.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-6 — R6 — reformulation des règles de calcul du portefeuille (R, `src/core/portfolio/indicators.ts`)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination demande-t-elle à R de raccourcir les textes de règles rendus par `src/core/portfolio/indicators.ts`, sans identifiant technique (« (trait « decision ») », « trait « milestone » », « selon le module Finance »), par exemple : « Éléments terminés sur éléments non annulés, tous projets ; même règle que le tableau de bord de chaque projet. » et « Sans objet : la méthode n'a pas de jalons. » ? »
- Contexte : U replie ces règles à l'écran (« Comment est-ce calculé ? ») dans `features/portfolio/IndicatorsPanel.tsx` (fichier de U) ; le texte lui-même est calculé par le noyau (R, CH-40).
- Options : (a) reformulation par R ; (b) textes gardés, seulement repliés.
- Bloqué : Rien chez U.
- Peut continuer : Repli des règles (fait par U).
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-7 — R4 — méthode recommandée pour un premier projet (`method-choices.ts`, coordination)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle d'ajouter à `features/projects/method-choices.ts` une fonction `recommendedMethod(choices)` (la méthode simple fournie si elle est publiée, sinon la première), utilisée par l'assistant « Nouveau projet » (U) et par l'import (R) ? »
- Contexte : Audit, constat 15 : « Méthode par phases » est présélectionnée (tri par nom) alors que « Méthode simple » se présente « Pour démarrer vite ». En attendant, U présélectionne la méthode simple fournie dans `NewProjectWizard.tsx` (choix réversible, une ligne) ; elle rejoindra la fonction partagée dès qu'elle existe, pour qu'il n'y ait qu'une règle.
- Options : (a) fonction partagée ; (b) laisser la présélection dans l'assistant seulement.
- Bloqué : Rien.
- Peut continuer : Tout.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-8 — `plural()` : une seule fonction pour l'interface (coordination) et une fonction du noyau (R)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination reprend-elle la copie de `plural()` de `features/projects/content-review.tsx` en important `plural` de `src/renderer/components/text.ts` (U), et demande-t-elle à R une fonction du noyau dans `src/core/domain/text.ts` pour la copie de `src/core/portfolio/indicators.ts` ? »
- Contexte : Revue du moment A, NOUVEAU-UA-5 et UB-3 : trois copies identiques ; une seule `plural()` exportée pour l'interface, dans `components/` (U, ajout) ; U retire sa copie de `features/backup/common.tsx` ; le noyau n'importe pas l'interface.
- Options : (a) les deux reprises ; (b) celle de la coordination seulement.
- Bloqué : Rien.
- Peut continuer : Tout.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-9 — Aide intégrée : copie du guide dans le paquet et menu natif « Aide » (coordination), contenu (S)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle de copier `docs/guide/**` (dont `etats.md`) dans le paquet (`scripts/build.mjs`, `electron-builder.yml`) à un emplacement lisible par l'interface, et d'ajouter au menu natif « Aide » (`src/main/main.ts`) une entrée « Guide d'utilisation » qui ouvre la rubrique Aide de l'interface ; et S garde-t-il le contenu de `docs/guide/etats.md` comme source d'Aide › État de vérification ? »
- Contexte : R-50 Q4 : mentions de vérification regroupées dans Aide › État de vérification. Fiche U3 : affichage par U (`features/help/**`), contenu par S, paquet et menu natif par la coordination.
- Options : (a) copie dans le paquet et lecture par une méthode du noyau (`app.guide`, coordination) ; (b) guide importé dans le paquet de l'interface au moment de la construction (Vite, `?raw`), sans méthode nouvelle ; (c) autre.
- Bloqué : Aide › Guide et État de vérification (U3).
- Peut continuer : Tout le reste.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-10 — « Mon travail » et écran Réunions : lecture « tous projets »
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 4b34514 — 2026-10-05T10:56Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « Une requête « tous projets » est-elle souhaitée pour « Mon travail » et l'écran transversal des réunions, ou U lit-il les API par projet existantes (`portfolio.overview` pour les retards et décisions, `items.list` et `meetings.list` par projet actif, `proposals.list` par projet) ? »
- Contexte : Fiche U3 et U5 : API existantes et calcul du noyau seulement ; une requête « tous projets » se demande à son responsable (coordination pour le noyau, responsable du module des réunions pour `meetings.*`). Coût mesuré à faire : N projets → jusqu'à 3N appels à l'ouverture.
- Options : (a) API par projet (aucun contrat changé ; U mesure le temps d'ouverture avec 30 projets fictifs) ; (b) `items.listAcross` (noyau) et `meetings.listAcross` (réunions), filtrés par les droits ; (c) (a) d'abord, (b) si la mesure dépasse une seconde.
- Bloqué : Rien : U commence par (a).
- Peut continuer : Tout.
- Réponse en vigueur : REP-20261005-1230-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1230-U)
- Historique des réponses : aucune

### U-11 — R12 : retour au catalogue des méthodes sans perte (coordination, `features/studio/StudioPage.tsx`)
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 56f4eaa — 2026-10-05T12:40Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle que `StudioPage.tsx` suive `useNavigation().reselected` (ajout facultatif de `NavigationApi`, fichier de U) pour revenir au catalogue quand on clique de nouveau sur « Méthodes », en passant par la même confirmation que « Retour au catalogue » (`DraftEditor.tsx:332`, « Des modifications ne sont pas enregistrées… ») ? »
- Contexte : revue MC69-U-1 : le rechargement de la rubrique par le cadre de l'espace perdait la saisie ; retiré. Le cadre signale seulement le nouveau clic (`reselected`, compteur) ; la rubrique décide. Essai e2e de U : saisie non enregistrée gardée après le clic.
- Options : (a) le Studio suit `reselected` avec sa confirmation ; (b) rien (le clic reste sans effet).
- Bloqué : R12 (constat 20) pour le Studio.
- Peut continuer : tout.
- Réponse en vigueur : REP-20261005-1415-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1430-U) ; **faite par la coordination** (fusion `57c4523`, revue `docs/chantiers/controle/revues/2026-10-06-U11-coordination.md`, levée ; LIV-20261006-1450-U) : garde du Studio, nouveau clic sur « Méthodes » qui ramène au catalogue après confirmation
- Historique des réponses : aucune

### U-12 — Information : refus `extensions.panels` inscrit au Journal à l'ouverture de l'écran « Projets » par un compte limité (N)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 56f4eaa — 2026-10-05T12:40Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination transmet-elle à N le constat suivant, du même genre que MC69-U-2 : un compte « Responsable de projet » limité à un projet qui ouvre l'écran « Projets » fait inscrire au Journal un refus « extensions.panels » (panneaux d'espace des extensions, `modulePanels` placés sur « workspace ») ? »
- Contexte : observé par l'essai `tests/e2e/ux-droits-sans-trace.spec.ts` (liste des refus : `extensions.panels`, puis `portfolio.overview` avant la correction de U). Le panneau est rendu par N (`features/extensions/ExtensionPanels.tsx`) ; U ne le modifie pas et ne le masque pas (panneau d'extension jamais masqué). Remède possible chez N : lire le droit sans trace (`access.myPermissions`) avant l'appel, comme `src/renderer/components/permissions.ts` (`callIfAllowed`, fichier de U, exportable).
- Options : (a) transmission à N ; (b) rien.
- Bloqué : rien chez U (l'essai de U ne vérifie que `portfolio.overview` et `meetings.get`).
- Peut continuer : tout.
- Réponse en vigueur : REP-20261005-1415-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1430-U)
- Historique des réponses : aucune

### U-13 — Suites de l'ADR-U1 v2 et du glossaire (coordination)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 56f4eaa — 2026-10-05T12:55Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle : (1) de relire l'ADR-U1 v2 avec K (points ouverts §12 : notification sans événement, option A recommandée ; concordance par portée ; lecture du compte qui synchronise le poste et table propre au poste ; nature `admin` des deux capacités du modèle d'équipe) ; (2) d'ajouter à `src/core/journal/action-labels.ts` les libellés « Modèle d'équipe publié » (`ui.template.published`) et « Modèle d'équipe retiré » (`ui.template.retired`) au moment de U3 ; (3) de décider pour l'export (`backup.exportData`) : exclure les lignes `ui_preferences` des autres comptes, ou écrire la limite ; (4) de transmettre le guide du ton et le glossaire (`docs/ergonomie/TON.md`, `GLOSSAIRE.md`, liste « Écarts connus ») aux responsables cités (K, R, G, coordination) ? »
- Contexte : revue MC69 (UA-3, UA-5, UA-9, UA-13, UA-16) ; ADR-U1 v2 (`docs/ergonomie/ADR-U1.md`).
- Options : pour chaque point, oui ou non (avec motif).
- Bloqué : U3 (après la relecture de la v2).
- Peut continuer : U5 (rubrique « Réunions »), U2, U6.
- Réponse en vigueur : REP-20261005-1415-U (choix réversibles de la coordination, R-42 ; LIV-20261005-1430-U)
- Historique des réponses : aucune

### U-14 — Aide › État de vérification : import du guide depuis `docs/guide/` (contrôle des frontières, coordination)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base aca002c — 2026-10-05T15:10Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle d'ajouter à `scripts/check-boundaries.mjs` une exception nominative permettant à `src/renderer/features/help/**` (U) d'importer `docs/guide/*.md?raw` (lecture du texte à la construction, REP-20261005-1230-U, U-9 (b)), ou préfère-t-elle une copie de `docs/guide/etats.md` dans `src/` produite par `scripts/build.mjs` ? »
- Contexte : U-9 (b) retenue (import `?raw` à la construction, aucune méthode nouvelle). Le contrôle des frontières refuse un import hors de `src/` (« la couche renderer ne peut pas importer « .. » »). Le lecteur Markdown sans bibliothèque est prêt (`features/help/markdown.tsx`) ; l'écran d'Aide dit aujourd'hui que l'état de vérification n'est pas encore affiché (limite, jamais un faux état).
- Options : (a) exception nominative dans `check-boundaries.mjs` ; (b) copie produite par `scripts/build.mjs` dans un fichier ignoré par git sous `src/renderer/features/help/` ; (c) autre.
- Bloqué : affichage d'Aide › État de vérification.
- Peut continuer : tout le reste de U3.
- Réponse en vigueur : REP-20261005-1630-U (choix réversible de la coordination, R-42 ; LIV-20261005-1630-U) : (a), exception faite (`979e760`) ; affichage branché à la relance MC73
- Historique des réponses : aucune

### U-15 — « Mon travail » à l'arrivée par défaut : essais d'autres chantiers qui attendent « Projets »
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 0a52027 — 2026-10-05T15:40Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination accepte-t-elle, au moment B du lot T (ou plus tôt), de faire remplacer dans `tests/e2e/extensions-panels-droit.spec.ts` (N, ligne 31) l'attente du titre « Projets » juste après « Créer l'espace » par une attente indépendante de l'écran d'arrivée (par exemple le bouton « Projets » du menu), pour que U passe l'écran d'arrivée par défaut à « Mon travail » (R-50 Q2) ? »
- Contexte : U3 construit « Mon travail » ; les modèles fournis y arrivent. Cet essai de N, arrivé avec l'assemblage `0a52027` après la construction de U3, attend « Projets » à l'arrivée ; U ne modifie pas le fichier de N. En attendant, sans disposition enregistrée, l'arrivée reste « Projets » (`DEFAULT_LANDING`, choix réversible de U) ; « Mon travail » est la première entrée du menu et l'arrivée de toute disposition adoptée.
- Options : (a) ajustement de l'essai de N maintenant ; (b) au moment B du lot T ; (c) garder « Projets » à l'arrivée par défaut (contraire à R-50 Q2, à présenter au propriétaire).
- Bloqué : l'arrivée par défaut sur « Mon travail ».
- Peut continuer : tout.
- Réponse en vigueur : REP-20261005-1630-U (choix réversible de la coordination, R-42 ; LIV-20261005-1630-U) : (a), livraison à N ; U passe `DEFAULT_LANDING` à « Mon travail » dans le lot qui suit l'intégration de la correction de N
- Historique des réponses : aucune

### U-16 — Lecture facultative sans refus inscrit, sûre au changement de compte (K, coordination)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier U — session session_01WbM7LBBHw2vnKr7Ap5gqPh — branche claude/chantier-u-ergonomie — base 2a51662c — 2026-10-06T08:06Z
- Session destinataire : session_01WbM7LBBHw2vnKr7Ap5gqPh
- Question exacte : « La coordination et K acceptent-ils d'étudier une garde dans le noyau pour les lectures facultatives de l'interface : par exemple un appel qui porte le compte sous lequel l'écran a lu ses droits et qui est refusé **sans inscription au Journal** (erreur distincte) si le compte courant n'est plus celui-là ; ou une option de lecture « sans trace si refusée » réservée aux lectures ? Sans elle, de la demande de changement de compte (`access.selectAccount`) jusqu'à la réception de sa notification par l'écran, un appel lancé par l'écran s'exécute sous le nouveau compte et, s'il lui est refusé, inscrit un refus ; la limite vaut pour `permissionFor`, `callIfAllowed` et `readProjectRights`. » (texte corrigé, MC84-U-3)
- Contexte : LIV-20261006-0735-U (MC82-M-1). Piste du relecteur confirmée (`tests/unit-web/ux-changement-compte.test.ts`). Correction de U : un chargement dépassé ou un écran quitté n'appelle plus le noyau ; essai e2e rendu déterministe. Mesures sur l'application (ancien parcours de l'essai, préparation pendant « Mon travail », 20 répétitions) : code d'avant 2 échecs, correction 1 échec, chaque fois un `proposals.list` déjà parti ; un contrôle du compte par `access.status` avant chaque appel a été essayé et écarté (14 échecs sur 20 : il allonge le chargement). Vu de l'interface, lire le droit puis appeler n'est jamais atomique.
- Options : (a) garde par compte attendu, refus sans trace ; (b) option « sans trace si refusée » pour les lectures ; (c) limite écrite, rien au noyau.
- Bloqué : rien (limite écrite).
- Peut continuer : tout.
- Réponse en vigueur : REP-20261006-0845-U (choix réversible de la coordination, R-42 ; LIV-20261006-0845-U) : (c) limite écrite pour l'instant ; (a) proposée à K pour l'étude du moment A de la construction de R-48 ; (b) refusée (une lecture « sans trace si refusée » laisserait un écran effacer des refus du Journal)
- Historique des réponses : aucune

## Journal

### 2026-10-05T10:43Z — LIV-20261005-LANCE-U reçu

- Message de lancement reçu (lu à 10:43Z). Branche `claude/chantier-u-ergonomie` créée depuis
  `origin/claude/cool-curie-c6snmd`, commit `4b34514` (base vérifiée par la coordination : `npm run verify`).
- Lus : `CLAUDE.md`, `docs/chantiers/README.md`, cette fiche, `docs/coordination/README.md`, l'audit, REP R-50 (choix)
  et R-51, revue du moment A et sa vérification de levée, carte d'entrée, ADR-K11 v4 §G de K.
- Reste à faire : U0 (ADR-U1, ton, glossaire, demandes), puis U1.

### 2026-10-05T10:56Z — U0 poussé (`abcb05f`) (heure corrigée, MC69-UA-19)

- Fait : étude **ADR-U1** (`docs/ergonomie/ADR-U1.md`, proposée, non appliquée) ; guide du ton (`TON.md`) ; glossaire
  (`GLOSSAIRE.md`) ; demandes **U-1 à U-10** (relecture de l'ADR et précisions d'accès `ui.*` à K ; clés réservées et
  encarts de « Mon travail » ; harnais e2e ; R5 ; R7 ; R6 ; R4 ; `plural()` ; Aide ; lecture « tous projets »).
- Vérifié : `npm run check` vert (255 fichiers d'essais, 2762 essais réussis, 36 ignorés ; contrôle des chevauchements :
  aucun) ; e2e non lancés pour cette étape documentaire seule.
- Choix réversibles (R-42) écrits dans l'ADR-U1 : préférences dans l'espace par compte (clé `local` en espace
  individuel), une ligne par portée, dernière écriture gagne pour les préférences personnelles, modèles fournis dans le
  code, surcouche des tableaux de bord par clé de méthode.
- Aucune méthode `ui.*`, aucune migration, aucune déclaration de capture : attente de la relecture (U-1).

### 2026-10-05T11:27Z — U1 gains rapides (R1 à R4, R6, R8 à R12) (`3019e60`, heure corrigée, MC69-UA-19)

- Fait (fichiers de U seulement) :
  - R1 : `components/overdue.tsx` (règle du noyau `computeCockpit`, aucune seconde règle) ; pastille « En retard » dans
    `ListView`, `KanbanView`, `TimelineView`, mot « en retard » dans `CalendarView` ; carte du projet
    (`ProjectsPage.tsx`) par `portfolio.overview` ;
  - R2 : `ItemEditor.tsx` : un bouton de statut avec saisie non enregistrée enregistre, relit les conditions, puis
    change le statut sans fermer la fiche ; libellé « Enregistrer la décision » inchangé ;
  - R3 : `MeetingView.tsx` : « Marquer la réunion comme tenue » après publication (transition ordinaire) ;
    `ItemEditor.tsx` : participants de la tenue affichés dans la fiche, champ « Participants » non écrit ; libellés de
    présence déplacés dans `components/attendance.ts` (source unique, réexportée par `meetings/common.ts`) ;
  - R4 : `NewProjectWizard.tsx` : méthode simple présélectionnée (constante locale en attendant U-7), champs de la fiche
    hors des paramètres avancés ;
  - R6 : `IndicatorsPanel.tsx` : tableau d'abord, règles repliées ;
  - R8 : `components/Menu.tsx`, utilisé par `ProjectPage.tsx` ;
  - R9 : `components/toast.tsx` : erreurs conservées, trois notifications passagères au plus, « Tout fermer »
    (interface `useToast` inchangée) ;
  - R10 : `components/text.ts` (`plural()` unique ; copie de `backup/common.tsx` retirée) ; pluriels accordés dans les
    fichiers de U ; « Méthode : … , version … » ; texte ≥ 12 px dans `styles.css` ; focus clair sur la barre ;
  - R11 : `CockpitView.tsx` « Commencez par » ; `ProjectPage.tsx` : `showTab('sheet' | 'history')` accepté ;
  - R12 : `WorkspaceLayout.tsx` : un clic sur la rubrique ouverte la ramène à son départ.
- Essais : `tests/unit-web/ux-gains-rapides.test.ts`, `tests/unit/ui-plural-unique.test.ts`,
  `tests/e2e/ux-gains-rapides.spec.ts` (nouveaux) ; attentes de pluriels mises à jour dans `cockpit.spec.ts` et
  `portfolio.spec.ts` (fichiers de U).
- Captures avant et après : `docs/ergonomie/2026-10-05-u1/` (Linux ; non vérifié sous Windows).
- Proposition de charte neutre (U2, document) : `docs/ergonomie/CHARTE.md`, à présenter au propriétaire par la
  coordination.
- Vérifié : `npm run verify` vert (typage, frontières, chevauchements : aucun ; 257 fichiers d'essais, 2769 essais
  réussis, 36 ignorés ; e2e : 98 réussis en 8,0 min). Un premier passage avait échoué sur `lint:boundaries` (import
  `projects` → `meetings`), corrigé par `components/attendance.ts`.
- Reste à faire : U5 (rubrique « Réunions » transversale, préparée), U2 (jetons après validation de la charte), U3
  après la relecture de l'ADR-U1 (U-1), U4, U6, T.

### 2026-10-05T12:36Z — LIV-20261005-1230-U reçu (moment C MC69)

- Assemblage fusionné à 12:28Z (`56f4eaa`, après `a5b43a0` de 12:25Z), message lu à 12:36Z (ordre précisé, MC71-UB-9) : U0 levée sous réserves (ADR-U1 recevable sous réserves, version 2 avant U3) ; U1 à corriger avant
  intégration (MC69-U-1, MC69-U-2) ; réponses REP-20261005-1230-U aux demandes U-1 à U-10 (statuts passés à
  « répondue »). Assemblage `a5b43a0` fusionné (`56f4eaa`) ; ligne « État » : les deux informations gardées.
- Corrections (fichiers de U) :
  - **MC69-U-1** : `WorkspaceLayout.tsx` ne recharge plus jamais la rubrique ; un nouveau clic sur la rubrique
    ouverte est seulement signalé (`NavigationApi.reselected`, ajout facultatif dans `navigation.tsx`) ; retour au
    catalogue du Studio demandé à la coordination (U-11). Essai : `ux-gains-rapides.spec.ts`, brouillon de méthode
    modifié puis clic sur « Méthodes » : saisie et mention « Modifications non enregistrées » gardées.
  - **MC69-U-2** : `components/permissions.ts` (`isAllowed`, `callIfAllowed`) lit le droit sans trace
    (`access.status`, `access.myPermissions`) **à chaque appel** ; `portfolio.overview` (`ProjectsPage.tsx`) et
    `meetings.get` (`ItemEditor.tsx`) ne sont appelés que si le droit est acquis. Essai :
    `tests/e2e/ux-droits-sans-trace.spec.ts` (espace d'équipe, compte limité à un projet : aucun refus de ces deux
    méthodes inscrit) ; **reproduit d'abord sur le code de `3019e60`** (refus `portfolio.overview` inscrit), puis vert
    avec la correction. Une première version de la correction (droit gardé en mémoire) laissait passer un refus au
    changement de compte : remplacée par la lecture à chaque appel. Refus `extensions.panels` observé (N) : U-12.
  - **MC69-U-3** : marque « En retard » avant le titre dans le calendrier et le planning ; essai avec un titre long
    (marque entièrement dans son conteneur), calendrier compris.
  - **MC69-U-4** (crochet du droit placé avant le retour anticipé de la fiche : un premier passage complet avait 24 e2e en échec, erreur React #310, corrigée avant ce commit) : compte sans droit d'enregistrer (« Valideur ») : le bouton de statut change le statut de la version
    enregistrée sans tenter d'enregistrer, et le dit ; raisons du noyau affichées pendant la saisie, précédées de
    « Selon la version enregistrée : ».
  - **MC69-U-7** : trois erreurs affichées au plus, « n erreurs plus anciennes, non affichées » ; composant
    `ToastList` (sans état) testé par rendu.
  - **MC69-U-8** : essai `ui-plural-unique.test.ts` sur tous les fichiers de U listés un par un, sans « (s) » hors
    exception motivée (`ExportDependenciesAction.tsx`, texte attendu par `portfolio-export-vsdx.spec.ts`, essai de la
    coordination) ; R10 complété dans `portfolio.css`, `risks.css`, `finance.css`, `history.css`, `backup.css`.
  - **MC69-U-9** : e2e : champ « Participants » de la fiche resté vide ; R12 avec saisie.
  - MC69-U-5 (exclusions du portefeuille) et MC69-U-6 (clés `sheet`, `history`) : par R (U-6) et la coordination (U-2).
  - UA-19 (heures) et UA-20 (demandes U-4, U-5) corrigés dans cette fiche.
- ADR-U1 **version 2** écrite (`docs/ergonomie/ADR-U1.md`, §0 : réserve par réserve, MC69-UA-1 à UA-18 ; UA-19 et
  UA-20 dans cette fiche) ; `GLOSSAIRE.md` v2 (« vue » partout, « encart », écarts par responsable), `TON.md` v2
  (version de méthode, trois badges R-26 distincts), `CHARTE.md` v2 (fonds des contrastes, entrées #e6e9ef) ; demande
  **U-13**. Aucune méthode `ui.*`, migration ni déclaration : relecture de la v2 attendue (U-13).
- Vérifié : `npm run verify` vert (chevauchements : aucun ; 257 fichiers d'essais, 2773 essais réussis, 36 ignorés ;
  e2e : 99 réussis, 1 ignoré, en 8,4 min ; précision MC71-UB-9). Non vérifié sous Windows.
- Reste à faire : U5 (rubrique « Réunions », préparée), U2 (jetons après validation de la charte), U3 après la
  relecture de l'ADR-U1 v2 (U-13), U4, U6, T.

### 2026-10-05T14:18Z — LIV-20261005-1430-U reçu (moment C MC71)

- Lu à 14:18Z : `b8bbc9e` **intégré** dans l'assemblage `d29d65f` (fusion `e108028`) ; parties A et B levées sous
  réserves ; ADR-U1 v2 recevable sous réserves ; réponses REP-20261005-1415-U à U-11, U-12, U-13 (statuts passés à
  « répondue ») ; **construction de U3 autorisée** aux conditions de la réponse. Assemblage fusionné par avance rapide jusqu'à `0c34137` (successeur de `d29d65f`, qui le contient ; précision MC72).
- Corrections (fichiers de U) :
  - **MC71-UA-1** : planning : colonne en flex, pastille `flex: none`, bouton avec l'ellipse ; essai : marque et `.ref`
    de l'élément en retard au titre long entièrement visibles dans la colonne ;
  - **MC71-UB-1** : `ux-droits-sans-trace.spec.ts` : compte « Carole » qui lit le projet et ses éléments sans
    `meetings.get` ; **rouge vérifié** sans la garde (refus `meetings.get` inscrit), vert avec ;
  - **MC71-UA-2** : calendrier : étiquettes contenues dans la case du jour (`grid-template-columns: minmax(0, 1fr)`) ;
    essai contre la case du jour ;
  - **MC71-UB-2** : essai « Valideur » (compte « Dana ») : statut changé, saisie gardée, aucun refus `items.update` ;
    **rouge vérifié** avec la mutation `saveFirst = dirty` ;
  - **MC71-UB-3, UB-4** : `permissionFor` à trois états (`yes`, `no`, `partial` « selon l'élément ») ; limite écrite
    dans `components/permissions.ts` ; dans la fiche, droit inconnu ou `partial` : comportement ordinaire
    (enregistrer d'abord), texte « selon l'élément » ; écran Projets : erreur de lecture des retards affichée ;
  - **MC71-UB-5** : règle de l'essai des pluriels resserrée (échantillons trouvés et ignorés vérifiés) ; quatre
    pluriels passés à `plural()` (`RisksTab`, `JournalPage` ×2, `ProjectsPage`) ; essai : aucun « > 1 ? 's' » ;
  - **MC71-UB-6** : `.ref` à 12 px au moins ;
  - **MC71-UB-8** : `tests/unit-web/ux-permissions.test.ts` (individuel, granted, always, partial, denied, absente,
    erreur) ;
  - **MC71-UB-9** : heures de la fusion et « 1 ignoré » précisés ci-dessus ;
  - **MC71-UA-3** : commentaire de `NavigationApi.reselected` (comparer à la valeur lue au montage) ;
  - même défaut que MC69-U-2, trouvé par l'essai : `history.list`, `proposals.list` et `phases.overview` appelés
    sans droit par mes écrans (`ProjectPage`, `CockpitView`, `ItemEditor`) : désormais par `callIfAllowed` ; essai :
    aucun de ces refus inscrit ;
  - **MC71-UC-14** : exemple de `TON.md` et textes de U-4 alignés sur la règle 6 (trois états distincts).
- **Garde de sortie** (MC71-UA-5, demandée à U) : `setLeaveGuard(fn)` dans `NavigationApi`, consultée par
  `openSection`, `navigate`, les entrées des projets et le nouveau clic ; **placée dans le lot U3** (étape b, menu),
  construit maintenant ; la coordination y branche ensuite le Studio.
- **Charte** : captures des options A et B sur quatre écrans (`docs/ergonomie/2026-10-05-charte/`), produites par
  `tests/e2e/ux-charte-captures.spec.ts` ; rien n'est appliqué à l'application.
- ADR-U1 **v3** (version courte) : MC71-UC-1 à UC-13 et limite de l'export (§8 bis).
- Vérifié : `npm run verify` vert (chevauchements : aucun ; 258 fichiers d'essais, 2779 essais réussis, 36 ignorés ;
  e2e : 100 réussis, 1 ignoré, en 6,1 min). Non vérifié sous Windows.
- Reste à faire : **U3** (autorisé : contrat `ui.*`, résolveur, gestionnaires, menu, « Mon travail », Aide, tableaux de
  bord, garde de sortie ; déclaration `replication` après accord de K), puis U5, U4, U6, T.

### 2026-10-05T15:10Z — U3 : personnalisation construite (menu, « Mon travail », tableaux de bord, Aide, Réunions)

- Fait (fichiers de U ; conditions de REP-20261005-1415-U) :
  - **contrat** `src/core/contracts/api/ui.ts` (huit méthodes, portée construite sur `METHOD_KEY_PATTERN`, MC71-UC-13) ;
    **documents et résolveur** `src/core/ui/` (`layout.ts`, `templates.ts` : « Essentiel » et « Complet »,
    `resolve.ts`, `dashboard.ts` : identifiants `view:<vue>#<rang>`, surcouche gardée, adaptée, signalée) ;
  - **module** `src/backend/modules/ui/` : migration `ui.0001_preferences` (quatre tables dont
    `ui_station_preferences`, MC71-UC-2 ; fait `installed_at`, aucune lecture de `projects`, MC71-UC-5), gestionnaires
    (garde de poste par `sync.node` pour un appel direct seulement, jamais au rejeu, MC71-UC-1, UC-3, fonction
    `writeTarget` essayée) ; **aucune déclaration `replication`** (accord écrit de K attendu, MC71-UC-4) : les
    préférences ne sont donc pas encore synchronisées entre postes ;
  - **menu rangé** (`shell/WorkspaceLayout.tsx`, `shell/menu/**`) : groupes du modèle, « Autres rubriques »,
    masquage par défaut des rubriques refusées (capacité témoin ; `partial` affichée ; « Membres et rôles » jamais
    masquée car elle porte « Choisir mon compte ») ; « Toutes les rubriques » (recherche, raison, « Ouvrir »,
    « Remettre dans mon menu ») et « Aide » toujours en bas ; « Personnaliser le menu » (modèles, groupes, retrait,
    écran d'arrivée, retour au modèle, publication d'un modèle d'équipe si le droit est acquis) ;
  - **garde de sortie** `NavigationApi.setLeaveGuard` (MC71-UA-5), consultée à chaque changement d'écran et au
    nouveau clic ; le Studio s'y branchera (coordination) ;
  - **« Mon travail »** (`features/my-work/`), écran d'arrivée : retards et décisions par `computeCockpit`, réunions de
    la semaine par `meetings.list`, propositions par `proposals.list`, par projet, droits lus une fois par projet sans
    trace ; « Nouveau projet », état vide « Aucun projet pour l'instant », panneaux d'espace des extensions ; encarts
    personnalisables ;
  - **entrée « Réunions »** (`features/meetings/AllMeetingsPage.tsx`, lot U5 avancé) : réunions de tous les projets
    actifs lisibles, périodes, recherche ; ouvre la réunion dans son projet ;
  - **tableau de bord personnalisable** (`CockpitView.tsx`) : surcouche par méthode, bandeau à la mise à jour de
    méthode, « Revenir à la méthode » ;
  - **Aide** (`features/help/`) : « Pour commencer » ; « État de vérification » **non affiché** tant que l'import du
    guide n'est pas permis par le contrôle des frontières (demande U-14).
- **Choix réversible de U (R-42)** : modèle par défaut **« Complet » partout** tant que le propriétaire n'a pas choisi
  (ADR-U1 §6.1) : toutes les rubriques restent dans le menu ; les e2e des autres chantiers ne changent pas.
- **Limites** (récrites à la relance MC73, MC73-UA-5, UA-6) : en espace d'équipe, tant que K n'a pas inscrit les
  précisions d'accès de `ui.*` au catalogue, les méthodes `ui.*` suivent la règle par défaut : permises par leur nom,
  par le groupe `default` ou par « toutes les capacités » (publication d'un modèle d'équipe comprise), jamais par une
  nature ; un compte sans l'une de ces permissions voit le modèle par défaut et ne peut pas enregistrer de disposition
  (aucun appel refusé n'est fait, la raison est dite) ; préférences **et modèles d'équipe** non synchronisés (pas de
  déclaration répliquée : un modèle publié n'est proposé que sur le poste qui l'a publié) ; mesure à 30 projets de
  « Mon travail » non faite ; Windows non vérifié.
- Essais : `tests/unit/ui-documents.test.ts`, `tests/integration/ui-preferences.test.ts`,
  `tests/unit-web/ux-cles-reservees.test.ts`, `tests/e2e/ux-personnalisation.spec.ts` (nouveaux) ;
  `ux-droits-sans-trace.spec.ts` (arrivée sur « Mon travail »).
- Captures : `docs/ergonomie/2026-10-05-u3/`.
- Vérifié : `npm run verify` vert (chevauchements : aucun ; 260 fichiers d'essais, 2800 essais réussis, 36 ignorés ;
  e2e : 101 réussis, 1 ignoré, en 6,4 min). Non vérifié sous Windows.
- Reste à faire : accord de K et déclaration de réplication ; précisions d'accès `ui.*` (K) ; Aide › État de
  vérification (U-14) ; questions au propriétaire (modèle par défaut, repli des panneaux) ; mesure à 30 projets ; U4,
  U5 (Portefeuille, Documents, Méthodes), U6, T.

### 2026-10-05T15:15Z — LIV-20261005-1530-U reçu (moment C MC72)

- Lu à 15:15Z : `aca002c` levée sous réserves, intégré dans `0a52027` ; charte présentée au propriétaire (Q-22, rien à
  appliquer avant sa réponse) ; transmissions U-4 et guide du ton faites. Assemblage `0a52027` fusionné.
- Corrections (fichiers de U) :
  - **MC72-U-1** : essai du planning : le bouton (référence et titre) doit tenir dans la colonne ;
  - **MC72-U-2** : `ui_meta` **propre au poste** (ADR-U1 §3.3, §4.1, §6.1, §10 ; commentaire de la migration) : aucun
    écart de concordance ; poste qui rejoint : fait absent, défaut d'un espace existant ;
  - **MC72-U-3** : projet à phases « Gamma » lu par Carole sans `phases.overview` ; **rouge vérifié** sans la garde ;
  - **MC72-U-4** : règle « enregistrer d'abord » et texte d'aide extraits (`saveBeforeTransition`,
    `dirtyTransitionHint`), essai `tests/unit-web/ux-fiche-statut.test.ts` (refus certain, `partial`, droit inconnu) ;
  - **MC72-U-5** : sans droit de lecture, les encarts « Propositions à valider », « Dernières modifications » et
    l'historique de la fiche le disent (« Votre compte ne lit pas … ») au lieu de « Aucune … » ;
  - **MC72-U-6** : longueur de la portée bornée (90) ; règle CSS sans effet retirée ; commentaire de la règle des
    pluriels aligné ;
  - **MC72-R-5** : « Sans objet » seul (libellé visible et raison sans redite) ; `portfolio.spec.ts` aligné ;
  - **MC72-R-6** : `components/text.ts` réexporte le pluriel du noyau (une seule règle) ;
  - champ **`PortfolioTotal.exclusion`** affiché hors du repli « Comment est-ce calculé ? » (dès que R le remplit).
- Écart trouvé par `npm run verify` après la fusion : `extensions-panels-droit.spec.ts` (N, nouveau) attend « Projets »
  à l'arrivée. **Arrivée par défaut provisoirement « Projets »** sans disposition enregistrée (`DEFAULT_LANDING`, choix
  réversible de U) ; « Mon travail » reste la première entrée et l'arrivée des modèles adoptés ; demande **U-15**.
- Vérifié : `npm run verify` vert (chevauchements : aucun ; 264 fichiers d'essais, 2807 essais réussis, 36 ignorés ;
  e2e : 102 réussis, 1 ignoré, en 6,4 min). Non vérifié sous Windows.

### 2026-10-05T16:55Z — relance MC73 poussée (`7c1a9ed`) ; LIV-20261005-1630-U reçu à 16:26Z (heure corrigée, MC74)

- Lu à 16:26Z : U3 (`176fcfc`, `fa2c769`) intégré dans `0ab185e`, levée sous réserves ; migration `ui.0001_preferences`
  figée (tout changement de schéma par `ui.0002`) ; réponses REP-20261005-1630-U (U-14 (a) faite par la coordination,
  `979e760` ; U-15 (a) livrée à N). Assemblage `0ab185e` fusionné. Entrée manquante relevée par la relecture : les
  corrections MC72 ont été poussées par `fa2c769` à 15:42Z (sans entrée à cette heure).
- Réserves :
  - **MC73-UA-1** : déclaration limitée `replication: { stationTables: ['ui_station_preferences', 'ui_meta'],
    uncapturedMethods: ['ui.*'] }` (`ui/index.ts`) ; essai : tables listées par `stationDataOf`, vidées par le retrait
    générique de `sync.join` sur une copie de l'espace, ligne de l'espace gardée (**rouge vérifié** sans la
    déclaration) ; contrat (`ui.ts`), ADR §3.3, §4, §6.1 alignés ;
  - **MC73-UA-2** : essais des quatre garde-fous (garde de l'appel direct, clé du compte à deux comptes, 64 Kio, ligne
    du poste prioritaire) ; chaque mutation M1, M4, M5, M6 **détectée** ;
  - **MC73-UB-1** : la garde n'est retirée que si l'écran change (`sameScreen`, `leaveDecision` dans
    `shell/menu/model.ts`) ; un écran retire sa garde à son démontage ; essai `tests/unit-web/ux-garde-sortie.test.ts` ;
  - **MC73-UB-2** : `ux-droits-sans-trace.spec.ts` : Bob et Carole ouvrent « Mon travail », « Réunions », « Toutes les
    rubriques » ; « Membres et rôles » visible ; refus témoin provoqué ; liste des refus **fermée** (`toEqual` du seul
    témoin).
- Mineurs : UA-3, UA-7, UA-8, UB-9 (ADR : essai du rejeu avec la déclaration ; « poste non inscrit, avec ou sans
  point » et cas du renvoi ; §4.2 « U3 sans déclaration répliquée jusqu'à l'accord de K » ; §10 recopié du contrat ;
  limite des clés de méthode de plus de 80 caractères, dite à l'écran au lieu d'une erreur) ; UA-4 (poste d'un autre
  compte : adoption d'un modèle fourni ou d'équipe écrite sur le poste, reprise de l'espace individuel non proposée,
  « Revenir au modèle » écrit le document par défaut sur le poste ; **sans essai automatique** : un poste inscrit
  au jeton d'un autre compte n'est pas exerçable en e2e, seul le serveur est essayé) ; UA-5, UA-6 (limites récrites dans l'entrée U3 ;
  complément sous U-1 pour K ; limite des modèles d'équipe dite dans « Personnaliser le menu » et l'Aide) ; UA-9
  (`ui.setStationPreferences` refusé en `VALIDATION` quand ce poste enregistre dans l'espace ; publication en espace
  individuel dite à l'écran) ; UA-10 (`ui_template` : « Modèle d'équipe » dans les genres du Journal, fichier attribué
  à U par la revue) ; UB-3, UB-4 (textes « projets que votre compte ne peut pas lire en entier », accord singulier ou
  pluriel, erreur séparée du refus) ; UB-5 (en-tête et badge de l'Aide) ; UB-6 (sélecteur `.cockpit-start` retiré) ;
  UB-7 (droits lus une fois pour l'espace, par projet seulement si besoin, `projectRightsReader` dans
  `components/permissions.ts`, ajout ; « Mon travail » relu seulement pour projets, éléments, liens, réunions,
  propositions, droits, espace, méthodes) ; UB-8 (repli « Encart d'un module ») ; UB-10 (ligne d'exclusion du
  portefeuille essayée dans `ux-gains-rapides.spec.ts`) ; UB-11 (premier écran = `DEFAULT_LANDING` ; arrivée
  personnelle non appliquée si la personne a déjà changé d'écran) ; P-2 (`FormField` relie l'aide ou l'erreur par
  `aria-describedby`, ajout compatible). UA-11 (renommages facultatifs) : non faits, homonymes sans lien.
- **U-14** : Aide › État de vérification affiche `docs/guide/etats.md` tel quel (import `?raw`, lecteur Markdown sans
  bibliothèque, listes numérotées ajoutées) ; essai `tests/unit-web/ux-aide-etats.test.ts` : chaque ligne des tableaux
  et chaque phrase du fichier, à l'identique (**rouge vérifié** avec une mention modifiée) ; capture
  `docs/ergonomie/2026-10-05-u3/captures/u3-07-aide-etat-verification.png`.
- **U-15** : `DEFAULT_LANDING` reste « Projets » : la correction de N n'est pas encore dans un assemblage ; bascule dans
  le lot qui suit son intégration.
- Limites : coût de « Mon travail » à 30 projets non mesuré dans l'application (réduction des appels faite ; mesure de
  la relecture : 152 appels avant) ; `access.myPermissions` rend tout le catalogue (lecture ciblée à demander à K si la
  mesure le justifie) ; Windows non vérifié.
- Vérifié : `npm run verify` vert (chevauchements : aucun ; 268 fichiers d'essais, 2841 essais réussis, 36 ignorés ;
  e2e : 102 réussis, 1 ignoré, en 6,2 min). Non vérifié sous Windows.

### 2026-10-05T17:38Z — LIV-20261005-1740-U reçu (moment C MC74) : bascule de l'arrivée sur « Mon travail »

- Lu à 17:25Z : `7c1a9ed` levé sans réserve, intégré dans `f82e8ab` ; assemblage `f82e8ab` fusionné.
- **U-15** : correction de N (`10dd4d6`) intégrée → `DEFAULT_LANDING` = « Mon travail » (R-50 Q2) ;
  `ux-personnalisation.spec.ts` et `ux-droits-sans-trace.spec.ts` attendent « Mon travail » à l'arrivée ; captures
  `u3-01`, `u3-05` et `u3-07` reprises (précision MC75-UA-2).
- **MC74-UC-2** : règle « même écran » (même entrée du cadre, même rubrique ou même projet) écrite au commentaire de
  `setLeaveGuard` (`shell/navigation.tsx`). UC-1 : rien à faire (e2e de la coordination avec le Studio). UC-3 : noté
  pour plus tard (source unique des documents d'un modèle dans `src/core/ui/`).
- **MC74-G-1** : glossaire : « bibliothèque » jamais pour un pack, admis pour la collection des packs (proposition).
- **R-52** : estimations en heures ou en cycles. Bibliothèques : le lecteur Markdown de l'Aide (`features/help/markdown.tsx`,
  U-14) est écrit sans bibliothèque ; une bibliothèque éprouvée existe (par exemple `marked`, licence MIT, hors ligne),
  non reprise : aucune adoption avant la réponse du propriétaire à Q-23 ; le lecteur actuel ne couvre que le sous-ensemble
  du guide (titres, paragraphes, listes, tableaux, gras, code, liens en texte) et n'interprète aucun HTML. À revoir
  avec l'inventaire de Q-23.
- Vérifié : `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 268 fichiers d'essais, 2844 essais
  réussis, 36 ignorés ; e2e : 102 réussis, 1 ignoré, en 6,7 min). Non vérifié sous Windows.

### 2026-10-05T18:25Z — LIV-20261005-1810-U reçu (moment C MC75)

- Lu à 18:10Z : `c09d144` levé sous réserves, intégré dans `aa52a57` ; assemblage fusionné.
- **MC75-UA-1** : `ux-personnalisation.spec.ts` choisit « Projets » comme arrivée (autre que le défaut), l'attend après
  relance (titre et carte du projet), puis ouvre « Mon travail » (encart des retards) avant la suite ; en-tête de
  l'essai mis d'accord. Mutation « arrivée personnelle jamais appliquée » (`WorkspaceLayout.tsx`) **détectée**.
- **MC75-UA-2** : précision ajoutée à l'entrée MC74 ; pointeur écarté avant la capture `u3-01` ; captures `u3-01` et
  `u3-05` reprises (les autres inchangées ; précision MC76-UB-3).
- **MC75-UA-4** : glossaire : « bibliothèque générique » (modèles de documents) distinguée de la bibliothèque des packs
  (proposition). UA-3, L-2 : aucune action.
- Vérifié : `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 268 fichiers d'essais, 2844 essais
  réussis, 36 ignorés ; e2e : 102 réussis, 1 ignoré, en 7,6 min). Non vérifié sous Windows.
- Contrôle des chevauchements après la poussée de `1bc53bc` : `node scripts/controle/check-overlaps.mjs --chantier U` à
  18:26Z, sortie 0 : 0 bloquant nouveau, 0 bloquant connu, 0 « à examiner », 24 informations (fichiers attribués à U
  sous des responsabilités de la coordination, connus) ; « aucun chevauchement trouvé ». Premier passage incomplet
  (dépôt superficiel, branches non récupérées) : relancé après `git fetch --all --unshallow`.

### 2026-10-06T08:06Z — LIV-20261006-0735-U reçu (échec intermittent de `ux-droits-sans-trace`)

- Lu à 07:34Z ; assemblage `2a51662c` fusionné.
- **Piste du relecteur confirmée** : essai `tests/unit-web/ux-changement-compte.test.ts` (noyau simulé, changement de
  compte après la lecture des droits) : sur le code d'avant, 6 refus inscrits sous le nouveau compte dans « Mon
  travail », 2 dans « Réunions ».
- **Correction** (`components/permissions.ts`, ajouts compatibles : `readProjectRights`, `loadGenerations`,
  `SupersededLoadError` ; `my-work/data.ts`, `MyWorkPage.tsx`, `AllMeetingsPage.tsx`) : un seul chargement actif par
  écran ; la relecture qui suit la notification du changement de compte, ou le départ de l'écran, arrête le chargement
  lancé sous l'ancien compte avant chacun de ses appels (contrôle local, sans aller-retour). Mutations (contrôle retiré
  dans « Mon travail », puis dans « Réunions ») **détectées**.
- Essayés et écartés, sur mesure : contrôle du compte par `access.status` avant chaque appel (ancien parcours :
  9 échecs sur 10 en séquentiel, 14 sur 20 en parallèle : le chargement s'allonge) ; reprise automatique du chargement
  (elle faisait revivre un chargement d'écran quitté).
- **Essai e2e déterministe** : préparation sur l'Aide (aucune lecture), jamais pendant un chargement de « Mon
  travail » ; un refus inattendu est affiché avec sa méthode, son compte et son projet. 20 répétitions : 20 réussies.
- **Limite** : un appel déjà parti quand le compte change s'exécute sous le nouveau compte. Ancien parcours, 20
  répétitions : 2 échecs avant, 1 après (un `proposals.list` déjà parti). Demande **U-16** (garde dans le noyau).
- MC76 (mineurs repris avec ce lot) : UB-1 glossaire (« bibliothèque générique » couvre aussi les modèles fournis) ;
  UB-2 sans objet (N a corrigé ses textes) ; UB-3 précision sur les captures.
- Vérifié : `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 270 fichiers d'essais, 2859 essais
  réussis, 36 ignorés ; e2e : 102 réussis, 1 ignoré, en 6,2 min). Non vérifié sous Windows.
- Contrôle des chevauchements après la poussée de `8a2643cb` : `node scripts/controle/check-overlaps.mjs --chantier U` à
  08:06Z, sortie 0 : 0 bloquant nouveau, 0 bloquant connu, 0 « à examiner », 24 informations connues ; « aucun
  chevauchement trouvé ».

### 2026-10-06T08:54Z — LIV-20261006-0845-U reçu (moment C MC84, réponse à U-16)

- Lu à 08:40Z : `8a2643c`, `52bc841` levés sans réserve, intégrés (`71b34af`) ; assemblage `85f1b4ee` fusionné. U-16
  mise à jour (réponse REP-20261006-0845-U : (c), (a) proposée à K, (b) refusée).
- Mineurs MC84 repris avec ce lot :
  - **U-1** : essai `tests/unit-web/ux-sortie-ecran.test.ts` : écrans réellement rendus, effets joués puis nettoyés
    pendant le chargement ; aucune lecture de projet après le départ. Mutations « pas de nettoyage au démontage »
    (« Mon travail », puis « Réunions ») **détectées**. `SupersededLoadError` jamais affichée : la raison est écrite
    au-dessus de la classe (nouvelle génération de `useQuery`, ou écran démonté ; un seul écran par chargeur) ;
  - **U-2** : « Réunions » : droits du projet relus dans le `try` (le projet compte « en échec ») ; essai ajouté,
    mutation détectée ;
  - **U-3** : limite exacte dans l'en-tête de `components/permissions.ts` (fenêtre de la demande de changement de compte
    à la réception de sa notification ; vaut aussi pour `permissionFor` et `callIfAllowed`) ; texte de U-16 corrigé ;
  - **U-4** : diagnostic de l'e2e : Beta et le compte propriétaire nommés ;
  - **U-5** : noté (au prochain échec observé, compte et projet du refus cités ici) ; aucun échec observé depuis ;
  - **U-6** : précision : l'essai sur le code d'avant compte 6 refus dans la version de l'essai poussée à `8a2643cb`,
    8 dans celle du relecteur ;
  - **U-7** : `projectRightsReader` retiré de `components/permissions.ts` (aucun appelant ; ajout de U, suggestion
    de la relecture).
- Vérifié : `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 272 fichiers d'essais, 2870 essais
  réussis, 36 ignorés ; e2e : 102 réussis, 1 ignoré, en 6,6 min). Non vérifié sous Windows.
- Contrôle des chevauchements après la poussée de `34f12c29` : `node scripts/controle/check-overlaps.mjs --chantier U` à
  08:54Z, sortie 0 : 0 bloquant nouveau, 0 bloquant connu, 0 « à examiner », 24 informations connues ; « aucun
  chevauchement trouvé ».

### 2026-10-06T15:12Z — LIV-20261006-1450-U reçu : charte appliquée (Q-22), icônes, U-11 et ses mineurs

- Lu à 14:50Z ; assemblage `bedb968` fusionné ; `npm install` (`lucide-react` 1.52.0, pré-câblage de la coordination ;
  `package.json` et `package-lock.json` non modifiés).
- **Charte appliquée** (carte blanche, Q-22 ; choix réversible R-42) : barre latérale sombre de l'option A, bleu sobre de
  l'option B (#2b5797) ; jetons nommés dans `styles.css` (barre latérale sans couleur écrite en dur, espacements) ;
  contrastes calculés, tous au-dessus des seuils (`CHARTE.md` §2, version 3, statut « appliquée, présentée au
  propriétaire ») ; police du système ; « Project OS » reste le nom affiché.
- **Icônes** (Q-22, `lucide-react`) : un seul fichier, `src/renderer/components/icons.tsx` (import par noms) ; une icône
  par entrée principale du menu, aucune sur les projets ; icônes d'état dans les états vides, le bandeau d'erreur et les
  notifications (ajouts dans `components/ui.tsx` et `components/toast.tsx`, exports inchangés) ; `aria-hidden`, couleur
  du texte, un trait, deux tailles (`CHARTE.md` §6). Essais `tests/unit-web/ux-icones.test.ts` (une icône déclarée par
  rubrique ; attributs) et `tests/e2e/ux-charte-captures.spec.ts` (une icône `aria-hidden` par entrée principale, aucune
  sur les sous-entrées ; échoue sur le code d'avant).
- **Captures** avant et après (mêmes écrans que la proposition, plus le menu) : `docs/ergonomie/2026-10-06-charte-appliquee/`.
- **U-11** : statut « traitée » (fait par la coordination, `57c4523`). **U11-1** : « Changer d'espace » consulte la
  garde (même confirmation) ; **MC74-UC-1** : la navigation gardée du cadre est une fonction sans React
  (`guardedNavigator`, `shell/menu/model.ts`) employée telle quelle par `WorkspaceLayout` ; essais
  `ux-garde-sortie.test.ts` (branche « même écran » depuis un écran de projet, « Changer d'espace », nouveau clic) ;
  mutations (garde retirée sans condition, « Changer d'espace » non gardé) **détectées**. **U11-3** :
  `ux-gains-rapides.spec.ts` rend le dialogue explicite (refus : saisie gardée, au nouveau clic et à « Changer
  d'espace » ; accord : retour au catalogue) ; mutation « Changer d'espace » non gardé **détectée** par l'e2e.
- **Frontière avec K** : serveur, cœur et contrat des réunions à K (mission 4, CH-49) ; `meetings.listAcross` à
  demander à K ; déclaration de `ui/index.ts` transmise par la coordination après L0.
- Registre : `ERGO.socle-visuel` est encore « prévu » (fichier de la coordination) : à passer à « intégré » à
  l'intégration de ce lot.
- Limites : rendu des icônes et de la police non vérifié sous Windows ; les 14 couleurs en dur des feuilles des modules
  (autres chantiers) ne suivent pas encore les jetons.
- Vérifié : `npm install` puis `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 276 fichiers
  d'essais, 2926 essais réussis, 36 ignorés ; e2e : 103 réussis, 1 ignoré, en 6,8 min). Non vérifié sous Windows.
- Contrôle des chevauchements après la poussée de `33e34fce` : `node scripts/controle/check-overlaps.mjs --chantier U` à
  15:12Z, sortie 0 : 0 bloquant nouveau, 0 bloquant connu, 0 « à examiner », 24 informations connues ; « aucun
  chevauchement trouvé ».

### 2026-10-06T16:43Z — LIV-20261006-1610-U reçu (moment C MC86) : réserves et mineurs de la charte

- Lu à 16:09Z : charte et icônes levées sous réserves, intégrées (`4c6488e`) ; assemblage fusionné ; `npm install`.
- **MC86-U-1** : `leaveWorkspace` consulte la garde sans la retirer ; le cadre la retire seulement après une fermeture
  réussie. Essai « fermeture refusée → garde gardée » (`ux-garde-sortie.test.ts`) ; l'ancien comportement le fait
  échouer (vérifié).
- **MC86-U-2** : `#fff` de la barre remplacé par le jeton `--sidebar-active-text` ; doublon `.nav-sub.active` retiré.
- **MC86-U-3** : deux libellés de `CHARTE.md` §2 corrigés.
- **MC86-U-4** : essai des attributs des icônes (`focusable="false"` ; ni `aria-label`, ni `role`, ni `title`) ; essai
  `tests/unit/ui-charte-contrastes.test.ts` : 24 couples recalculés depuis les jetons de `styles.css` (un bleu principal
  éclairci sous le seuil le fait échouer, vérifié). Vitest rend un `.css` vide même en `?raw` : l'essai lit le fichier
  sur le disque (`tests/unit`).
- **MC86-U-5** : l'essai des captures pose le nom fictif « Personne de démonstration » (« Modifier mon nom ») avant
  toute modification ; captures « après » refaites.
- **MC86-U-7** : `ux-icones.test.ts` exige une icône déclarée pour les entrées du cadre et accepte le repli neutre pour
  une rubrique d'un autre module, signalé par un avertissement.
- **MC86-COORD-1** : barre latérale 256 px (au lieu de 240), marges resserrées, barre de défilement fine, entrées
  principales en 0,9 rem (12,6 px), écart icône-libellé 6 px : les libellés courants tiennent sur une ligne et
  « Extensions » reste à l'écran à 1280 × 800 ; l'essai des captures vérifie une ligne par libellé (il échouait à 264 et
  288 px en 14 px avec la police de substitution). Une barre de 280 px faisait échouer `extensions-applied.spec.ts` (N :
  ligne de tableau plus entièrement visible) : largeur ramenée à 256 px, essai de N vert. Captures « après » refaites.
- **Portées du module `ui` et accord de K** : consignés dans l'ADR-U1 §4. La déclaration `tableScopes` se fera dans le
  même cycle que le lot L1 de K (rien de déclaré dans ce lot).
- Vérifié : `npm install` puis `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 282 fichiers
  d'essais, 2949 essais réussis, 36 ignorés ; e2e : 103 réussis, 1 ignoré, en 6,9 min). Non vérifié sous Windows.
- Contrôle des chevauchements après la poussée de `d9a8ae42` : `node scripts/controle/check-overlaps.mjs --chantier U` à
  16:43Z, sortie 1 : **1 bloquant nouveau** (`HORS_ATTRIBUTION` : `tests/unit/ux-charte-contrastes.test.ts` hors des
  fichiers attribués, motif `tests/unit/ui-*.test.ts`). Corrigé : essai renommé `tests/unit/ui-charte-contrastes.test.ts`.
- Contrôle des chevauchements après la poussée du renommage (`34b1e260`) à 16:56Z : sortie 1, même bloquant
  `HORS_ATTRIBUTION` sur `tests/unit/ux-charte-contrastes.test.ts`. Cause : le contrôle relit les changements commit par
  commit (`commitChanges`, `scripts/controle/check-overlaps.mjs`), chemins supprimés compris ; le fichier ajouté par
  `d9a8ae42` puis renommé reste compté tant que ces commits ne sont pas intégrés. La différence nette avec l'assemblage
  (`git diff --name-only <base commune> HEAD`) ne le contient plus ; aucun autre fichier hors attribution. Rien d'autre
  à corriger côté U ; signalé à la coordination (outil de contrôle, fichier de la coordination).

### 2026-10-06T18:05Z — LIV-20261006-1800-U reçu (moment C MC88)

- Lu à 17:50Z : `0bd60f7` levé sous réserves, intégré (`8146830`) ; assemblage fusionné ; `npm install`. Constat sur
  l'outil (MC88-U-6) traité par la coordination (`CHEMIN_TRANSITOIRE` en information).
- **MC88-U-2** : « Changer d'espace » passe par une fonction pure, `closeWorkspaceGuarded` (`shell/menu/model.ts`) :
  garde consultée, puis fermeture, puis garde retirée ; essais des trois issues (fermeture réussie : garde retirée ;
  fermeture refusée : garde gardée, erreur rendue ; garde qui refuse : rien n'est fermé). Mutation « garde retirée avant
  la fermeture » **détectée**.
- **MC88-U-1, U-5** : l'essai des contrastes vérifie `--sidebar-accent` (texte « Nouveau ») au seuil du texte sur les
  trois fonds de la barre, et les quatre couleurs d'état sur blanc.
- **MC88-U-3** : « Nouveau » passe sous le libellé (le libellé garde sa ligne) ; l'essai des captures relance avec une
  disposition où seules les entrées du cadre sont connues et vérifie une ligne par libellé marqué « Nouveau » ; sans la
  règle, il échoue (vérifié).
- **MC88-U-4** : `overflow-wrap: anywhere` sur les libellés du menu (aucun défilement en largeur).
- **MC88-U-8** : fenêtre des essais 1280 × 840 (zone affichée 1280 × 813), corrigé dans le README des captures ; les
  entrées précédentes du journal disent « 1280 × 800 » à tort.
- Vérifié : `npm install` puis `npm run verify` vert sur l'assemblage fusionné (chevauchements : aucun ; 285 fichiers
  d'essais, 2966 essais réussis, 36 ignorés ; e2e : 104 réussis, 1 ignoré, en 7,2 min). Non vérifié sous Windows.
- Contrôle des chevauchements après la poussée de `e9a89014` : `node scripts/controle/check-overlaps.mjs --chantier U` à
  18:05Z, sortie 0 : 0 bloquant nouveau, 0 bloquant connu, 0 « à examiner », 24 informations connues ; « aucun
  chevauchement trouvé ».

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à D3-CARTE-TERMINEE** (réécrite selon D-66, D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/D3-CARTE-TERMINEE.md` : `src/renderer/features/projects/views/KanbanView.tsx` et `src/renderer/features/projects/ItemEditor.tsx` (câblage de la case, du compteur et du filtre ; section « Terminé » du panneau latéral). Passage limité à ce que la fiche D3 écrit (« uniquement … ») ; aucune session ne tourne pour U.

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à F2-DEPOT-DOSSIER** (D-63, F1A intégrée) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/F2-DEPOT-DOSSIER.md` : `src/renderer/features/registry.ts` (une ligne), `src/core/ui/templates.ts` (une entrée de rubrique sous « Plus »), `src/renderer/shell/Welcome.tsx` (champ « Votre nom » en lecture seule dès la confirmation), `src/renderer/features/projects/history-text.ts` et `src/renderer/features/history/JournalPage.tsx` (une entrée de genre chacun). Passage limité à ce que la fiche F2 écrit (« uniquement … ») ; aucune session ne tourne pour U-ergonomie.

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à K-LIBRE-COLONNES** (D-63, D3 intégrée) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/K-LIBRE-COLONNES.md` : `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/help/functions-help.tsx` (phrases du sujet Kanban seulement), `tests/e2e/kanban-scroll.spec.ts`, `tests/e2e/resilience.spec.ts` (assertions adaptées). Passage limité à ce que la fiche K-LIBRE écrit (« uniquement … ») ; aucune session ne tourne pour U-ergonomie.

2026-10-29 — **Annonce d'ORCH (P-6) : passages accordés à A5-CORBEILLE-SUITE** (D-63) pour `ProjectsPage.tsx`, `ProjectPage.tsx`, `ProjectSheet.tsx`, `ItemEditor.tsx`, `components/restore-item.tsx` (suppression d'un projet et bouton « Restaurer » dans la fiche d'un élément supprimé), « uniquement » ce que la fiche A5 écrit ; aucune session ne tourne pour U.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL1-TABLEAU-LIBRE-DATES** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL1-TABLEAU-LIBRE-DATES.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour U-ergonomie.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à F3-RELAIS-PROJET** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/F3-RELAIS-PROJET.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour U-ergonomie.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à A5B-RESTAURER-FICHE** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/A5B-RESTAURER-FICHE.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour U-ergonomie.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL1B-RAPPELS-KANBAN** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL1B-RAPPELS-KANBAN.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour U-ergonomie.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL2-MENUS-TABLEAU-COLONNE** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL2-MENUS-TABLEAU-COLONNE.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour U-ergonomie.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL3-FILTRES-COMPLETS** (D-63) pour `KanbanView.tsx`, `ListView.tsx`, `CalendarView.tsx`, `TimelineView.tsx`, `projectNavAdapter.ts` et les fichiers `kanban-filter*`/`KanbanFilterBar.tsx` (zone des vues du projet), « uniquement » ce que `docs/chantiers/TL3-FILTRES-COMPLETS.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour U-ergonomie.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à T4-ARCHIVER** (D-63, lot T4a : cartes ; le lot T4b suivra séparément) pour les fichiers des vues du projet, `ItemEditor.tsx` et `KanbanView.tsx`, « uniquement » ce que `docs/chantiers/T4-ARCHIVER.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour U-ergonomie.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour les fichiers de cette zone listés dans « Fichiers attribués » de la fiche (module `projectfile`, partage, `projects.ts` et `phases.ts` pour l'appel du garde seulement, réglages du poste, contrats `projectfile`) ; écrans du partage et montage du bandeau dans `WorkspaceLayout.tsx`, « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour U-ergonomie.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3B-EXPORT-CHOIX** (D-63, suite de TL3 ; D-87 (6) du propriétaire : l'export de la Liste laisse la personne choisir entre tout exporter et seulement ce qui est affiché) pour `ListView.tsx` (le choix à l'export seulement), « uniquement » ce que `docs/chantiers/TL3B-EXPORT-CHOIX.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour U-ergonomie.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, suite de F1A, F2 et F3 ; D-87 (4), D-88 et D-94 du propriétaire : les fichiers du projet sont signés) pour `src/renderer/features/projects/history-text.ts`, `src/renderer/features/history/JournalPage.tsx` (libellés neufs seulement) et `docs/ergonomie/GLOSSAIRE.md` (une section « proposé »), « uniquement » ce que `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit dans « Fichiers attribués » (ajouts en fin de liste) ; aucune session ne tourne pour U-ergonomie.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3C-EXPORT-VUES** (D-63, suite de TL3B ; D-94 (4) du propriétaire : le choix à l'export vaut dans les quatre vues) pour `ListView.tsx`, `KanbanView.tsx`, `CalendarView.tsx`, `TimelineView.tsx` (publication des lignes affichées et choix à l'export seulement), « uniquement » ce que `docs/chantiers/TL3C-EXPORT-VUES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour U-ergonomie.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES** (D-63, D-100 ; lot T5a : copier une carte, choisir plusieurs cartes et agir ; le lot T5b suivra séparément) pour `ItemEditor.tsx`, `KanbanView.tsx` et les fichiers de vues du Kanban listés par la fiche (section « Réutiliser cette carte », mode « Choisir des cartes »), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour U-ergonomie.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES, lot T5b** (D-63, D-100 ; collage de plusieurs lignes, modèles de carte, migration `boards.0008_card_templates`) pour `ItemEditor.tsx`, `KanbanView.tsx` et les fichiers de vues du Kanban listés par la fiche (ajout rapide : collage ; modèles de carte), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » pour T5b ; aucune session ne tourne pour U-ergonomie.

## Compte rendu

(à compléter par le chantier)

### 2026-10-12 — Livraison de coordination : corrections de l’audit

Les seules implémentations et chemins énumérés dans les fiches CORR-DATA, CORR-IDENTITE et CORR-AUDIO sont transférés à ces responsables. Les motifs ci-dessus ont été retirés ou précisés pour empêcher une édition concurrente ; les anciens comptes rendus sont historiques. Le reste des fonctions de ce chantier est inchangé. Aucun autre agent actif ne travaille sur les mêmes chemins.


### 2026-10-12 — Annonce COORD, correction des constats de l’audit

La coordination reprend de façon bornée les adaptations dans ses fichiers partagés et les fichiers suivants de ce chantier ; aucun travail concurrent actif sur ces chemins après revue des branches. Les responsabilités générales ne sont pas transférées.

- `src/renderer/styles.css`
- `tests/unit/ui-charte-contrastes.test.ts`
- `src/renderer/features/projects/ProposalsTab.tsx`


2026-10-12 — QA-004 : tests historiques nommés dans CORR-QA.md transférés au lot QA. Corrections des seules fixtures/préconditions et attentes selon plateforme ; assertions de sécurité conservées. Helpers communs sous contrôle COORD. Aucun fichier produit transféré.

2026-10-12 — COORD adapte `src/renderer/features/meetings/AllMeetingsPage.tsx` : transmettre project.copy à la lecture des droits, même protection des copies que Mon travail livré par IDENTITE.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T6-COLONNES, lot T6a** (D-63, D-100 ; replier, insérer, déplacer et glisser les colonnes, aucune migration) pour `KanbanView.tsx`, `KanbanColumnHeader.tsx` et les fichiers de vues du Kanban, « uniquement » ce que `docs/chantiers/T6-COLONNES.md` écrit dans « Fichiers attribués » pour le lot T6a ; aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER (lot T7c), T8-VUES (lots T8a à T8c) et T9-PROJETS-FAVORIS-COPIE (lot T9a)** (D-63, D-109) pour `KanbanView.tsx`, `ItemEditor.tsx`, `KanbanCardBadges.tsx`, `CalendarView.tsx`, `TimelineView.tsx`, `ListView.tsx`, la page des projets, `src/renderer/styles.css` et `src/renderer/shell/WorkspaceLayout.tsx`, « uniquement » ce que les fiches `docs/chantiers/T7-LISTES-A-COCHER.md`, `T8-VUES.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent dans « Fichiers attribués » pour ces lots. Ordre pour les fichiers communs : T6 (lots T6b et T6c) d'abord, puis T7c, T8 et T9a dans l'ordre de leur intégration ; le guide 04 est écrit en dernier par chaque lot, après l'intégration de T6. Les lots T7a, T7b, T9b, T9c, T10, T11 et T12 ne sont PAS accordés par cette annonce. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T10-RECHERCHE-GLOBALE, lots T10a et T10b** (D-63, D-111 ; recherche globale dans les projets, cartes, réunions, commentaires, notes) pour `src/renderer/shell/WorkspaceLayout.tsx`, `src/renderer/features/registry.ts`, `src/renderer/styles.css` et `src/renderer/components/**` (bouton « Rechercher », fenêtre de recherche), « uniquement » ce que `docs/chantiers/T10-RECHERCHE-GLOBALE.md` écrit dans « Fichiers attribués » pour ces lots. T6 est close (D-110). Le lot T10c (cases) n'est PAS accordé : il attend T7a. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à CORR-UI-PORTEE** (D-114) pour `src/backend/modules/ui/index.ts` (uniquement la déclaration `tableScopes` de `ui_preferences`), et **à T7-LISTES-A-COCHER, lots T7a et T7b** (D-115) pour `ItemEditor.tsx` (panneau des listes à cocher), `KanbanCardBadges.tsx` (repères « Cases 2/5 » et « 1 case en retard ») et les fichiers de vues que la fiche liste pour ces lots, « uniquement » ce que les fiches écrivent. Aucune session ne tourne pour U.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à CORR-COURSE-COMPTE** (D-116) pour `src/renderer/components/permissions.ts` et les écrans qui lisent un droit puis appellent (remplacement de l'appel par l'aide commune, compte épinglé), « uniquement » ce que `docs/chantiers/CORR-COURSE-COMPTE.md` écrit ; les fichiers que T7a+T7b modifie sont exclus.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lot T11a** (D-119) pour `KanbanView.tsx`, `ItemEditor.tsx` (boutons de carte), le menu du tableau et les fichiers de vues que la fiche liste, et à **T10-RECHERCHE-GLOBALE, lot T10c** pour la fenêtre de recherche, « uniquement » ce que les fiches écrivent. Aucune session ne tourne pour U.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à AIDE-T6-T10** (D-120) pour `docs/ergonomie/GLOSSAIRE.md` (lignes neuves seulement) et `src/renderer/features/help/functions-help.tsx` (sujet Kanban et au plus deux sujets neufs), « uniquement » ce que `docs/chantiers/AIDE-T6-T10.md` écrit.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1 (lots T11b, T11c)** et **T9-PROJETS-FAVORIS-COPIE (lot T9b)** (D-123) pour `KanbanView.tsx`, `ItemEditor.tsx`, le menu du tableau, la page des projets et les fichiers de vues que les fiches listent pour ces lots, « uniquement » ce qu'elles écrivent. Aucune session ne tourne pour U.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12 (lots T12a, T12b), T9c et à l'étape des rappels des cases de T7** (D-127) pour `KanbanView.tsx`, le menu du tableau, la fenêtre Automatisations, `ReminderCenter.tsx` et les fichiers de vues que les fiches listent, « uniquement » ce qu'elles écrivent ; ajouts seulement. Aucune session ne tourne pour U.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2, lot T12c** (D-131 ; commandes sur échéance, migration `rules.0003_due_markers`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md` et les fichiers d'écran que la fiche liste pour ce lot, « uniquement » ce que `docs/chantiers/T12-AUTOMATISATION-2.md` écrit ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à F3D-RETOUR-LECTURE-SEULE** (D-137 ; copie rendue en lecture seule, D-132 (4), D-136) pour `src/renderer/features/projects/ProjectPage.tsx` (test de `:286`), `src/renderer/features/projects/views/KanbanView.tsx` (ligne `readOnly`), et les écrans qui grisent un geste d'écriture d'après le statut (remplacement du test par l'aide unique `src/core/domain/project-writable.ts`), « uniquement » ce que la fiche écrit.

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à SM-05-STUDIO-JOURNAL-TECHNIQUE** (D-144) pour `src/renderer/features/help/HelpPage.tsx` (uniquement le bouton « Exporter le journal technique »).

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-c** (D-150 ; jours de chaque personne) pour `src/renderer/shell/navigation.tsx` (entrée « Mes jours de travail ») et, si nécessaire, `src/renderer/features/help/functions-help.tsx` (une phrase).

2026-11-05 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-e** (D-162) pour `src/renderer/shell/board-reminder.ts` (uniquement le compte des jours en jours de travail).

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-g** (D-170) pour `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` et `tests/e2e/finance.spec.ts` (assertions rendues fausses seulement) (« uniquement » ce que le bloc « CAL-g » de la fiche CAL écrit).
