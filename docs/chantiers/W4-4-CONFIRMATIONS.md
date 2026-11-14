# W4-4-CONFIRMATIONS — Confirmations dans l’application au lieu de la boîte du système

**Statut** : clos (intégré dans g48, D-224, 2026-11-14 ; constats de la revue de g48 : `docs/chantiers/revue-2026-11-14-g48-vague4.md`). **Branche** : `claude/w4-4-confirmations`.

Points pris : voir `docs/DECISIONS.md` D-222 et `docs/chantiers/revue-2026-11-13-g47-vague3.md` (colonne « Lot »).

## Fichiers attribués

`src/renderer/components/confirm-dialog.tsx`, `src/renderer/components/leave-guard.ts`, `tests/*/w4-4-*` ; plus les seules lignes `window.confirm` (et leur câblage) des écrans qui en ont, et les essais qui acceptaient la boîte native.

## Journal

Point unique : **Demande W3-2-D1** (les gestes demandent confirmation par la boîte du système `window.confirm`).

- **Décision de conception (proposition mise en œuvre)** : `askConfirm({ title, message, confirmLabel, cancelLabel, danger? })` (`components/confirm-dialog.tsx`) rend une promesse ; la fenêtre est le `Modal` existant (rôle `dialog`, nommée par son titre, Échap, croix et fond = refus, focus au bouton sûr puis rendu au déclencheur). Elle est montée à part dans la page : aucun hôte à déclarer dans un écran. `components/ui.tsx` n’est pas touché.
- **Essai rouge** (`tests/unit-web/w4-4-confirmations.test.ts`, commit « essais rouges ») : 17 rouges sur 19 constatés à la bonne raison (chaque geste sans `askConfirm` ni titre ni boutons ; `window.confirm` présent dans 11 fichiers) ; les 2 essais du rendu de la fenêtre étaient déjà verts (le composant existait).
- **Correctif** : 16 gestes, un par ligne de confirmation : retour sur une migration (« Annuler la migration » / « Garder »), suppression d’un élément (« Supprimer l’élément » / « Garder l’élément »), sortie de l’étape des éléments de départ (« Quitter sans créer » / « Rester ici »), changement de méthode à la création (« Changer de méthode » / « Garder la méthode »), réinscription d’un poste, effacement d’un travail gardé (une entrée ; tout), démarrage du point (bouton non « danger »), remplacement du jeton d’amorçage, oubli du point, retrait de la configuration d’un module, d’un type, de statuts, archivage d’un brouillon (catalogue ; essai), « Retour aux méthodes ». Chaque geste : rien n’est fait avant le clic du bouton du geste ; Échap, la croix, le fond et le bouton sûr ne font rien. Phrases inchangées.
- **Mutation constatée** : `window.confirm` remis dans `TypesEditor.tsx` → l’essai « aucune boîte du système » rougit ; l’ajout se retire → vert. (Même mécanisme pour chaque fichier : l’essai lit les 11 fichiers.)
- **Essais e2e** : `tests/e2e/w4-4-confirmations.spec.ts` (retour de migration, suppression d’un élément, retrait de configuration d’un module : fenêtre de l’application, Échap / « Garder » ne font rien, une boîte native fait échouer l’essai). Essais existants réalignés sur la fenêtre de l’application (même geste, même vérification ; la phrase est relue mot pour mot quand l’essai la lisait) : `e-methode-essai` (archivage), `migration`, `stu-migration-copie`, `studio-2`, `sm30-recette-principale`, `w3-2-methode-personnalisee`, `a4-corbeille`, `a5-restaurer-fiche`, `hosting`, `sync-dossier-recuperation`, `stu-depart`, `studio-garde-sortie` (« Retour aux méthodes »), `ux-garde-sortie` (changement de méthode ; les indices des boîtes natives restantes décalés).

## Demandes

- **W4-4-D1 à ORCH — garde de sortie de la navigation (reste native, justifiée)** : `confirmLeaveGuards()` (`leave-guard.ts`) et `confirmLeaveDraft` (`DraftEditor.tsx`, garde posée par `setLeaveGuard`) répondent par une valeur **immédiate** au cadre (`LeaveGuard = () => boolean`, `shell/navigation.tsx`, `shell/menu/model.ts`, hors lot) ; une fenêtre de l’application est asynchrone et ne peut pas rendre cette valeur. Ce n’est **pas** imposé par Electron : la fermeture de la fenêtre passe déjà par la fenêtre de l’application (`handleCloseRequest`, V2-6/D-219, intacte). Pour finir : rendre la garde asynchrone (`Promise<boolean>` ou navigation différée) dans `navigation.tsx`/`menu/model.ts`/`WorkspaceLayout.tsx`, puis remplacer dans les appelants de `confirmLeaveGuards()` (`ProjectPage`, `ProviderDialog`, `MyWorkDaysPage`, `ConnectorsPage`, `ConnectionForm`, `CreateDialogs`, `CreateMethodWizard`, `WizardPages`) par `await askConfirm(...)` ; l’essai `w4-4-confirmations` tolère exactement ces deux lignes et passera à zéro.
- Sous Windows en anglais, ces 2 familles de gardes (changement d’écran sur saisie non enregistrée, fermeture d’un formulaire par Échap) montrent encore « OK / Cancel » du système tant que la Demande n’est pas traitée.

