# Exports Office du corpus fictif

Créés le 2026-10-12 par `documents.exportOfficeFile`, LibreOfficeDev 26.8.0.0.alpha0 sous Linux.
Sources déjà présentes dans ce dépôt : `texte/note.docx`, `tableur/note.xlsx`, `presentation/note.pptx`,
`pieces/organisation.odg` (contenus fictifs produits par les générateurs du corpus).
Aucun fichier Office tiers supplémentaire n’est repris. Les binaires sont des sorties du convertisseur,
pas du code de LibreOffice. Ils restent dans les tests, hors de l’installateur.

Chaque résultat a été rouvert par LibreOffice vers DOCX, XLSX, PPTX ou ODG puis relu par le lecteur de Project OS :
`{{objectif}}` ou `Direction` retrouvé. ODG est une copie exacte du dessin source, sans conversion.
Cette preuve ne certifie ni toute la mise en page ni une ouverture dans Microsoft Office ou sur Windows.
Les fichiers servent aussi de résultats enregistrés pour le convertisseur simulé : ces tests de chaîne ne sont
jamais présentés comme une nouvelle exécution du vrai convertisseur.

Régénération volontaire (LibreOffice requis ; métadonnées du convertisseur variables) :
`UPDATE_OFFICE_EXPORT_CORPUS=1 npx vitest run tests/integration/formats-office-export.test.ts -t 'dix extensions'`.
Recalculer ensuite les empreintes et relire les résultats.

| Fichier | Octets | SHA-256 |
|---|---:|---|
| `source.doc` | 10752 | `b558fe8605c7804b5ab9527c73a2f4623f82d3cb000daf2e3da50f23b8cf0536` |
| `source.dot` | 10752 | `08a8046699292c5b2dc4c35511966e7c7fb8a0dd76defc0d2e3ac26a5415265a` |
| `source.fodg` | 30681 | `85fe3a9fd54e976eb6726ff993394eebfb4130578afbdf1db5c510178a92e06d` |
| `source.odg` | 872 | `770b3a9918afebae21e6e5116fb931b1bf4390f7a924078ab54e932dfc366615` |
| `source.otg` | 8508 | `8896080eb685a160450bcca119329a2722cb4ff8e599953cdedc00d5a9dedd04` |
| `source.pot` | 464896 | `98676a9b9b3ad66e00cbb884585a609e2457ea58aee231cb65c05da52916a7f8` |
| `source.pps` | 464896 | `98676a9b9b3ad66e00cbb884585a609e2457ea58aee231cb65c05da52916a7f8` |
| `source.ppt` | 464896 | `98676a9b9b3ad66e00cbb884585a609e2457ea58aee231cb65c05da52916a7f8` |
| `source.xls` | 6656 | `b3044f6d3af4d4a5d874497f55b88767e706e119d5663fd507c5c423bd9f461e` |
| `source.xlt` | 6656 | `b3044f6d3af4d4a5d874497f55b88767e706e119d5663fd507c5c423bd9f461e` |
