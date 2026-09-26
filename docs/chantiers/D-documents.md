# Chantier D — Documents : modèles, génération, versions, divergences

- **Branche** : `claude/chantier-d-documents` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-23, UC-24, UC-25, UC-26, UC-27, UC-28 ; étape « document » du parcours transversal 1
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
application »** : rien n'est perdu ni écrasé. Statut documentaire = workflow du type (écrit par le noyau, fiche de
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
- Emplacements dans des zones de texte, liens hypertexte, révisions suivies ou champs Word : non remplacés (laissés
  visibles ; un emplacement non reconnu n'est jamais supprimé en silence). Un seul niveau de liste (pas de listes
  imbriquées), une liste par ligne de tableau. Images non gérées.
- Un contrôle de contenu supprimé dans Word est signalé « emplacement retiré du document » ; si l'utilisateur tape
  hors des contrôles, ce texte n'est pas comparé (il reste dans la version et dans la recherche).
- Recherche par contenu de la **dernière** version seulement ; recherche simple (sous-chaîne sans accents), sans index.
- Les modèles se valident contre la dernière version **publiée** de la méthode ; la compatibilité avec un brouillon du
  Studio passe par `documents.checkMethodVersion` (pas encore affichée dans le Studio : demande D-3).
- Les numéros de version des documents et modèles sont propres au module (pas de lien avec les « versions » de la
  méthodologie Exempleville, qui reste un pack facultatif non utilisé ici).

### Questions ouvertes

- A4 (formats documentaires) : DOCX d'abord reste une hypothèse ; ODT/Markdown s'ajouteraient par un adaptateur.
- Faut-il qu'une nouvelle version d'un document validé repasse automatiquement à un état « brouillon » ? Non fait : ce
  serait une règle métier ; la version validée reste marquée et l'historique signale la nouvelle version.
- D-1 à D-6 ci-dessus (méthode fournie avec type de document, libellés Studio/journal, impact en migration, docs
  partagées, messages ZIP).
