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
