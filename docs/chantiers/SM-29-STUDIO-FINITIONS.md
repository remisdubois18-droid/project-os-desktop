# SM-29-STUDIO-FINITIONS — Finitions du Studio : mots simples, accessibilité, petit écran, performance, et Demandes encore ouvertes (§2, §4, §31 à §33, §60)

- **Branche** : `claude/sm-29-studio-finitions`, créée depuis la tête extraite **`bfb358b4`** (D-209 : SM-29 et SM-30 lancés ; SM-10 à SM-27 et SM-33 intégrés).
- **Identifiant de chantier** : `SM-29-STUDIO-FINITIONS` (lot SM-29 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, § « SM-29 » ; `docs/studio/MISSION_STUDIO.md` §2, §4, §31, §32, §33, §60).
- **UC** : UC-10 (conditions, règles), UC-09 et UC-11 (documents et réunions attendus), UC-20 (essai) — couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : D-133, D-139, D-195 (`obligations.ts` : fonction unique des attendus), D-198, D-201, D-204, D-208, **D-209** (fichiers attribués à ce lot). Parallèle : **SM-30** (n'écrit que `tests/e2e/sm30-*` et `tests/integration/sm30-*` : je n'y touche pas).
- **Estimation** : 25 à 45 $ [H] (plan), plus les Demandes reprises.

## Cartographie de départ ([V lu] à `bfb358b4`)

