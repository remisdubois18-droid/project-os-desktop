# W5-1-GARDES-NAVIGATION — Gardes de sortie asynchrones, « Projets » ouvert sur un filtre demandé

**Statut** : clos (intégré dans g48, D-224, 2026-11-14 ; constats de la revue de g48 : `docs/chantiers/revue-2026-11-14-g48-vague4.md`). **Branche** : `claude/w5-1-gardes-navigation`, tirée de la tête `claude/w4-4-confirmations` (qui porte `askConfirm`). Demandes traitées : **W4-4-D1** (gardes de sortie encore natives) et **W4-6-D2** (« Projets » s’ouvre sur « Actifs »).

## Fichiers attribués

`src/renderer/shell/navigation.tsx`, `src/renderer/shell/menu/model.ts`, `src/renderer/shell/WorkspaceLayout.tsx` (garde de navigation seulement), `src/renderer/components/leave-guard.ts`, `src/renderer/features/studio/DraftEditor.tsx` (la garde seulement), les lignes de garde des appelants de `confirmLeaveGuards()` (`ProjectPage`, `ProviderDialog`, `MyWorkDaysPage`, `ConnectorsPage`, `ConnectionForm`, `CreateDialogs`, `CreateMethodWizard`, `WizardPages`), `src/renderer/features/projects/ProjectsPage.tsx` (filtre initial seulement) ; essais `tests/e2e/w4-4-*`, `tests/e2e/ux-garde-sortie*`, les essais qui acceptaient la boîte native pour ces gardes, essais neufs `tests/*/w5-1-*`. `components/ui.tsx` et `components/confirm-dialog.tsx` : importés, non modifiés. Aucun contrat `src/core/contracts/**`, aucune migration.

## Journal

### Point 1 — gardes de sortie asynchrones (W4-4-D1) — **fait**

- **Conception (mise en œuvre)** : `LeaveGuard = () => boolean | Promise<boolean>` ; `leaveDecision`, `go`, `reselect` et `leaveWorkspace` de `guardedNavigator` rendent une promesse ; rien ne change d’écran avant la réponse ; une demande de plus pendant que la garde est consultée est **ignorée** (une seule fenêtre, même si l’on clique deux fois, ou sur deux entrées). `confirmLeaveGuards()` rend `Promise<boolean>` par `askConfirm` (titre « Quitter sans enregistrer ? », phrase actuelle inchangée, boutons « Quitter sans enregistrer » / « Continuer la saisie » — mots de `ConfirmClose`) et partage une seule fenêtre entre deux appels simultanés. `confirmLeaveDraft(dirty)` rend `Promise<boolean>` avec les mots déjà employés par « Retour aux méthodes » (« Quitter sans enregistrer » / « Continuer à modifier »). Nouvelle aide `afterLeaveGuards(go)` : `go` ne s’exécute qu’après l’accord ; les 8 appelants (15 lignes de garde) l’emploient. Échap, la croix et le fond = continuer (propriété de `askConfirm`). `handleCloseRequest` (fermeture de la fenêtre, V2-6, D-219) n’est pas touchée.
- **Essai rouge** (commit « essais rouges ») : `tests/unit-web/w5-1-gardes-navigation.test.ts` (7 rouges sur 8 constatés : API synchrone, `window.confirm` présent) et `tests/e2e/w5-1-gardes-navigation.spec.ts` (rouge constaté : la boîte native est refusée par l’écouteur, la fenêtre « Quitter sans enregistrer ? » n’apparaît pas).
- **Correctif**, puis vert : vitest 8/8, e2e 1/1.
- **Mutation constatée** : `leave-guard.ts` remis dans son état d’avant (`window.confirm`) → 3 rouges sur 8 (zéro `window.confirm`, mots de la fenêtre, une seule fenêtre) ; correctif remis → vert.
- **Tolérance retirée** : `w4-4-confirmations` exige maintenant **zéro** `window.confirm` dans `src/renderer` (la ligne de tolérance et son décompte sont supprimés).
- **Essais réalignés** (même geste, même vérification, libellés exacts, plus un écouteur `page.on('dialog')` qui relève toute boîte du système et fait échouer l’essai) : e2e `ux-garde-sortie`, `studio-garde-sortie`, `w3-2-methode-personnalisee`, `e-methode-assistant`, `b2-modeles-champs`, et, relevés par le passage complet, `audit-unsaved-forms`, `cal-jours-personne`, `sm12-galerie`, `sm29-petit-ecran`, `ux-gains-rapides` ; `w3-5-equipe-deux-postes` (« Oublier ce point » : réalignement de W4-4 resté sur la boîte native, échouait déjà sur la tête extraite) ; vitest `ux-garde-sortie`, `ux-saisie-fiable`, `studio-garde-sortie`, `cal-personnes-ecrans-relance1` (la garde se lit maintenant par `afterLeaveGuards(`). `tests/e2e/w5-1-gardes-navigation.spec.ts` prouve qu’**aucune boîte du système** n’est ouverte quand on quitte un écran avec une saisie non enregistrée, que deux clics donnent une seule fenêtre, qu’Échap et « Continuer la saisie » laissent l’écran et la saisie intacts.

### Point 2 — « Projets » ouvert sur un filtre demandé (W4-6-D2) — **paramètre fait, bouton non câblé : voir Demande W5-1-D1**

