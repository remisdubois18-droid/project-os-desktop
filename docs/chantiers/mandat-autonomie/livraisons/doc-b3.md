# Livraison doc-b3 — Doc-B3 : note de cadrage, relevé et PV de mise en production aboutis depuis « Créer ce livrable » (L2.3-a, L2.3-l)

Branche `claude/mandat-doc-b3`, base `0b5c9fbb8`. Mandat D-288, Lot 2 · vague 3. Données fictives seulement.
Statut : **livré sur la branche, vérifié sous Linux (application construite)** ; pas encore intégré au produit assemblé ;
Windows et Word réel non vérifiés (Q12).

**Couverture (à reprendre telle quelle par la coordination)** :

| Ligne | Statut | Preuve |
|---|---|---|
| L2.3-a | couverte (Linux) | « Créer ce livrable » → note de cadrage préparée, générée, préremplie par les données du projet (nom, code, responsable, risques…) sur toutes les méthodes fournies ; sections libres « à rédiger », rédigées dans Project OS (U, I, E) |
| L2.3-l | couverte (Linux) | trois parcours d'écran, un par modèle : créer, éditeur ouvert d'office, tableau modifié, V2, DOCX et PDF, commentaire (E) ; mêmes gestes par l'API (I) |
| Constat hors tranche de doc-b2 (UC-42, espace d'équipe) | corrigé | relevé automatique sans droit « oui » : aucun appel, aucun refus au Journal (unit-web, E d'équipe sans exception) |

UC concernés : **UC-23** (copie du modèle générique associée volontairement à la méthode du projet), **UC-24** (liaison par le
nom, correspondances explicites, jamais remplacées ; « À rédiger » est une correspondance explicite, jamais reliée par le
nom), **UC-25** (document prérempli ; section « à rédiger » et valeur absente signalées, jamais inventées), **UC-26** précisé par
D-288/D-289 (le livrable généré s'ouvre et se complète dans Project OS), **UC-27** (V2 immuable, V1 conservée), **UC-28** (aucun
écart inventé pour une section rédigée ; une valeur reliée modifiée reste un écart proposé au report).

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Projet → onglet **Documents** → **Créer un livrable…** → **Créer ce livrable** : la **note de cadrage**, le **relevé de
   décisions** et le **procès-verbal de mise en production** aboutissent sur **les 36 méthodes fournies** (chaque type Document,
   essai unitaire : aucun reste, aucune erreur de publication).
2. Un emplacement **sans aucune donnée de même nom** dans la méthode est relié à **« À rédiger dans le document »**
   (`redaction.texte`) : toujours vide à la génération, marqué au nom de sa section (« [Valeur absente : À rédiger —
   contexte] », surligné ; même nom pour le titre du contrôle du DOCX), jamais une donnée du projet, jamais une valeur de référence (aucun écart, rien ne s'écrit vers le projet). Une **liste** sans type
   de même nom devient un **« Tableau à remplir dans le document »** (`@a_remplir`) : les colonnes du modèle, **aucune ligne**
   (« Aucun élément »). Exemples vérifiés : note de cadrage sur Services 2.2.0 (contexte, besoin, objectifs… « à rédiger » ;
   risques repris) ; relevé sur Agile 1.0.0 (responsable « à compléter », décisions reprises) ; PV de mise en production sur
   Agile 1.0.0 (deux tableaux à remplir ; décision, date, signataires, réserves « à rédiger »).
3. Après **Générer**, le document est sélectionné et son **éditeur natif s'ouvre d'office** (le seul `NativeEditor` de
   `DocumentView`, même garde que le bouton) : phrase « « … » est généré et ouvert ci-dessous dans Project OS. Pour rédiger les
   sections « À rédiger — … » et compléter les valeurs signalées « [Valeur absente : …] », cliquez « Modifier dans Project OS »
   dans l'éditeur ci-dessous, juste au-dessus du texte du document, puis enregistrez une nouvelle version. » ; pendant cette
   ouverture d'office, le bouton de même nom de la barre de la page (sans effet sur l'éditeur déjà ouvert) n'est pas proposé :
   le seul « Modifier dans Project OS » à l'écran est celui de l'éditeur, qui passe en modification (`data-native-mode="edit"`) ;
   éditeur fermé, le bouton de la page revient ; rédaction, **Ajouter une ligne** au tableau, **Enregistrer comme version 2** ;
   exports DOCX (à l'identique) et PDF (impression interne) ; commentaire sur la page. Le **compte rendu de génération** nomme les
   sections à rédiger à part (« 13 sections à rédiger dans le document (marqueur surligné « À rédiger ») : contexte, besoin, … »),
   et la liste « valeurs absentes signalées » ne garde que les données vraiment manquantes (colonne « Absentes » des versions :
   « N (+13 à rédiger) »).
4. Le geste **s'arrête encore, avant toute écriture**, nommé, quand une donnée de même nom existe mais ne peut pas être reprise
   seule (plusieurs données de ce nom ; saisie réservée à une personne dont la donnée de même nom n'est pas un champ du
   document ; tableau dont une colonne ne se relie pas), ou quand la personne a **déjà associé sa propre copie** non publiée et commencé à la relier :
   phrase « « … » ne peut pas être préparé seul pour la méthode du projet : ces champs à remplir demandent votre choix … Rien n'a
   été écrit ni généré, et aucune valeur n'a été inventée. … (à une donnée, ou à « À rédiger dans le document » pour une section
   que vous rédigerez), puis relancez « Créer ce livrable ». » ; liens de la personne intacts.
