# SM-16-STUDIO-CE-QUI-CHANGE — « Ce qui change » entre deux versions d’une méthode (§25, §26)

- **Branche** : `claude/sm-16-studio-ce-qui-change` (depuis la tête de `claude/scr-integration` ; SHA de départ : `a41e88309b0a294d81cdeb699e1e828bb1e71228`, SM-10 à SM-13 intégrés).
- **Identifiant de chantier** : `SM-16-STUDIO-CE-QUI-CHANGE` (lot SM-16 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-16 », critères (1) à (4) ; §3.2 (socle d’essais), §3.3 (bornes), §3.4 (un seul détenteur par contrat), §3.5 (files : `PublishDialog.tsx` SM-10 → 11 → **16** ; écrans du Studio SM-12 → 13 → **16** → 18) ; ligne « SM-16 » de `docs/studio/phase0/ARBITRAGE.md` § Lots (`:295-298`) ; ARB-R-14 (comparer deux projets : « ce qui change entre leurs versions », lot SM-26 qui **réutilise** la fonction de ce lot) ; ARB-I-12 (pas de fausse continuité : une clé d’étape neuve n’est jamais celle d’une version antérieure) ; ARB-I-20 et §3.6 (mots : « règle de la méthode », « documents », « État ») ; maquette `docs/studio/maquette/studio-maquette.html`, fonctions `diffDefs`/`diffHtml` (`:578-630`), écrans « Ce qui change » (`:1494`, `:1694`, `:1742`, `:1789`, `:1812`)).
- **UC** : UC-13 (publier, versionner : voir ce que la version change avant de la publier et sur sa page). UC-14 seulement pour la lecture (« ce qui change » avant de passer un projet à une version : le **passage** est SM-26). Un UC n’est dit couvert que sur preuve, voir « Limites ».
- **Décisions** : D-133 (une méthode est une donnée ; versions publiées immuables ; aucune fonction supprimée ; non-informaticien : mots simples) ; D-139 (Q-MOT : « État » ; Q-VALIDATIONS : deux niveaux de point ; Q-FORMAT : nouvelle forme acceptée, v1 gardée) ; D-145 (« à compléter » / « non applicable » : **hors lot**, SM-26) ; D-192 (SM-12, SM-13 clos : galerie, contrat v2) ; **D-193** (séparation des fichiers : voir « Fichiers attribués » ; fiche écrite par la session, relue par ORCH).
- **Dépendances** : SM-13 (contrat v2 : identifiants `id` des documents, réunions, points, règles ; lecteur unique), SM-10 (`PublishDialog.tsx` extrait), SM-11 (versions, « État », note de version), SM-12 (page d’une version, `MethodVersions.tsx`) — tous clos. Parallèles : SM-14 (file `core/**`, `PhasesTab.tsx`, `ClosurePanel.tsx`, `StepPoints.tsx`), SM-15 (`CriticalityEditor.tsx`, `studio/criticality.ts`) : **aucun fichier commun**.
- **Estimation** : 20 à 35 $ [H] (plan).

## Cartographie de départ ([V lu] à `a41e8830`)

- **Aucune différence entre versions n’existe aujourd’hui** [V exécuté : `grep -rn -i "diff" src` ne renvoie aucun calcul de méthode ; `studio.diff` n’est inscrit ni à `api/studio.ts` ni au catalogue ; P-8 : `git grep` de `method-diff|ChangesView|diffMethods|studio.diff` sur les 404 branches distantes : **aucun** fichier de code, seulement des essais qui contiennent la phrase « Ce qui change. » comme texte d’une note de version (`tests/integration/sm11-versions.test.ts:145`)]. La maquette porte le calcul et le texte attendus : `diffDefs` (`:578`) — étapes par `id` (ajoutée, supprimée, renommée, ordre), questions, documents, réunions, règles, points ; `diffHtml` (`:624`) — la ligne `+ … · − … · ~ …` et « Voir le détail des règles de la méthode ».
- **Contrat** `src/core/contracts/method.ts` (v1) et `method-v2.ts` (v2) [V lu] : `MethodDefinition` est **un seul type structurel** (la forme v2, membres neufs facultatifs, `formatVersion` 1 ou 2). Identité de chaque genre :
  - **par identifiant** (v2) : `deliverables[].id`, `expectedMeetings[].id`, `conditionalRules[].id`, `deliverableCategories[].id`, `phases[].points[].id` (`method-v2.ts:90-133`, `:156-221`) ;
  - **par clé** (v1 et v2, déjà stables) : étapes `phases[].key`, sortes `objectTypes[].key`, champs `fields[].key` et `projectFields[].key`, états `workflows[].states[].key`, vues `views[].key`, rôles de projet `projectRoles[].key` ;
  - **sans identifiant** (v1, limite écrite par le plan) : la sortie d’étape (`phases[].exit`) et la clôture (`closure`) sont rattachées à leur étape ; les **prérequis** (`checks[]`) d’une sortie, d’un point ou de la clôture n’ont pas d’`id` en v1 (facultatif en v2) : comparés **par position et par contenu**.
