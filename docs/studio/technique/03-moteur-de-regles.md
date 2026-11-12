# 03 — Moteur de règles « Si… alors… »

- **Objet** : expliquer comment une règle de la méthode est évaluée, pourquoi l’évaluation est pure, comment une obligation « née après coup » est traitée.
- **Public** : développeuses et développeurs du noyau et du Studio ; personnes qui écrivent un essai sur le moteur.
- **Fichiers de code concernés** : `src/core/domain/obligations.ts` (fonction unique des attendus), `src/core/domain/conditions.ts`, `src/core/domain/rules.ts`, `src/core/domain/workflow.ts`, `src/core/contracts/method-v2.ts`, `src/backend/modules/core/phases.ts`, `src/core/studio/trial.ts`.
- **Base** : tête `e7a4045c5`, relu le 2026-11-12. Légende : `README.md`. Les règles métier ne sont pas recopiées : voir ADR-0020, ADR-0021, ADR-0023, ADR-0025 (`docs/ARCHITECTURE_DECISIONS.md:331`, `:362`, `:415`, `:461`).

## 1. Ne pas confondre trois mécanismes

- **[Fait vérifié]** `evaluateRules` (`src/core/domain/rules.ts:11`) est le contrôle de cohérence d’un type d’objet (UC-11) : il rend des erreurs et des alertes. Il n’a aucun lien avec les règles de la méthode.
- **[Fait vérifié]** `checkTransition` (`src/core/domain/workflow.ts`, voir l’en-tête `:1-4`) juge une transition de carte avec `evaluateAll` (`conditions.ts:241`).
- **[Fait vérifié]** Les règles « Si… alors… » de la méthode sont les `conditionalRules` du format 2 : une condition `when` et des effets `then` (`src/core/contracts/method-v2.ts:199-203`). Elles sont évaluées par `resolveRules` (`obligations.ts:567`).

## 2. Forme d’une règle

- **[Fait vérifié]** Quatre effets : `require`, `make_optional`, `include`, `exclude` (`method-v2.ts:179`). Cibles : `deliverable`, `meeting`, `projectField`, `point` (`obligations.ts:292`).
- **[Fait vérifié]** Les opérateurs `at_least` (rang de l’option) et `point` n’existent que dans le « Si » d’une règle ; les autres opérateurs sont ceux des conditions ordinaires (`obligations.ts:489-518`, branche `default` vers `evaluateCondition`). **[Décision]** `at_least` n’est jamais traduit en `in` (ARB-I-13, cité par ADR-0019).
- **[Fait vérifié]** `conditionReads` est l’unique parcours d’une condition : il rend les questions et les points lus (`obligations.ts:351-372`) ; l’évaluation, l’éditeur et les contrôles de publication le partagent (commentaire `obligations.ts:349`, ADR-0028).

## 3. Évaluation pure, sans cascade

- **[Décision]** L’évaluation est « pure et en lecture » : elle n’écrit rien, ne change ni l’Étape ni une décision, et ne lit que des réponses et des décisions enregistrées ; aucune cascade (ADR-0025, « Décision »). Les obligations ne sont jamais stockées.
- **[Fait vérifié]** Entrées : `RuleContext` (`obligations.ts:255-277`) : questions, réponses, décisions, Étape courante, titre, historique des réponses, changements de version, éléments restés derrière. Aucun accès à la base : le fichier n’importe que des types et des fonctions pures (`obligations.ts:1-12`).
- **[Fait vérifié]** Pas de cascade : l’état `now` (réponses et dernier état de chaque point) est calculé une fois avant la boucle (`obligations.ts:570-571`) ; les effets sont cumulés dans une table à part (`:608-641`) et jamais réinjectés dans `now`. Un point lu par une condition n’est jamais visé : ses effets sont ignorés (`obligations.ts:577`, `:624`), défense en profondeur de ARB-I-07.
- **[Fait vérifié]** La dernière décision d’un point fait foi (`latestStates`, `obligations.ts:421-428`) ; « accordé » couvre validé et validé avec réserves (`SATISFYING` et `STATE_OF`, `obligations.ts:346-348` ; ADR-0025 « Contexte de règles »).
- **[Fait vérifié]** Règle impossible à évaluer (question ou point disparus, choix absent, titre inconnu) : exception interne `Unevaluable` (`obligations.ts:375`), la règle n’a aucun effet et est signalée par un rappel injecté, `onUnevaluable` (`:274`, `:611-619`). Le service écrit alors `RULE_UNEVALUABLE` (code, version de la méthode, nombre ; une fois par règle et par projet) au journal technique (`phases.ts:64-69`). Essai : `tests/integration/sm22-journal-regles.test.ts:16`.
- **[Fait vérifié]** Le service appelle `resolveRules` depuis `ruleResolution` (`phases.ts:240`) à chaque lecture ; sans règle, aucun historique des réponses n’est lu (`phases.ts:244-248`).

