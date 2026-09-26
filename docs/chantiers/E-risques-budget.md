# Chantier E — Risques ; budget, achats, ressources et charge

- **Branche** : `claude/chantier-e-risques-budget` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-17 (risques), UC-18 (budget, achats, ressources, charge)
- **Dépend de** (lecture seule) : objets et workflows du noyau, champs calculés et correspondances d'options
  (`formula`, `lookup` : UC-11), contrôles, traits `risk` et `cost`, cockpit (lecture)

## Principes (décidés par la coordination)

- **Un risque et une ligne budgétaire sont des objets** de types configurés (traits `risk`, `cost`) : même identifiant
  dans les listes, l'historique, le cockpit. **Cotation, traitement et statut sont configurables** (UC-17) : la
  cotation s'appuie sur des champs à options et des champs calculés (formules du noyau), le traitement sur des champs,
  le statut sur le workflow du type. Rien de ce vocabulaire n'est codé.
- Chaque module lit sa configuration dans son bloc de méthode (`modules.risks`, `modules.finance`) : quels types,
  quels champs jouent quel rôle (probabilité, impact, criticité ; montants prévu/engagé/réalisé ; charge et capacité),
  quels seuils. Sans bloc, le module indique clairement qu'il n'est pas configuré pour la méthode.
- **Les calculs sont visibles** (UC-18) : chaque total affiché dit comment il est obtenu (« somme du champ Montant
  engagé des lignes non annulées »), pour pouvoir le vérifier ; une organisation étend son modèle dans le Studio.
- Ressources et charge : faute de comptes (UC-36, arbitrage A5), une ressource est la valeur d'un champ « personne » ;
  la capacité est saisie dans le module ; c'est une hypothèse réversible à documenter.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/risks.ts`, `src/core/contracts/api/finance.ts`
- `src/core/risks/**`, `src/core/finance/**` (logique pure : schémas des blocs de configuration, matrice, agrégats,
  configuration recommandée pour une méthode)
- `src/backend/modules/risks/**`, `src/backend/modules/finance/**`
- `src/renderer/features/risks/**`, `src/renderer/features/finance/**`
- `tests/unit/{risks,finance}*.test.ts`, `tests/integration/{risks,finance}*.test.ts`, `tests/e2e/{risks,finance}.spec.ts`
- `docs/chantiers/E-risques-budget.md`

Ne pas modifier les méthodes fournies : proposer dans `src/core/risks/` et `src/core/finance/` la configuration
recommandée (types, workflows, champs, formules, bloc de module) ; la coordination l'ajoutera à `builtin.simple`
(nouvelle version). Les tests créent une méthode de test par l'API.

## Résultats attendus

1. **Risques** (UC-17) : onglet « Risques » du projet avec **registre** (liste des risques, cotation, niveau, traitement,
   statut) et **matrice** probabilité × impact (effectifs par case, niveaux colorés **et** étiquetés, clic = fiche du
   risque) ; registre et matrice affichent **les mêmes risques** (même filtre, même identifiant) ; évolution de la
   cotation visible dans l'historique de l'objet.
2. **Budget et achats** (UC-18) : onglet « Budget » : totaux prévu / engagé / réalisé, écarts et alertes de
   dépassement, ventilation par catégorie et par statut (le cycle d'achat est le workflow du type : demande →
   commande → réception → paiement, configurable), explication de chaque calcul.
3. **Ressources et charge** (UC-18) : charge par ressource et par période à partir des objets (champ de charge,
   responsable, dates), capacité saisie, surcharge signalée.
4. Configuration recommandée (types, champs, formules, blocs) prête à intégrer dans la méthode fournie.

## Critères de validation

- Unitaires : cotation et niveaux, cases de la matrice, agrégats budgétaires (valeurs vides, annulations), charge
  par période, validation des blocs de configuration.
- Intégration : cycle via l'API sur une méthode de test ; cohérence registre/matrice ; totaux recalculés après
  modification et transition ; persistance après réouverture.
- e2e `risks.spec.ts` et `finance.spec.ts` : méthode de test créée par l'API ; créer des risques → même risque dans le
  registre et la matrice, cotation modifiée → case mise à jour ; lignes budgétaires → totaux et dépassement affichés
  avec leur explication ; charge d'une ressource au-delà de sa capacité signalée ; fermer/relancer : conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Aucune n'est bloquante : chaque point a un contournement dans le module.

