# Chantier D — Documents : modèles, génération, versions, divergences

- **Branche** : `claude/chantier-d-documents` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-23, UC-24, UC-25, UC-26, UC-27, UC-28 ; étape « document » du parcours transversal 1 ; UC-06 pour la
  provenance « import » de `documents.importFile` (demande H-3, relance 3)
- **Dépend de** (lecture seule) : objets et workflows du noyau (`items.*`), méthodes (`methods.*`), fichiers de
  l'espace (`files/`), `shell.openPath` (restreint à l'espace), utilitaire ZIP partagé `src/backend/util/zip.ts`

## Principes (décidés par la coordination)

- **Un document géré est un objet** d'un type de trait `document` : même identifiant dans les listes, l'historique,
  le cockpit ; son **statut documentaire est le workflow du type** (ex. Brouillon → À valider → Validé), configuré dans
  la méthode et jamais codé. Le module stocke les compléments : versions de fichier, modèle d'origine, correspondances.
- **Aucun format propriétaire imposé aux données** (UC-23) : les données restent dans l'espace ; le format des modèles
  est une **hypothèse réversible** : DOCX d'abord (arbitrage A4 ouvert), derrière une interface d'adaptateur permettant
  d'ajouter d'autres formats (ODT, Markdown…).
- **Rien n'est inventé** (UC-25) : une valeur absente est signalée dans le document et dans le compte rendu de
  génération ; **aucune correction silencieuse** (UC-28) : une divergence est présentée avec sa provenance, l'humain
  choisit (mettre à jour la donnée par le noyau, ou régénérer le document).
- Une **version validée reste consultable** ; une nouvelle version ne remplace jamais l'ancienne (UC-27).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/documents.ts` (méthodes `documents.*`)
- `src/core/documents/**` (logique pure : chemins de données, correspondances, validation, rendu du contenu)
- `src/backend/modules/documents/**` (tables `document_*`, fichiers sous `files/documents/`)
- `src/renderer/features/documents/**`
- `tests/unit/documents*.test.ts`, `tests/integration/documents*.test.ts`, `tests/e2e/documents.spec.ts`,
  modèles de test sous `tests/fixtures/documents/`
- `docs/chantiers/D-documents.md`
- `package.json` / `package-lock.json` uniquement pour une bibliothèque DOCX **après revue de licence consignée**
  (licence permissive ; préférer l'utilitaire ZIP partagé et un traitement XML maîtrisé si c'est raisonnable)

## Résultats attendus

1. **Modèles** (UC-23) : importer un fichier modèle, le prévisualiser (liste des emplacements détectés, rendu avec des
   données d'exemple), le versionner (versions immuables), le rattacher à une méthode et à un type de document
   (tables du module ; pas de modification du contrat de méthode : demande au coordinateur si nécessaire).
2. **Correspondances** (UC-24) : chaque emplacement du modèle est relié explicitement à une donnée (projet, champ de
   projet, champ de l'objet document, liste d'objets d'un type : tableau d'actions, de décisions…). Validation :
   un champ supprimé ou renommé dans une version de méthode est **détecté avant publication** du modèle et signalé
   pour la migration de méthode (`documents.validateBindings`).
3. **Génération** (UC-25) : document prérempli depuis les données de référence ; valeurs absentes signalées (dans le
   document et dans un rapport), jamais inventées ; nouvelle version du document.
4. **Ouverture** (UC-26) : ouvrir la version avec l'éditeur du poste (`shell.openPath`) ; au retour, détecter la
   modification (empreinte) et l'enregistrer comme nouvelle version (source « modifiée hors application »).
5. **Statut, version, recherche, archivage** (UC-27) : statut par le workflow du noyau ; historique des versions ;
   recherche (titre, statut, texte du document) ; archivage.
6. **Divergences** (UC-28) : relire les valeurs d'un document (les emplacements doivent donc rester repérables après
   génération, ex. contrôles de contenu balisés) et présenter les écarts avec la donnée de référence et leur provenance.
7. **Onglet « Documents »** du projet (si la méthode a un type de trait `document`) et section d'espace pour les
   modèles si utile.

## Critères de validation

- Unitaires : résolution des chemins de données, validation des correspondances (champ supprimé/renommé), rendu,
  relecture et comparaison.
- Intégration : modèle → correspondances → génération (valeur absente signalée) → modification externe simulée
  (fichier réécrit) → nouvelle version détectée → divergence détectée → versions précédentes intactes ; persistance
  après réouverture.
- e2e `documents.spec.ts` : méthode de test avec un type « Note » (trait `document`) créée par l'API ; importer un
  modèle DOCX (dialogue simulé) → générer pour un projet → le document apparaît avec son statut et sa version →
  simuler une modification externe → nouvelle version et divergence affichées → changer le statut par le workflow →
  fermer/relancer : tout est conservé.
- Le DOCX généré s'ouvre sans erreur (vérifier au minimum la structure ZIP/XML et relire le texte généré).
- `npm run verify` et `npm run licenses` verts.

## Réalisation (état au 2026-09-26)

### Syntaxe des modèles (hypothèse réversible, DOCX d'abord)

- `{{nom}}` dans le texte (corps, en-têtes, pieds de page, notes) : emplacement simple. Lettres, chiffres, « _ ».
- `{{liste.colonne}}` dans une **ligne de tableau** : la ligne est répétée pour chaque objet de la liste (une seule
  liste par ligne) ; liste vide → une ligne « Aucun élément ».
- Word découpe souvent un texte en plusieurs « runs » (correcteur, mise en forme) : l'emplacement est reconstitué sur
  le paragraphe ; la mise en forme du premier caractère est conservée.
- Syntaxe invalide (`{{mal formé}}`, liste hors tableau, usage mixte) : signalée à l'import et **bloque la publication**.
- À la génération, chaque emplacement devient un **contrôle de contenu Word balisé** (`pos:nom`,
  `pos:liste[A-12].colonne`) : il reste repérable après modification dans Word (relecture des divergences, UC-28).
- Valeur absente : marqueur visible et surligné `[Valeur absente : <libellé>]` dans le document, et ligne du compte
  rendu avec son motif (« Donnée non renseignée », « Champ absent de la méthode… ») ; jamais de valeur inventée.
- Formats `.docx` et `.dotx` (un modèle `.dotx` produit un `.docx`). Aucune dépendance : utilitaire ZIP partagé +
  analyseur XML maîtrisé (`src/core/documents/xml.ts`, refus des DTD, donc aucune entité externe). D'autres formats
  s'ajoutent en implémentant `DocumentFormatAdapter` (`src/backend/modules/documents/docx.ts`).

### Sources de données (correspondances explicites)

`project.name|code|description|method`, `project.fields.<clé>`, `doc.ref|title|state`, `doc.fields.<clé>` (l'objet
document), `generation.date|author|version` ; listes : tout type d'objet de la méthode (hors le type de document), filtre
tous / ouverts / terminés ou annulés, colonnes `ref`, `title`, `state`, `fields.<clé>`. Chaque correspondance garde le
**libellé** de sa source : un champ dont la clé a disparu mais dont le libellé existe sous une autre clé est signalé
« semble avoir été renommé en … », avec une suggestion appliquée **seulement** par un clic humain.

### Modèle de données (`documents.0001_init`)

