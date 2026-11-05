# SM-10-STUDIO-PROBLEMES-PUBLICATION — Problèmes cliquables, fenêtre de publication, garde de fermeture (§22, §40, Test E)

- **Branche** : `claude/sm-10-studio-problemes-publication` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-10-STUDIO-PROBLEMES-PUBLICATION` (lot SM-10 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-10 », critères (1) à (7) ; ligne « SM-10 » de `docs/studio/phase0/ARBITRAGE.md` ; ARB-I-11 (bouton de publication), ARB-I-28 (une situation, un comptage, une forme), ARB-R-17 (pas d'enregistrement automatique) ; écrans E05, E09, E11 de `docs/studio/STUDIO_PARCOURS.md`).
- **UC** : UC-13 (éditer et publier une méthode). Mission du Studio §22 (vérifier la méthode), §40 (fermeture), Test E.
- **Décisions** : D-133 ; D-139 et D-145 ; D-156 (SM-04 : barre « zéro bloquant », journal technique) ; D-160 (SM-09 intégré) ; D-161 (lancement).
- **Dépendances** : SM-09 (file `DraftEditor.tsx`), SM-04, SM-05 intégrés.
- **Estimation** : 20 à 30 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-10 du plan, la ligne d'ARBITRAGE, ARB-I-11, ARB-I-28, ARB-R-17, les écrans E05, E09, E11 et la maquette (`docs/studio/maquette/studio-maquette.html`) ; lis `DraftEditor.tsx` (frise de SM-09, « Retour au catalogue », publication en ligne), `src/core/studio/simulation.ts` (constats), la barre de SM-04 (`MethodService.barIssues`, phrases de `method-validation.ts`), `src/main/main.ts` (vers 280 : seul `closed` est écouté), `src/preload/preload.ts`, `src/renderer/components/leave-guard.ts`. Relève les 15 specs qui visent le nom du bouton de publication et la case « J’ai pris connaissance… » (`packs.spec.ts`, `transition-scope.spec.ts`, `e-methode-publication`…) : écris au journal, **avant** de les modifier, chaque assertion rendue fausse. Écris la forme retenue.

**Étape 1 — essais rouges d'abord** (constatés et commités avant le code) :
- `tests/unit/sm10-issue-text.test.ts` : messages de validation (zod et noyau) traduits en français, sans chemin technique ni clé ; comptage d'ARB-I-28 sur un jeu de problèmes injecté (E09 : « 6 problèmes détectés : 1 bloquant, 5 à vérifier » ; après correction : « 5 problèmes détectés : 0 bloquant, 5 à vérifier ») ; bouton : « Publier définitivement la version 1.0.0 malgré 5 points à vérifier », « …malgré 1 point à vérifier » (jamais « (s) »), sans point : texte actuel.
- `tests/unit-web/sm10-problemes.test.ts` : icône ⛔ ⚠ masquée aux lecteurs d'écran et hors du texte comparé ; chaque problème a un bouton qui mène à l'élément ; sans droit d'écrire, aucun bouton Publier.
- `tests/e2e/sm10-problemes-publication.spec.ts` : clic d'un problème → l'élément a le focus ; publication avec points à vérifier (le bouton remplace la case) ; bloquant → bouton désactivé et phrase qui renvoie au problème ; « Retour aux méthodes » ; fermeture de la fenêtre avec un brouillon modifié → dialogue à trois choix (« Enregistrer », « Quitter sans enregistrer », « Annuler ») ; « Quitter sans enregistrer » laisse intact le brouillon enregistré ; sans modification, fermeture directe.

**Étape 2 — construction** : d'abord **extraire `PublishDialog.tsx` sans changer de comportement** (critère (1) : e2e de publication verts sans retouche, commit à part), puis `ProblemSummary.tsx`, `src/core/studio/issue-text.ts`, le bouton d'ARB-I-11, « Retour aux méthodes », la garde de fermeture (main ↔ préchargement ↔ écran, sans enregistrement automatique) ; les refus de publication vont au journal technique (`logTech`, liste fermée de champs, SM-05). Droit lu puis écriture par `decisionFor`/`callFor` (D-121). **Hors lot** : contrôles neufs des documents, points et réunions (SM-24 ; ici, les problèmes existants seulement, plus un jeu injecté pour l'essai d'E09) ; versions archivées (SM-11).

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps ; vitest `sm10-*`, `sm09-*`, `sm04-*`, `studio*`, `stu-*` puis vitest complet ; build ; e2e du Studio et des 15 specs du bouton, puis e2e COMPLET. Guide `docs/guide/03-methodes-studio.md` (section « Vérifier et publier »). Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/studio/DraftEditor.tsx` (file de ce fichier : SM-10 après SM-09 ; COORD ; passage accordé par ORCH).
- Nouveaux : `src/renderer/features/studio/PublishDialog.tsx`, `src/renderer/features/studio/ProblemSummary.tsx`, `src/core/studio/issue-text.ts`, `tests/unit/sm10-issue-text.test.ts`, `tests/unit-web/sm10-problemes.test.ts`, `tests/e2e/sm10-problemes-publication.spec.ts`.
- `src/renderer/features/studio/paths.ts`, `src/renderer/features/studio/SimulationPanel.tsx`, `src/renderer/features/studio/StudioPage.tsx` (uniquement « Retour aux méthodes »), `src/renderer/features/studio/studio.css`, `src/renderer/features/studio/step-messages.ts` et `mots-methodes.ts` (ajouts) (COORD, STU clos ; passage accordé par ORCH).
- `src/main/main.ts` (uniquement la fermeture de la fenêtre principale), `src/preload/preload.ts` (uniquement un canal de fermeture, sans rien exposer d'autre) et `src/renderer/components/leave-guard.ts` (uniquement l'écoute de la fermeture) ; COORD ; passage accordé par ORCH. **Règle de sécurité** : aucun canal neuf qui transporte des données de l'espace ; le préchargement n'expose qu'une notification et une réponse (fermer ou non).
- Specs e2e qui visent le bouton de publication ou la case « J’ai pris connaissance… » (`tests/e2e/packs.spec.ts`, `tests/e2e/transition-scope.spec.ts`, `tests/e2e/studio-garde-sortie.spec.ts`, `tests/e2e/studio-2.spec.ts`, `tests/e2e/e-methode-*.spec.ts` et celles que l'étape 0 relève) : uniquement les textes rendus faux, relevés au journal avant modification.
- `docs/guide/03-methodes-studio.md` (uniquement une section « Vérifier et publier » ; S ; passage accordé par ORCH).
- `docs/chantiers/SM-10-STUDIO-PROBLEMES-PUBLICATION.md` (cette fiche).

**Jamais** : `src/backend/modules/core/**` (file `core/**` : SM-11 ensuite), `src/core/contracts/**`, `src/backend/modules/access/service.ts`, `src/core/studio/editing.ts` (SM-09 clos : Demande si besoin). Tout autre fichier : écris une Demande et continue sans.

## Journal

(Une ligne par étape.)

2026-11-05 — **Lancement par ORCH en autonomie** (D-147, D-161). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; essais rouges constatés d'abord ; droit lu puis `decisionFor`/`callFor` (D-121) ; `getByRole`/`getByLabel` jamais ambigus ; aucune clé ni chemin technique en vue simple ; pousse souvent.

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision, aucun historique perdus (§25). Rien n'est « vu par une personne » tant que le propriétaire ne l'a pas regardé : dis-le. Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