- **Lecture des deux définitions sans appel neuf** [V lu] : `methods.get {key, version}` rend la définition stockée (`api/core.ts:217`) ; `StudioPage.tsx:53` la lit déjà pour la page d’une version, `DraftEditor.tsx:112` pour le brouillon ; `methods.list` (`:216`) rend les versions de la clé (statut, version). **`studio.diff` n’est donc pas nécessaire** : la différence est une fonction pure des deux définitions, calculée dans l’écran (voir Demande S1).
- **Où poser l’affichage** [V lu] : `PublishDialog.tsx:77-183` (fenêtre de publication ; sa définition à publier est `def`, sa clé et sa version sont dans `def`) ; page d’une version `StudioPage.tsx:40-131` (`MethodVersions` puis `MethodViewer`) — la page connaît `methods` (résumés de toutes les versions) et lit déjà la version affichée. `DraftEditor.tsx:856` rend `PublishDialog` : **non attribué** (file `DraftEditor.tsx` : SM-23) ; la fenêtre lit donc elle-même la version précédente par les appels existants plutôt que de recevoir une propriété neuve de l’éditeur.
- **Essais existants qui lisent ces écrans** [V lu] : `tests/unit-web/e-methode-publication.test.ts:13-130` et `sm11-versions-ecrans.test.ts:19-175` rendent `PublishDialog` en rendu statique (sans effet) ; quatre essais `?raw` (`e-methode-publication`, `-assistant`, `-essai-ecran`, `-mots`) lisent les sources, dont **tout** `features/studio` et `core/studio` (mots interdits) : tout texte neuf doit les passer.
- **Mots** [V lu, §3.6] : « règle de la méthode » (jamais « règle » seul), « documents » (pas « livrables »), « État » ; version à trois nombres ; apostrophe ’. Aucun identifiant technique à l’écran (critère (4)).

## Forme proposée (réversible ; [D] décision citée, [P] proposition, [O] point ouvert)

1. **Fonction pure, aucun appel neuf** [D] brief D-193 : `diffMethods(avant, après)` dans `src/core/domain/method-diff.ts` (aucun import de React, de `api/client.ts` ni de zod ; seulement des types de contrat) rend une **liste de changements** `{ kind, change, name, before?, details[], where? }` ; aucun identifiant ni aucune clé n’y figure, seulement des **noms affichés** (libellés des deux versions). [P] `studio.diff` n’est pas inscrit (Demande S1).
2. **Genres comparés** [P] (la mission : étapes, points, documents, réunions, champs ; plus ce que le contrat porte) : étape ; point de validation (sorties d’étape, clôture, `points[]`) ; document attendu ; réunion attendue ; règle de la méthode ; sorte d’élément ; champ (sortes et fiche du projet) ; état d’une sorte ; rôle de projet ; vue ; catégorie de document ; réglage (nom, description, unité des durées, criticité, tableau de bord, blocs de modules, mise en page de la fiche, transitions) — un réglage n’est que « modifié », nommé en mots (« Tableau de bord », « Réglages des modules »).
3. **Quatre changements** : `added`, `removed`, `modified`, `renamed`. **Renommée** : même identifiant, libellé différent (« Étape renommée : avant « Lancement » », jamais un retrait suivi d’un ajout) ; les autres changements du même élément restent dans `details`. Un élément dont l’identifiant change est **retiré puis ajouté** (ARB-I-12 : aucune fausse continuité) ; l’écran ne devine pas.
4. **Ordre des étapes** [P] : une ligne « ordre des étapes modifié » si l’ordre relatif des étapes communes change ; les autres listes ne signalent pas l’ordre (limite écrite).
5. **Objets v1 sans identifiant** [D] plan : prérequis comparés **par position et par contenu**. **Limite écrite et dite à l’écran** : « Les prérequis d’une validation n’ont pas de nom : un prérequis déplacé est compté comme modifié. » — rendue seulement quand elle s’applique (au moins une validation touchée par ses prérequis).
6. **Détails en mots simples** [P] pour un élément modifié : « obligation : obligatoire → facultatif », « étape : Cadrage → Bilan », « point : … », « description modifiée », « niveau : obligatoire → pour information », « exception justifiée permise / retirée », « 1 prérequis ajouté », « condition modifiée », « effets modifiés ». Les règles de la méthode ne sont pas réécrites en phrase « Si… alors… » (c’est SM-22) : « condition modifiée » / « effets modifiés ».
7. **Phrase de synthèse** (`src/core/studio/diff.ts`, `summaryLine`) [D] plan (1) : `+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée`, ordre : étapes, sortes, champs, documents, réunions, règles, validations, puis le reste ; un groupe vide n’est pas écrit ; singulier au singulier, jamais « (s) » ; **« Aucune différence. »** s’il n’y en a pas ; signes `+`, `−` (U+2212), `~` toujours **accompagnés des mots** (jamais le signe ni la couleur seuls).
8. **Choix de la version précédente** (`previousVersion`) [P] : la plus haute version **diffusée** (publiée ou archivée) de la même clé **inférieure** à la version regardée ; jamais un brouillon ; aucune : « Première version de cette méthode : il n’y a rien à comparer. » [O] Comparer à une autre version choisie : hors lot (Demande S4).
9. **Deux écrans** : `ChangesView.tsx` (présentation : titre, synthèse, liste détaillée en `<ul>`, « Voir le détail » en `<details>` natif, donc au clavier) ; deux emplacements : la **fenêtre de publication** (« Ce qui change » sous la note de version, version précédente lue par `methods.list` + `methods.get`, existants) et la **page d’une version** (sous la liste « Versions », version précédente lue par `methods.get`, la liste `methods` étant déjà connue). Une lecture qui échoue montre une phrase non bloquante ; **la publication n’est jamais bloquée ni retardée** par la comparaison.
10. **Performance** [P] : une passe, tables de recherche par identifiant (O(n)) ; méthode volumineuse ×3 (100 étapes, 1 000 documents, 500 règles) : **100 ms au plus** (seuil du plan pour un contrôle du noyau, SM-24 (4) ; SM-02 écrit des mesures sans seuil dur).

