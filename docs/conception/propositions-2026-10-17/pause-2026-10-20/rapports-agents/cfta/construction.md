# cf-CF-Ta — compte rendu de construction (2026-10-25)

Arbre `…/scratchpad/wt-cfta`, branche locale `cfta-build` (partie de `b7d2645b`), **non poussée** ; `git status` vide.
UC couvert : UC-39 (D-CF-12 = B2, S1 ; fonction proposée `UC39.valeurs-recues`, DT-4).

## Commits
- `b0d718d2` cf-CF-Ta : essais des valeurs reçues d'une source (rouges à la tête)
- `8d2cc086` cf-CF-Ta : trace sans valeur reçue, base des liens en empreinte, issue de chaque état du coffre (UC-39)
- `6879064f` cf-CF-Ta : fiche — construction, défauts joués, livraison

## Fichiers (tous attribués à CF-Ta par la fiche ; aucun d'une file de la table d'ordre de passage)
- `src/backend/modules/connectors/service.ts` (+111/−6) : `linkFingerprint` (contrôles a à e), `withheldRows`, clé
  `connectors/<id>.link-key`, empreinte dans `analyseFull` (source seulement, avant l'examen de la lecture), base `fromItem` en
  empreinte, traces réussie et échouée sans valeur, clé effacée au retrait, `getSync` rend `valuesWithheld`.
- `src/core/connectors/spreadsheet.ts` (+19/−4) : `SheetInput.fingerprint`, garde `hmac1:` en mode `incoming` seulement, comparaison et
  base nouvelle en empreinte, base jamais montrée.
- `src/core/connectors/values.ts` (+14/−3) : `comparisonText` (même forme que `sameValue`).
- `src/core/contracts/api/connectors.ts` (+6) : `ConnectorSyncDetail.valuesWithheld?: true` (additif, seul ajout).
- `src/renderer/features/connectors/SyncPanel.tsx`, `SyncHistory.tsx`, `labels.ts` : `syncPeer`, `SyncRowsTable`, `SyncRowView`
  (`peer`), `SyncDetailRows`, `SOURCE_MASTER_LABEL`, `SOURCE_RESOLUTION_LABELS`.
- `tests/integration/connectors-usage-guard-commun.ts` (+9/−1) : option `secrets`, `g.secrets`.
- Essais nouveaux : `tests/integration/connectors-valeurs-recues.test.ts` (20), `tests/unit/connectors-empreintes.test.ts` (5),
  `tests/unit-web/connectors-valeurs-recues.test.ts` (7).
- Fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md` : en-tête, §3.1, §3.5 (détail en [V], écarts, mineurs de la
  relecture 3), « Fichiers attribués » (puce CF-Ta), « Livraisons à intégrer » (entrée `cf-CF-Ta`).
- Non touchés (vérifié, `git diff --stat b7d2645b HEAD -- …` vide) : `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`,
  `docs/DECISIONS.md`, migrations, `src/core/access/**`, `tests/unit/access.test.ts`, `package.json`, `tests/helpers/**`.

## Mineurs de la relecture 3 (vague 3), repris
1. W-3 c : quatre cas (tableur local, agenda entrant, **tableur WebDAV**, **agenda CalDAV**) ; défaut D-W3d « genre ignoré par
   `syncPeer` » rouge sur les deux cas WebDAV/CalDAV seulement ; e2e des connecteurs rejoués (9/9) et D-W3d rouge sur
   `connectors-webdav.spec.ts`.
2. « Changement visible » restreint aux lignes, conflits et à l'historique ; `SyncPanel.tsx` l. 100 (« dans le fichier ») et l. 130
   (« (le fichier sera créé) ») écrites comme limite (iv), sans effet tant qu'aucune source n'est activable ; texte du guide sans
   référence de code (note pour la coordination à part).

## Vérifications exécutées (résultats sous `…/scratchpad/cfta/`)
- Essais d'abord, à la tête : 25 rouges, 7 verts (`essais-tete-resume.txt`) ; code : 32/32.
- 30 défauts nommés, chacun rouge sur exactement ses cas, restaurés (`defauts-injectes.md`, `defauts-brut.txt`, `outils/`).
- `npm run typecheck`, `npm run lint:boundaries` : code 0, frontières conformes (`typecheck-boundaries.txt`).
- `npm run lint:overlaps` : code 0, aucun chevauchement (`overlaps.txt`).
- Voisins (connectors*, acces-fuites*, vault*, secret*, appvault, audit-identity-vault, recovery-fields*, providers-secret-confinement) :
  59 fichiers, 767 verts (`voisins.txt`) ; tout `tests/unit-web` : 55 fichiers, 367 verts (`unit-web.txt`).
- Suite complète : 561 fichiers, 6 129 réussis, 9 échecs — 7 d'environnement connus (documents-one ×4, formats-pieces ×2,
  formats-matrix ×1), controle-chevauchements-portee ×1 (délai sous charge, vert seul), documents-print-pdf-chromium ×1 (Chromium du
  poste ne démarre pas, rouge seul ; hors de la tranche [H], non rejoué à la tête) (`suite-complete.txt`, `suite-rejeu.txt`).
- e2e (`node scripts/build.mjs`, `node scripts/run-e2e.mjs`, TMPDIR par défaut) : connectors, connectors-webdav,
  connectors-lignes-signalees, connectors-sources, connectors-rapprochement, connectors-equipe-bandeau, connectors-mail : 9/9 (`e2e.txt`).

## Écarts au plan
- T-4 c renforcé (la clé existe avant le retrait) : rouge à la tête, D-T4d le rend aussi rouge.
- T-6 vérifie aussi que `getSync` d'un tableur ne porte pas `valuesWithheld`.
- Incident de session : un `git stash` lancé par erreur pendant le premier jeu de défauts ; jeu arrêté, arbre restauré (32/32,
  typecheck), code commité, puis les 30 défauts rejoués en entier sur le code commité. Les résultats ci-dessus sont ceux du second jeu.

## Limites (P)
(i) cause d'un échec non revue de façon exhaustive ; (ii) `file_before`/`file_after` en SHA-256 sans clé ; (iii) coffre « sans
coffre » : clé en clair dans les réglages ; (iv) deux phrases de `SyncPanel.tsx` et câblage `SyncPanel` → `SyncRowsTable` contrôlé par
les e2e seulement ; (v) source `none` : lecture réseau avant le refus. Aucune exécution Windows, aucun compte réel.

## Décisions encore ouvertes
Relecture adverse de la construction (à faire) ; DT-4 (`UC39.valeurs-recues`) ; DT-1 (CF-Tb) ; journal des contrats et ligne STATUS
UC-39 par la coordination (textes proposés dans l'entrée `cf-CF-Ta`). Rien n'est annoncé « terminé » : intégration sur le produit
assemblé à faire par la coordination.
