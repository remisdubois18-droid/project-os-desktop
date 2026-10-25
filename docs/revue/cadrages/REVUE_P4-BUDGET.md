# Revue sceptique — cadrage P4-BUDGET

- **Cible** : `docs/revue/cadrages/CADRAGE_P4-BUDGET.md` (brief : `BRIEF_P4-BUDGET.md`).
- **Méthode** : lecture seule ; citations relues sur HEAD (`claude/rev-p4-budget`, `a93ef17f`) ; `git fetch` puis `git grep` sur les **160 refs `origin/*`** (le cadrage n'en avait que 2 en local).
- Repères : **[L]** lu dans le code, **[H]** hypothèse, **[N]** non vérifié. Aucun test exécuté.

## Verdict : **a_corriger**

Le cadrage est fidèle à RC-13 et au plan, son constat « existe / manque » est exact, et le choix de ne pas écrire de second import est juste. Mais la liste des fichiers est **incomplète** (7 fichiers obligatoires oubliés, dont 5 appartiennent à P1a, actif en même temps), la mission cite une méthode « simple recommandée » qui n'existe plus, et l'essai de réimport risque de produire des doublons. Rien de dangereux.

## Lentille 1 — fidélité à RC-13 et au plan v1 point 4

- RC-13 citée à la lettre : « je ne vois pas d'outil pour toutes les partie budget » (`RECADRAGE_2026-10-25.md:59`) [L].
- Plan point 4 [L] : export CSV/XLSX → prévu, engagé, réalisé, correspondance de colonnes enregistrée, 1 à 3 %. La mission couvre exactement cela : correspondance enregistrée + essai de bout en bout. Pas de logiciel nommé, pas de Exempleville, pas de second import (`buildPlan`, `service.ts`, `mapping.ts` intacts). Conforme.
- Réserve : « tranche minimale » (RC-1) — la mission ajoute un onglet complet (table, 3 méthodes, barre dans l'assistant, XLSX et CSV Windows-1252, annulation de lot). C'est plus que « essai + correspondance », mais cohérent avec le point 4 ; voir estimation.

## Lentille 2 — vérité du code et des branches

### « Existe déjà » : relu, exact
Vérifiés [L] : `plan.ts:75-85` (mapping par index, rejeté si longueur différente), `imports.ts:55-60` et `:106-135` (preview/execute/list/revert), `migrations.ts` (`import_batches.settings`), `service.ts:963-970` (`confirmedSettings` garde `mapping` par index dans le lot), `values.ts:19-44` + `convert.ts:161-163` (montants français), `plan.ts:200-220` (référence puis titre ; `unknown_ref`, `ambiguous_title`), `finance.ts:3-12`, `config.ts:60-74` (trait `cost`, champs `number`), `connectors.ts:55-82` (config du tableur d'échange = noms de colonnes enregistrés), `spreadsheet.ts:1033` (`needsId`, écriture de la référence Project OS dans le fichier).

Erreurs de citation (sans conséquence sur les conclusions) :
- `spreadsheet.ts:163` pour `columnIndex` : la fonction est à `:204`.
- Citation EC58 « branche CF » : le fichier est présent sur HEAD (`docs/chantiers/controle/revues/2026-10-01-verification-EC58.md:38`), pas seulement sur CF.
- Base annoncée `52d7312` : HEAD a avancé (`a93ef17f`) ; les lignes citées restent valables.

### « Manque » : confirmé sur toutes les branches
- `git grep -i -E "importProfile|mappingPreset|saved.?mapping|import_mappings|import_profiles|import_templates|mappingTemplate|columnMapping|savedMapping|mapping_preset" -- src tests` sur **les 160 refs `origin/*`** : **aucun résultat**. Un second motif plus large (« correspondances enregistrées », `mappings.list/save`, `import preset`) ne remonte que `documents/service.ts` / `TemplateView.tsx` : ce sont les liaisons champ ↔ modèle de document, sans rapport avec l'import. La fonction n'existe nulle part ; aucun risque de seconde implémentation concurrente (CH-06/CH-12) côté import. Le registre n'a aucune ligne de ce type (`REGISTRE_RESPONSABILITES.md` : `UC06.*` lignes 129-148).
- Aucun test ne relie import et Budget [L] : `finance.spec.ts` ne contient aucun import de fichier ; `imports*.spec.ts` / `imports.test.ts` ne parlent pas de lignes budgétaires.
- Outil tableur d'échange (CF) écarté à juste titre : il écrit la référence Project OS dans le fichier (`spreadsheet.ts:1033`). Précision : un mode `incoming` existe dans le code (`:320`) mais est refusé pour tout tableur local (`connectors.ts:68-76`).

### Problèmes

| # | Gravité | Constat | Preuve | Correction |
|---|---|---|---|---|
| 1 | **moyenne** | **Fichiers partagés oubliés.** Ajouter 3 méthodes d'API + une table impose d'autres fichiers que ceux listés : `src/core/access/catalog.ts` (toute méthode doit y être déclarée, `:349-358`), `src/backend/modules/sync/recovery-fields.ts` (une entrée par méthode, ex. `imports.revert` `:164`, sinon « undeclared » aux essais de capture), `src/core/journal/action-labels.ts` (libellé du journal), `src/backend/modules/access/service.ts` (liste des méthodes `imports.*` `:203`, `:1259-1345`), `src/backend/modules/imports/index.ts` (`tableScopes` de la nouvelle table, `:44-47`), `tests/unit/migrations-frozen.test.ts` (empreinte de `imports.0002`, `:119`), `docs/CONTRACTS.md`. Cinq de ces fichiers sont déjà attribués à **P1a** (actif, fiche `P1a-partage.md`) | grep ci-contre ; fiche P1a lignes 19-37 | Les ajouter à la liste ; séquencer après P1a (voir dépendances) |
| 2 | moyenne | La mission dit « méthode simple recommandée », mais la configuration finance a été **retirée de `builtin.simple`** (R-06, `registre` UC18.exemple-finance) ; `finance.spec.ts` construit sa méthode d'essai avec `withRecommendedFinance` (`finance.spec.ts:17-31`) | `recommended.ts`, `finance.spec.ts` | Dire : « méthode d'essai créée comme dans `finance.spec.ts` (`withRecommendedFinance`) » |
| 3 | moyenne | **Réimport = doublons possibles** si l'essai mappe « n° d'engagement » sur `ref` : la valeur n'est jamais une référence Project OS (`B-n`) → `unknown_ref` à chaque fois, objet créé avec une nouvelle référence (`plan.ts:207-219`) ; le rapprochement ne repose alors que sur le titre | `plan.ts:200-220` | Le fichier d'essai doit mapper « libellé » → titre et laisser le n° d'engagement en colonne exclue ou dans un champ texte ; l'essai mesure l'ambiguïté (doublons de libellé) et écrit la limite. Ne pas qualifier cela d'« hypothèse » : c'est lu ; seul le résultat de bout en bout est à prouver |
| 4 | faible | Mission longue pour « 1 à 3 % » : 500-800 lignes + 3 méthodes + e2e CSV et XLSX + guide. Estimation 2-4 h plausible pour le seul moteur, juste pour l'ensemble avec les fichiers de l'item 1 (≈ 700-1 000 lignes [H]) | — | Fixer P4a = table + 3 méthodes + barre + essai CSV ; XLSX en second temps si le budget l'exige (la lecture XLSX est déjà testée par H) |
| 5 | faible | Option plus légère non étudiée : sans nouvelle table ni méthode, enregistrer les **noms d'en-têtes** dans `settings` du lot (champ facultatif) et proposer « Reprendre les correspondances du dernier import » depuis `imports.list/get`. Évite items 1 (catalog, recovery-fields, journal, migration, tableScopes) mais touche `imports.ts` et `service.ts` (`confirmedSettings` `:963`), que le cadrage veut laisser intacts | `service.ts:963-970` | À signaler à la coordination ; la table reste préférable si on veut nommer et gérer plusieurs correspondances. Non bloquant |
| 6 | faible | Pas d'écriture sur le sens des sommes : valeurs « 0 » vs cellule vide dans l'export (champ vide ≠ 0 dans les totaux, `budget.ts` « valeurs vides » expliquées) | `budget.ts` | Le fichier d'essai contient une cellule vide ; l'essai vérifie l'explication affichée |

## Non vérifié
- Aucune exécution : le réimport, la lecture XLSX de cellules monétaires et le rendu des totaux restent des lectures de code.
- Le contenu des branches autres que par `git grep` (seuls `src`/`tests` fouillés).
- État réel des responsables DATA/ODB (celui du registre, non recontrôlé).

## Mission corrigée (≤ 1 500 caractères)

> **P4a-BUDGET** (session neuve, périmètre étroit). Rendre l'import réutilisable et prouver le parcours budget (RC-13, plan v1 point 4). (1) Correspondances **enregistrées par nom de colonne** : table `import_mappings` (migration additive `imports.0002`) par projet et type d'objet : nom, noms d'en-têtes normalisés → cible, `valueMappings`, feuille, encodage, séparateur. Méthodes additives `imports.mappings.list/save/delete` (déclarées dans le catalogue, `recovery-fields`, journal, `tableScopes`). Assistant, étape « Correspondances » : « Enregistrer sous… / Appliquer… » ; l'application convertit les noms en `settings.mapping` par index ; en-tête manquant ou nouveau = signalé, jamais deviné. `buildPlan`, `service.ts`, `mapping.ts` inchangés. (2) **Essai de bout en bout** sur le produit assemblé avec un fichier fabriqué aux colonnes génériques (n° d'engagement, libellé, budget voté, engagé, mandaté ; CSV `;` Windows-1252, cellule vide, montants « 1 234,56 € ») sur une méthode d'essai `withRecommendedFinance` : import avec correspondance enregistrée → écran Budget (totaux, écart, alerte préventive) → second export modifié, correspondance réappliquée → mises à jour (rapprochement par libellé) → annulation du lot. Aucun nom de logiciel, aucune règle Exempleville. Limites à écrire : pas de somme de plusieurs lignes, rapprochement par titre. XLSX : essai si le budget le permet. Preuves : commandes et sorties des essais unitaire, intégration, e2e, typecheck, lint:boundaries. Pas de suite complète.

## Fichiers (liste corrigée)

**Nouveaux** : `src/core/imports/saved-mappings.ts`, `src/backend/modules/imports/mappings.ts`, `src/renderer/features/imports/SavedMappingBar.tsx`, `tests/unit/imports-saved-mappings.test.ts`, `tests/integration/imports-saved-mappings.test.ts`, `tests/e2e/budget-import.spec.ts`, `tests/fixtures/budget/`, `docs/chantiers/P4-BUDGET.md`.

**Partagés (minimaux, à accorder par la coordination)** :

| Fichier | Responsable | Remarque |
|---|---|---|
| `src/core/contracts/api/imports.ts` | H clos / DATA / ODB | additif |
| `src/backend/modules/imports/{migrations,index}.ts` | H / DATA | `index.ts` : handlers + `tableScopes` |
| `src/renderer/features/imports/{ImportWizard.tsx,imports.css}` | H / DATA | une barre |
| `src/core/access/catalog.ts` | **P1a (actif)** | 3 lignes `imports.mappings.*` |
| `src/backend/modules/sync/recovery-fields.ts` | **P1a** | 3 entrées |
| `src/core/journal/action-labels.ts` | **P1a** | libellés |
| `tests/unit/migrations-frozen.test.ts` | **P1a** | empreinte `imports.0002` |
| `src/backend/modules/access/service.ts` | **P1a** / IDENTITE | liste des méthodes `imports.*` (à confirmer) |
| `docs/CONTRACTS.md`, `REGISTRE_RESPONSABILITES.md` | COORD | ligne `UC06.correspondances-enregistrees` |
| `docs/guide/10-import.md` | S / COORD | paragraphe |

À ne pas toucher : `service.ts` (imports), `plan.ts`, `mapping.ts`.

## Dépendances et estimation
- **Lancer après l'intégration de P1a** (mêmes fichiers `catalog.ts`, `recovery-fields.ts`, `action-labels.ts`, `migrations-frozen.test.ts`) ; sinon passages sérialisés accordés par la coordination (CTRL-5).
- Estimation [H] : 700-1 000 lignes avec essais, 3-5 h d'agent, 1-3 % du quota.

## Décisions
- D1 (portée par projet et type), D2 (pas de clé comptable), D3 (pas de somme), D4 (logiciel financier ouvert) : recommandations du cadrage **confirmées**, non bloquantes.
- D5 devient une **séquence de coordination** : P1a d'abord. Pas une décision du propriétaire.
- À trancher par la coordination (non bloquant) : table dédiée (recommandé) ou noms d'en-têtes dans les paramètres du lot (problème 5).

**`peut_demarrer_sans_decision` : oui** — aucune décision du propriétaire n'est nécessaire ; condition de coordination : P1a intégrée (ou passages sérialisés) avant le lancement.
