# Livraison x-c-titre — outil connecté remplacé : rapprochement par le titre (mandat D-288, vague 12, CH-393)

- Branche `claude/project-thread-t3n6ve` (branche désignée par la session, COMMUN § 6), base `8d48dfaa6`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/x-c-titre.md` ; décision du propriétaire
  D-310 Q9 ; suite de la question 2 de `livraisons/x-c-connecteurs.md` (S36-b, sources directes).
- Données fictives (Claire) ; outils simulés seulement (serveurs Redmine et OpenProject locaux des essais).
- Statut : **livré sur la branche**, en attente de l'intégration sur cp et de la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire remplace la connexion directe à Redmine par une connexion à OpenProject (elle retire la première, crée la seconde). Au
**premier échange seulement**, le plan présenté avant « Appliquer » dit, sur chaque enregistrement retrouvé : « Première
synchronisation : ligne rapprochée de A-1 (« Commander les badges », …) par son titre. » Chaque rapprochement se refuse ligne par
ligne : « Créer l'objet dans Project OS » crée l'enregistrement à part (« Créée à part par votre choix : non rapprochée de A-1 … »),
« Relier la ligne à cet objet » revient au rapprochement. Après « Appliquer », l'élément est le même (aucun doublon, rien de
perdu), ses champs viennent d'OpenProject, et il est ensuite suivi par le numéro OpenProject : un lot renommé est retrouvé sans
doublon. Sa fiche dit « Repris de Redmine : demandes le … · suivi aujourd'hui par OpenProject : lots de travaux, numéro 1001 ». Ce
qui n'existait pas encore est créé et sa fiche dit « Repris de OpenProject : lots de travaux le … ».

Jamais au hasard, au premier échange :
- un titre porté par plusieurs éléments repris, ou par plusieurs enregistrements de la source : rien n'est rapproché, la ligne le
  dit et est **ignorée par défaut** (créée seulement si Claire le choisit) ;
- un titre dont un élément est encore suivi par **une autre connexion active** (deux sources en parallèle, pas un remplacement),
  que le titre soit unique, ambigu ou en double : rien n'est rapproché, la ligne le dit (« … reste suivi par la connexion
  « Demandes Redmine » … ; si cette connexion remplace « Demandes Redmine », retirez « Demandes Redmine » puis analysez à
  nouveau ») et la création reste proposée, comme avant.

Après le premier échange, rien ne change par rapport à avant la tranche : un enregistrement nouveau est une création ordinaire,
sans rapprochement ni avertissement de titre ; un élément relié dont l'enregistrement disparaît est signalé disparu, et s'il
revient sous un autre numéro il est créé (jamais repris par titre). Un élément saisi dans Project OS n'est jamais rapproché (R-8
des sources gardée). Une analyse sans « Appliquer » ne garde rien.

## Preuves

| Ligne | Preuve | Essai |
|---|---|---|
| Premier échange : rapprochés par titre (casse et accents ignorés), ambigu montré et ignoré, ni doublon ni perte, état repris, provenance OpenProject pour ce qui est créé, analyse sans « Appliquer » sans effet | intégration | `tests/integration/mandat-x-c-titre.test.ts` |
| Rapprochement refusé ligne par ligne (« créer à part ») puis rétabli ; appliqué : élément repris intact, création à part, rejeu sans doublon | intégration | idem |
| Numéro retenu : lot renommé retrouvé par son lien OpenProject, rejeu « Rien à synchroniser » | intégration | idem |
| Deux enregistrements d'un même titre ; élément supprimé ; élément saisi à la main ; après le premier échange (création ordinaire) ; enregistrement disparu puis revenu sous un autre numéro ; ancienne connexion active (titre unique, ambigu, en double) puis retirée | intégration | idem |
| Fiche : `connectors.list` avec `followingItemId` (outil et numéro), rien pour un élément non relié, rien sans le filtre | intégration | `tests/integration/mandat-x-c-titre-fiche.test.ts` |
| Parcours : Redmine puis OpenProject, plan lu à l'écran, « Appliquer », 3 éléments, état venu d'OpenProject, GET seulement ; fiche « … · suivi aujourd'hui par OpenProject : lots de travaux, numéro 1001 » | e2e | `tests/e2e/mandat-x-c-titre.spec.ts` |

Rouges sur la base : 3 essais d'intégration sur 5 de la première version. Mutations (une à la fois, restaurées) : rapprochement
hors premier échange (1 rouge) ; refus « créer à part » ignoré (1) ; contrôle de la connexion active limité au titre unique (1) ;
ignorée par défaut retirée (4, première version) .
**Garde non mutable** : `linkByItem.has` (`spreadsheet.ts`, constitution des candidats) ne peut faire échouer aucun essai : au
premier échange (`first` = aucune synchronisation appliquée), aucun lien de la connexion n'existe, puisqu'un lien n'est écrit que
par une synchronisation appliquée. Elle est gardée comme garde ; le cas demandé (enregistrement disparu puis revenu sous un autre
numéro) est essayé et montre la conduite d'avant la tranche.

## Changements visibles

- Plan d'une source entrante (premier échange) : lignes « rapprochée … par son titre », avec le choix « Relier la ligne à cet
  objet » / « Créer l'objet dans Project OS ».
- Avertissements nouveaux sur une ligne de source au premier échange (ci-dessus).
- Fiche d'un élément repris : « · suivi aujourd'hui par <outil>, numéro <n> » quand une **autre** source active le suit.

## Contrat

- `src/core/contracts/api/connectors.ts` (**ajout seul**, hors attribution initiale, demandé par la fiche, commit séparé
  `495bd4d18`) : paramètre facultatif `followingItemId` de `connectors.list` ; champ facultatif `ConnectorSummary.following?: { tool, key }`
  rendu seulement avec ce filtre. Ligne proposée pour `docs/CONTRACTS.md` § 8 : « Mandat D-288, tranche x-c-titre (CH-393) :
  `connectors.list` accepte `followingItemId` (sources actives qui suivent cet élément) et rend alors `following: { tool, key }`
  (outil et numéro de l'élément dans l'outil). Additif. »
- Ajout interne : `SheetInput.followedElsewhere?` (noyau), rempli par le service pour une source. Aucune migration.

## Fichiers modifiés

- `src/core/connectors/spreadsheet.ts` (rapprochement par titre en mode `incoming`, premier échange, refus ligne par ligne).
- `src/backend/modules/connectors/service.ts` (objets suivis par une autre connexion active ; filtre `followingItemId` de `list`).
- `src/core/contracts/api/connectors.ts` (ajout ci-dessus) et `src/renderer/features/projects/ItemEditor.tsx` (ligne de la fiche,
  attribuée par la relance 1 pour cette ligne seulement) : **commit séparé `495bd4d18`**, retirable seul.
- `src/core/imports/plan.ts` : non modifié (la clé de titre `normalizeLabel` est déjà exportée).
- Essais : neufs `tests/integration/mandat-x-c-titre.test.ts`, `mandat-x-c-titre-fiche.test.ts`, `tests/e2e/mandat-x-c-titre.spec.ts`
  (étape fiche dans le commit séparé) ; `tests/integration/mandat-x-c-connecteurs.test.ts` (en-tête S36-b : renvoi).

## Commandes exécutées et résultats (après la relance 1)

- Préparation COMMUN § 6 complète (Access, OneNote natif et wasm, `bubblewrap` après `apt-get update`, `node scripts/build.mjs`).
- `npx vitest run tests/integration/connectors tests/integration/mandat-x-c tests/integration/mandat-x-t-s28 tests/integration/imports tests/unit/connectors tests/unit/imports tests/unit-web/connectors tests/unit-web/item` :
  78 fichiers, 1 107 verts, 25 sautés. `tests/integration/sync`, `conn-`, `cf`, `tests/unit/conn-`, `cf`, sources, et les fichiers
  qui citent `ItemEditor` ou `connectors.list` : 89 fichiers, 1 038 verts (1 échec attendu déclaré, 1 sauté).
  `tests/unit/contract`, `access`, `api` : 8 fichiers, 62 verts. `mandat-x-c-titre*` : 11 verts.
- e2e un à un (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`, après `node scripts/build.mjs`) :
  `mandat-x-c-titre` 1/1, `connectors-sources` 2/2, `mandat-x-c-connecteurs` 1/1, `mandat-x-t-s28` 1/1.
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement trouvé.
- `tests/unit/` complet non rejoué (voisins unitaires joués ci-dessus).

