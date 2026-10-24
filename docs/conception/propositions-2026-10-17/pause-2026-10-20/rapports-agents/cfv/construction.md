# cf-CF-V, partie code — compte rendu de construction (2026-10-24)

Arbre isolé : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cfv`, branche locale `cfv-build`, partie de `415815a0` (`claude/chantier-cf-connecteurs`). Rien n'est poussé ; `git status --short` vide à la fin. Dépôt principal non touché : HEAD inchangé, `git status` vide, caches `node_modules/.vite` et `.vite-temp` sans aucune écriture depuis le relevé de départ (`depot-principal-avant.txt`, `depot-principal-apres.txt`).

## UC couverts
UC-39 : fonction `UC39.libelle-verifie` (CF). Partie code seulement : **aucun connecteur ne devient « vérifié »** (D-CF-1 : aucune recette réelle) ; aucune exécution hébergée lancée ; aucun texte de la coordination écrit.

## Commits (`git log --oneline 415815a0..cfv-build`)
- `70434736` cf-CF-V : essais d'abord — attribut de vérification et libellé qualifié (rouges à la tête)
- `1020bc10` cf-CF-V : attribut de vérification, verificationComplete et libellé qualifié (UC-39, UC39.libelle-verifie)
- `30fa9812` cf-CF-V : fiche — construction, défauts joués, livraison

## Fichiers modifiés
- `src/core/connectors/catalog.ts` (+64 / −1) : `ConnectorVerification`, `ConnectorCatalogDescriptor.verification?` (additif ; aucune entrée ne le porte), `OFFICE_FILE_ENTRIES = ['file-spreadsheet', 'webdav']`, `ConnectorLabelInput`, `verificationComplete`, `connectorStatusLabel(d: ConnectorLabelInput)` (libellé qualifié pour un attribut complet, sinon libellé d'aujourd'hui). Forme du prototype de la reprise 2 reprise telle quelle, plus un commentaire d'en-tête.
- `tests/unit/connectors-verification.test.ts` (nouveau, 188 lignes, 27 cas) : V-1 à V-5 de la fiche (21 cas) et, pour le défaut M1 de la relecture 5, V-3 (l) tête `ABCDEF1`, (m) tête de 41 caractères, (n) deux e2e dont un mal formé, (o) `run` `a39000000000`, (p) recette de date invalide sur l'entrée réseau d'essai, et V-5 (d) entrée d'essai `verified` avec attribut complet → non qualifiée, « vérifié sur un compte réel ». Toutes les entrées qualifiées sont injectées (entrées d'essai, ou copies d'entrées du catalogue, ou `vi.doMock` de `catalog/carddav` défait ensuite).
- `docs/conception/propositions-2026-10-17/connecteurs-familles.md` : en-tête, résumé, §2.23, §3.3 (CF-V en [V], sous-cas nouveaux, lignes E1 à E5 et E7, paragraphe « Construction »), §3.5 (ligne 1 et vague 1), tableau des tranches, « Livraisons à intégrer » (état et entrée `cf-CF-V`).
- Non touchés (vérifié, `git diff --stat 415815a0 HEAD -- …` vide) : `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`, `docs/DECISIONS.md`, `src/core/contracts/**`, migrations, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`, `src/core/providers/status.ts`, `ProvidersPage.tsx`, `package.json`, `catalog/<outil>.ts`.
- `ProvidersPage.tsx` : la fiche ne le demande pas à CF-V (v13 : l'écran affiche déjà `statusLabel`) ; la table d'ordre de passage du registre (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`, ligne de `ProvidersPage.tsx`) dit « `cf-CF-V` n'y touche plus ». Non touché.

## Vérifications exécutées (sorties sous `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/`)
| Commande | Résultat | Sortie |
|---|---|---|
| essai nouveau à la tête (`70434736`, sans le code) | 21 rouges, 6 verts sur 27 (ne compte pas, critère (4)) | `tete-essai-rouge.txt` |
| `vitest run connectors-verification connectors-policy` (code construit) | 40 sur 40 | `vert-essai.txt` |
| défauts D1 à D23, E1 à E5, E7 (script `scripts/defauts_cfv.py`) | **29 rouges sur 29, chacun exactement sur ses cas prévus** ; contrôle de types 0 sauf D23 (11 erreurs, voulu) ; rétabli octet pour octet | `defauts-injectes.md`, `defauts-journal.txt`, `defauts/` |
| `npm run typecheck` | code 0 | `typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `boundaries.txt` |
| `npm run lint:overlaps` (avant et après la fiche) | « aucun chevauchement trouvé », bloquants 0 et 0, code 0 ; aucune mention de `catalog.ts` ni de l'essai parmi les 189 « à examiner » | `overlaps.txt`, `overlaps-apres-fiche.txt` |
| 50 fichiers `tests/{unit,integration,unit-web}/connectors*` et `providers*`, `--maxWorkers=3` | 645 sur 645 | `essais-voisins.txt` (liste : `essais-voisins-liste.txt`) |
| `node scripts/build.mjs` | code 0 | `build.txt` |
| `node scripts/run-e2e.mjs` `providers`, `connectors`, `connectors-webdav`, `connectors-mail`, `connectors-sources` (`TMPDIR` par défaut, Electron 44.7.0) | 7 sur 7 | `e2e.txt` |

`TMPDIR=…/scratchpad/cfv/tmp` pour Vitest.

## Propositions pour la coordination (dans l'entrée « Livraisons à intégrer » de la fiche)
(Finitions 1 : les lignes STATUS et journal de l'entrée marquent désormais [P] la base « tests du dépôt » ; voir `reprise-1.md`.)
- Ligne du journal des contrats (`docs/CONTRACTS.md` §8) : `ConnectorCatalogDescriptor.verification?` (et donc `ConnectorCatalogEntry`, non modifié), exports nouveaux ; additif.
- Ligne STATUS UC-39 : partie code intégrée, **aucun connecteur vérifié**, statut d'UC-39 inchangé.
- Registre : `UC39.libelle-verifie` « intégré » avec l'empreinte.

## Limites
- Relecture adverse de la construction pas encore faite (à la construction ; depuis : relecture 1 approuvée le 2026-10-24, deux mineurs, traités par les finitions 1, `reprise-1.md`).
- Suite Vitest complète et `npm run verify` non joués (à la coordination, sur l'assemblage) ; aucun essai sous Windows.
- `OFFICE_FILE_ENTRIES` est une lecture [P] de Q-CF-B.
- La base « tests du dépôt » pour un connecteur à fichier local (`transport: 'file'`, qui n'a pas de serveur) est une lecture [P] de D-CF-1, qui parle d'« un essai contre un serveur simulé » ; elle n'est pas la décision du propriétaire (ajout des finitions 1, relecture 1, M2).
- La forme `tests/e2e/<nom>.spec.ts` accepte un nom fait de points (`..spec.ts`), sans effet (aucune barre oblique admise).
- Le libellé final du script (« prototype sain recopié ») est hérité de la sonde : c'est l'état construit de l'arbre qui est recopié.

## Décisions et travaux encore ouverts
- [O] Base « tests du dépôt » d'un connecteur à fichier local (lecture [P] de D-CF-1) : à confirmer par le propriétaire ou la coordination avant la première exécution qualifiante de `file-spreadsheet` ou `file-calendar` (ajout des finitions 1, relecture 1, M2).
- Exécution hébergée Windows par connecteur (facturable : accord du propriétaire exécution par exécution) et recette humaine Windows 11 pour `file-spreadsheet` et `webdav` : CF-V, exécution.
- Textes de la coordination : `DELIVERY_PLAN.md:5`, `STATUS.md:86`, `FOURNISSEURS.md:104-105`, commentaire de `status.ts` (C-3, P-6 à AP), `docs/exploitation/RECETTE_CONNECTEURS.md` (plan proposé dans l'entrée) ; mention de l'exception D-CF-1 dans `CLAUDE.md:22` [O].
