# SM-37-STUDIO-ETUDE-PROGRAMME — Étude : méthodes de programme et de portefeuille (MSP, MoP)

- **Branche** : `claude/sm-37-studio-etude-programme` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-37-STUDIO-ETUDE-PROGRAMME` (lot SM-37 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-37 », critères (1) à (4)).
- **UC** : aucun UC construit ; UC-21 (portefeuille) relu. Mission du Studio (D-133) ; liste des dix méthodes de référence du propriétaire (D-139 Q-DSI : 9 MSP « programmes », 10 MoP « portefeuilles »).
- **Décisions** : D-139, D-145 ; D-154 (lancement). **Étude seule, aucun code.** SM-38 (méthodes MSP et MoP) en dépend et reste conditionnel à ses conclusions.
- **Estimation** : 6 à 12 $ [H].

## Mission

**Étape 0** : SHA ; lis la section SM-37 du plan (relevé [V lu] avec fichier:ligne), D-139 et D-145, `docs/studio/STUDIO_TARGET_ARCHITECTURE.md` (contrat de méthode v2, SM-13), `docs/USE_CASES.md` (UC-21) ; vérifie chaque relevé du plan à la tête (les lignes bougent) ; cherche aussi dans les branches non intégrées (`git grep` sur les branches distantes) avant d'affirmer qu'un objet « programme » ou « portefeuille » manque.

**Étape 1 — étude** : écris `docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md` :
1. Les trois questions, répondues par écrit : (a) une méthode de niveau programme ou portefeuille se porte-t-elle par le mécanisme actuel (`MethodDefinition` décrit un projet) ? (b) Que manque-t-il (objet programme, rattachement projet↔programme, bénéfices, tranches, cohérence entre projets, gouvernance ; pour MoP : score de priorisation, arbitrage tracé, segments, enveloppe, scénarios, revue périodique) ? (c) Quelle forme proposer pour MSP et MoP : méthode de niveau projet avec limites écrites, ou nouveau niveau ?
2. Chaque manque avec fichier:ligne à la tête relue.
3. Une forme proposée [P], avec coût estimé [H], risques, et ce que le propriétaire aurait à décider (phrases simples, avec un exemple, sans jargon) ; soumise à ORCH dans « Demandes au coordinateur ».
4. Ce que l'on peut livrer tout de suite sans nouveau niveau (par exemple une méthode « MSP vue d'un projet du programme ») et ce que l'on perdrait.

Sépare : relevé vérifié, hypothèse, proposition, point ouvert. N'invente aucune règle de MSP ou de MoP : cite le guide (titre, édition) quand tu le décris, avec nos mots (D-145 : « nos mots, le guide cité »).

**Étape 2 — preuve** : `git diff --stat origin/claude/scr-integration -- src tests` vide (critère 4) ; `npm run -s lint:overlaps` ; relecture indépendante (un sous-agent compare chaque fichier:ligne cité à la tête) et corrections. Journal, limites.

## Fichiers attribués (seuls modifiables)

- Nouveau : `docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md`.
- `docs/chantiers/SM-37-STUDIO-ETUDE-PROGRAMME.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147, D-154). Étude seule : aucun fichier de `src/` ni de `tests/`. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. Pousse souvent.

2026-11-04 — **Étape 0** : tête `6ee4723413fe3dc64b03aa66295e412a5af88a1b` ; plan SM-37, D-139, D-145, §12 de l'architecture cible, UC-21 lus ; relevés du plan revérifiés à la tête (deux lignes ont bougé : `entities.ts:121-153`, `dependencies.ts:15`) ; 388 branches distantes parcourues : aucun objet programme ou portefeuille.
2026-11-04 — **Étape 1** : étude écrite (`docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md`), poussée `00c730aa`. Éditions vérifiées sur le web : MSP 5e éd. 2020 ; MoP : non confirmée.
2026-11-04 — **Étape 2** : `git diff --stat origin/claude/scr-integration -- src tests` vide ; `npm run -s lint:overlaps` : « aucun chevauchement trouvé » ; relecture indépendante par sous-agent : 6 écarts de citation prouvés (`method.ts:49`→`:50`, `:386`/`:501`→`:383-391`/`:509`, `access/service.ts:242-243`→`:1863`, précision `dependencies.ts:15`, champs « Enveloppe budgétaire » et « Bénéfices attendus » omis) et doutes sur la source des règles et le jargon du §3 : tous corrigés dans l'étude.

2026-11-05 — **Intégration et clôture par ORCH (D-157)** : étude intégrée sans changement (relecture adverse : un numéro de ligne cité, `access/service.ts:1863`, a bougé dans l'assemblage — sans effet sur les conclusions). Les quatre questions du §3 sont posées au propriétaire par ORCH ; SM-38 attend ses réponses. Chantier clos.

## Demandes au coordinateur

- **À ORCH (décision du propriétaire, §3 de l'étude)** : (1) programme = projet ordinaire (recommandé d'abord) ou nouvel objet ; (2) version réduite acceptée pour le portefeuille ; (3) droits : un programme donne-t-il accès à ses projets (impose le nouvel objet) ; (4) guides MSP et MoP disponibles ?
- **SM-38** : reste conditionnel ; à lancer sur la forme « niveau projet » (temps 1) seulement après réponse ; un nouvel objet est un lot dédié (ORCH, procédure de contrôle des chevauchements, `core/**` en file).

## Limites

- Aucun guide MSP ni MoP lu ; année et éditeur de MoP 4 non confirmés ; contenu des types d'objets du temps 1 et coûts du temps 2 = hypothèses [H].
- Étude seule : rien exécuté dans le produit ; la vérification a porté sur le code lu et les recherches `git grep`.
- Relecture faite par un sous-agent du même outil, pas par une personne.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision métier prise à la place du propriétaire : propose, ORCH soumet. Restitution : réponses, fichiers, commandes et résultats, limites.
