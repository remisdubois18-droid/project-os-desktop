# Livraison x-c-titre — outil connecté remplacé : rapprochement par le titre (mandat D-288, vague 12, CH-393)

- Branche `claude/project-thread-t3n6ve` (branche désignée par la session, COMMUN § 6), base `8d48dfaa6`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/x-c-titre.md` ; décision du propriétaire
  D-310 Q9 ; suite de la question 2 de `livraisons/x-c-connecteurs.md` (S36-b, sources directes).
- Données fictives (Claire) ; outils simulés seulement (serveurs Redmine et OpenProject locaux des essais).
- Statut : **livré sur la branche**, en attente de l'intégration sur cp et de la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire remplace la connexion directe à Redmine par une connexion à OpenProject (elle retire la première, crée la seconde). Au
premier échange, le plan présenté avant « Appliquer » dit, sur chaque enregistrement retrouvé : « Première synchronisation : ligne
rapprochée de A-1 (« Commander les badges », …) par son titre. » Après « Appliquer », l'élément est le même (aucun doublon, rien de
perdu), ses champs viennent d'OpenProject, et il est ensuite suivi par le numéro OpenProject : un lot renommé dans OpenProject est
retrouvé sans doublon. Ce qui n'existait pas encore est créé et sa fiche dit « Repris de OpenProject : lots de travaux le … ».

Jamais au hasard (montré sur la ligne, **ignorée par défaut**, créée seulement si Claire le choisit) :
- un titre porté par plusieurs éléments repris : « 2 objets repris d'un outil portent déjà ce titre (A-3, A-4) : aucun
  rapprochement proposé. » ;
- un titre porté par plusieurs enregistrements de la source ;
- après le premier échange, un enregistrement nouveau qui porte le titre d'un élément repris d'un autre outil et non relié (le
  rapprochement par titre n'a lieu qu'au premier échange) : la ligne ignorée ne revient donc jamais en création silencieuse.

Un élément encore suivi par **une autre connexion active** (deux sources en parallèle, pas un remplacement) n'est pas rapproché :
la ligne le dit (« … reste suivi par la connexion « Demandes Redmine » … ; si cette connexion remplace … retirez-la puis analysez à
nouveau ») et la création reste proposée, comme avant. Un élément saisi dans Project OS (jamais repris d'un outil) n'est pas
rapproché (règle R-8 des sources gardée). Une analyse sans « Appliquer » ne garde rien.

## Preuves

| Ligne | Preuve | Essai |
|---|---|---|
| Premier échange : rapprochés par titre (casse et accents ignorés), ambigu montré et ignoré, ni doublon ni perte, état repris, provenance OpenProject pour ce qui est créé, analyse sans « Appliquer » sans effet | intégration | `tests/integration/mandat-x-c-titre.test.ts` |
| Numéro retenu : lot renommé retrouvé par son lien OpenProject, rejeu « Rien à synchroniser » | intégration | idem |
| Deux enregistrements d'un même titre ; élément supprimé ; élément saisi à la main ; après le premier échange (signalé, ignoré, créé sur choix) ; ancienne connexion encore active puis retirée | intégration | idem |
| Parcours : Redmine puis OpenProject, plan lu à l'écran (rapprochement et titre ambigu), « Appliquer », 3 éléments, état venu d'OpenProject, GET seulement | e2e | `tests/e2e/mandat-x-c-titre.spec.ts` |

Rouges sur la base (code retiré, essais gardés) : 3 essais d'intégration sur 5 de la première version. Mutations (une à la fois,
restaurées) : « après le premier échange » retiré (1 rouge) ; ignorée par défaut retirée (4) ; connexion active ignorée (1).

## Changements visibles

- Plan d'une source entrante (premier échange) : lignes « rapprochée … par son titre » au lieu de créations en double.
- Avertissements nouveaux sur une ligne de source (ci-dessus) ; une ligne ainsi signalée est proposée « ignorée ».

## Contrat

Aucun contrat d'échange changé. Ajout interne seul : `SheetInput.followedElsewhere?` (noyau, `spreadsheet.ts`), rempli par le
service pour une source (`ConnectorService.followedElsewhere`, lecture des liens des autres connexions actives du projet). Rien pour
`docs/CONTRACTS.md` § 8. Aucune migration.

## Fichiers modifiés

- `src/core/connectors/spreadsheet.ts` (rapprochement par titre en mode `incoming`, commentaires d'en-tête et de `SheetInput`).
- `src/backend/modules/connectors/service.ts` (objets suivis par une autre connexion active, passés au plan).
- `src/core/imports/plan.ts` : non modifié (la clé de titre `normalizeLabel` est déjà exportée).
- Essais : neufs `tests/integration/mandat-x-c-titre.test.ts`, `tests/e2e/mandat-x-c-titre.spec.ts` ; `tests/integration/mandat-x-c-connecteurs.test.ts`
  (en-tête S36-b : renvoi vers x-c-titre ; aucune attente « doublons » n'y figurait, le cas des sources n'y était pas essayé).

## Commandes exécutées et résultats

- Préparation COMMUN § 6 complète (Access, OneNote natif et wasm, `bubblewrap` après `apt-get update`, `node scripts/build.mjs`).
- `npx vitest run tests/integration/connectors tests/integration/mandat-x-c tests/integration/mandat-x-t-s28 tests/integration/imports tests/unit/connectors tests/unit/imports tests/unit-web/connectors` :
  78 fichiers, 1 104 verts, 25 sautés. `tests/integration/sync`, `conn-`, `cf`, `tests/unit/conn-`, `cf`, `mandat-r1-sources`,
  `mandat-r2-source`, `access-sources` : 72 fichiers, 806 verts (1 échec attendu déclaré, 1 sauté).
- e2e un à un (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`, après `node scripts/build.mjs`) :
  `mandat-x-c-titre` 1/1, `connectors-sources` 2/2, `mandat-x-c-connecteurs` 1/1, `mandat-x-t-s28` 1/1.
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement trouvé.
- `tests/unit/` complet non rejoué (aucun fichier unitaire touché ; voisins unitaires joués ci-dessus).

