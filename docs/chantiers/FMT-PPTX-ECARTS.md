# FMT-PPTX — Écarts de données dans les présentations

- **Branche** : `claude/fmt-pptx`
- **UC** : UC-28
- **État** : actif — étapes faites et poussées sur `claude/fmt-pptx` le 2026-11-18 ; à intégrer (demandes ci-dessous)
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Lever la limite « présentations : non prises en charge » de la relecture des écarts (Demande 1 de `docs/chantiers/FIN-D-FORMATS.md`) : relire les données d'un projet reportées dans une présentation générée (`.pptx`) et signaler les écarts avec leur provenance, **sans pseudo-relecture** (règle de FIN-D : une comparaison sans repère inventerait des écarts — il faut des repères posés à la génération). Le contrat `src/core/contracts/api/documents.ts` n'est **pas** attribué à ce chantier (il l'est à PLAN-PDF) : écris le type d'échange voulu en demande, construis le reste derrière des types du domaine (`src/core/documents/`).

## Résultats attendus

Écarts d'une présentation relus avec provenance et report confirmé, comme pour DOCX, ODT, XLSX et ODS ; matrice des formats à jour ; demande de contrat écrite.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/pptx.ts`
- `src/backend/modules/documents/pptx-divergence*.ts`
- `src/core/documents/pptx-divergence*.ts`
- `tests/unit/fmt-pptx-*.test.ts`
- `tests/integration/fmt-pptx-*.test.ts`
- `tests/e2e/fmt-pptx-*.spec.ts`
- `tests/fixtures/documents/pptx-divergence/**`
- `docs/chantiers/FMT-PPTX-ECARTS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/formats/documents.ts (lignes `.pptx` seulement)
- src/core/presentations/drawingml.ts (pose des repères seulement)
- docs/guide/08-documents-modeles.md (paragraphe des écarts)

## Règles de la session (communes aux chantiers de D-253)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour FMT-PPTX

- **Étape 1, faisabilité, avec arrêt** : vérifier qu'un repère posé à la génération (DrawingML, `src/core/presentations/drawingml.ts`)
  survit à un enregistrement par LibreOffice Impress (essayable ici) ; PowerPoint ne peut pas être essayé : écris-le comme
  limite de preuve. Si aucun repère ne survit de façon sûre, **arrête-toi** et écris la question au propriétaire (garder la
  limite affichée, ou une autre voie) : jamais de relecture sans repère.
- `src/core/presentations/drawingml.ts` : passage borné à la pose des repères, annoncé.
- La « Demande 1 » de FIN-D est un **type de contrat** (`documents.ts`, attribué à PLAN-PDF) : écris-la en demande ; construis
  derrière des types du domaine.
- Déclaration du format : les lignes `.pptx` de `src/core/formats/documents.ts` (passage borné) ; la matrice est régénérée par l'orchestrateur.
- Les fichiers `src/backend/modules/documents/**` sont dans la zone de la session SD (en pause) : passage annoncé à sa fiche par l'orchestrateur.

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

1. **Contrat (PLAN-PDF, `src/core/contracts/api/documents.ts`) — Demande 1 de FIN-D, reprise.** Avec les repères, les
   écarts d'une `.pptx` passent par le type existant (`Divergence`) : aucun changement de contrat n'est nécessaire pour
   le résultat attendu. Deux ajouts restent utiles, à décider par le responsable du contrat :
   ```ts
   /** Comment la version a été relue (FMT-PPTX) : l'écran et la trace disent la méthode et les repères abîmés. */
   export interface DivergenceReading {
     /** `controls` : contrôles, signets, noms définis ; `markers` : repères invisibles d'une présentation ; `none` : non relue. */
     method: 'controls' | 'markers' | 'none';
     /** Repères coupés dans l'éditeur (type du domaine `DamagedMarker`, `core/documents/pptx-divergence.ts`). */
     damaged: { where: string; slot: string | null }[];
   }
   // DivergenceReport : + reading?: DivergenceReading   (facultatif : compatibilité ascendante)
   // DivergenceKind : + 'data_changed_unread'  — donnée de référence modifiée depuis la génération, document non relu
   //   (`.odp`, `.pptm`, `.pptx` à repère coupé) : la Demande 1 de FIN-D, jamais « document inchangé ».
   ```
   Ligne de journal § 8 proposée : « 2026-11-18 — FMT-PPTX : demande `DivergenceReading` (facultatif) et
   `DivergenceKind` `data_changed_unread` ; non appliquée par FMT-PPTX (contrat de PLAN-PDF). » Aujourd'hui, le repère
   abîmé passe par `PosError.details` (`DamagedMarker`) et le rapport dit `unavailable` avec la valeur et la conduite.
2. **Essais d'autres chantiers qui affirment « .pptx non relu » (à appliquer avec l'intégration, sinon rouges).** Diff
   exact ci-dessous, **essayé ici puis retiré** : avec lui, les 31 fichiers d'essais touchant aux présentations passent
   (545 réussis, 2 ignorés) et l'e2e `fin-d-divergence-formats.spec.ts` passe 5/5 avec `.pptx` dans les formats relus.
   Sans lui : `formats-presentations` (1), `b2-emplacements-accents-formats` (1, cas `pptx`), `formats-bench` (3 :
   `.pptx`, `.potx`, `.ppsx`) et, par contrecoup, `formats-matrix` (marques `formats:pptx:preview`/`generate` non
   prouvées) sont rouges ; l'e2e FIN-D `.pptx` (limite à l'écran) aussi.
   Fichiers : `tests/fixtures/formats/corpus.ts` (FORMATS), `tests/fixtures/modeles-champs/accents.ts`,
   `tests/integration/b2-emplacements-accents-formats.test.ts`, `tests/integration/formats-presentations.test.ts`,
   `tests/e2e/fin-d-divergence-formats.spec.ts` (FIN-D).
   ```diff
   diff --git a/tests/e2e/fin-d-divergence-formats.spec.ts b/tests/e2e/fin-d-divergence-formats.spec.ts
   index 957dbd3..7d39b36 100644
   --- a/tests/e2e/fin-d-divergence-formats.spec.ts
   +++ b/tests/e2e/fin-d-divergence-formats.spec.ts
   @@ -1,6 +1,6 @@
    /**
     * FIN-D (UC-28) — divergence documentaire par format, dans l'application assemblée (parcours réel de `documents.spec.ts`,
   - * rejoué pour les formats qui relisent les valeurs : `.odt`, `.xlsx`, `.ods`) et, pour les présentations (`.pptx`, `.odp`),
   + * rejoué pour les formats qui relisent les valeurs : `.odt`, `.xlsx`, `.ods`, `.pptx` depuis FMT-PPTX) et, pour `.odp`,
     * le message de limite montré à l'écran (aucune relecture, donc aucun écart inventé).
     *
     * Modèles : le corpus des formats (`tests/fixtures/formats/**`, mêmes emplacements pour tous les formats). La modification
   @@ -131,6 +131,7 @@ const READING: Case[] = [
      { ext: 'odt', file: 'texte/note.odt' },
      { ext: 'xlsx', file: 'tableur/note.xlsx' },
      { ext: 'ods', file: 'tableur/note.ods' },
   +  { ext: 'pptx', file: 'presentation/note.pptx' },
    ];
    
    for (const c of READING) {
   @@ -174,10 +175,7 @@ for (const c of READING) {
      });
    }
    
   -const SLIDES: Case[] = [
   -  { ext: 'pptx', file: 'presentation/note.pptx' },
   -  { ext: 'odp', file: 'presentation/note.odp' },
   -];
   +const SLIDES: Case[] = [{ ext: 'odp', file: 'presentation/note.odp' }];
    
    for (const c of SLIDES) {
      test(`UC-28 .${c.ext} : limite dite à l'écran (valeurs non relues), aucun écart inventé, report impossible`, async () => {
   diff --git a/tests/fixtures/formats/corpus.ts b/tests/fixtures/formats/corpus.ts
   index 98ea702..1859d71 100644
   --- a/tests/fixtures/formats/corpus.ts
   +++ b/tests/fixtures/formats/corpus.ts
   @@ -290,7 +290,6 @@ export const CORPUS: readonly CorpusFile[] = [
        file: 'presentation/note.pptx',
        format: 'pptx',
        kind: 'valid',
   -    readsBack: false,
        description: 'Présentation PowerPoint : emplacements découpés en plusieurs runs, tableau à ligne répétée, notes, disposition, masque, thème, propriétés identifiantes',
        identifying: PPTX_IDENTIFYING_LABELS,
        build: (p) => writeZip(p, pptxEntries()),
   @@ -299,7 +298,6 @@ export const CORPUS: readonly CorpusFile[] = [
        file: 'presentation/note.potx',
        format: 'pptx',
        kind: 'valid',
   -    readsBack: false,
        description: 'Modèle PowerPoint (type de paquet « template ») : même contenu que note.pptx',
        identifying: PPTX_IDENTIFYING_LABELS,
        build: (p) => writeZip(p, pptxEntries({ main: POTX_MAIN })),
   @@ -308,7 +306,6 @@ export const CORPUS: readonly CorpusFile[] = [
        file: 'presentation/note.ppsx',
        format: 'pptx',
        kind: 'valid',
   -    readsBack: false,
        description: 'Diaporama PowerPoint (type de paquet « slideshow ») : même contenu que note.pptx',
        identifying: PPTX_IDENTIFYING_LABELS,
        build: (p) => writeZip(p, pptxEntries({ main: PPSX_MAIN })),
   diff --git a/tests/fixtures/modeles-champs/accents.ts b/tests/fixtures/modeles-champs/accents.ts
   index 08d145c..0600958 100644
   --- a/tests/fixtures/modeles-champs/accents.ts
   +++ b/tests/fixtures/modeles-champs/accents.ts
   @@ -14,7 +14,7 @@ export interface AccentFormat {
      /** Fichier du corpus, relatif à `tests/fixtures/formats/`. */
      file: string;
      rtf?: boolean;
   -  /** Relecture des valeurs générées (écarts) : faux pour `.pptx` et `.odp`. */
   +  /** Relecture des valeurs générées (écarts) : faux pour `.odp` (`.pptx` relu par ses repères, FMT-PPTX). */
      readsBack: boolean;
    }
    
   @@ -24,7 +24,7 @@ export const ACCENT_FORMATS: AccentFormat[] = [
      { ext: 'ods', file: 'tableur/note.ods', readsBack: true },
      { ext: 'odp', file: 'presentation/note.odp', readsBack: false },
      { ext: 'xlsx', file: 'tableur/note.xlsx', readsBack: true },
   -  { ext: 'pptx', file: 'presentation/note.pptx', readsBack: false },
   +  { ext: 'pptx', file: 'presentation/note.pptx', readsBack: true },
      { ext: 'rtf', file: 'texte/note.rtf', rtf: true, readsBack: true },
    ];
    
   diff --git a/tests/integration/b2-emplacements-accents-formats.test.ts b/tests/integration/b2-emplacements-accents-formats.test.ts
   index a8e4c04..020aed3 100644
   --- a/tests/integration/b2-emplacements-accents-formats.test.ts
   +++ b/tests/integration/b2-emplacements-accents-formats.test.ts
   @@ -5,7 +5,7 @@
     *
     * `.fodt`, `.fods` et `.fodp` (formats à plat) et `.docm`, `.xlsm`, `.pptm`… (macros) passent par les mêmes chemins de code
     * que `.odt`, `.ods`, `.odp`, `.docx`, `.xlsx` et `.pptx` (`parsePlaceholder`, `parseTag`) : ils ne sont pas rejoués ici.
   - * La relecture des écarts n'existe pas pour `.pptx` et `.odp` (`readsBack` faux) : l'essai vérifie le rapport « non prise en
   + * La relecture des écarts n'existe pas pour `.odp` (`readsBack` faux ; `.pptx` relu par ses repères depuis FMT-PPTX) : l'essai vérifie le rapport « non prise en
     * charge », la relecture accentuée de ces deux formats n'est pas essayée.
     */
    import { readFileSync } from 'node:fs';
   diff --git a/tests/integration/formats-presentations.test.ts b/tests/integration/formats-presentations.test.ts
   index b54bc18..86a21e0 100644
   --- a/tests/integration/formats-presentations.test.ts
   +++ b/tests/integration/formats-presentations.test.ts
   @@ -2,7 +2,7 @@
     * Chantier L, mission 2 (FMT-3) — modèles de présentations `.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp` par l'API réelle
     * du module Documents (SQLite temporaire) : import → correspondances → publication → aperçu (texte des diapositives) →
     * génération (présentation versionnée, tableau à ligne répétée, notes) → export sans métadonnées identifiantes ;
   - * relecture des valeurs : par les signets pour ODF, indisponible et dite pour PowerPoint ; contenu actif refusé sans
   + * relecture des valeurs : par les signets pour ODF, par les repères invisibles pour PowerPoint (FMT-PPTX) ; contenu actif refusé sans
     * confirmation. UC-23 à UC-28.
     */
    import { readFileSync } from 'node:fs';
   @@ -40,7 +40,7 @@ async function published(file: string, name = 'Présentation') {
    }
    
    describe('présentation PowerPoint (.pptx, .potx, .ppsx)', () => {
   -  it('parcours .pptx : modèle → publication → aperçu → génération (tableau à ligne répétée, notes) ; divergences indisponibles et dites (formats:pptx:import, formats:pptx:preview, formats:pptx:generate)', async () => {
   +  it('parcours .pptx : modèle → publication → aperçu → génération (tableau à ligne répétée, notes) ; écart relu (formats:pptx:import, formats:pptx:preview, formats:pptx:generate)', async () => {
        const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('note.pptx') });
        expect(inspected.format).toBe('pptx');
        expect(inspected.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
   @@ -69,12 +69,12 @@ describe('présentation PowerPoint (.pptx, .potx, .ppsx)', () => {
        expect(slide2).toContain('Rédiger le cahier des charges');
        expect(readZipPart(g.version.absolutePath, 'ppt/notesSlides/notesSlide1.xml')).toMatch(/<a:t>Référence <\/a:t><\/a:r><a:r>.*<a:t>N-1<\/a:t>/);
    
   -    // Modification dans PowerPoint (simulée) : nouvelle version conservée, texte cherchable ; relecture indisponible et dite.
   +    // Modification dans PowerPoint (simulée) : nouvelle version conservée, texte cherchable ; écart relu par ses repères (FMT-PPTX).
        editZip(g.document.workingPath!, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', 'Objectif revu en séance') : x));
        expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: g.document.item.id, ref: 'N-1', version: 2 }]);
        const div = await app.call('documents.divergences', { documentId: g.document.item.id });
   -    expect(div.divergences).toEqual([]);
   -    expect(div.unavailable).toContain('La relecture des valeurs d’un document .pptx n’est pas prise en charge');
   +    expect(div.unavailable).toBeNull();
   +    expect(div.divergences.map((d) => [d.key, d.kind, d.documentValue])).toEqual([['objectif', 'document_changed', 'Objectif revu en séance']]);
        expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
        expect((await app.call('documents.search', { projectId, query: 'revu en séance' }))[0]!.matchedIn).toEqual(['text']);
      });
   ```
3. **Matrice** : `docs/formats/MATRICE.md` à régénérer (`node scripts/formats-matrix.mjs`) : la limite de la ligne
   `.pptx` a changé (`src/core/formats/documents.ts`) ; `formats-matrix` « MATRICE.md est identique » est rouge jusque-là.
4. **Guide, phrase existante devenue inexacte** (`docs/guide/08-documents-modeles.md`, je n'y ai fait qu'un ajout) :
   ligne 13 du tableau (« présentations : l'écran dit que les valeurs ne sont pas relues ») et ligne 310 (reprise :
   « pas dans une présentation ») : `.pptx` est désormais relu (reprise comprise, essai `fmt-pptx-ecarts` « effet
   voisin ») ; `.odp` et `.pptm` ne le sont pas.
5. **`service.ts` (zone SD, non touché)** : le message `unavailable` des formats sans relecture dit « une présentation
   ne reçoit aucun repère fiable » ; il ne s'affiche plus que pour `.odp` et `.pptm` : formulation à revoir par son
   responsable (« ce format ne reçoit aucun repère… »), sans urgence.

## Questions au propriétaire

1. **Caractères invisibles dans les présentations livrées.** Le seul repère qui survit à LibreOffice Impress est du
   texte : chaque valeur générée d'une `.pptx` est encadrée de caractères d'étiquette Unicode, invisibles à l'écran et
   à l'impression (constaté par rendu PDF à 72, 96 et 200 ppp : seuls des décalages d'un pixel), mais **présents dans le
   texte copié** (copier-coller depuis la diapositive, couche de texte d'un PDF exporté par LibreOffice). Acceptez-vous
   cet effet pour les présentations envoyées à des tiers ? Choix possibles : (a) garder (état poussé) ; (b) retirer les
   repères à l'export PDF et à l'export « copie » (fichiers d'autres chantiers : demande à écrire) ; (c) rendre la pose
   des repères réglable par modèle. Aucun choix n'est fait à votre place : l'état poussé est (a), réversible.
2. **PowerPoint** : la conservation des repères n'est pas éprouvée (absent du poste). À essayer sous Windows : générer,
   ouvrir dans PowerPoint, modifier une valeur, enregistrer, revenir : l'écart doit s'afficher ; sinon le message de
   repère coupé doit s'afficher (jamais un écart deviné).
3. **`.pptm`** : même moteur, repères non posés (périmètre de la fiche : lignes `.pptx`). Faut-il l'étendre ?

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 : session FMT-PPTX. `check-overlaps --statique --chantier FMT-PPTX` avant tout changement : aucun
  chevauchement (3 points « à examiner » connus : `pptx.ts` partagé avec la zone SD, FORMATS, SCR-E5c, CORR-UC30).
- 2026-11-18 — **Étape 1, faisabilité (LibreOffice Impress 24.2.7, Linux)** [V exécuté, scripts au bloc-notes de session] :
  présentation du corpus portant neuf repères candidats, enregistrée par `soffice --convert-to pptx` :
  **perdus** : attribut `bmk` et `altLang` d'un run, champ `a:fld` d'un type inconnu, `a:extLst` d'un run, info-bulle
  d'un lien, `descr` et `title` d'une forme, étiquettes `p:custDataLst` ; **gardé** : le nom d'une forme ordinaire, mais
  Impress **renomme les espaces réservés** (« PlaceHolder 1 ») et **fusionne les runs** de même mise en forme : rien de
  structurel n'est sûr. **Texte** : des caractères d'étiquette Unicode (U+E007B/U+E007D + étiquette + U+E007F) autour
  de chaque valeur **survivent** à l'enregistrement, à une modification au clavier par UNO (sélection de la valeur et
  saisie : repères gardés, valeur relue) et ne se voient pas au rendu (PDF rasterisé à 72, 96, 200 ppp comparé à la
  même présentation sans repère : aucune différence à 150 et 300 ppp, décalages d'un pixel en dessous). Repère retenu :
  celui-là. **PowerPoint non essayé** (limite de preuve). Pas d'arrêt : un repère survit de façon sûre dans Impress.
- 2026-11-18 — **Étape 2, construction** (essais rouges d'abord, commit `e7a614b`, sortie : 11 rouges sur 11 pour le
  comportement — rapport « non prise en charge », aucun repère) :
  - `src/core/documents/pptx-divergence.ts` (nouveau) : étiquettes, pose (`markValueRuns` : deux runs à part avec la
    mise en forme de la valeur), relecture (`readDrawingMarkers` : par cadre de texte, repère abîmé → `PosError` avec la
    partie et la valeur, `DamagedMarker`), retrait (`stripMarkers`, `stripPartMarkers`). Repris : syntaxe `pos:…` et
    `parseTag`, `ReadControl`, `MISSING_MARKER_RE` de `wordml.ts` ; règle des fins de ligne finales des signets ODF.
  - `src/core/presentations/drawingml.ts` (**partagé, ajouts seulement, 5 lignes**) : import de `markValueRuns`, champ
    `markers = false` de `DrawingRenderer`, appel dans `value()` après `textRuns`. Aucune ligne existante modifiée.
  - `src/backend/modules/documents/pptx.ts` : `readsBack` par variante (vrai pour `.pptx`/`.potx`/`.ppsx`, faux pour
    `.pptm`/`.potm`) ; repères posés à la génération seulement (jamais l'aperçu) ; anciens repères d'un modèle retirés ;
    `read()` rend les valeurs repérées de toutes les parties de texte (rang de présentation de la diapositive dans le
    message) ; texte de recherche, aide à la relecture, aperçu et `slideNotes` sans repères. Le moteur de divergence
    (`service.ts`) est inchangé : écart, provenance et report passent par le chemin commun de DOCX/ODT/XLSX/ODS.
  - `src/core/formats/documents.ts` (**partagé, ligne `.pptx` seulement**) : la limite « Pas de relecture » est
    remplacée par la limite de la relecture par repères (seule ligne existante touchée, comme le prévoit le moment A).
  - `docs/guide/08-documents-modeles.md` (**partagé, ajout seulement**) : paragraphe « Présentations PowerPoint » de la
    section Divergences.
  - Essais : `tests/unit/fmt-pptx-reperes.test.ts` (9), `tests/integration/fmt-pptx-ecarts.test.ts` (8, API réelle),
    `tests/integration/fmt-pptx-libreoffice.test.ts` (2 + témoin d'absence ; vrai Impress par UNO,
    `tests/fixtures/documents/pptx-divergence/impress-edit.py`), `tests/e2e/fmt-pptx-ecarts.spec.ts` (1).
- 2026-11-18 — **Vérifications exécutées** :
  - `npx vitest run tests/unit/fmt-pptx-reperes.test.ts tests/integration/fmt-pptx-ecarts.test.ts` : 17/17.
  - `npx vitest run tests/integration/fmt-pptx-libreoffice.test.ts` (Impress réel) : 2 réussis, 1 ignoré (témoin
    « composant absent », ignoré par conception quand Impress est là). Enregistrement sans modification : **aucun écart** ;
    deux saisies (objectif, cellule de tableau) : **exactement ces deux écarts**, provenance, report écrit ; saisie qui
    écrase la fin d'une valeur : relecture refusée et dite, aucun écart.
  - e2e (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) :
    `fmt-pptx-ecarts.spec.ts` 1/1 (écart affiché avec provenance, report confirmé dans la fiche, relance, repère coupé
    dit en `role="status"`, aucun bouton de report) ; avec la Demande 2 appliquée provisoirement,
    `fin-d-divergence-formats.spec.ts` 5/5 (`.pptx` dans les formats relus ; `.odp` garde la limite).
  - Mutations (constatées rouges puis annulées) : M1 pose retirée de `drawingml.ts` → 11 rouges ; M2 début sans fin
    toléré → 2 ; M3 texte de recherche non nettoyé → 1 ; M4 fin d'une autre valeur acceptée → 1 ; M5 anciens repères
    du modèle gardés → **survivait** (0 rouge), essai d'intégration ajouté, puis 1 rouge.
  - `npm run typecheck` : 0. `npm run lint:boundaries` : conformes. `check-overlaps --statique --chantier FMT-PPTX` à la
    fin : aucun chevauchement.
  - Essais voisins, état commité (36 fichiers : présentations, formats, matrice, macros, documents, reprise B3) :
    **625 réussis, 3 ignorés, 7 échecs**, tous expliqués : 5 levés par la Demande 2 (constaté : 0 échec avec elle), 1
    `MATRICE.md` à régénérer (Demande 3), et `formats-matrix` « chaque case couverte est prouvée » qui, outre les
    marques `.pptx` de la Demande 2, signale `formats:one:*` et `formats:odb:import` : **préexistant au conteneur**
    (`build/one` absent, hôte non Debian 13 ; constaté identique avec la Demande 2 appliquée). Vitest complet non lancé.
- **Limites** : PowerPoint jamais essayé ; Windows jamais essayé ; repères visibles dans le texte copié (Question 1) ;
  un repère coupé refuse la relecture de **toute** la version (le contrat n'a pas de relecture partielle, Demande 1) ;
  un texte collé à la frontière d'une valeur peut tomber hors de ses repères (l'écart lu est alors la valeur entre les
  repères, sans le texte collé) ; une ligne de liste dont la référence contient `]` n'a pas d'étiquette lisible (même
  règle que `parseTag` pour tous les formats) ; `.pptm` et `.odp` non relus ; effet voisin : la reprise des valeurs
  (B3) lit désormais une `.pptx` (essai « effet voisin »), écran de reprise non essayé.
- **UC couverts** : UC-28 (écarts d'une présentation `.pptx` : relus avec provenance, report confirmé, repère abîmé dit).
- **Décisions ouvertes** : Questions 1 à 3 ; Demandes 1 à 5.
