# SEC-OUVERTURE-PROGRAMMES — L'application n'ouvre jamais un programme comme s'il s'agissait d'un document

- **Branche** : `claude/sec-ouverture-programmes` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-27, UC-25, UC-42 ; sécurité (membre d'équipe hostile, documents qui voyagent entre postes)
- **État** : prévu le 2026-10-28 (vague 47, ORCH), issu des demandes 7 (a) et 9 de `A2-METHODES-DOCUMENT` (fusionné).
- **Estimation** [H] : 3 à 6 $ (arrête et écris l'état en tête de cette fiche à 9 $).

## Contexte (constaté par lecture ; **à confirmer par un essai rouge**, rien n'a été exécuté)

`shell.openPath` (`src/main/shell-handlers.ts`, vers les lignes 106-116) ouvre n'importe quel fichier de l'espace ouvert ou de son dossier des documents avec le programme par défaut du système : pour un `.exe`, un `.bat`, un `.lnk`, un `.js` (Windows Script Host), un `.hta`, un `.msi`, cela **lance un programme**. Un document est un fichier choisi par un utilisateur et, en équipe, **il voyage jusqu'aux autres postes** (documents entre postes, DOC-1 et DOC-2) : un membre hostile peut déposer un programme comme « document » ; un clic sur « Ouvrir » ou « Consulter » le lance sur un autre poste. Le chantier A2 (le geste « Ajouter un document… ») ne refuse un fichier programme que par une **garde d'écran** (`src/renderer/features/documents/add-document.ts`, `PROGRAM_EXTENSIONS`) : l'assistant « Importer des documents… », `documents.importVersion`, `documents.importFile` appelé sans la fenêtre et un document reçu d'un autre poste ne passent pas par elle. Seul un refus du service et de l'ouverture est une protection. Constats annexes d'A2 : `documents.importFile` ne reporte pas la note de conversion d'un ancien format (`conversionNote(c)`), contrairement à `importVersion` et `importTemplate` (`src/backend/modules/documents/index.ts` vers les lignes 204-219).

## Mission

Lis `CLAUDE.md`, `docs/chantiers/A2-METHODES-DOCUMENT.md` (Demandes 7 a et 9, Limites), `docs/chantiers/B1-VISIONNEUSE-DOCUMENTS.md` (la visionneuse n'ouvre jamais le fichier avec le système), puis le code : `src/main/shell-handlers.ts`, `src/backend/modules/documents/{index,service,conversions}.ts`, `src/renderer/features/documents/add-document.ts`, `src/core/documents/` (où placer une aide pure).

1. **Essais rouges d'abord** : (a) `shell.openPath` refuse (`FORBIDDEN`, phrase en français clair, **avant** tout appel au système, double d'essai de `shell.openPath` jamais appelé) un fichier dont l'extension est de la liste fermée des programmes et scripts, **sans tenir compte** de la casse, d'un point ou d'espaces finaux (Windows les retire : `rapport.exe.`, `rapport.exe `), d'un flux alterné (`rapport.exe:Zone.Identifier`), d'une double extension (`facture.pdf.exe`) ; un `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.odt`, `.png`, `.txt` passe comme avant ; (b) `documents.importFile` et `documents.importVersion` refusent (`VALIDATION`, « rien n'a été appliqué ») un fichier programme, **au service**, que l'appel vienne ou non de la fenêtre d'A2 ; (c) un document **déjà présent** dont l'extension est un programme (reçu avant ce correctif) ne s'ouvre pas non plus : le refus d'ouverture couvre ce cas sans migration ; (d) `documents.importFile` d'un ancien format (`.doc`, `.xls`, `.ppt`…) reporte la note de conversion sur la version 1 (**rouge attendu** : note nulle aujourd'hui, essai de constat `tests/integration/a2-ajout-document.test.ts` à inverser).
2. **Une seule liste** : une aide pure `src/core/documents/program-files.ts` (extension normalisée, liste fermée, phrase de refus) importée par `src/main/shell-handlers.ts`, par le module des documents et par `add-document.ts` (qui perd sa copie : l'essai d'A2 qui compare les listes est adapté). La liste de départ est celle d'A2 (`.exe .com .msi .scr .pif .cpl .dll .bat .cmd .ps1 .psm1 .vbs .vbe .js .jse .wsf .wsh .hta .lnk .reg .msc .jar .sh .command .app .desktop .appimage`) ; ajoute `.url`, `.msp`, `.gadget`, `.application`, `.appref-ms`, `.scf`, `.inf`, `.ws`, `.mjs` si ta lecture les justifie, et dis pourquoi dans le journal.
3. **Correction** au plus près : refus dans `shell.openPath` (phrase : « Ce fichier est un programme : l'application ne l'ouvre pas. Pour le consulter, retrouvez-le dans son dossier. » ; `shell.showItemInFolder` reste permis) et dans les deux imports du service (même phrase, sans le dernier conseil) ; note de conversion reportée par `importFile`. **Ne change pas** l'ouverture des fichiers ordinaires, ni la visionneuse, ni les pièces jointes de réunion (compte rendu : dis si elles passent par `shell.openPath` et donc sont aussi protégées).
4. **Cas non couverts** à dire : un fichier qui est un programme sans extension (détection par contenu : hors mission), les macros dans un `.docx` (formats actifs : déjà traités par le module des formats, hors mission), l'ouverture par une autre voie que `shell.openPath` (cherche `openExternal`, `openPath`, `spawn`, `execFile` dans `src/main` et `src/backend` et liste ce que tu trouves, sans le corriger si hors fiche).
5. **Limites** en clair : rien n'a été essayé sous Windows (comportement des points et espaces finaux et des flux alternés **déduit de la documentation du système, jamais exécuté** : le dire).

Preuve : essais rouges puis verts, sorties citées ; `npm run typecheck` des deux projets ; lint des frontières ; `documents*`, `doc-*`, `a2-*`, `main-shell`, `sec-*`, `access*`, `formats-*`, `imports*` verts ; e2e `documents*.spec.ts` et `a2-documents-premier-projet.spec.ts` en deux passes après `node scripts/build.mjs`. Une relecture adversariale de ton propre diff. **Aucune règle de sécurité n'est assouplie**, aucune variable de contournement dans le produit. **Statut visé : « intégré (Linux) »**.

**Hors mission** : détection par contenu, antivirus, refus de stocker un script (un script peut être un livrable légitime : on le garde, on ne l'ouvre pas), nouvelles fonctions.

## Fichiers attribués (seuls modifiables)

- `src/main/shell-handlers.ts` (uniquement `shell.openPath` ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/backend/modules/documents/index.ts`, `src/backend/modules/documents/service.ts` (uniquement le refus d'un fichier programme à l'import et la note de conversion de `documents.importFile` ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/core/documents/program-files.ts` (nouveau fichier seulement : la liste commune des programmes et son aide pure ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/documents/add-document.ts` (uniquement l'import de la liste commune ; passage accordé le 2026-10-28 par ORCH, P-6)
- `tests/unit/sec-ouverture-*.test.ts` et `tests/integration/sec-ouverture-*.test.ts` (nouveaux) ; `tests/integration/a2-ajout-document.test.ts` et `tests/unit-web/a2-ajout-document.test.ts` (uniquement la comparaison des listes et le constat de la note de conversion ; passage accordé le 2026-10-28 par ORCH, P-6)
- `docs/guide/08-documents-modeles.md` (une phrase dans la section « Ajouter un document » : un programme n'est ni ajouté ni ouvert ; passage accordé le 2026-10-28 par ORCH, P-6)
- `docs/chantiers/SEC-OUVERTURE-PROGRAMMES.md` (cette fiche)

## Journal

2026-10-28 — Fiche écrite par ORCH d'après les demandes 7 (a) et 9 de `A2-METHODES-DOCUMENT`.

2026-10-28 — Départ du SHA `b28bf359bf0cc11b7c897c4060ce9ad169977d5e`. Essais rouges écrits (`tests/unit|integration/sec-ouverture-programmes.test.ts`) : 21 en échec constatés (shell.openPath ×12, importFile ×7, importVersion, note de conversion). Aide pure `src/core/documents/program-files.ts` (liste d'A2 + `.url .msp .gadget .application .appref-ms .scf .inf .ws .mjs`, justifiés dans le fichier), refus dans `shell.openPath` (y compris la cible réelle d'un lien), `documents.importFile`/`importVersion` (gestionnaire et service), note de conversion reportée par `importFile`. Essais ciblés verts, typecheck des deux projets propre. Vérification (Linux, build refait après le dernier changement) : `vitest run documents doc- a2- main-shell sec- access formats- imports` = 2025 réussis, 7 échecs, tous dus au lecteur OneNote facultatif absent du conteneur (`documents-one`, `formats-pieces`, `formats-matrix`) ; les mêmes 7 échecs au SHA de départ `b28bf35` (réexécutés). e2e `a2-documents-premier-projet` + `documents*.spec.ts`, deux passes : 22 réussis et 1 échec identique aux deux passes (`documents-one.spec.ts`, même cause : lecteur OneNote absent ; non rejoué au SHA de départ). `npm run typecheck`, `lint:boundaries` : propres. Statut : intégré (Linux) pour tout sauf le parcours ONE, non exécutable ici.

## Demandes au coordinateur

(vide)

## Limites

- Rien essayé sous Windows : points/espaces finaux et flux alternés déduits de la documentation du système, jamais exécutés.
- Non couverts : programme sans extension (détection par contenu), macros d'un `.docx` (module des formats), `documents.importTemplate`/`importTemplateVersion` (hors des deux imports de la fiche : un modèle `.exe` reste stockable, mais `shell.openPath` refuse de l'ouvrir).
- Autres voies d'ouverture trouvées (`openExternal` : aucune dans `src/main` ; `spawn` : convertisseur, moteur de transcription, outils ACL, point-admin) : aucune n'ouvre un document, non modifiées. Pièces jointes de réunion, partages, modèles, dossier de récupération passent par `shell.openPath` côté fenêtre : elles sont donc aussi protégées.
- `lint:overlaps` signale des ATTRIBUTION_DOUBLE entre cette fiche et R/S/FORMATS : ligne de registre posée par ORCH, non modifiée ici.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