## Relecture indépendante (agent en lecture seule, Opus)

Retenus et corrigés : titre ambigu créé par défaut (doublon) → ignoré par défaut ; ligne ignorée revenant ensuite en création
silencieuse (y compris par politique) → signalée et ignorée à chaque échange ; double rattachement à deux sources actives → pas de
rapprochement, ligne signalée. Non retenus, avec raison :
- **Provenance « dit le nouvel outil » pour l'élément rapproché** : voir Question 1 (provenance figée à la création ; aucune place
  propre dans l'attribution).
- Rapprochement par numéro retenu (`byExternal`) ou filtre `hasOtherKey` de l'import : sans objet ici, un enregistrement de source
  n'est relié que par le lien de sa connexion ; un élément importé d'OpenProject par fichier puis rapproché par titre reste possible
  (limite).
- Rapprochement par titre non refusable ligne à ligne (`allowed: []`) : même comportement que la première synchronisation d'un
  tableur ; il est montré avant « Appliquer » et jamais appliqué par politique.

## Choix de la session, à confirmer

1. Seuls les éléments **déjà repris d'un outil** (import ou connexion) sont rapprochés par titre ; un élément saisi dans Project OS
   reste à part (règle R-8 des sources, essai existant `connectors-rest.test.ts` gardé tel quel).
2. Titre ambigu : ligne **ignorée par défaut** (l'import et le tableur proposent la création) ; Claire peut la créer.
3. Ancienne connexion encore active : pas de rapprochement, création proposée comme avant (deux sources en parallèle).

## Phrase du guide 12 (pour la coordination)

Guide 12 (`docs/guide/12-connecteurs-assistants.md`), section des sources « Depuis un outil » : « Changer d'outil : retirez
l'ancienne connexion, créez la nouvelle. Au premier échange, les éléments déjà repris sont retrouvés par leur titre (ligne
« rapprochée … par son titre ») : ni doublon ni perte ; ils sont ensuite suivis par le numéro du nouvel outil. Un titre porté par
plusieurs éléments ou enregistrements n'est rapproché de rien : la ligne le dit et est ignorée, sauf si vous choisissez de créer
l'élément. »

## Question pour le propriétaire

1. (Consigne § 1, « la provenance dit le nouvel outil ») Un élément retrouvé par son titre garde aujourd'hui sur sa fiche « Repris de
   Redmine le … » (sa reprise d'origine, comme à l'import, S36-b) ; il est désormais suivi par OpenProject, mais la fiche ne le dit
   pas. Faut-il que la fiche dise aussi « Suivi aujourd'hui par OpenProject, numéro 1001 » ? Choix prudent retenu : rien changé (la
   fiche, `ItemEditor.tsx`, est hors attribution ; la provenance d'origine reste vraie).

## Limites

- Q12 : aucun outil réel ni poste Windows joué ; Redmine et OpenProject simulés.
- Le rapprochement lit la cellule de titre brute (même clé `normalizeLabel` que l'import, sans conversion de la valeur).
