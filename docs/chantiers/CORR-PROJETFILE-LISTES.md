# CORR-PROJETFILE-LISTES — Un fichier du projet forgé ne peut pas ranger les cases d'une carte dans la liste d'une autre

- **Branche** : `claude/corr-projetfile-listes` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `CORR-PROJETFILE-LISTES`.
- **UC** : UC-42 (fichier du projet reçu d'un autre poste : entrée hostile refusée en entier), UC-16 (listes à cocher). Correction ; aucune fonction neuve.
- **Origine** : demande 6 de `docs/chantiers/T7-LISTES-A-COCHER.md` (lot T7b) : `src/backend/modules/projectfile/verify.ts` vérifie qu'une référence d'une ligne désigne une ligne du fichier, **mais pas qu'une case (`checklist_items`) et sa liste (`checklist_lists`, colonne `list_id`) désignent la même carte** (`item_id`). Un fichier signé falsifié par une personne reconnue peut donc ranger les cases d'une carte dans la liste d'une autre : cases invisibles (aucune fuite), mais comptées par `checklist.counts`. Règle en vigueur (D-60 (14), F1A, F1B) : un fichier hostile est refusé **en entier**, avec une phrase claire, et rien n'est écrit.
- **Décision** : D-127 (choix d'ORCH, restrictif, réversible). **Estimation** : 3 à 6 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis `verify.ts` (fonction de vérification des lignes, `refs`, `owned`, `hostile()`), le classement des tables du fichier (F1A), les tables `checklist_lists` et `checklist_items` (migrations `checklists.0002_lists` et `0003_case_details`) ; **relève au journal les autres paires parent-enfant ajoutées depuis F1A** dont l'enfant porte à la fois `item_id` et une référence vers un parent qui a lui-même un `item_id` (par exemple : occurrences et séries de T11b `automation_due_occurrences` et `automation_due_repeats`, modèles de carte de T5b, boutons de T11a) et dis, pour chacune, si la même incohérence est possible.

**Étape 1 — essais rouges d'abord** : `tests/integration/corr-projetfile-listes.test.ts` : un fichier du projet (fabriqué puis resigné par l'aide d'essai de F1B, `resignHeader`/`setForgeSigner`) dont une case désigne la liste d'une autre carte est **refusé en entier** au tirage et chez un second poste (rien d'écrit, phrase de refus du fichier hostile) ; le même fichier sans l'incohérence est accepté ; une case sans liste (`list_id` vide si la forme l'admet) reste acceptée. Constate l'essai rouge.

**Étape 2 — correction** : dans `verify.ts`, une règle de cohérence par paire relevée (au moins `checklist_items.list_id` → `checklist_lists.item_id` égal à `checklist_items.item_id`) ; pour chaque autre paire relevée à l'étape 0 où l'incohérence est possible, la même règle et un essai ; sinon une phrase au journal qui dit pourquoi elle est impossible.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest des essais `f1a-*`, `f1b-*`, `f3*`, `t7-*`, `t11-*`, `corr-projetfile-listes`, puis vitest complet ; e2e du fichier du projet et du partage (`f1a-*`, `f2-*`, `f3-*`, `f3b-*`, `f1b-*`). Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/projectfile/verify.ts` (uniquement les règles de cohérence parent-enfant ; fichier de F1A et F1B, clos ; passage accordé le 2026-11-03 par ORCH).
- Nouveau : `tests/integration/corr-projetfile-listes.test.ts`.
- `docs/chantiers/CORR-PROJETFILE-LISTES.md` (cette fiche).

## Journal

2026-11-03 — **Accord d'ORCH avant lancement** (D-127) : étapes 0 à 3 de la fiche. T12a+T12b, T9c, les rappels des cases de T7 et CORR-PROJETFILE-LISTES tournent en parallèle : tes ajouts aux fichiers communs restent additifs ; ne touche jamais `src/backend/modules/projectfile/verify.ts` (CORR-PROJETFILE-LISTES) sauf si c'est ta fiche. Annonces P-6 écrites aux journaux de U, K, IDENTITE, SD, AP, SEC, S, STU et à `docs/coordination/LIVRAISONS.md`. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; aucune lecture ajoutée au tableau de bord ; droit lu puis appel : `decisionFor`/`callFor` (D-121) ; jamais d'essai dépendant du jour ni qui fige des totaux de tout le produit ; pousse souvent, la machine peut redémarrer.

(Une ligne par étape.)

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer.
