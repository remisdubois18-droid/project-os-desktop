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

- **Q1 (R2)** : un lot d'import n'est montré qu'à un compte qui **lit tout le projet** (même règle que l'historique des imports).
  Conséquence, à écrire au guide et au journal : un compte partiel ne revoit plus dans la liste le lot qu'il a lui-même lancé (le
  lot ne garde que le nom de son auteur, pas son compte) ; il garde la réponse de l'import au moment où il le lance. Cela ferme
  aussi la question restée ouverte après SEC-7.
- **Q2 (demande D-SEC-1, `documents.importFile` en appel direct)** : transférée à EQUIPE-DROITS (ce n'est pas une lecture ; la
  règle d'import des droits simples la remplace) ; hors de cette tranche.

## Fichiers attribués

- `src/backend/modules/imports/index.ts` (gestionnaire `imports.exportReport`, l. 38, seulement)
- `src/backend/modules/imports/service.ts` (`exportReport` l. 1634-1650 et `toBatch` / `list` / `get` l. 1491-1541 seulement)
- **Lecture seule** : `src/backend/modules/access/service.ts` (les tranches d'EQUIPE-DROITS, en pause, le changent beaucoup sur
  leur propre ligne : un changement ici créerait des conflits). La garde vit dans le module des imports, par la décision de lecture
  déjà offerte (décision « à blanc » du projet entier, comme l'historique) ; si c'est impossible sans toucher `access/service.ts`,
  arrêter ce point et l'écrire au journal.
- `tests/integration/sec4a-imports-rapport.test.ts`, `tests/integration/sec4a-imports-lots.test.ts` (nouveaux)
- `tests/integration/acces-fuites-balayage-complet.test.ts` (retrait de `imports.exportReport` de `KNOWN_LIMITS` l. 339 et attente
  l. 594 adaptée, seulement)
- attentes des essais existants des imports rendues fausses par Q1 (nommées au journal, une par une)
- `docs/guide/` : la page des imports (une phrase : le lot n'est visible qu'à qui lit tout le projet) ; `ACCESS_NOTICES` si une
  phrase « rapport d'import » y dit l'inverse (lecture d'abord, nommer le fichier)
- `docs/chantiers/SEC-4A-IMPORTS-LOTS.md` (journal)

## Travail

1. **R1** : `exportReport` lit le détail **par l'appel filtré** (comme `portfolio/export-vsdx.ts`, qui lit par appel imbriqué) ;
   aucune seconde règle de filtre (CH-12). Essai rouge d'abord : Dora exporte, le fichier contient « Action SECRET ».
2. **R2** : `imports.list` et `imports.get` ne rendent un lot qu'à un compte qui lit tout le projet ; aucun oracle d'existence
   (`get` d'un lot caché répond comme un lot inexistant). Essais rouges d'abord : Dora reçoit le nom du fichier, les nombres et le
   motif d'un lot de risques.
3. **Témoins** : un lecteur de tout et le mode individuel reçoivent une réponse identique, octet pour octet (liste, détail, fichier).
4. **Mutations** à tuer : remettre `this.get(id)` direct ; retirer la garde de `list` ; retirer celle de `get` ; accorder par une
   cible d'espace (piège « copie partielle » de `reach.ts`) ; inverser le témoin « lit tout ».
5. **Vérifications** : `npm run typecheck`, `npm run lint:boundaries`, vitest un à la fois (`sec-imports-*`, `sec2b-*`,
   `acces-fuites-*`, `imports.test.ts`, `access-review-r3`, `sec4a-*`), `node scripts/build.mjs`, puis l'e2e des imports
   (`sec2b-import-dossier.spec.ts` et ceux qui ouvrent l'onglet Imports). Note de livraison au journal.

## Journal
