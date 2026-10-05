# Chantier U — Ergonomie : interface simple, rangée et personnalisable (R-50, R-51)

- **Branche** : `claude/chantier-u-ergonomie` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : transversal (ergonomie de tous les écrans ; aucune fonction métier nouvelle)
- **Écrans prioritaires** (R-50 Q8) : réunions, portefeuille, documents (avec L), méthodes (Studio) ; décisions R-50,
  R-51 (et R-26, R-31, R-16 pour ce qui ne doit jamais être masqué)
- **État** : prévu (moment A du 2026-10-05)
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

## Principes (décidés)

- **Rien n'est supprimé, tout est rangé.** Une fonction déplacée reste accessible (recherche, « Toutes les rubriques »).
- **Deux modèles d'interface fournis**, « Essentiel » et « Complet » (R-50 Q1). Chacun personnalise ensuite pour soi :
  menu, écran « Mon travail », tableaux de bord des projets (R-50 Q3, R-51).
- La disposition d'une personne **la suit d'un poste à l'autre** par le serveur d'équipe (R-51). En espace individuel,
  elle reste dans l'espace et dans ses sauvegardes.
- Un responsable peut **proposer** un modèle d'équipe, jamais l'imposer (R-51).
- Les rubriques qu'une personne n'a pas le droit d'utiliser sont **masquées par défaut**, toujours accessibles dans
  « Toutes les rubriques » avec le refus expliqué. Masquer n'est pas une protection : les droits restent contrôlés par
  le noyau (R-51).
- **Jamais masqués** :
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
   - stockage des préférences : par espace et par compte, dans l'espace, pour qu'elles suivent la personne (R-51) ;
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
2. **Contrat seul `ui.*`**, poussé tôt, dans les fichiers de U : méthodes de lecture et d'écriture des préférences du
   compte courant et des modèles. Signatures seulement, tant que l'ADR-U1 n'est pas relue.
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
- **R6** : règles du portefeuille repliées à l'écran ; leur reformulation est à R.
- **R8** : menu « ▾ » (Échap, clic ailleurs).
- **R9** : notifications d'erreur conservées.
- **R10** : pluriels, mot doublé, tailles, focus, dans les fichiers de U seulement (`plural()` dans `components/`).
- **R11** : tableau de bord vide guidé.
- **R12** : retour au catalogue des méthodes.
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
  visibles.
- **Aide › État de vérification** (R-50 Q4). Le contenu vient du guide de S (`docs/guide/etats.md`). Un badge court
  reste là où la fonction s'active (R-26).
- **Personnalisation** du menu, de « Mon travail » et des tableaux de bord des projets, **dans le même lot** (R-51) ;
  préférences et modèles selon l'ADR-U1.

### U4 — Écran du projet

- Six onglets : Synthèse, Travail, Pilotage, Réunions, Documents, Projet.
- « Travail » regroupe Liste, Kanban, Planning et Calendrier, gardés comme onglets de second niveau sous leurs noms
  actuels.
- Fusion de « Réunions » et « Registre des réunions ».
- Les fichiers de R (`PhasesTab.tsx`, `BaselinesTab.tsx`, `ProjectHistory.tsx`) ne sont pas modifiés.

### U5 — Écrans prioritaires (R-50 Q8)

- **Réunions** : écran transversal (toutes les réunions, tous projets) et écran d'une réunion, **intégrés avant le lot
  L4 de K**.
- **Portefeuille**.
- **Documents** : réalisé par L avec les composants de U et un cahier d'écran de U. U ne modifie pas
  `features/documents/**`.
- **Méthodes (Studio)** : transfert des fichiers du Studio à U au début de ce lot, par un moment B. Ceux de R restent à R.

### U6 — Échelles et seuils de risque et de budget (R-50 Q5)

