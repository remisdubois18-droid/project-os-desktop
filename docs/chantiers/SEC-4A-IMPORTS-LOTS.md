# SEC-4A — Lots d'import : compte rendu filtré, lots montrés seulement à qui lit tout le projet

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; dernière tranche du chantier
  SEC (« Fuites restantes des modules », 2026-10-20), d'après son bilan de reprise (lecture seule, niveau 3) ; passage CH-307.
  *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- **Niveau 3 : Fable 5.2, effort moyen.** Raison : sécurité (données d'un projet que le compte ne lit pas). Branche
  `claude/sec-4a-imports-lots`, partie de `claude/orch-sauvegarde`. **UC** : UC-06 (imports), UC-08 (droits). Passage **CH-307**.
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier SEC-4A`.
- Ne dépend ni d'EQUIPE-DROITS ni de SD (tous deux en pause, D-282). Les essais emploient des rôles libres d'avant les droits
  simples : annonce P-6 à EQUIPE-DROITS (à recaler quand la tranche S7 les retirera). *(Orchestrateur, moment A, D-282.)*

## Constat de départ (bilan de reprise, vérifié par lecture du code de `origin/main` `c08da9a7e`)

- **R1** : le compte rendu CSV d'un lot (`imports.exportReport`) est écrit depuis le détail **non filtré** :
  `src/backend/modules/imports/service.ts` l. 1634-1650, `reportCsv(this.get(id))` appelle le service directement ; le filtre de
  `imports.get` (`src/backend/modules/access/service.ts` l. ~1902-1928) ne passe jamais. Exemple : Dora ne lit que les décisions
  d'Alpha ; elle exporte le compte rendu d'un lot : le fichier porte la référence, le titre et le message de chaque ligne, risques
  et actions compris. Le balayage `tests/integration/acces-fuites-balayage-complet.test.ts` l'écrit comme limite connue
  (`KNOWN_LIMITS`, l. 339) et **affirme** la fuite (l. 594).
- **R2** : les lots d'import sont montrés à un lecteur partiel (`imports.list`, `imports.get`, `toBatch`, l. 1491-1541) : nom du
  fichier, type, nombres, auteur, motif libre d'annulation, lignes sans élément (« déjà présent » avec le nom du fichier). Les
  filtres actuels ne neutralisent que les motifs d'annulation et les lignes liées à un élément non lu. L'historique exige déjà la
  lecture de **tout** le projet pour un événement d'import.

## Décisions de la coordination (D-267, au plus strict, réversibles)

- **Q1 (R2)** : un lot d'import n'est montré qu'à un compte qui **lit tout le projet sans condition** : décision
  `reads.project(id) && reads.allItems(id)` de `src/backend/modules/imports/reads.ts` (l. ~114-116, déjà instanciée par
  `readDecider(this.s, 'import', this.guests)`) ; ni invitation, ni copie, ni portées « type » couvrantes (plus strict que la règle de
  l'historique ; D-267, D-275). **Conséquences acceptées**, à écrire au guide (`docs/guide/10-import.md`) et au journal : un compte
  partiel ne revoit plus dans la liste le lot qu'il a lui-même lancé (le lot ne garde que le nom de son auteur), **ne peut plus
  l'annuler à l'écran**, ne peut plus « Exporter le compte rendu » depuis l'écran de résultat ; l'onglet Imports reste visible et
  vide pour lui ; il garde la réponse de l'import au moment où il le lance. Avec les droits simples (D-275, (17)), importer exigera la
  Modification sur toutes les rubriques : le compte partiel importateur disparaîtra. Cela ferme aussi la question restée ouverte après
  SEC-7. *(Corrigé après la relecture du moment A, D-282.)*
- **Q2 (demande D-SEC-1, `documents.importFile` en appel direct)** : transférée à EQUIPE-DROITS (ce n'est pas une lecture ; la
  règle d'import des droits simples la remplace) ; hors de cette tranche.

## Fichiers attribués

- `src/backend/modules/imports/index.ts` (gestionnaires `imports.list`, `imports.get`, `imports.exportReport`, l. 36-38, seulement)
- `src/backend/modules/imports/service.ts` (`exportReport` l. 1634-1650, `toBatch` / `list` / `get` l. 1491-1541, et une aide privée
  de décision « lit tout le projet » seulement)
- `tests/integration/sec4a-imports-rapport.test.ts`, `tests/integration/sec4a-imports-lots.test.ts` (nouveaux)
- `tests/integration/acces-fuites-balayage-complet.test.ts` (retrait de `imports.exportReport` de `KNOWN_LIMITS` l. 339, attente
  l. 594, et l. 255-277, 507-513, 583 adaptées, seulement)
- attentes rendues fausses par Q1 (probables, à confirmer par l'essai) : `tests/integration/acces-fuites-balayage.test.ts` (l. ~198 et
  suivantes), `tests/integration/acces-fuites-executions-assistant.test.ts` (l. 230-280), `tests/integration/sec2b-ecran-import-parcours.test.ts`
  (l. 160-167, 649), `tests/integration/sec2b-ecran-import-dossier.test.ts` (l. 106-113) ; à vérifier : `access-review-r3.test.ts` (T6),
  `coord-d268-refus-element.test.ts` l. 240, `imports-access.test.ts`, e2e `imports-access.spec.ts` l. 69 et `sec2b-import-dossier.spec.ts`
- `docs/guide/10-import.md` (§ « Annuler un lot », l. ~61-64, et l. ~45 sur l'export du compte rendu)
- `docs/chantiers/SEC-4A-IMPORTS-LOTS.md` (journal)

## Lecture seule

- `src/backend/modules/access/service.ts` (les tranches d'EQUIPE-DROITS, en pause, le changent beaucoup sur leur propre ligne). La
  phrase « rapport d'import » de `ACCESS_NOTICES` (l. ~177) deviendra fausse après R1 : SEC-4A ne la modifie pas ; la coordination
  la retouche à l'intégration. Reste transmis à EQUIPE-DROITS (point ouvert, pas ici) : `ENTITY_READS.imports` (l. ~227), `fileReaders`
  (dossier `files/imports`, l. ~5656), réponse d'`imports.revert` (rend le détail à qui connaît l'identifiant).

## Travail

1. **R1** : `exportReport` lit le détail **par l'appel filtré** (comme `portfolio/export-vsdx.ts`, qui lit par appel imbriqué) ;
   aucune seconde règle de filtre (CH-12). Essai rouge d'abord : Dora exporte, le fichier contient « Action SECRET ».
2. **R2** : `imports.list` et `imports.get` ne rendent un lot qu'à un compte qui lit tout le projet. **La garde vit dans les
   gestionnaires ou des méthodes publiques distinctes, jamais dans le `get()` interne** (servi à `execute`/`apply` l. ~1058, l. ~1373,
   `revert` l. ~1606, `recordDocuments` l. ~1785). Un lot caché répond **comme un identifiant inconnu pour ce même compte** (même code,
   même message, mêmes détails : relevés par l'essai rouge ; si l'égalité exige de toucher `access/service.ts`, arrêter et l'écrire en
   limite). Essais rouges d'abord : Dora reçoit le nom du fichier, les nombres et le motif d'un lot de risques ; Dora importe des
   décisions, reçoit le détail, puis `list` rend `[]` et `get` répond comme pour un lot inexistant. Pour R1, garder la destination
   contrôlée (`prepareExportTarget`) avant la lecture du lot ; un rôle qui aurait `imports.exportReport` sans `imports.get` est refusé
   (à dire au journal).
3. **Témoins** : un lecteur de tout et le mode individuel reçoivent une réponse identique, octet pour octet (liste, détail, fichier).
4. **Mutations** à tuer : remettre `this.get(id)` direct ; retirer la garde de `list` ; retirer celle de `get` ; accorder par une
   cible d'espace (piège « copie partielle » de `reach.ts`) ; inverser le témoin « lit tout » ; garde posée dans le `get()` interne ;
   réponse du lot caché différente de celle d'un identifiant inconnu ; décision (b) « lectures dérivées » à la place de (a).
5. **Vérifications** : `npm run typecheck`, `npm run lint:boundaries`, vitest un à la fois (`sec-imports-*`, `sec2b-*`,
   `acces-fuites-*`, `acces-fuites-executions-assistant`, `sec2b-ecran-import-*`, `coord-d268-refus-element`, `imports.test.ts`,
   `imports-access`, `access-review-r3`, `sec4a-*`), `node docs/guide/verifier-guide.mjs`, `node scripts/build.mjs`, puis les e2e
   `imports-access.spec.ts` et `sec2b-import-dossier.spec.ts`. Note de livraison au journal.

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; dix corrections reprises (décision (a),
  gestionnaires, garde hors du `get()` interne, réponse égale à un identifiant inconnu, conséquences acceptées, essais nommés,
  `ACCESS_NOTICES`, forme, mutations, point ouvert transmis). *(Orchestrateur, moment A, D-282.)*

## Journal

### 2026-12-05 — Note de livraison (session de reprise)

**Session reprise.** Une première session a écrit R1, R2 et les essais (`19339cb5c`, `d256e9584`), puis s'est arrêtée (quota
épuisé) sans rien écrire au journal. La session de reprise (effort élevé, par décision du propriétaire) a relu ce travail,
relancé toutes les vérifications, trouvé et fermé un oracle d'existence restant (`237e70765`, `c47cd29d6`), puis écrit cette
note. *(Session SEC-4A, reprise.)*

**UC couverts** : UC-06 (imports), UC-08 (droits). Passage CH-307.

**Résultat vérifié**

- **R1** : `imports.exportReport` lit le détail par l'appel filtré (`ctx.app.call('imports.get', …)`, appel imbriqué) après la
  destination contrôlée (`prepareExportTarget`) ; plus aucune lecture interne. Un rôle qui a `imports.exportReport` sans
  `imports.get` est refusé (`FORBIDDEN`), même s'il lit tout le projet (essai « Max »).
- **R2 (Q1, décision (a))** : `imports.list` rend `[]` et `imports.get` répond comme pour un identifiant inconnu à un compte
  qui ne lit pas tout le projet sans condition (`reads.project && reads.allItems`). La garde vit dans les gestionnaires et
  dans les méthodes publiques `listShown` et `hidden`, jamais dans le `get()` interne : le compte partiel qui importe reçoit
  la réponse de son import (essai « Dora importe une décision »).
- **Oracle trouvé à la reprise, fermé** : pour un rôle limité au projet Alpha (« Pia »), un identifiant inconnu est refusé
  par le contrôle d'accès avant le module. La première version répondait à l'export d'un lot caché par le refus de la
  **lecture** (« Lire un import »), et à l'export d'un identifiant inconnu par celui de l'**export** (« Exporter le rapport
  d'un import ») : l'existence du lot se lisait. Désormais, un lot caché répond par le **même appel** (même méthode, mêmes
  paramètres) sur un identifiant de sonde qui ne désigne aucun lot (`asUnknown`, `imports/index.ts`). Ce qui est rendu :
  le refus d'accès, le refus de la destination ou « introuvable » ; l'identifiant de sonde est remplacé par celui demandé.
  Aucun texte du module des droits n'est recopié, et `access/service.ts` n'a pas été modifié.
- **Trace des refus** : la sonde est stable pour un même lot pendant le processus (empreinte salée). Un refus répété sur un
  lot caché n'est donc inscrit qu'une fois, comme un refus répété sur un identifiant inconnu. Avec une sonde aléatoire, il
  était inscrit à chaque appel (essai rouge : 2 inscriptions au lieu de 0). Aucune trace ne nomme le lot ni le projet.
- **Décision « lit tout le projet » qui échoue** : tenue pour un refus (lot caché, réponse d'un identifiant inconnu), jamais
  une erreur propre au lot. *Choix de la session, à confirmer.*

**Fichiers modifiés (session de reprise)** : `src/backend/modules/imports/index.ts` (gestionnaires `imports.get`,
`imports.exportReport`, aide `asUnknown`, `probeId`), `src/backend/modules/imports/service.ts` (`hidden` à la place de
`shows`, `readsWholeProject` prudent), `tests/integration/sec4a-imports-lots.test.ts` (essai Pia, trace comprise),
`tests/integration/sec4a-imports-rapport.test.ts` (essai Pia à l'export, destination dans l'espace), `docs/guide/10-import.md`
(l'export peut aussi répondre par un refus d'accès), ce journal. Fichiers de la première session : voir `19339cb5c` et
`d256e9584` (`acces-fuites-balayage-complet`, `acces-fuites-balayage`, `acces-fuites-executions-assistant`,
`sec2b-ecran-import-parcours`, guide). Aucun autre fichier n'a été touché ; `.github/` n'a pas été touché.

**Commandes exécutées et résultats (code final)**

- `node scripts/controle/check-overlaps.mjs --statique --chantier SEC-4A` (début) : exit 0, « aucun chevauchement trouvé »,
  0 bloquant, 0 « à examiner », 1 information (CH-137, `imports/**`).
- `npm run typecheck` : vert. `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
- vitest, un fichier à la fois : `sec4a-imports-lots` 7/7, `sec4a-imports-rapport` 6/6, `acces-fuites-balayage-complet`
  8/8, `acces-fuites-balayage` 7/7, `acces-fuites-executions-assistant` 7/7, `acces-fuites-charge-colonnes` 7/7,
  `acces-fuites-historique` 12/12, `acces-fuites-imports-apercu` 5/5, `acces-fuites-listes` 6/6,
  `acces-fuites-preparation-divergences` 39/39, `access-review-r3` 7/7, `coord-d268-refus-element` 10/10, `imports-access`
  32/32, `imports` 20/20, `sec-imports-documents` 4/4, `sec-imports-oracle` 18/18, `sec2b-ecran-import-dossier` 6/6,
  `sec2b-ecran-import-parcours` 21/21. `access-review-r3`, `coord-d268-refus-element`, `imports-access` et
  `sec2b-ecran-import-dossier` passent sans changement.
- Essais rouges d'abord : les deux essais Pia, lancés sur le code de la première session, échouent (trace : `[1, 2]` au lieu
  de `[1, 0]` ; export : refus de la lecture au lieu de celui de l'export). Ils sont verts sur le code final.
- `node docs/guide/verifier-guide.mjs` : exit 1, à cause de trois « lien introuvable » dans `04-projets-vues.md` (fichier
  non attribué). La sortie est identique avec et sans les changements de SEC-4A, donc rien ne vient de `10-import.md`. Une
  quatrième erreur (référence `a7e7ec32` inconnue) venait du clone superficiel ; elle a disparu après `git fetch --unshallow`.
- `node scripts/build.mjs` : exit 0.
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-access.spec.ts tests/e2e/sec2b-import-dossier.spec.ts --trace off` :
  3/3 verts.
- `node scripts/controle/check-overlaps.mjs --statique --chantier SEC-4A` (fin, journal écrit) : exit 0, « aucun chevauchement
  trouvé », 0 bloquant, 0 « à examiner », 1 information (CH-137).

**Mutations** (une à la fois, essais `sec4a-*`) — toutes celles de la consigne sont tuées :
M1 `this.get(id)` direct dans l'export : tuée ; M1b export sans garde du lot caché : tuée ; M2 garde de `list` retirée :
tuée ; M3 garde de `get` retirée : tuée ; M4 accord par une cible d'espace (copie partielle) : tuée ; M5 témoin « lit tout »
inversé : tuée ; M6 garde posée dans le `get()` interne : tuée ; M7 réponse propre au lot caché (« introuvable » direct sans
sonde ; ou refus `FORBIDDEN` propre) : tuées ; M8 décision (b) (`everyItem: 'withDeleted'`) : tuée. Mutations de la reprise :
M9 sonde aléatoire : tuée ; M10 export d'un lot caché sondé par la lecture : tuée. **Survivent** M11 (identifiant de sonde
rendu tel quel) et M12 (décision qui échoue : lot montré). Ce sont deux gardes de réserve qu'aucun chemin d'aujourd'hui
n'atteint : aucun refus ne cite l'identifiant de sonde, et aucune décision de projet n'a été amenée à échouer.

**Limites**

- La trace d'un refus sur un lot caché (Journal, administrateur seulement : refus neutre sans projet) porte l'identifiant de
  sonde en `objectId`, et non celui du lot. Le compte refusé ne la voit pas. L'administrateur y lit un identifiant qui ne
  désigne rien, comme pour un identifiant inconnu.
- Un appel sur un lot caché fait un appel imbriqué de plus (sonde), soit un coût de lecture légèrement supérieur.
- Conséquences acceptées par Q1, écrites au guide : un compte partiel ne revoit plus son lot, ne peut plus l'annuler ni en
  exporter le compte rendu à l'écran ; l'onglet Imports reste visible et vide. Le bouton « Exporter le compte rendu » de
  l'écran de résultat répond alors comme pour un lot inexistant ; aucun fichier de `src/renderer/` n'est attribué.
- La phrase « rapport d'import » d'`ACCESS_NOTICES` (`access/service.ts`) est fausse depuis R1. Elle n'est pas modifiée
  (lecture seule) : retouche par la coordination à l'intégration.

**Points ouverts et questions**

- *Choix de la session, à confirmer* : décision « lit tout le projet » qui échoue tenue pour un refus ; sonde stable par
  lot ; identifiant de sonde remplacé par celui demandé dans un refus.
- Transmis à EQUIPE-DROITS (inchangé ici) : `ENTITY_READS.imports`, `fileReaders` (dossier `files/imports`), réponse
  d'`imports.revert` (rend le détail à qui connaît l'identifiant) ; Q2 (`documents.importFile`, D-SEC-1).
- Les essais adaptés comparent le filtre des lignes et des motifs par simulation (`filterResult` sur le détail du module),
  puisque le lot n'est plus montré au compte partiel. Si la coordination retire ce filtre devenu sans usage direct, ces
  simulations sont à revoir.
- Les mutations M11 et M12 survivent : couvrir ces deux gardes demande un essai qui provoque un refus citant la sonde, ou une
  décision de projet qui échoue. Faut-il un tel essai ? À trancher par la coordination.

Rien n'est annoncé « terminé » : l'intégration sur le produit assemblé (moment C) reste à faire par la coordination.
*(Session SEC-4A, reprise.)*

- 2026-12-05 — **Moment C** : relecture indépendante (Opus 5.5, effort élevé ; niveau 3 prévu, Fable indisponible, ordre du
  propriétaire) « conforme avec réserves », aucun bloquant. Vérifié : R1 (export par l'appel filtré, après la destination contrôlée)
  et R2 (décision (a)) fermés ; `get()` interne inchangé (un compte partiel importe toujours) ; sonde octet pour octet : lot caché =
  identifiant inconnu pour cinq comptes, `imports.get` et `imports.exportReport` ; témoins « lit tout » et mode individuel inchangés ;
  `access/service.ts` intact ; 12 fichiers d'essai (56 + 63 verts, 30 sautés : Access non préparé) ; deux mutations refaites tuées ;
  fusion sans conflit ; l'échec de `verifier-guide.mjs` (trois liens de `04-projets-vues.md`) existe déjà sur `origin/main`.
  Réserves acceptées par la coordination : lignes hors des plages nommées sans effet (`batchRow`, `hidden` et `unknownBatch` publiques,
  `PROBE_SALT` et `probeId`) ; choix de la session gardés (une décision qui échoue vaut un refus ; sonde stable par lot ; Journal porte
  l'identifiant de la sonde) ; M11 et M12 (gardes de réserve sans chemin atteignable) : point ouvert, sans essai. Retouche de la
  coordination à l'intégration : la phrase « rapport d'import » retirée des limites écrites d'`ACCESS_NOTICES` (`access/service.ts`
  l. 177), devenue fausse. Restes transmis à EQUIPE-DROITS : `imports.revert`, `ENTITY_READS.imports`, `fileReaders`. Intégré dans la
  ligne publiable (`96692f3fc`). *(Orchestrateur, moment C, D-282.)*

