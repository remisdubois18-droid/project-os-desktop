# W4-5-STUDIO-MIGRATION — Studio, bibliothèque et migration : mots et guide fidèles

**Statut** : lancé (D-222, 2026-11-13), squelette écrit par ORCH ; la session du lot complète cette fiche. **Branche** : `claude/w4-5-studio-migration`.

Points pris : voir `docs/DECISIONS.md` D-222 et `docs/chantiers/revue-2026-11-13-g47-vague3.md` (colonne « Lot »).

## Fichiers attribués

`src/renderer/features/studio/**`, `src/renderer/features/packs/**`, `src/renderer/features/projects/MigrationPanel.tsx`, `docs/guide/studio/**`, `tests/unit/w3-2-*`, `tests/unit-web/w3-2-*`, `tests/e2e/w3-2-methode-personnalisee.spec.ts`, `tests/*/w4-5-*` ; sauf les lignes `window.confirm` (lot W4-4) ; plus la section « Éléments tranchés aux changements de version » de la fiche projet.

## Étape 0 — points pris

`studio-documents-reunions-1`, `-2`, `-3`, `essais-e2e-123-9` (revue g47) ; Demandes W3-2-D2 et W3-2-D3. Hors lot : W3-2-D4 (au propriétaire). Aucune objection du réfutateur n’a fait écarter un point : chacun a rougi pour la bonne raison (l’objection « antérieur à la vague 3 » ne change rien : D-222 les range en vague 4).

## Journal

