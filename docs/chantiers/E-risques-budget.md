# Chantier E — Risques ; budget, achats, ressources et charge

- **Branche** : `claude/chantier-e-risques-budget` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-17 (risques), UC-18 (budget, achats, ressources, charge), UC-15 (encarts « Risques principaux » et
  « Budget » du tableau de bord, écrits dans les dossiers du chantier ; réponse CTRL-6)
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

**Suites constatées sur l'assemblage (relance 2, 2026-09-27)** : E-1 fait (`builtin.simple` 1.4.0/1.5.0,
`builtin.phases` 1.1.0/1.2.0, valeurs figées identiques à `recommended.ts`, vérifié par comparaison) ; E-2 fait ; E-4
fait (encarts `RisksCockpitCard`, `BudgetCockpitCard` ajoutés par la coordination dans mes dossiers) ; **E-3 relève
du chantier G** (fiche G, résultat 3 « Blocs de modules ») : je ne le reprends pas — la ligne « E-3 retenue pour une
vague ultérieure » de `chantiers/README.md` est à mettre à jour (E-9) ; E-5 attend A5 ; E-6 non retenue.

| Id | Demande | Contexte et proposition | Contournement actuel |
|---|---|---|---|
| E-1 | Intégrer la configuration recommandée dans `builtin.simple` (nouvelle version) | `withRecommendedRisks(withRecommendedFinance(def))` (`src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`) ajoute : type `risque` (préfixe `RQ`, trait `risk`, workflow `risque`, criticité calculée par `lookup` × `lookup`, alerte « plan si en traitement »), type `ligne_budgetaire` (préfixe `B`, trait `cost`, workflow `achat` : Demandée → Commandée → Réceptionnée → Payée / Annulée, montants, reste à engager calculé), champ projet `enveloppe_budgetaire`, champ `charge` sur le type `action`, blocs `modules.risks` et `modules.finance`. **Échelles, seuils (1/4/8/12), catégories et seuil d'alerte de 90 % sont des exemples**, à valider par un humain. Aucune vue ajoutée (l'onglet du module est le registre, cf. C-1). Validité vérifiée sur toutes les méthodes fournies (`tests/unit/risks.test.ts`) | Tests et e2e sur une méthode de test créée par l'API |
| E-2 | Libellés d'historique du module Finance | Les capacités sont tracées avec `entityKind: 'finance_capacity'`, action `finance.capacity_set`, `data.summary` (« Capacité de Alice : 5 par période »). Ajouter `finance: 'budget et charge'` à `MODULE_LABELS` (`features/projects/history-text.ts`) et `finance_capacity: 'Capacité'` aux libellés du journal (`backup/audit.ts`) | Le résumé s'affiche déjà ; seule la colonne « action »/« genre » montre la clé technique |
| E-3 | Studio : saisie des blocs `modules.risks` et `modules.finance` | Le Studio conserve les blocs mais ne les édite pas. `risks.validateConfig` et `finance.validateConfig` acceptent `{ block, definition }` et renvoient des problèmes avec chemins (`modules.risks.types.0.impactField`) : utilisables par la simulation (UC-12) et la publication | Blocs saisis par import de pack ou par l'API ; un bloc invalide est signalé dans l'onglet |
| E-4 | Cockpit (UC-15) : risques critiques et dépassements budgétaires | Proposition : deux encarts lisant `risks.register` (niveau le plus élevé) et `finance.budget` (`alerts` de niveau `danger`) | Informations disponibles dans les onglets Risques et Budget |
| E-5 | Ressources et comptes (UC-36, A5) | Hypothèse réversible : ressource = valeur libre d'un champ `person` (comparée après suppression des espaces de bord) ; table `finance_capacities (project_id, resource)`. Quand les comptes existeront, une migration `finance.0002` rattachera les capacités à l'identifiant d'acteur | Noms libres, homonymes ou fautes de frappe = ressources distinctes |
| E-6 | Niveau de risque utilisable dans les vues génériques | Le niveau est calculé par le module (seuils du bloc) et n'est pas un champ : il n'apparaît pas dans les vues Liste/Kanban. Option : un champ `enum` calculé par `if` imbriqués dans la méthode, ou une colonne de vue « calculée par module » dans le contrat des vues | Niveau visible dans l'onglet Risques (registre et matrice) |