## Restitution

**UC touchés** : UC-14 (migration), UC-21 (éléments et dépendances), UC-31/UC-32 (Studio : modules, types, statuts, brouillons), synchronisation et hébergement (réinscription, point, dossier de récupération). Aucun contrat `src/core/contracts/**` changé, aucune migration de base, aucune décision métier.

**Fichiers modifiés** (30, tous dans le lot) : `src/renderer/components/confirm-dialog.tsx` (neuf) ; les seules lignes de confirmation et leur câblage dans `features/projects/{MigrationPanel,ItemEditor,NewProjectWizard}.tsx`, `features/sync/{SyncPage,RecoveryFolder}.tsx`, `features/hosting/HostingPage.tsx`, `features/studio/{ModulesEditor,TypesEditor,WorkflowsEditor,StudioPage,TrialPanel,DraftEditor}.tsx` ; essais neufs `tests/unit-web/w4-4-confirmations.test.ts` et `tests/e2e/w4-4-confirmations.spec.ts` ; 15 essais existants réalignés. `components/ui.tsx` (lot W4-3) et `components/leave-guard.ts` ne sont pas modifiés.

**Vérifications exécutées**

- `npm run typecheck` : **0 erreur**.
- `npm run lint:boundaries` : **conforme**. `npm run lint:overlaps` : **aucun chevauchement trouvé**.
- `npx vitest run` complet : **Test Files 7 failed | 1495 passed | 3 skipped (1505) ; Tests 20 failed | 15669 passed | 1 expected fail | 147 skipped (15837)**, en 1709 s. Les 20 échecs sont les échecs connus du conteneur, faute d'outils : `documents-one` (4), `formats-pieces` intégration (1), `formats-matrice` (1), `formats-pieces` unitaire (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun n'est de ce lot. **Un 21ᵉ échec était bien de ce lot** et a été corrigé : `sm13-ecrans-v2` épinglait la boîte native sur « Retour aux méthodes » ; réaligné sur la fenêtre de l'application avec les **libellés exacts** (titre, phrase, « Quitter sans enregistrer » / « Continuer à modifier »), plus l'exigence qu'aucune boîte du système ne soit appelée — 7 essais verts après correction, et le passage ciblé `sm13-ecrans-v2` + `w4-4-confirmations` rend **26 verts**.
- `node scripts/build.mjs` : **réussi** (27 paquets regroupés).
- `node scripts/run-e2e.mjs` **complet** (632 essais) : **606 passed, 4 failed (48,5 min)**. Trois échecs sont connus et étrangers au lot : `documents-one` (outils ONE absents du conteneur), `f1b-signature-fichier` et `t6-inserer-colonne` (instables connus, D-222). **Le quatrième était de ce lot** et a été corrigé : `w3-5-equipe-deux-postes` acceptait encore la boîte native pour « Oublier ce point » (`pageA.once('dialog')`) ; réaligné sur la fenêtre de l'application (titre « Oublier ce point ? », bouton « Oublier ce point ») → **11 passed (54,4 s)** au repassage.
- e2e ciblés (en cours de route) : `w4-4-confirmations` (3), `ux-garde-sortie`, `w3-2-methode-personnalisee` → **5 passed** ; `sync-dossier-recuperation` → **1 passed** ; premier passage des 34 essais qui acceptaient la boîte native → 27 verts, 7 rouges tous dus au changement et tous réalignés depuis.
- Les `page.on('dialog')` qui restent dans les essais couvrent la **garde de sortie de la navigation**, encore native (Demande W4-4-D1) : ils sont légitimes et le passage complet les a vus verts.

**Limites**

- Rien n'a été vu par une personne, ni sous Windows : les écrans n'ont pas été regardés, et aucun essai n'a tourné sous Windows.
- La mutation a été constatée au niveau vitest (`window.confirm` remis dans `TypesEditor.tsx` → rouge ; retiré → vert) ; **elle n'a pas été constatée en e2e**.
- Le passage e2e complet n'a été fait qu'**une fois** : les trois instables connus n'ont pas été rejoués pour distinguer l'instabilité d'une vraie régression ; leurs messages d'échec ne citent ni la fenêtre de confirmation ni un libellé de ce lot.
- L'effacement d'**une seule** entrée du dossier de récupération (titre « Effacer ce travail gardé ? ») n'est couvert que par le vitest : l'essai e2e du dossier vise le geste « tout effacer », seul présent dans son parcours.
- Deux gardes restent la boîte du système, par contrainte du contrat de navigation : voir la Demande W4-4-D1 ci-dessus. Sous un Windows en anglais, elles montrent encore « OK » / « Cancel ».
