# Cadrage P4-BUDGET — budget par fichier (export financier → prévu, engagé, réalisé)

Lecture seule (aucun test lancé, aucune exécution). Base : `claude/scr-integration` (`52d7312`). Légende : **[V]** vérifié dans le code lu, **[H]** hypothèse, **[P]** proposition, **[O]** point ouvert.

## 1. Décisions du propriétaire citées

- **RC-13** : « je ne vois pas d'outil pour toutes les partie budget » (`docs/revue/RECADRAGE_2026-10-25.md:59`).
- **RC-11** : « je vais pas intégré un outil dans mon outil qui me concurrence » (Planview, Clarity… ; pas de connecteur « portefeuille »).
- **Lecture [C]** du recadrage : « famille budget, achats et ressources ajoutée à la liste (voie fichiers recommandée) ».
- **Plan V1 recadrée** (`PLAN_V1_RECADREE_2026-10-25.md:16`), ligne 4 : essai de bout en bout, export CSV ou XLSX → prévu/engagé/réalisé, **correspondance de colonnes enregistrée**, 1 à 3 % du quota.
- **RC-1** (« j'ai vu trop grand pour mon budget ») : tranche minimale, sessions économiques.
- **CLAUDE.md** : aucun logiciel financier câblé (son nom est un point ouvert) ; pas de second import (CH-06/CH-12).

## 2. Existe déjà

| Fonction | Preuve |
|---|---|
| Une ligne budgétaire **est un objet** d'un type de trait `cost` ; montants = champs `number` désignés par `modules.finance.budget` | `src/core/contracts/api/finance.ts:3-12,24-31` ; `src/core/finance/config.ts:73-74` |
| Totaux prévu/engagé/réalisé, écarts, ventilations, **alerte préventive** (`warningRatio`), dépassement par ligne, enveloppe, explications ; lignes annulées exclues | `src/core/finance/budget.ts:73-236` |
| Écran Budget, encart cockpit, configuration d'exemple (`ligne_budgetaire`, `montant_prevu/engage/realise`, seuil 90 %) | `src/renderer/features/finance/BudgetTab.tsx`, `BudgetCockpitCard.tsx` ; `src/core/finance/recommended.ts:19-60` |
| Import CSV (encodage/séparateur auto) et XLSX (feuille simple) ; correspondances **proposées** par libellé et synonymes ; aperçu sans écriture, empreinte, exécution transactionnelle, **lots tracés, annulation d'un lot** | `src/core/imports/mapping.ts:35-72` ; `src/core/contracts/api/imports.ts:6-9,106-135` ; `src/backend/modules/imports/service.ts` ; `migrations.ts:5-50` |
| Conversion des montants français (« 1 234,56 € », espaces insécables, `1.234,56`) ; pourcentages et textes refusés ligne par ligne | `src/core/domain/values.ts:19-44` (via `convert.ts:161-163`) |
| Rapprochement avec les objets existants (référence Project OS, sinon titre) et décision par ligne créer/mettre à jour/ignorer | `src/core/imports/plan.ts:133-246` |
| Tableur d'échange (connecteur CF) avec correspondance colonne↔champ **enregistrée par nom de colonne** | `src/core/contracts/api/connectors.ts:55-82` |

**Verdict [V]** : l'import actuel peut déjà remplir prévu/engagé/réalisé si la méthode du projet a un type `cost` configuré. Le budget se recalcule à partir des objets importés, rien à écrire côté calcul.

## 3. Manque

1. **Correspondance de colonnes enregistrée dans l'import : absente [V].** `settings.mapping` est un tableau **par index**, jamais conservé (`plan.ts:80-85` ; `imports.ts:55-60`). Les lots gardent les `settings` de l'import passé (`migrations.ts:21`) mais rien ne les réapplique. La revue EC-58 le confirme : « Aucune correspondance enregistrée par nom dans l'import » (branche CF, `docs/chantiers/controle/revues/2026-10-01-verification-EC58.md:38`). Chaque export mensuel obligerait à refaire la correspondance.
2. **Essai de bout en bout budget absent [V]** : `tests/e2e/finance.spec.ts` et `tests/e2e/imports.spec.ts` existent séparément ; aucun test ne relie import → Budget (recherche ci-dessous).
3. **Rapprochement par clé de l'export financier : absent [V].** Une cible `ref` ne rapproche qu'avec la référence Project OS ; une référence inconnue donne `unknown_ref` et la valeur d'origine ne va que dans la provenance (`plan.ts:207-219`). Réimporter un export mis à jour dépend donc du titre (ambigu si doublons, `plan.ts:212-215`). **[H]** à prouver par l'essai.
4. **Plusieurs lignes d'export pour une ligne budgétaire (somme)** : absent [V] ; non demandé par le propriétaire.

**Réutilisation écartée : le tableur d'échange (CF).** Il est bidirectionnel : sa colonne d'identifiants est la référence Project OS, qu'il **écrit dans le fichier** (`src/core/connectors/spreadsheet.ts:1033-1036`) ; le mode « entrant, lecture seule » est réservé aux sources réseau (`connectors.ts:68-76`). Il réécrirait l'export du système financier. Ne pas l'utiliser, ne pas le recopier. Son idée (enregistrer par **nom** de colonne, `columnIndex` nom exact puis normalisé, `spreadsheet.ts:163`) est reprise, pas son code.

Commandes de recherche : `git grep -n -i -E "importProfile|mappingPreset|saved.?mapping|correspondances? enregistr|import_profiles|import_templates"` sur `HEAD`, `origin/claude/chantier-{cf-connecteurs,e-risques-budget,h-import}` (sans résultat utile) ; `grep -rn -i mapping src` ; `git ls-remote --heads origin | grep -i -E "budget|financ|bud|mapp|csv|xlsx|compta|erp"` (seule branche : `claude/chantier-e-risques-budget`).

## 4. Branches non intégrées pertinentes

- `claude/chantier-e-risques-budget` (84 commits hors tête ; ancêtre ancien du module budget, déjà intégré `e64cd5b` selon le registre) : rien de plus que la base. Pas de reprise.
- `claude/chantier-h-import` (141), `claude/chantier-cf-connecteurs` (3 ; dernier : note de pause `9c7c513f`) : aucune correspondance enregistrée d'import.
- **Limite** : le clone n'a que 2 branches `origin/*` (la consigne annonce 127). J'ai listé les 152 têtes distantes par `ls-remote` et cherché par nom ; je n'ai récupéré et fouillé le contenu que de 4 branches (dont `devin/r-imports-ton`, sans rapport).

## 5. Mission proposée (≤ 1500 caractères)

> **Mission P4-BUDGET (session neuve Sonnet, périmètre étroit).** Rendre l'import réutilisable et prouver le parcours budget. (1) Correspondances **enregistrées par nom de colonne** : table `import_mappings` (migration additive `imports.0002`), propriété du projet et du type d'objet, contenant nom, noms d'en-têtes normalisés → cible, `valueMappings`, feuille, encodage, séparateur. Méthodes `imports.mappings.list/save/delete` (additives). Dans l'assistant d'import (étape « Correspondances »), une barre « Enregistrer sous… / Appliquer… » : l'application convertit les noms en `settings.mapping` par index ; en-tête manquant ou nouveau = signalé, jamais deviné. `buildPlan` ne change pas. (2) **Essai de bout en bout** sur le produit assemblé, avec un fichier de test fabriqué aux colonnes génériques (n° d'engagement, libellé, budget voté, engagé, mandaté ; CSV `;` en Windows-1252 et XLSX) : projet de méthode simple recommandée → import avec correspondance enregistrée → écran Budget (totaux, écart, alerte préventive) → second export modifié, correspondance réappliquée → mises à jour → annulation du lot. Aucun nom de logiciel, aucune règle Exempleville. Limites à écrire : pas de somme de plusieurs lignes, rapprochement par référence/titre. Preuve : tests unitaires + intégration + e2e (commandes et sorties), captures, mise à jour du registre et du guide `docs/guide/10-import.md`. Pas de suite complète.

(≈1 480 caractères.)

## 6. Fichiers à attribuer / partagés à risque

**À attribuer (nouveaux, sans conflit)** : `src/core/imports/saved-mappings.ts` (nommage, application par noms, pur) ; `src/backend/modules/imports/mappings.ts` ; `src/renderer/features/imports/SavedMappingBar.tsx` ; `tests/unit/imports-saved-mappings.test.ts`, `tests/integration/imports-saved-mappings.test.ts`, `tests/e2e/budget-import.spec.ts` ; `tests/fixtures/budget/` (export fabriqué) ; fiche `docs/chantiers/P4-BUDGET.md`.

**Partagés à risque (modifs minimales : quelques lignes)**

| Fichier | Responsable (registre) | État |
|---|---|---|
| `src/core/contracts/api/imports.ts` | H (`UC06.lecture-conversion`) ; ajouts ODB/DATA | H clos ; DATA, ODB « actif » (domaine endormi) |
| `src/backend/modules/imports/migrations.ts`, `index.ts` | H ; `index.ts` transféré à DATA (`UC06.access-tables`) | H clos ; DATA actif |
| `src/renderer/features/imports/ImportWizard.tsx`, `imports.css` | H puis DATA (`UC06.access-tables`) | DATA actif |
| `src/backend/modules/imports/service.ts` | H / DATA | **ne pas toucher** (1352 lignes) |
| `src/core/imports/plan.ts`, `mapping.ts` | H (clos) | **ne pas toucher** (sauf décision D2) |
| `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` | COORD | inscrire une ligne `UC06.correspondances-enregistrees` |

La procédure CTRL-5 (`PROCEDURE.md`) s'applique avant lancement : inscription au registre, contrôle des chevauchements avec DATA/ODB, qui ne sont pas à réveiller (modifs additives, hors `service.ts`).

## 7. Décisions requises

| # | Question | Recommandation | Bloquant |
|---|---|---|---|
| D1 | Portée d'une correspondance enregistrée : par projet et type, ou partagée par l'espace ? | **Par projet et type** (cohérent avec RC-16 : droits du projet) ; copie entre projets plus tard | non |
| D2 | Ajouter un champ « clé comptable » à la ligne budgétaire et rapprocher dessus (touche `plan.ts`, configuration d'exemple) ? | **Reporter** : l'essai mesure d'abord si titre/référence suffit pour le réimport ; sinon tranche suivante | non |
| D3 | Sommer plusieurs lignes d'export pour une ligne budgétaire ? | **Non** en V1 (pré-agréger dans le tableur) | non |
| D4 | Nom du logiciel financier | Reste **ouvert** ; le chantier est générique | non |
| D5 | Attribution des fichiers partagés (DATA/ODB endormis, H clos) à la session P4-BUDGET, inscrite au registre | **Oui**, par COORD/ORCH, modifications additives | oui (formalité avant lancement, pas une décision métier) |

`peut_demarrer_sans_decision` : **oui**, avec les valeurs recommandées D1–D4 ; D5 est une inscription au registre à faire au lancement.

## 8. Dépendances, estimation, risques

- **Dépendances** : aucun chantier à intégrer avant (budget et import sont dans l'assemblage). Indépendant de P1-PARTAGE et P2-COMM. Le Studio doit permettre un type `cost` dans la méthode du projet d'essai ; sinon utiliser la méthode simple recommandée (`src/core/finance/recommended.ts`) **[H : à confirmer sur la version fournie]**.
- **Estimation [H]** : ~500-800 lignes code et tests, 2-4 h d'agent, 1-3 % du quota (plan V1).
- **Risques** : (a) lecture XLSX des cellules numériques et formatées en euros non prouvée pour les montants → l'essai la couvre ; (b) conflit d'édition de `ImportWizard.tsx` si DATA/ODB reprennent ; (c) en-têtes d'export qui changent de libellé d'un mois à l'autre → signalé, correspondance à refaire (limite assumée) ; (d) fichier d'essai fabriqué : ne prouve pas la compatibilité avec le logiciel réel de l'organisation (point D4) ; (e) rapprochement par titre ambigu (D2).

## 9. Auto-critique

- *« Manque » réellement absent ?* J'ai cherché le mot-clé dans `src`, `HEAD` et 3 branches historiques, mais pas dans les 152 têtes distantes (limite écrite §4). Risque résiduel faible : le registre n'a aucune ligne « correspondance enregistrée » pour l'import.
- *Second import ?* Non : `buildPlan`, `service.ts`, `mapping.ts` restent intacts ; le chantier n'ajoute que le stockage et l'application par noms. Le tableur CF est écarté avec preuve (`spreadsheet.ts:1033-1036`), pas par préférence.
- *Fidélité aux RC.* RC-13 et la ligne 4 du plan sont citées à la lettre ; rien n'est inventé sur le logiciel financier ni sur Exempleville. Corrigé : le « Manque 3 » est resté **[H]** (je n'ai pas exécuté le réimport).
- *Fichiers complets ?* Ajout de la fiche chantier, du registre et du guide `10-import.md` ; `docs/guide/06-risques-budget.md` à vérifier par la session si l'écran change (il ne devrait pas).
- *Limite.* Aucune exécution : tous les « [V] » sont des lectures de code, pas des résultats de test.