| E-7 | Libellé « charge restante » du portefeuille (fichier de F) | `src/core/portfolio/workload.ts` explique « Seule la charge restante compte » : c'est inexact, la charge saisie des objets non terminés est comptée **en entier** (aucun reste à faire calculé). Corrigé dans mon module (relance 2) ; même correction à reporter chez F | Explication corrigée dans l'onglet « Charge » |
| E-8 | Capacité : source de vérité, unité et période (avec F-4 et A5) | Voir « Capacité : cohérence avec le portefeuille » ci-dessous. Point concret : `finance_capacities` ne mémorise ni l'unité ni la période ; si une nouvelle version de méthode passe de « j / semaine » à « h / mois », la capacité saisie est relue dans la nouvelle unité sans avertissement. Proposition (à arbitrer, non réalisée) : migration `finance.0002` ajoutant `unit` et `period`, capacité ignorée et signalée si elles ne correspondent plus | Ne pas changer l'unité ni la période de la charge d'une méthode en cours d'usage |
| E-9 | `chantiers/README.md` : ligne E-3 obsolète | Indiquer « prise en charge par le chantier G » | — |
## Relance 2 (2026-09-27) — règles à valider, capacité, défauts corrigés

Statut : UC-17 et UC-18 sont **intégrés et vérifiés sous Linux** dans l'assemblage (`STATUS.md`). Cette relance ne
change aucun contrat partagé ni aucune méthode fournie ; elle corrige des défauts reproductibles de mes fichiers.

### Inventaire des valeurs fournies par défaut

Source unique : `src/core/risks/recommended.ts` et `src/core/finance/recommended.ts`, **recopiées à l'identique**
(vérifié) dans `builtin.simple` 1.4.0 et 1.5.0 et `builtin.phases` 1.1.0 et 1.2.0 (versions figées : les modifier
exige une nouvelle version de méthode). Légende : **Ex.** = exemple modifiable dans la méthode (Studio, pack, nouvelle
version), **aucune validation métier** ; **Tech.** = règle du module, identique pour toutes les méthodes.

| Domaine | Élément | Valeur fournie | Nature |
|---|---|---|---|
| Risques | Échelle de probabilité | Rare, Possible, Probable, Quasi certain (4 niveaux) | Ex. |
| Risques | Échelle d'impact | Faible, Modéré, Fort, Critique (4 niveaux) | Ex. |
| Risques | Formule de criticité | rang probabilité × rang impact par table de correspondance 1 à 4 (criticité 1 à 16) | Ex. |
| Risques | Niveaux et seuils | Faible ≥ 1, Moyen ≥ 4, Élevé ≥ 8, Critique ≥ 12 ; couleurs vert, jaune, orange, rouge | Ex. |
| Risques | Stratégies de traitement | Réduire, Éviter, Transférer, Accepter | Ex. |
| Risques | Statuts (workflow) | Identifié → En traitement → Clos / Écarté ; « Traiter » exige une stratégie ; clore, écarter, rouvrir exigent un commentaire | Ex. |
| Risques | Contrôle | alerte « un risque en traitement devrait avoir un plan de traitement » (non bloquante) | Ex. |
| Risques | Champs et préfixe | description, propriétaire, plan, échéance du traitement ; références `RQ-n` | Ex. |
| Risques | Probabilité et impact | champs à options ; **l'ordre des options est l'ordre des axes** de la matrice | Tech. |
| Risques | Niveau | le plus élevé dont le seuil est atteint ; seuils strictement croissants ; sous le premier seuil : « non classé » | Tech. |
| Risques | Sans champ de criticité | produit des rangs des options | Tech. |
| Risques | Sélection « ouverts » | états de catégorie « à faire » ou « en cours » ; registre et matrice toujours sur la même sélection | Tech. |
| Risques | Formule incomplète | cases et risques cotés sans criticité **signalés** (relance 2) | Tech. |
| Budget | Catégories | Matériel, Logiciel, Prestation, Moyens internes, Autre | Ex. |
| Budget | Cycle d'achat | Demandée → Commandée (montant engagé requis) → Réceptionnée → Payée (montant réalisé requis) ; « Annuler l'achat » et « Rouvrir » avec commentaire | Ex. |
| Budget | **Alerte préventive** | **90 % du prévu** (engagé ou réalisé) | **Ex. — seuil non approuvé**, à confirmer ou supprimer |
| Budget | Devise | « € » : simple libellé affiché, aucune conversion, aucune distinction HT / TTC | Ex. (libellé) ; Tech. (mono-devise) |
| Budget | Enveloppe | champ projet « Enveloppe budgétaire » comparé aux totaux | Ex. |
| Budget | Champ calculé | « Reste à engager » = prévu − engagé | Ex. |
| Budget | Montants | ≥ 0 dans l'exemple ; préfixe `B-n` | Ex. |
| Budget | Totaux | somme des lignes non annulées ; valeur vide comptée pour 0 **et dite** ; lignes de catégorie « annulé » exclues | Tech. |
| Budget | Dépassement | engagé ou réalisé **strictement** supérieur au prévu (ligne, total, enveloppe) : toujours une alerte | Tech. (définition, pas un seuil) |
| Budget | Engagé ou réalisé sans prévu | alerte d'attention si le type configure un prévu | Tech. |
| Budget | Seuil d'alerte | part du prévu comprise entre 0 et 1 (relance 2) ; absent = pas d'alerte préventive | Tech. |
| Budget | Arrondi | au centime, format français | Tech. |
| Charge | Unité et période | « j » par **semaine** | Ex. |
| Charge | Champ de charge | « Charge (j) » ajouté au type action ; ressource = responsable, dates = début / échéance | Ex. |
| Charge | Objets terminés | non comptés (`includeDone` absent) | Ex. |
| Charge | Répartition | au prorata des **jours calendaires** (week-ends et jours fériés inclus) entre début et fin ; une seule date : tout dans sa période ; aucune date : « non planifiée » | Tech. — **hypothèse à valider** |
| Charge | Montant compté | charge saisie en entier, pas de reste à faire | Tech. |
| Charge | Semaine | du lundi au dimanche | Tech. |
| Charge | Ressource | texte du champ personne, espaces de bord retirés, **sensible à la casse et aux accents** | Tech. — hypothèse réversible (A5) |
| Charge | Capacité | nombre ≥ 0 par ressource et par période, constant, non daté ; surcharge = charge **strictement** supérieure | Tech. |

