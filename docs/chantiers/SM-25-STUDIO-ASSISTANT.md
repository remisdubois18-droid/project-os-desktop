# SM-25-STUDIO-ASSISTANT — Assistant « Créer ma méthode » en 7 pages (§15, parcours E03)

- **Branche** : `claude/sm-25-studio-assistant`, depuis la tête **`e0a336d3`** (D-202 ; SM-22 clos, D-201).
- **Identifiant de chantier** : `SM-25-STUDIO-ASSISTANT` (lot SM-25 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, § SM-25 ; §15 ; parcours E03 et règle de compte (Test A) de `docs/studio/STUDIO_PARCOURS.md` ; ligne SM-25 de `docs/studio/phase0/ARBITRAGE.md` ; ARB-I-03, ARB-I-06 (4), ARB-I-19, ARB-I-23, ARB-R-13).
- **UC** : UC-07 (créer une méthode), UC-09 (étapes, points, documents et réunions attendus), UC-10 (règles de la méthode). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-133 (une méthode est une donnée) ; D-202 (lancement, fichiers attribués) ; ARB-I-06 (4) (une transaction, une erreur ne laisse ni brouillon ni archive) ; ARB-I-03 (« À quels projets » = `applies_to`, copier une v1 donne une v1).
- **Dépendances** : SM-22 (clos), SM-11 (`createDraft` avec `definition`, clos). Parallèles : SM-23 (essai : `trial.ts`, `trial-view.ts`, `TrialPanel.tsx`, `ScenarioCompare.tsx`), SM-24 (`method-validation.ts`, `ProblemSummary.tsx`, `milestone-editing.ts`, `StepPoints.tsx`) : **je n'y touche pas**.
- **Estimation** : 25 à 40 $ [H] (plan).

## Cartographie de départ ([V] lu à `e0a336d3`)

