# P4D — Dossier partagé de l'entreprise : ouverture d'un espace déjà présent sur le poste (accueil)

- **Branche** : `claude/p4d-dossier-accueil` (depuis `claude/scr-integration`)
- **UC** : UC-02, UC-27
- **État** : points 1 à 4 livrés et poussés le 2026-10-26 (P4D) ; lancé par ORCH (vague 18)
- **Source** : décision D-33 du propriétaire (2026-10-26) ; point 3 de `docs/chantiers/P4C-dossier-poste-neuf.md` (« Demandes au coordinateur », établi par P4C dans le code)
- **Estimation** [H] : 3-4 h d'agent.

## Mission

P4C a levé l'impasse du poste neuf à la jonction d'équipe et à la restauration. Reste **l'accueil** (D-33 : « à l'accueil et à la jonction d'équipe ») : un espace déjà présent sur ce poste (dossier ouvert depuis l'écran d'accueil, `src/renderer/shell/Welcome.tsx`, `workspace.open`) dont les documents sont dans un dossier partagé non réglé pour ce poste. Établi par P4C : sans réglage, `src/backend/workspace/manager.ts` (l. 264-268) exige les fichiers de documents dans l'espace et échoue en `WORKSPACE_INVALID` avec `details.integrity = 'missing_file'`, chemin sous `files/documents/`. À faire :