## 4. Contradiction

- **[Décision]** « Obligatoire » l’emporte sur « facultatif » (ARB-I-25) ; **[Proposition]** « ajouté » l’emporte sur « retiré » (ADR-0025, « Contradiction »).
- **[Fait vérifié]** `foldEffects` applique ces deux priorités et signale la contradiction (`obligations.ts:549-556`) ; `contradictionText` fabrique la phrase (`:529`) ; le service rend `contradictions` dans `RuleResolution` (`:327-345`).

## 5. Obligation née après coup

- **[Décision]** Garder le passé, rappeler ensuite (D-139 Q-RETROACTIF, ARB-I-26) : rien n’est rouvert. Un élément rendu obligatoire **après** la décision de son point de contrôle d’origine passe au prochain point (ADR-0025).
- **[Fait vérifié]** Pour dater, `sinceOf` cherche depuis quand la condition est vraie sans interruption dans une chronologie rebâtie à rebours depuis la valeur courante et les événements `project updated` (`obligations.ts:580-595`, `buildTimeline` `:434-462` ; `phases.ts:287-300`). Historique inconnu : aucune date, rien n’est déplacé (`obligations.ts:582`, `:435`).
- **[Fait vérifié]** `effectiveObligation` compare la date de décision du point d’origine (`decidedAt`, `obligations.ts:660`) à « depuis quand » : si `decided < since`, le point de contrôle devient `nextCheckpoint` et l’obligation est marquée `late` (`obligations.ts:734-745`).
- **[Fait vérifié]** `nextCheckpoint` rend le premier point obligatoire de l’Étape courante qui s’applique et n’est pas décidé, sinon la sortie, sinon la clôture (`obligations.ts:677-686`).
- **[Décision]** Le même mécanisme sert au changement de version : élément devenu obligatoire à un changement (ADR-0029, relance 1 (c)) et élément « À compléter » (`obligations.ts:716-728`). Voir page 04.

## 6. Qui appelle le moteur

- **[Fait vérifié]** Le passage d’Étape : `stepPoints` applique `effectivePoints` aux points (`phases.ts:218-226`) ; les prérequis « Documents obligatoires fournis » et « Réunions obligatoires tenues » sont construits par `deliverablesCheck` et `meetingsCheck` (`obligations.ts:121`, `:208`).
- **[Fait vérifié]** L’écran du projet : `phases.overview.expected` par `expectedObligationViews` (`phases.ts:358` ; `obligations.ts:864`).
- **[Fait vérifié]** L’essai « Essayer ma méthode » : `evaluateScenario` et `compareScenarios` (`src/core/studio/trial.ts:306` et suivants) ; ADR-0026 dit qu’ils lisent `obligations.ts` sans le recalculer. Parité prouvée par `tests/integration/sm23-essai-parite-moteur.test.ts`.

## 7. Essais qui portent sur ce moteur

- **[Fait vérifié]** Évaluation pure : `tests/unit/sm22-regles-evaluation.test.ts` (exécuté le 2026-11-12 avec quatre autres fichiers : 5 fichiers, 97 essais réussis).
- **[Fait vérifié]** Fichiers présents, non exécutés isolément ici : `tests/unit/sm22-regles-retroactif.test.ts` (obligation née après coup), `tests/integration/sm22-regles-moteur.test.ts` (moteur avec base), `tests/integration/sm22-journal-regles.test.ts` (journal technique), `tests/integration/sm23-essai-parite-moteur.test.ts` (essai contre moteur), `tests/e2e/sm22-regles.spec.ts` (parcours).
- **[Hypothèse]** Ces fichiers passent sur cette tête : non rejoués un par un.

## Limites et points ouverts

- **[Point ouvert]** Une question rendue obligatoire par une règle est montrée mais ne bloque pas un passage (ADR-0025, Demande D6).
- **[Point ouvert]** Une obligation devenue vraie par changement de version est datée de l’instant du changement, non de la réponse qui l’a fait naître (ADR-0025, « Limites »).
- **[Point ouvert]** `RULE_UNEVALUABLE` est écrit une fois par règle et par projet pour la durée du processus (ensemble en mémoire, `phases.ts:63`) : la déduplication ne survit pas à un redémarrage (lecture du code ; non éprouvé par un essai).
- **[Hypothèse]** Seuils réglables : `STEP_COMPLEXITY_LIMIT` = 15 éléments par Étape est une valeur de départ (ADR-0028).
- **[Décision]** « n’est pas » (`neq`) sur une réponse absente est « vrai », comme pour les conditions de transition : une seule fonction d’évaluation (ADR-0025, relance 1 (6), décision d’ORCH réversible). **[Fait vérifié]** `neq` est `!eq(gauche, droite)` (`conditions.ts:222-224`). **[Non vérifié]** la fonction `eq` face à une valeur absente n’a pas été relue ; l’effet « vrai » est donc repris de l’ADR.