| Sujet | Où c'est | Constat |
|---|---|---|
| Problèmes « à vérifier » de la méthode | `simulation.ts:352` : `milestoneProblems(def)` rangés sous `impossible_condition` | L'étiquette dit « condition impossible » pour tout (SM-24 P1) |
| Cible d'un problème | `issue-text.ts:78` `targetOfPath` : seulement `phases` → étape, `documents` → document, sinon élément | `deliverables`, `conditionalRules`, `phases[i].points[j]` tombent sur « élément » |
| Onglet d'un chemin | `paths.ts:30` `targetOf` : `deliverables`, `expectedMeetings`, `deliverableCategories`, `conditionalRules`, `projectCriticality` → défaut « Général » | Pas d'onglet des règles ; `EditorTab` n'a pas `rules` |
| Aller à un problème | `DraftEditor.tsx:304` `goToProblem` : accepte `phases[i]` seulement | `phases[i].points[j]` passe par `navigate`, n'ouvre pas l'étape |
| Éditeur de règles | `RulesEditor.tsx:116` `ProjectFieldsRules`, monté sous l'onglet « Champs du projet » (`DraftEditor.tsx:736`) | Écart dit par SM-22 ; onglet dédié = Demande D2 de SM-22 |
| Essai à la création | `WizardPages.tsx:291` rend `tryNow: true` ; `StudioPage.tsx:217` `openWizardResult` ne le lit pas | L'éditeur s'ouvre sans l'essai |
| Points effectifs | `backend/modules/core/phases.ts:218` `stepPoints` (retourne le point inversé quand une règle l'ajoute ou le retire) ; copie dans `trial.ts` (`addPoint`) | Deux copies de la même règle |
| Corruption de modèle | `pack-import.ts` à l'import (SM-18/19) ; rien à la publication | Demande DC de SM-24 |
| Glossaire | `docs/ergonomie/GLOSSAIRE.md:55` « workflow, workflows → étapes » ; lu par `tests/unit-web/e-methode-mots.test.ts` (`VALIDES_A1`) | Mot en conflit avec « Étape » (SM-27) |
| « dérogation » affiché | `src/renderer/features/projects/remote-history.tsx:139` | Seul affichage restant (plan) |
| Installation | `node_modules` absent au départ ; `npm ci --ignore-scripts` fait ; `npm run typecheck` à 0 | — |

## Critères, un par un (plan)

1. **§60 au clavier seul** : essai e2e `tests/e2e/sm29-accessibilite.spec.ts` — Studio → nouvelle méthode → étapes, validations, documents, réunions, règle → essayer → corriger → publier → créer un projet → nouvelle version → publier, sans souris (Tab, Maj+Tab, Entrée, Espace, flèches). Un clic nécessaire = un défaut corrigé ou une limite écrite.
2. **Trois tailles** : `tests/e2e/sm29-petit-ecran.spec.ts` — 1024×640, 1366×768, 1920×1080 : pas de défilement horizontal de la page (`scrollWidth ≤ clientWidth`) sur la galerie, l'éditeur (chaque onglet), l'essai, la publication, l'assistant.
3. **Seuils §33** : jeu de test conséquent (30 étapes, 200 documents, 100 règles, 50 réunions, plusieurs niveaux de criticité) ; mesures consignées plus bas ; seuils de départ [P, réversibles] : ouverture de l'éditeur, déplacement d'une étape, recalcul des règles, essai, vérification avant publication — chacun sous une borne écrite au journal.
4. **Aucun mot interdit** (§4) : garde de `tests/unit-web/e-methode-mots.test.ts` verte ; « dérogation » de `remote-history.tsx` → « exception justifiée ».

Aussi (§31) : focus visible, contraste clair et sombre, zoom 200 %, jamais la couleur seule, erreurs de formulaire lisibles (rôle `alert`), noms accessibles. Contrôle automatisé : dans l'essai e2e (noms accessibles, focus visible, états portés par un texte) ; **pas** de contrôleur de contraste externe (aucune dépendance neuve) : calcul du rapport sur les couleurs des variables de thème, essai unitaire.

## Demandes reprises, une par une

| Demande | Ce que fait ce lot | Essai rouge d'abord |
|---|---|---|
| SM-24 **DA (1)** `simulation.ts` | `'method_check'` ajouté à `SIMULATION_RULES` ; ce que `milestoneProblems` rend hors jalons passe sous cette règle (les prérequis de jalon restent `impossible_condition`) | `tests/unit/sm29-simulation-method-check.test.ts` |
| DA (2) `issue-text.ts` | `targetOfPath` : `deliverables[…]`/`expectedMeetings[…]` → `document`, `conditionalRules[…]` → `rule`, `phases[i].points[…]` → `point` | `tests/unit-web/sm29-cibles-problemes.test.ts` |
| DA (3) `paths.ts` | `deliverables`, `expectedMeetings`, `deliverableCategories` → onglet « Étapes » ; `conditionalRules`, `projectCriticality` → onglet « Règles de la méthode » | même essai |
| DA (4) `goToProblem` | un chemin `phases[i].points[j]` ouvre l'étape i | e2e (critère 1) et essai unit-web du motif |
| SM-24 **DE** guide | `docs/guide/03-methodes-studio.md` : phrase « viendront avec SM-24 » réécrite | essai de la garde de mots (aucune promesse restée) |
| SM-24 **DC** publication | « Corruption de modèle » : service des méthodes (`methods.ts`), à la publication d'une version dérivée d'une version qui a des modèles liés à des documents attendus : empreinte et fichier relus ; bloquant en français | `tests/integration/sm29-publication-modeles.test.ts` |
| SM-22 **D2** | Onglet « Règles de la méthode » (`EditorTab` + `TABS`) ; `RulesEditor` y déménage ; `ProjectFieldsRules` garde le refus de retrait d'une question lue (le retrait se fait sous « Champs du projet », le refus y reste) | e2e `sm22-regles` mis à jour (témoin, jamais affaibli) |
| SM-25 **D1** | `openWizardResult` lit `tryNow` ; l'écran `edit` porte `tryOnOpen` ; `DraftEditor` appelle `openTrial()` une fois à l'ouverture | e2e `sm29-accessibilite` / `sm25-assistant` (un clic de moins) |
| SM-25 **D2** | Mots de l'assistant (« Page ‹n› sur 7 », « Préciser davantage ») au glossaire `GLOSSAIRE_METHODES.md` et au guide | `e-methode-mots` |
| SM-23 **D2** | `effectivePoints(model, rules)` remonté dans le noyau (`domain/obligations.ts` ou `domain/phases.ts`, selon le propriétaire du contrat) ; `PhaseService.stepPoints` et `trial.ts` l'appellent ; `sm23-essai-parite-moteur` reste vert | `tests/unit/sm29-points-effectifs.test.ts` |
| SM-27 **D1** | `GLOSSAIRE.md` : « workflow → statuts » ; `e-methode-mots.test.ts` (`VALIDES_A1`) lit la même ligne | l'essai existant est le témoin |

## Fichiers (liste fermée par D-209)

`src/renderer/features/studio/**`, `src/renderer/features/projects/**` (dont `remote-history.tsx`), `src/core/studio/{simulation,issue-text}.ts`, `src/core/studio/trial.ts`, le service des méthodes (`src/backend/modules/core/methods.ts`) pour DC, `src/core/domain/obligations.ts` ou `domain/phases.ts` et `src/backend/modules/core/phases.ts` pour la remontée de SM-23 D2, `docs/guide/**`, `docs/ergonomie/GLOSSAIRE*.md`, cette fiche, `tests/**/sm29-*`, et les essais existants qu'un changement d'écran rend faux (témoin mis à jour, dit au journal, jamais affaibli). **Neufs** : `tests/e2e/sm29-accessibilite.spec.ts`, `tests/e2e/sm29-petit-ecran.spec.ts`.

## Jamais

Contrats (`src/core/contracts/**`) autrement qu'en **ajout annoncé** ici (aucun attendu) ; méthodes fournies figées (`library/*-1.0.0.ts`, `*-2.0.0.ts`, `builtin/**`) ; `tests/e2e/sm30-*` et `tests/integration/sm30-*` ; `Expression_Besoin` ; migration (aucune attendue : un projet existant et les versions publiées ne changent pas) ; règle métier inventée (proposition réversible, dite telle, ou Demande) ; `.claude/worktrees`. Mots : apostrophe ’, aucun « (s) » neuf, « Étape », « Statut », « État », « exception justifiée », « fourni »/« tenue », « règle de la méthode ».

## Procédure de contrôle des chevauchements (`docs/chantiers/controle/PROCEDURE.md`)

`npm run lint:boundaries` : conforme. `npm run lint:overlaps` : « aucun chevauchement trouvé » (à `bfb358b4`). Le registre n'a pas de ligne `SM-29-STUDIO-FINITIONS` : **Demande R1** (ORCH). Recherche dans les branches non intégrées : seules `origin/claude/scr-integration` et cette branche existent dans ce conteneur ; `remote-history`, `effectivePoints`, `method_check` ne figurent dans aucune autre.

## Plan d'étapes (poussé après chacune)

0. Fiche (ce commit). 1. SM-27 D1 + SM-24 DE + SM-25 D2 (documents). 2. SM-23 D2. 3. SM-24 DA. 4. SM-24 DC. 5. SM-22 D2 + SM-25 D1. 6. Mots (« exception justifiée »). 7. Accessibilité (clavier, focus, contraste). 8. Petit écran. 9. Performance. 10. Suites complètes, résultats.

## Journal

- 2026-11-12 — **Étape 0** : fiche écrite sur le code réel ; `lint:boundaries` et `lint:overlaps` propres ; `typecheck` à 0 ; installation faite.

## Limites et décisions ouvertes (au départ)

Rien n'est vu par une personne ni sous Windows. Les seuils du critère 3 sont des propositions réversibles. Demande R1 : ligne au registre.
- 2026-11-12 — **Étape 1 (documents)** : SM-27 D1 (`GLOSSAIRE.md` « workflow → statuts », `e-methode-mots` `VALIDES_A1` aligné) ; mutation : ligne remise à « étapes » → 1 rouge (« identiques aux lignes validé »), annulée. SM-24 DE : phrase « viendront avec SM-24 » réécrite. SM-25 D2 : mots de l'assistant au glossaire (« Phrases ») et section « Créer ma méthode en sept pages » au guide.
- 2026-11-12 — **Étape 2 (SM-23 D2)** : essai rouge `sm29-points-effectifs` (4 rouges : fonction absente), commité ; `effectivePoint`/`effectivePoints` ajoutés à `domain/obligations.ts` (ajout, aucun contrat) ; `PhaseService.stepPoints` et `evaluateScenario` les appellent (la copie est retirée). Vert : 4/4 + `sm23-essai-parite-moteur`, `sm23-scenarios`, `sm22-regles-evaluation` (65). Mutation (la fonction rend le point tel quel) : 1 rouge (`sm29-points-effectifs`) ; la parité de SM-23, elle, **reste verte** sous cette mutation (elle ne joue pas un point ajouté par règle en pratique) : constat, non corrigé ici (essai de parité de SM-23 non modifié).
- 2026-11-12 — **Étape 3 (SM-24 DA, SM-22 D2)** : essais rouges commités d'abord (`sm29-simulation-method-check`, `sm29-cibles-problemes` : 23 rouges sur 31). Code : `method_check` (`simulation.ts`, libellé « À vérifier » dans `SimulationPanel`) ; `targetOfPath` (document / règle / point) ; `targetOf` (documents, réunions, catégories → « Étapes » ; règles, criticité → onglet « Règles de la méthode ») ; `stepIndexOf` (`paths.ts`) utilisé par `goToProblem` : un point ou ses prérequis ouvrent l'étape. Onglet « Règles de la méthode » (`EditorTab` + `TABS`, `canEdit` réel au lieu du `true` fixe de l'ancien montage) ; chaque règle porte l'identifiant `studio-conditionalRules-i` (cible de « Aller à la règle de la méthode »). Le refus du retrait d'une question lue reste sous « Champs du projet » (`ProjectFieldsRules`). **Témoins mis à jour (rien d'affaibli)** : `sm22-ecrans-regles` (règles plus sous les champs : 0 ; onglet présent), e2e `sm22-regles` (onglet des règles ; retour aux champs pour le refus, puis aux règles), `a1-glossaire` et `m1-mots-ecrans` (liste lue : « statuts »). Mutation : onglet retiré de `TABS` → 1 rouge, annulée. Vert : unit-web 254 fichiers, e2e `sm22-regles`, `sm25-assistant`, `sm10-problemes-publication` (17).
- 2026-11-12 — **Étape 4 (SM-24 DC)** : essai rouge `sm29-publication-modeles` (2 rouges sur 4 : fichier changé et fichier absent se publiaient ; deux témoins verts) commité d'abord. `MethodService.publish` appelle `damagedTemplateIssues` (jamais au rejeu) : pour chaque document attendu de la version publiée relié (module Documents, `document_template_links`) à un modèle non archivé de la même sorte, la dernière version publiée du modèle doit avoir son fichier au code de contrôle enregistré ; sinon bloquant en français, au chemin `deliverables[i]` (donc « Aller au document », onglet « Étapes »). Absence tolérée dans l'espace du point et pour un fichier plus gros que `CONTENT_MAX_BYTES` en équipe (règle de `integrity.ts`). **Écart dit** : `methods.ts` ne peut pas importer `documents/folder.ts` (frontières) ; la résolution du chemin (4 lignes, `documentsFolderOf` + `DOCUMENTS_FILES_PREFIX` de la couche `workspace`) est recopiée : **Demande R2** (ORCH) : l'exporter de la couche `workspace` pour un seul responsable. Mutations : code de contrôle ignoré → 1 rouge ; filtre « document encore attendu » retiré → 1 rouge ; filtre « non archivé » retiré → 1 rouge ; chacune annulée. Vert : 86 essais d'intégration voisins (`sm19`, `sm11`, `sm10`, `methods`, `g36`).
- 2026-11-12 — **Étape 5 (SM-25 D1)** : e2e `sm25-assistant` modifié d'abord (l'essai doit être ouvert après « Créer et essayer ma méthode », la région des problèmes lue par son libellé dans le document, Test A : 7 actions au lieu de 8) : **rouge** pour la bonne raison (dialogue de l'essai absent), commité. Code : `StudioPage` (`tryOnOpen` porté par l'écran `edit`, lu de `tryNow`) et `DraftEditor` (prop `tryOnOpen`, un effet, une seule fois, **avant** les retours anticipés pour garder le nombre de crochets ; premier essai d'écriture : l'effet était après le retour anticipé, corrigé avant tout essai). Vert : e2e `sm25-assistant` (2/2) et garde de structure `sm29-essai-a-la-creation` (2).
- 2026-11-12 — **Étape 6 (mots, critère 4)** : essai rouge `sm29-mots-ecran` (2 rouges : un seul « dérogation » affiché dans tout `src/renderer`, `remote-history.tsx:139`), commité d'abord ; `remote-history.tsx` dit « exception justifiée » (vert) ; mutation (mot remis) : 2 rouges, annulée. **Témoin mis à jour** : `m1-mots-ecrans` (« remote-history garde son seul mot » devient « l'exception est levée » : le mot est absent et « exception justifiée » présent ; rien d'affaibli). **Constat dit, non corrigé** : `src/core/access/catalog.ts:948` écrit « dérogation tracée » dans la description d'un droit (texte du noyau, hors attribution) : **Demande R3** (ORCH) si cette description est affichée à l'administrateur. Un incident de manipulation (retour arrière de deux essais non commités par une commande `git checkout` de ma part) a été corrigé en refaisant les deux fichiers, sans effet sur les commits.
