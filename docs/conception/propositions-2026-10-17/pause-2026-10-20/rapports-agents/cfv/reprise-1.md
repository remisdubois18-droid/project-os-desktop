# cf-CF-V, partie code — finitions 1 (reprise 1), 2026-10-24

Arbre isolé : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cfv` (branche locale `cfv-build`, base `415815a0` = `claude/chantier-cf-connecteurs`). Rien n'a été poussé (`git branch -r --contains HEAD` vide). À la fin, `git status --short` est vide. Le dépôt principal n'est pas touché : `HEAD` reste `415815a0`, `git status` est vide, et rien n'a été écrit dans `node_modules` (profondeur 4), `.vite` ni `.vite-temp` depuis `relecture-1.md` (`reprise-1/depot-principal-apres.txt`). Aucune exécution hébergée n'a été lancée. Aucun texte de la coordination n'a été modifié.

Marques : [V] vérifié par exécution · [P] proposition · [O] ouvert.

## UC couverts
UC-39, fonction `UC39.libelle-verifie`, partie code seulement. **Aucun connecteur ne devient « vérifié »** (D-CF-1) : V-1 contrôle qu'aucune entrée du catalogue ne porte l'attribut, et tous les essais travaillent sur des entrées injectées.

## Commits
- `766d0e6b` cf-CF-V : finitions 1 — sous-cas V-3 (q) à (x), V-6 catalogue servi, null refusé (relecture 1, M1, I1, I2)
- `1ca4185f` cf-CF-V : fiche — finitions 1 (relecture 1 : M1 phrase corrigée et cas, M2 base « tests du dépôt » marquée [P], I5 restes)

## Défauts de la relecture 1 et suite donnée
| Point | Correction | État |
|---|---|---|
| M1 : cinq propriétés écrites de la forme sans cas (N1 à N5) ; phrase [V] fausse dans la fiche | Voie (a) : six sous-cas ajoutés à V-3. (q) `tests/e2e/connectors.spec.ts.bak`, (r) `x/tests/e2e/connectors.spec.ts`, (s) `tests/e2e/../connectors.spec.ts`, (t) `2026-11-02x`, (u) `x2026-11-02` (ancre de début de la date, F1), (v) identifiant `''`. La phrase de la fiche est corrigée : elle dit maintenant ce qui était inexact et ce qui le couvre. | [V] fait ; N1 à N5 et F1 rouges |
| M2 : la base « tests du dépôt » est présentée comme D-CF-1 | Aucun changement de code. La base est marquée lecture [P] de D-CF-1 et inscrite [O] (à confirmer avant la première exécution qualifiante de `file-spreadsheet` ou `file-calendar`) aux endroits suivants : fiche §3.3 point 1, §2.23, lignes STATUS et journal des contrats de « Livraisons à intégrer », limites, `construction.md` (« Limites » et « Décisions et travaux encore ouverts »). | [V] fait (texte) ; point [O] |
| I1 : chemin servi sans garde (N11) | Nouveau cas V-6 dans l'essai de CF-V : `caldav` est injecté par `vi.doMock`, puis le cas lit `connectorCatalog()` du service. Il contrôle : libellé qualifié exact, attribut transmis, `activatable` vrai et inchangé, `caldav` seule porteuse de l'attribut. `service.ts` n'est pas touché. | [V] fait ; N11 rouge |
| I2 : `null` hors du type lève `TypeError` | Dans `verificationComplete`, `v == null` et `h !== null` refusent `null` sans exception. Deux sous-cas : V-3 (w) attribut `null`, (x) recette `null` hors fichier Office. | [V] fait ; F2 et F3 rouges |
| I3 : dates futures acceptées | Rien de changé, la fiche ne demande pas ce contrôle. Inscrit [P] dans les limites de l'entrée (à voir pour `RECETTE_CONNECTEURS.md`). | laissé [P] |
| I4 : descripteurs installés (CF-S, CF-X) | Inscrit [P] dans les limites de l'entrée. | laissé [P] |
| I5 : restes de texte dans la fiche | Corrigés : « Fichiers attribués » (« prête » devient « construite, relue, à intégrer »), listes « chaque cas a au moins un défaut » complétées, « Terminé » cite tous les défauts. La table d'ordre de passage du registre (numéros de ligne périmés) relève de la coordination et n'est pas touchée (`docs/chantiers/**` interdit). | [V] fait, sauf le registre |
| I6 : ensemble Office futur | Inscrit [P] dans les limites de l'entrée. | laissé [P] |

## Fichiers modifiés (`git diff --stat 30fa9812 HEAD`)
- `src/core/connectors/catalog.ts` : deux lignes changées (`v == null` ; `h !== null && …`).
- `tests/unit/connectors-verification.test.ts` : 220 lignes, 36 cas (27 avant). En plus : V-3 (q) à (x), V-6, et `loose` qui accepte `null`.
- `docs/conception/propositions-2026-10-17/connecteurs-familles.md` : en-tête, §2.23, §3.3 (point 1, point 5, Fichier 2, table des défauts, listes, phrase corrigée, « Finitions 1 », « Terminé »), §3.5 ligne 1, « Fichiers attribués », entrée `cf-CF-V` de « Livraisons à intégrer ».
- Hors dépôt : `cfv/construction.md` (M2), `cfv/defauts-injectes.md` (section « Finitions 1 »).
- Interdits non touchés (`git diff --stat 415815a0 HEAD -- …` vide) : `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`, `docs/DECISIONS.md`, `src/core/contracts/**`, migrations, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`, `src/core/providers/status.ts`, `service.ts`, `catalog/<outil>.ts`, `ProvidersPage.tsx`. La fiche ne demande pas `ProvidersPage.tsx` à CF-V (v13 : l'écran affiche déjà `statusLabel`). En plus, la table d'ordre de passage du registre ne compte plus `cf-CF-V` dans la file de ce fichier.

## Vérifications exécutées (sorties sous `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/reprise-1/`)
Vitest a tourné avec `TMPDIR=/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/tmp`, les e2e avec le `TMPDIR` par défaut.

| Commande | Résultat | Sortie |
|---|---|---|
| `vitest run connectors-verification connectors-policy` | 49 sur 49 | `essai-cible.txt` |
| Défauts D1 à D23, E1 à E5, E7, N1 à N12, F1 à F3 (`scripts/defauts_cfv_r1.py`) | **44 rouges sur 44, chacun exactement sur ses cas prévus.** Contrôle de types à 0 sauf D23 (11 erreurs, voulu). Les 4 fichiers sont rétablis et contrôlés octet pour octet. | `defauts/`, `defauts-journal.txt`, `tableau.md` ; recopié dans `../defauts-injectes.md` |
| `npm run typecheck` | code 0 | `typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. », code 0 | `boundaries.txt` |
| `npm run lint:overlaps`, avant et après la fiche | « aucun chevauchement trouvé », 0 et 0 bloquants, code 0 ; aucune mention de `catalog.ts` ni de l'essai ; sortie identique à `../overlaps-apres-fiche.txt` | `overlaps.txt`, `overlaps-apres-fiche.txt` |
| 50 fichiers `connectors*` et `providers*` (`../essais-voisins-liste.txt`), `--maxWorkers=3` | 654 sur 654 (645 + 9 cas nouveaux) | `essais-voisins.txt` |
| `node scripts/build.mjs` | code 0 | `build.txt` |
| `node scripts/run-e2e.mjs providers connectors connectors-webdav connectors-mail connectors-sources` | 11 sur 11 (le filtre par préfixe prend 11 specs) | `e2e.txt` |

Cas rouges des défauts nouveaux :
- N1 → V-3 (q) ; N2 → (r) ; N3 → (s) ; N4 → (t) ; F1 → (u) ; N5 → (v) ;
- N6 → V-3 (j) ; N7 → V-4 (a) ; N8 → V-4 (b) ; N9 → V-3 (b) ; N10 → V-2, V-4 (b), V-6 ;
- N11 → V-6 ; N12 → V-5 (d) ;
- F2 → V-3 (w), V-5 (c) ; F3 → V-3 (x), V-5 (c) (« Cannot read properties of null »).

Prédictions étendues pour les anciens défauts, toutes constatées :
- D2 → (t), (u) ; D14 → (q), (r), (s) ; D19 → (x) ; D22 → (v) ;
- D23 → (w), V-6 ; D3, D6 et D7 → V-6.

## Limites
- Les finitions 1 n'ont pas été relues.
- Non joués : la suite Vitest complète et `npm run verify` (ils reviennent à la coordination, sur l'assemblage). Aucun essai sous Windows.
- V-6 importe `src/backend/modules/connectors/service.ts` dans un essai unitaire. C'est l'essai de CF-V qui garde un fichier qui n'est pas à CF-V : si `service.ts` change sa façon de bâtir le catalogue, V-6 devra suivre.
- La forme `tests/e2e/<nom>.spec.ts` accepte toujours un nom fait de points (`..spec.ts`). C'est sans effet, puisqu'aucune barre oblique n'est admise ((s) le prouve).

## Décisions et travaux encore ouverts
- [O] Base « tests du dépôt » pour un connecteur à fichier local (lecture [P] de D-CF-1) : à confirmer par le propriétaire ou la coordination avant la première exécution qualifiante de `file-spreadsheet` ou `file-calendar`.
- [P] I3 (dates futures), I4 (descripteurs installés sans attribut, CF-S et CF-X), I6 (`OFFICE_FILE_ENTRIES` à étendre si `microsoft-graph` ou `google` ouvrent des fichiers Office).
- Reste à CF-V, partie exécution : l'exécution hébergée Windows de chaque connecteur, facturable, qui demande l'accord du propriétaire exécution par exécution, et la recette humaine sur Windows 11 pour `file-spreadsheet` et `webdav`.
- Textes de la coordination (inchangés) : `DELIVERY_PLAN.md:5`, `STATUS.md:86`, `FOURNISSEURS.md:104-105`, commentaire de `status.ts`, `RECETTE_CONNECTEURS.md`, mention dans `CLAUDE.md:22` [O] ; numéros de ligne de la table d'ordre de passage du registre (I5).
- L'intégration sur le produit assemblé, par la coordination, n'est pas faite. **La tranche n'est pas annoncée « terminée ».**