- **Assistant actuel** : `src/renderer/features/studio/CreateMethodWizard.tsx` (632 lignes, exporte `CreateMethodWizard` et `CreatedMethod`), `guided-flow.ts` (246 lignes : pages `nom/genres/etapes/infos/documents/vues/recap`, `positionLabel` « Étape ‹n› sur ‹m› » :100, `createGuidedMethod`), `core/studio/guided.ts` (732 lignes : `buildGuidedDraft`, **`phases: []`** :646). Ses « étapes » sont les **états des cartes** (workflows), pas les étapes de la méthode (`phases`). Monté par `StudioPage.tsx:331`, ouvert par `onPath('assistant')` (:239) ; après création, `openWizardResult` (:217) ouvre l'éditeur du brouillon (`DraftEditor`).
- **`createDraft`** (`api/core.ts:222-236`) : `definition` (facultative) et `appliesTo` (500 signes) déjà portés (SM-11) ; `createGuidedMethod` l'appelle déjà **en un seul appel** (clé et version imposées par l'appel) ; en cas d'échec rien n'est écrit. Aucun `deleteDraft` (essai `e-methode-assistant.test.ts:317` le garantit).
- **Fonctions pures à réutiliser (lecture seule)** : `editing.ts` `addStep` (:232), `uniqueStepKey` ; `milestone-editing.ts` `addPoint` (:323), `setPointLevel` ; `deliverable-editing.ts` `addDeliverable`/`updateDeliverable` (:52/:67, refus ARB-I-08), `pointChoices` ; `meeting-editing.ts` `addMeeting`/`updateMeeting` (:76/:90, exige une sorte « réunion », trait `meeting`) ; `criticality.ts` `setCriticality` (:84, désigne une question `enum` de `projectFields`) ; `rule-editing.ts` `addRule`/`updateRule`/`ruleProblems` (:258/:273/:187) ; `rule-templates.ts` `ruleFromTemplate` (:38, `null` si la méthode n'a pas la question ; `then: []`, **aucun effet n'est deviné**) ; `ids.ts` `newMethodElementId` ; `method-reader.ts` `minimalForm` (:171, v1 si aucun membre v2, sinon 2).
- **Un document attendu exige une sorte d'élément** (`documentTypes`, repli sur toutes les sortes) ; **une réunion attendue exige une sorte au trait `meeting`** : `buildGuidedDraft` les fournit déjà (genres `document`, `reunion` de `guided.ts:563`). Je pars donc de `buildGuidedDraft` plutôt que de réécrire un modèle de méthode.
- **Essais existants** : `tests/unit-web/e-methode-assistant.test.ts` (319 lignes, fonctions de `guided-flow.ts`) ; `tests/e2e/e-methode-assistant.spec.ts` (252 lignes, ouvre l'assistant actuel : « Étape 1 sur 6 »). La ligne SM-25 d'ARBITRAGE les cite comme fichiers du lot.
- **Registre** : `check-overlaps.mjs --chantier SM-25-STUDIO-ASSISTANT` répond « chantier inconnu » (aucune ligne au registre) → **Demande D3**.
- **Branches non intégrées** [V exécuté, `git fetch --all --prune`, 414 branches distantes ; `git grep` de `wizard-`, `WizardPage`, `Page … sur 7`, `Créer et essayer` sur toutes les branches `sm-*`, `*assistant*`, `*guid*`] : aucune fonction « assistant en 7 pages » ni « Créer et essayer ma méthode » ailleurs ; les branches SM-23 et SM-24 ne sont pas encore poussées. Les seuls résultats sont les fichiers actuels (`CreateMethodWizard.tsx`, `guided-flow.ts`).

## Forme proposée (réversible ; [D] décision citée, [P] proposition d'après le plan, [O] point ouvert)

1. **Sept pages** [D plan/E03] : 1 nom et « À quels projets s’applique-t-elle ? (facultatif) » ; 2 étapes (une par ligne) ; 3 validations (case par étape, « Nom du point ») ; 4 documents attendus ; 5 réunions attendues ; 6 niveaux (criticité) ; 7 règles de la méthode par modèles. « Page ‹n› sur 7 » toujours (7 pages, pas de saut). [Retour] garde les réponses. [Annuler].
2. **« Créer et essayer ma méthode » dès la page 2** [D] : un seul `createDraft` avec `definition` + `appliesTo`, **jamais publié** ; message « Brouillon créé : rien n’est publié. ».
3. **Construction** [P] : `buildWizardDefinition(answers)` (neuf, `core/studio/wizard-model.ts`) part de `buildGuidedDraft` (une sorte « Action » + « Document » si des documents + « Réunion » si des réunions) puis applique **uniquement** les fonctions d'édition existantes ; `minimalForm` rend la plus ancienne forme (**v1 si l'on n'a écrit aucun objet neuf**, critère 4 : étapes seules = v1).
4. **Page 3** [P] : un point « obligatoire » par étape cochée ; nom proposé « Validation de l’étape « ‹étape› » » (modifiable) : proposition réversible (le plan donne l'exemple « Validation de l’étude » sans règle de nommage).
5. **Page 4 et 5** [P] : une ligne par document ou réunion : nom, étape, obligatoire / facultatif ; « demandé pour » = le point de l'étape quand elle en a un, sinon la sortie de l'étape (comme `deliverable-editing`). Un document obligatoire n'est jamais rattaché à un point « pour information » (les points de l'assistant sont tous « obligatoires »).
6. **Page 6** [P] : niveaux de criticité, du plus bas au plus haut, une ligne chacun ; crée **une** question « Criticité » (liste à choix unique) désignée par `setCriticality`. Aucun niveau n'est imposé ni proposé par défaut (aucune règle métier inventée).
7. **Page 7** [P] : seuls sont proposés les modèles de `RULE_TEMPLATES` dont la méthode a déjà la matière (« Criticité » si la page 6 a donné des niveaux ; « Décision d’un point » si la page 3 a donné un point). Les autres (type, budget, fournisseur, données personnelles) demandent une question de la fiche du projet que l'assistant ne crée pas : dit à l'écran, à faire dans l'éditeur. Pour chaque modèle coché, la personne **choisit l'élément visé et l'effet** (aucun effet deviné, comme SM-22).
8. **Erreur d'écriture** [D critère 3] : `createDraft` seul ; échec → phrase claire, réponses gardées, **aucun brouillon** (essayé avec un faux client qui échoue). Pas de `deleteDraft`.
9. **« Préciser davantage »** [D] : bouton de l'assistant à 7 pages, qui ouvre l'assistant actuel tel quel (même code, `phases: []` inchangé) ; le nom déjà écrit est repris.
10. **Essai** [O, Demande D1] : « Créer et essayer ma méthode » doit ouvrir l'essai existant (E10). Cela exige que `StudioPage.tsx` transmette un indicateur à `DraftEditor.tsx` (deux fichiers hors de ma liste) ; sans cette retouche l'éditeur du brouillon s'ouvre et « Essayer ma méthode » y est à un clic. `CreatedMethod` reçoit un champ additif `tryNow: true` que la retouche lira.

## Critères du plan, un par un (mot pour mot)

1. **5 étapes, 2 validations, 3 documents, essayés et publiés en moins de 10 actions principales (SM-30).**
2. **Rien de publié automatiquement.**
3. **Erreur d'écriture : aucun brouillon.**
4. **Sans objet neuf : v1.**
5. **Parcours actuels accessibles.**

## Fichiers attribués (D-202 ; liste FERMÉE ; tout autre fichier = Demande)

- `src/core/studio/guided.ts` (au plus un hunk : voir le journal si touché) ; `src/renderer/features/studio/guided-flow.ts` (type `GuidedApi.createDraft` : champ `appliesTo` additif) ; `src/renderer/features/studio/CreateMethodWizard.tsx` ; `src/renderer/features/studio/studio-guided.css`.
- **Neufs** : `src/core/studio/wizard-model.ts` ; `src/renderer/features/studio/wizard-flow.ts`, `WizardPages.tsx`.
- **Essais neufs** : `tests/unit/sm25-*.test.ts`, `tests/unit-web/sm25-*.test.ts`, `tests/e2e/sm25-assistant.spec.ts`.
- **Essais existants** (cités par la ligne SM-25 d'ARBITRAGE) : `tests/e2e/e-methode-assistant.spec.ts` seulement pour passer par « Préciser davantage » (l'assistant actuel n'est plus l'entrée par défaut) ; `tests/unit-web/e-methode-assistant.test.ts` inchangé s'il reste vert. Chaque retouche est inscrite au journal.
- **Documentation** : cette fiche ; un ADR neuf de `docs/ARCHITECTURE_DECISIONS.md` (ADR-0027, renuméroté à l’intégration : SM-23 a pris ADR-0026).

**Lecture seule** : `milestone-editing.ts`, `deliverable-editing.ts`, `meeting-editing.ts`, `criticality.ts`, `rule-editing.ts`, `rule-templates.ts`, `domain/obligations.ts`, `method-validation.ts`, `DraftEditor.tsx`, `core/contracts/**`. **Non touchés** : SM-23 (`trial*.ts`, `TrialPanel.tsx`, `ScenarioCompare.tsx`) et SM-24 (`method-validation.ts`, `ProblemSummary.tsx`, `milestone-editing.ts`, `StepPoints.tsx`).

**Jamais** : publier depuis l'assistant ; écrire un brouillon avant la validation complète des réponses ; appeler `deleteDraft` ; deviner l'effet d'une règle de la méthode ; imposer un niveau de criticité ; changer `phases: []` de l'assistant actuel ; toucher à une version publiée ou à un projet existant ; réintroduire `Expression_Besoin` ; modifier un contrat ; écrire « règle » seul, « (s) », une clé technique à l'écran.

## Demandes au coordinateur

- **D1 — ouvrir l'essai à la création** (`StudioPage.tsx`, `DraftEditor.tsx`, hors liste) : `openWizardResult(m)` lit `m.tryNow` et passe `{ kind: 'edit', …, tryOnOpen: true }` ; `DraftEditor` reçoit `tryOnOpen?: boolean` et appelle `openTrial()` quand la définition est chargée (une fois). Hunks proposés dans « Restitution ».
- **D2 — guide / glossaire** : mots de l'assistant (« Page ‹n› sur 7 », « Préciser davantage ») à reporter dans `docs/ergonomie/GLOSSAIRE_METHODES.md` et le guide Studio (file `docs/guide/**`).
- **D3 — registre** : ligne `SM-25-STUDIO-ASSISTANT` à inscrire par ORCH (fonctions : assistant en 7 pages, construction `buildWizardDefinition`) ; sans elle `check-overlaps --chantier` ne peut pas répondre.

## Journal

- 2026-11-11 — Étape 0 : fiche écrite sur le code lu à `e0a336d3`, branches relues (P-8). Le contrôle automatique répond « chantier inconnu » (D3) ; revue indépendante `MOMENT = lancement` **non faite par une session distincte** : verdict de la procédure = **« vérification incomplète »** (P-3, P-4), à compléter par ORCH avec D3. Mon propre relevé (P-8, `git grep` sur les branches) ne trouve aucun recouvrement, ce qui ne vaut pas accord.
- 2026-11-11 — Réalisation. Essais rouges commités d'abord (squelettes qui lèvent « non écrit » pour que `typecheck` reste à 0), puis code. **Mutations** (chacune constatée rouge puis annulée) : `minimalForm` retiré ; point non rattaché au document ; doublons sans `foldText` ; plafond 101 ; seuil de niveaux ; niveaux inversés ; élément visé non contrôlé ; modèle « point » toujours offert ; `appliesTo` non envoyé ; bouton avant la page 2 ; `removeItem` sans vidage des règles ; absence de nouvelle tentative sur conflit ; « au moins une étape » retiré ; contrôle `validate` ignoré ; textes « Brouillon créé… » et aide « À quels projets » ; « Créer le brouillon » de l'assistant actuel ; `<DetailedWizard` remplacé. **Deux verts constatés** (modèle choisi deux fois ; bouton « Préciser davantage » masqué par un commentaire) : essais durcis, puis rouges.
- **Retouches d'essais existants** (annoncées, P-6) : `tests/e2e/e-methode-assistant.spec.ts` (2 parcours passent par « Préciser davantage »), `tests/e2e/sm11-versions.spec.ts` (idem), `tests/e2e/sm12-galerie.spec.ts` (« Page 1 sur 7 »), `tests/unit-web/sm11-versions-ecrans.test.ts` (le client commun est dans `WizardPages.tsx`). Aucune autre assertion changée.

## Résultats exacts ([V] exécutés dans le conteneur, Linux, personne devant l'écran)

- `npm run typecheck` : 0 erreur. `npm run lint:boundaries` : conforme. `npm run lint:overlaps` : aucun chevauchement trouvé.
- Essais du lot : `tests/unit/sm25-assistant-noyau.test.ts`, `tests/unit-web/sm25-assistant-flux.test.ts`, `sm25-assistant-ecrans.test.ts` : 40 verts.
- `npx vitest run` complet : 1371 fichiers, 20 essais en échec dans 7 fichiers, dont **6 fichiers d'échecs connus du conteneur** (`documents-one` 4, `formats-pieces` ×2 fichiers, `formats-matrix`, `one-wasm-component` 10, `one-wasm-parity` 2) et **1 de mon fait**, `sm11-versions-ecrans` (1 essai lisait le client dans `CreateMethodWizard.tsx`), corrigé : 28 verts.
- e2e ciblé (assistant actuel, sm11, sm12, sm25) : 14 verts, dont le Test A : 8 actions principales comptées, publié (v1.0.0), le brouillon créé par l'assistant n'est pas publié avant le geste de publication.
- e2e complet (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs --trace off`, 41,3 min) : **524 réussis, 7 ignorés, 1 échec** : `tests/e2e/documents-one.spec.ts:18` (ONE réel), échec connu du conteneur, sans rapport avec le lot. Un premier passage, coupé par son délai de 10 min après 79 essais réussis et aucun échec, est écarté.

## Critères

1. **Test A** : vert en e2e (5 étapes, 2 validations, 3 documents, créés, essayés, publiés, 8 actions < 10). Le compte automatisé définitif revient à SM-30 ; « Essayer ma méthode » coûte un clic de plus tant que D1 n'est pas faite.
2. **Rien de publié** : vert (client sans publication ; e2e : statut `draft` après création).
3. **Erreur d'écriture : aucun brouillon** : vert au niveau du parcours avec un faux client (un seul appel d'écriture, rejeté). Non rejoué en e2e (pas de moyen d'y forcer une erreur d'écriture) ; l'atomicité de `createDraft` relève de SM-11.
4. **Sans objet neuf : v1** : vert (noyau et e2e).
5. **Parcours actuels accessibles** : vert (« Préciser davantage », trois specs actuelles vertes).

## Limites

Rien n'a été vu par une personne, ni sous Windows. D1 (ouverture directe de l'essai) non faite. Les modèles de règles autres que « Criticité » et « Décision d’un point » ne sont pas offerts. Relance 1 : une étape que l'on retire à la page 2 emporte sa validation, ses documents et ses réunions (dit à l'écran) ; une ligne vidée puis réécrite compte comme un retrait, et une ligne coupée en deux (Entrée au milieu) aussi : le rattachement est alors à refaire. Le renommage d'une seule ligne à la fois garde ses rattachements.

## Relance 1 (revue adverse ORCH g38, commit `320ed249`)

- **Défaut constaté** (Y4) : `tests/unit/sm25-revue-g38.test.ts` lancé d'abord : 7 verts, **Y4 rouge** pour la bonne raison (`rattacheAilleurs: true` : retirer « B » faisait poser « Valider B » sur « C », sans erreur). Cause : `validations` et `WizardItem.step` indexés par position, `onChange({...a, stepsText})` sans réconciliation. `npm ci` nécessaire d'abord (conteneur sans `node_modules`).
- **Correction** : `setStepsText` (`wizard-flow.ts`) réconcilie à chaque changement : lignes inchangées retrouvées par leur texte (même déplacées), lignes renommées appariées dans l'ordre si autant de lignes changent qu'il y en a de nouvelles, sinon retrait de l'étape avec sa validation, ses documents et ses réunions ; cibles des règles de la méthode décalées ou à rechoisir ; avis `stepNotice` (champ additif facultatif de `WizardAnswers`) affiché sous la liste, page 2. `removeItem` inchangé. Y4 adapté : il passe par `setStepsText` (le chemin réel de l'écran) ; l'assertion est la même.
- **Essais** : `tests/unit/sm25-etapes-rattachements.test.ts` (retrait au milieu, au début, à la fin ; réordonnancement ; ajout au milieu ; renommage ; `removeItem`).
- **Mutation** : `setStepsText` réduit à `{...a, stepsText}` → 7 essais rouges (6 + Y4) ; annulée. `npm run typecheck` : 0 erreur.
- **Vitest complet** (`npx vitest run`, après correction) : 1373 fichiers, 1364 réussis, 3 ignorés, **6 en échec, 19 essais en échec**, tous dans les fichiers connus du conteneur (ONE) : `documents-one` (integration), `formats-pieces` (integration et unit), `formats-matrix`, `one-wasm-component`, `one-wasm-parity`. Aucun essai `sm25` ni `sm11` en échec ; 14912 essais réussis.
- **e2e complet** (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs --trace off`, 44,4 min) : **524 réussis, 7 ignorés, 1 échec** : `tests/e2e/documents-one.spec.ts:18` (« Le lecteur OneNote facultatif est absent »), échec connu du conteneur, sans rapport avec le lot.
- **Limite** : l'avis de retrait d'étape affiché à la page 2 n'est couvert que par la logique pure (`stepNotice`), pas par un essai e2e ni de rendu. Rien vu par une personne, ni sous Windows.

## Clôture (ORCH, 2026-11-11)

Intégré et clos par l'intégration g38 (D-204) ; ADR-0027 ; résultats, correctifs d'intégration, réponses aux Demandes et points ouverts : D-204.
