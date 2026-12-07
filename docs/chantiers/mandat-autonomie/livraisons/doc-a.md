# Livraison — tranche Doc-A (D-288, lot 2, vague 1) : éditeur natif DOCX par blocs, PV de recette de bout en bout

Branche `claude/mandat-doc-a`, base `d826d5f7d`. Lignes du registre visées : L2.3-d, L2.3-e, L2.3-f, L2.3-g, L2.3-i, L2.3-k, S15-a.
Statut : **partiel** — le geste est livré et vérifié sous Linux dans un espace individuel ; il manque le passage de la coordination
dans le catalogue d'accès (fichiers non attribués, voir « Passages demandés »), sans lequel les comptes non administrateurs d'un
espace d'équipe sont refusés (règle par défaut) et cinq essais figés, dans quatre fichiers, sont rouges (détail dans « Passages
demandés »). Reprise après relecture indépendante (R1 à R7) : voir la section dédiée en fin de note.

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
   N+1** l'ajoute après elle (l'autre reste intacte) ; **Abandonner mon brouillon** (S15-a). Même reprise quand la copie de
   travail a été modifiée dans l'éditeur du poste pendant la saisie : la modification est d'abord enregistrée comme version
   « Modification hors application » (N+1), puis le refus « … modifiée hors de Project OS (éditeur du poste) : cette modification
   vient d'être enregistrée comme version N+1. Votre brouillon n'a pas été enregistré … » ouvre la même reprise (relecture R1).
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
| Image, style de paragraphe, alignement, liste Word, révision, commentaire, champ calculé, lien, contrôle non `pos:`, saut de page, cellules fusionnées, tableau imbriqué, mise en forme combinée ou partielle ; police, couleur, langue (`w:lang`), vérification (`w:noProof`), variantes « complexes » (`w:bCs`, `w:iCs`, `w:szCs`), mise en forme de la marque de paragraphe, signet, zone de permission (relecture R2) | **verrouillé**, montré avec motif et extrait (I) | non (refus si modifié ou omis, I) | recopié **à l'octet** (I) | copie à l'identique | **refusé** avec motif ; « Exporter en PDF… » (LibreOffice) reste proposé (I) |
| En-têtes, pieds, styles, autres parties du paquet | non lus | non | recopiés à l'identique (seule `word/document.xml` est réécrite) (I) | idem | non imprimés (limite) |
| `.docm`, `.dotx`, `.odt`, XLSX, PPTX, PDF, autres | non : `editable: false` avec la raison (I) | non | non | non (DOCX seul) | non |
| DOCX de plus de 16 Mio | non : raison dite | non | non | oui | non |

U = unitaire, I = intégration (`tests/integration/documents-natif.test.ts`, 14 essais), E = e2e
(`tests/e2e/documents-natif-pv.spec.ts`, 2 parcours, application construite). Valeur reliée réécrite : son contrôle garde
l'identifiant `w:id` posé par la génération (relecture R2). **Word réel et Windows : à qualifier** (Q12) — aucun DOCX écrit
ici n'a été rouvert par Word.

## Fichiers

- `src/core/contracts/api/documents.ts` (ajout) : types `NativeBlock`, `NativeLink`, `NativeSpan`, `NativeDocument`,
  `NativeEditBlock`, bornes `NATIVE_LIMITS`, `NATIVE_EXPORT_FORMATS` ; méthodes `documents.readNative`,
  `documents.saveNativeVersion`, `documents.exportNative`.
- `src/core/documents/wordml-build.ts` (ajout) : écrivain des blocs (`nativeBlockXml`), paragraphes depuis les marques
  (`nativeBlocksFromMarks`, lecture par `parseRichText`). Une seule règle (relecture R5) : `block()` de la bibliothèque lit
  désormais `NATIVE_RUN_PROPS`, `NATIVE_SPACING` et l'écrivain de tableau commun (`tableXml`) ; sortie de `documentXmlOf`
  identique à l'octet (empreinte des 7 modèles de `LIBRARY` et des blocs natifs inchangée avant et après).
- `src/core/documents/wordml.ts` (ajout) : lecture « sans perte ou verrouillé » (`readNativeBody`), recalage des liens
  (`alignSegments`), application d'une demande (`applyNativeEdits`), blocs de l'API (`nativeApiBlocks`).