## Mission

Montrer, en mots simples, **ce qui change** entre une version de méthode et la précédente — étapes, points de validation, documents, réunions, champs, règles de la méthode — à la publication d’une nouvelle version et sur la page d’une version, pour les méthodes **v1 comme v2**, sans appel neuf au serveur, sans identifiant technique, au clavier, vite sur une méthode volumineuse. Ne rien décider à la place de la personne ; aucune écriture.

## Critères du plan, un par un

| Critère | Essai qui le prouve | À l’écriture |
|---|---|---|
| (1) Atelier 1.0.0 → 1.1.0 : « + 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée » | `tests/unit/sm16-diff.test.ts` (deux définitions v2 de « Méthode Atelier », lues par le lecteur) ; `sm16-diff-ecrans` (le texte rendu) | rouge attendu (module absent) |
| (2) Étape renommée : « renommée », jamais retrait + ajout | `sm16-diff` (même clé, libellé changé : un seul changement `renamed` ; clé changée : retiré + ajouté) | rouge attendu ; **témoin** : mutation de l’identité (libellé au lieu de la clé) |
| (3) Versions v1 fournies : comme la référence | `sm16-diff-reference` : chaque paire de versions consécutives des méthodes fournies ; les **nombres** (étapes, sortes, champs du projet, vues, états) sont comparés **à la référence SM-02** (`tests/fixtures/studio-reference/*.json`, `comptes`) et la ligne de synthèse à un jeu figé `tests/fixtures/studio-diff/fournies.json` | rouge attendu ; **témoin** : mutation (un genre ignoré) |
| (4) Aucun identifiant technique | `sm16-diff` (aucune clé ni aucun `id` des deux définitions dans le texte produit) ; `sm16-diff-ecrans` (rendu) | rouge attendu ; témoin : élément sans libellé |
| (5) v2 : documents, réunions, règles, validations, catégories par identifiant | `sm16-diff` | rouge attendu |
| (6) Limite v1 écrite (prérequis par position) | `sm16-diff`, `sm16-diff-ecrans` | rouge attendu |
| (7) Choix de la version précédente | `sm16-diff` (`previousVersion`) | rouge attendu |
| (8) Les deux écrans : fenêtre de publication et page d’une version | `tests/unit-web/sm16-diff-ecrans.test.ts` ; e2e `tests/e2e/sm16-ce-qui-change.spec.ts` (publier une version, lire la page, clavier seul) | rouge attendu |
| (9) Méthode volumineuse rapide | `sm16-diff` (×3 ≤ 100 ms) | à mesurer |
| (10) Pureté et frontières | `sm16-diff` (le module n’importe ni React ni `api/client`), `npm run lint:boundaries` | rouge attendu |
| (11) Aucune écriture, aucun appel neuf | `sm16-diff-ecrans` (appels vus : `methods.list`, `methods.get` seulement) | rouge attendu |

## Fichiers attribués (seuls modifiables)