- **Conception** : `Route = { kind: 'projects'; filter?: 'active' | 'closed' | 'archived' | 'all' }` ; `projectsFilterOf(route)` (« Actifs » sans paramètre ou pour toute autre route) ; `ProjectsPage` ouvre sur ce filtre et le suit si la demande change alors que l’écran est déjà affiché. L’entrée « Projets » du menu (`routeOf('projects')`) et les autres entrées ne changent pas ; « Projets » avec un filtre reste le **même écran** (`sameScreen` : la garde de sortie n’est pas consultée).
- **Choix du filtre pour le bouton** : « **Tous** » (`filter: 'all'`) — l’écran offre « Actifs / Clôturés / Archivés / Tous » ; le bouton parle de projets « clôturés ou archivés » : « Tous » montre les deux d’un coup, alors qu’un seul des deux filtres cacherait l’autre. Hypothèse de lecture, à confirmer (Demande ci-dessous).
- **Essai rouge** : `tests/unit-web/w5-1-projets-filtre.test.ts` (2 rouges sur 3 : `projectsFilterOf` absent) ; **mutation constatée** : `projectsFilterOf` qui ignore `filter` → 1 rouge ; correctif remis → vert.
- **Limite constatée** : le bouton « Voir mes projets clôturés ou archivés » n’existe **pas** dans la tête extraite (`claude/w4-4-confirmations`) : il est dans `claude/w4-6-mots-refus` (`MyWorkPage.tsx`, non intégrée). Je ne l’ai pas importé (lot d’un autre chantier, hors de ma tête) ; il n’y a donc pas d’essai e2e du parcours « Mon travail » → « Projets » filtré. Aucune autre entrée ne change.

## Demandes

- **W5-1-D1 à ORCH — câbler le bouton une fois W4-6 intégré** : dans `src/renderer/features/my-work/MyWorkPage.tsx` (branche `claude/w4-6-mots-refus`, ligne `navigate({ kind: 'projects' })` du bouton « Voir mes projets clôturés ou archivés »), remplacer par `navigate({ kind: 'projects', filter: 'all' })` et ajouter l’essai e2e (de « Mon travail » : clic du bouton → « Projets » avec « Tous » enfoncé, projet archivé visible). Une ligne ; à faire au moment de l’intégration, pour ne pas toucher `MyWorkPage.tsx` en parallèle de W4-6. Confirmer aussi le choix « Tous » plutôt que « Clôturés ».

## Restitution

**UC touchés** : gardes de saisie non enregistrée (UI-02, UC de tous les formulaires gardés), Studio (U-11), liste « Projets » (UC-04). Aucun contrat `src/core/contracts/**` changé, aucune migration, aucune décision métier.

**Fichiers modifiés** : `shell/navigation.tsx`, `shell/menu/model.ts`, `shell/WorkspaceLayout.tsx` (une consultation de `reselect`), `components/leave-guard.ts`, `features/studio/DraftEditor.tsx`, lignes de garde de `ProjectPage`, `ProviderDialog`, `MyWorkDaysPage`, `ConnectorsPage`, `ConnectionForm`, `CreateDialogs`, `CreateMethodWizard`, `WizardPages`, `ProjectsPage` (filtre initial) ; essais neufs `tests/unit-web/w5-1-gardes-navigation.test.ts`, `w5-1-projets-filtre.test.ts`, `tests/e2e/w5-1-gardes-navigation.spec.ts` ; essais réalignés listés au Journal.

**Vérifications exécutées**

- `npm run typecheck` : **0 erreur**.
- `npx vitest run` complet (avant le réalignement des essais e2e restants, sans effet sur vitest) : **Test Files 6 failed | 1498 passed | 3 skipped (1507) ; Tests 19 failed | 15681 passed | 1 expected fail | 147 skipped (15848)**. Les 19 échecs sont les échecs connus du conteneur : `documents-one` (4), `formats-pieces` intégration (1), `formats-matrix` (1), `formats-pieces` unitaire (1), `one-wasm-component` (9), `one-wasm-parity` (2) + `one-wasm-component` « chargement par plateforme » (1) ; aucun n’est de ce lot.
- `node scripts/build.mjs` : réussi. `node scripts/run-e2e.mjs` complet : **605 passed, 12 skipped, 7 failed** (57,6 min) : `documents-one` (connu, outils absents) et **6 essais de ce lot** (`audit-unsaved-forms`, `cal-jours-personne`, `sm12-galerie`, `sm29-petit-ecran`, `ux-gains-rapides`, `w3-5-equipe-deux-postes`), qui acceptaient encore la boîte native ; **réalignés ensuite, puis relancés ciblés avec `w5-1`, `ux-garde-sortie` : 27 passed, 0 failed** (+ `audit-unsaved-forms` seul : 1 passed après correction d’un décompte). Le passage complet n’a **pas** été refait en entier après ces réalignements.
- Avant le complet : `w5-1`, `ux-garde-sortie`, `studio-garde-sortie`, `w3-2-methode`, `e-methode-assistant`, `b2-modeles` : 11 passed.

**Limites**

- Rien n’a été vu par une personne, ni sous Windows : application assemblée sous Linux (Electron réel), personne devant l’écran ; le rendu « OK / Cancel » du système n’est plus produit par ces gardes, mais cela n’a pas été constaté sous Windows.
- Point 2 : le bouton « Voir mes projets clôturés ou archivés » n’est pas dans cette tête ; sans essai e2e du parcours complet ; choix « Tous » à confirmer (Demande W5-1-D1).
- La mutation de l’e2e n’a pas été refaite (rouge constaté avant correctif ; mutation constatée au niveau vitest).
- Les 7 essais « tolérants » d’une boîte native non touchés par ce lot (autres écrans) n’ont pas été revus au-delà du passage complet.

**Suite d’intégration (ORCH, D-224)** : Demande W5-1-D1 faite — le bouton « Voir mes projets clôturés ou archivés » ouvre « Projets » sur « Tous » ; essai rouge puis vert (bloc « Demande 1 » de `tests/e2e/w3-1-parcours-sans-ia.spec.ts`). Choix du filtre soumis au propriétaire (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, partie vague 4, ligne 2).