- `src/core/documents/print-html.ts` (ajout) : `body` facultatif de `PrintDocument` (absent : document inchangé à l'octet),
  `nativePrintDocument`.
- `src/backend/modules/documents/service.ts` (ajout) : `readNative`, `saveNativeVersion` (patron `saveDiagramVersion`),
  `nativeExport`.
- `src/backend/modules/documents/index.ts` (ajout) : gestionnaires, `exportNative` (R-41, port d'impression), lectures non captées ;
  `saveNativeVersion` relève d'abord la copie de travail (`releveFirst`, opération « Relire » à part) et refuse si une version en
  naît (relecture R1).
- `src/renderer/features/documents/NativeEditor.tsx` (nouveau) ; `DocumentView.tsx` (point d'entrée seulement : un bouton en
  tête, un bouton par ligne de version `.docx`, le panneau) ; `ExportPdfAction.tsx` (bouton « PDF sans LibreOffice… » pour un `.docx`).
- `docs/guide/08-documents-modeles.md` : section courte « Modifier dans Project OS », phrase de la visionneuse ajustée.
- Essais : `tests/integration/documents-natif.test.ts`, `tests/e2e/documents-natif-pv.spec.ts`.
- `RichEditor.tsx` n'a pas eu besoin d'être modifié (réutilisé tel quel).

## Choix de la session, à confirmer

1. **Source de version** : une version modifiée dans Project OS est rangée `source: 'imported'` (comme une version de schéma)
   avec la note « Modifiée dans Project OS[ à partir de la version M][ — note saisie] » et l'événement d'historique existant
   `version_imported` (« Version N modifiée dans Project OS »), comme `saveDiagramVersion` : connu du filtrage des lecteurs
   partiels (`OBJECT_CONTENT_EVENTS`), aucun fichier non attribué à modifier (relecture R6 ; l'action `version_edited` de la
   première remise est retirée). Ajouter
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
9. **Copie modifiée hors de Project OS pendant la saisie (relecture R1)** : traitée comme une version concurrente. Le
   gestionnaire relève la copie (opération `documents.syncExternal` à part, rejouée seule sur les autres postes, comme le relevé
   avant un import OneNote) ; si une version en naît, refus `CONFLICT` (`details.latestVersion` = cette version,
   `details.external: true`) : jamais de brouillon enregistré par-dessus. Si la copie change encore entre ce relevé et
   l'enregistrement, le service refuse sans rien écrire (`CONFLICT` sans `latestVersion` : message seul) ; un nouvel essai relève
   la copie puis ouvre la reprise. Aucune fusion automatique (S15-b, Doc-H). Réversible.
10. **« Sans perte ou verrouillé » (relecture R2)** : verrouiller plutôt que recopier les propriétés de caractère que l'écrivain ne
   sait pas réécrire (`w:lang`, `w:noProof`, `w:bCs`, `w:iCs`, `w:szCs`, police, couleur…), les signets et zones de permission
   dans un paragraphe ou un tableau, la mise en forme de la marque de paragraphe et les propriétés de contrôle non réécrites ;
   l'identifiant `w:id` d'un contrôle de contenu est, lui, recopié. Seuls `w:proofErr` et `w:lastRenderedPageBreak` (marques de
   vérification, cache de saut de page) sont laissés à la réécriture. Conséquence : un DOCX enregistré par Word (qui pose souvent
   `w:lang` sur chaque passage) est lu en blocs presque entièrement verrouillés — cohérent avec Q1 (portée : livrables produits
   par Project OS). Limite connue : les attributs d'un paragraphe ou d'un passage réécrit (`w:rsidR`, `w14:paraId`) ne sont pas
   gardés (identifiants de révision et de co-édition, sans effet sur le contenu) ; un signet posé entre deux blocs du corps est
   gardé avec le bloc qui le précède.

## Vérifications exécutées (Linux, 2026-12-07, première remise ; reprise : voir la dernière section)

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

Ordre : le passage 1 (catalogue) **précède** les passages 4 et 5 — sans lui, `f3b-garde-inventaire` et
`recovery-fields-inventory` comptent aussi `documents.readNative` et `documents.exportNative` comme écritures non classées et
restent rouges. Essais figés rouges tant que les passages ne sont pas faits (mesurés le 2026-12-07, cinq essais dans quatre
fichiers) : `tests/unit/equipe-droits-g0-contrat.test.ts` (1 essai, passage 1), `tests/unit/equipe-droits-s2b-totaux.test.ts`
(2 essais, passages 1, 2 et 6), `tests/integration/f3b-garde-inventaire.test.ts` (1 essai, passages 1 et 5),
`tests/integration/recovery-fields-inventory.test.ts` (1 essai, passages 1 et 4).

1. `src/core/access/catalog.ts`, après `'documents.readDiagram'` :
   `'documents.readNative': r('Lire un document en blocs (édition dans Project OS)', 'documents', item('documentId')),`
   `'documents.saveNativeVersion': w('Enregistrer une version modifiée dans Project OS', 'documents', item('documentId')),`
   `'documents.exportNative': r('Exporter un document sans programme tiers (DOCX, PDF)', 'documents', item('documentId')),`
2. `src/core/access/domains.ts` : `documents:view` + `documents.exportNative`, `documents.readNative` ; `documents:edit` +
   `documents.saveNativeVersion` (mêmes ajouts dans les listes figées de `tests/unit/equipe-droits-g1a-compilation.test.ts` et,
   s'il les énumère, `tests/integration/equipe-droits-g1a-sens-inchange.test.ts`).
3. `src/core/access/profiles.ts`, après `'documents.saveDiagramVersion'` : « documents/service.ts `saveNativeVersion` : ajoute une
   version DOCX modifiée dans Project OS (`INSERT`, fichier `vN` neuf ; refus si la base n'est pas la dernière version) ; une
   copie de travail modifiée hors application est d'abord relevée par `documents.syncExternal` (opération à part, même droit
   « modifier les documents ») et l'enregistrement est alors refusé ; les versions d'avant restent ; seule la copie de travail
   est remplacée. »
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

## Reprise après relecture indépendante (2026-12-07)

Réponse point par point (aucun bloquant ; sept réserves, toutes jugées justes et appliquées).

| Réserve | Verdict | Ce qui est fait | Preuve |
|---|---|---|---|
| R1 (S15-a, copie modifiée dans Word puis brouillon enregistré) | juste | relevé d'abord par le gestionnaire, refus `CONFLICT` avec `latestVersion` = version relevée, reprise de l'écran existante (choix 9) | essai d'intégration « R1 » **rouge sur la remise précédente** (`expected null to match object { code: 'CONFLICT' … }`), vert ensuite ; e2e (2ᵉ parcours) : refus à l'écran, **Voir la version 3** montre le texte Word, **Enregistrer mon brouillon comme version 4** → V4 « Modifiée dans Project OS à partir de la version 2 » |
| R2 (L2.3-e, pertes à la réécriture ; M2 non détectée) | juste | lecteur resserré (choix 10), `w:id` recopié | essai « R2 » rouge sur la remise précédente (blocs lus `text` au lieu de `locked`), vert ensuite ; la V2 garde `w:lang`, `w:noProof`, `bookmarkStart`, `permStart`, `w:color`, `w:rFonts`, la marque de paragraphe, et les mêmes couples contrôle/`w:id` que la V1 |
| R3 (M1 et M7 non détectées) | juste | essai « R3 » : document archivé → `IMMUTABLE`, rien d'écrit ; ligne de tableau reprise deux fois → `VALIDATION`, rien d'écrit | vert sur la remise précédente (essai discriminant, pas un défaut) ; rougit sous M1 et sous M7 (ci-dessous) |
| R4 (L2.3-f sans preuve automatisée) | juste | 2ᵉ parcours e2e de `documents-natif-pv.spec.ts` : réserve renommée dans les données → bouton → avis « 1 valeur reliée reprise des données », cellule mise à jour, V2 avec la nouvelle valeur, écarts `[]` | e2e 2/2 vert |
| R5 (une seule règle) | juste | `block()` lit `NATIVE_RUN_PROPS`, `NATIVE_SPACING`, `tableXml` commun | empreinte SHA-256 de `documentXmlOf` sur les 7 modèles de `LIBRARY`, d'un document à tous les genres de blocs et de 9 blocs natifs : `45e8a9e8…6a7b16` avant et après |
| R6 (`version_edited` inconnue du filtrage) | juste | réutilise `version_imported` (comme `saveDiagramVersion`) ; aucun fichier non attribué touché | essai « V2 immuable… Journal » vert (message « Version 2 modifiée dans Project OS ») |
| R7 (note) | juste | décompte rectifié (cinq essais, quatre fichiers) et ordre des passages (1 avant 4 et 5) | mesuré : voir « Passages demandés » |

Mutations (une à la fois, l'essai d'intégration rougit — 1 échec sur 14 — puis restauration, arbre propre vérifié) : M1 garde
`assertDocWritable` retirée ; M2 propriété de caractère inconnue acceptée ; M7 ligne reprise deux fois acceptée ; signets et zones
de permission traités comme négligeables ; marque de paragraphe mise en forme acceptée ; `w:id` non réécrit ; refus après relevé
retiré du gestionnaire ; relevé du gestionnaire supprimé.

Vérifications de la reprise (Linux, 2026-12-07) : `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ;
`tests/integration/documents-natif.test.ts` 14/14 ; suites voisines (lecteurs, bibliothèque, `documentXmlOf`, documents) 86 fichiers,
1 946 essais verts ; suites du relevé et de la capture (`syncExternal`, `outsideOperation`, `journalUnder`, capture) 169 fichiers :
167 verts, 2 rouges attendus (`f3b-garde-inventaire`, `recovery-fields-inventory`, mêmes trois méthodes non classées) ; build puis
e2e `documents-natif-pv.spec.ts` 2/2 (`PROJECT_OS_REQUIRE_ACCESS=1`).

Limites de la reprise : le rouge-d'abord du nouveau parcours e2e n'a pas été rejoué sur une construction de la remise précédente
(le défaut R1 est prouvé rouge en intégration, par la même API) ; Word réel toujours non essayé (Q12).
