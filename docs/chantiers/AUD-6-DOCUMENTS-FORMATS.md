# AUD-6 — Audit avant diffusion : documents et formats (D-216, D-217)

- **Branche** : `claude/aud-6-documents-formats` (depuis la tête `094a86e4`, FIN-D intégré).
- **Statut** : étape 0 faite ; audit en cours (journal ci-dessous).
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

## Demandes

(aucune pour l’instant)
