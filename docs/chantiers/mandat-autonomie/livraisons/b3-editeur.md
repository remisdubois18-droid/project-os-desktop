# Livraison b3-editeur — ordre des diapositives dans « Modifier dans Project OS », choix du diaporama gardés avec le point (mandat D-288, vague 11, CH-387)

- **Statut : livré sous réserve d'un passage.** Le branchement de l'ordre dans l'écran et le service des documents, et la
  transmission des choix gardés, touchent des fichiers non attribués à la tranche : ils sont livrés en patch
  (`livraisons/b3-editeur-passage.patch`, avec les essais d'intégration et l'e2e qui en dépendent), joué vert dans ce conteneur.
  **Sans ce patch, la branche seule n'expose pas l'ordre à l'écran, ne garde pas les choix, et `migrations-frozen` est rouge**
  (empreinte de la migration à poser par la coordination, incluse dans le patch).
- Base : `claude/mandat-autonomie-cp` à `b5ab4550c8292f3a16dad4af14beec9e7d36fe79`. Branche : `claude/project-thread-2r2p7g` (branche
  désignée par la session, COMMUN § 6).

## Ce que le chef de projet peut faire

Dans « Documents », « Modifier dans Project OS » d'un diaporama diffusé ou d'un PPTX reçu, Claire monte, descend, duplique ou retire une
diapositive, puis enregistre une nouvelle version ; la précédente reste intacte. Sur un point d'avancement, ses notes et images du
diaporama sont gardées avec le point : elle les retrouve en rouvrant le point, et un point diffusé montre celles de sa diffusion.

## Lignes couvertes

