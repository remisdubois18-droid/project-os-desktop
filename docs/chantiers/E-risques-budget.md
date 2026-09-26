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

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — étape 1 (session E) : base constatée verte (`npm run verify` : 167 tests, 10 e2e). Contrats `risks.*`
  (3 méthodes) et `finance.*` (6 méthodes) ; logique pure `src/core/risks` (bloc `modules.risks`, registre et matrice
  calculés sur la même sélection, niveaux par seuils) et `src/core/finance` (bloc `modules.finance`, budget expliqué,
  charge par période) ; configurations recommandées ; backend (`finance.0001_capacities`). Vérifié :
  `npm run typecheck`, `npm run lint:boundaries`, `npx vitest run tests/unit/risks.test.ts tests/unit/finance.test.ts`
  (29 tests). Reste : intégration API, interface, e2e.