6. **Relance après coupure** (relecture R1) : si le geste est interrompu entre l'association de la copie et l'enregistrement de
   ses liens, la relance reprend cette copie associée **sans aucun lien**, la relie (par le nom, sinon « à rédiger ») et la
   publie : aucune seconde copie, aucun arrêt demandant de relier 13 sections à la main.
5. Espace d'équipe : ouvrir l'onglet Documents ou revenir dans la fenêtre avec un compte qui n'a pas le droit « oui » de relever
   le projet n'appelle plus `documents.syncExternal` (garde du commit SD `cb6a028d9` reprise à la ligne près, accord PA-4) :
   aucun refus au Journal. Le bouton « Vérifier les fichiers modifiés » est inchangé (le noyau décide).

## Choix de la session, à confirmer

1. **`redaction.texte` toujours absente**, hors des valeurs de référence (`values`) : aucun écart, aucune écriture vers le
   projet ; elle reste dans `missing` (signalée « à rédiger » au compte rendu de génération). Non bloquante (Q23).
2. **`@a_remplir` sans ligne inventée** : aucune ligne, même si des éléments existent ; chaque colonne reliée à `redaction.texte`
   (contrôle des colonnes partagé avec « Étapes du projet », une seule règle).
3. **Repli seulement sans donnée de même nom** : ambiguïté, saisie humaine dont la donnée de même nom n'est pas un champ du
   document, liste à moitié reliée → arrêt (jamais le repli à leur place).
4. **Saisies humaines** (décision, date, signataires, réserves) : un champ du document s'il existe, sinon « à rédiger » ; jamais
   le projet ni la génération (garde `HUMAN_SLOTS` inchangée).
5. **Copie de la personne jamais complétée par le repli** : le repli ne vaut que pour la copie que le geste prépare ; la
   reprise par le nom d'une copie non publiée (comportement de Doc-B2) est gardée telle quelle. Relecture R1 : une copie
   associée (même méthode, même type Document, non publiée) dont le brouillon n'a **aucune** correspondance est tenue pour
   préparée par le geste (cas d'un geste coupé entre `associateTemplate` et `setBindings`) : rien à préserver, le repli
   s'applique. Conséquence assumée : une copie que la personne a associée elle-même sans encore rien relier est aussi
   complétée (liens visibles et modifiables dans « Modèles de documents », réversible).
6. **Relevé de décisions abouti sans `chef_projet`** (responsable « à rédiger »).
7. **Éditeur ouvert d'office seulement après « Créer ce livrable »** (`openNative`, prop facultative ; sans elle, rien ne
   change). Le document resélectionné plus tard dans la même session d'onglet rouvre l'éditeur (état « généré » gardé).