- **Neufs** : `src/core/domain/method-diff.ts`, `src/core/studio/diff.ts`, `src/renderer/features/studio/ChangesView.tsx`.
- **Retouches (file des écrans du Studio, registre : SM-12 → 13 → **16** → 18)** : `src/renderer/features/studio/PublishDialog.tsx` (uniquement l’ajout du bloc « Ce qui change » ; texte, bouton et comportement existants inchangés) ; `src/renderer/features/studio/StudioPage.tsx` (uniquement la page d’une version : le bloc « Ce qui change » sous `MethodVersions`) ; `src/renderer/features/studio/MethodVersions.tsx` (seulement si le bloc s’y loge sans changer ses attributs lus par les essais existants).
- **Essais neufs** : `tests/unit/sm16-diff.test.ts`, `tests/unit/sm16-diff-reference.test.ts`, `tests/unit-web/sm16-diff-ecrans.test.ts`, `tests/e2e/sm16-ce-qui-change.spec.ts`, `tests/fixtures/studio-diff/fournies.json`.
- **Mots** : un texte neuf passe les essais `e-methode-mots` ; si leur liste devait changer : Demande, jamais une retouche (l’essai n’est pas attribué).
- **Documentation** : cette fiche ; `docs/studio/STUDIO_ARCHITECTURE.md` seulement si l’architecture change (non attendu).

**Non attribués** (tout besoin : Demande) : `src/core/**` hors les deux fichiers neufs (`phases.ts`, `methods.ts`, `projects.ts` : SM-14), `PhasesTab.tsx`, `ClosurePanel.tsx`, `StepPoints.tsx` (SM-14), `CriticalityEditor.tsx`, `studio/criticality.ts` (SM-15), `DraftEditor.tsx` (file SM-23), `api/studio.ts`, `catalog.ts`, `access.test.ts`, `recovery-fields.ts` (`studio.diff` non inscrit, S1), `MethodViewer.tsx`, `WorkflowsEditor.tsx` (cités par ARBITRAGE : non touchés), le registre `REGISTRE_RESPONSABILITES.md` (ORCH : Demande S2).

**Jamais** : une migration ; un appel d’API neuf ; `src/core/methods/**` ; la référence SM-02 ; une règle métier propre à une organisation ; l’exécution d’un code utilisateur ; une écriture dans `.claude/worktrees`.

## Journal

(Une ligne par étape : SHA, constats [V], rouges constatés avec leur raison, verts à l’écriture dits tels quels avec leur mutation, écarts à la fiche, preuve.)

2026-11-10 — **Étape 0 (aucun code)** : fiche écrite d’après la section « SM-16 » du plan (§3.2 à §3.5), `ARBITRAGE.md:295-298`, la maquette (`diffDefs`), D-133, D-139, D-145, D-192, D-193, et le code lu à `a41e8830`. Départ `npm run typecheck` à vérifier avant le premier commit de code.

## Demandes au coordinateur

- **S1 — `studio.diff` n’est pas inscrit** : la différence est pure et les deux définitions se lisent par `methods.get` : aucun appel neuf. Le plan (`:296`) et l’ADR-0019 (tableau « Ajouts réservés ») le réservaient ; à rayer ou à garder pour SM-18 (aperçu d’un fichier **pas encore importé**, où la définition entrante n’est pas dans l’espace : la fonction pure suffit aussi, côté écran, sur la définition lue du fichier).
- **S2 — Registre** : une ligne `SM-16-STUDIO-CE-QUI-CHANGE` (fichiers ci-dessus ; file des écrans du Studio après SM-13, avant SM-18). Si `check-overlaps` la réclame pour passer, la session l’écrit au journal ; la ligne reste à ORCH.
- **S3 — SM-26 (comparaison de deux projets A/B)** et **SM-18 (aperçu d’import)** : à réutiliser `diffMethods` et `summaryLine` tels quels (aucune seconde copie).
- **S4 — Comparer à une autre version que la précédente** : hors plan ; à décider.
- **S5 — Règles de la méthode en phrase** : le détail dit « condition modifiée » / « effets modifiés » ; la phrase « Si… alors… » avant/maintenant (maquette `:611`) attend SM-22.

## Limites prévues

- v1 : prérequis sans nom comparés par position (dit à l’écran) ; ordre des listes non signalé hors étapes ; un élément dont l’identifiant change est un retrait suivi d’un ajout.
- Aucun contrôle du **sens** des changements (un document devenu obligatoire n’est pas jugé « risqué »).
- Rien n’est vu par une personne ; rien sous Windows.

## Règles de travail

Essais rouges d’abord, constatés pour la bonne raison, commités avant le code ; chaque vert à l’écriture a sa mutation annulée au journal ; `npm run typecheck` à 0 erreur à chaque commit ; aucun essai hors `tests/unit-web` n’importe un module d’écran ; apostrophe ’ ; clavier seul ; `.claude/worktrees` jamais commité.
