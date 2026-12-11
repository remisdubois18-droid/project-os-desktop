# CR-MODELE — Compte rendu de réunion avec le modèle de l'organisation (Word, ODT, PDF)

- Chantier inscrit le 2026-12-05 par la coordination (D-282) ; reprend `UC32.compte-rendu-fichier` (REV-RE-4) du chantier PIL, clos
  à cette inscription, d'après son bilan de reprise `docs/chantiers/bilans-2026-12-05/PIL.md` (§ 3 A1, § 5) ; fiche écrite sur le
  code actuel (la § 4.6 de la fiche PIL, écrite sur une tête ancienne, est périmée) ; passage CH-312. *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- **Étape 0 lancée maintenant** (contrat v3) : **niveau 1, Opus 5.5, effort moyen**. Branche `claude/cr-modele-0`, partie de
  `claude/orch-sauvegarde`. **UC** : UC-32, UC-23, UC-25. Passage **CH-312**. En parallèle de PIL-DOC.
- **Étapes 1 (moteur) et 2 (écran et branchement)** : écrites ci-dessous, lancées **après l'intégration de l'étape 0**.
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier CR-MODELE`.

## Constat de départ (bilan, vérifié par lecture de `origin/main` `c08da9a7e`)

- Fait : `meetings.exportMinutes` (`src/core/contracts/api/meetings.ts` l. ~483-490, `format: 'html' | 'docx'`), rendu par
  `src/backend/modules/meetings/minutes-export.ts`, choix du format dans `src/renderer/features/meetings/MinutesPanel.tsx` ; les
  courriels (BAO-9, CONN-M365-2) joignent ce même fichier.
- Manque : le **modèle de l'organisation**, l'**ODT** et le **PDF**. `src/core/documents/sources.ts` n'a aucune source « réunion » ;
  publier un modèle exige un rattachement à une méthode et un type ; le modèle fourni `generique.compte_rendu`
  (`src/core/documents/library.ts` l. 50) tire ses lignes des éléments du projet, pas de la réunion.

## Décisions de la coordination (C-a à C-e du bilan, D-267, au plus prudent, réversibles)

- **C-a** : le Word et le HTML « sans modèle » restent à côté du modèle ; rien ne disparaît ; les courriels sont inchangés (Marc
  exporte toujours le Word simple ; Léa choisit « CR Structure »).
- **C-b** : s'il y a plusieurs modèles, on choisit à chaque création ; le dernier publié est présélectionné ; un modèle neutre est
  fourni ; pas de modèle rattaché à un type de réunion.
- **C-c** : PDF seulement par LibreOffice installé ; sinon Word et ODT, avec un message (suite de D-259 : pas de PDF simple sans
  modèle).
- **C-d** : la marque « modèle de compte rendu » ne change **aucune table copiée entre PC** (`document_templates` est copiée) : elle
  est déduite des correspondances du modèle. Toute variante avec une colonne nouvelle attend la synchronisation (SD, en pause).
- **C-e** : le point ouvert de PIL-V (« fiche + éléments ») est sans objet avec D-275.
- **Liste de sources fermée** : un modèle de compte rendu ne lit que la réunion et sa version publiée (`cr.*`, `reunion.*`,
  `project.name|code`, `generation.*`, liste `cr.sections`) ; les sources `cr.*` sont interdites ailleurs ; jamais un élément du
  projet (sinon fuite).
- Hors de ce chantier : la remise du fichier du compte rendu à un invité sur son PC (D-PIL-12, C1 du bilan) → SD ; les points B1 à
  B6 du bilan → EQUIPE-DROITS (demandes reçues, en pause).

## Fichiers attribués

*(Coordination, 2026-12-07, CH-327 : les étapes 0 à 2 sont livrées et intégrées ; leurs fichiers ne sont plus attribués à CR-MODELE et sont listés plus bas pour l'historique. CR-MODELE, en pause depuis le 2026-12-05, ne garde que l'étape 3.)*

- **Étape 3 (réserves R5, présélection unique)** : `src/core/documents/minutes-sources.ts`, `src/renderer/features/documents/TemplatesPage.tsx`,
  `src/renderer/features/meetings/MinutesPanel.tsx`, une aide nouvelle `src/renderer/features/documents/minutes-preselection.ts` si nécessaire,
  `tests/integration/cr-modele-export.test.ts`, `tests/unit/cr-modele-sources.test.ts`, `docs/guide/09-reunions-enregistrements.md`, ce journal.

## Fichiers des étapes livrées (historique, plus attribués)

- **Étape 0 (contrat v3)** : src/core/contracts/api/meetings.ts (meetings.exportMinutes : templateId? facultatif, format
  étendu à html | docx | odt | pdf, odt et pdf seulement avec un modèle ; anciens appels inchangés, courriels compris) ;
  src/core/contracts/api/documents.ts (seulement si une forme du rendu interne doit y être déclarée) ; docs/CONTRACTS.md (ligne
  § 8) ; nouveau tests/unit/cr-modele-contrat.test.ts ; ce journal.
- **Étape 1 (moteur, après l'étape 0)** : nouveaux src/core/documents/minutes-sources.ts et src/core/documents/library-minutes.ts,
  une ligne dans src/core/documents/library.ts ; **passages limités** sur src/backend/modules/documents/service.ts (publication
  sans rattachement pour ce seul usage, validation des sources, rendu, conversion PDF par le convertisseur existant) et
  src/backend/modules/documents/index.ts (zone SD en pause : passage annoncé, sans migration) ; service interne rendu par le module
  des documents (précédent : PEOPLE_DIRECTORY_SERVICE, sans clé de catalogue nouvelle) ; nouveaux tests/unit/cr-modele-sources.test.ts,
  tests/integration/cr-modele-rendu.test.ts.
- **Étape 2 (écran, après l'étape 1)** : src/backend/modules/meetings/minutes-export.ts, src/renderer/features/meetings/MinutesPanel.tsx,
  src/renderer/features/documents/TemplatesPage.tsx (import d'un modèle de compte rendu, aperçu sur une réunion),
  docs/guide/08-documents-modeles.md, docs/guide/09-reunions-enregistrements.md ; nouveaux tests/integration/cr-modele-export.test.ts,
  tests/unit-web/cr-modele-panneau.test.ts, tests/e2e/cr-modele.spec.ts.

## Travail

### Étape 0 (niveau 1)

1. Contrat v3 de `meetings.exportMinutes` (ci-dessus) ; nom du fichier `CR-<référence>-v<n>-<modèle>.<ext>`, une pièce par version,
   format et modèle ; décrire au contrat la liste de sources fermée et l'interdiction des sources `cr.*` ailleurs.
2. Essai **rouge d'abord** (`cr-modele-contrat`) : `odt` ou `pdf` sans modèle refusés ; anciens appels (`html`, `docx`, sans modèle)
   acceptés à l'identique. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest (`cr-modele-contrat`, essais du
   contrat des réunions), `node scripts/controle/check-overlaps.mjs --statique --chantier CR-MODELE`. Aucune migration.

### Étape 1 (niveau 1, après l'étape 0)

Essais rouges d'abord : source d'élément refusée dans un modèle de compte rendu ; `cr.*` refusée dans un modèle ordinaire ;
participants pris dans la version publiée ; texte sur plusieurs lignes ; fichier rempli depuis la version 2 (ni le brouillon ni la
version 1) ; DOCX et ODT relus ; PDF sans LibreOffice refusé (`UNSUPPORTED`) ; compte qui ne lit pas la réunion refusé ; modèle
DOCM refusé. Témoins verts : `documents*`, `scr-a5*`, `scr-a6*`, `minutes-*` ; `migrations-frozen` inchangé ; une mutation par refus.

### Étape 2 (niveau 2, après l'étape 1)

Parcours : Léa importe le modèle, le publie, crée le Word avec le modèle et l'exporte ; PDF seulement si LibreOffice est présent.
Témoins verts sans adaptation : `scr-a5-export`, `scr-a5b-doublon`, `scr-a6-docx`, `bao9-*`, `conn-m365-*`. Guide 8 et 9.

**Jamais** : le registre, `.github/`, une migration sur une table copiée entre PC, `src/core/access/**`, `src/backend/modules/sync/**`.

## Corrections de la relecture du moment A (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-282.)*

Relecture indépendante (niveau 1, Opus 5.5) : « prête avec corrections ».

1. **Garde (étape 0)** : `src/backend/modules/meetings/minutes-export.ts` (l. ~50, `const ext = p.format === 'docx' ? 'docx' : 'html'`)
   est attribué à l'étape 0 **pour une garde seulement** : `templateId`, `odt` ou `pdf` → `UNSUPPORTED` jusqu'à l'étape 2 (jamais un
   fichier `.html` produit en silence) ; un cas passé par `app.call` dans l'essai rouge.
2. **Formats selon le modèle** : `html` avec `templateId` est refusé ; écrire quel format de modèle (`TEMPLATE_FORMATS`,
   `src/core/contracts/api/documents.ts` l. ~114) donne `docx`, `odt` ou `pdf` ; cas dans l'essai rouge.
3. **Nom de la pièce** : définir `<modèle>` dans `CR-<référence>-v<n>-<modèle>.<ext>` (nom du modèle passé par `safeFileName` **et sa
   version**) et la règle quand le modèle change de version (deux modèles de même nom, modèle renommé : jamais une pièce périmée prise
   pour la bonne ; l'unicité se fait par le nom, `minutes-export.ts` l. ~78).
4. **Liste fermée** : énumérer `reunion.*` champ par champ et **exclure** les champs `reunion.fields.*` de type référence (ils
   nommeraient un élément du projet) ; écrire la liste dans le commentaire de `SourcePath` (`documents.ts` l. ~30-40 : le passage sur
   `documents.ts` est donc nécessaire, pas « si besoin ») ; dire sous quelle clé de liste vit `cr.sections` (précédent `@etapes`).
5. **Contrat des étapes 1 et 2** : déclarer dès l'étape 0 ce qu'il faut pour l'aperçu sur une réunion (`documents.previewTemplate`
   n'accepte que `projectId`), l'édition des correspondances d'un modèle sans rattachement (`documents.sources` n'accepte que
   `methodKey` et `typeKey`), la présélection C-b, et la règle de déduction C-d (brouillon encore sans correspondance compris) — ou la
   règle écrite qui permet de s'en passer. `src/renderer/features/documents/TemplateView.tsx` est ajouté à l'étape 2.
6. **Témoins nommés** (à garder verts sans adaptation) : `scr-a5-export`, `scr-a5b-doublon`, `scr-a6-docx`, `coord-d267-docx-date`,
   `c1-compte-rendu-choix`, `bao9-piece-smtp`, `conn-m365-piece`.
7. **Coordination** : `docs/CONTRACTS.md` § 8 est écrit par la coordination à l'intégration (pas par la session) ; jeton CH-131
   (contrat des documents) donné à CR-MODELE ; annonce P-6 à SD avant l'étape 1 ; le commentaire de `connectors.ts` l. ~233 (« ceux de
   `meetings.exportMinutes` ») deviendra inexact : noté pour la zone des connecteurs.

## Journal

### 2026-12-05 — Étape 0 (contrat v3), note de livraison *(session CR-MODELE, étape 0)*

**Contrat écrit** (résultat vérifié par l'essai ; `docs/CONTRACTS.md` non touché, à écrire par la coordination à l'intégration) :

- `meetings.exportMinutes` (`src/core/contracts/api/meetings.ts`) : `templateId?` facultatif ; `format` ∈ `MINUTES_EXPORT_FORMATS`
  (`html | docx | odt | pdf`) ; `odt`/`pdf` sans modèle → `VALIDATION` ; avec modèle, format obligatoire et jamais `html` →
  `VALIDATION`. Anciens appels (`html`, `docx`, `targetPath`, `overwrite`, courriels) acceptés et rendus à l'identique.
- Formats selon le modèle (`MINUTES_TEMPLATE_OUTPUTS`, `documents.ts`) : modèle `docx` → `docx` ou `pdf` ; modèle `odt` → `odt`
  ou `pdf` ; aucun autre format de modèle (ni `docm` et variantes à macros, ni `fodt`, `rtf`…) ; pas de conversion DOCX ↔ ODT ;
  `pdf` = conversion du rendu natif par le convertisseur facultatif, absent → `UNSUPPORTED` (C-c).
- Nom de la pièce : `CR-<référence>-v<n>-<nom>-m<k>-<empreinte>.<ext>` (`<nom>` du modèle borné à `MINUTES_TEMPLATE_NAME_MAX` = 40,
  `<k>` version publiée du modèle utilisée, `<empreinte>` 8 signes hexadécimaux du SHA-256 du rendu natif DOCX/ODT), passé par
  `safeFileName`, empreinte et extension jamais tronquées. Unicité par le nom (comme SCR-A5b) ; toute variation (version ou nom du
  modèle, donnée lue) change le nom → nouvelle pièce, l'ancienne intacte ; deux modèles de même nom ne se confondent jamais.
- Liste de sources fermée écrite dans le commentaire de `SourcePath` et en constantes (`MINUTES_SCALAR_SOURCES`,
  `MINUTES_SOURCE_PATTERNS`, `MINUTES_SOURCE_PREFIXES`, `MINUTES_SECTIONS_LIST = '@cr.sections'`, `MINUTES_LIST_COLUMNS`,
  `MINUTES_REUNION_EXCLUDED_FIELD_TYPES = ['reference']`) : `cr.*` champ par champ (version publiée, figée), `reunion.*` champ par
  champ, `reunion.fields.<clé>` hors `reference`, `project.name|code`, `generation.*` ; préfixes `cr.`/`reunion.` et `@cr.sections`
  interdits ailleurs.
- Contrat des étapes 1-2 **déclaré** en commentaire dans `documents.ts` (points 1 à 7) : marque C-d déduite (brouillon sans
  correspondance compris), publication sans rattachement, `documents.sources` `{ usage: 'minutes', meetingId? }`,
  `validateBindings`, `previewTemplate` `meetingId`/`minutesVersion` (mode `'meeting'`), `listTemplates` `usage: 'minutes'`
  (présélection C-b), service interne `session.service`. Ces paramètres ne sont **pas** encore dans les schémas : l'étape qui les
  implémente les ajoute dans le même commit (jamais un paramètre accepté puis ignoré). Aucune méthode nouvelle, donc aucune clé au
  catalogue des droits.
- Garde (`src/backend/modules/meetings/minutes-export.ts`) : `templateId`, `odt` ou `pdf` → `UNSUPPORTED` avant toute lecture ou
  écriture, jusqu'à l'étape 2.

**Fichiers** : `src/core/contracts/api/meetings.ts`, `src/core/contracts/api/documents.ts`, `src/backend/modules/meetings/minutes-export.ts`
(garde seulement), `tests/unit/cr-modele-contrat.test.ts` (nouveau), ce journal. Aucune migration.

**Commandes et résultats** (résultats vérifiés, Linux) :

- `node scripts/controle/check-overlaps.mjs --statique --chantier CR-MODELE` au début et à la fin : « aucun chevauchement trouvé »
  (0 bloquant ; signalements déjà connus : attributions doubles SD/CR-MODELE sur `documents/**` et `docs/CONTRACTS.md`, CH-131).
- Rouge d'abord : `npx vitest run tests/unit/cr-modele-contrat.test.ts` → 6 échecs sur 8 avant le contrat ; 8/8 après.
- Mutation : garde neutralisée → l'essai `app.call` échoue (1 échec) ; garde rétablie.
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
- Témoins nommés, un à la fois, tous verts sans adaptation : `scr-a5-export` 4/4, `scr-a5b-doublon` 3/3, `scr-a6-docx` 3/3,
  `coord-d267-docx-date` 1/1, `c1-compte-rendu-choix` (intégration 16/16, unit-web 14/14), `bao9-piece-smtp` 17/17,
  `conn-m365-piece` 10/10. Autres appelants : `bao9-piece-commune` 9/9, `acces-canaux-reunion` 34/34,
  `sondages-reunion-compte-rendu` 15/15, `equipe-droits-g1a-compilation` 36/36, `equipe-droits-g1a-sens-inchange` 1/1, `access`
  26/26, `contrat-c5` 17/17, `contrat-k14` 23/23, `capture-declarations` 6/6, `contrats-bornes-sec-d7` 12/12.
- Non exécuté : suite complète, e2e (hors consigne de l'étape 0).

**Ce que l'étape 1 devra faire** : `minutes-sources.ts` (validation et résolution de la liste fermée sur ces constantes),
`library-minutes.ts` (modèle neutre), publication sans rattachement d'un modèle marqué, refus `cr.*`/`reunion.*`/`@cr.sections`
dans tout autre modèle, ajouts de schémas des points 3 à 5 avec leur implémentation, service interne de rendu reproductible à
l'octet, PDF par le convertisseur existant ; essais rouges listés plus haut, plus « deux rendus égaux à l'octet » (l'empreinte du
nom en dépend). **Étape 2** : remplacer la garde par le branchement (nom de pièce ci-dessus), point 6 (`listTemplates`
`usage: 'minutes'`), écrans et guides ; garder les témoins nommés verts.

**Choix de la session, à confirmer** (au plus prudent, réversibles) :

1. Avec modèle, `format` obligatoire (pas de format implicite).
2. Modèles admis : `docx` et `odt` seulement (`fodt`, `rtf`, variantes à macros exclues) ; pas de conversion croisée DOCX ↔ ODT.
3. Empreinte du contenu dans le nom de la pièce (plutôt qu'un fragment d'identifiant du modèle) : garantit qu'aucune pièce périmée
   n'est rendue, y compris quand le titre ou la date de la réunion change après publication — ce qu'un nom sans empreinte ne
   garantissait pas.
4. `generation.date` / `generation.author` / `generation.version` = date de publication, auteur de la publication, numéro de la
   version (pas la date du jour) : rendu reproductible.
5. Marque C-d : un brouillon sans correspondance reste un modèle ordinaire ; rattacher un modèle marqué à une méthode est refusé.
6. Liste `@cr.sections` : filtre `all` seulement.
7. Contrat des étapes 1-2 déclaré en commentaire, schémas ajoutés par l'étape qui implémente.

**Questions** : (a) le nom de pièce avec empreinte (`…-m3-1a2b3c4d.docx`) convient-il à l'usage, ou faut-il un nom plus lisible
avec un autre mécanisme d'unicité ? (b) `reunion.*` est lu au moment de l'export (comme le titre de l'export simple actuel) : figer
ces valeurs à la publication demanderait une migration (hors chantier). (c) Rappel coordination : `docs/CONTRACTS.md` § 8, annonce
P-6 à SD avant l'étape 1, commentaire de `connectors.ts` l. ~233 (`M365_MINUTES_FORMATS`) devenu inexact pour la zone des
connecteurs (les courriels restent `docx | html`, ce qui est voulu par C-a).

### Moment C de l'étape 0 (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**. Intégrée dans `claude/orch-sauvegarde` (`1bd6ea178`). Retouches de la
coordination (CH-314) : `docs/CONTRACTS.md` § 8 écrit ; commentaire de `M365_MINUTES_FORMATS` (`connectors.ts`) corrigé ;
`tests/qualite/params.ts` : le balayage des droits sonde de nouveau `meetings.exportMinutes` (il la sautait sans le dire, car
`templateId` était rempli sans `format`). Jeton CH-131 gardé par CR-MODELE jusqu'à l'étape 2 ; annonce P-6 à SD avant l'étape 1.
**Choix 3 (empreinte dans le nom de la pièce) remonté au propriétaire** ; les choix 1, 2, 4 à 7 restent des choix de la coordination,
prudents et réversibles. Suite : étape 1.

**Lancement de l'étape 1 (ORCH, 2026-12-05)** : niveau 1, Opus 5.5, effort moyen, branche `claude/cr-modele-1`. **Annonce P-6 à SD
faite** : SD est en pause (D-282), aucune session SD n'est ouverte ; l'étape 1 écrit dans `src/backend/modules/documents/**` sous le
jeton CH-131, gardé par CR-MODELE jusqu'à l'étape 2. Le choix 3 (nom de la pièce) attend le propriétaire : l'étape 1 garde le nom
écrit à l'étape 0 sans l'étendre et ne rend aucune pièce visible tant que la garde de l'étape 0 reste en place.

### Étape 1

#### 2026-12-05 — Étape 1 (moteur), note de livraison *(session CR-MODELE, étape 1)*

**UC couverts** (moteur seulement, sans écran ni export branché) : UC-32 (compte rendu d'une réunion avec le modèle de
l'organisation), UC-23 (modèle de compte rendu importé, publié sans rattachement), UC-25 (remplissage depuis la version publiée).
**Rien n'est visible de l'utilisateur** : la garde `UNSUPPORTED` de `minutes-export.ts` (étape 0) est en place, intacte ; aucune
pièce n'est rangée ; le nom de la pièce (choix 3, en attente du propriétaire) n'est ni construit ni étendu : le service rend
seulement ses parties déjà écrites au contrat (nom et version du modèle, empreinte du rendu natif).

**Fait (résultat vérifié par les essais)** :

- `src/core/documents/minutes-sources.ts` (nouveau, pur) : marque déduite C-d (`isMinutesTemplate` : sans rattachement et
  correspondances de la dernière version nommant `cr.*`, `reunion.*` ou `@cr.sections`) ; catalogue de la liste fermée
  (`minutesSourceCatalog`) ; validation contre la liste fermée (`validateMinutesBindings` : format `docx`/`odt` seulement, sources,
  liste `@cr.sections` filtre `all` et colonnes `title|body|kind|key`, champ `reunion.fields.<clé>` de type `reference` refusé
  quand le type est connu) ; refus des sources réservées dans un modèle rattaché (`reservedMinutesIssues`) ; résolution
  (`resolveMinutesScalar`, `buildMinutesRenderModel`) depuis la **version publiée** seulement (`cr.participants` = texte de la
  section `participants` de la version, jamais la liste vivante ; `generation.*` = publication ; sauts de ligne gardés) ; tout
  chemin hors liste rendu absent, jamais lu ; clé et types du service interne (`MINUTES_RENDER_SERVICE`, `MinutesRenderService`).
- `src/core/documents/library-minutes.ts` (nouveau) : modèle neutre `generique.compte_rendu_reunion` v1 et ses correspondances
  fournies (`libraryBindings`) ; `library.ts` : `libraryTemplate` le trouve par sa clé (une ligne, plus son import).
- `src/backend/modules/documents/service.ts` (passage limité) : `minutesSources`, `minutesMarked`, `minutesIssuesFor`,
  `previewMinutes`, `minutesTemplateCheck`, `renderMinutesNative` (rendu natif réécrit avec des dates d'entrées fixes, ordre et
  entrées stockées gardés : **égal à l'octet**) ; `validateBindingsOf` (modèle marqué → liste fermée) ; `publishTemplateVersion`
  (modèle marqué publié sans rattachement, `validated_method_version` nul, historique « modèle de compte rendu de réunion ») ;
  `issuesFor` (sources réservées refusées dans un modèle rattaché, motif explicite) ; `associateTemplate` (modèle marqué →
  `CONFLICT`) ; `addFromLibrary` (correspondances fournies du modèle neutre, `[]` pour les autres : inchangé).
- `src/backend/modules/documents/index.ts` (passage limité, sans migration) : `documents.sources` `{ usage: 'minutes',
  meetingId? }` et `documents.previewTemplate` `meetingId`/`minutesVersion` lisent la réunion par `ctx.app.call('meetings.get')`
  (refus propagé) ; service interne inscrit à l'ouverture de l'espace (`onSessionOpen`, précédent `PEOPLE_DIRECTORY_SERVICE`) :
  modèle contrôlé **avant** toute lecture de la réunion, réunion lue par le lecteur donné (l'API sous le compte de l'appel), PDF
  par `derivePdf` (famille texte) → `UNSUPPORTED` sans LibreOffice (C-c).
- `src/core/contracts/api/documents.ts` (jeton CH-131) : points 3 et 5 du contrat ajoutés aux schémas **avec** leur
  implémentation (union de `documents.sources` ; `previewTemplate` avec `meetingId` et `minutesVersion`, exclusifs de
  `projectId` ; `TemplatePreview.mode` reçoit `'meeting'`). Point 4 sans changement de schéma ; point 6 (`listTemplates`
  `usage: 'minutes'`) laissé à l'étape 2, comme prévu. Aucune méthode nouvelle, aucune clé au catalogue des droits.

**Fichiers** : `src/core/documents/minutes-sources.ts` (nouveau), `src/core/documents/library-minutes.ts` (nouveau),
`src/core/documents/library.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts`,
`src/core/contracts/api/documents.ts`, `tests/unit/cr-modele-sources.test.ts` (nouveau), `tests/integration/cr-modele-rendu.test.ts`
(nouveau), ce journal. Aucune migration ; `migrations-frozen` inchangé ; `docs/CONTRACTS.md`, registre, `.github/`,
`src/core/access/**`, `minutes-export.ts` non touchés.

**Commandes et résultats** (Linux, résultats vérifiés) :

- `node scripts/controle/check-overlaps.mjs --statique --chantier CR-MODELE` au début : « aucun chevauchement trouvé » (signalements
  déjà connus : attributions doubles SD/CR-MODELE, CH-131, CH-134 ; `TemplatesPage.tsx` à l'étape 2). À la fin : « aucun chevauchement trouvé » (mêmes signalements).
- Rouge d'abord : `cr-modele-sources` sans le module → échec de l'import (aucun essai exécutable) ; `cr-modele-rendu` sur la base
  sans `service.ts`, `index.ts`, `documents.ts` de l'étape → **12 échecs sur 12**. Après : `cr-modele-sources` **11/11**,
  `cr-modele-rendu` **13/13** (dont le PDF réel par le LibreOffice du poste d'essai ; essai sauté là où il manque).
- Mutations, une par refus, toutes tuées : source hors liste acceptée ; `cr.*` acceptée dans un modèle ordinaire ; PDF rendu en
  Word sans convertisseur ; réunion lue directement sans l'API (lecture privilégiée) — le rendu permis reste vert, seul le refus
  la détecte ; contrôle du format `docm` retiré (au rendu et à la validation) ; version non publiée prise au brouillon ; version
  demandée remplacée par la dernière ; participants pris dans la liste vivante ; champ `reference` lu ; rattachement d'un modèle
  marqué ; aperçu « réunion » d'un modèle ordinaire ; rendu d'un modèle ordinaire ; format croisé DOCX → ODT ; dates d'entrées
  non fixées (reproductibilité). Deux mutants ont d'abord survécu (rattachement masqué par la règle « déjà publié », rendu d'un
  modèle ordinaire non essayé) : essais renforcés, puis tués.
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes » ;
  `node scripts/build.mjs` : « Build terminé ».
- Témoins, un fichier à la fois, tous verts sans adaptation : intégration `documents-*` (21 fichiers, de 1/1 à 32/32, dont
  `documents` 32/32 et `documents-replication-deux-postes` 27/27), unitaires `documents*` (5 fichiers), unit-web `documents-*` (3)
  et `minutes-motif` 3/3, `scr-a5-export` 4/4, `scr-a5b-doublon` 3/3, `scr-a6-docx` 3/3, `minutes-*` unitaires (5 fichiers),
  `cr-modele-contrat` 8/8, `migrations-frozen` 176 passés, 1 sauté (inchangé). Autres appelants des schémas touchés :
  `bao13-bibliotheque` 13/13, `doc-modeles-deux-postes` 16/16, `equipe-droits-g1a-compilation` 36/36,
  `equipe-droits-g1a-sens-inchange` 1/1, `sm19-modele-herite` 7/7, `acces-fuites-imports-apercu` 5/5.
- Contrôle statique de fin : « aucun chevauchement trouvé » (mêmes signalements qu'au début).
- Non exécuté : suite complète, e2e (dont `tests/qualite/droits-balayage.spec.ts`, qui sonde les schémas élargis de
  `documents.sources` et `documents.previewTemplate` : à faire au moment C par la fusion à blanc complète), `npm run licenses`
  (aucune dépendance ajoutée).

**Limites** :

- Le service interne ne contrôle pas lui-même un droit sur le modèle (modèle d'espace, comme `documents.getTemplate`) : le droit
  de l'export est celui de `meetings.exportMinutes`, contrôlé par l'appel à l'étape 2 ; la réunion est toujours lue par l'API.
- `reunion.fields.<clé>` : refus d'un champ `reference` à la validation seulement quand on connaît le type (catalogue avec
  `meetingId`) ; sans réunion, accepté par sa forme et **jamais rendu** (contrôle au rendu, essayé).
- Le catalogue `{ usage: 'minutes', meetingId }` donne les sections de la dernière version publiée (ou du brouillon s'il n'y en a
  aucune) : ce sont seulement des clés et des titres, lus par `meetings.get` sous le compte de l'appel.
- Rendu PDF : dérivé du rendu natif par LibreOffice ; le PDF lui-même n'est pas reproductible à l'octet (l'empreinte du nom porte
  sur le rendu natif, comme écrit au contrat).

**Choix de la session, à confirmer** (au plus prudent, réversibles) :

1. Modèle neutre **hors** de la liste `documents.library` (catalogue d'avant et témoins inchangés), ajouté par sa clé
   `generique.compte_rendu_reunion` ; l'écran de l'étape 2 décide où le proposer. `library.ts` reçoit une ligne et son import.
2. Un modèle de compte rendu au brouillon qui retire toutes ses sources de compte rendu redevient ordinaire (C-d) : son rendu est
   alors refusé même si une version publiée en avait.
3. Le contrôle du modèle (marque, format, version publiée, liste fermée revalidée) précède toute lecture de la réunion ; le format
   `docm` et les autres variantes sont refusés à la validation, à la publication et au rendu (`VALIDATION`).
4. Aperçu « réunion » : permis pour un brouillon de modèle marqué ; les problèmes de liste fermée vont au rapport, sans refus ;
   les sources hors liste y sont absentes, jamais lues.

**Questions** : (a) choix 3 de l'étape 0 (empreinte dans le nom de la pièce) toujours en attente du propriétaire : l'étape 2 en
dépend ; (b) où proposer le modèle neutre (bibliothèque visible ou écran des modèles de compte rendu) ; (c) coordination :
`docs/CONTRACTS.md` § 8 à compléter des points 3 et 5 désormais aux schémas (`documents.sources` union, `previewTemplate`
`meetingId`/`minutesVersion`, `TemplatePreview.mode` `'meeting'`).

### Moment C de l'étape 1 (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**, aucune bloquante. Intégrée dans `claude/orch-sauvegarde` (`2a952c250`). Retouches
de la coordination (CH-317) : commentaire de `cr.publishedAt` aligné sur le rendu (JJ/MM/AAAA, R4) ; `tests/qualite/params.ts` garde la
sonde de la portée projet de `documents.previewTemplate` (R6) ; `docs/CONTRACTS.md` § 8 ; registre (nom de pièce avec code **confirmé
par D-284 (4)**, R7). **À faire par l'étape 2** : R1 (essai d'aperçu discriminant : un compte qui lit les modèles de tout l'espace mais
pas la réunion → `FORBIDDEN`) ; R2 (version 1 du modèle publiée, version 2 en brouillon : le rendu prend la version 1,
`templateVersion` = 1) ; R3 (`minutes-export.ts` passe `(id) => ctx.app.call('meetings.get', { meetingId: id })` et un essai garde le
refus) ; R5 (libellé de `cr.meetingType` quand le type a changé après la publication). Ouverts : placement du modèle neutre (choix 1
de la session : **écran des modèles de compte rendu**, choix de la coordination au plus prudent, réversible) ; choix 2 à 4 de la session
gardés ; l'aperçu sur une réunion exige la lecture des modèles de tout l'espace (catalogue des droits : EQUIPE-DROITS, en pause) ;
rejeu par un poste d'avant (SD, en pause). Suite : **étape 2**.

### Étape 2

#### 2026-12-05 — Étape 2 (écran et branchement), note de livraison *(session CR-MODELE, étape 2)*

**UC couverts** : UC-32 (compte rendu d'une réunion exporté avec le modèle de l'organisation), UC-23 (import et publication d'un
modèle de compte rendu à l'écran), UC-25 (fichier rempli depuis la version publiée). Branchement **visible** : la garde
`UNSUPPORTED` de l'étape 0 est **retirée**, remplacée par le vrai rendu (jamais un paramètre accepté puis ignoré).

**Fait (résultat vérifié, voir les commandes)** :

- `src/backend/modules/meetings/minutes-export.ts` : avec `templateId`, appel du service interne `documents.minutesRender`
  (`MINUTES_RENDER_SERVICE`) ; format `docx | odt | pdf` demandé et contrôlé par le service ; **R3** : la réunion est lue par
  `(id) => ctx.app.call('meetings.get', { meetingId: id })` (même lecteur pour le service), refus propagé tel quel, rien rangé ni
  écrit ; nom de la pièce `CR-<réf>-v<n>-<nom du modèle, 40 signes>-m<k>-<empreinte>.<ext>` (nom avec code confirmé D-284 (4)) ;
  rangement et fichier choisi (R-41) comme avant ; un seul rangement par nom (SCR-A5b). Les exports sans modèle (HTML, Word
  simple, courriels) sont inchangés.
- `src/renderer/features/documents/TemplatesPage.tsx` : bloc **Modèles de compte rendu de réunion** (import dédié sans méthode
  ni destination, **modèle neutre proposé ici** par sa clé `generique.compte_rendu_reunion`, liste des modèles marqués avec
  leur état de publication) ; `src/renderer/features/documents/TemplateView.tsx` : « Utiliser comme modèle de compte rendu de
  réunion » (état d'écran seul, marque déduite, C-d), correspondances sur le catalogue `documents.sources { usage: 'minutes' }`,
  publication, **aperçu sur une réunion** dont le compte rendu est publié (`documents.previewTemplate { meetingId }`).
- `src/renderer/features/meetings/MinutesPanel.tsx` : case **Avec un modèle de l'organisation** (décochée : export simple
  inchangé), liste des modèles publiés, le dernier publié présélectionné (C-b), choix refait à chaque export ; formats selon le
  modèle (Word ou ODT ; PDF grisé avec son message sans LibreOffice, `documents.converterStatus`).
- Guides `docs/guide/08-documents-modeles.md` (section « Modèle de compte rendu de réunion », ligne d'état) et
  `09-reunions-enregistrements.md` (export avec modèle, nom de la pièce, limite R5).
- **R1** : un compte qui lit les modèles de tout l'espace (`templates`) mais pas la réunion → `FORBIDDEN` à l'aperçu **et** à
  l'export ; **R2** : version 1 du modèle publiée, version 2 en brouillon → rendu et nom de la version 1 (`-m1-`), publiée →
  nouvelle pièce `-m2-`, ancienne intacte ; **R3** : essai du refus avec un `ctx` dont `meetings.get` refuse ; **R5** : voir limites.

**Fichiers** : `src/backend/modules/meetings/minutes-export.ts`, `src/renderer/features/meetings/MinutesPanel.tsx`,
`src/renderer/features/documents/TemplatesPage.tsx`, `src/renderer/features/documents/TemplateView.tsx`,
`docs/guide/08-documents-modeles.md`, `docs/guide/09-reunions-enregistrements.md`, `tests/integration/cr-modele-export.test.ts`
(nouveau), `tests/unit-web/cr-modele-panneau.test.ts` (nouveau), `tests/e2e/cr-modele.spec.ts` (nouveau), ce journal ;
**un essai de l'étape 0 adapté** : `tests/unit/cr-modele-contrat.test.ts` (le seul essai qui prouvait la garde `UNSUPPORTED` que
la consigne retire attend maintenant `NOT_FOUND` d'un modèle inconnu, rien produit). Aucune migration ; ni registre, ni
`.github/`, ni `docs/CONTRACTS.md`, ni `src/core/access/**`, ni `sync/**`, ni `documents.ts`/`service.ts`/`index.ts` touchés.
Aucune dépendance ajoutée.

**Commandes et résultats** (Linux) :

- `node scripts/controle/check-overlaps.mjs --statique --chantier CR-MODELE` au début : « aucun chevauchement trouvé » (mêmes
  signalements connus : attributions doubles SD/CR-MODELE, CH-131). À la fin : « aucun chevauchement trouvé » (mêmes signalements).
- Rouge d'abord : `cr-modele-export` sur la base (garde en place) → **8 échecs sur 10** (R1 déjà vert : il est tenu par la
  couche des droits, essai gardé) ; après le branchement **10/10**. Mutation R3 (lecture de la réunion sans `ctx.app.call`) → l'essai
  R3 échoue (tué), rétabli.
- `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; `node scripts/build.mjs` : « Build terminé ».
- Témoins un à un, verts sans adaptation : `scr-a5-export` 4/4, `scr-a5b-doublon` 3/3, `scr-a6-docx` 3/3, `coord-d267-docx-date`
  1/1, `bao9-piece-smtp` 17/17, `conn-m365-piece` 10/10, `conn-m365-droits` 20/20, `conn-m365-outlook` 27/27, `bao9-voies-droits`
  4/4, `bao9-phrase-droits` 7/7, `c1-compte-rendu-choix` 16/16 (intégration) et 14/14 (unit-web), `cr-modele-sources` 11/11,
  `cr-modele-rendu` 13/13, `cr-modele-panneau` 4/4, `cr-modele-contrat` 8/8 (après l'adaptation ci-dessus), `cr-modele-export` 10/10.
- `node docs/guide/verifier-guide.mjs` : seuls les 3 « liens introuvables » connus du chapitre 4 ; aucun écart sur les chapitres 8 et 9.
- e2e (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`) : `cr-modele` 1/1, `scr-seance-compte-rendu` 1/1, `bao9-compte-rendu-smtp` 1/1, `c1-compte-rendu-choix` 2/2 — **5 passés sur 5**.

**Limites** :

- **R5 non corrigé** : la version publiée ne garde que la **clé** du type de réunion ; quand le type a changé après la publication,
  `cr.meetingType` donne cette clé (jamais le libellé d'un autre type), pas son libellé. Le libellé de l'ancien type n'est pas dans
  `meetings.get` ; la correction (lecture de `meetings.config`) est dans `minutes-sources.ts` / `documents/service.ts`, hors des
  fichiers de l'étape 2. Comportement tenu par un essai (`cr-modele-export`, R5) et écrit au guide 9. **À attribuer.**
- **Point 6 du contrat (`documents.listTemplates` `usage: 'minutes'`) non ajouté au schéma** : `documents.ts`, `service.ts` et
  `index.ts` ne sont pas attribués à l'étape 2 (CH-312). Règle écrite qui permet de s'en passer : l'écran lit `listTemplates` puis
  `getTemplate` des modèles sans rattachement, non archivés, de format Word ou ODT, et applique `isMinutesTemplate` (marque déduite
  de la dernière version) ; tri par date de publication de la dernière version publiée. Coût : un `getTemplate` par modèle sans
  méthode. Cette lecture est écrite **deux fois** (`TemplatesPage.tsx` pour la liste, `MinutesPanel.tsx` pour l'export) car la
  frontière d'interface interdit à `meetings` d'importer `documents` : à regrouper en un point commun si la coordination l'attribue.
- L'éditeur de correspondances n'est pas rejoué à l'écran par l'e2e (posées par l'API ; l'éditeur est celui de `b2-modeles-champs`
  appliqué au catalogue du compte rendu) ; l'aperçu, la publication, l'import et l'export le sont.
- PDF : essayé seulement là où LibreOffice est installé (essai d'intégration sauté sinon ; l'e2e vérifie le grisage et le message
  quand il est absent). Word et LibreOffice réels non ouverts (fichiers relus par l'application).
- Le commentaire du contrat `meetings.ts` (« garde de l'étape 0 : … refusé `UNSUPPORTED` ») est devenu inexact : fichier de
  contrat non attribué à l'étape 2, à corriger par la coordination, ainsi que `docs/CONTRACTS.md` § 8 (nom de la pièce déjà écrit).
- Le catalogue de l'aperçu n'est pas ouvert sur une réunion (`documents.sources { usage: 'minutes', meetingId }` n'est pas appelé à
  l'écran) : les champs `reunion.fields.<clé>` du type de la réunion ne sont pas proposés à l'éditeur, seuls ceux de la liste fixe.
- Non exécuté : suite complète, `droits-balayage` (moment C), `npm run licenses` (aucune dépendance ajoutée).

**Choix de la session, à confirmer** (au plus prudent, réversibles) :

1. Export sans modèle **par défaut** (case décochée) : la présélection C-b joue dans la liste des modèles une fois la case cochée,
   afin de ne rien changer pour Marc ni pour les témoins.
2. Seuls les modèles **publiés** sont proposés à l'export ; les modèles non publiés restent visibles à l'écran des modèles.
3. Un modèle de compte rendu est un modèle `private` de format Word ou ODT ; les autres formats n'ont pas le bouton « Utiliser comme
   modèle de compte rendu ».
4. L'aperçu d'un modèle de compte rendu exige le choix d'une réunion (pas de données d'exemple).
5. R5 : comportement actuel (clé du type de la version) conservé et décrit, plutôt qu'un contournement dans le lecteur de réunion.

**Questions** : (a) attribuer R5 et le point 6 (ou confirmer la règle écrite) ; (b) regrouper la détection des modèles de compte
rendu à un seul endroit ; (c) le modèle neutre reste proposé uniquement à l'écran des modèles de compte rendu (choix de la coordination).

### Moment C de l'étape 2 (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**, aucune bloquante ; Word et ODT relus, PDF réellement produit avec LibreOffice ;
non vérifiés : ouverture dans Microsoft Word, ODT → PDF, Windows. Intégrée (`bd48d3e49`). Retouches de la coordination (CH-322) : essai
R3 avec un fichier choisi (rien n'est écrit ; tue le mutant « lecture sans `ctx.app.call` ») ; commentaires de `meetings.ts` (garde
levée) et du point 6 de `documents.ts` (présélection faite par l'écran) ; essai PDF de `cr-modele-rendu` gardé par `exigerLibreOffice`
et classé témoin (seul rouge de g93) ; `docs/CONTRACTS.md` § 8 ; passage acté pour `cr-modele-contrat.test.ts`. Restent : **R5** (libellé
du type de réunion changé après la publication, `minutes-sources.ts` ~l. 250) et la règle de présélection écrite deux fois
(`TemplatesPage.tsx`, `MinutesPanel.tsx`) : petite étape 3, puis clôture. *(Orchestrateur, D-282.)*

### Étape 3 (niveau 2 ; Sonnet 5.5, effort moyen) — dernières réserves *(Orchestrateur, moment A, 2026-12-05.)*

1. **R5** : `cr.meetingType` donne le **libellé** du type de la version publiée, même quand le type de la réunion a changé après la
   publication, tant que ce type existe encore dans la méthode ; sinon la clé (jamais le libellé d'un autre type). Essai rouge d'abord
   (le cas figé par l'étape 2 change en conséquence) ; guide 9 mis à jour.
2. Règle de présélection écrite une seule fois (aide commune lue par `TemplatesPage.tsx` et `MinutesPanel.tsx`, CH-12) ; essais
   unit-web inchangés ou ajoutés.
**Fichiers attribués étape 3** : `src/core/documents/minutes-sources.ts`, `src/renderer/features/documents/TemplatesPage.tsx`,
`src/renderer/features/meetings/MinutesPanel.tsx`, une aide nouvelle sous `src/renderer/features/documents/` (si nécessaire),
`tests/integration/cr-modele-export.test.ts`, `tests/unit/cr-modele-sources.test.ts`, `docs/guide/09-*.md` (une phrase), ce journal sous
« ### Étape 3 ». **Jamais** : migration, `src/core/access/**`, `src/backend/modules/sync/**`, `docs/CONTRACTS.md`, `.github/`, le registre.
