# Livraison — tranche Doc-A (D-288, lot 2, vague 1) : éditeur natif DOCX par blocs, PV de recette de bout en bout

Branche `claude/mandat-doc-a`, base `d826d5f7d`. Lignes du registre visées : L2.3-d, L2.3-e, L2.3-f, L2.3-g, L2.3-i, L2.3-k, S15-a.
Statut : **partiel** — le geste est livré et vérifié sous Linux dans un espace individuel ; il manque le passage de la coordination
dans le catalogue d'accès (fichiers non attribués, voir « Passages demandés »), sans lequel les comptes non administrateurs d'un
espace d'équipe sont refusés (règle par défaut) et trois essais figés du catalogue sont rouges.

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Onglet **Recette** → **Procès-verbal** de la campagne → V1 générée (existant, L2.3-d, inchangé).
2. Fiche du document → **Visas** : circuit ouvert sur la V1, visa reçu inscrit avec sa source (existant).
3. Page du document → **Modifier dans Project OS** : la version est lue en blocs (titre, intertitres, champs « libellé : valeur »,
   paragraphes, tableaux). Décision, date de la décision et signataires apparaissent comme **champs vides à saisir** (le marqueur
   « [Valeur absente : …] » n'est qu'un texte indicatif) ; jamais préremplis. Tableaux : cellules modifiables, **Ajouter une
   ligne**, **Supprimer**. Paragraphes libres : éditeur riche existant (`RichEditor`, Lexical : gras, italique, souligné).
   **Mettre à jour depuis les données** reprend dans le brouillon les valeurs reliées dont la donnée a changé (L2.3-f).
4. **Enregistrer comme version N** : nouvelle version DOCX immuable ; les précédentes restent à l'octet ; le visa de V1 reste sur V1.
5. Version concurrente : si une version est arrivée entre-temps, refus « La version N (ajoutée par …) est plus récente … rien n'a
   été enregistré » ; le brouillon reste à l'écran ; **Voir la version N** la montre ; **Enregistrer mon brouillon comme version
   N+1** l'ajoute après elle (l'autre reste intacte) ; **Abandonner mon brouillon** (S15-a).
6. **Lire dans Project OS** sur la ligne d'une version : relecture en blocs de toute version, sans LibreOffice (L2.3-i).
7. **Exporter en DOCX…** (copie à l'identique, empreinte contrôlée) et **Exporter en PDF…** (impression interne, port
   `print.htmlToPdf`), ou **PDF sans LibreOffice…** sur la ligne d'une version (L2.3-k). Aucun programme tiers n'est ouvert ;
   **Ouvrir dans l'éditeur du poste** reste proposé (ouverture volontaire).
8. Commentaire : fil existant de la fiche du document (L2.3-h, non modifié ici).

## Portée validée par format et par opération

| Format / contenu | Lire en blocs | Modifier | Enregistrer V(n+1) | Export DOCX | Export PDF sans tiers |
|---|---|---|---|---|---|
| DOCX produit par la bibliothèque (titre, intertitre, champ, paragraphe, tableau à en-tête) | oui (I, E) | oui (I, E) | oui, immuable (I, E) | copie à l'identique (I, E) | oui (I, E ; PDF réel en E) |
| Valeur reliée (`pos:` de la génération) | oui, avec clé d'écart | oui ; lien gardé si le texte fixe autour est inchangé, retiré sinon (jamais deviné) (I) | lien conservé (écarts relus, I) | — | — |
| Paragraphe gras / italique / souligné (une mise en forme par passage) | oui (I) | oui, éditeur riche (I, E) | oui (I) | — | oui (I) |
| Image, style de paragraphe, alignement, liste Word, révision, commentaire, champ calculé, lien, contrôle non `pos:`, saut de page, cellules fusionnées, tableau imbriqué, mise en forme combinée ou partielle | **verrouillé**, montré avec motif et extrait (I) | non (refus si modifié ou omis, I) | recopié **à l'octet** (I) | copie à l'identique | **refusé** avec motif ; « Exporter en PDF… » (LibreOffice) reste proposé (I) |
| En-têtes, pieds, styles, autres parties du paquet | non lus | non | recopiés à l'identique (seule `word/document.xml` est réécrite) (I) | idem | non imprimés (limite) |
| `.docm`, `.dotx`, `.odt`, XLSX, PPTX, PDF, autres | non : `editable: false` avec la raison (I) | non | non | non (DOCX seul) | non |
| DOCX de plus de 16 Mio | non : raison dite | non | non | oui | non |

U = unitaire, I = intégration (`tests/integration/documents-natif.test.ts`, 11 essais), E = e2e
(`tests/e2e/documents-natif-pv.spec.ts`, application construite). **Word réel et Windows : à qualifier** (Q12) — aucun DOCX écrit
ici n'a été rouvert par Word.

## Fichiers