| N° | Point (preuve) | Essai rouge | Commits | Mutation |
|---|---|---|---|---|
| W4-5-1 | **« Statuts : Statuts : Actions »** sur la page d’une méthode publiée (type et nom de la carte « Statuts Statuts : Actions ») et dans la bibliothèque d’éléments (case « Statuts Statuts : … », détail « Statuts : Statuts : … »). Une fonction partagée `statutsSansPrefixe` (`studio/mots-methodes.ts`) sert maintenant `MethodViewer.tsx`, `LibraryPage.tsx` (deux petits composants exportés : `PackWorkflowChoice`, `PackWorkflowsLine`) et `PackDialogs.tsx` (qui avait sa propre expression). | `tests/unit-web/w4-5-statuts-libelle.test.ts` : 4 essais, 4 rouges avant correctif (« Statuts Statuts : Actions » reçu ; fonction absente) | rouge `W4-5 : « Statuts : Statuts : » partout — essai rouge`, puis correctif | correctif retiré (état du commit rouge) : 4 rouges ; essai W3-2 `w3-2-apercu-statuts` toujours vert, inchangé |
| W4-5-2 | **Guide 01, étape 6** : l’étape 5 dit que la fenêtre « Essayer ma méthode » s’ouvre aussitôt par-dessus l’éditeur ; l’étape 6 dit de la fermer (bouton **Fermer** en bas, croix en haut, ou Échap) puis ce que montre l’éditeur (brouillon déjà enregistré, « Enregistrer le brouillon » grisé). Textes relus sur `TrialPanel.tsx` (bouton « Fermer ») et `ui.tsx` (croix « Fermer », Échap) et sur l’essai e2e qui joue la scène. | voir W4-5-3 | `W4-5 : guide 01 étape 6 …` | voir W4-5-3 |
| W4-5-3 | **Essai du guide** `w3-2-guide-studio.test.ts` : porté sur la ligne de l’étape 6 (et de l’étape 5 pour la fenêtre) ; exige « Fermez cette fenêtre », **Fermer**, Échap, « déjà enregistré », « **Enregistrer le brouillon** est grisé » ; refuse l’ancienne consigne « Cliquez sur **Enregistrer le brouillon** ». Le « grisé » n’est plus pris dans tout le fichier. | rouge sur l’ancien guide (1 essai rouge) | même commit | (a) ancien guide : rouge ; (b) étape 6 réécrite « … Cliquez sur **Enregistrer le brouillon**. » (scénario du constat) : rouge ; guide actuel : vert |
| W4-5-4 | **Étape e2e « l’assistant en sept pages, au clavier »** : jouée réellement au clavier (Tab jusqu’au contrôle, `keyboard.type`, Entrée sur Suivant / Retour / boutons, Espace sur les cases, flèche bas dans les listes d’étapes) ; `focusVisible` de `helpers/w3-1-ecran.ts` (importée, non modifiée) mesure le focus sur chaque contrôle atteint, Suivant compris ; un contrôle non atteignable en 60 Tab échoue. Un essai de plus que le constat demandait : « Retour » au clavier garde les réponses. | l’ancienne étape était verte avec un focus invisible et un Suivant hors de l’ordre de Tab : constaté par mutation | `W4-5 : l’assistant en sept pages joué au clavier …` (+ deux commits de typage de la lecture du focus) | (a) `outline`/`box-shadow` supprimés par feuille de style injectée : rouge « page 1, champ du nom : le focus de « INPUT » n’est pas visible » ; (b) `tabindex="-1"` sur Suivant : rouge « page 1, Suivant : non atteignable par Tab » |
| W4-5-5 | **W3-2-D2 — « Migration impossible en l’état : » en bandeau d’erreur rouge à l’ouverture.** `MigrationBlocking` (exporté) : les éléments à trancher s’affichent en **information** (bandeau bleu `banner-info`, « Avant de migrer, il reste à faire : » puis la liste) ; une vraie impossibilité (type ou étape disparus) reste dite « Migration impossible en l’état : » mais en **avertissement**, pas en erreur ; l’erreur rouge reste pour un vrai échec (`plan.error`, échec de la migration). Guide 08 aligné (étape 4 et « Si ça ne marche pas » : deux phrases, bleu / orangé). | `tests/unit-web/w4-5-migration-bandeau.test.ts` : 2 rouges sur 4 (`banner-error` présent) ; guide : essai ajouté à `w3-2-guide-studio.test.ts` | rouge `W4-5 : migration, bandeau d’erreur à l’ouverture — essai rouge`, puis correctif | correctif retiré : 2 rouges |
| W4-5-6 | **W3-2-D3 — section « Éléments tranchés aux changements de version » vide après annulation.** Elle vit dans `MigrationPanel.tsx` (pas un autre composant de la fiche projet) : extraite en `ResolvedLeftBehind` ; titre et liste n’apparaissent que s’il y a une décision en vigueur, « Voir toutes les décisions, les premières comprises » reste si des décisions sont hors vigueur (la section prend alors un nom accessible « Décisions aux changements de version »), rien si aucune décision. | `tests/unit-web/w4-5-migration-tranches.test.ts` : 1 rouge sur 4 (titre au-dessus d’une liste vide) | rouge `W4-5 : fiche projet, titre au-dessus d’une liste vide …`, puis correctif | correctif retiré : 1 rouge |

Essais existants réalignés : aucun (le texte « Statuts : Actions, Réunions » de `w3-2-apercu-statuts` est inchangé et reste vert). `w3-2-guide-studio.test.ts` : l’essai 01 est durci (vert sur le guide, rouge sur les deux mutations ci-dessus), un essai 08 ajouté ; aucun affaibli.

## Demandes

- **À ORCH / propriétaire — W3-2-D4** (hors lot) : migration en arrière proposée à côté de « Annuler la migration » : non touchée.
- **À ORCH — pour information** : `src/core/domain/migration.ts` produit la raison « … à trancher avant de changer de version … » ; `MigrationBlocking` la reconnaît par cette phrase pour la distinguer d’une impossibilité réelle. Si la phrase change, l’essai `w4-5-migration-bandeau` devient rouge. Un champ de gravité dans `MigrationPlan` serait plus robuste (contrat, hors lot : non fait).
- Le guide 01 renvoie au guide « Essayer sa méthode » sans lien cliquable ; pas de capture de la fenêtre d’essai (guide 01, section « Capture » inchangée).

## Restitution

(à compléter avec les résultats exacts)