- Proposition **documentaire** (`docs/ergonomie/ECHELLES.md`) : probabilité, impact, seuils d'alerte du budget,
  neutres. La coordination la présente au propriétaire.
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
- droits, synchronisation et réplication (K) ;
- serveur et contrat des réunions (responsable du lot L4 de R-48) ;
- textes et écrans des chantiers actifs : L (documents, formats), M (fournisseurs, connecteurs, enregistrements),
  N (extensions), O (point sur ce poste), P (mise en place de l'équipe), G (packs) ;
- calculs du noyau (coordination, R) ;
- guide (S) ;
- toute décision métier.

## Frontière avec K (R-48, construit en parallèle)

- **U** tient les fichiers d'écran des réunions : `src/renderer/features/meetings/**`, `MeetingView.tsx` compris.
- **K** tient les droits, la synchronisation et la réplication.
- Le **serveur, le cœur et le contrat des réunions** vont au responsable du lot L4 de R-48 (à fixer par la coordination
  au moment A de K).
- K décrit dans son lot de contrat (L0) :
  - le « document d'invité » ;
  - la méthode « réunions où je suis invité » ;
  - le mode lecture seule.

  U les réalise à l'écran.
- Un panneau propre à K ou à M passe par le point d'extension `meetingPanels` de la coordination, dans **leurs**
  dossiers.
- U intègre son lot « Réunions » **avant** le lot L4 de K.
- **Changements d'écran demandés par R-48** (étude ADR-K11 v4, §G, tableau « Fichiers d'écran que R-48 doit modifier
  hors des écrans de K ») : U en est le **seul responsable** pendant sa mission (CH-48), et les réalise **après** que
  K, ou le responsable du lot L4, a livré la méthode d'API et la donnée (L4 pour les réunions, L5 pour les extrémités
  de dépendance, C-7 pour un projet en copie partielle). Fichiers concernés : `SessionPanel.tsx` (participant
  « membre de l'équipe » ou « nom libre », mention « invité (lecture) »), `MeetingView.tsx` (copie d'une réunion en
  lecture seule pour l'invité), `MeetingsTab.tsx` (« Réunions où je suis invité »), `MinutesPanel.tsx` (brouillon
  partagé avec les participants), `ItemEditor.tsx` et `portfolio/DependenciesTab.tsx` (extrémité de remplacement :
  titre et état, non ouvrable), écrans du projet (copie partielle en lecture seule), « Mon travail » (réunions où l'on
  est invité). Ordre : l'écran refait par U d'abord, les ajouts de R-48 ensuite, sur cet écran refait.

## Fichiers attribués (seuls modifiables)

- `src/renderer/styles.css`, `src/renderer/components/**`
- `src/renderer/shell/WorkspaceLayout.tsx`, `src/renderer/shell/navigation.tsx`, `src/renderer/shell/Welcome.tsx`, `src/renderer/shell/welcome-actions.tsx`, `src/renderer/shell/menu/**`
- `src/renderer/features/projects/ProjectPage.tsx`, `src/renderer/features/projects/ProjectsPage.tsx`, `src/renderer/features/projects/CockpitView.tsx`, `src/renderer/features/projects/ItemEditor.tsx`, `src/renderer/features/projects/ProjectSheet.tsx`, `src/renderer/features/projects/FormSections.tsx`, `src/renderer/features/projects/NewProjectWizard.tsx`, `src/renderer/features/projects/StateBadge.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`, `src/renderer/features/projects/MigrationPanel.tsx`, `src/renderer/features/projects/ProposalsTab.tsx`
- `src/renderer/features/projects/views/CalendarView.tsx`, `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/ListView.tsx`, `src/renderer/features/projects/views/TimelineView.tsx`
- `src/renderer/features/meetings/**`, `src/renderer/features/portfolio/**`, `src/renderer/features/risks/**`, `src/renderer/features/finance/**`, `src/renderer/features/history/**`, `src/renderer/features/backup/**`
- `src/renderer/features/my-work/**`, `src/renderer/features/help/**`
- `src/core/contracts/api/ui.ts`, `src/core/ui/**`, `src/backend/modules/ui/**` (migrations `ui.NNNN_nom`)
- `tests/unit/ui-*.test.ts`, `tests/unit-web/ux-*.test.ts`, `tests/integration/ui-*.test.ts`, `tests/e2e/ux-*.spec.ts`
- `tests/e2e/meetings.spec.ts`, `tests/e2e/portfolio.spec.ts`, `tests/e2e/risks.spec.ts`, `tests/e2e/finance.spec.ts`, `tests/e2e/cockpit.spec.ts`, `tests/e2e/dashboard.spec.ts`, `tests/e2e/kanban-scroll.spec.ts`, `tests/e2e/resilience.spec.ts`
- `docs/ergonomie/**`, `docs/chantiers/U-ergonomie.md`

Registre : transfert CH-48 (fichiers de la coordination et des chantiers clos A, C, E, F confiés à U pour la durée de
sa mission) ; lignes `ERGO.*`.

**Déclarations de capture et de réplication du module `ui`** (`src/backend/modules/ui/index.ts`, migrations) : écrites
seulement après la relecture de l'ADR-U1 par la coordination et K (la portée « par compte » dépend du lot L0 de R-48).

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
- textes R5 et R7 à transmettre aux chantiers concernés.

## Journal

(à compléter par le chantier)

## Compte rendu

(à compléter par le chantier)