## Relecture indépendante (agent en lecture seule, Opus)

Retenus et corrigés : titre ambigu créé par défaut (doublon) → ignoré par défaut ; double rattachement à deux sources actives →
pas de rapprochement, ligne signalée. (La correction « ligne ignorée signalée à chaque échange » a été retirée à la relance 1 : le
rapprochement et ses avertissements valent au seul premier échange.) Non retenus, avec raison :
- Provenance d'origine de l'élément rapproché : gardée (« Repris de Redmine ») ; la fiche dit en plus l'outil qui le suit
  aujourd'hui (relance 1).
- Rapprochement par numéro retenu (`byExternal`) ou filtre `hasOtherKey` de l'import : sans objet ici, un enregistrement de source
  n'est relié que par le lien de sa connexion ; un élément importé d'OpenProject par fichier puis rapproché par titre reste possible,
  refusable sur la ligne (limite).
- Le refus ligne par ligne, d'abord non retenu, est fait à la relance 1.

## Relance 1 de la coordination (moment C), suites

1. Rapprochement limité au seul premier échange ; après, conduite d'avant la tranche. Refus ligne par ligne au premier échange
   (décision `link` / `create` sous l'identifiant `line:<n>`). Fait.
2. Contrôle « suivi par une autre connexion active » d'abord, aussi pour un titre ambigu ou en double ; essai ajouté. Fait.
3. Cas « relié, disparu, revenu sous un nouveau numéro » essayé ; la garde `linkByItem.has` reste non mutable (raison ci-dessus).
4. Fiche : « Repris de … le … · suivi aujourd'hui par <outil>, numéro … », commit séparé. Fait.

## Choix à confirmer qui restent

1. Seuls les éléments **déjà repris d'un outil** (import ou connexion) sont rapprochés par titre ; un élément saisi dans Project OS
   reste à part (R-8 des sources gardée).
2. Titre ambigu ou en double (sans autre connexion active) : ligne **ignorée par défaut** (l'import et le tableur proposent la
   création) ; Claire peut la créer.
3. Élément suivi par une autre connexion active : pas de rapprochement, **création proposée** (sources en parallèle).
4. Fiche : l'outil est nommé par le libellé de son descripteur (« OpenProject : lots de travaux ») et la ligne n'apparaît que si la
   source qui suit l'élément n'est pas celle d'origine ; un tableur qui suit l'élément n'est pas cité (sources seulement).
5. Un rapprochement refusé (« créé à part ») n'est jamais proposé de nouveau ensuite (le premier échange est passé).

## Phrase du guide 12 (pour la coordination)

Guide 12 (`docs/guide/12-connecteurs-assistants.md`), section des sources « Depuis un outil » : « Changer d'outil : retirez
l'ancienne connexion, puis créez la nouvelle. À son premier échange, les éléments déjà repris sont retrouvés par leur titre
(ligne « rapprochée … par son titre ») : ni doublon ni perte ; ils sont ensuite suivis par le numéro du nouvel outil, et leur
fiche dit « suivi aujourd'hui par <outil>, numéro … ». Ce n'est pas le même élément ? Choisissez « Créer l'objet dans Project
OS » sur la ligne. Un titre porté par plusieurs éléments ou enregistrements n'est rapproché de rien : la ligne le dit et est
ignorée, sauf si vous choisissez de créer l'élément. Si l'ancienne connexion n'est pas retirée, rien n'est rapproché. Ce
rapprochement n'a lieu qu'au premier échange. »

## Question pour le propriétaire

Posée par la coordination sur une carte (fiche « suivi aujourd'hui par … ») ; le choix recommandé est appliqué dans le commit
séparé `495bd4d18`.

## Limites

- Q12 : aucun outil réel ni poste Windows joué ; Redmine et OpenProject simulés.
- Le rapprochement lit la cellule de titre brute (même clé `normalizeLabel` que l'import, sans conversion de la valeur).
- La fiche lit `connectors.list` (résumé de la connexion, qui consulte le coffre pour l'état du secret) seulement pour les sources
  actives qui suivent l'élément.