Aucun seuil d'exemple — en particulier l'alerte à 90 % — n'est une règle métier approuvée. Aucune règle Exempleville.

### Questions minimales pour un pack officiel

1. **Risques** : combien de niveaux de probabilité et d'impact, avec quels libellés ? La criticité est-elle un produit
   des rangs, ou une matrice fixée case par case ? Quels niveaux et quels seuils (et leurs libellés) ?
2. **Traitement et statut** : quelles stratégies et quels statuts de risque ? Qu'exige-t-on pour passer « en
   traitement » et pour clore ?
3. **Budget** : quelles catégories ? Quelles étapes du cycle d'achat, et quelles informations exigées à chaque étape ?
4. **Alerte préventive** : faut-il une alerte avant dépassement ? Si oui, à quel pourcentage, sur l'engagé, le réalisé
   ou les deux ?
5. **Montants** : une seule devise ? Montants saisis HT ou TTC ?
6. **Charge** : unité (jours ou heures), période (semaine ou mois), jours ouvrés ou calendaires, et faut-il compter
   les tâches terminées ?
7. **Capacité** : qui la saisit, et laquelle fait foi — la capacité totale d'une personne (portefeuille) ou la part
   allouée à un projet (voir ci-dessous, F-4 / A5) ?

### Capacité : cohérence avec le portefeuille (F-4, E-5, A5)

