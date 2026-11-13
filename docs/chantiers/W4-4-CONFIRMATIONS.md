# W4-4-CONFIRMATIONS — Confirmations dans l’application au lieu de la boîte du système

**Statut** : lancé (D-222, 2026-11-13), squelette écrit par ORCH ; la session du lot complète cette fiche. **Branche** : `claude/w4-4-confirmations`.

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

À compléter avec les résultats (étape finale).
