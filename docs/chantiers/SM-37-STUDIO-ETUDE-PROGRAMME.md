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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision métier prise à la place du propriétaire : propose, ORCH soumet. Restitution : réponses, fichiers, commandes et résultats, limites.