| Id | Demande | Contexte et proposition | Contournement actuel |
|---|---|---|---|
| E-1 | Intégrer la configuration recommandée dans `builtin.simple` (nouvelle version) | `withRecommendedRisks(withRecommendedFinance(def))` (`src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`) ajoute : type `risque` (préfixe `RQ`, trait `risk`, workflow `risque`, criticité calculée par `lookup` × `lookup`, alerte « plan si en traitement »), type `ligne_budgetaire` (préfixe `B`, trait `cost`, workflow `achat` : Demandée → Commandée → Réceptionnée → Payée / Annulée, montants, reste à engager calculé), champ projet `enveloppe_budgetaire`, champ `charge` sur le type `action`, blocs `modules.risks` et `modules.finance`. **Échelles, seuils (1/4/8/12), catégories et seuil d'alerte de 90 % sont des exemples**, à valider par un humain. Aucune vue ajoutée (l'onglet du module est le registre, cf. C-1). Validité vérifiée sur toutes les méthodes fournies (`tests/unit/risks.test.ts`) | Tests et e2e sur une méthode de test créée par l'API |
| E-2 | Libellés d'historique du module Finance | Les capacités sont tracées avec `entityKind: 'finance_capacity'`, action `finance.capacity_set`, `data.summary` (« Capacité de Alice : 5 par période »). Ajouter `finance: 'budget et charge'` à `MODULE_LABELS` (`features/projects/history-text.ts`) et `finance_capacity: 'Capacité'` aux libellés du journal (`backup/audit.ts`) | Le résumé s'affiche déjà ; seule la colonne « action »/« genre » montre la clé technique |
| E-3 | Studio : saisie des blocs `modules.risks` et `modules.finance` | Le Studio conserve les blocs mais ne les édite pas. `risks.validateConfig` et `finance.validateConfig` acceptent `{ block, definition }` et renvoient des problèmes avec chemins (`modules.risks.types.0.impactField`) : utilisables par la simulation (UC-12) et la publication | Blocs saisis par import de pack ou par l'API ; un bloc invalide est signalé dans l'onglet |
| E-4 | Cockpit (UC-15) : risques critiques et dépassements budgétaires | Proposition : deux encarts lisant `risks.register` (niveau le plus élevé) et `finance.budget` (`alerts` de niveau `danger`) | Informations disponibles dans les onglets Risques et Budget |
| E-5 | Ressources et comptes (UC-36, A5) | Hypothèse réversible : ressource = valeur libre d'un champ `person` (comparée après suppression des espaces de bord) ; table `finance_capacities (project_id, resource)`. Quand les comptes existeront, une migration `finance.0002` rattachera les capacités à l'identifiant d'acteur | Noms libres, homonymes ou fautes de frappe = ressources distinctes |
| E-6 | Niveau de risque utilisable dans les vues génériques | Le niveau est calculé par le module (seuils du bloc) et n'est pas un champ : il n'apparaît pas dans les vues Liste/Kanban. Option : un champ `enum` calculé par `if` imbriqués dans la méthode, ou une colonne de vue « calculée par module » dans le contrat des vues | Niveau visible dans l'onglet Risques (registre et matrice) |

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — étape 1 (session E) : base constatée verte (`npm run verify` : 167 tests, 10 e2e). Contrats `risks.*`
  (3 méthodes) et `finance.*` (6 méthodes) ; logique pure `src/core/risks` (bloc `modules.risks`, registre et matrice
  calculés sur la même sélection, niveaux par seuils) et `src/core/finance` (bloc `modules.finance`, budget expliqué,
  charge par période) ; configurations recommandées ; backend (`finance.0001_capacities`). Vérifié :
  `npm run typecheck`, `npm run lint:boundaries`, `npx vitest run tests/unit/risks.test.ts tests/unit/finance.test.ts`
  (29 tests). Reste : intégration API, interface, e2e.
- 2026-09-26 — étape 2 : tests d'intégration `tests/integration/risks.test.ts` (8) et `finance.test.ts` (6) sur une
  méthode de test créée par l'API (cycle, cohérence registre/matrice, recalculs après modification et transition,
  capacités tracées, projet clôturé refusé, persistance après réouverture). Vérifié : `npm test` (210 tests).
- 2026-09-26 — étape 3 : interface (onglets « Risques », « Budget », « Charge ») et e2e `risks.spec.ts` (2 parcours),
  `finance.spec.ts` (1 parcours) avec fermeture/relance. Ajustements issus des e2e : vues de liste recommandées
  retirées (doublon d'onglet, cf. C-1), transition « Annuler » renommée « Annuler l’achat » (confusion avec le bouton
  de fermeture de la fiche), tables sans débordement horizontal ; capacités tracées sous `entityKind: 'finance_capacity'`
  pour que l'historique du projet affiche le résumé.
- 2026-09-26 — étape 4 : fusion de `origin/claude/cool-curie-c6snmd` (`beae771`, phases/jalons/clôture) sans conflit ;
  test ajouté : configuration recommandée valide sur toutes les méthodes fournies, dont `builtin.phases`.
  Vérifié : `npm run verify` (24 fichiers, 217 tests + 14 e2e, tous verts), `npm run licenses` (code 0), puis `npm test`
  (218 tests).

## Compte rendu final (2026-09-26)