1. **Contrat** : paramètre facultatif `documentsFolderPath` à `workspace.open` (`src/core/contracts/api/core.ts` ; nom se terminant par `Path` : chemin local du poste, jamais capturé ni répliqué ; ajout facultatif seulement, aucun appelant existant ne change) et sa transmission par le gestionnaire (`src/backend/modules/core/handlers.ts`, `openWorkspace` du backend).
2. **Règle de sûreté (garde-fou)** : le signal « fichier de document absent » ne distingue pas « dossier partagé non réglé » de « fichiers perdus ». Donc, quand `documentsFolderPath` est fourni, le service **vérifie que le dossier proposé contient réellement au moins l'un des fichiers de documents manquants** (le chemin relatif sous `files/documents/` relevé dans `details`), en plus du contrôle commun (`checkNewStationFolder`, `src/backend/workspace/station-folder.ts`, livré par P4C) ; sinon refus en français clair (« Ce dossier ne contient pas les documents de cet espace… ») et **rien n'est écrit**. Le réglage (`storeStationFolder`, clé = identifiant d'espace lu dans le manifeste) n'est écrit qu'après ces contrôles et avant l'ouverture ; si l'ouverture échoue ensuite, le réglage écrit est retiré (ou n'est écrit qu'après réussite : choisis la voie la plus sûre et dis-la).
3. **Écran** (`src/renderer/shell/Welcome.tsx`) : quand l'ouverture échoue avec `missing_file` sous `files/documents/`, au lieu du message d'impasse, afficher une invite « Les documents de cet espace sont-ils dans un dossier partagé de l'entreprise ? » avec champ et « Parcourir… » (`shell.chooseDirectory`), sur le modèle de `src/renderer/features/backup/RestoreBackupDialog.tsx` (P4C), et rouvrir avec `documentsFolderPath`. Le message d'origine reste accessible (fichiers réellement perdus : l'invite ne masque rien).
4. **Essais** : intégration (ouverture refusée sans réglage ; ouverture réussie avec un dossier contenant les fichiers ; refus d'un dossier qui ne contient pas les fichiers, sans réglage écrit ; refus d'un dossier inaccessible) rouge d'abord puis vert ; un e2e du parcours (accueil → ouvrir un espace dont les documents sont dans un dossier partagé non réglé → invite → dossier choisi → espace ouvert) sur le modèle de `tests/e2e/documents-dossier-poste-neuf.spec.ts` ; ce qui n'est pas automatisable est dit. Mets à jour la limite O1 du guide 08 et le journal de `docs/CONTRACTS.md`.

**Hors mission** : O2 (restauration en copie) et O3 (réalignement avec dossier réglé) restent ouverts ; aucun changement de la règle d'écriture du dossier partagé.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/core.ts` (uniquement le paramètre facultatif `documentsFolderPath` de `workspace.open` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/core/handlers.ts` (uniquement le gestionnaire `workspace.open` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/app/backend-app.ts` (uniquement `openWorkspace`, paramètre facultatif transmis ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/workspace/manager.ts` (uniquement ce qui expose le chemin relatif du fichier manquant et l'ordre contrôle → réglage → ouverture ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/workspace/station-folder.ts` (uniquement une aide de contrôle « le dossier contient le fichier manquant » ; P4C clos ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/shell/Welcome.tsx` (uniquement l'invite du dossier des documents ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/integration/documents-dossier-accueil.test.ts` (uniquement ce fichier nouveau, pour le dossier des documents à l'accueil ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/e2e/documents-dossier-accueil.spec.ts` (uniquement ce fichier nouveau, pour le dossier des documents à l'accueil ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/08-documents-modeles.md` (uniquement la limite O1 ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/P4D-dossier-accueil.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A). Décision D-33 ; point 3 laissé par P4C. Base `claude/scr-integration` après fusion de P4C.

2026-10-26 — P4D, lecture : fiche, D-33, fiche et code de P4C. Dépendances installées (`npm ci`) et binaire Electron récupéré (`node_modules/electron/install.js`) : rien de versionné.
2026-10-26 — P4D, essai d'intégration écrit d'abord (`tests/integration/documents-dossier-accueil.test.ts`, 5 essais) : **rouge 4/5** (« Paramètres invalides » : paramètre absent du contrat ; le 5e, l'impasse sans dossier, est vert et la constate).
2026-10-26 — P4D, contrat et backend : `documentsFolderPath` facultatif à `workspace.open` (`core.ts`, `handlers.ts`, `openWorkspace`). `manager.ts` : si des documents manquent et qu'aucun dossier n'est réglé, le dossier proposé est contrôlé (`checkNewStationFolder` + `folderHoldsDocument`, nouvelle aide de `station-folder.ts` : le fichier relevé dans `details.path` doit y exister, fichier ordinaire sans lien) puis seulement utilisé pour l'ouverture. **Voie choisie : le réglage n'est écrit qu'après l'ouverture réussie** (`storeDocumentsFolder`, appelé après `startSession` ; s'il échoue, la session est refermée) : aucun réglage à retirer si l'ouverture échoue. Même essai : **vert 5/5**.
2026-10-26 — P4D, écran `Welcome.tsx` : l'erreur `missing_file` sous `files/documents/` ouvre l'invite (champ, « Parcourir… », « Ouvrir l'espace avec ce dossier », « Non, ne pas ouvrir ») au lieu du bandeau ; le message d'origine reste dans un bloc dépliable. Les autres erreurs d'ouverture sont inchangées.
2026-10-26 — P4D, e2e `tests/e2e/documents-dossier-accueil.spec.ts` : `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` : **1/1 vert, deux passes** (une première passe rouge sur mon propre sélecteur d'alerte, corrigé dans l'essai).
2026-10-26 — P4D, vérifications : `npm run typecheck`, `lint:boundaries`, `lint:overlaps` conformes ; essais ciblés verts (`tests/integration/workspace*`, `documents-dossier-*`, `backup-dossier-documents`, `capture-declarations`, `recovery-fields-ecrans`, `migrations-frozen`, `access*` : 19 fichiers, 228 essais verts, 6 ignorés). Import de `manager.ts` et de `backend-app.ts` placés en dernier. Guide 08 (O1) et journal de `CONTRACTS.md` à jour. Relecture adversariale du diff faite.

## Demandes au coordinateur

- Ligne de registre CTRL-5 à inscrire (fichier non attribué) : `UC02.dossier-accueil` (UC-02, UC-27) — `workspace.open` + `documentsFolderPath` ; `src/backend/workspace/{manager,station-folder}.ts`, `src/renderer/shell/Welcome.tsx`, `tests/integration/documents-dossier-accueil.test.ts`, `tests/e2e/documents-dossier-accueil.spec.ts`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés (`tests/integration/workspace*.test.ts`, `documents-dossier-*.test.ts`, `backup-dossier-documents`, `tests/unit/capture-declarations.test.ts`, `recovery-fields-inventory`, `migrations-frozen`, `tests/unit/access*.test.ts`). Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Attention : si tu ajoutes un import en tête d'un fichier de module, vérifie `tests/unit/migrations-frozen.test.ts` (incident de P4C : le décalage des imports change les empreintes) ; place tes imports en dernier.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
