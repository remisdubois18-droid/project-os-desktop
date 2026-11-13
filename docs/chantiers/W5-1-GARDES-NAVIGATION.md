# W5-1-GARDES-NAVIGATION — Gardes de sortie asynchrones, « Projets » ouvert sur un filtre demandé

**Statut** : en cours de vérification (D-222, vague 5). **Branche** : `claude/w5-1-gardes-navigation`, tirée de la tête `claude/w4-4-confirmations` (qui porte `askConfirm`). Demandes traitées : **W4-4-D1** (gardes de sortie encore natives) et **W4-6-D2** (« Projets » s’ouvre sur « Actifs »).

## Fichiers attribués

`src/renderer/shell/navigation.tsx`, `src/renderer/shell/menu/model.ts`, `src/renderer/shell/WorkspaceLayout.tsx` (garde de navigation seulement), `src/renderer/components/leave-guard.ts`, `src/renderer/features/studio/DraftEditor.tsx` (la garde seulement), les lignes de garde des appelants de `confirmLeaveGuards()` (`ProjectPage`, `ProviderDialog`, `MyWorkDaysPage`, `ConnectorsPage`, `ConnectionForm`, `CreateDialogs`, `CreateMethodWizard`, `WizardPages`), `src/renderer/features/projects/ProjectsPage.tsx` (filtre initial seulement) ; essais `tests/e2e/w4-4-*`, `tests/e2e/ux-garde-sortie*`, les essais qui acceptaient la boîte native pour ces gardes, essais neufs `tests/*/w5-1-*`. `components/ui.tsx` et `components/confirm-dialog.tsx` : importés, non modifiés. Aucun contrat `src/core/contracts/**`, aucune migration.

## Journal

### Point 1 — gardes de sortie asynchrones (W4-4-D1) — **fait**

- **Conception (mise en œuvre)** : `LeaveGuard = () => boolean | Promise<boolean>` ; `leaveDecision`, `go`, `reselect` et `leaveWorkspace` de `guardedNavigator` rendent une promesse ; rien ne change d’écran avant la réponse ; une demande de plus pendant que la garde est consultée est **ignorée** (une seule fenêtre, même si l’on clique deux fois, ou sur deux entrées). `confirmLeaveGuards()` rend `Promise<boolean>` par `askConfirm` (titre « Quitter sans enregistrer ? », phrase actuelle inchangée, boutons « Quitter sans enregistrer » / « Continuer la saisie » — mots de `ConfirmClose`) et partage une seule fenêtre entre deux appels simultanés. `confirmLeaveDraft(dirty)` rend `Promise<boolean>` avec les mots déjà employés par « Retour aux méthodes » (« Quitter sans enregistrer » / « Continuer à modifier »). Nouvelle aide `afterLeaveGuards(go)` : `go` ne s’exécute qu’après l’accord ; les 8 appelants (15 lignes de garde) l’emploient. Échap, la croix et le fond = continuer (propriété de `askConfirm`). `handleCloseRequest` (fermeture de la fenêtre, V2-6, D-219) n’est pas touchée.
- **Essai rouge** (commit « essais rouges ») : `tests/unit-web/w5-1-gardes-navigation.test.ts` (7 rouges sur 8 constatés : API synchrone, `window.confirm` présent) et `tests/e2e/w5-1-gardes-navigation.spec.ts` (rouge constaté : la boîte native est refusée par l’écouteur, la fenêtre « Quitter sans enregistrer ? » n’apparaît pas).
- **Correctif**, puis vert : vitest 8/8, e2e 1/1.
- **Mutation constatée** : `leave-guard.ts` remis dans son état d’avant (`window.confirm`) → 3 rouges sur 8 (zéro `window.confirm`, mots de la fenêtre, une seule fenêtre) ; correctif remis → vert.
- **Tolérance retirée** : `w4-4-confirmations` exige maintenant **zéro** `window.confirm` dans `src/renderer` (la ligne de tolérance et son décompte sont supprimés).
- **Essais réalignés** (même geste, même vérification, libellés exacts, plus un écouteur `page.on('dialog')` qui relève toute boîte du système et fait échouer l’essai) : e2e `ux-garde-sortie`, `studio-garde-sortie`, `w3-2-methode-personnalisee`, `e-methode-assistant`, `b2-modeles-champs` ; vitest `ux-garde-sortie`, `ux-saisie-fiable`, `studio-garde-sortie`, `cal-personnes-ecrans-relance1` (la garde se lit maintenant par `afterLeaveGuards(`). `tests/e2e/w5-1-gardes-navigation.spec.ts` prouve qu’**aucune boîte du système** n’est ouverte quand on quitte un écran avec une saisie non enregistrée, que deux clics donnent une seule fenêtre, qu’Échap et « Continuer la saisie » laissent l’écran et la saisie intacts.

### Point 2 — « Projets » ouvert sur un filtre demandé (W4-6-D2) — **paramètre fait, bouton non câblé : voir Demande W5-1-D1**

- **Conception** : `Route = { kind: 'projects'; filter?: 'active' | 'closed' | 'archived' | 'all' }` ; `projectsFilterOf(route)` (« Actifs » sans paramètre ou pour toute autre route) ; `ProjectsPage` ouvre sur ce filtre et le suit si la demande change alors que l’écran est déjà affiché. L’entrée « Projets » du menu (`routeOf('projects')`) et les autres entrées ne changent pas ; « Projets » avec un filtre reste le **même écran** (`sameScreen` : la garde de sortie n’est pas consultée).
- **Choix du filtre pour le bouton** : « **Tous** » (`filter: 'all'`) — l’écran offre « Actifs / Clôturés / Archivés / Tous » ; le bouton parle de projets « clôturés ou archivés » : « Tous » montre les deux d’un coup, alors qu’un seul des deux filtres cacherait l’autre. Hypothèse de lecture, à confirmer (Demande ci-dessous).
- **Essai rouge** : `tests/unit-web/w5-1-projets-filtre.test.ts` (2 rouges sur 3 : `projectsFilterOf` absent) ; **mutation constatée** : `projectsFilterOf` qui ignore `filter` → 1 rouge ; correctif remis → vert.
- **Limite constatée** : le bouton « Voir mes projets clôturés ou archivés » n’existe **pas** dans la tête extraite (`claude/w4-4-confirmations`) : il est dans `claude/w4-6-mots-refus` (`MyWorkPage.tsx`, non intégrée). Je ne l’ai pas importé (lot d’un autre chantier, hors de ma tête) ; il n’y a donc pas d’essai e2e du parcours « Mon travail » → « Projets » filtré. Aucune autre entrée ne change.

## Demandes

- **W5-1-D1 à ORCH — câbler le bouton une fois W4-6 intégré** : dans `src/renderer/features/my-work/MyWorkPage.tsx` (branche `claude/w4-6-mots-refus`, ligne `navigate({ kind: 'projects' })` du bouton « Voir mes projets clôturés ou archivés »), remplacer par `navigate({ kind: 'projects', filter: 'all' })` et ajouter l’essai e2e (de « Mon travail » : clic du bouton → « Projets » avec « Tous » enfoncé, projet archivé visible). Une ligne ; à faire au moment de l’intégration, pour ne pas toucher `MyWorkPage.tsx` en parallèle de W4-6. Confirmer aussi le choix « Tous » plutôt que « Clôturés ».

## Restitution

À compléter par les vérifications complètes (ci-dessous).