8. **Relevé automatique seulement avec le droit « oui »** (« selon l'élément » : pas de relevé automatique, prudence de
   `callIfAllowed`).
9. **« Régénérer » ne reprend pas les sections rédigées** (elles restent dans la version enregistrée ; dit au guide).
10. Relecture R2 : le libellé de la correspondance posée par le geste nomme l'emplacement (`redactionLabel(slot)`, « À rédiger
    — contexte ») : marqueur du document, titre du contrôle du DOCX (`w:alias`) et compte rendu disent laquelle. Le nom est
    celui de l'emplacement du modèle (`criteres_reussite`), comme dans la phrase d'arrêt et « Modèles de documents ». Une
    correspondance choisie à la main dans « Modèles de documents » garde le libellé du catalogue (« À rédiger dans le
    document ») ; le compte rendu la range quand même parmi les sections à rédiger (par son motif) et la nomme par son
    emplacement.
11. Q2 : PDF interne seulement ; Q8 : signataires saisis, aucune signature ; Q12 : Windows et Word réel non joués ; Q18 : le
    commentaire porte sur la version, pas sur un passage.
12. Relecture R3 : pendant l'ouverture d'office, le bouton « Modifier dans Project OS » de la barre de la page est masqué (il
    n'y ferait rien : même clé, mode lecture gardé) ; dès que l'éditeur est fermé ou montre une autre version, il revient.
    Faire passer ce bouton en modification demanderait une prop de `NativeEditor.tsx` (non attribué) : non retenu.

Expression_Besoin n'est pas réintroduit ; aucune règle Exempleville ; aucune décision ni validation à la place d'une personne.

## Fichiers

- `src/core/documents/sources.ts` (ajouts à la fin) : `REDACTION_SOURCE`, `FILL_LIST`, `isRedactionSource` ; entrées du catalogue
  (valeur simple, groupe « Rédaction » ; liste « Tableau à remplir dans le document ») ; `checkScalarSource` l'accepte ;
  `checkList` sur le modèle de `@etapes` (colonnes : `checkReservedColumns`, partagée avec `checkPhasesList`, comportement
  inchangé) ; `resolveScalar` toujours absente ; `buildRenderModel` : marqueur, `missing`, pas de `values` ; liste sans ligne.
  Relecture R2 : `redactionLabel(slot)` (libellé « À rédiger — <emplacement> ») et `isRedactionMissing` (valeur absente du
  compte rendu qui est une section à rédiger, reconnue par son motif).
- `src/core/documents/auto-bindings.ts` : `namesOf` ne rend aucun nom pour « À rédiger ».
- `src/core/documents/library-deliverables.ts` : repli dans `proposeDeliverableBindings` (option `redaction`, vrai par défaut),
  champ `redacted` ; liste à remplir écartée de la liaison par le nom. Catalogue des modèles inchangé. Relecture R2 : libellé
  par section (`redactionLabel`).
- `src/renderer/features/documents/create-deliverable-steps.ts` : `prepared` (copie préparée par le geste) commande le repli des
  deux propositions ; phrase `remainingMessage` adaptée. Relecture R1 : `prepared = detail === null || existing.length === 0`
  (copie associée sans aucune correspondance = geste coupé).
- `src/renderer/features/documents/CreateDeliverableDialog.tsx` : phrase d'introduction et commentaire d'en-tête.
- `src/renderer/features/documents/DocumentView.tsx` : prop facultative `openNative` (état initial `{ documentId, auto: true }`,
  rendu soumis à `nativeAllowed`, la garde du bouton, désormais nommée une fois). Relecture R2 : compte rendu de génération
  (sections à rédiger nommées à part, `data-testid="documents-to-write"` ; « valeurs absentes signalées » sans elles ; colonne
  « Absentes » « N (+M à rédiger) »). Relecture R3 : bouton `document-native` masqué pendant l'ouverture d'office.
- `src/renderer/features/documents/DocumentsTab.tsx` : `openNative` au livrable généré ; phrase ; garde du relevé (import
  `permissionFor` ajouté à l'import existant de `../../components/permissions`, la branche SD l'importe sur sa propre ligne :
  à fusionner en une seule à l'intégration de SD). Relecture R3 : phrase du bandeau vers le bouton de l'éditeur.
- `docs/guide/08-documents-modeles.md` : limite du paragraphe Doc-B1 mise à jour ; paragraphe Doc-B2 sans sa phrase d'arrêt
  devenue fausse ; paragraphe Doc-B3 (avec sa mention d'état en italique) ; relecture : marqueur nommé, sections à rédiger
  du compte rendu, bouton « Modifier dans Project OS » de l'éditeur, copie associée sans aucun lien reprise par le geste.
- Essais nouveaux : `tests/unit/mandat-doc-b3-livrables.test.ts` (14), `tests/integration/mandat-doc-b3-livrables.test.ts` (5),
  `tests/unit-web/mandat-doc-b3-releve.test.ts` (3), `tests/e2e/mandat-doc-b3-livrables.spec.ts` (4).
- Essais recalés : `tests/unit/mandat-doc-b2-livrables.test.ts` (l.45-67, 119-133 : la saisie humaine accepte aussi « à
  rédiger », 135-137 ; l.88-99 reste vrai sans changement), `tests/integration/mandat-doc-b2-livrables.test.ts` (l.116-133 :
  arrêt d'avance éprouvé sur une saisie humaine de même nom hors du document ; l.230-233 : droits lus sans trace), e2e doc-b2
  (l.70-81 : note de cadrage préparée puis génération annulée ; exception `documents.syncExternal` retirée), `bao13-sources-etapes`
  (l.64-73, 84-86), `documents.test.ts` (l.206), `documents-releve` (`permissionFor` simulé à « oui »). Relecture R3 : e2e
  doc-b2 (l.100-104 et 137-139 : plus de clic sur `document-native`, absent pendant l'ouverture d'office ; `data-native-mode`
  « edit » vérifié après `native-start`).

Aucun contrat changé (types inchangés : `SourcePath` est une chaîne, `typeKey` aussi), aucune migration, aucune bibliothèque
nouvelle. `documents/service.ts` non touché : l'intégration ne montre aucun écart (`documents.divergences` sans ligne en V1 et
en V2), le passage conditionnel dans `compare` n'est pas demandé.

## Vérifications exécutées (Linux, 2026-12-07)

| Preuve | Commande | Résultat |
|---|---|---|
| U + I + unit-web rouges sur la base | copie de `0b5c9fbb8` (`git archive`, lien `node_modules`, copies `build/one`, `build/access`, `build/sheetjs`) + les essais nouveaux ; `flock …/verrou-vitest.lock npx vitest run tests/unit/mandat-doc-b3-livrables.test.ts tests/integration/mandat-doc-b3-livrables.test.ts tests/unit-web/mandat-doc-b3-releve.test.ts` | 15 échecs sur 20 : sources inconnues (11 U) ; note de cadrage et PV MEP en arrêt sur Services 2.2.0 et Agile 1.0.0, accès limité (3 I) ; `syncExternal` appelé malgré « non » (1 unit-web). Restent verts sur la base, comme attendu : `autoBind` (aucune source à exclure), Expression_Besoin, la copie de la personne (déjà en arrêt), deux cas unit-web inchangés |
| E rouge sur la base | même copie, `flock …/verrou-e2e.lock sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-b3-livrables.spec.ts --trace off'` | 4 échecs sur 4 : phrase d'arrêt, le dialogue « Créer un livrable » reste ouvert. `native-editor` absent et refus au Journal : prouvés rouges par les mutations M8 et M7 ci-dessous (la base s'arrête avant) |
| Verts | `flock …/verrou-vitest.lock npx vitest run` des trois fichiers ; e2e de la spec (même commande, arbre de la branche) | 20 réussites ; 4 réussites |
| Voisins vitest | `flock …/verrou-vitest.lock npx vitest run` sur 57 fichiers (documents (unit, intégration), documents-natif, documents-access, documents-releve(-projet), documents-modele-diffusion, documents-version-cedee, bao13-*, bao14-*, b2-relier-auto, doc-b1-modeles, mandat-doc-* (b2, b3, c, h-fusion), sd-liaisons-sans-emplacement, b3-reprise-*, cr-modele-sources, check-boundaries, a2-onglet-documents, a2-modele-exemple*, sm17-ecrans-documents, b2-mots-modeles, onglets-projet-garde, sm19-ecrans-modele) | 617 réussites |
| Voisins e2e | `flock …/verrou-e2e.lock sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` mandat-doc-b3, mandat-doc-b2, documents-natif-pv, mandat-doc-c, mandat-doc-h-fusion, doc-b1-modeles, bao13-modeles-livrables, sm19-modele-document, documents, documents-exemple, a2-documents-premier-projet, b1-visionneuse, b2-modeles-champs `--trace off'` | 35 réussites, 1 sauté (LibreOffice absent, sur la base aussi) |
| Types, gardes, guide | `flock …/verrou-vitest.lock npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` ; `node docs/guide/verifier-guide.mjs` | sans erreur ; conformes ; aucun chevauchement ; aucun message sur le guide 08 (trois messages sur le guide 04, présents sur la base) |

### Mutations (rouge, puis restaurée)

| Mutation | Règle visée | Résultat |
|---|---|---|
| M1 texte vide (`resolveScalar` rend `''`) | toujours absente | 5 échecs (U 2, I 3) |
| M2 valeur gardée (`values` de « à rédiger ») | jamais une valeur de référence | 3 échecs (U 1, I 2 : écarts en V2) |
| M3 exclusion d'`autoBind` retirée | jamais reliée par le nom | 1 échec U |
| M4 saisie reliée au projet (garde `HUMAN_SLOTS` neutralisée) | saisies humaines | 1 échec U |
| M5 repli sur la copie de la personne (`prepared = true`) | copie jamais complétée | 1 échec I. Constat : la mutation du seul premier appel survivait (la seconde proposition, sans repli, arrêtait quand même) ; les deux appels lisent désormais la même variable |
| M6 ligne inventée (lignes du tableau à remplir prises dans les éléments) | sans ligne | 1 échec U |
| M7 garde du relevé retirée | relevé selon le droit | 1 échec unit-web ; E d'équipe rouge (3 refus `documents.syncExternal` au Journal) |
| M8 `openNative` ignoré (état initial nul) | éditeur ouvert d'office | E rouge (4 parcours : `native-editor` 0 au lieu de 1) |
| M9 second éditeur (deuxième `NativeEditor` quand `auto`) | un seul éditeur | E rouge (4 parcours : 2 au lieu de 1) |
| M10 (relecture) `isRedactionMissing` toujours faux | sections à rédiger nommées à part | 2 échecs (U 1, I 1) ; E rouge (note de cadrage : « 13 sections à rédiger dans le document » absent) |
| M11 (relecture) bouton de la page gardé pendant l'ouverture d'office | un seul « Modifier dans Project OS », celui de l'éditeur | E rouge (4 parcours : `document-native` 1 au lieu de 0) |

Panne couverte : coupure entre l'association et les liens (relance reliée et publiée, relecture R1), donnée de même nom
inutilisable (arrêt d'avance, rien écrit, relance pareille), copie de la personne (arrêt,
liens intacts), droits manquants (phrase, aucune copie, aucun refus). Accès limité : intégration (compte qui ne lit pas les
risques : `FORBIDDEN generation_unread` sans le titre caché, rien écrit ; compte qui lit le projet, les documents et les risques,
pas les décisions ni les étapes : la note se génère, « à rédiger » n'exige aucune lecture de plus ; compte sans écriture des
modèles : phrase de `deliverableRights`, aucune copie, aucun refus) ; e2e d'équipe (Lou lit tout sans écrire : zéro
`access_denial`, sans exception). Suite complète non rejouée.

### Reprise après relecture indépendante (R1, R2, R3 : trois réserves, toutes jugées justes et corrigées)

| Réserve | Constat vérifié | Correction | Essai rouge d'abord |
|---|---|---|---|
| R1 relance après coupure | juste : copie associée sans lien prise pour celle de la personne, arrêt sur 13 sections | `prepared = detail === null \|\| existing.length === 0` (`create-deliverable-steps.ts`) ; l'essai M5 (copie de la personne avec un lien) reste vert | I « panne : coupure entre l'association de la copie et ses liens » (`setBindings` rejeté une fois : premier essai `coupure simulée`, relance `ok: true`, même copie, publiée, note générée) : **rouge** sur `2906a3779` (relance `{ ok: false, remaining: [13 sections] }`), vert après |
| R2 compte rendu sans nom de section | juste : 13 lignes « À rédiger dans le document — À rédiger dans le document », `w:alias` identique | libellé par section `redactionLabel(slot)` (« À rédiger — contexte ») ; compte rendu de `DocumentView` : sections à rédiger nommées à part, valeurs absentes sans elles, colonne « Absentes » « N (+M à rédiger) » | U « relecture R2 » et I note de cadrage (marqueur nommé, 13 libellés distincts, `isRedactionMissing`) : **rouges** sur `2906a3779` ; E note de cadrage (`documents-to-write`, aucune « À rédiger » dans `.documents-missing`) : rouge sous M10 |
| R3 bouton sans effet | juste : `document-native` garde la clé « derniere », mode « read » | bandeau reformulé vers le bouton de l'éditeur ; bouton de la page masqué pendant l'ouverture d'office (revient éditeur fermé) ; e2e : `data-native-mode="edit"` après `native-start` | E doc-b3 (4 parcours) et doc-b2 (relevé) **rouges** sur `2906a3779` (bandeau ; `document-native` présent) ; rouges sous M11 |

| Preuve | Commande | Résultat |
|---|---|---|
| Rouges sur la tranche avant correction | fichiers source de `2906a3779` remis par `git show HEAD:<chemin>` (sources.ts : deux exportations factices ajoutées pour charger les essais), puis restaurés ; `flock …/verrou-vitest.lock npx vitest run tests/unit/mandat-doc-b3-livrables.test.ts tests/integration/mandat-doc-b3-livrables.test.ts` ; `flock …/verrou-e2e.lock sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-b3-livrables.spec.ts tests/e2e/mandat-doc-b2-livrables.spec.ts --trace off'` | vitest 5 échecs sur 19 (R1 1, R2 4) ; e2e 5 échecs sur 6 (seul l'e2e d'équipe de doc-b2 reste vert). Sur la base `0b5c9fbb8`, ces essais sont rouges a fortiori (fonction absente : arrêt de la note de cadrage, cf. tableau ci-dessus) |
| Verts | mêmes vitest + `tests/unit-web/mandat-doc-b3-releve.test.ts`, doc-b2 (unit, intégration) | 43 réussites (5 fichiers) |
| Voisins vitest | `flock …/verrou-vitest.lock npx vitest run` sur les 83 fichiers `documents*`, `bao13*`, `bao14*`, `b2-relier*`, `doc-b1*`, `mandat-doc*`, `sd-liaisons*`, `b3-reprise*`, `cr-modele*`, `check-boundaries`, `a2-onglet-documents`, `a2-modele-exemple*`, `sm17-ecrans-documents`, `b2-mots-modeles`, `onglets-projet-garde`, `sm19-ecrans-modele` (unit, intégration, unit-web) | 943 réussites |
| E2e de la tranche et voisins | `flock …/verrou-e2e.lock sh -c 'node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` mandat-doc-b3, mandat-doc-b2, documents, documents-exemple, formats, documents-natif-pv, mandat-doc-h-fusion, bao13-modeles-livrables, bao14-recette `--trace off'` | 21 réussites |
| Types, gardes | `flock …/verrou-vitest.lock npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` ; `node docs/guide/verifier-guide.mjs` | sans erreur ; conformes ; aucun chevauchement ; guide 08 : seul le message « images/l02-formats.webp n'est plus produite » (capture d'une autre tranche absente de `test-results/screens` dans cet arbre, sans lien avec le texte touché) |

