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

## Vérifications exécutées (Linux, 2026-12-07)

- Rouge d'abord : `tests/integration/documents-natif.test.ts` sur la base (`src` de `d826d5f7d`) : 11 échecs sur 11 ; e2e
  `documents-natif-pv.spec.ts` construit sur la base : échec (aucun « Modifier dans Project OS »).
- Vert : intégration 11/11 ; e2e 1/1 (application construite, `PROJECT_OS_REQUIRE_ACCESS=1`) avec ses voisins `bao14-recette`,
  `bao21-visa`, `documents`, `b1-visionneuse`, `documents-export-pdf`, `fin-b1-editeur` : 15 réussis, 1 sauté (cas manuel
  `B1_SANS_LIBREOFFICE`) ; `npm run typecheck` sans erreur ; `tests/unit-web` 473 fichiers verts.
- Suites complètes : `tests/unit` 1 197 fichiers verts, 3 rouges — `recette-windows-flux` (rouge aussi sur la base, sans lien) et
  `equipe-droits-g0-contrat`, `equipe-droits-s2b-totaux` (attendus : trois méthodes sans précision d'accès) ; `tests/integration`
  1 018 verts, 2 rouges attendus pour la même raison (`f3b-garde-inventaire`, `recovery-fields-inventory` : écriture nouvelle non
  classée). Tous les cinq passent dès les passages ci-dessous.
- Mutations (l'essai rougit, puis restauration) : garde de version concurrente retirée ; bloc verrouillé non exigé ; lien jamais
  recalé ; PDF interne sans refus des blocs verrouillés ; marqueur de valeur absente ignoré (intégration) ; marqueur ignoré à
  l'écran (e2e rouge : « Décision : (à compléter) » absent).
- Panne : arrêt de l'écriture du fichier de version (dossier à la place du fichier) → aucune ligne, aucun fichier, copie de travail
  inchangée, réessai réussi. Version concurrente : API et écran. Accès limité : un compte sans le projet n'obtient ni blocs ni
  export ni version ; un lecteur des documents n'enregistre rien.
- Défaut trouvé par l'e2e et corrigé : une version arrivée pendant la saisie remontait l'éditeur et effaçait le brouillon ; la
  version lue est désormais épinglée et la base de l'enregistrement figée au début de la modification.

## Passages demandés à la coordination (fichiers non attribués, non touchés)

1. `src/core/access/catalog.ts`, après `'documents.readDiagram'` :
   `'documents.readNative': r('Lire un document en blocs (édition dans Project OS)', 'documents', item('documentId')),`
   `'documents.saveNativeVersion': w('Enregistrer une version modifiée dans Project OS', 'documents', item('documentId')),`
   `'documents.exportNative': r('Exporter un document sans programme tiers (DOCX, PDF)', 'documents', item('documentId')),`
2. `src/core/access/domains.ts` : `documents:view` + `documents.exportNative`, `documents.readNative` ; `documents:edit` +
   `documents.saveNativeVersion` (mêmes ajouts dans les listes figées de `tests/unit/equipe-droits-g1a-compilation.test.ts` et,
   s'il les énumère, `tests/integration/equipe-droits-g1a-sens-inchange.test.ts`).
3. `src/core/access/profiles.ts`, après `'documents.saveDiagramVersion'` : « documents/service.ts `saveNativeVersion` : ajoute une
   version DOCX modifiée dans Project OS (`INSERT`, fichier `vN` neuf ; refus si la base n'est pas la dernière version) ; les
   versions d'avant restent ; seule la copie de travail est remplacée. »
4. `src/backend/modules/sync/recovery-fields.ts`, après `'documents.saveDiagramVersion'` : `'documents.saveNativeVersion': create('note'),`
   (et le compte 267 → 268 du commentaire de `tests/unit/t10-sans-methode-ecriture.test.ts`).
5. `tests/integration/f3b-garde-inventaire.test.ts` l. 98 : ajouter `'documents.saveNativeVersion'` (garde `assertDocWritable`).
6. `tests/unit/equipe-droits-s2b-totaux.test.ts` : totaux recalculés après le point 1 (`TOTAL` 678 → 681).
7. `docs/CONTRACTS.md` § 8 : « 2026-12-07 | Module `documents` (MANDAT-AUTONOMIE, Doc-A, D-288) | Ajout `documents.readNative`,
   `documents.saveNativeVersion` (`baseVersion` exigée, `sourceVersion` facultative, `CONFLICT` avec `details.latestVersion`),
   `documents.exportNative` (`docx`, `pdf`) ; types `NativeBlock`, `NativeLink`, `NativeSpan`, `NativeDocument`, `NativeEditBlock`,
   `NATIVE_LIMITS`, `NATIVE_EXPORT_FORMATS` ; `PrintDocument.body` facultatif | Additif ; aucune migration (version rangée
   `imported`) ».

## Limites

- Word réel et Windows non essayés (Q12) ; DOCX écrits relus seulement par le lecteur de Project OS.
- Deux postes réels non essayés : la concurrence est prouvée sur un poste (API et écran) ; la réplication passe par
  `documents.recordVersion` existant (non rejouée ici).
- En-têtes et pieds de page non imprimés dans le PDF interne ; un document dont ils portent du texte s'imprime sans eux.
- Aucune présence « X modifie ce document » (D-SD-7) ; aucune fusion (S15-b, tranche Doc-H).
- Commentaire ancré sur un passage : non (L2.3-h, Doc-C).
