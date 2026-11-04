# SM-09-STUDIO-FRISE-ETAPES — Frise des étapes et panneau d'étape (§16, §17)

- **Branche** : `claude/sm-09-studio-frise-etapes` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-09-STUDIO-FRISE-ETAPES` (lot SM-09 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-09 », critères (1) à (8) ; `docs/studio/phase0/ARBITRAGE.md` ligne « SM-09 », ARB-I-12 ; écrans E05, E06, E07 de `docs/studio/STUDIO_PARCOURS.md`).
- **UC** : UC-09 (étapes déclarées dans le Studio), UC-13 (éditer une méthode). Mission du Studio §16 (éditeur principal) et §17 (panneau d'une étape).
- **Décisions** : D-133 (mission) ; D-139 et D-145 (réponses du propriétaire) ; ARB-I-12 (une clé neuve n'est jamais celle d'une version antérieure ; « Rétablir l'étape … de la version 1.0.0 » reporté) ; D-154 (lancement).
- **Dépendances** : SM-01, SM-02, SM-03 intégrés (cohérence, références, maquette). Premier de la file `DraftEditor.tsx` (SM-09 → SM-10 → SM-11 → SM-12).
- **Estimation** : 38 à 56 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-09 du plan, la ligne SM-09 d'ARBITRAGE, ARB-I-12, les écrans E05 à E07 de `STUDIO_PARCOURS.md`, §16 et §17 de `docs/studio/MISSION_STUDIO.md`, la maquette (`docs/studio/maquette/studio-maquette.html`, écrans E05 à E07), puis `DraftEditor.tsx` (les 9 onglets, vers les lignes 40 à 50), `ViewsPhasesEditor.tsx` (« Retirer la phase » sans confirmation, vers la ligne 373), `src/core/studio/editing.ts` (clé tirée du libellé, vers les lignes 24 à 31) et `mots-methodes.ts`. Relève la liste des e2e de SM-02 qui ouvrent un onglet du Studio (`tests/e2e/studio*.spec.ts`, `e-methode-*.spec.ts`, et ceux que `grep` trouve) et chaque assertion que la frise rendra fausse : écris-les au journal **avant** de les modifier. Écris la forme retenue.

**Étape 1 — essais rouges d'abord** (constatés et commités avant le code) :
- `tests/unit/sm09-etapes.test.ts` : ajouter, renommer, déplacer, dupliquer, retirer, annuler le retrait (fonctions pures) ; **une clé neuve ou dupliquée n'est jamais celle d'une version antérieure** (critère 3, avec les clés de toutes les versions de la méthode) ; liste des citations d'une étape (points de validation, documents, règles, vues, éléments de départ…, tout ce qui cite sa clé) ; déplacement parmi 30 étapes en 100 ms au plus (critère 7).
- `tests/unit-web/sm09-frise.test.ts` : la vue simple n'affiche ni clé ni JSON (critère 4) ; annonce « Étape déplacée en position 3 sur 4 » ; lecture seule : aucun bouton d'édition ; droit lu puis appel par `decisionFor`/`callFor` (D-121) là où l'écran écrit.
- `tests/e2e/sm09-frise-etapes.spec.ts` : **au clavier seul**, 4 étapes créées, renommées, déplacées (boutons et Alt + flèches), dupliquées, retirées (confirmation qui liste les citations, puis « Annuler le retrait » rend l'état d'avant) ; les 9 onglets restent atteignables sous « Plus d'options ▸ Réglages détaillés » avec leurs noms accessibles (critère 5) ; écran utilisable à 1024×640 et 1366×768 (critère 8) ; focus rendu (Échap rend le focus à l'étape de la frise).

**Étape 2 — construction** : l'éditeur s'ouvre sur la frise (`PhaseTimeline.tsx`, neuf ; horizontale, verticale en fenêtre étroite) ; panneau de l'étape choisie (`StepPanel.tsx`, neuf : ce qui existe aujourd'hui — documents, point de validation de sortie, réunions de départ en lecture, activités ; SM-14, SM-17 et SM-20 l'enrichiront) ; les 9 onglets passent sous « Plus d'options ▸ Réglages détaillés », sans changer leur contenu ; retrait confirmé avec la liste des citations (texte de E07) puis « Annuler le retrait » ; clé neuve jamais reprise (fonction pure dans `editing.ts`) ; mots de `mots-methodes.ts` (« Phase » reste le mot de l'écran jusqu'à SM-27 si c'est ce que dit le fichier : suis-le) ; aide e2e commune `ouvrirReglagesDetailles` pour les specs qui ouvrent un onglet. **Hors lot** : « Retour aux méthodes » (SM-10/SM-12), garde de fermeture (SM-10), durées d'étape (SM-33), points multiples (SM-14), documents nommés (SM-17), réunions (SM-20), aucun changement du contrat de méthode.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps ; vitest `sm09-*`, `sm02-*`, `studio*`, `stu-*` puis vitest complet ; build ; e2e du Studio (`studio*.spec.ts`, `e-methode-*.spec.ts`, `packs`, `sm09-*`) puis e2e COMPLET. Section du guide `docs/guide/03-methodes-studio.md` sur la frise (sans capture neuve si l'outil ne les produit pas : dis-le) ; `node docs/guide/verifier-guide.mjs`. Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/studio/DraftEditor.tsx` (file de ce fichier : SM-09 en premier ; COORD, STU clos ; passage accordé le 2026-11-04 par ORCH).
- `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/renderer/features/studio/studio.css`, `src/renderer/features/studio/studio-guided.css`, `src/renderer/features/studio/mots-methodes.ts` (ajouts seulement), `src/renderer/features/studio/labels.ts` (COORD, STU clos ; passage accordé le 2026-11-04 par ORCH).
- `src/core/studio/editing.ts` (uniquement la clé neuve jamais reprise et la liste des citations d'une étape ; COORD ; passage accordé le 2026-11-04 par ORCH).
- Nouveaux : `src/renderer/features/studio/PhaseTimeline.tsx`, `src/renderer/features/studio/StepPanel.tsx`, `src/renderer/features/studio/step-messages.ts`, `tests/unit/sm09-etapes.test.ts`, `tests/unit-web/sm09-frise.test.ts`, `tests/e2e/sm09-frise-etapes.spec.ts`, `tests/e2e/helpers/studio-reglages.ts` (aide `ouvrirReglagesDetailles`).
- `tests/e2e/studio.spec.ts`, `tests/e2e/studio-2.spec.ts`, `tests/e2e/studio-garde-sortie.spec.ts`, `tests/e2e/e-methode-assistant.spec.ts`, `tests/e2e/e-methode-essai.spec.ts` (uniquement le chemin vers un onglet rendu faux par la frise, relevé au journal avant modification ; titulaires clos).
- `docs/guide/03-methodes-studio.md` (uniquement une section « Frise des étapes » ; S ; passage accordé le 2026-11-04 par ORCH).
- `docs/chantiers/SM-09-STUDIO-FRISE-ETAPES.md` (cette fiche).

**Jamais** : `src/backend/modules/core/**` (file `core/**` : SM-06 puis SM-07), `src/core/contracts/**`, `src/core/domain/phases.ts` (SM-08), `src/backend/modules/access/service.ts` (SM-08). Tout autre fichier : écris une Demande et continue sans.

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147, D-154). SM-06 (cœur), SM-08 (droits), CAL-c et SM-04 (en intégration) tournent : n'y touche pas. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; essais rouges constatés d'abord ; droit lu puis `decisionFor`/`callFor` (D-121) ; aucun essai qui fige des totaux de tout le produit ; `getByRole`/`getByLabel` jamais ambigus ; pousse souvent.

2026-11-04 — **Note d'ORCH (D-156)** : à l'intégration de SM-04, `uniqueKey` et `uniqueFieldKey` (`src/core/studio/editing.ts`) ont reçu l'exclusion des clés refusées par la garde d'entrée (`constructor`, `prototype`, `__proto__`) et à l'écriture du brouillon (`category`) ; essai `tests/unit/sm04-cles-studio.test.ts`. Garde ce comportement en fusionnant la base ; ta « clé neuve jamais reprise » s'ajoute à ces exclusions.

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision, aucun historique perdus (§25). Rien n'est « vu par une personne » tant que le propriétaire ne l'a pas regardé : dis-le. Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
