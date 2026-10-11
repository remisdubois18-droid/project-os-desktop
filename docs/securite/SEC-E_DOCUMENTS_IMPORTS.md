# SEC-E — Documents, imports, exports, parseurs, chemins

> Rapport de l'auditeur SEC-E — lecture seule. Surface : fichiers utilisateur de bout en bout. Le chantier L est propriétaire.

## Constats

| Id | Titre | Sévérité | Type | Emplacement | Propriétaire |
|---|---|---|---|---|---|
| SEC-E-1 | `shell.showItemInFolder` accepte un chemin arbitraire hors de l'espace (incohérent avec `openPath` confiné) — révèle l'existence de fichiers locaux ; usage légitime : PDF d'aperçu en `%TEMP%` | faible | contrôle d'accès / divulgation | `main/shell-handlers.ts:95-98` vs 85-94 ; `ExportPdfAction.tsx:26` | L |
| SEC-E-2 | Parties XML compagnons XLSX (`sharedStrings`, `workbook`, `dateStyles`) analysées **sans budget d'éléments** — jusqu'à 64 Mio décompressés → plusieurs Gio d'arbre → OOM ; seule `readSheet` applique IMP-6 (l'adaptateur documents l'applique, pas le chemin import/connecteur) | moyenne | DoS mémoire/CPU | `core/imports/xlsx.ts:58-76,98-105,125-137,437-468` | L |
| SEC-E-3 | Cardinalité du manifeste `.posbackup` non bornée (`entries` sans `.max()`) — création massive de fichiers vides à la restauration | faible | DoS restauration | `core/backup/format.ts:73`, `backup/archive.ts:439-458` | L |
| SEC-E-4 | Copies de partage d'enregistrements écrites hors des garde-fous du magasin (pas d'lstat/parents/mode) | info | durcissement | `recordings/shares.ts:1049-1077` | COORD |
| SEC-E-5 | Anonymisation : noms en texte libre seul restent en clair (limite documentée — envisager avertissement/revue des noms) | info | confidentialité (limite) | `backup/anonymize.ts:20-28` | COORD |
| SEC-E-6 | Exports/sauvegardes non chiffrés — vérifié : **aucun secret n'y transite** (coffre hors espace, jetons en empreintes seulement) ; documenter « fichier non chiffré, à protéger » ; option : chiffrement facultatif | info | **corrigé** (CH-85 : POSENC obligatoire — `.posbackup` manuelles, exports JSON/CSV, sauvegardes automatiques par clé du coffre ; hérité en clair toujours lisible) | `backup/crypto.ts`, `backup/archive.ts`, `backup/index.ts`, `app/secrets.ts`, `schema/tables.ts` | CH-85 |

## Vérifié sûr (pas de constat)

- XXE : `parseXml` refuse DOCTYPE par défaut ; `externalDoctype` n'accepte qu'une déclaration jamais résolue ; entités prédéfinies+numériques seulement. Tests existants.
- Chemins d'archive : `isSafeArchivePath` (absolus, `..`, `\`, contrôle, noms Windows, espaces/points finaux) ; `portableFileName`/`avoidReservedName`.
- ZIP : CRC, tailles déclarées contrôlées avant inflation, `maxOutputLength`, pas de ZIP64/chiffrement ; bombe : cumul ≤200 Mio documents, ≤256 Mio connecteurs, extensions 20 Mio/200 entrées/50 Mio.
- Magasin : `materialize` complet (staging, lstat, hachage, atomique sans écrasement) ; attachments ≤100 Mio `safeFileName`.
- CSV : `toCsv` neutralise `=+-@` ; `CsvVerbatim` ne préserve que les cellules inchangées.
- Génération : tous les moteurs échappent (wordml/ODF/RTF/XLSX) ; budgets de rendu 50 M car./4 M nœuds.
- Impression : fenêtre cachée, JS désactivé, CSP stricte, réseau coupé.
- LibreOffice : args sans shell, `.cmd`/`.bat` via `PROJECT_OS_CONVERTER` explicite seulement, profil jetable anti-macros, timeout, magic bytes PDF.
- Extensions `.posext` : bornes, contributions déclarées SHA-256, extraction mkdtemp noms portables.
- Aucun `openExternal` ; `openPath` confiné avec résolution de liens.
- MIME/EML : profondeur ≤16, ≤1000 parties ; MSG via CFB borné.
- Conteneurs validés par structure réelle (OOXML parties, mimetype ODF, RTF `{\rtf`, manifeste backup/ext, CFB MSG) — jamais l'extension seule.

## Synthèse

Durcissement globalement très solide. Trois écarts concrets : SEC-E-2 (moyenne — OOM via parties compagnons XLSX), SEC-E-1 et SEC-E-3 (faibles). Correctifs localisés, aucune décision d'architecture requise. Tests manquants à écrire pour chaque constat.
