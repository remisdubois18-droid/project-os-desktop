# AUD-6 — Audit avant diffusion : documents et formats (D-216, D-217)

- **Branche** : `claude/aud-6-documents-formats` (depuis la tête `094a86e4`, FIN-D intégré).
- **Statut** : audit clos sur ce passage ; 3 défauts corrigés, aucune Demande de correctif, 2 observations (ci-dessous).
- **UC** : UC-23 à UC-28 (documents, modèles, génération, divergence), formats (page « Formats », exports).
- **Décisions** : D-216 (méthode d’audit), D-217 (lot prévu) ; CTRL-5 (un responsable par fonction).

## Périmètre (fichiers corrigeables)

`src/backend/modules/documents/**`, `src/core/documents/**`, `src/renderer/features/documents/**`, `src/core/formats/**`, `src/core/presentations/**`, `src/core/spreadsheets/**`, essais neufs `tests/**/aud-6-*` et essais existants du domaine (rendus exacts, jamais affaiblis).

Hors périmètre : `formats-matrix` (preuve ODB, décision ouverte au propriétaire), `src/core/contracts/**`, migrations, grille des droits, SD, CF, méthodes fournies figées, fichiers d’AUD-1 à AUD-5, AUD-7, AUD-8 (garde `.mpp` de l’assistant d’import : AUD-4). Tout défaut hors périmètre est une Demande.

## Parcours à éprouver

Ajouter un document (fichier, lien, modèle) ; modèles (emplacements, champs, contrôles, exemple, bibliothèque, partage) ; génération depuis un modèle ; ouverture avec un éditeur ; versions et recherche ; divergence après modification hors application (ODT, DOCX, XLSX, ODS, présentations) ; relecture du contenu actif ; aperçu ; exports (PDF, Office, XML de projet, vue, tableau) ; page « Formats ».

## Angles (D-216)

1. Lecture du code et des cas limites : valeur vide, très longue, accents, doublons, suppression puis annulation, projet clos ou archivé, compte en lecture, coffre verrouillé, espace rouvert, relance.
2. Essais existants : trous (essai qui passerait si la fonction était cassée : prouvé par mutation).
3. Parcours à l’écran en e2e (Electron réel).
4. Mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus à l’écran mais pas au serveur, données perdues.

Arrêt : deux passes de suite sans rien de neuf.

## Limites déclarées

Rien n’est vu par une personne ni sous Windows. Conteneur : `formats-matrix` (ODB), `documents-one`, `formats-pieces`, `one-wasm-*` échouent faute d’outils (pas des défauts). Instables connus : `f1b-signature-fichier`, `t6-inserer-colonne`.

## Journal

- 2026-11-13 — étape 0 : fiche écrite ; `npm ci` fait (sans scripts).
- **D1** — pluriel entre parenthèses à l’écran Documents (« écart(s) », « valeur(s) », « tâche(s), ressource(s) », « ligne(s) », « page(s) OneNote »), contraire à la règle R10 (`plural`). Essai : `tests/unit-web/aud-6-pluriel-parentheses.test.ts` (rouge constaté sur 7 lignes, puis vert) ; correctif dans `DocumentView.tsx`, `ExportProjectXmlAction.tsx`, `ExportViewAction.tsx`, `PreviewFileAction.tsx` ; attentes e2e mises au nouveau rendu exact (`tl3b`, `tl3c`, `documents-export-vues`, `documents-pieces`) ; mutation : `ExportViewAction.tsx` rétabli → rouge. Commit « AUD-6 : pluriel entre parenthèses à l’écran Documents… ».
- **D2** — mêmes pluriels dans les messages du module (publication « problème(s) de correspondance », historique « valeur(s) absente(s) », « emplacement(s) », remarques « image(s) », RTF, note OneNote). Essai : `tests/unit/aud-6-pluriel-messages.test.ts` + attentes exactes de `documents.test.ts` et `formats-odf.test.ts` (rouge constaté, puis vert) ; mutation : `package.ts` rétabli → rouge. Reste hors domaine : `src/core/extensions/plan.ts:252` (« emplacement(s) ») → Demande 1.
- **D3** — écart inventé juste après la génération : une valeur de référence portant un caractère interdit en XML (ex. U+0001) est retirée à l’écriture du document mais gardée côté référence ; la comparaison montrait « document modifié ». Essai : `tests/integration/aud-6-generation.test.ts` (rouge constaté) ; correctif : `normalizeForCompare` (`src/core/documents/sources.ts`) applique `xmlLineText` ; mutation : correctif retiré → rouge. Commit « AUD-6 : écart inventé… ».
- Cas limites sondés sans défaut (essais gardés : `aud-6-limites`, `aud-6-generation`) : titre vide ou blanc, doublon, projet archivé (ajout, version, archivage refusés ; ouverture en lecture seule), recherche avec `%` et `_`, génération sur projet clos refusée, copie de travail remplacée par un non-zip (version créée, écart « non relu » dit), copie supprimée.
- Passes de recherche : deux passes de suite (mots à l’écran : aucune apostrophe droite, aucun anglais ni « Phase » ni « dérogation » restant ; erreurs muettes ; gardes serveur de report et d’export) sans rien de neuf après D3.

## Résultats de fin

- `npm run typecheck` : 0.
- `npx vitest run` : 6 fichiers en échec, 19 tests (15 418 réussis, 147 ignorés), tous connus du conteneur : `documents-one`, `formats-pieces` (2 fichiers), `formats-matrix` (preuve ODB), `one-wasm-component`, `one-wasm-parity`. Aucun autre.
- `node scripts/run-e2e.mjs` complet : 575 réussis, 9 ignorés, 2 échecs : `documents-one` (outil absent) et `f1b-signature-fichier` (instable connu, focus).
- Non exécuté : `lint:boundaries`, `lint:overlaps`.
- Rien n’est vu par une personne ni sous Windows (Word, PowerPoint, Excel, OneNote, Access non exercés).

## Demandes

1. **Hors domaine (AUD-5 plateforme/extensions)** : `src/core/extensions/plan.ts:252` écrit « emplacement(s) » dans un message à l’écran ; correctif proposé : `plural(f.inspection.slots, 'emplacement', 'emplacements')`. **Sort (2026-11-13) : traitée par AUD-5 (`plan.ts:252` emploie `plural`).**
2. **Observation, non corrigée** : `AssociationFields.tsx:56` appelle `methods.get` sans `.catch` : un échec laisserait la liste des types vide sans message. Non reproduit (la méthode vient de la liste du même écran) ; pas de correctif sans écran d’erreur neuf.