**Statut honnête** : UC-17 et UC-18 **réalisés et vérifiés sur la branche du chantier** (qui contient la dernière
coordination `beae771`). Ce n'est **pas encore « intégré »** au sens de `CONTRACTS.md` §6 : la coordination doit
fusionner et relancer `npm run verify` sur l'assemblage.

### UC couverts

| UC | Réalisé | Preuve |
|---|---|---|
| UC-17 Risques | Onglet « Risques » (types de trait `risk`) : matrice probabilité × impact (effectif par case, niveau **écrit** et coloré, criticité de la case, références cliquables → fiche), liste « non cotés », légende des seuils, registre (réf., statut du workflow, cotation, criticité, niveau, propriétaire, champs de traitement), sélection « ouverts / tous » commune aux deux, explications de calcul. Cotation = champs `enum` + champ calculé (formule du noyau) ; niveaux = seuils du bloc `modules.risks` ; statut = workflow du type ; évolution de la cotation dans l'historique de l'objet | `tests/unit/risks.test.ts` (15), `tests/integration/risks.test.ts` (8), e2e `risks.spec.ts` (2) |
| UC-18 Budget, achats | Onglet « Budget » (types de trait `cost`) : totaux prévu / engagé / réalisé, écarts, enveloppe de la fiche projet, alertes (dépassement de ligne, du total, de l'enveloppe, seuil préventif, engagé sans prévu), lignes, ventilation par catégorie et par état du cycle d'achat ; **chaque total affiche sa règle de calcul** (champ, lignes retenues, valeurs vides comptées pour 0, annulées exclues) | `tests/unit/finance.test.ts`, `tests/integration/finance.test.ts`, e2e `finance.spec.ts` |
| UC-18 Ressources, charge | Onglet « Charge » (si `modules.finance.workload`) : charge par ressource et par semaine/mois, répartie au prorata des jours calendaires, charge non planifiée, capacité saisie et tracée, surcharge signalée par texte, marque et couleur | mêmes fichiers |

### Fichiers

- Contrats : `src/core/contracts/api/risks.ts` (`risks.config`, `risks.validateConfig`, `risks.register`),
  `src/core/contracts/api/finance.ts` (`finance.config`, `validateConfig`, `budget`, `workload`, `capacities`, `setCapacity`).
- Logique pure : `src/core/risks/{config,register,recommended,index}.ts`,
  `src/core/finance/{config,budget,workload,format,recommended,index}.ts`.
- Backend : `src/backend/modules/risks/index.ts` (aucune table), `src/backend/modules/finance/{index,service,migrations}.ts`
  (migration `finance.0001_capacities`, table `finance_capacities`).
- Interface : `src/renderer/features/risks/{index.tsx,RisksTab.tsx,risks.css}`,
  `src/renderer/features/finance/{index.tsx,BudgetTab.tsx,WorkloadTab.tsx,finance.css}`.
- Tests : `tests/unit/{risks,finance}.test.ts`, `tests/integration/{risks,finance}.test.ts`, `tests/e2e/{risks,finance}.spec.ts`.
- Aucun fichier partagé modifié ; aucune dépendance ajoutée.

### Commandes exécutées et résultats

- `npm run verify` après fusion de la coordination : typecheck et frontières conformes, 217 tests unitaires/intégration,
  14 parcours e2e Electron (dont 3 du chantier), tous verts. `npm run licenses` : code 0. `npm test` final : 218 tests verts.
- Captures : `test-results/screens/e01-risques-matrice.png`, `e02-risques-tous.png`, `e03-budget.png`, `e04-charge.png`
  (non versionnées).

### Limites

- Les méthodes fournies n'ont ni type `risk` ni type `cost` : les onglets n'apparaissent qu'avec une méthode configurée
  (demande E-1). Sans bloc `modules.risks`/`finance`, l'onglet indique clairement que le module n'est pas configuré.
- Échelles, seuils, catégories, seuil d'alerte et cycle d'achat recommandés sont des **exemples**, non validés
  métier. Aucune règle Exempleville.
- Un seul type de risque est affiché à la fois (sélecteur si plusieurs) : la matrice a besoin d'axes communs.
- Si la criticité est un champ saisi sans formule, les cases de la matrice ne sont pas classées (niveau des risques,
  lui, affiché).
- Ressource = texte libre d'un champ personne (E-5) ; capacité constante par période (pas de calendrier, de congés ni
  de capacité par période datée).
- Montants sans devise multiple ni TVA ; arrondi au centime.
- Navigation clavier de la matrice par tabulation sur les références (pas de déplacement par flèches entre cases).
- Studio : les blocs de module ne sont pas encore éditables par formulaire (E-3).

### Questions ouvertes

- Valider les échelles et seuils d'exemple avant intégration dans `builtin.simple` (décision humaine).
- Modèle de ressources et comptes (A5 / UC-36) : conditionne l'évolution de la charge.
- Souhaite-t-on les risques critiques et les dépassements au cockpit (E-4) ?

