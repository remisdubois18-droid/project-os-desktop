# SCR-E4 — Écran public de la séance (fenêtre texte, écran noir)

- **Branche** : `claude/scr-e4-ecran-public` (depuis `claude/scr-integration` (tête `f752b543` ou plus récente))
- **UC** : UC-30
- **État** : réalisé et poussé le 2026-10-26 (essais ciblés verts ; écran physique et Windows non vérifiés) ; en attente d'intégration par ORCH
- **Source** : décision D-42 du propriétaire ; `docs/revue/cadrages/CADRAGE_SEANCE-ECRAN2.md` et sa contre-revue `REVUE_SEANCE-ECRAN2.md` (session E4 corrigée, constats 1 à 5, 10 à 12)
- **Estimation** [H] : 3 à 5 $.

## Mission

Ajoute un « Écran public » de la séance. Bouton « Projeter » dans l'étape Tenue (`SessionConsole.tsx`) : ouvre une seconde fenêtre (écran secondaire s'il existe, sinon fenêtre ordinaire), sans aucune saisie. **Sécurité (constats 1 et 2 de la contre-revue)** : la fenêtre publique n'a **aucun droit d'appel** : elle charge un **second preload** (`src/preload/preload-public.ts`, expose seulement `onState(cb)`, aucun `invoke`) et une **page d'entrée distincte** (`src/renderer/public.html` + `public.tsx`, qui n'importe pas `App` et n'appelle jamais le backend) ; build : second `input` Vite et second preload esbuild (`scripts/build.mjs` contrôle `net.checkMetafile`). **Garde du canal d'appel** (`main.ts`, défense en profondeur) : refuser tout appel dont l'expéditeur n'est pas `mainWindow.webContents`, avec essai unitaire. **Relais** : le processus principal est le seul relais (`src/main/public-screen.ts`, module pur testable) : la console envoie `{titre du point, état du minuteur (enMarche, secondesDeBase, horodatage), noir}` (un événement d'état, pas une impulsion par seconde ; la fenêtre publique calcule l'affichage) ; le principal garde le dernier état et le renvoie à l'ouverture. **Jamais** de notes, ni du point suivant, ni de données du projet (décision D2 (a)). Boutons « Écran noir » et « Arrêter la projection » ; touches Espace/Échap (noir). **Fenêtre publique durcie** : session propre en mémoire (`session.fromPartition`, refus de toute permission, comme `print-host.ts:106-110`), sandbox, `devTools:false`, pas de menu (`setMenu(null)`), ouverture de fenêtre refusée, navigation refusée en totalité. **Cycle de vie (constat 3)** : fermer la fenêtre principale, changer ou fermer l'espace, ou démonter la console (changement d'étape ou de réunion) ferme la fenêtre publique ; `second-instance` et le rappel de bureau ne ramènent que la principale. **Choix d'écran** : fonction pure (liste d'écrans en entrée), testée en unitaire ; aucune variable d'environnement nouvelle. Aucune dépendance, aucun contrat backend, aucune migration.

**Hors mission** : diapositives (E5a/E5b/E5c), « réserves » et « remarques par diapositive » (RC-20 ne les cite pas pour ce lot), catégories d'acteur du pack DSI (D-36).

**Preuve exigée** : e2e à deux fenêtres (le bouton ouvre la seconde fenêtre, attendre l'événement `window` de Playwright ; « Suivant » dans la console change le titre public ; écran noir ; fermetures dans chacun des cas listés) — `tests/e2e/app.ts` n'est pas modifié ; essai unitaire du relais, du choix d'écran et du garde ; `npm run typecheck`, `lint:boundaries`, captures des deux fenêtres. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/main/public-screen.ts` (uniquement ce fichier nouveau ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/preload/preload-public.ts` (uniquement ce fichier nouveau ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/public.html`, `src/renderer/public.tsx` (uniquement ces fichiers nouveaux ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/main/main.ts` (uniquement la création, la fermeture et le garde de la fenêtre publique ; édition minimale ; passage accordé le 2026-10-26 par ORCH, P-6)
- `scripts/build.mjs`, `vite.config.mts` (uniquement le second preload et le second `input` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/meetings/SessionConsole.tsx`, `src/renderer/features/meetings/meetings.css` (uniquement le bouton « Projeter » et l'envoi d'état ; SCR-S1 clos ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/unit/public-screen.test.ts`, `tests/e2e/meetings-public-screen.spec.ts` (uniquement ces fichiers nouveaux ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/09-reunions-enregistrements.md` (uniquement un paragraphe sur l'écran public ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/SCR-E4-ecran-public.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). D-42. E5a (essai pdf.js) et E5b (dérivation du PDF) tournent en parallèle sur d'autres fichiers ; E5c (diapositives) suivra E4, E5a et E5b.

2026-10-26 — Base vérifiée : `origin/claude/scr-integration` = `9f4aadd`, fiche présente ; `npm ci`.
2026-10-26 — Essai unitaire `tests/unit/public-screen.test.ts` écrit d'abord (rouge : module absent), puis `public-screen.ts` (relais, choix d'écran, garde) : 9 verts.
2026-10-26 — `preload-public.ts` (seulement `onState`), `public.html` / `public.tsx` (sans `App`), second preload esbuild (`build.mjs`) et second `input` Vite (`vite.config.mts`).
2026-10-26 — `main.ts` : fenêtre publique durcie (session `pos-public-screen` en mémoire, refus des permissions, sandbox, devTools coupés, pas de menu, navigation et ouverture refusées), garde `isMainWindowSender`, méthodes `publicScreen.open|update|close` servies par le principal avant le backend, fermeture avec la principale et au changement d'espace.
2026-10-26 — `SessionConsole.tsx` / `meetings.css` : « Projeter », « Écran noir », « Arrêter la projection », envoi d'état par ancre de minuteur, fermeture au démontage.
2026-10-26 — e2e `meetings-public-screen.spec.ts` : 2 passes vertes ; `meetings.spec.ts` et `scr-seance-compte-rendu.spec.ts` : 4 verts ; typecheck et `lint:boundaries` verts. Guide mis à jour.

## Demandes au coordinateur

- Les méthodes `publicScreen.*` passent par le canal d'appel existant (`pos:invoke`) et sont servies par le principal avant `backend.invoke` ; elles ne sont donc pas dans le contrat ni le catalogue de droits (aucun contrat backend, comme demandé). Si ORCH préfère un canal IPC dédié, il faudrait modifier `preload.ts` (hors fichiers attribués).
- `public.html` reprend la politique de contenu de `index.html` (y compris la source de développement, retirée au build) parce que le greffon `productionCsp` de `vite.config.mts` échoue sinon ; la durcir (`connect-src 'none'`) demanderait d'adapter ce greffon.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
