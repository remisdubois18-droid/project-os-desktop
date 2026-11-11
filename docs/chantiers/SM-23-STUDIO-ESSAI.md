# SM-23-STUDIO-ESSAI — « Essayer ma méthode » : scénarios et comparaison (§21, parcours E10)

- **Branche** : `claude/sm-23-studio-essai`, depuis la tête `e0a336d3` (D-202 ; SM-22 intégré et clos, D-201).
- **Identifiant de chantier** : `SM-23-STUDIO-ESSAI` (lot SM-23 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, critères (1) à (4) ; `MISSION_STUDIO.md` §21 ; E10 de `STUDIO_PARCOURS.md` ; ligne SM-23 d'`ARBITRAGE.md` § Lots).
- **UC** : UC-12 (essai d'une méthode avant publication) ; UC-09, UC-11, UC-20, UC-22 (documents, réunions, obligations, passage) **vus en lecture seule**. Couverts seulement sur preuve (voir « Limites »).
- **Décisions** : D-133 (une méthode est une donnée) ; D-195 (`obligations.ts` : fonction unique des attendus) ; D-201 (SM-22 clos) ; D-202 (fichiers attribués) ; ARB-I-07, ARB-I-25 (« obligatoire » l'emporte, dit), ARB-I-26/Q-RETROACTIF (non rejoué ici : un essai n'a pas de passé).
- **Dépendances** : SM-22 (règles de la méthode, clos), SM-14 (points), SM-20/SM-17 (réunions, documents attendus). Parallèles : SM-24 (`method-validation.ts`, `ProblemSummary.tsx`, `milestone-editing.ts`, `StepPoints.tsx`) et SM-25 (`guided.ts`, `guided-flow.ts`, `CreateMethodWizard.tsx`) : **je n'y touche pas**.
- **Estimation** : 25 à 40 $ [H] (plan).

## Cartographie de départ ([V] lu à `e0a336d3`)

1. `src/core/studio/trial.ts` (292 lignes) : l'essai actuel est un **projet de cartes en mémoire** (`TrialProject`, `addTrialCard`, `moveTrialCard`, tableaux, compteurs). Son en-tête dit lui-même qu'il ne joue ni phases, ni jalons, ni modules. Il n'a **aucune** notion de réponses à la fiche du projet, d'étapes, de points, de documents ni de réunions attendus.
2. `src/core/domain/obligations.ts` (692 lignes, SM-22, lecture seule pour moi) : `resolveRules(model, ctx)` (pure, n'écrit rien), `deliverableStatuses(model, items, rules)`, `meetingStatuses(model, items, rules)` (documents et réunions attendus **effectifs**, avec leur point de contrôle, `required`, et les règles qui les touchent), `rules.pointApplies(id, base)` (points ajoutés ou retirés), `rules.contradictions`, `rules.unevaluable`, `coerceAnswer`.
3. `src/core/domain/method-reader.ts` : `interpretMethod(def)` → `MethodModel` (`phases[].exit/points`, `closure`, `deliverables`, `expectedMeetings`, `conditionalRules`). Une méthode du format 1 n'a ni document, ni réunion, ni règle attendus : le modèle les rend vides.
4. Points effectifs « comme le moteur » : `backend/modules/core/phases.ts:193-198` (`stepPoints`) retourne les points du modèle avec `appliesByDefault` inversé quand `rules.pointApplies` diffère. **Ce code est dans le backend, importable ni par le noyau ni par le rendu** : je reproduis les trois lignes dans `trial.ts` (même résultat, prouvé par l'essai de parité de ce lot).
5. Prérequis de passage : le moteur ajoute à la sortie de l'étape « Documents obligatoires fournis » et « Réunions obligatoires tenues » (`documentChecks`, `phases.ts:171-189`) et refuse la sortie tant qu'un point obligatoire qui s'applique n'est pas décidé (`missingRequiredPoints`, `core/domain/phases.ts:218`). Dans un essai, rien n'est fourni, tenu ni décidé : **tout ce qui est obligatoire est un blocage**, c'est ce que l'écran doit dire (« Pour passer cette étape »).
6. Écran : `TrialPanel.tsx` (375 lignes : `TrialBody`, `TrialPanel` = fenêtre) ; `trial-view.ts` (102 lignes, composition pure). Appelé par `DraftEditor.tsx:904` (`openTrial`) et `:461`. **`DraftEditor.tsx` n'a pas besoin d'être touché** : la fenêtre garde ses props (`def`, `onClose`, `onPublish`, `canAbandon`, `onAbandon`).
7. Essais existants à garder verts : `tests/unit/e-methode-essai.test.ts`, `tests/integration/e-methode-essai-parite.test.ts`, `tests/unit-web/e-methode-essai-ecran.test.ts` (lit `TrialPanel.tsx`, `trial-view.ts`, `trial.ts` par `?raw`), `tests/e2e/e-methode-essai.spec.ts` (espion sur le canal du pont : aucun appel d'API pendant l'essai).
8. Les « scénarios de la maquette » (E10) : Scénario 1 **Standard · données personnelles Oui · fournisseur Non** ; Scénario 2 **Critique · Non · Oui**. Sur l'Atelier (`tests/helpers/sm22-atelier.ts`, 3 règles de la méthode) : « Analyse des données personnelles » obligatoire **seulement au scénario 1** ; « Réunion de lancement » (fournisseur) et « Réunion de bilan » (criticité au moins élevée) obligatoires **seulement au scénario 2**.
9. **Recherche de chevauchement (PROCEDURE, moment A)** : `git fetch --all --prune` fait ; recherche de `ScenarioCompare`, `evaluateScenario`, `compareScenarios`, `scénario` dans `src/` et `tests/` de toutes les branches distantes : **aucune fonction existante** ; les seules occurrences sont les textes du plan et d'`ARBITRAGE.md`. Branches SM-24 et SM-25 : pas encore poussées à ce moment. Registre : aucune ligne « scénarios ». Une ligne sera à ajouter par ORCH (Demande D1). `check-overlaps.mjs --chantier SM-23-STUDIO-ESSAI` répond « Chantier inconnu » tant qu'ORCH n'a pas inscrit la ligne au registre (Demande D1) : le contrôle ciblé n'a donc pas pu être lancé ; `npm run lint:overlaps` (statique) est lancé à chaque commit.

## Forme proposée (réversible ; [D] décision citée, [P] proposition d'après le plan, [O] point ouvert)

1. **Un scénario** = un nom court et des réponses (valeurs de `def.projectFields`, clés de choix). Fonctions pures de `trial.ts` : `newScenario`, `setScenarioAnswer`, `evaluateScenario(def, answers)`, `compareScenarios(a, b)`, `scenarioQuestions(def)`. Aucune écriture, aucun appel d'API, aucun import de React.
2. **Calcul** [P, réutilise sans réécrire] : `interpretMethod` → `resolveRules(model, { fieldDefs, fields, decisions: [], currentPhaseKey: première étape })` → `deliverableStatuses(model, [], rules)`, `meetingStatuses(model, [], rules)`, `rules.pointApplies`. Rien n'est recopié de la logique d'obligation : un document ou une réunion « obligatoire » est ce que `obligations.ts` rend, jamais ce que je recalcule.
3. **Sortie par étape** : points (obligatoire / pour information ; « ajouté par une règle de la méthode » / « retiré »), documents (obligatoire / facultatif, où il est contrôlé : point, sortie, clôture, rappel), réunions idem, **blocages** (« Pour passer cette étape : valider le point « X », fournir « Y », tenir « Z » »), plus une rubrique « Clôture du projet » ; plus les contradictions (texte de `obligations.ts`) et les règles impossibles à évaluer (dites sans effet).
4. **Comparaison** [P] : trois listes d'écarts entre le scénario A et le scénario B pour chaque point, document, réunion : « obligatoire seulement dans ‹A›/‹B›», « facultatif dans ‹A›, obligatoire dans ‹B›», « présent seulement dans … », avec le nom de la règle de la méthode qui l'explique. Texte écrit en toutes lettres, **jamais la couleur seule** (E10).
5. **Écran** : deux colonnes (régions nommées) côte à côte, questions au-dessus de chaque colonne (une liste de choix par question), « Ajouter un scénario » (3 au plus [P] pour tenir sur l'écran), « Retirer ce scénario » (un seul ne se retire pas), « Revenir à la méthode » = fermer. L'essai avec cartes et l'onglet « Simulation » restent : la fenêtre « Essayer ma méthode » reçoit deux onglets, « Scénarios » et « Cartes » ; l'onglet ouvert d'abord est « Scénarios » seulement quand la méthode a des règles de la méthode, des documents ou des réunions attendus ou des points ; sinon « Cartes » (**comportement actuel conservé** pour toute méthode v1).
6. Recalcul **synchrone** à chaque changement de réponse (`useMemo`) : pas d'attente, pas d'écriture ; mesuré (critère 1).

## Mission

Livrer l'essai par scénarios de l'E10 sur le noyau d'obligations existant, sans rien écrire, avec preuves exécutées.

## Critères du plan, un par un (mot pour mot)

1. **Une réponse changée ≤ 300 ms.**
2. **Scénarios de la maquette : différences attendues.**
3. **`total_changes` de la base inchangé** (l'essai n'écrit rien).
4. **Essais `e-methode-essai` et `e-methode-essai-ecran` verts.**

## Fichiers attribués (liste FERMÉE ; tout autre fichier = Demande)

- `src/core/studio/trial.ts` (file 944).
- `src/renderer/features/studio/trial-view.ts`, `TrialPanel.tsx`.
- Neuf : `src/renderer/features/studio/ScenarioCompare.tsx`.
- Mes essais neufs : `tests/**/sm23-*` (et, si l'écran change un texte déjà asserté, la ligne concernée des essais `e-methode-essai*`, dite au journal).
- Cette fiche. Lecture seule : `domain/obligations.ts`, `domain/phases.ts`, `domain/method-reader.ts`, `DraftEditor.tsx`, `src/core/contracts/**`.

## Interdits « Jamais »

- Jamais d'écriture : aucun appel d'API, aucun `localStorage`, aucun événement, aucun projet, aucun élément pendant l'essai ou à la fermeture.
- Jamais de règle d'obligation réécrite : tout attendu vient de `obligations.ts`.
- Jamais de modification de `obligations.ts`, `phases.ts`, `DraftEditor.tsx`, des contrats, de `method-validation.ts`, `ProblemSummary.tsx`, `milestone-editing.ts`, `StepPoints.tsx`, `guided*.ts`, `CreateMethodWizard.tsx`.
- Jamais de clé technique, de « (s) », de « règle » seul à l'écran ; jamais `Expression_Besoin`.
- Jamais de couleur seule pour « obligatoire ».
- Jamais de règle métier Exempleville dans le noyau.

## Demandes au coordinateur

- **D1 — Registre** : ajouter au registre une ligne `SM-23-STUDIO-ESSAI` (scénarios et comparaison de l'essai) ; la fonction « essai par scénarios » n'a que ce responsable. Aucun fichier hors liste n'est nécessaire.
- **D2 — `stepPoints` du backend** : la règle « point ajouté/retiré par une règle de la méthode » vit dans `backend/modules/core/phases.ts:193-198` et n'est pas importable par le noyau. Je la reproduis (3 lignes) dans `trial.ts` avec un essai de parité. **Correctif proposé** : à l'occasion d'un lot qui tient `obligations.ts` ou `domain/phases.ts`, la remonter dans le noyau (`effectivePoints(model, rules)`) pour que le moteur et l'essai appellent la même fonction.
- **D3 — Prérequis de sortie propres à la méthode** (`PhaseCheck` de l'étape) : ils lisent de vrais éléments, l'essai par scénarios ne les joue pas (dit à l'écran, « Ce que cet essai ne montre pas »).

## Règles de travail

Essais rouges d'abord et commités ; mutation constatée rouge puis annulée pour chaque vert, au journal ; `npm run typecheck` à 0 à chaque commit ; `lint:boundaries` et `lint:overlaps` propres ; aucun essai hors `tests/unit-web` n'importe un écran ; mots simples, apostrophe ’.

## Limites prévues

Rien n'est vu par une personne ni sous Windows. Un scénario n'a ni décision, ni élément, ni date : « obligation née après coup » (Q-RETROACTIF) et dates de règle ne se jouent pas ici. Les prérequis propres à une étape (`PhaseCheck`) et les droits ne sont pas joués.

## Journal

- 2026-11-11 — **Étape 0** : fiche écrite sur le code réel (cartographie ci-dessus), recherche de chevauchement dans toutes les branches distantes (aucune fonction existante), `npm run lint:overlaps` propre ; `check-overlaps --chantier` impossible tant que la ligne n'est pas au registre (Demande D1).
- **Outillage** : le conteneur n'avait pas `node_modules` : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` (binaire d'Electron téléchargé) ; `npm run typecheck` : 0 erreur à chaque commit sauf le deuxième (voir ci-dessous).
- **Rouge d'abord** : essais `tests/unit/sm23-scenarios.test.ts` (25), `tests/integration/sm23-essai-sans-ecriture.test.ts` (1), `tests/unit-web/sm23-ecran-scenarios.test.ts` (14) écrits avec des corps vides (types finaux) : 21 + 1 + 11 rouges sur des assertions (résultats vides, texte absent), 3 + 3 verts triviaux (méthode sans étape, scénarios identiques, source sans API) couverts par les mutations ci-dessous. E2e `sm23-essai-scenarios.spec.ts` constaté rouge sur le build d'avant : « onglet Scénarios introuvable » (fenêtre ouverte, pas d'onglet). *Écart honnête* : le premier commit des essais rouges avait 3 erreurs de typage dans l'e2e (DOM non typé côté Node) ; corrigé au commit suivant (`requestAnimationFrame` lu par une valeur globale non typée).
- **Code** : `core/studio/trial.ts` (`evaluateScenario`, `compareScenarios`, `scenarioMaterial`, `scenarioFirst`, `scenarioQuestions`, `defaultAnswers`, `newScenario`, `setScenarioAnswer`) ; `trial-view.ts` (phrases, colonnes, écarts) ; `ScenarioCompare.tsx` (neuf) ; `TrialPanel.tsx` (onglets « Scénarios » / « Cartes », état des scénarios tenu par la fenêtre). **Fichier neuf en plus de la liste** : `scenario-compare.css` (classes `scenario-*`, un fichier à moi seul : `studio-guided.css` est à SM-25 et `studio.css` à la file des fichiers du Studio). Aucun contrat, aucun fichier de la liste « lecture seule » touché. `docs/ARCHITECTURE_DECISIONS.md` : ADR-0026 proposé (numéro à renuméroter par ORCH).
- **Mutations** (une à la fois, constatée rouge, annulée par `git checkout`, `git status` propre ensuite) :
  M1 comparaison qui garde les présences égales (rouge, 5 essais) · M2 un rappel bloque (rouge) · M3 points : règles ignorées (rouge) · M4 réponses ignorées par `resolveRules` (rouge, 14) · M5 point ajouté non marqué (rouge) · M6 règles explicatives du mauvais côté (rouge) · M7 réponses de départ vides (rouge, 2) · M8 `scenarioFirst` toujours vrai (rouge) · M9 `setScenarioAnswer` modifie sur place (rouge) · M10 phrases : scénarios échangés (rouge, 2) · M11 région sans nom (rouge) · M12 `localStorage` dans l'écran (rouge) · M13 calcul ralenti de 400 ms (rouge : durée unitaire et durée d'écran) · M14 contradiction non reprise (rouge) · M15 règle impossible non dite (rouge) · M16 « obligatoire » retiré du texte (rouge) · M17 écarts masqués (rouge, 2) · **M18 clôture oubliée : survivait** (aucun essai ne regardait la clôture) → essai « la clôture du projet est une dernière rubrique » ajouté, mutation rejouée : rouge. Intégration : une écriture (`projects.create`) posée entre les deux relevés du test → rouge (`total_changes` 150 → 161) ; la mutation ne peut pas être posée dans le noyau pur (il n'a pas d'accès à la base) : dit. E2e : `withScenarios` forcé à faux → rouge (onglet « Scénarios » introuvable). *Non posée* : mutation « l'écran appelle l'API » en e2e (l'espion de pont est celui d'`e-methode-essai`, qui l'a prouvé rouge à son lot) ; le garde-fou ici est l'essai de source de `ScenarioCompare.tsx` (M12).

## Restitution (2026-11-11)

**Critères du plan, un par un**
1. *Une réponse changée ≤ 300 ms* — **vérifié** : e2e `sm23-essai-scenarios` (Electron réel, Linux) mesure dans la page, de la modification de la liste à l'écran mis à jour sur deux images, trois changements ≤ 300 ms ; unité : jeu de plus de 100 règles de la méthode recalculé et comparé < 100 ms ; unit-web : recalcul + rendu de l'écran < 300 ms. Mutation M13 (calcul ralenti de 400 ms) : rouge. Mesure sur ce conteneur, pas sous Windows.
2. *Scénarios de la maquette : différences attendues* — **vérifié** (unité, écran, e2e) : « Analyse des données personnelles » obligatoire seulement au scénario 1 ; « Réunion de lancement » et « Réunion de bilan » obligatoires seulement au scénario 2, avec la règle de la méthode qui l'explique. Parité avec `obligations.ts` sur quatre jeux de réponses.
3. *`total_changes` inchangé* — **vérifié** : `sm23-essai-sans-ecriture` (espace réel, méthode lue par `methods.get`, trois scénarios, comparaison) : `total_changes`, opérations, événements, projets, éléments identiques ; e2e : aucun appel d'API pendant l'essai, aucun projet, aucun événement.
4. *`e-methode-essai` et `e-methode-essai-ecran` verts* — **vérifié** : unité, parité, unit-web, e2e `e-methode-essai` (4 specs) verts, `e-methode-mots` et `m1-mots-ecrans` verts.

**Fichiers** : `src/core/studio/trial.ts`, `src/renderer/features/studio/{trial-view.ts, TrialPanel.tsx, ScenarioCompare.tsx (neuf), scenario-compare.css (neuf, hors liste, à moi seul)}` ; essais `tests/unit/sm23-scenarios.test.ts`, `tests/integration/sm23-essai-sans-ecriture.test.ts`, `tests/unit-web/sm23-ecran-scenarios.test.ts`, `tests/e2e/sm23-essai-scenarios.spec.ts` ; `docs/ARCHITECTURE_DECISIONS.md` (ADR-0026 proposé) ; cette fiche.

**Commandes et résultats**
- `npm run typecheck` : 0 erreur (sauf le commit des essais rouges, 3 erreurs de typage de l'e2e, corrigées au commit suivant) ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `npx vitest run` complet : **14 896 réussis, 147 ignorés, 1 échec attendu, 19 échecs**, tous dans les échecs connus du conteneur : `documents-one` (4), `formats-pieces` (2, intégration et unité), `formats-matrix` (1), `one-wasm-component` et `one-wasm-parity` (12) — aucun dans un fichier de ce lot. 6 fichiers en échec sur 1 371.
- `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` complet : **523 réussis, 7 ignorés, 1 échec** : `documents-one.spec.ts:18` (ONE réel, échec connu du conteneur).

**Limites** : rien n'est vu par une personne ni sous Windows ; un scénario part d'un projet vide à sa première étape (pas de décision, de date, ni d'obligation née après coup) ; prérequis propres à une étape et droits non joués ; trois scénarios au plus [P]; l'espion « aucun appel » en e2e n'a pas eu de mutation propre (voir journal). Le contrôle ciblé `check-overlaps --chantier` n'a pas pu être lancé (ligne absente du registre).

**Demandes** : D1 (ligne au registre), D2 (remonter les points effectifs du moteur dans le noyau), D3 (prérequis d'étape non joués). **Décisions ouvertes** : numéro d'ADR ; plafond de trois scénarios et départ à un seul scénario (propositions réversibles).

## Relance 1 (revue adverse d'ORCH, intégration g38)

### Journal

- **Rouge constaté d'abord** : `tests/integration/sm23-revue-g38.test.ts` (commit `255318c7`) lancé avant tout correctif : **4 rouges sur 4**, chacun pour la raison de la revue — Z2 un blocage « Compte rendu de revue » affiché alors que le point `pt_revue` n'existe pas dans le scénario ; Z3 règle sur le titre dite « impossible » (« Le titre du projet n’est pas connu ») ; Z4 « Fiche de risques » facultative dans l'essai, obligatoire dans le moteur (champ calculé `gros` non calculé) ; Z5 `fournisseur` à `oui` dans l'essai (premier choix), `non` dans le vrai projet. Outillage : `npm ci --ignore-scripts` puis `ensure-electron` (conteneur sans `node_modules`).
- **Z5 — défaut** : `defaultAnswers` = `initialFieldValues(def.projectFields, {})` (comme `projects.create`), limité aux questions ; une question sans valeur par défaut part « non renseignée » ; `setScenarioAnswer` retire la clé d'une réponse effacée (pas de `null`).
- **Z4 — champ calculé** : `applyFormulas(def.projectFields, answers, titre)` avant `resolveRules` ; les champs à formule restent hors des questions.
- **Z3 — titre** : `evaluateScenario(def, answers, title = '')` passe le titre à `resolveRules` ; le scénario porte un `title` (vide par défaut, recopié à la duplication, saisissable à l'écran : « Titre du projet (facultatif) », proposition réversible).
- **Z2 — point absent** : un document ou une réunion rattaché à un point n'est un blocage que si ce point s'applique dans le scénario et est de niveau obligatoire ; sinon `where.kind = 'uncontrolled'` et l'écran dit « non contrôlé : le point « X » ne s’applique pas ou n’est que pour information ».
- **Parité** : `tests/integration/sm23-essai-parite-moteur.test.ts` : Atelier (3 jeux de réponses + un jeu sans réponse) et une variante (défaut, champ calculé, règle sur le titre, point ajouté par règle, document et réunion sur un point absent, règle rendant obligatoires un document et une réunion d'un point « pour information »). Compare points, blocages (documents, réunions, points manquants) à `phases.overview` d'un projet créé avec les mêmes réponses, aux étapes Demande et Étude, et les champs du projet à `applyFormulas`. **Rouge avec l'ancien code : 3 jeux sur 6** ; vert avec le nouveau : 6 sur 6.
- **Essais d'avant réécrits** : deux assertions de `tests/unit/sm23-scenarios.test.ts` décrivaient l'ancien comportement (« premier choix de chaque liste ») ; réécrites. `title` ajouté aux actions de `tests/unit-web/sm23-ecran-scenarios.test.ts` (typage).
- **Mutations** (une à la fois, constatée rouge, annulée par `git checkout`, `git status` propre) : M19 défauts = premier choix / « Non » (rouge, 4) · M20 effacement met `null` (rouge, 1) · M21 formules non calculées (rouge, 2) · M22 titre non transmis à `resolveRules` (rouge, 4) · M23 point absent : un document bloque encore (rouge, 3) · **M24 réunion sur un point absent bloque : survivait** (aucun jeu de réunion rattachée à un point) → réunion `reu_revue` ajoutée à la parité, rejouée : rouge (2) · **M25 point « pour information » contrôle : survivait** (mutation mal placée) → mutation posée sur tous les niveaux, rouge (1) ; jeu « règle qui rend obligatoire un élément d'un point pour information » ajouté · mutation du libellé « Titre du projet » à l'écran : rouge (1).
- Contrôles : `npm run typecheck` 0 à chaque commit ; `npm run lint:boundaries` conforme.

### Restitution

- **Fichiers modifiés** : `src/core/studio/trial.ts`, `src/renderer/features/studio/{ScenarioCompare.tsx, trial-view.ts}` ; essais `tests/integration/sm23-essai-parite-moteur.test.ts` (neuf), `tests/integration/sm23-revue-g38.test.ts` (verts), `tests/unit/sm23-scenarios.test.ts`, `tests/unit-web/sm23-ecran-scenarios.test.ts` ; cette fiche. Aucun contrat, ni `obligations.ts`, ni `core/phases.ts`, ni fichier de SM-24 / SM-25.
- **vitest complet** : **19 échecs, 14 912 réussis, 1 échec attendu, 147 ignorés** (6 fichiers en échec sur 1 373, durée 1 723 s). Les 19 échecs sont les échecs connus du conteneur, aucun dans un fichier de ce lot : `documents-one` (4), `formats-pieces` (2, intégration et unité), `formats-matrix` (1), `one-wasm-component` (10) et `one-wasm-parity` (2).
- **Limites** : la parité n'est jouée qu'aux étapes Demande et Étude (les suivantes demandent de franchir de vraies décisions dans le moteur) ; une règle datée ou « née après coup » ne se joue toujours pas dans l'essai ; rien n'est vu par une personne ni sous Windows ; le contrôle ciblé `check-overlaps --chantier` reste impossible tant que la ligne n'est pas au registre (D1).
- **Build et e2e complet** : `node scripts/build.mjs` : terminé (code 0) ; `node scripts/run-e2e.mjs` complet : **523 réussis, 7 ignorés, 1 échec** (43,6 min) : `tests/e2e/documents-one.spec.ts:18` (ONE réel), échec connu du conteneur, déjà présent avant la relance ; aucun échec dans `sm23-essai-scenarios`, `e-methode-essai*`, `e-methode-mots` ni `m1-mots-ecrans`. Le build et l'e2e portent sur le commit `7a768ac` ; le seul changement depuis est cette fiche.
