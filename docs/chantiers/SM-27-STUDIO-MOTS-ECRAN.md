# SM-27-STUDIO-MOTS-ECRAN — Mots de l’écran : « Étape », « Statut » des cartes, « État » des versions (§4, Q-MOT [D], ARB-R-07, D-133)

- **Branche** : `claude/sm-27-studio-mots-ecran`, depuis la tête `cc4c0a19` (D-207 : SM-27 lancé **seul**, aucun autre lot ne touche les écrans pendant ce temps).
- **Identifiant** : `SM-27-STUDIO-MOTS-ECRAN` (lot SM-27 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md` §4 ; **Q-MOT [D]** ; ARB-R-07 ; D-133).
- **UC** : aucun UC nouveau (mots affichés). Touche tous les écrans qui disent une étape : UC-07, UC-09, UC-12, UC-14, UC-20, UC-22, UC-26 (Kanban). Couverts **seulement sur preuve** (« Limites »).
- **Estimation** : 25 à 45 $ [H] (plan).

## Mots décidés (Q-MOT [D], plan §4, ARB-R-07, ARB-R-08) — gardés tels quels

- **« Étape »** = grande étape d’une méthode, partout (ex « Phase » à l’écran). Sens technique inchangé : `phase`, `phases`, `phaseKey`, `current_phase`, `project_phases` restent des identifiants.
- **« Statut »** remplace « Étapes » pour les **états d’une carte** (`MOTS.steps` de `mots-methodes.ts`, fiche, historique ; « déplacer une carte ne change jamais son statut »). Sens technique inchangé : `workflow`, `states`, `state`.
- **« État »** : titre de la colonne des versions du Studio. « États retenus » (`ModulesEditor.tsx:514`) et « États qui disparaissent » (`MigrationPanel.tsx:234`) à relire (voir critères).
- Mots déjà imposés, **gardés** : « exception justifiée » (jamais « dérogation ») ; « fourni » / « tenue » ; « règle de la méthode » (jamais « règle » seul) ; aucun « (s) » nouveau ; apostrophe ’ ; « Avancement » réservé au tableau de bord ; jamais `Expression_Besoin`.

## Inventaire par script — **avant tout changement** [V exécuté]

Script : `node scripts/sm27-inventaire.mjs [--detail] [--racine src|tests|docs/guide]` (lecture seule ; neuf, fiche seule). Il extrait des fichiers les **textes affichés** (chaînes avec espace ou majuscule initiale, texte JSX ; commentaires, SQL et fichiers de migration écartés) qui contiennent « étape » ou « phase », et les classe : `PHASE` ; `ETAPE-numero` (« Étape ‹n› sur ‹m› », « étape 2 » d’un assistant : sens **autre**, reste) ; `ETAPE-etats-carte?` (le texte parle aussi de statut, carte, colonne, tableau, état : à relire un par un) ; `ETAPE-grande-etape?` (le reste : grande étape **ou** états d’un type, à trancher à la lecture : le script ne le sait pas, le classement est une aide, pas un verdict).

| Racine | PHASE | ETAPE-numero | ETAPE-etats-carte? | ETAPE-grande-etape? |
|---|---|---|---|---|
| `src` (fichiers contenant « étape » : 203 ; « phase » : 176) | 108 textes / 51 fichiers | 23 / 13 | 52 / 35 | 255 / 76 |
| `tests` (fichiers contenant « étape » : 533) | 240 / 102 | 70 / 44 | 186 / 82 | 597 / 191 |
| `docs/guide` | voir `grep -rniE phase docs/guide` : 10 fichiers | — | 4 / 1 | 4 / 2 |

(Les chiffres du plan — 158 fichiers de `src`, 411 d’essais — comptaient tout « étape », y compris commentaires et identifiants ; ceux-ci sont les textes affichés seuls. L’écart est dit, pas corrigé : les deux sont des mesures exécutées de choses différentes.)

**Constat de lecture** [V lu] :
- `mots-methodes.ts:54`–`:60` : `MOTS.steps = 'Étapes'` = les états d’une carte (« Les étapes », « Étapes du type » dans l’éditeur de jeux d’états, `WorkflowsEditor.tsx:576`) ; `FRISE` (:77) dit « étape » = grande étape (SM-09) ; son commentaire dit que l’onglet des réglages garde « Phases » jusqu’à SM-27.
- Les deux sens coexistent dans le **même** vocabulaire de l’écran : `ViewsPhasesEditor.tsx` (« Phases ») à côté de `FRISE` (« étape ») ; `PhasesTab.tsx` (« Phases du projet », onglet « Phases et jalons ») ; `core/domain/method-validation.ts` (« Phase en double » à côté de « Étapes en double » : le second est une **erreur de jeu d’états**, le premier d’étape).
- Les textes de **l’état d’une carte** qui disent « étape » : `core/domain/board-done.ts:13,16`, `core/studio/trial.ts:149,219,244`, `trial-view.ts:32,46,125`, `kanban-*-messages.ts` (« Elles gardent leur étape », « La nouvelle carte commence à l’étape de départ », « Un bouton ne change jamais l’étape d’une carte »), `backend/modules/documents/service.ts:3766,3778` (« Le statut change par un passage d’étape »), `imports/service.ts`, `sync/index.ts`, `automation-*`.
- **Colonne des versions** : à repérer à la lecture de `src/renderer/features/studio/VersionsPanel`/catalogue (voir critère 5).

## Fichiers attribués (D-207)

- Textes affichés de `src/renderer/**`.
- `src/core/**` : **chaînes seulement**, jamais une clé, une structure, un champ ; `src/backend/**` seulement pour les phrases rendues à l’écran (message d’erreur), jamais SQL ni migration.
- `docs/ergonomie/GLOSSAIRE_METHODES.md`, `docs/guide/**` (noms de fichiers du guide inchangés : `05-phases-jalons.md` est une cible de liens), `tests/**` (les essais qui lisent ces textes, dont `tests/unit-web/e-methode-mots.test.ts`).
- Neufs : cette fiche, `scripts/sm27-inventaire.mjs`, ligne au registre (`REGISTRE_RESPONSABILITES.md`).

## Interdits « Jamais »

- **Jamais** un identifiant, une clé, un nom de champ ou de colonne en base : `phase`, `phaseKey`, `phases`, `current_phase`, `project_phases`, `phase_key`, `states`, `workflow`, `workflows` ; clés de `MOTS`, `FRISE` ; noms de fichiers (`PhasesTab.tsx`, `05-phases-jalons.md`).
- **Jamais** un contrat (`src/core/contracts/**`), ni une méthode fournie figée (`src/core/methods/library/*-1.0.0.ts`, `*-2.0.0.ts`, `src/core/methods/builtin/**` : empreintes gelées). Un texte de ces fichiers qui dit « phase(s) » est une **Demande**, pas une édition.
- **Jamais** une ancienne ligne du Journal (historique en ajout seul, ARB-R-07) ni le nom propre d’une méthode publiée (« Étapes contrôlées (inspirée de PRINCE2®) », « Méthode par phases » : le nom d’une méthode fournie figée).
- **Jamais** `Expression_Besoin`, ni une règle métier : un mot douteux = proposition réversible, dite telle, ou Demande.

## Critères du plan, un par un (état au départ)

1. Plus aucun « Étape » ni « Étapes » affiché au sens des états d’une carte (« Statut ») — **à faire** ; 52 textes à relire un par un, plus la lecture de ceux de la colonne « grande-étape ? ».
2. Plus de « Phase » à l’écran, hors Journal ancien et noms propres publiés — **à faire** (108 textes `src`).
3. e2e et unit-web verts — **à prouver** en fin de lot.
4. `e-methode-mots.test.ts` vert, étendu : garde par balayage — **à faire** (rouge d’abord).
5. Colonne des versions : « État » — **à faire** (lecture du code à l’étape suivante).

## Méthode

1. Étape 0 (cette fiche + inventaire par script) ; commit.
2. Essais **rouges** d’abord, commités : la garde par balayage dans `e-methode-mots.test.ts` échoue avant (mots interdits : « Phase(s) » ; « Étape(s) » au sens d’un état de carte ; « (s) ») ; `npm run typecheck` à 0 à chaque commit.
3. Textes : règles de réécriture appliquées **aux chaînes seulement** (jamais un identifiant, jamais `${…}` ni `{{…}}`), puis relecture un par un des états de carte ; essais mis à jour à la source des textes qu’ils lisent.
4. Mutation constatée : réintroduire un mot interdit fait rougir la garde.
5. Fin : `npx vitest run` complet, `node scripts/build.mjs` puis `node scripts/run-e2e.mjs`, résultats exacts ici ; `lint:boundaries`, `lint:overlaps`.

## Demandes (ouvertes au départ)

- **D1** `docs/ergonomie/GLOSSAIRE.md` (fichier d’A1, hors attribution) : la ligne « workflow → étapes » devient « workflow → statuts » ; `e-methode-mots.test.ts` lit cette ligne (`VALIDES_A1`) et reste identique à elle tant qu’elle n’est pas changée. À décider par ORCH.
- **D2** Méthodes fournies figées (`library/*-1.0.0.ts`, `*-2.0.0.ts`, `builtin/*`) : leurs descriptions disent « phase(s) » (liste exacte à la section « Résultats »). Gelées : aucune édition ; à trancher (nouvelle version fournie ? tolérance écrite ?).
- **D3** `docs/guide/**` : captures d’écran (`CAPTURES_A_RELIRE.md`) qui montrent encore « Phases » : à reprendre par une personne sous Windows ; texte seulement dans ce lot.

## Journal

- 2026-11-11 : fiche écrite sur le code réel, inventaire par script, ligne au registre (`actif`). Aucun texte changé.
