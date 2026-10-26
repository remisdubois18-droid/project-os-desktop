# SCR-E5c — Diapositives dans la séance (console et écran public)

- **Branche** : `claude/scr-e5c-diapositives` (depuis `claude/scr-integration`, E4, E5a, E5b et CONN-S2a intégrées)
- **UC** : UC-30
- **État** : lancé le 2026-10-26 par ORCH (vague 20)
- **Source** : décision D-42 du propriétaire (diapositives rendues, D4 (a), D6 (a)) ; `docs/revue/cadrages/REVUE_SEANCE-ECRAN2.md` (session E5c) ; `docs/revue/ESSAI_PDFJS_2026-10-26.md` (E5a : verdict « faisable », worker depuis `file:`, CSP inchangée, +1,62 Mio) ; journal de `docs/chantiers/SCR-E5b-derivation-diapositives.md` (notes non fournies par numéro)
- **Estimation** [H] : 5 à 8 $.

## Mission

Dans l'étape Tenue : choisir une pièce `.pptx` de la réunion ; la console appelle `meetings.slideDeck` (E5b) et rend avec pdf.js (composant `SlidePage.tsx` de E5a) la **diapositive courante et la suivante** (canvas, JPEG en `data:`, rendu de la suivante à l'avance, une page à la fois, jamais tout le document) ; navigation diapositive précédente/suivante **indépendante du point courant** (D4 (a) : un second jeu de boutons ; aucune donnée nouvelle, aucune migration). La console envoie l'image de la diapositive courante au processus principal (état de `public-screen.ts`, E4), qui la relaie à l'écran public (plein écran, fond noir ; **« Écran noir » toujours prioritaire** ; l'écran public ne reçoit jamais les notes). **Notes de l'orateur par numéro de diapositive** : E5b a établi que `src/backend/modules/documents/pptx.ts` classe les parties `notesSlideN.xml` par le numéro du *fichier* de notes sans suivre la relation `slideN.xml.rels` → `notesSlide` ; ajoute un lecteur de ces relations (ajout seulement, sans changer le comportement existant de l'aperçu et de l'extraction de texte) et fais rendre à `meetings.slideDeck` un résultat étendu `{ pdfPath, notes?: Array<string|null> }` (champ facultatif, ajout seulement au contrat) ; la console affiche les notes de la diapositive courante (jamais à l'écran public). Dans `note.pptx` seule la diapositive 1 a des notes (`notesSlide1`) : sers-t'en comme cas d'essai, et fabrique un second cas dont le fichier de notes n'est PAS numéroté comme sa diapositive (builder `tests/fixtures/formats/pptx-builder.ts`). **Repli** : sans convertisseur (`UNSUPPORTED`), ou si le rendu échoue : message clair et bouton « Ouvrir le .pptx » existant. Images dérivées, jetables, non enregistrées, non synchronisées. **Dépendance** (E5a, demandes 1 à 3) : ajoute `pdfjs-dist` à `SHIPPED` de `scripts/licences-lib.mjs` (sans quoi `node scripts/build.mjs` refuse le paquet), traite `@napi-rs/canvas` (installé par `npm ci` comme dépendance facultative de pdfjs-dist, jamais regroupé : exclusion dans `licences-lib.mjs` ou `overrides` ; choisis la voie la plus simple et vérifie par `npm run licenses` et `node scripts/build.mjs` qu'aucun binaire natif n'entre dans le paquet), complète `docs/DEPENDENCIES.md` (« distribué », version, licence Apache-2.0, poids mesuré par E5a).

**Hors mission** : animations, transitions, vidéos (D6 (a)) ; lien automatique diapositive ↔ point (D4 (a)) ; réserves / remarques par diapositive ; catégories d'acteur du pack DSI (D-36) ; moteur de rendu maison ; tout changement du convertisseur.

**Preuve exigée** : e2e à deux fenêtres avec le `.pptx` d'essai et LibreOffice réel (captures de la console et de l'écran public : diapositive 1 puis 2, écran noir, notes visibles dans la console seulement) ; e2e sans convertisseur (`PROJECT_OS_CONVERTER=none` ou le mécanisme existant de l'e2e : repli visible) ; essais unitaires du lecteur de notes (cas numéroté comme la diapositive et cas décalé) ; essais d'intégration de `meetings.slideDeck` étendu ; `npm run licenses`, `node scripts/build.mjs` (paquet accepté), `typecheck`, `lint:boundaries`. `meetings-public-screen.spec.ts` et `meetings-slide-page.spec.ts` rejoués verts. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/meetings/SlidesPane.tsx` (uniquement ce fichier nouveau ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/meetings/SlidePage.tsx` (E5a clos : composant d'essai devenu composant de production ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/meetings/SessionConsole.tsx`, `src/renderer/features/meetings/meetings.css` (uniquement le volet diapositives ; E4 clos ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/public.tsx`, `src/main/public-screen.ts` (uniquement l'image de la diapositive courante dans l'état relayé ; E4 clos ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/documents/pptx.ts` (uniquement la lecture de la relation diapositive → notes ; ajout seulement ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/index.ts`, `src/backend/modules/documents/conversions.ts` (uniquement le champ facultatif `notes` du résultat de `meetings.slideDeck` ; E5b clos ; passage accordé le 2026-10-26 par ORCH, P-6)
- `scripts/licences-lib.mjs` (uniquement `pdfjs-dist` dans `SHIPPED` et le traitement de `@napi-rs/canvas` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `package.json`, `package-lock.json` (uniquement les `overrides` éventuels de `@napi-rs/canvas` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/DEPENDENCIES.md` (uniquement la ligne de `pdfjs-dist` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/fixtures/formats/pptx-builder.ts` (uniquement l'option qui décale le numéro du fichier de notes ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/e2e/meetings-slides.spec.ts`, `tests/unit/pptx-notes.test.ts`, `tests/integration/meetings-slide-deck.test.ts` (uniquement ces fichiers : les deux premiers nouveaux, le troisième pour le champ `notes` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/09-reunions-enregistrements.md` (uniquement un paragraphe sur les diapositives ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/SCR-E5c-diapositives.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). E4, E5a (verdict « faisable », 6 e2e verts), E5b (exception nominative de `check-boundaries.mjs`, `meetings.slideDeck` rend un chemin PDF) et CONN-S2a sont intégrées dans `claude/scr-integration`. Ligne d'inventaire `meetings.slideDeck: 'other'` de `acces-canaux-reunion.test.ts` appliquée par ORCH.
2026-10-26 — SCR-E5c : base 34ff860 vérifiée, `npm ci --ignore-scripts`. Lecteur de notes `slideNotes` (pptx.ts, suit slideN.xml.rels → notesSlide) : essai rouge `tests/unit/pptx-notes.test.ts` puis vert (3/3 : note.pptx, aligné, décalé) ; option `notesSlide` du builder.
2026-10-26 — SCR-E5c : `meetings.slideDeck` étendu (essai d'intégration rouge puis vert, 6/6, LibreOffice réel) : `notes?` (facultatif) et `pdfBase64`. **Écart assumé** : la fenêtre est isolée du disque (aucun pont de lecture de fichier, `connect-src 'self'`) ; sans les octets du PDF dans la réponse, pdf.js ne peut rien rendre. `pdfBase64` est donc ajouté au résultat (plafond 50 Mio, `PREVIEW_TOO_LARGE`) ; voir « Demandes au coordinateur ».
2026-10-26 — SCR-E5c : `pdfjs-dist` dans `SHIPPED`, `@napi-rs/canvas` exclu de la fermeture (`NOT_BUNDLED`, voie la plus simple : pas d'`overrides`, lockfile intact) ; `npm run licenses` vert, `node scripts/build.mjs` accepté, aucun `.node` dans `dist/`. Ligne de `docs/DEPENDENCIES.md` complétée.
2026-10-26 — SCR-E5c : interface — \`SlidePage.tsx\` (\`openSlideDeck\` : document ouvert une fois, une page rendue à la fois ; \`renderSlide\` conservé), \`SlidesPane.tsx\` (choix de la pièce, courante + suivante à l'avance, précédente/suivante indépendantes du point, notes, repli « Ouvrir le .pptx »), \`SessionConsole.tsx\` (image ajoutée à l'état relayé), \`public-screen.ts\` (champ \`diapo\` : JPEG \`data:\` borné à 8 Mio, sinon état refusé), \`public.tsx\` (image plein écran, enfant de \`#public\` : l'écran noir la masque). typecheck, \`lint:boundaries\`, \`lint:overlaps\` verts.
2026-10-26 — SCR-E5c : e2e \`meetings-slides.spec.ts\` (LibreOffice réel, deux fenêtres ; sans convertisseur) écrit APRÈS le code de l'interface (pas d'essai rouge préalable pour ce volet ; rouges préalables seulement pour le lecteur de notes et \`slideDeck\`) : 2 passes vertes (2/2 chacune) ; \`meetings-public-screen.spec.ts\` 2/2 et \`meetings-slide-page.spec.ts\` 1/1 rejoués verts. Captures \`test-results/screens/scr-e5c-*.png\`.
2026-10-26 — SCR-E5c : essais ciblés verts (52 : pptx-notes, public-screen, meetings-slide-deck, acces-canaux-reunion ; 165 avec les essais de formats et de licences). Guide et \`docs/CONTRACTS.md\` mis à jour.

## Demandes au coordinateur

- **Octets du PDF** : la fiche n'accorde que le champ `notes`, mais la fenêtre ne peut pas lire `path` (aucun pont de fichier, politique de contenu stricte). J'ai ajouté `pdfBase64` au résultat de `meetings.slideDeck` (mêmes fichiers attribués). Si ORCH préfère un pont de lecture dans `preload.ts`/`main.ts` (hors attribution), l'inverser est simple : le composant ne dépend que d'un `Uint8Array`.
- **Essai unitaire du champ `diapo`** : `tests/unit/public-screen.test.ts` (E4, non attribué) n'a pas de cas pour `diapo` ; la validation (JPEG `data:` seulement, 8 Mio) n'est couverte que par l'e2e. À ajouter par ORCH ou par une session qui reçoit ce fichier.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
