# CORR-V11C-DOCS — Documents et restauration : actions PDF d'un OneNote, alerte du dossier à la restauration, messages

- **Branche** : `claude/corr-v11c-docs` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-03, UC-23, UC-25
- **État** : lancé le 2026-10-27 par ORCH (vague 34, correction des défauts de la revue d'écrans V11c et de la passe qualité V11q)
- **Estimation** [H] : 2 à 4 $

## Mission

La revue V11c (OneNote, dossier partagé) a relevé :

1. **(majeur)** Pour une version `.one`, « Aperçu fidèle (PDF) » et « Exporter en PDF… » sont proposés actifs. « Aperçu fidèle » échoue ensuite avec « le format de « v1-N-1 Carnet fictif.one » n'est pas pris en charge par la conversion en PDF » (identifiant interne `v1-N-1` visible). Pour un format que la conversion ne prend pas en charge, désactiver ou masquer l'action avec une explication courte, et ne jamais montrer l'identifiant interne de version dans un message. Capture : `uc25-06-apercu-fidele-pdf`. Vérifie aussi « Exporter en PDF… » (la revue n'a pas pu conclure : une boîte native d'enregistrement bloquait le pilote) en lisant le code de `ExportPdfAction.tsx` : même condition d'activation que l'aperçu ?
2. **(majeur, à confirmer)** Restauration sur poste neuf avec un dossier des documents introuvable : l'alerte (« injoignable… Rien n'a été créé ») est **sous la ligne de flottaison** de la fenêtre modale à 1280×800 ; la capture montre le bouton « Restaurer » actif et aucun message. Rendre l'alerte visible sans défilement (la placer près du champ ou faire défiler jusqu'à elle, et lui donner le focus ou `role="alert"`). Capture : `uc03-03-dossier-introuvable`. Reproduis d'abord avec `pilote-40-dossier` pour confirmer.
3. (mineur) Le refus d'un mauvais dossier cite un identifiant technique (« 01a17c25-…/versions/v1-N-1 Note.docx ») ; l'alerte est en haut de la page, loin du champ ; le « Message d'origine » rouge reste affiché dessous. Capture : `uc02-06-refus-mauvais-dossier`.
4. (mineur) « Ouvrir pour modifier » est actif sur un document `.one` importé en texte seul : dire ce qu'il fait (lis `DocumentView.tsx`) ; si aucun éditeur n'est possible, le désactiver avec une explication. Colonne « Origine » : « F1 » / « fidélité F1 » est du jargon interne, à reformuler dans le texte d'origine produit par `one.ts` (uniquement la phrase affichée). Titre « Dossier des documents » coupé en deux lignes dans une colonne étroite (capture `uc02-01-rubrique-dossier-non-regle`).

**Première étape** : `git grep` les textes cités ; essais d'écran écrits d'abord (nouveaux fichiers `tests/unit-web/onenote-actions-pdf.test.ts` et `tests/unit-web/restauration-alerte-dossier.test.ts`, noms choisis pour ne pas recouper `documents*.test.ts`), constatés rouges puis verts. `pilote-40-dossier` et `pilote-50-onenote` relancés, captures relues.

**Hors mission** : le lecteur OneNote lui-même, la conversion LibreOffice, le contrat `documents`, `src/core/formats/**`, la synchronisation du dossier partagé, tout autre écran.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/documents/ExportPdfAction.tsx` (uniquement l'activation et les textes des actions PDF selon le format de la version ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/documents/DocumentView.tsx` (uniquement « Ouvrir pour modifier » pour une version sans éditeur possible et la colonne « Origine »)
- `src/renderer/features/documents/FolderSettings.tsx` (uniquement le message et la place de l'alerte de dossier refusé ou introuvable)
- `src/renderer/features/backup/RestoreBackupDialog.tsx` (uniquement la visibilité de l'alerte du dossier à la restauration)
- `src/backend/modules/documents/conversions.ts` (uniquement le texte du refus « n'est pas pris en charge par la conversion en PDF » : ne plus nommer l'identifiant interne)
- `src/backend/modules/documents/one.ts` (uniquement la phrase d'origine affichée « Lecture OneNote F1… »)
- `tests/unit-web/onenote-actions-pdf.test.ts`, `tests/unit-web/restauration-alerte-dossier.test.ts` (nouveaux)
- `docs/chantiers/CORR-V11C-DOCS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/VERIFICATION_V11C_2026-10-27.md` et `VERIFICATION_V11Q1_2026-10-27.md`.

## Demandes au coordinateur

- **Pilote `pilote-50-onenote.ts`** (hors attribution) : l'étape « document, aperçu, pertes, recherche » clique « Aperçu fidèle (PDF) » sur le `.one` ; le bouton est désormais désactivé (voulu), l'étape échoue en délai : retirer ce clic du script, ou le remplacer par la constatation « bouton désactivé + explication ». La capture `uc25-06-apercu-fidele-pdf` n'est donc plus produite.
- **Défaut 18, mauvais dossier** (hors attribution) : le message « fichier attendu : 01a17c30-…/versions/v1-N-1 Note.docx » est écrit dans `src/backend/workspace/manager.ts:378` ; l'alerte est placée par la page d'accueil (invite du dossier), pas par `FolderSettings.tsx`. À reprendre avec le propriétaire de ces fichiers (nommer le document par son titre, placer l'alerte près du champ, replier « Message d'origine »).
- **Colonne « Origine » étroite** (`documents.css`, hors attribution) : le texte passe encore à un mot par ligne (capture relue) ; élargir la colonne ou passer la note sous la version.

- 2026-10-27 — Défaut 16 reproduit (`pilote-40-dossier`, `uc03-03` : « Restaurer » actif, aucune alerte visible). Essais écrits, rouges (7 échecs sur 8), puis verts (8/8).
- 2026-10-27 — Corrigé : actions PDF désactivées avec explication pour un format non convertible (dont `.one`, `ExportPdfAction.tsx` : « Exporter en PDF… » avait la même condition que l'aperçu, donc le même défaut) ; refus du service sans nom interne (`conversions.ts`, `unsupportedPdfFormat`) ; alerte de restauration juste sous le champ du dossier, qui défile jusqu'à elle (`RestoreBackupDialog.tsx`, `DocumentsFolderField`) ; titre « Dossier des documents » sur une ligne (`FolderSettings.tsx`) ; origine « Texte des pages OneNote lu : N page(s)… » (`one.ts`) ; « Ouvrir pour modifier » d'un `.one` : info-bulle qui dit ce qu'il fait (il ouvre la copie de travail dans l'application du poste ; non désactivé : un éditeur du poste peut exister).
- 2026-10-27 — Vérifié : pilotes 40 et 50 relancés, captures `uc03-03`, `uc25-01`, `uc02-01` relues (alerte visible dans la fenêtre, boutons PDF grisés avec phrase, titre sur une ligne) ; e2e `documents-dossier-poste-neuf`, `documents-dossier-accueil`, `documents-one` verts deux fois. Captures non committées.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
