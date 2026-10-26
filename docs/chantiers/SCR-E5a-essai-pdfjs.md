# SCR-E5a — Essai de faisabilité borné de pdf.js (rendu d'une page de diapositive)

- **Branche** : `claude/scr-e5a-essai-pdfjs` (depuis `claude/scr-integration` (tête `f752b543` ou plus récente))
- **UC** : UC-30
- **État** : lancé le 2026-10-26 par ORCH (vague 19)
- **Source** : décision D-42 ; `docs/revue/cadrages/REVUE_SEANCE-ECRAN2.md` (constat 7, session E5a)
- **Estimation** [H] : 1 à 2 $.

## Mission

**Aucune fonction livrée : un essai de faisabilité.** Dans ta branche, ajoute `pdfjs-dist` (licence Apache-2.0 à confirmer par `npm view` et `npm run licenses` ; **sans** la dépendance facultative `@napi-rs/canvas`, binaire natif à exclure) et montre UNE page d'un PDF produit par LibreOffice (copie de `tests/fixtures/formats/presentation/note.pptx` convertie en PDF avec le convertisseur facultatif du dépôt ou `soffice --headless --convert-to pdf`) **dans la fenêtre durcie de l'application**, avec la CSP actuelle de `src/renderer/index.html` (lignes 6-9 : pas de `worker-src`, `img-src 'self' data:` sans `blob:`) : d'abord avec le worker chargé depuis `file:`, sinon pdf.js sans worker (fil principal). Le rendu produit une image (canvas → JPEG en `data:`). Mesure : poids réellement ajouté au paquet (module + worker, pas le paquet entier de 35 Mo), temps de rendu d'une page à 1 280 px de large, lignes de licence (`npm run licenses`). Rends un **verdict** : « faisable » / « faisable sans worker » / « non faisable », avec captures, poids, licence, et le détail de la CSP éventuellement à changer (dis exactement quelle directive et pourquoi ; ne l'élargis pas sans le dire). **Si « non faisable » : ne laisse rien dans la branche à fusionner hormis le rapport** et propose D3 (c) « ouvrir le .pptx » ; ne force aucune CSP large.

## Fichiers attribués (seuls modifiables)

- `package.json`, `package-lock.json` (uniquement l'ajout de `pdfjs-dist` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `scripts/dependency-scopes.mjs` (uniquement une entrée `SCOPED_EXTERNAL` limitée à `renderer/features/meetings/` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/DEPENDENCIES.md` (uniquement la ligne de `pdfjs-dist` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/meetings/SlidePage.tsx` (uniquement ce fichier nouveau : composant d'essai qui rend une page ; SCR-S1 clos)
- `tests/unit-web/slide-page.test.ts`, `tests/e2e/meetings-slide-page.spec.ts` (uniquement ces fichiers nouveaux, essais du rendu d'une page)
- `docs/revue/ESSAI_PDFJS_2026-10-26.md` (rapport de l'essai)
- `docs/chantiers/SCR-E5a-essai-pdfjs.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). D-42. Parallèle à E4 (écran public) et E5b (dérivation du PDF), fichiers disjoints.

2026-10-26 — Essai mené (Linux, Electron 44.7.0, LibreOffice réel). Verdict : **faisable** (worker depuis `file:`, CSP inchangée). Rapport `docs/revue/ESSAI_PDFJS_2026-10-26.md`. Constat : page 1 de `note.pptx` vide en PDF (maquette, pas pdf.js). Poids +1,62 Mio. e2e vert ×3, typecheck et lint:boundaries verts. Poussé sans pull request.

## Demandes au coordinateur

1. `scripts/licences-lib.mjs` (non attribué) : ajouter `'pdfjs-dist'` à `SHIPPED` avant tout branchement dans l'interface ; sans cela `node scripts/build.mjs` refuse le paquet (« paquet regroupé hors des composants distribués : pdfjs-dist »). Prouvé par un essai temporaire non conservé.
2. Décision propriétaire : traitement de `@napi-rs/canvas` (installé par `npm ci`, jamais regroupé) — `overrides` vers un paquet vide ou exclusion dans `licences-lib.mjs`.
3. `docs/DEPENDENCIES.md` : la ligne ajoutée dit « essai, non distribué » ; à compléter par E5c.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