**Constat** (lecture de l'assemblage, sans modification des fichiers de F) :

| | Projet (`finance_capacities`, E) | Portefeuille (`portfolio_capacities`, F) |
|---|---|---|
| Clé | projet + texte de la ressource | texte de la ressource + unité + période |
| Unité, période | **non mémorisées** : lues dans la méthode du projet | mémorisées |
| Sens implicite | capacité de la personne « vue du projet » | capacité totale de la personne |
| Surcharge | charge du projet > capacité projet | charge sommée des projets > capacité partagée |

Deux valeurs pour une même personne peuvent se contredire (5 j / semaine dans le projet A, 5 j / semaine dans le
projet B, 5 j / semaine au portefeuille : aucune surcharge par projet, mais 10 j sommés au portefeuille), et aucune
n'est dérivée de l'autre.

**Source de vérité recommandée (proposition, à arbitrer par la coordination avec F et A5 — non réalisée)** :

1. La **capacité totale d'une personne** est une donnée de l'espace, saisie une fois : c'est la capacité partagée
   du portefeuille (clé ressource + unité + période). Elle seule sert à déclarer une surcharge de la personne.
2. La valeur par projet devient une **allocation** facultative (« part de la capacité réservée à ce projet ») :
   l'onglet « Charge » compare la charge du projet à l'allocation si elle existe, et rappelle la capacité totale
   sinon. Contrôle non bloquant : somme des allocations d'une personne > capacité totale.
3. Mémoriser l'unité et la période avec l'allocation (E-8), pour ne jamais relire une valeur dans une autre unité.
4. Tant que ce n'est pas arbitré : les deux coexistent, chacune explique sa règle (état actuel), rien n'est fusionné.

**Homonymes et variantes** :

- Variantes d'écriture (« Chloé » / « chloé » / « Chloe ») : aujourd'hui deux ressources distinctes. Proposition :
  **ne jamais fusionner automatiquement** (on fusionnerait deux personnes différentes) ; signaler les noms qui ne
  diffèrent que par la casse, les accents ou les espaces, et laisser un humain décider (table d'alias du module,
  décision tracée).
- Vrais homonymes (deux « Marie Dupont ») : indiscernables avec un texte libre ; seul contournement, une convention
  de saisie (« Marie Dupont (DSI) »). La vraie solution est l'identité de compte (UC-36).
- Défaut corrigé à cette occasion : dans l'onglet « Charge », deux noms ne différant que par un accent partageaient
  l'identifiant du champ de capacité, et la saisie de l'un partait dans le champ de l'autre (voir ci-dessous).

**Conséquences d'UC-36 (comptes et droits)** :

- Le champ `person` deviendra une référence d'acteur : il faudra une migration des valeurs libres vers des acteurs,
  **validée par un humain valeur par valeur** (comme l'examen d'impact d'UC-14), puis un nouveau rattachement des
  capacités et allocations à l'identifiant d'acteur (`finance.0002` / `portfolio.0002`).
- Droits à définir : qui saisit la capacité totale (responsable de la ressource) et qui saisit une allocation (chef de
  projet) ; la capacité d'une personne visible entre projets pose une question de confidentialité.
- En mode local individuel sans comptes, le fonctionnement actuel reste valable.

### Défauts corrigés (reproduits d'abord par un test en échec)

| Défaut | Correction | Test |
|---|---|---|
| Budget à plusieurs types : alerte « montant engagé sans montant prévu » levée pour une ligne dont le type ne configure pas de prévu | Alerte seulement si le type de la ligne configure un prévu | `tests/unit/finance.test.ts` (relance 2) |
| Même cas : l'explication comptait ces lignes comme « sans valeur » | Distingue « sans valeur » et « type qui ne configure pas ce montant » | idem |
| Seuil d'alerte accepté jusqu'à 10 alors qu'au-delà de 1 il n'a aucun effet (le dépassement est déjà une alerte) | Validation : part du prévu entre 0 et 1, message explicite. Compatibilité : un bloc déjà publié avec un seuil > 1 serait désormais signalé invalide (module « non configuré » avec le message) ; aucune méthode fournie ni aucun test n'est concerné (0,9) | idem |
| Explication de charge « seule la charge restante compte » inexacte | « charge saisie des objets non terminés, comptée en entier » | idem (report chez F : E-7) |
| Option ajoutée à une échelle sans mettre à jour la formule : cases et risques « non classés » **en silence** | `risks.register` renvoie des anomalies non bloquantes, affichées au-dessus de la matrice | `tests/unit/risks.test.ts`, `tests/integration/risks.test.ts` (relance 2) |
| Onglet « Charge » : identifiant de champ de capacité dérivé du nom (accents remplacés), collision entre « Chloé » et « Chloë » : la saisie partait dans le mauvais champ | Identifiant unique par composant (`useId`) | e2e `finance.spec.ts` « deux ressources dont les noms ne diffèrent que par un accent » (en échec avant correction, vert après) |
| Saisie de capacité invalide ignorée sans message | Message d'erreur associé au champ | (couvert par la validation native du champ numérique ; message défensif) |

Fichiers modifiés : `src/core/contracts/api/{risks,finance}.ts` (commentaires, sens de `issues` — additif),
`src/core/risks/register.ts`, `src/core/finance/{budget,config,workload}.ts`,
`src/renderer/features/risks/RisksTab.tsx`, `src/renderer/features/finance/WorkloadTab.tsx`, tests unitaires,
d'intégration et e2e du chantier, cette fiche.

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
- 2026-09-27 — relance 2 : fusion de `origin/claude/cool-curie-c6snmd` (`61b6a3c`, avance rapide : E déjà intégré,
  E-1/E-2/E-4 faits, E-3 confié à G). Valeurs recommandées comparées aux méthodes fournies figées : identiques.
  Inventaire des exemples et contraintes techniques, questions minimales pour un pack officiel, analyse de la
  capacité (F-4 / E-5 / A5 / UC-36). Six défauts de mes fichiers reproduits par des tests en échec puis corrigés
  (budget à plusieurs types, seuil d'alerte > 1, explication de charge, formule de criticité incomplète signalée,
  collision d'identifiants de capacité, saisie invalide). Nouvelles demandes E-7, E-8, E-9. Vérifié :
  `npm run verify` (31 fichiers, 288 tests + 23 parcours e2e, tous verts), `npm run licenses` (code 0).

