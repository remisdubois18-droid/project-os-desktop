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

2026-11-03 — **Étape 0** [vérifié]. Base : tête de `claude/scr-integration` = `f1ec261ef215ef0ca5a2fce7d61005ff2686cc1a`. `verify.ts` (`judgeRows`) vérifie que toute colonne `*_id` d'une ligne désigne une ligne du fichier, pas que deux colonnes d'une même ligne désignent la même carte. Paires relevées sur le schéma migré (tables portant `item_id` ou une carte, avec une autre référence) :
- `checklist_items.list_id` → `checklist_lists` (les deux portent `item_id`) : incohérence **possible** (confirmée par l'essai rouge) → corrigée.
- Automatisations T11b (`automation_due_occurrences`, `automation_due_repeats`), T11a (`automation_buttons`) et T11c (`automation_card_repeats`) : **impossible** de la même façon : aucune colonne `item_id` ni `*_id` vers un parent (`series`, `card`, `next_card`, `target_card`, `template_id` sans suffixe, voulu par les migrations : texte libre, relu de façon tolérante, jamais compté par une jauge de carte). `template_id` est dans la liste d'exception des références.
- Modèles de carte T5b (`board_card_template_entries`, `board_card_template_labels`) : l'enfant porte `card_template_id` et `project_id`, aucun `item_id` ; le parent n'est pas une carte. Pas de paire carte/carte.
- `board_placements` (`item_id` + `column_id`) : la colonne appartient à une vue, pas à une carte ; la lecture joint `board_columns` et écarte une ligne forgée (déjà dit par la migration) ; sans effet sur un comptage.
- `label_assignments` (`item_id`, `label_id`) : le libellé est du projet, non d'une carte. `meeting_agenda` (`meeting_id`, `item_id`) : deux cartes sans lien d'appartenance. `meeting_spoken_marks`, `meeting_proposals` : tables propres au poste ou sans `item_id`, hors fichier ou hors périmètre.
2026-11-03 — **Étape 1** : `tests/integration/corr-projetfile-listes.test.ts`, essai rouge constaté (le fichier croisé était accepté : « expected null not to be null ») ; poussé seul (commit rouge).
2026-11-03 — **Étape 2** : `verify.ts`, constante `SAME_CARD_PAIRS` + contrôle en fin de `judgeRows` (SQL sur la base de contrôle : jointure case/liste, `item_id` différent → `hostile()`). Une case sans liste (`list_id` vide) reste acceptée. Essai vert.
2026-11-03 — **Étape 3** : typecheck, lint:boundaries, lint:overlaps (aucun chevauchement) verts ; vitest `f1a-*`, `f1b-*`, `f3*`, `t7-*`, `t11-*`, `corr-projetfile-listes` : 83 fichiers, 636 réussis, 1 ignoré (déjà ignoré avant). Vitest complet : 1140 fichiers réussis, 8 en échec (19 essais) — tous étrangers au chantier : binaire Electron/composant wasm ONE/formats de pièces absents de cette machine ; rejoués avec `verify.ts` de la base `f1ec261` : mêmes 19 essais en échec (à vérifier par ORCH sur une machine équipée). e2e : f1b-signature-fichier, f2-partage-dossier, f3-relais-projet, f3b-fin-de-pret, f3b-pret-confirmation : 10/10 verts (aucune spec e2e `f1a` n'existe).

## Demandes au coordinateur

## Limites

- Seule paire carte/carte existante aujourd'hui : case → liste. Toute future paire enfant/parent portant une carte des deux côtés s'ajoute à `SAME_CARD_PAIRS`.
- Le contrôle ne couvre pas la cohérence des projets (`project_id`), déjà jugée par la portée de chaque ligne.
- Les 19 échecs du vitest complet viennent de l'environnement de cette session (voir journal), pas du chantier.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer.