Suite complète toujours non rejouée.

## Limites et points ouverts

- **Libellés de l'éditeur natif** (`NativeEditor.tsx`, non attribué) : une section « à rédiger » est un paragraphe marqué
  « Paragraphe N (valeur reliée) » avec le badge « reliée à la donnée » (le contrôle du document reste en place) ; c'est
  inexact pour « À rédiger ». Passage proposé : quand le lien porte la source `redaction.texte` (ou `isRedactionSource`), dire
  « Paragraphe N (à rédiger) » et ne pas montrer le badge.
- **Marqueur du document** (`wordml.ts`, non attribué) : « [Valeur absente : À rédiger — contexte] » depuis la relecture R2
  (nommé, mais toujours préfixé « Valeur absente »). Une formulation propre (« [À rédiger : contexte] ») demanderait un passage
  dans `wordml.ts`, `odf.ts` et `rtf.ts` (marqueur reconnu à la relecture) ; non demandé.
- **Notification et Journal de la génération** (relecture R2, fichiers non attribués) : la notification de « Générer »
  (`GenerateDialog.tsx` l.185, `MOTS.valeursAbsentes(g.report.missing.length)`) et le résumé du Journal
  (`src/backend/modules/documents/service.ts` l.3452-3459, `missingCount`) comptent encore les sections à rédiger parmi les
  « valeurs absentes signalées » (« 14 valeurs absentes signalées » pour la note de cadrage sur Services 2.2.0). La page du
  document (compte rendu, colonne « Absentes ») les distingue désormais. Passage proposé ci-dessous.