| Table | Rôle | Immuabilité |
|---|---|---|
| `document_templates` | Modèle : nom, méthode, type de document, format, archivage | — |
| `document_template_versions` | Fichier (`files/documents/modeles/<id>/vN-…`), emplacements, problèmes, correspondances, version de méthode validée | Version publiée figée (déclencheurs), fichier en lecture seule |
| `document_details` | Compléments de l'objet document : modèle d'origine, copie de travail, archivage | — |
| `document_versions` | Versions de fichier (`files/documents/<doc>/versions/vN-…`) : origine, empreinte SHA-256, correspondances et valeurs de référence au moment de la génération, compte rendu, texte (recherche), état du document à la création | Jamais modifiées ni supprimées (déclencheurs), fichiers en lecture seule |

Copie de travail : `files/documents/<doc>/<réf> <titre>.docx`, seul fichier ouvert en modification dans l'éditeur du poste.
Au retour dans l'application (focus de la fenêtre, bouton « Vérifier les fichiers modifiés », ou avant toute
régénération/import), une empreinte différente de la dernière version crée une **version « modifiée hors
application »** : rien n'est perdu ni écrasé. Depuis la relecture croisée du 2026-10-16 : seul le relevé automatique
au retour (`documents.syncExternal` avec `automatic: true`) admet l'empreinte mémorisée d'une copie dont l'identité
n'a pas bougé ; le bouton et « Relire » relisent chaque copie en entier ; un document refusé (OneNote) n'arrête plus le
relevé des autres ; une copie de travail est bornée à 50 Mo (`MAX_DOCUMENT_BYTES`, comme l'import). Statut documentaire = workflow du type (écrit par le noyau, fiche de
l'objet) ; « version validée » = dernière version en place quand le document est entré dans un état de catégorie
`done` (d'après l'historique des transitions).

### Divergences (UC-28)

Comparaison à trois points : valeur relue dans le document, valeur au moment de la génération, donnée de référence
actuelle. Natures : modifiée dans le document, donnée de référence modifiée, modifiées des deux côtés, emplacement
retiré, ligne sortie de la liste, ligne à ajouter. Chaque écart porte sa **provenance** (« Champ « Objectif » du projet
PRJ « Refonte intranet » », « Titre de A-1 « … » »). Choix humain : « Reporter dans la donnée » (conversion sûre selon
le type de champ, écriture par `projects.update` / `items.update` avec contrôles de la méthode, événement
`documents.divergence_applied`) ou régénérer le document. Non reportables (motif affiché) : référence, statut (passe par
une transition), méthode, données de génération, références d'objet, valeurs non convertibles.

## Demandes au coordinateur

- **D-1 — Type de document dans une méthode fournie.** Aucune méthode fournie n'a de type de trait `document` :
  l'onglet « Documents » n'apparaît qu'après ajout d'un tel type dans le Studio. Proposition : une nouvelle version de
  `builtin.simple` (et/ou `builtin.phases`) avec un type générique « Document » (préfixe `DOC`, champ « Rédacteur »,
  workflow **exemple modifiable** Brouillon → À valider → Validé). Point d'attention (`DECISIONS.md`) : les statuts
  historiques de l'application actuelle ne doivent pas devenir universels ; à trancher par la coordination.
- **D-2 — Libellé du trait dans le Studio.** `features/studio/labels.ts` affiche « Document (réservé) » : le trait est
  désormais exploité ; proposer « Document géré (module Documents) ».
- **D-3 — Impact documentaire d'une nouvelle version de méthode.** `documents.checkMethodVersion({ methodKey, version })`
  liste, pour une version de méthode (brouillon compris), les modèles publiés dont une correspondance casse (champ ou
  type supprimé/renommé, avec suggestion). À afficher dans le Studio avant publication et dans l'écran de migration de
  projet (UC-14), sans dépendance de module (appel d'API depuis l'interface).
- **D-4 — Documentation partagée.** Ajouter le module `documents` dans `ARCHITECTURE.md` §7 bis (tables `document_*`,
  fichiers sous `files/documents/`, versions et fichiers en lecture seule, événements `document` / `document_template`
  avec `data.summary`) ; dans `DEPENDENCIES.md`, ligne « Documents DOCX » : **aucune dépendance adoptée** (utilitaire
  ZIP partagé + XML maîtrisé) ; contrat `documents.*` (23 méthodes) au journal de `CONTRACTS.md`.
- **D-5 — Libellés d'historique du module.** Entités `document` (id = objet document, affiché dans l'historique de
  l'objet) et `document_template` (projet nul, visible dans le journal) : vérifier leur libellé dans le journal
  (comme E-2).
- **D-6 — Messages d'erreur de l'utilitaire ZIP.** `util/zip.ts` parle de « sauvegarde » dans ses messages ; le module
  Documents les reformule, mais un paramètre de libellé (ou des messages neutres) éviterait ce contournement.

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — **Étape 1 (backend + logique pure)**. Base vérifiée verte (`npm run verify` : 10 e2e). Fait : contrat
  `documents.*` (23 méthodes), logique pure `src/core/documents/` (analyseur XML maîtrisé, emplacements `{{nom}}` /
  `{{liste.colonne}}` reconstitués sur des runs découpés, rendu en contrôles de contenu balisés `pos:…`, relecture,
  sources de données, validation des correspondances avec suggestion de renommage, conversions), adaptateur DOCX sur
  l'utilitaire ZIP partagé, migration `documents.0001_init`, service complet. Vérifié : `npx vitest run
  tests/unit/documents.test.ts tests/integration/documents.test.ts` → 15 + 12 tests verts ; relecture indépendante de
  4 DOCX générés (modèle construit et modèle issu d'un paquet Word réel, avant et après modification) par python-docx
  1.2 + lxml (outil local non distribué) : ZIP intègre, XML bien formé, contrôles relus. LibreOffice est présent dans
  le conteneur mais refuse de charger tout fichier (« source file could not be loaded ») : non utilisé.
  Reste : interface (section Modèles, onglet Documents), e2e, documentation.
- 2026-09-26 — **Étape 2 (interface + e2e)**. Section « Modèles de documents » et onglet « Documents » ;
  `tests/e2e/documents.spec.ts`. Vérifié : `node scripts/run-e2e.mjs tests/e2e/documents.spec.ts` → 1 passé ;
  `npm run verify` → 21 fichiers / 194 tests + 11 e2e verts.
- 2026-09-26 — **Étape 3 (fusions de la coordination)**. Fusion de `origin/claude/cool-curie-c6snmd` (phases, clôture,
  chantier E) puis de `7c61495` (onglets regroupés) : tests adaptés (`Item.phase`, `Project.currentPhase`,
  `projects.close`). Test d'intégration ajouté : sauvegarde puis restauration d'un espace contenant des documents.
  Vérifié : `npm run verify` → 27 fichiers / 247 tests + 16 e2e verts ; `npm run licenses` → OK.

- 2026-09-26 — **Relance** : fusion de l'assemblage `61b6a3c` ; 2 défauts reproduits puis corrigés (emplacements non
  remplaçables ignorés en silence ; nouvelle version d'un document validé non signalée) ; note de décision et protocole
  Windows/Word ajoutés (section « Relance » en fin de fiche). Vérifications : voir cette section.

- 2026-09-27 00:29 UTC — **LIV-20260927-D-R16 reçu** (décision produit R-16 transmise par la coordination,
  session `session_01DicSTsgHcvBZyier39WbgU`). Traitement : section « Relance 3 — R-16 » en fin de fiche.
- 2026-09-27 00:55 UTC — **LIV-20260927-D-INT reçu** (coordination, commit `fcf2b35`) : relances 3 et 4 intégrées
  (`f1b790d`, verify sur l'assemblage : 35 fichiers / 345 tests, 27 e2e, licences en règle) ; `documents.0002` identique
  à la version livrée, `documents.0003_portee` acceptée (figée par `tests/unit/migrations-frozen.test.ts`). Chantier
  clos pour cette vague ; D-8 attend l'indicateur EC-21 de la coordination.
- 2026-09-27 00:48 UTC — Correction des migrations signalée à la coordination (livraison LIV-20260927-0048-D) :
  déclencheur `trig_01313AcF1iCgr1Ro75FKw6AC` vers `session_01DicSTsgHcvBZyier39WbgU`, `fired_at`
  2026-09-27T00:48:11Z, `status` `ROUTINE_RUN_STATUS_SUCCEEDED`, `session_id` `cse_01DicSTsgHcvBZyier39WbgU` →
  **livré** ; déclencheur supprimé.
- 2026-09-27 00:47 UTC — **LIV-20260927-D-MIG reçu** (coordination, commit `d95df47`) : migration livrée modifiée
  par erreur en `fbb894c` (colonne `scope` ajoutée à `documents.0002_bibliotheque`). Correction : `documents.0002`
  rétablie à l'identique de `162ce8c` (SQL et description, `git diff 162ce8c` = ajout de 0003 seulement) ; nouvelle
  migration `documents.0003_portee` (colonne `scope`, défaut `private`) ; tests d'intégration « migration 0003 sur un
  espace au schéma livré 0002 » et « migrations 0001 → 0002 → 0003 ». Hypothèses renommées D-H1 à D-H3 (le préfixe
  H- désigne le chantier H).
  Vérifié après fusion de la coordination (≥ `d95df47`, fusion `c484f0f`) : `npm run verify` → 34 fichiers /
  333 tests, 27 e2e verts ; `npm run licenses` → OK.
- 2026-09-27 00:44 UTC — Compte rendu de la relance 4 envoyé à la coordination (livraison LIV-20260927-0044-D) :
  déclencheur `trig_01KA16UVvbydsC8qtPmYeTyj` vers `session_01DicSTsgHcvBZyier39WbgU`, `fired_at`
  2026-09-27T00:44:23Z, `status` `ROUTINE_RUN_STATUS_SUCCEEDED`, `session_id` `cse_01DicSTsgHcvBZyier39WbgU` →
  **livré** ; déclencheur supprimé. Objet : D-Q13, D-Q6, D-Q7, H-3 faits au commit `52de9fd`, preuves.
- 2026-09-27 00:39 UTC — **LIV-20260927-D-REP reçu** (réponses de la coordination, commit `0f3e73a`). Fusion de
  l'assemblage ≥ `0f3e73a` ; travaux D-Q13, D-Q6, D-Q7, H-3 réalisés (section « Relance 4 »).
- 2026-09-27 00:34 UTC — Compte rendu R-16 envoyé à la coordination (livraison LIV-20260927-0034-D) : déclencheur
  `trig_01SBPL6xpwbXsAWZ24GxowiC` vers `session_01DicSTsgHcvBZyier39WbgU`, `fired_at` 2026-09-27T00:34:54Z,
  `status` `ROUTINE_RUN_STATUS_SUCCEEDED`, `session_id` `cse_01DicSTsgHcvBZyier39WbgU` → **livré** ; déclencheur
  supprimé. Objet : réalisation R-16 au commit `498fbef`, preuves, hypothèses D-H1 à D-H3, questions D-7 à D-10.
- 2026-09-27 — **Relance 2** (bibliothèque générique, association facultative, conservation) : voir la section
  « Relance 2 » en fin de fiche ; fusion de l'assemblage `63c344c`. Vérifié : `npm run verify` (312 tests, 24 e2e), `npm run licenses`.
  Session de coordination non joignable depuis ce conteneur : demande D-7 (registre) consignée ici.

## Compte rendu final (2026-09-26)

**Statut honnête : réalisé et vérifié sur la branche `claude/chantier-d-documents` (qui contient la dernière branche de
coordination fusionnée) ; pas encore intégré ni vérifié sur l'assemblage de coordination.**

### UC couverts

| UC | Réalisation | Preuves |
|---|---|---|
| UC-23 Modèles | Import DOCX/DOTX copié dans l'espace, emplacements détectés (runs découpés), problèmes de syntaxe signalés, aperçu (données d'exemple ou d'un projet), versions immuables (brouillon → publiée), rattachement méthode + type de document, archivage ; données jamais enfermées dans un format propriétaire (SQLite + fichiers Word standards) | `documents.test.ts` (import, refus, publication, versions, aperçu, paquet Word réel) ; e2e étapes 1-2 |
| UC-24 Correspondances | Chaque emplacement relié explicitement ; publication refusée si un emplacement n'est pas relié ; champ/type/colonne supprimé ou renommé détecté (avec suggestion) avant publication ; `documents.checkMethodVersion` pour la migration de méthode | unitaires `validateBindings` ; intégration « champ supprimé ou renommé… » (méthode 1.1.0) ; e2e étape 2 |
| UC-25 Génération | Document = objet de trait `document` (même référence partout) ; valeurs des données de référence ; valeur absente signalée (marqueur surligné + compte rendu avec motif) ; nouvelle version à chaque génération ; relecture de contrôle du fichier produit | intégration « parcours complet » ; e2e étape 3 ; contrôle indépendant python-docx/lxml |
| UC-26 Ouverture | Copie de travail ouverte avec l'éditeur par défaut du poste (`shell.openPath`, restreint à l'espace) ; versions ouvertes en lecture seule ; au retour (focus), modification détectée par empreinte et enregistrée comme version « modifiée hors application » ; copie supprimée recréée sans perte | intégration (sync, copie supprimée, version altérée) ; e2e étape 4 (ouverture simulée : bon fichier) |
| UC-27 Statut, versions, recherche, archivage | Statut = workflow du type via la fiche du noyau ; « version validée » conservée et signalée quand une version plus récente existe ; versions jamais remplacées (déclencheurs + fichiers en lecture seule + empreintes) ; recherche titre/référence/statut/texte ; archivage (figé, masqué, consultable) ; sauvegarde/restauration intactes | intégration (statut, v3 après validation, recherche, archivage, réouverture, sauvegarde) ; e2e étapes 6-7 |
| UC-28 Divergences | Relecture des contrôles balisés ; écarts à trois points avec provenance ; aucune correction automatique ; report humain par le noyau (tracé) ou régénération | intégration (6 natures d'écart, report projet et objet listé, historique) ; e2e étape 5 et après redémarrage (statut modifié) |

### Fichiers

- Contrat : `src/core/contracts/api/documents.ts` (23 méthodes `documents.*`).
- Logique pure : `src/core/documents/xml.ts`, `wordml.ts`, `sources.ts`.
- Backend : `src/backend/modules/documents/index.ts`, `migrations.ts` (`documents.0001_init`), `service.ts`, `docx.ts`.
- Interface : `src/renderer/features/documents/` (`index.tsx`, `TemplatesPage.tsx`, `TemplateView.tsx`,
  `DocumentsTab.tsx`, `DocumentView.tsx`, `GenerateDialog.tsx`, `common.ts`, `documents.css`).
- Tests : `tests/unit/documents.test.ts` (15), `tests/integration/documents.test.ts` (13), `tests/e2e/documents.spec.ts`
  (1 parcours avec relance) ; fixtures `tests/fixtures/documents/` (`docx-builder.ts`, `method.ts`,
  `modele-word.docx` produit par python-docx à partir de son paquet de base Word, projet MIT).
- Aucune dépendance ajoutée (`package.json` inchangé).

### Commandes exécutées et résultats

- `npm run verify` (après la dernière fusion de coordination `7c61495`) : typecheck OK, frontières conformes,
  27 fichiers / 247 tests Vitest verts, 16 parcours e2e Electron verts (dont `documents.spec.ts`).
- `npm run licenses` : OK (aucun composant distribué ajouté).
- Contrôle indépendant (hors dépôt, outil local non distribué) : python-docx 1.2 + lxml ouvrent 4 DOCX générés
  (modèle construit et modèle Word réel, avant/après modification) ; `zipfile.testzip()` OK ; toutes les parties XML
  bien formées ; contrôles `pos:*` relus avec les valeurs attendues.

### Limites

- **Ouverture dans Word non vérifiée** : pas de Word ni de LibreOffice fonctionnel dans le conteneur (LibreOffice
  présent mais refuse de charger tout fichier). À vérifier sur le poste Windows : générer une note, l'ouvrir dans Word,
  modifier une valeur dans un contrôle, enregistrer, revenir dans l'application (voir `VERIFICATION_WINDOWS.md`).
- Éditeur : application par défaut du système uniquement (pas de choix d'éditeur ni d'éditeur intégré ; OnlyOffice
  AGPL écarté, `DEPENDENCIES.md`).
- Un fichier ouvert et verrouillé par Word empêche la régénération (erreur explicite, rien n'est écrit) ; la
  détection des modifications se fait au retour dans la fenêtre ou sur demande, pas en continu.
- Emplacements dans un lien hypertexte, une révision suivie non acceptée, un champ Word simple, un contrôle de contenu
  existant, ou coupés par un saut de ligne/une tabulation/une image : **non remplacés**. Depuis la relance du
  2026-09-26, ils sont signalés à l'import (« Emplacement non remplaçable », publication bloquée) et, s'ils subsistent,
  au compte rendu de génération ; auparavant ils étaient ignorés sans signalement (défaut corrigé). Zones de texte :
  remplacées. Un seul niveau de liste, une liste par ligne de tableau ; aucune image insérée depuis les données.
- Un contrôle de contenu supprimé dans Word est signalé « emplacement retiré du document » ; si l'utilisateur tape
  hors des contrôles, ce texte n'est pas comparé (il reste dans la version et dans la recherche).
- Recherche par contenu de la **dernière** version seulement ; recherche simple (sous-chaîne sans accents), sans index.
- Les modèles se valident contre la dernière version **publiée** de la méthode ; la compatibilité avec un brouillon du
  Studio passe par `documents.checkMethodVersion` (vérifié sur un brouillon ; affichage dans le Studio confié à G).
- Les numéros de version des documents et modèles sont propres au module.

### Questions ouvertes

Voir la section « Questions ouvertes (relance du 2026-09-26) » ci-dessous, qui remplace cette liste.

## Relance du 2026-09-26 — instruction des choix ouverts

### Comparaison avec l'assemblage de coordination

- D est **intégré** dans `claude/cool-curie-c6snmd` (`9f2ee02`) ; la branche D a refusionné l'assemblage (`61b6a3c`).
  Seul écart dans les fichiers de D : `tests/fixtures/documents/method.ts` part désormais de `simple-1.3.0` (figée),
  modification de la coordination conservée.
- Demandes : D-1 (type « Document » d'exemple dans `builtin.simple` 1.5.0 et `builtin.phases` 1.2.0), D-2, D-4, D-5
  faites ; D-6 notée ; **D-3** : écran de migration fait (`MigrationPanel.tsx`, e2e `migration.spec.ts`) ; Studio
  « avant publication » **pas encore livré** : prévu par la fiche G §4, la branche G (`5039a09`) ne contient à ce jour
  que des aides pures, aucun appel à `documents.checkMethodVersion`. Aucun fichier de G modifié.
- Preuve fournie à G : `documents.checkMethodVersion` fonctionne sur un **brouillon** de méthode sans rien publier
  (test « impact documentaire d'un brouillon de méthode »).

### Défauts corrigés (fichiers de D uniquement)

1. **Emplacements ignorés en silence.** Reproduction : un `{{…}}` dans un lien hypertexte, une révision suivie
   (`w:ins`), un champ simple (`w:fldSimple`), un contrôle de contenu existant, ou coupé par un saut de ligne, n'était ni
   détecté, ni signalé, et restait brut dans le document généré sans figurer au compte rendu. Correction
   (`src/core/documents/wordml.ts`, `service.ts`) : problème « Emplacement non remplaçable : {{x}} (motif) » à l'import,
   qui bloque la publication ; contrôle après rendu (`RenderReport.leftover`) reporté comme erreur au compte rendu de
   génération (couvre les modèles publiés avant la correction). Le texte des valeurs insérées n'est pas confondu avec
   un emplacement ; le texte supprimé d'une révision est ignoré. Preuves : 7 tests unitaires, 1 test d'intégration.
2. **Nouvelle version d'un document validé non signalée dans la liste.** Reproduction : document au statut « Validée »
   (v1), régénéré ou modifié hors application (v2) → la liste affichait « version 2 · Validée » sans signal. Correction
   additive au contrat de D : `DocumentSummary.awaitingReview` (état de catégorie `done` et version courante postérieure
   à la dernière version validée), badge « Version N à examiner » dans la liste et l'en-tête, bandeau explicatif.
   **Aucun statut n'est changé automatiquement.** Preuves : tests d'intégration (régénération ; modification externe
   puis revalidation par le workflow, v1 intacte).

Vérifications exécutées (branche D après fusion de `61b6a3c`, corrections incluses) : `npx vitest run
tests/unit/documents.test.ts tests/integration/documents.test.ts` → 38 tests verts ; `npm run verify` → typecheck OK,
frontières conformes, 31 fichiers / 291 tests Vitest, 22 parcours e2e Electron (Linux, xvfb) verts ; `npm run licenses`
→ OK (aucune dépendance ajoutée). Word n'a pas été ouvert : rien n'est affirmé sur son comportement réel.

### Note de décision (courte, vérifiable)

**1. DOCX/DOTX comme premier format.** Constaté : Word est l'outil des modèles existants (hypothèse A4, non
confirmée) ; le format est ouvert (ISO/IEC 29500) et traité sans dépendance (ZIP partagé + XML sans DTD) ; les contrôles
de contenu balisés `pos:…` survivent à l'édition dans Word (vérifié par relecture python-docx/lxml, **pas encore dans
Word**). Autres formats, par un nouvel `DocumentFormatAdapter` (`inspect`, `render`, `read`, `preview`) :
- ODT (LibreOffice) : `content.xml` dans un ZIP, texte en `text:p`/`text:span` ; il faut choisir un repère qui survit à
  l'édition (champs utilisateur ou signets) et le vérifier dans LibreOffice : ~1 adaptateur + tests + vérification
  réelle ; aucune dépendance nécessaire a priori.
- Markdown/texte : rendu simple, mais repères de relecture fragiles (commentaires HTML) : divergences moins fiables.
- PDF : sortie seulement (non modifiable, pas de relecture) ; exigerait un moteur de conversion (ex. LibreOffice
  headless, MPL, à évaluer) : non recommandé comme format de modèle.
Décision attendue : confirmer DOCX/DOTX comme format unique de la V1, ODT ensuite seulement si un besoin est exprimé.

**2. Version et validation quand un document validé change.** État réalisé : toute génération, modification hors
application ou import crée une **nouvelle version** ; les versions antérieures sont figées (base + fichier en lecture
seule + empreinte) ; le statut est le workflow du type et **n'est jamais modifié par le module** ; la « version
validée » est la dernière version en place lors d'une transition vers un état de catégorie `done` ; depuis la relance,
une version postérieure est signalée « à examiner ». Options :
- A (**recommandée, réalisée**) : nouvelle version à examiner, ancienne version validée conservée et consultable,
  statut inchangé ; l'humain utilise le workflow de sa méthode (ex. repasser « à valider »). Aucun statut universel.
- B : réglage **par méthode** (bloc `modules.documents`, à créer) « à chaque nouvelle version d'un document terminé,
  proposer/effectuer la transition vers l'état X ». Nécessite une décision, un format de bloc validé, et l'éditeur de
  blocs du Studio (G). Ne pas l'activer par défaut.
- C : interdire toute nouvelle version d'un document validé : impossible à garantir pour une modification faite dans
  Word (le fichier change quand même) ; non recommandé.
Limite de A : ailleurs que dans le module (listes génériques, tableau de bord), l'objet reste affiché « Validé ».

**3. Limites réelles du remplacement Word** (constatées par tests, sauf mention) :

| Cas | Comportement |
|---|---|
| Texte simple, runs découpés par Word, correcteur, mise en forme | Remplacé (tests unitaires, paquet Word réel) |
| En-têtes, pieds de page, notes | Remplacés |
| Zone de texte | Remplacée (test unitaire) ; non vérifié dans Word |
| Ligne de tableau `{{liste.colonne}}` | Répétée par objet ; une liste par ligne, pas d'imbrication |
| Lien hypertexte, révision suivie non acceptée, champ simple, contrôle de contenu existant, emplacement coupé par un saut de ligne/une tabulation/une image | **Non remplacé**, signalé à l'import (publication bloquée) et à la génération |
| Texte supprimé d'une révision | Ignoré |
| Résultat d'un champ complexe (TOC, date…) | Non testé : un emplacement placé dans le résultat d'un champ peut être écrasé par une mise à jour du champ dans Word |
| Images du modèle | Conservées à l'identique (parties recopiées) ; aucune image insérée depuis les données |
| Texte tapé hors des contrôles dans Word | Conservé et cherchable, mais non comparé aux données |

**4. Modèles fournis avec l'application** (*révisé le 2026-09-27 sur rectification du propriétaire : cadre général
uniquement ; la version précédente de ce point citait un pack et un livrable particuliers, référence retirée*).
L'application fournit une **bibliothèque générique** de modèles anonymes et sans appartenance (voir la section
« Relance 2 »). Tout autre modèle fourni (propre à une organisation ou à un pack) ne serait ajouté qu'à partir de
fichiers remis par le propriétaire, jamais déduit d'archives, et **sans jamais restreindre** la capacité de l'utilisateur à
créer, importer, adapter, conserver ou réutiliser ses propres modèles. Aucune décision sur le contenu d'un pack
particulier n'est prise ni présentée comme validée dans cette fiche.

### Protocole de vérification Windows / Word (non exécuté : aucune session n'a ouvert Word sous Windows)

Prérequis : application installée (`VERIFICATION_WINDOWS.md`), Word installé, un espace de test neuf.

| Étape | Action | Résultat attendu |
|---|---|---|
| 1 | Créer un projet avec la « Méthode simple » (version 1.5.0 ou plus) ; renseigner « Objectif » ; créer une action avec échéance | Onglet « Documents » visible |
| 2 | Dans Word, créer `Note.docx` : `Projet : {{projet}}`, `Objectif : {{objectif}}`, `Responsable : {{responsable}}`, un tableau avec une ligne `{{actions.ref}} / {{actions.titre}} / {{actions.echeance}}`, `Réf. {{reference}}` dans l'en-tête | — |
| 3 | « Modèles de documents » → Importer → relier chaque emplacement → Publier | 5 emplacements détectés (dont la liste « actions ») ; publication acceptée seulement quand tout est relié |
| 4 | Projet → Documents → « Générer un document » | DOC-1 en version 1 ; compte rendu : « Responsable » absent |
| 5 | « Ouvrir pour modifier » | Word ouvre `…\files\documents\<id>\DOC-1 ….docx` **sans message de réparation** ; valeurs présentes ; marqueur jaune `[Valeur absente : …]` ; contrôles visibles en mode Développeur |
| 6 | Dans Word, changer le texte du contrôle « Objectif », enregistrer, fermer Word, revenir dans l'application | Nouvelle version 2 « Modifiée hors application » ; écart « Objectif » avec provenance ; v1 intacte (« Consulter » l'ouvre en lecture seule) |
| 7 | Laisser Word ouvert sur le document puis « Régénérer depuis le modèle » | Refus explicite (fichier verrouillé), rien d'écrit ; après fermeture de Word, la régénération réussit |
| 8 | Valider le document par la fiche (workflow), puis refaire l'étape 6 | Statut inchangé, badge « Version 3 à examiner », v2 marquée validée |
| 9 | Placer un emplacement dans un lien hypertexte, importer comme nouvelle version du modèle | « Emplacement non remplaçable … (lien hypertexte) », publication bloquée |
| 10 | Fermer et relancer l'application | Documents, versions, statut et écarts conservés |

Signaler une anomalie : numéro d'étape, message affiché (capture d'écran), fichier concerné (copie du `.docx` de
`files\documents\…`), version de Word et de Windows, et l'export du journal (« Journal ») ; à consigner dans cette
fiche (Journal) ou à transmettre à la coordination. Tant que ce protocole n'a pas été exécuté, UC-26 et la
compatibilité Word restent **non vérifiés sous Windows**.

### Questions ouvertes (relance du 2026-09-26)

Aucune n'est une décision validée.
- A4 : confirmer DOCX/DOTX comme format unique de la V1 (ODT plus tard si besoin exprimé) ?
- Traitement d'une nouvelle version d'un document terminé : garder l'option A (signal « à examiner », recommandée) ou
  prévoir le réglage par méthode B ? Qui peut valider (UC-36 non arbitré) ?
- Libellé « version validée » : il désigne la version en place lors du passage à un état de catégorie `done`, quel
  que soit le libellé de cet état dans la méthode (ex. « Diffusé ») ; à confirmer.
- Faut-il signaler « à examiner » aussi dans les vues génériques et le tableau de bord (fichiers de la coordination) ?
- Modèles supplémentaires à fournir avec l'application (au-delà de la bibliothèque générique) : lesquels, remis par
  qui ? (aucune décision prise).
- Vérification Windows/Word : protocole ci-dessus à exécuter sur votre poste.
- D-3 côté Studio : attendu du chantier G.

## Relance 2 du 2026-09-27 — bibliothèque générique, association facultative, conservation

Cadre fixé par le propriétaire (rectifications successives du 2026-09-27) : **principe général de la nouvelle application**,
sans référence à une méthode, un pack ou un territoire particulier. Retirer ou faire évoluer un modèle fourni ne doit
jamais réduire les possibilités de l'utilisateur ; aucune donnée ni aucun ancien modèle n'est supprimé automatiquement ;
la bibliothèque propose des modèles anonymes et sans appartenance ; l'association à une méthode est facultative et
décidée par l'utilisateur. Rien ci-dessous ne conclut sur le contenu d'un pack métier.

### Trois notions distinctes

| Notion | Ce que c'est | Garanties (preuves) |
|---|---|---|
| **Bibliothèque générique fournie** (`src/core/documents/library.ts`) | 3 modèles livrés avec l'application (note, compte rendu, tableau de suivi) : aucun nom, logo, coordonnée, auteur ni donnée réelle ; paquet DOCX sans partie `docProps` (3 parties) ; emplacements aux noms neutres (`titre`, `date`, `redacteur`, `elements.ref`…) ; rattachés à aucune méthode | Test unitaire « chaque modèle fourni est anonyme » ; intégration « bibliothèque » (liste des parties du paquet = 3, aucune notice) ; relecture python-docx/lxml des 3 paquets |
| **Modèles de l'espace (personnalisation)** | Ce que l'utilisateur possède : importé d'un fichier, ajouté depuis la bibliothèque (copie), ou copié d'un autre modèle ; conservé **même sans association** ; aperçu avec les noms d'emplacements ; copie avec ou sans association et avec anonymisation facultative ; association à une méthode et à un type de document **quand l'utilisateur le décide** ; puis correspondances, publication, génération | Intégration : « import sans association conservé… », « copie d'un modèle publié… », « bibliothèque… association… génération » ; e2e « bibliothèque générique : aperçu, ajout sans association, copie, association ultérieure, conservation après relance » |
| **Conservation historique** | Versions de modèle publiées et versions de document figées ; rien n'est supprimé ni converti par une évolution de la bibliothèque ou d'une méthode ; les projets restés sur une version (ou une méthode retirée du catalogue) gardent l'usage complet de leurs modèles | Intégration : « méthode retirée du catalogue… », « projet historique : version antérieure du modèle… », « type qui perd le trait document… », « sauvegarde puis restauration… » ; déclencheurs `IMMUTABLE` (tests existants) |

Une évolution ou un retrait d'un modèle dans la bibliothèque (nouvelle version de l'application) **ne touche pas** les
copies déjà ajoutées : elles sont des fichiers de l'espace, avec leur origine notée (`origin = library`, `origin_ref =
generique.note v1`). Un modèle retiré du catalogue ne peut simplement plus être *ajouté* (message explicite
`NOT_FOUND`), les copies existantes restent intactes.

### Audit « aucune exclusion codée en dur »

- `git grep -i` sur les intitulés de livrables et le mot « besoin » dans `src/`, `tests/`, migrations : **aucune**
  liste d'exclusion, aucun filtre par nom de modèle ou de type ; seules occurrences dans la documentation (`CLAUDE.md`,
  `DECISIONS.md`, `ANALYSE.md`, fiches), hors code. Nom, description et contenu d'un modèle sont libres.
- Suppressions dans le module : une seule, `discardTemplateDraft`, **sur action explicite** et seulement pour un
  brouillon ; quand c'est la seule version d'un modèle jamais publié, l'interface demande désormais une confirmation
  (« Supprimer définitivement », avec rappel « Archiver » pour retirer sans perdre). Aucun `DELETE` ailleurs ; versions
  de document et versions publiées protégées par déclencheurs.
- Noyau : une migration de projet qui retirerait un type encore utilisé est **bloquée** (`core/domain/migration.ts`),
  aucune suppression silencieuse.

### Défauts trouvés et corrigés (fichiers de D)

1. **Méthode retirée du catalogue** (dépréciée) : import, validation, nouvelle version et publication des modèles
   devenaient impossibles (« aucune version publiée ») pour les projets qui l'utilisent encore. Corrigé : version de
   référence = dernière en service, sinon dernière dépréciée. Preuve : reproduction puis test « méthode retirée du
   catalogue… ».
2. **Association obligatoire** : un modèle ne pouvait pas être importé ni conservé sans méthode et type. Corrigé :
   association facultative (contrat, persistance `''` = non associé, interface « — Aucune (associer plus tard) — »),
   publication et génération expliquées tant que l'association manque.
3. **Version antérieure d'un modèle inutilisable** : la génération prenait toujours la dernière version publiée.
   Corrigé : `templateVersion` facultatif (projet historique), choix dans le dialogue de génération.
4. **Document devenu invisible** si son type perdait le trait `document` après une migration : corrigé (liste et
   consultation fondées aussi sur les compléments du module). Limite restante : l'onglet « Documents » ne s'affiche que
   si la méthode du projet a au moins un type de document (voir D-8).
5. **Anonymisation** : l'auteur neutre « Anonyme » était resignalé comme métadonnée identifiante : corrigé.

### Contrat, persistance, interface

- Contrat `documents.*` (additif, 27 méthodes) : `documents.library`, `addFromLibrary`, `copyTemplate`,
  `associateTemplate` ; `importTemplate` avec `methodKey`/`typeKey` facultatifs (les deux ou aucun) et `anonymize` ;
  `publishTemplateVersion` avec `methodVersion` facultatif ; `generate` avec `templateVersion` ; `TemplateSummary`
  : `methodKey`/`typeKey` nullables, `origin`, `originRef` ; `TemplateVersion.notices` (métadonnées identifiantes, images
  à vérifier : informations non bloquantes).
- Persistance : migration **additive** `documents.0002_bibliotheque` (colonnes `origin`, `origin_ref`, `notices`) ;
  `documents.0001` inchangée ; aucune donnée existante convertie.
- Anonymisation (`anonymizePart`) : vide auteur, dernière modification, société, responsable, valeurs des propriétés
  personnalisées ; remplace les auteurs de révisions/commentaires par « Anonyme ». Toujours sur une **copie** ; le fichier
  source et le modèle d'origine ne sont jamais modifiés (test). Logos et images : signalés, jamais retirés
  automatiquement (décision humaine).
- Interface : section « Bibliothèque générique » (aperçu, ajout) ; import avec association facultative et case
  d'anonymisation ; vue du modèle : origine, informations d'import, « Copier… », panneau « Association » ; génération :
  choix de la version publiée.

### Vérifications exécutées (2026-09-27)

- `npx vitest run tests/unit/documents.test.ts tests/integration/documents.test.ts` → 24 + 22 tests verts.
- `node scripts/run-e2e.mjs tests/e2e/documents.spec.ts` → 2 parcours verts (dont bibliothèque avec relance).
- Relecture indépendante (python-docx 1.2 + lxml, outil local non distribué) : 3 modèles de bibliothèque, 1 document
  généré depuis l'un d'eux, 1 copie anonymisée → ZIP intègre, XML bien formé ; paquets de bibliothèque sans
  `docProps` ; propriétés vides dans la copie anonymisée.
- `npm run verify` (branche D après fusion de `63c344c`) → typecheck OK, frontières conformes, 33 fichiers / 312 tests
  Vitest, 24 parcours e2e Electron (Linux) verts ; `npm run licenses` → OK (aucune dépendance ajoutée).
- Word n'a pas été ouvert : rien n'est affirmé sur son comportement réel.

### Demandes au coordinateur (relance 2)

- **D-7 — Registre des décisions.** Répondue (relance 4) : principe directeur et R-16 confirmés et inscrits au registre ;
  documents du propriétaire non modifiés.
- **D-8 — Onglet « Documents » d'un projet sans type de document.** `ProjectTab.isAvailable` ne voit que la méthode :
  un projet ayant des documents gérés mais dont la méthode n'a plus de type `document` n'affiche pas l'onglet (les
  documents restent accessibles par l'API et les vues génériques). Proposition : exposer au `ProjectContext` un
  indicateur « le module a des données pour ce projet », ou autoriser `isAvailable` asynchrone.
- **D-9 — Migration de projet.** Signaler dans le plan de migration un type qui **perd un trait** alors que des objets
  l'utilisent (document, réunion, risque…), au même titre qu'un type supprimé.
- **D-10 — Studio avant publication** (rappel D-3, chantier G) : afficher `documents.checkMethodVersion` sur le
  brouillon (vérifié fonctionnel).

### Questions ouvertes (relance 2) — aucune n'est une décision validée

- ~~Valider le principe général proposé en D-7~~ : confirmé le 2026-09-27 (principe directeur et R-16, relance 3) ; reste son report au registre par la coordination.
- Contenu de la bibliothèque générique : les 3 modèles actuels (note, compte rendu, tableau de suivi) sont une
  **proposition** ; en ajouter, en retirer, en renommer ?
- L'anonymisation doit-elle être proposée par défaut à l'import (aujourd'hui : case décochée, notice affichée) ?
- Faut-il permettre de changer l'association d'un modèle déjà publié (aujourd'hui refusé : copie proposée, pour ne pas
  altérer les documents déjà générés) ?

## Relance 3 du 2026-09-27 — décision R-16 (modèles génériques)

Référence : message de la coordination LIV-20260927-D-R16 (reçu 00:17 UTC, accusé 00:29 UTC). Cadre : Project OS en
général, aucun contexte métier, aucune méthode, aucun pack ni territoire particulier.

### Décision de produit confirmée (propriétaire, 2026-09-27)

**Principe directeur « l'outil ne doit pas limiter l'utilisateur » et R-16 — modèles documentaires anonymisés et sans
appartenance** (identifiants du registre `docs/coordination/REGISTRE_DECISIONS.md` ; réponse en vigueur
`REP-20260927-0026-R-16`). Décision de produit **confirmée par le propriétaire** le 2026-09-27, dans cette conversation
et auprès de la coordination (00:14 et 00:26 UTC). Citations du propriétaire dans cette conversation :
- « je ne veux pas que l'outil limite l'utilisateur » ;
- « retirer un modèle documentaire ne doit jamais réduire les possibilités de l'utilisateur. Vérifie que l'utilisateur
  peut créer, importer, modifier, conserver, archiver, restaurer et réutiliser ses propres modèles et documents, même
  lorsqu'un modèle fourni change ou disparaît d'un catalogue. Ne supprime ni données ni anciens modèles
  automatiquement » ;
- « la nouvelle application doit proposer aussi des modèles documentaires ANONYMISÉS et SANS APPARTENANCE. Un modèle de
  la bibliothèque générique peut exister sans être rattaché à une méthode, un pack, une organisation ou un projet » ;
- « le principe D-7 est confirmé […] Marque cela comme décision de produit confirmée […] les détails restent révisables ».

Les détails de mise en œuvre restent révisables.

### Hypothèses techniques provisoires (PAS des décisions du propriétaire)

| ID | Hypothèse | Mise en œuvre | Réversibilité |
|---|---|---|---|
| D-H1 | Les 3 modèles fournis (note, compte rendu, tableau de suivi) sont des **exemples provisoires et modifiables** | `src/core/documents/library.ts` ; interface « Modèles fournis (exemples modifiables) » | Catalogue à compléter/retirer sans effet sur les copies |
| D-H2 | Anonymisation **imposée** quand un modèle rejoint la bibliothèque générique ; pour un modèle **privé**, case « Retirer les métadonnées identifiantes » **cochée par défaut** et décochable, avec la liste de ce qui sera retiré affichée avant l'import (D-Q13, choix réversible de la coordination) ; seule la copie est anonymisée, jamais le fichier source | `importTemplate.library` / `metadata`, `copyTemplate.library`, `documents.inspectFile` ; dialogue d'import | Changement de valeur par défaut sans migration |
| D-H3 | Changer le rattachement d'un modèle **déjà publié** : la version publiée et son rattachement sont conservés ; une **copie** avec un autre rattachement est proposée (« Copier… » → « Une autre méthode ou un autre type ») ; une nouvelle version rattachée ailleurs n'est pas mise en œuvre (le rattachement est au niveau du modèle) | `copyTemplate` avec `methodKey`/`typeKey` ; `associateTemplate` / `dissociateTemplate` refusés (`CONFLICT`) sur un modèle publié | Rattachement par version possible plus tard (migration additive) |

### Couverture de R-16 (point par point) et preuves

| R-16 | Réalisé | Preuves |
|---|---|---|
| (a) Contrat | Rattachement facultatif (`methodKey`/`typeKey` nullables) ; `associateTemplate`, `dissociateTemplate` (volontaires) ; `copyTemplate` (même rattachement, aucun, autre, bibliothèque) ; archivage/restauration (`updateTemplate.archived`) ; aperçu sans projet sur valeurs neutres (`‹nom›`) ; `library`, `addFromLibrary` ; filtres `listTemplates.association` / `scope` ; tout est additif (appels existants inchangés) | tests d'intégration du module ; typecheck |
| (b) Persistance | Migrations additives `documents.0002_bibliotheque` (`origin`, `origin_ref`, `notices`, livrée) et `documents.0003_portee` (`scope`) ; `''` = sans rattachement dans les colonnes existantes ; rien de converti ni supprimé | intégration « migrations 0001 → 0002 → 0003 » (espace ramené au schéma 0001) et « migration 0003 sur un espace au schéma livré 0002 » : réouverture → sauvegarde automatique préalable, modèles, versions (id, statut, empreinte, correspondances), rattachements et documents conservés, génération possible |
| (c) Anonymat par défaut | À l'import : auteur, dernier modificateur, société, responsable, modèle d'origine, base des liens, propriétés personnalisées, auteurs/initiales des révisions et commentaires retirés **par défaut** de la copie ; notice « Métadonnées identifiantes retirées de cette copie : … » ; conservation = choix explicite (modèle privé) ; bibliothèque : anonymisation imposée ; source jamais modifiée | intégration « import sans rattachement : métadonnées retirées par défaut… » ; unitaires d'anonymisation |
| (d) Évolution d'un catalogue | Aucun retrait automatique ; signaux `catalogNotices` : méthode retirée (dépréciée), version de méthode plus récente que la publication, modèle fourni retiré ou mis à jour ; modèles restent utilisables, restaurables, copiables | intégration « évolution du catalogue… », « méthode retirée du catalogue… » |
| (e) Interface | Bibliothèque (modèles fournis : aperçu, ajout) ; import (destination privée/bibliothèque, rattachement facultatif, choix des métadonnées) ; filtre « Sans rattachement » / « Rattachés » / « Bibliothèque générique de l'espace » ; Copier (4 rattachements), Associer, Dissocier, Archiver, **Restaurer** ; bandeaux « Évolution du catalogue » et « À vérifier dans ce fichier » | e2e `documents.spec.ts` « bibliothèque générique… » (aperçu, ajout, copie, rattachement, filtre, dissociation, archivage, restauration, relance) |
| (f) Tests | Unitaires (anonymisation dont modèle d'origine, bibliothèque anonyme) ; intégration (migration existante, aucun modèle perdu, rattachements conservés, copie, association/dissociation, catalogue) ; e2e Electron réel avec relance | voir « Vérifications » ci-dessous |

Constat de la coordination confirmé par l'audit de la branche intégrée : rattachement obligatoire, pas de copie,
restauration non visible (« Désarchiver » seulement dans la vue), aucune métadonnée retirée. Tous traités ci-dessus.
Aucun contrat du noyau modifié (`method.ts`, `entities.ts`, `api/core.ts` intacts).

### Demandes au coordinateur (relance 3) — format de `docs/coordination/README.md`

Les demandes D-7 à D-10 de la relance 2 sont reprises ici au format du protocole (publié après leur rédaction) ; ce
bloc fait foi.

### D-7 — Principe directeur et modèles génériques au registre
- Statut : répondue
- Répondant attendu : propriétaire
- Pris en charge par : coordination — session_01DicSTsgHcvBZyier39WbgU
- Posée par : chantier D — session session_01VDbuTkErgLeV7o2RYRo7GQ — branche claude/chantier-d-documents — commit 498fbef — 2026-09-27T00:35Z
- Session destinataire : session_01VDbuTkErgLeV7o2RYRo7GQ
- Question exacte : « Le principe "l'outil ne doit pas limiter l'utilisateur" et les modèles documentaires anonymisés et sans appartenance sont-ils à inscrire au registre, et faut-il reformuler les consignes générales existantes ? »
- Contexte : question reformulée en termes généraux (sans référence à une méthode, une organisation ni un territoire particulier).
- Options : —
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260927-0040-D-7 — confirmé (décision du propriétaire, 00:26 UTC), inscrit au registre (R-16) ; `CLAUDE.md`, `DECISIONS.md`, `ANALYSE.md` sont des documents du propriétaire et ne sont pas modifiés par D.
- Historique des réponses : REP-20260927-0040-D-7

### D-8 — Onglet « Documents » d'un projet sans type de document
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier D — session session_01VDbuTkErgLeV7o2RYRo7GQ — branche claude/chantier-d-documents — commit cc83eee — 2026-09-27T00:35Z
- Session destinataire : session_01VDbuTkErgLeV7o2RYRo7GQ
- Question exacte : « Comment afficher l'onglet "Documents" d'un projet qui a des documents gérés alors que sa méthode n'a plus de type de trait `document` (`ProjectTab.isAvailable` ne voit que la méthode) ? »
- Contexte : après une migration où un type perd le trait, les documents restent accessibles par l'API (test « type qui perd le trait document ») et dans les vues génériques, mais l'onglet n'apparaît pas.
- Options : (1) indicateur « le module a des données pour ce projet » dans `ProjectContext` ; (2) `isAvailable` asynchrone.
- Bloqué : l'affichage de l'onglet dans ce seul cas.
- Peut continuer : tout le reste.
- Réponse en vigueur : REP-20260927-0040-D-8 — retenue (option 1), écart EC-21 de la coordination ; D l'utilisera dans `isAvailable` à sa publication.
- Historique des réponses : REP-20260927-0040-D-8

### D-9 — Plan de migration : trait retiré d'un type utilisé
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier D — session session_01VDbuTkErgLeV7o2RYRo7GQ — branche claude/chantier-d-documents — commit cc83eee — 2026-09-27T00:35Z
- Session destinataire : session_01VDbuTkErgLeV7o2RYRo7GQ
- Question exacte : « Le plan de migration (UC-14) peut-il signaler un type qui perd un trait (document, réunion, risque…) alors que des objets l'utilisent, comme il signale un type supprimé ? »
- Contexte : `core/domain/migration.ts` bloque la suppression d'un type utilisé, mais un retrait de trait passe sans signal.
- Options : ajouter un changement « trait retiré » à `MigrationPlan` (contrat du noyau : coordination).
- Bloqué : rien dans D.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260927-0040-D-9 — retenue, écart EC-22 (coordination).
- Historique des réponses : REP-20260927-0040-D-9

### D-10 — Impact documentaire dans le Studio
- Statut : rattachée
- Rattachée à : D-Q10 (fait par le chantier G, intégré dans la coordination en `89561c8`)
- Posée par : chantier D — session session_01VDbuTkErgLeV7o2RYRo7GQ — branche claude/chantier-d-documents — commit cc83eee — 2026-09-27T00:35Z
- Question exacte : « Afficher `documents.checkMethodVersion` sur un brouillon de méthode dans le Studio avant publication. »
- Contexte : vérifié fonctionnel sur un brouillon (test d'intégration).

### Vérifications (relance 3)

Après fusion de `origin/claude/cool-curie-c6snmd` (`1e7af4f`, protocole de coordination, version 0.2.0) :
- `npm run verify` → typecheck OK, frontières conformes, 33 fichiers / 315 tests Vitest, 24 parcours e2e Electron réels
  (Linux, xvfb, dont `documents.spec.ts` : bibliothèque, filtre, dissociation, archivage, restauration, relance) ;
- `npm run licenses` → OK, aucune dépendance ajoutée ;
- relecture indépendante python-docx/lxml des paquets de bibliothèque et d'une copie anonymisée (relance 2).
Non vérifié : ouverture dans Word sous Windows (aucune session ne l'a fait).

Statut honnête : réalisé et vérifié sur la branche `claude/chantier-d-documents` ; **intégration et vérification sur
l'assemblage de coordination à faire par la coordination**.

## Relance 4 du 2026-09-27 — réponses de la coordination (LIV-20260927-D-REP)

Cadre général uniquement : aucune référence à une méthode, une organisation ou un territoire particulier (vérifié par
`grep` sur la fiche : les sections récentes n'en contiennent plus ; la seule trace est la mention, au point 4 de la note
de la relance 1, qu'une référence antérieure a été retirée).

| Réponse | Nature | Travaux D | Preuves |
|---|---|---|---|
| D-7, D-Q11 : principe directeur et modèles génériques | décision du propriétaire (confirmée, 00:26 UTC) | aucun (documents du propriétaire non modifiés) | — |
| D-Q12 : garder les trois modèles de la bibliothèque | choix technique provisoire (classé par le propriétaire) | aucun | `library.ts` inchangé |
| D-Q14 : copie pour changer l'association d'un modèle publié | choix technique provisoire | aucun (déjà en place) | intégration « association puis dissociation… » |
| D-Q13 : case d'anonymisation cochée par défaut, notice de ce qui sera retiré, décochable ; copie seule anonymisée | choix technique réversible (coordination) | case cochée par défaut ; `documents.inspectFile` (inspection sans écriture) ; liste « Seront retirées de la copie : … » dans le dialogue | intégration « inspection avant import… » ; e2e « tableau de bord… import : ce qui sera retiré » |
| D-Q6 : « version validée » = version en place au passage à un état `done` ; afficher le libellé de l'état | confirmé | `DocumentDetail.lastValidatedStateLabel` ; badge « Version validée : v1 (état « Validée ») » | intégration « parcours complet » ; e2e ci-dessus |
| D-Q7 : encart au tableau de bord | retenu | `FeatureModule.cockpitCards` : encart « Documents à examiner » (version postérieure à la validation, fichier modifié hors application) ; vues génériques après EC-09 (coordination) | e2e « tableau de bord : encart « Documents à examiner »… » |
| D-8, D-9 | retenues (EC-21, EC-22) | à reprendre quand la coordination publiera l'indicateur | — |
| H-3 (chantier H) : provenance à l'import d'un document | demande transmise | `documents.importFile.origin` facultatif `{ kind: 'import', importId, sourceLabel }`, enregistré par le noyau sur l'objet document | intégration « provenance d'un document importé (H-3) » |

Vérifications (après fusion de `origin/claude/cool-curie-c6snmd` en `cb19038`, qui intègre déjà les relances 1 à 3 de
D) : `npm run verify` → typecheck OK, frontières conformes, 34 fichiers / 332 tests Vitest, 27 parcours e2e Electron
réels (Linux, dont 3 parcours `documents.spec.ts` avec relance) ; `npm run licenses` → OK, aucune dépendance ajoutée.
Word sous Windows : non vérifié. Statut : relance 4 réalisée et vérifiée sur la branche D ; intégration de la
relance 4 sur l'assemblage à faire par la coordination.