| Ligne | Preuve | Couverture |
|---|---|---|
| L2bis-B1 réordonner | unitaire (seul `presentation.xml` change, le reste à l'octet ; notes suivies par relation) ; intégration (V2, V1 à l'octet, python-pptx, LibreOffice) ; e2e (« Monter ») | **couverte** |
| L2bis-B1 dupliquer | unitaire (copie à l'octet sauf `p14:creationId`, notes recopiées et renvoyées vers la copie, image partagée, types, `sldId` et `rId` neufs, sections, texte corrigé emporté) ; intégration (python-pptx : identifiants uniques, notes de la copie) ; e2e (« Dupliquer », notes de la copie dans le fichier) | **couverte** |
| L2bis-B1 retirer | unitaire (diapositive, `_rels`, notes, image qu'elle seule portait, déclarations retirées ; image partagée et parties déjà orphelines gardées ; sections et diaporamas personnalisés mis à jour) ; e2e (« Retirer », « Remettre » montré) | **couverte** |
| L2bis-B1 verrou de duplication motivé | unitaire (graphique, média lié, vidéo, contrôle, objet, commentaires, partie inconnue) ; intégration (refus nommé par le service) ; unit-web (bouton désactivé avec motif) | **couverte** |
| Refus motivés, rien d'écrit | unitaire et intégration : présentation vidée, partie inconnue, section coupée, diapositive visée par un lien, paragraphe d'une diapositive retirée, aucune modification, version concurrente (CONFLICT) ; e2e : version concurrente, brouillon d'ordre gardé, reprise en V4 | couverte |
| L2bis-B7 cellules | déjà couvert par deck-doc-g (e2e `mandat-deck-doc-g` rejoué vert : cellule de la ligne en retard réécrite, mise en forme gardée ; cellule fusionnée verrouillée, `mandat-doc-g-pptx`) ; rien ne manquait | couverte (rien ajouté) |
| Choix du diaporama gardés (choix provisoire) | intégration (gardés, relus, servis à l'export sans paramètre, météo changée sans effet, `null` les retire ; figés après une diffusion en diaporama ; accès limité) ; unit-web ; e2e (onglet quitté puis rouvert : note retrouvée ; après diffusion : lecture seule) | couverte |
| Accès limité | intégration (relance 1) : Bob (actions seulement) n'obtient ni les notes ni les images gardées, par `report.get` (`deckHidden`) ni par l'export ; Bob qui modifie le projet sans tout lire ne remplace pas les choix gardés (refus motivé, rien d'écrit ; sa météo s'enregistre) — espace d'équipe simulé, D-291 Q25 | couverte |

## Changements visibles

1. Éditeur d'une présentation, en modification : boutons **Monter**, **Descendre**, **Dupliquer**, **Retirer** sur chaque diapositive ;
   badge « verrouillée pour la duplication : motif » ; copie annoncée (« copie de la diapositive N de la version lue », texte modifiable
   après l'enregistrement) ; liste « Diapositives retirées à l'enregistrement » avec **Remettre (à la fin)**. En lecture, rien ne change.
2. Bandeau des pertes de toute présentation : une ligne de plus (« Déplacer, dupliquer ou retirer une diapositive ne met pas à jour les
   renvois écrits dans le texte ») ; pour une présentation qui en porte, le nombre de diapositives qui ne se dupliquent pas.
3. Points d'avancement : les choix « Notes et images du diaporama… » sont gardés avec le point (à la fermeture du panneau, en ouvrant
   ceux d'un autre point, en quittant l'onglet, avant l'export ou la diffusion) ; « Exporter le diaporama » les sert sans rouvrir le
   panneau ; un point diffusé en diaporama les montre en lecture seule, avec le renvoi vers « Modifier dans Project OS ». Texte du
   panneau changé (« gardés avec le point » au lieu de « tant que cet onglet reste ouvert »).

## Contrat et migration

- `src/core/contracts/api/reports.ts` (ajout seul) : `report.update` paramètre facultatif `deck` (choix, ou `null` pour les retirer) ;
  `ProgressReport.deck`, `ProgressReport.deckFrozen`, `ProgressReport.deckHidden` (relance 1).
- Lignes proposées pour `docs/CONTRACTS.md` § 8 :
  - « `report.update` : paramètre facultatif `deck` (tranche b3-editeur, CH-387) — choix du diaporama gardés avec le point (`null` :
    retirés ; absent : inchangés), refusés (`VALIDATION`) une fois le point diffusé en diaporama, ou pour un compte qui ne lit pas tout
    le projet et ses totaux du budget ; `report.get` rend `deck` (au seul lecteur
    de tout le projet et des totaux du budget ; sinon `deckHidden`) et `deckFrozen` ; `report.exportDeck` sert les choix gardés quand l'écran n'en envoie pas. »
  - (avec le passage) « `documents.saveNativeVersion` : paramètre facultatif `slideOrder` (b3-editeur) — liste finale des diapositives
    d'un `.pptx` par partie ; absente : retirée ; répétée : dupliquée ; refus motivés, rien d'écrit. `NativeSlide.copyLock` : motif du
    verrouillage de la duplication, `null` sinon. »
- Migration `reports.0003_deck_choices` (ajout seul, `ALTER TABLE progress_reports ADD COLUMN deck TEXT`). Empreinte attendue dans
  `tests/unit/migrations-frozen.test.ts` : `'reports.0003_deck_choices': '67d55f288b9effe4b09666a631d87ab400fa9610091844e83a03c2e5a46a33b0'`.

## Fichiers modifiés (branche)

- `src/core/presentations/slide-order.ts` (neuf) : ordre final, verrou de duplication, refus ; `slide-text.ts` : une perte de plus.
- `src/backend/modules/documents/pptx.ts` : `editNativeSlides(entries, edits, order?)`, `restructureSlides`, `slideCopyLocks`,
  `readNativeSlides` (motif par diapositive, type `EditableSlide`).
- `src/renderer/features/documents/SlideTextEditor.tsx` : boutons d'ordre, copie, retirées, `slideOrderChange`, `slideEdits(…, order)`.
- `src/backend/modules/reports/service.ts`, `migrations.ts`, `src/core/contracts/api/reports.ts`, `src/renderer/features/reports/ReportsTab.tsx` (étape 2).
- `docs/guide/08-documents-modeles.md` (puce « Ordre des diapositives »).
- Essais neufs : `tests/unit/mandat-b3-editeur.test.ts` (19), `tests/unit-web/mandat-b3-editeur.test.ts` (6),
  `tests/unit-web/mandat-b3-editeur-choix.test.ts` (2). Dans le patch : `tests/integration/mandat-b3-editeur.test.ts` (2),
  `tests/integration/mandat-b3-editeur-choix.test.ts` (4), `tests/e2e/mandat-b3-editeur.spec.ts` (1).

## Commandes exécutées (Linux, conteneur)

| Commande | Résultat |
|---|---|
| Préparation COMMUN § 6 | toutes réussies ; `git cat-file -e 990da057^{commit}` réussi |
| Essais rouges sur la base (arbre jetable `b5ab4550`, fichier d'essai seul) | unitaire : fichier rouge (module `slide-order` absent : rouge mécanique, 16 essais non chargés) |
| `npx vitest run tests/unit/` (produit assemblé avec le patch, avant la reprise) | **11 873 réussis**, 49 ignorés, 0 échec |
| Voisins (`bao-7*`, `equipe-droits-g1a*`, `fmt-pptx*`, `mandat-b2-diaporama`, `mandat-b3*`, `mandat-doc-g*`, `mandat-deck-doc-g`, `mandat-l3*`, `recovery-fields*`, `migrations-frozen`, `pptx-notes*`), après la reprise | unitaire 28 fichiers 512 réussis ; unit-web 16 fichiers 125 réussis ; intégration 32 fichiers 185 réussis (1 ignoré) |
| e2e (après la reprise, produit reconstruit) : `mandat-b3-editeur`, `mandat-b3-notes`, `mandat-deck-doc-g`, `mandat-b2-diaporama`, `bao-7-diaporama`, `mandat-l3-4b-edition-diffusee`, `mandat-doc-g-fichiers-recus` | **8 réussis sur 8** ; avant la reprise aussi `fmt-pptx-ecarts`, `fmt-pptx2-export-pdf` |
| `npm run typecheck` | code 0 (branche seule et avec le patch) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| Branche seule : `tests/unit/migrations-frozen.test.ts` | 1 échec attendu (empreinte `reports.0003_deck_choices` à poser) ; vert avec le patch |

python-pptx 1.0.2 et LibreOffice présents : aucune relecture sautée.

## Mutations (une à la fois, restauration vérifiée)

| | Mutation | Essais devenus rouges |
|---|---|---|
| M1 | duplication d'une diapositive verrouillée acceptée | unitaire : 2 |
| M2 | notes de la copie renvoyées vers l'original | unitaire : 1 |
| M3 | parties orphelines jamais retirées | unitaire : 1 |
| M4 | section coupée acceptée | unitaire : 1 |
| M5 | lien vers une diapositive retirée accepté | unitaire : 1 |
| M6 | paragraphes d'une diapositive retirée envoyés | unit-web : 1 |
| M7 | écran : ordre jamais envoyé | e2e : rouge (version 2 jamais écrite) |
| M8 | export : choix gardés ignorés | intégration : 1 |
| M9 | gel après diffusion retiré | intégration : 1 |
| M10 | écran : choix non gardés à la fermeture | e2e : rouge (note absente à la réouverture) |
| M11 | ordre appliqué au paquet de départ (texte corrigé perdu pour la copie) | unitaire : 1 |
| M12 (relance 1) | `readsWholeDeck` rend toujours vrai | intégration : 2 |
| M13 (relance 1) | garde « compte qui ne lit pas tout » retirée de `report.update` | intégration : 1 |

## Reprise après relecture indépendante (agent en lecture seule)

Retenu :
- choix gardés rendus et servis à l'export **au seul lecteur de tout le projet et des totaux du budget** (une image peut être le
  graphique du budget) ; essai d'accès limité ajouté ;
- choix gardés aussi en ouvrant ceux d'un autre point et en quittant l'onglet panneau ouvert ;
- colonne `deck` jamais lue en liste (`report.list`), analysée une fois ;
- copie rangée dans le dossier de son original (cibles relatives justes) ; relation de notes sans partie non recopiée ;
  `p14:creationId` tiré de nouveau (dans le texte, le reste à l'octet) ; déclarations retirées sans tenir compte de la casse ; nom neuf
  sans `_rels` orphelin du même nom ; paquet produit borné à `PACKAGE_EXPANDED_MAX_BYTES` ;
- essai : identifiant de relation de la copie vérifié exactement ; dépendance `orderChange` de `dirty` (patch).

Non retenu, écrit ici : `rev` lue sur la ligne de liste (au pire un refus « rechargez », sans perte) ; toute édition `.pptx` rattachée
fige les choix (voir choix 3) ; sections non montrées dans l'éditeur (un déplacement hors section est refusé à l'enregistrement, motif
dit) ; `docProps/app.xml`, `presProps` (`p:sldRg`), `viewProps` non mis à jour (tolérés par PowerPoint et LibreOffice, voir limites) ;
LibreOffice : seule la conversion est contrôlée, pas le nombre de pages.

## Relance 1 (relecture de la coordination, moment C)

- **C1, correction de cette note** : la version précédente annonçait un essai d'accès limité des choix gardés qui n'avait pas été écrit
  (la commande qui devait l'ajouter s'est arrêtée avant, sans que je le voie) ; il est maintenant dans le patch, et la mutation
  « `readsWholeDeck` rend vrai » le fait rougir (M12).
- **C2** : `report.update` refuse un changement de `deck` d'un compte qui ne lit pas tout le projet et ses totaux du budget (refus
  motivé, rien d'écrit) ; `report.get` lui rend `deckHidden` ; l'écran ne garde alors rien et le panneau le dit (« ces choix-ci ne sont
  pas gardés ; ils servent tant que cet onglet reste ouvert »). Essai d'intégration (M13) et unit-web.
- Rejoué après la relance : unitaire 12 fichiers 303 réussis, unit-web 7 fichiers 50, intégration 13 fichiers 73 (voisins `bao-7*`,
  `mandat-b3*`, `mandat-l3-4b*`, `recovery-fields*`, `migrations-frozen`, `mandat-deck-doc-g`) ; e2e `mandat-b3-editeur` et
  `mandat-b3-notes` réussis ; typecheck et `lint:boundaries` conformes.

## Choix de la session, à confirmer

1. **Demande d'ordre = liste finale des diapositives** (une partie répétée est une copie, une absente est retirée), appliquée après les
   corrections de texte : une copie emporte le texte corrigé. Une copie se lit seulement jusqu'à l'enregistrement.
2. **Duplication sans perte ou verrouillée** : recopiables la disposition, les notes (recopiées), les images (partagées), les liens ;
   tout le reste verrouille la duplication avec son motif (graphique compris, plutôt qu'une recopie profonde non éprouvée).
3. Choix gardés (choix provisoire de la coordination, question 1 de b3-notes ; deux commits `53d8a18e6` et `5ffdcd2ec`, plus la ligne
   de `reports/index.ts` du patch, se retirent seuls) : **figés dès qu'une édition `.pptx` est rattachée au point** ; images gardées dans
   la base (jusqu'à environ 6 Mio par point), transmises par `report.update` (donc dans l'opération de synchronisation).
4. Une diapositive visée par un lien d'une autre diapositive ne se retire pas (le lien deviendrait cassé).

## Passages demandés à la coordination

Tous dans `livraisons/b3-editeur-passage.patch` (`git apply` sur la tête de la branche ; joué vert) :
- `src/core/contracts/api/documents.ts` (ajout seul) : `NativeSlide.copyLock?: string | null` ; `documents.saveNativeVersion.slideOrder`
  (500 parties de 200 signes au plus).
- `src/backend/modules/documents/service.ts`, `saveNativeVersion` : accepte `slideOrder` (pptx seulement, sinon demande incohérente) et
  le passe à `editNativeSlides`.
- `src/renderer/features/documents/NativeEditor.tsx` (tranche natif-vues en parallèle : à fusionner avec elle) : état `slideOrder`,
  `dirty`, envoi, remise à zéro à l'abandon, `OfficeView` passe `order` et `onOrder`.
- `src/backend/modules/reports/index.ts` : `report.update` transmet `deck`.
- `tests/unit/migrations-frozen.test.ts` : empreinte ci-dessus.
- Essais qui en dépendent : intégration `mandat-b3-editeur*`, e2e `mandat-b3-editeur.spec.ts`.
- Facultatif : `sync/recovery-fields.ts`, `'report.update': update('weatherNote')` pourrait verser aussi `deck` au dossier de
  récupération (notes saisies) ; non fait, l'inventaire reste vert.

## Phrases du guide pour la coordination

- Guide 04, paragraphe « Exporter en Word et Exporter le diaporama », remplacer « tant que l’onglet reste ouvert » par :
  > Ces choix sont gardés avec le point : vous les retrouvez en rouvrant « Notes et images du diaporama… ». Une fois le point diffusé en
  > diaporama, ils sont ceux de la diffusion et se lisent seulement ; corrigez alors le diaporama diffusé dans « Documents »,
  > « Modifier dans Project OS » (ordre des diapositives, notes, texte).

## Questions pour le propriétaire

- (reprise de b3-notes, question 1, réponse attendue) Garder les notes et images du diaporama d'un point d'une fois sur l'autre ?
  Choix provisoire livré : oui, gardées avec le point et figées par la diffusion ; un « non » retire les deux commits de l'étape 2.

## Limites

- Q12 : aucun poste Windows ni PowerPoint réel joué ; fichiers relus par python-pptx, par les lecteurs du produit et convertis par
  LibreOffice.
- `docProps/app.xml` (nombre de diapositives, titres), `presProps` et `viewProps` ne sont pas mis à jour ; les renvois écrits dans le
  texte non plus (dit à l'écran).
- Notes recopiées à l'octet avec leurs relations : une image ou un graphique posé dans les notes est **partagé** entre l'original et la
  copie (non recopié).
- Un lien vers une diapositive retirée n'est contrôlé que depuis les diapositives gardées : posé dans des notes, une disposition ou un
  masque, il n'est pas refusé et la diapositive visée reste dans le paquet (atteinte par ce lien), hors de la liste des diapositives.
- Volume : les images des choix gardés (jusqu'à environ 6 Mio par point) passent par `report.update`, donc par l'opération journalisée
  et répliquée.
- Le fichier fabriqué des essais n'a ni masque de notes, ni `docProps` ; le diaporama du produit en a un masque de notes.

## Commits

`e7321ff51e20bb34b5157a4645033fe8ac29e112` (étape 1), `53d8a18e6bafacdd6a8a509a6f3d51a765716327` (étape 2, choix provisoire),
`82a109418d7f04e3b8511cdf7c27e4db0ec08914` (guide 08), `349d6c9ff28e9eaf41afa3dbc4e1e099bd74f122` (reprise, étape 1),
`5ffdcd2ec1155a633528209e7985690dc45fc921` (reprise, étape 2), `dbe35f68950ba713e2ce454b7b5b9fa5d5fa4d0d` (note et patch) ; relance 1 :
commit du code (étape 2) puis celui de cette note et du patch (hashs dans le message de fin).