- « Modèles de documents » (`TemplateView`, non modifié) propose désormais, par le catalogue, « À rédiger dans le document » et
  « Tableau à remplir dans le document » dans ses listes de données (changement visible, dit au guide).
- Windows et Word réel : ouverture du DOCX produit non vérifiée (Q12).
- Q23 (section « à rédiger » visée) : non bloquante ici, choix prudent et réversible.

## Passages demandés à la coordination (fichiers non attribués, non touchés)

- `docs/CONTRACTS.md` § 8, une ligne : « Sources des documents (Doc-B3) : ajout de la valeur simple `redaction.texte` (« À
  rédiger dans le document », toujours absente, jamais une valeur de référence) et de la liste réservée `@a_remplir` (« Tableau
  à remplir dans le document », sans ligne), à la fin de `documents.sources` ; aucun type changé. »
- `src/core/contracts/api/documents.ts` l.156 (commentaire facultatif de `ListBinding.typeKey`) : « …, ou liste réservée
  `@etapes` (…) ou `@a_remplir` (« Tableau à remplir dans le document », Doc-B3 : aucune ligne, colonnes `redaction.texte`) ».
- Intégration de la branche SD (`origin/claude/chantier-sd-documents`) : la garde de `syncExternalChanges` est déjà en place (ligne
  identique) ; garder un seul import de `permissionFor`.
- Relecture R2, notification de génération : `src/renderer/features/documents/GenerateDialog.tsx` l.185, remplacer
  `${g.report.missing.length ? ` — ${MOTS.valeursAbsentes(g.report.missing.length)}` : ''}` par un compte séparé avec
  `isRedactionMissing` (`src/core/documents/sources.ts`) : « — N valeurs absentes signalées » (sans les sections) puis, s'il y
  en a, « — M sections à rédiger ». Même séparation, au choix de la coordination, pour le résumé du Journal
  (`src/backend/modules/documents/service.ts` l.3452-3459 ; `missing` des données de l'événement inchangé pour la
  compatibilité, ou un champ `toWrite` ajouté).
- Après l'intégration de doc-b3 : les cinq lignes de X-S (sélection de la version trouvée) dans `DocumentsTab.tsx` /
  `DocumentView.tsx`.

### Phrases du guide pour la coordination

Aucune (seul le guide 08 est touché, par cette tranche).