- `src/core/contracts/api/documents.ts` (ajout) : types `NativeBlock`, `NativeLink`, `NativeSpan`, `NativeDocument`,
  `NativeEditBlock`, bornes `NATIVE_LIMITS`, `NATIVE_EXPORT_FORMATS` ; méthodes `documents.readNative`,
  `documents.saveNativeVersion`, `documents.exportNative`.
- `src/core/documents/wordml-build.ts` (ajout) : écrivain des blocs (`nativeBlockXml`, mêmes mises en forme que `documentXmlOf`,
  inchangé à l'octet), paragraphes depuis les marques (`nativeBlocksFromMarks`, lecture par `parseRichText`).
- `src/core/documents/wordml.ts` (ajout) : lecture « sans perte ou verrouillé » (`readNativeBody`), recalage des liens
  (`alignSegments`), application d'une demande (`applyNativeEdits`), blocs de l'API (`nativeApiBlocks`).
- `src/core/documents/print-html.ts` (ajout) : `body` facultatif de `PrintDocument` (absent : document inchangé à l'octet),
  `nativePrintDocument`.
- `src/backend/modules/documents/service.ts` (ajout) : `readNative`, `saveNativeVersion` (patron `saveDiagramVersion`),
  `nativeExport`.
- `src/backend/modules/documents/index.ts` (ajout) : gestionnaires, `exportNative` (R-41, port d'impression), lectures non captées.
- `src/renderer/features/documents/NativeEditor.tsx` (nouveau) ; `DocumentView.tsx` (point d'entrée seulement : un bouton en
  tête, un bouton par ligne de version `.docx`, le panneau) ; `ExportPdfAction.tsx` (bouton « PDF sans LibreOffice… » pour un `.docx`).
- `docs/guide/08-documents-modeles.md` : section courte « Modifier dans Project OS », phrase de la visionneuse ajustée.
- Essais : `tests/integration/documents-natif.test.ts`, `tests/e2e/documents-natif-pv.spec.ts`.
- `RichEditor.tsx` n'a pas eu besoin d'être modifié (réutilisé tel quel).

## Choix de la session, à confirmer

1. **Source de version** : une version modifiée dans Project OS est rangée `source: 'imported'` (comme une version de schéma)
   avec la note « Modifiée dans Project OS[ à partir de la version M][ — note saisie] » et l'événement `version_edited`. Ajouter
   une valeur `native` aurait exigé une migration (contrainte `CHECK` de `document_versions`) et cassé le rejeu sur un poste plus
   ancien. Affichage : « Importée » + la note. Réversible.
2. **Q1 (non répondue)** : portée limitée aux livrables produits par Project OS (sous-ensemble de `wordml-build`) ; un DOCX reçu
   est lisible en blocs, ses passages hors sous-ensemble verrouillés et gardés à l'octet ; aucune édition des XLSX ni PPTX.
3. **Q2 (non répondue)** : PDF sans LibreOffice seulement pour une version entièrement dans le sous-ensemble ; sinon refus et
   voie LibreOffice existante inchangée.
4. **Q8** : aucune signature : « Signataires » et visas restent du texte saisi / un visa reçu inscrit.
5. **Export DOCX** : copie à l'identique d'une version `.docx` seulement, par la nouvelle méthode ; la généralisation (XLSX,
   PPTX, ligne de version) reste à Doc-C (L2.3-j), qui étendra cette même méthode — aucune seconde copie.
6. **Valeurs reliées** : lien gardé quand le texte fixe qui entoure la valeur est retrouvé dans l'ordre ; sinon le bloc devient
   texte fixe (aucun lien deviné). Une valeur reliée se modifie en texte simple (pas de marques), un paragraphe sans lien dans
   l'éditeur riche ; liste et lien de l'éditeur riche deviennent « • élément » et « texte (adresse) » (le sous-ensemble n'a pas
   de liste numérotée Word).
7. **Mise à jour depuis les données** : seules les valeurs `data_changed` sont reprises ; les lignes ajoutées ou retirées du
   projet sont signalées, à reprendre par **Régénérer depuis le modèle**.
8. Bornes : 16 Mio par fichier, 2 000 blocs, 2 000 lignes, 30 colonnes, 20 000 caractères par bloc.

## Vérifications exécutées (résultats ci-dessous, section « Résultats »)

## Passages demandés à la coordination (fichiers non attribués, non touchés)

Voir le compte structuré (`openQuestions`) : précisions d'accès des trois méthodes, classement des champs de récupération,
listes figées des essais d'accès, ligne de `docs/CONTRACTS.md` § 8.

## Limites

- Word réel et Windows non essayés (Q12) ; DOCX écrits relus seulement par le lecteur de Project OS.
- Deux postes réels non essayés : la concurrence est prouvée sur un poste (API et écran) ; la réplication passe par
  `documents.recordVersion` existant (non rejouée ici).
- En-têtes et pieds de page non imprimés dans le PDF interne ; un document dont ils portent du texte s'imprime sans eux.
- Aucune présence « X modifie ce document » (D-SD-7) ; aucune fusion (S15-b, tranche Doc-H).
- Commentaire ancré sur un passage : non (L2.3-h, Doc-C).
