# SCR-E5b — Dérivation du PDF d'une pièce jointe de réunion (`meetings.slideDeck`)

- **Branche** : `claude/scr-e5b-derivation-diapositives` (depuis `claude/scr-integration` (tête `f752b543` ou plus récente))
- **UC** : UC-30, UC-25
- **État** : lancé le 2026-10-26 par ORCH (vague 19)
- **Source** : décision D-42 ; `docs/revue/cadrages/REVUE_SEANCE-ECRAN2.md` (constats 6 et 8, session E5b)
- **Estimation** [H] : 3 à 5 $.

## Mission

Ajoute la méthode `meetings.slideDeck` : pour une pièce jointe `.pptx`/`.ppt`/`.odp` d'une réunion, elle rend le chemin d'un **PDF dérivé** (dossier temporaire du poste, jamais l'espace, jamais une pièce jointe, jamais synchronisé) produit par le **convertisseur facultatif** existant (`convertFile`, famille présentation, `src/backend/modules/documents/conversions.ts` et `converter.ts`) ; sans convertisseur : erreur `UNSUPPORTED` au message clair en français (« Ce poste n'a pas le convertisseur facultatif… ; ouvrez le fichier PowerPoint joint »). Une pièce jointe de réunion n'est **pas** un document (`Attachment.relativePath`/`absolutePath`, `src/core/contracts/api/meetings.ts:128-139`) : `documents.previewPdf` ne convient pas. **Avant de coder** : applique `docs/chantiers/controle/PROCEDURE.md` ; `meetings` n'a pas le droit d'importer `documents` : choisis et **justifie dans la fiche** un **port injecté** (précédent : `printer` → `ModuleContext.print`, `main.ts`) ou une **exception nominative** de `scripts/check-boundaries.mjs` (`MODULE_IMPORT_EXCEPTIONS`) ; préfère le port. Le droit de la méthode est **le même que pour lire la pièce jointe** (un lecteur ou un invité ne peut dériver que ce qu'il peut déjà ouvrir) : une ligne dans `src/core/access/catalog.ts` (la file d'attente de ce fichier existe : ajout d'une ligne, groupe réunions) et le chemin d'accès (`src/backend/modules/access/reach.ts`) ; essais « chaque méthode a un droit ». **Vérifie aussi** si les notes de l'orateur peuvent être rendues PAR NUMÉRO de diapositive depuis `pptx.ts` (le PDF n'en contient pas) ; si non, dis-le dans la fiche, ne l'invente pas. Ne modifie ni `converter.ts` ni les règles de conversion existantes.

**Preuve exigée** : essai d'intégration avec le `.pptx` d'essai de `tests/fixtures/formats/presentation/` et LibreOffice réel (PDF de 2 pages, comme l'essai de la contre-revue : 3,3 s à froid) ; essai avec convertisseur absent (message clair) ; essais de droits (lecteur, invité, compte sans accès) ; `typecheck`, `lint:boundaries`, essais ciblés (`tests/integration/meetings*.test.ts`, `tests/unit/access*.test.ts`, `capture-declarations`, `recovery-fields-inventory`, `migrations-frozen`). Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/meetings.ts` (uniquement l'ajout de `meetings.slideDeck` ; ajout seulement ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/meetings/index.ts` (uniquement le gestionnaire `meetings.slideDeck` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/documents/conversions.ts` (uniquement l'exposition du port de conversion ; ajout seulement ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement la ligne `meetings.slideDeck` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/access/reach.ts` (uniquement la ligne `meetings.slideDeck` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `scripts/check-boundaries.mjs` (uniquement si l'exception nominative est préférée au port, avec justification ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/main/main.ts` (uniquement le câblage du port si l'option du port est retenue ; une ligne ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/integration/meetings-slide-deck.test.ts` (uniquement ce fichier nouveau)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/integration/acces-canaux-reunion.test.ts` (uniquement la ligne d'inventaire `meetings.slideDeck` ; ratifié et appliqué par ORCH à l'intégration le 2026-10-26)
- `docs/chantiers/SCR-E5b-derivation-diapositives.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). D-42. Parallèle à E4 (écran public : édite aussi `main.ts`, autre endroit) et E5a (pdf.js). Si `main.ts` est nécessaire, une ligne en fin de câblage, pour limiter le conflit d'ajout.
2026-10-26 — SCR-E5b : branche à jour sur `claude/scr-integration` (tête 9f4aadd), fiche lue, code lu. Procédure moment A : le registre ne porte aucune autre ligne « dérivation PDF d'une pièce jointe de réunion » (à vérifier par `check-overlaps` avant de pousser).
2026-10-26 — SCR-E5b : **choix de l'exception nominative, pas du port.** Le port `print` demande `ModuleContext` (`src/backend/modules/types.ts`), `src/backend/app/backend-app.ts` (`scopedPrintPort`) et un module de porte (`print-gate.ts`) : trois fichiers **hors des fichiers attribués** de cette fiche (seuls `conversions.ts` et `main.ts` le sont, et `main.ts` ne sert qu'à passer une option à `BackendApp`). Sans ces fichiers un port ne se câble pas. L'exception reste étroite : `scripts/check-boundaries.mjs` (`MODULE_IMPORT_EXCEPTIONS`) autorise `meetings/index.ts` à importer **par noms** (`PreviewStore`, `deriveSlideDeckPdf`) depuis `documents/conversions.ts` ; rien d'autre. Le dossier privé des aperçus réutilise `PreviewStore` (0700, 0600, vidé à la fermeture de la session). Si le coordinateur préfère le port, voir « Demandes au coordinateur ».
2026-10-26 — SCR-E5b : essai rouge `tests/integration/meetings-slide-deck.test.ts` (5 essais, méthode inconnue) puis code : contrat (`meetings.slideDeck`, paramètre `id` = pièce jointe, pour que `resolveMeetingsAccessTarget` l'atteigne sans toucher `access.ts`), `deriveSlideDeckPdf` dans `conversions.ts`, gestionnaire dans `meetings/index.ts`, ligne de catalogue (lecture, `entity()`), note dans `reach.ts` (hors liste invité), exception nominative. Vert : 5/5, LibreOffice réel (PDF de 2 pages).
2026-10-26 — SCR-E5b : **notes de l'orateur par numéro de diapositive : non fourni par `pptx.ts`.** Il traite `notesSlideN.xml` comme des parties indépendantes classées par le numéro du *fichier* de notes, sans suivre la relation `slideN.xml.rels` → `notesSlide` ; l'aperçu (`preview`) ne rend que les paragraphes des diapositives. Le numéro d'un fichier de notes n'est pas garanti égal à celui de la diapositive. Rien inventé ; il faudrait un lecteur des relations (nouveau code, hors fichiers attribués). Dans `note.pptx` : seule la diapositive 1 a des notes (`notesSlide1`).
2026-10-26 — SCR-E5b : vérifications : `npm run typecheck` ok, `lint:boundaries` ok, essais ciblés (réunions, accès, capture-declarations, recovery-fields-inventory, migrations-frozen) verts ; **1 essai en échec hors fichiers attribués** : `acces-canaux-reunion.test.ts` G1 (inventaire fermé) exige une ligne `'meetings.slideDeck': 'other'` — voir demandes.

## Demandes au coordinateur

- **Ligne d'inventaire** : `tests/integration/acces-canaux-reunion.test.ts` (`CHANNELS`, ~l.907) : ajouter `'meetings.slideDeck': 'other',` (la réponse ne rend ni réunion ni participant : seulement un chemin temporaire). Sans cette ligne, G1 échoue. Fichier non attribué à cette fiche.
- **Port plutôt qu'exception (facultatif)** : si le coordinateur veut le port `print`-like, il faut attribuer `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts` et un fichier de porte (comme `print-gate.ts`). L'exception nominative actuelle serait alors retirée.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
