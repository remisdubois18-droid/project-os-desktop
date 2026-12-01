# EXPORT-CHEMIN-DOSSIER — Exports : une seule aide pour le contrôle « le chemin choisi est un dossier » (CH-12)

- Chantier inscrit le 2026-12-01 par la coordination (D-274, demande du propriétaire « lance tout ceux qui peut l'être ») ; consigne ci-dessous, relue au moment A ; passage CH-286 au registre. *(Orchestrateur, moment A, D-274.)*

## Exports : une seule aide pour le contrôle « chemin = dossier » (CH-12, demande de BAO-22), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*

> **Constat de départ (tête `0f935acbb`, branche `claude/orch-sauvegarde`, lecture seule)** [Constat vérifié] : la phrase « Le chemin
> indiqué est un dossier : ajoutez un nom de fichier. » est écrite dans **huit** fichiers de `src/`, pas ailleurs (`grep -rn` sur `src`).
> Six copies sont identiques et placées **avant** `prepareExportTarget`, sur le chemin **tapé** :
> `src/backend/modules/finance/budget-export.ts` l. 50, `src/backend/modules/analyses/export-pdf.ts` l. 45 (dossier `analyses/`, pas
> `documents/`), `src/backend/modules/documents/export-board.ts` l. 41, `src/backend/modules/documents/timeline-pdf.ts` l. 25,
> `src/backend/modules/documents/diagram-export.ts` l. 63, `src/backend/modules/documents/bao16-common.ts` l. 21. Forme commune :
> `if (existsSync(X) && statSync(X).isDirectory()) throw new PosError('VALIDATION', '<phrase>', { path: X });`.
> La septième est dans l'aide commune elle-même : `src/backend/util/export-target.ts` l. 72, sur le nom **complété**, avec `{ path: target }`.
> La huitième, `src/backend/modules/studio/packs.ts` l. 69, n'utilise pas `prepareExportTarget` : elle vient après `requireAbsolute`,
> `refuseInsideDirectory` et le contrôle du dossier parent, dans `if (existsSync(path))`, **sans** détail `{ path }`.
> Demande d'origine : BAO-22, fiche `docs/chantiers/BAO-22-ANALYSE.md` l. 1221 (décision 1 de la coordination : « ne rien factoriser
> dans cette reprise ; demande inscrite pour plus tard »). Déjà fait ? Non : aucune aide de ce nom dans `src/`, aucun commit
> (`git log --all --grep`), aucune branche non intégrée récente (depuis le 2026-11-25) ne touche ces huit fichiers. *(Orchestrateur, moment A, D-274.)*

> **Pourquoi la copie existe** [Constat vérifié] : `prepareExportTarget` complète l'extension avant ses contrôles. Un dossier
> « Exports » deviendrait « Exports.pdf », accepté. D'où le contrôle sur le chemin tapé, avant l'aide (essai
> `tests/integration/bao22-dossier-refus-dossier.test.ts`). L'aide doit donc garder ce contrôle **en premier**, avant `requireAbsolute`. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : remaniement sans changement de règle ni de phrase ; aucun droit, aucune donnée
  personnelle, aucun contrat d'API ; huit fichiers, lignes bornées. Branche `claude/export-chemin-dossier`, partie de `0f935acbb` ou plus récente (branche
  `claude/orch-sauvegarde`). **UC** : UC-15, UC-16, UC-17, UC-21, UC-25 (aucun UC clos). Passage **CH-286 (à numéroter)**. *(Orchestrateur, moment A, D-274.)*
- **Au début** : `node scripts/controle/check-overlaps.mjs --statique` ; relever sur la tête chaque ligne citée ci-dessous et écrire
  au journal celles qui ont bougé. Session en cours à ne pas chevaucher : EQUIPE-DROITS 1b relance 1 (CH-277, CH-283). Elle tient
  `src/backend/modules/documents/bao16-dashboard.ts` : **ne pas y toucher**. Aucun des huit fichiers n'est dans ses passages. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **L'aide, dans `src/backend/util/export-target.ts`** (seul endroit) :
   - Une constante exportée `EXPORT_DIRECTORY_REFUSAL = 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.'` (texte copié
     de l. 72, mot pour mot, apostrophe droite comprise).
   - Une fonction exportée `refuseDirectoryTarget(path: string, { details = true }: { details?: boolean } = {}): void`. Elle lève
     `new PosError('VALIDATION', EXPORT_DIRECTORY_REFUSAL, { path })` si `existsSync(path) && statSync(path).isDirectory()` ; sans
     détail si `details: false`. Commentaire : origine (BAO-22, CH-12), chemin tapé ou complété, aucune autre règle.
   - Une option de `ExportTargetOptions` (l. 32-47), après `extension` : `refuseTypedDirectory?: boolean | undefined`. Commentaire :
     « contrôle du chemin tapé, avant tout autre contrôle de l'aide : un dossier n'est jamais complété en "dossier.pdf" à côté de lui ».
   - Dans `prepareExportTarget` (l. 50), **première instruction** : `if (opts.refuseTypedDirectory) refuseDirectoryTarget(path);`.
     Puis tout reste dans le même ordre : `requireAbsolute`, extension, `refuseInsideDirectory`, dossier parent, lien pendant…
   - l. 72 devient `refuseDirectoryTarget(target);` (même code, même phrase, même détail `{ path: target }`). *(Orchestrateur, moment A, D-274.)*
2. **Les six appelants réemploient l'option** (CH-12). Chacun retire sa ligne et passe `refuseTypedDirectory: true` à son appel de
   `prepareExportTarget`, sans rien changer d'autre :
   - `src/backend/modules/finance/budget-export.ts` : l. 50 retirée ; option à l'appel l. 52-58 ; import `node:fs` l. 21 retiré.
   - `src/backend/modules/analyses/export-pdf.ts` : l. 45 retirée ; option à l'appel l. 46-52 ; import l. 15 retiré.
   - `src/backend/modules/documents/export-board.ts` : l. 40-41 retirées (le commentaire passe dans l'aide) ; option à l'appel l. 42 ;
     import l. 11 retiré. `checkFileName(p.targetPath)` (l. 39) reste **avant** l'appel.
   - `src/backend/modules/documents/timeline-pdf.ts` : l. 25 retirée ; option à l'appel l. 26 ; import l. 11 retiré. `checkFileName`
     l. 24 reste avant.
   - `src/backend/modules/documents/diagram-export.ts` : l. 62-63 retirées ; option à l'appel l. 64 ; import l. 21 retiré.
     `checkExportName(targetPath, extension)` l. 61 reste avant.
   - `src/backend/modules/documents/bao16-common.ts` : l. 21 retirée ; option à l'appel l. 23 ; import l. 7 retiré. `checkFileName`
     l. 20 reste avant. Le commentaire de tête l. 3 ne change pas (il dit déjà « dossier »).
   Ordre obtenu, identique à aujourd'hui : contrôle du nom (quand il existe), puis dossier tapé, puis le reste de l'aide. `PosError`
   reste importé là où il sert encore (vérifier par `npm run typecheck` et `npm run lint:boundaries`). *(Orchestrateur, moment A, D-274.)*
3. **`src/backend/modules/studio/packs.ts` l. 69** : `refuseDirectoryTarget(path, { details: false });` à la même place, dans le même
   `if (existsSync(path))`. Import ajouté de `../../util/export-target`. Aucun détail ajouté (aujourd'hui l'erreur n'en a pas). Les
   imports `existsSync` et `statSync` restent (utilisés ailleurs dans le fichier). Rien d'autre ne bouge dans `packs.ts`. *(Orchestrateur, moment A, D-274.)*
4. **Rien d'autre.** Aucune phrase changée. Aucun ordre de contrôle changé. L'option n'est **pas** mise par défaut : les autres
   appelants de `prepareExportTarget` (`export-view.ts`, `office-export.ts`, `planning-export.ts`, `minutes-export.ts`,
   `surveys/export.ts`, `export-vsdx.ts`, `reports/service.ts`…) ne changent pas. Toucher à leur conduite est une demande (voir
   les questions). Aucun écran, aucun contrat, aucun guide : rien ne change pour la personne. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) : `src/backend/util/export-target.ts` (ajouts : constante, fonction, option l. 46-47, première ligne de
`prepareExportTarget`, l. 72) ; `src/backend/modules/finance/budget-export.ts` (l. 21, 50-58) ; `src/backend/modules/analyses/export-pdf.ts`
(l. 15, 45-52) ; `src/backend/modules/documents/export-board.ts` (l. 11, 40-42) ; `src/backend/modules/documents/timeline-pdf.ts`
(l. 11, 25-26) ; `src/backend/modules/documents/diagram-export.ts` (l. 21, 62-64) ; `src/backend/modules/documents/bao16-common.ts`
(l. 7, 21-23) ; `src/backend/modules/studio/packs.ts` (import et l. 69 seulement) — tous par le passage CH-286 ; essais nouveaux
`tests/unit/export-chemin-dossier.test.ts` et `tests/integration/export-chemin-dossier.test.ts` ; la fiche du chantier (journal).
**Jamais** : `src/backend/modules/documents/bao16-dashboard.ts` (1b r1), `.github/`, le registre, `docs/STATUS.md`, `docs/DECISIONS.md`,
`docs/CONTRACTS.md`, `tests/integration/bao22-dossier-refus-dossier.test.ts` (essai de BAO-22, rejoué tel quel), les autres appelants
de `prepareExportTarget`. Les essais existants ne sont jamais affaiblis. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (aucun délai fixe ; dossiers créés sous `env.root`, hors de l'espace, comme `bao22-dossier-refus-dossier`) *(Orchestrateur, moment A, D-274.)*
- `tests/unit/export-chemin-dossier.test.ts`, contre la tête (rouge : ni constante, ni fonction, ni option) :
  - Marc : `refuseDirectoryTarget` sur un dossier existant lève `VALIDATION`, la phrase exacte, `details` = `{ path }` ; avec
    `details: false`, aucun détail ; sur un fichier, un nom absent ou un lien pendant : rien n'est levé.
  - Paul : `prepareExportTarget` avec `refuseTypedDirectory` et `extension: '.pdf'` sur un dossier « Exports » (sans extension) :
    refus `VALIDATION` ; **sans** l'option : rendu `{ path: '…/Exports.pdf', replacing: false }` (conduite d'aujourd'hui gardée ; témoin à revoir si la coordination tranche la question 3, commentaire dans l'essai).
  - Claire : option posée, chemin **relatif** qui n'existe pas : message de `requireAbsolute` inchangé (l'option ne masque rien).
  - Source : la phrase n'apparaît qu'une fois dans `src/` (dans `export-target.ts`) ; les six appelants contiennent
    `refuseTypedDirectory: true` et n'ont plus `isDirectory()` ni import `node:fs` ; `packs.ts` appelle `refuseDirectoryTarget`.
- `tests/integration/export-chemin-dossier.test.ts`, **témoins verts dès le départ** (la conduite existe ; ils sont prouvés par les
  mutations, et le journal le dit). Montages repris des essais existants, sans copie d'aide : `bao8-export` (budget),
  `bao22-dossier-refus-dossier` (dossier d'opportunité), `t9-impression-api` (tableau), `plan-pdf-api` (frise), `schemas-t4-export`
  (schéma SVG et PNG), `bao-16-tableau-de-bord` et `bao-16-portefeuille` (écrans), `studio` (paquet de méthode). `it.each` sur les
  huit méthodes :
  - Hugo : dossier existant « Exports » puis « Exports.<ext> » : `VALIDATION`, phrase exacte, `details.path` = chemin tapé ;
    rien d'écrit à côté (`Exports.<ext>` absent), le dossier reste vide, aucune impression (`fakePrinter` à zéro appel) pour les PDF.
  - Nadia : `studio.exportPack` vers un dossier existant : même phrase, **aucun** `details` (identique à aujourd'hui).
  - Léa (ordre) : pour le tableau, la frise, le schéma et l'écran, un dossier existant nommé « a:b » est refusé par le **nom**
    (« Ce nom de fichier n'est pas utilisable… »), pas par le dossier ; pour le budget, un dossier existant **dans l'espace** est
    refusé par la phrase du dossier (contrôle avant `refuseInsideDirectory`) ; pour le paquet, le même dossier est refusé par
    la phrase de l'espace (ordre de `packs.ts` gardé).
  - Témoin : un nom neuf est permis pour chaque méthode. *(Orchestrateur, moment A, D-274.)*

**Mutations** (une à la fois, fichier remis après chacune, `cmp` identique ; chacune tuée) *(Orchestrateur, moment A, D-274.)*
- M1 : option ignorée dans `prepareExportTarget` (Hugo « Exports » rouge : `Exports.pdf` écrit ; Paul rouge ; BAO-22 rouge).
- M2 : contrôle de l'option déplacé après `refuseInsideDirectory` (Léa « budget dans l'espace » rouge).
- M3 : un mot de `EXPORT_DIRECTORY_REFUSAL` changé (Marc, Hugo, Nadia rouges).
- M4 : `{ path }` retiré de l'aide (Marc, Hugo rouges).
- M5 : `packs.ts` appelle `refuseDirectoryTarget(path)` avec détail (Nadia rouge).
- M6 : un appelant (au choix, nommé au journal) perd `refuseTypedDirectory: true` (essai de source et Hugo de cet appelant rouges).
- M7 : `checkFileName` déplacé après l'appel dans `export-board.ts` (Léa « a:b » rouge). *(Orchestrateur, moment A, D-274.)*

**Rejeu** (un seul vitest à la fois) *(Orchestrateur, moment A, D-274.)*
- Unité et intégration : `export-chemin-dossier`, `bao22-dossier-refus-dossier`, `bao22-dossier-pdf`, `bao22-analyses`, `bao8-export`,
  `bao8-pieces-droits`, `bao8-depassement-*`, `t9-impression-*`, `t9-sans-effet`, `plan-pdf-api`, `schemas-t2-export-svg`,
  `schemas-t3-export`, `schemas-t4-export`, `tableau-blanc-3-rangement`, `bao-16-tableau-de-bord`, `bao-16-portefeuille`,
  `bao8-portefeuille-marque`, `coord-d268-relance*`, `studio`, `sm35-signature-methode`, `sm08-integration`, `g36-revue-sm19`,
  `g39-methodes-reference-cloture`, `packs-replication-deux-postes`, `save-dialog-export-target`, `documents-export-r41`,
  `sondages-export`, `formats-office-export`, `formats-planning-export`, `portfolio-export-vsdx`, `equipe-droits-g1a-sens-inchange`, `equipe-droits-g1a-compilation`.
- `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps`.
- e2e : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao8-export-budget.spec.ts
  tests/e2e/bao22-analyses.spec.ts tests/e2e/plan-pdf-frise.spec.ts tests/e2e/schemas-t4-exports.spec.ts
  tests/e2e/tableau-blanc-6-exports.spec.ts tests/e2e/bao-16-tableau-de-bord.spec.ts tests/e2e/packs.spec.ts
  tests/e2e/stu-export-anonyme.spec.ts --trace off`. *(Orchestrateur, moment A, D-274.)*

**Journal** : UC, fichiers, lignes relevées sur la tête (et celles qui ont bougé), rouge puis vert (chiffres), mutations, rejeu,
limites. Demande de BAO-22 (l. 1221) : faite, à fermer par la coordination. Pas « terminé » avant l'intégration vérifiée sur
l'assemblage. *(Orchestrateur, moment A, D-274.)*

### Passages à inscrire (à inscrire au registre par la coordination)

- **CH-286 (à numéroter)** (proposé, titulaire COORD) — Exports, une seule aide « chemin = dossier » (CH-12, demande de BAO-22) :
  - `src/backend/util/export-target.ts` : ajouts (constante, `refuseDirectoryTarget`, option `refuseTypedDirectory` après l. 46,
    première ligne de `prepareExportTarget` l. 50-51) et l. 72. Titulaire : R (clos, `UC25.remplacer-export`), donc COORD.
  - `src/backend/modules/finance/budget-export.ts` l. 21 et 50-58. Titulaire : BAO-8 (actif ; la session « mineurs des années » tient
    `src/core/finance/budget-export.ts`, autre fichier).
  - `src/backend/modules/analyses/export-pdf.ts` l. 15 et 45-52. Titulaire : BAO-22 (actif, reprise intégrée, sans session).
  - `src/backend/modules/documents/export-board.ts` l. 11 et 40-42. Titulaire : T9 (clos, lot T9c), retouché par PLAN-PDF (clos) ;
    zone `documents` de SD (actif, sans session) ; donc COORD.
  - `src/backend/modules/documents/timeline-pdf.ts` l. 11 et 25-26. Titulaire : PLAN-PDF (clos, `UC16.planning-pdf`) ; zone SD ;
    donc COORD.
  - `src/backend/modules/documents/diagram-export.ts` l. 21 et 62-64. Titulaire : SCHEMAS (actif, sans session) ; TABLEAU-BLANC y
    a des passages (CH-141, CH-276).
  - `src/backend/modules/documents/bao16-common.ts` l. 7 et 21-23. Titulaire : BAO-16 (CH-134, fichiers `bao16-*` dans la zone SD) ;
    la reprise de BAO-16 en cours tient d'autres fichiers (CH-278 : `text.ts` et voisins).
  - `src/backend/modules/studio/packs.ts` : import et l. 69 seulement. Titulaire : COORD (file STU, SM-35 clos).
  - Titulaires déduits (aucune ligne par chemin au registre) : `analyses/export-pdf.ts` (BAO-22) ; `export-board.ts`, `timeline-pdf.ts`, `diagram-export.ts`, `bao16-common.ts` relèvent aussi de CH-134 (`documents/**`, `ATTRIBUTION_DOUBLE`). La coordination confirme à l'inscription. Exclu, `FICHIER_ATTRIBUE_AILLEURS` : `src/backend/modules/documents/bao16-dashboard.ts` (EQUIPE-DROITS 1b r1, CH-283).
- Essais `tests/unit/export-chemin-dossier.test.ts` et `tests/integration/export-chemin-dossier.test.ts` : fichiers neufs du chantier.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

- Passage : **CH-286** (titulaire COORD) ; fiche courte `docs/chantiers/EXPORT-CHEMIN-DOSSIER.md`.
1. Fiche courte accordée, avec renvoi au journal de BAO-22 (`docs/chantiers/BAO-22-ANALYSE.md` l. 1221).
2. Ce chantier passe avant TB-7 sur `diagram-export.ts` ; TB-7 relèvera ses lignes après l'intégration.
3. Aucun changement de règle pour les autres exports (inventaire plus tard).
4. `packs.ts` gardé tel quel (option `details: false`, aucun détail ajouté).
5. Annonces P-6 aux titulaires actifs (BAO-8, BAO-22, BAO-16, SCHEMAS) écrites par la coordination à l'inscription.

## Demandes au coordinateur

## Journal

### 2026-12-01 — session du chantier (branche `claude/export-chemin-dossier`, partie de `f37827384`)

- **UC** : UC-15, UC-16, UC-17, UC-21, UC-25 (aucun UC clos ; remaniement sans changement de phrase ni de règle). Passage CH-286.
- **Au début** [Résultat vérifié] : `node scripts/controle/check-overlaps.mjs --statique` → « aucun chevauchement trouvé ». Lignes citées
  relevées sur la tête `f37827384` : **aucune n'a bougé** (export-target.ts l. 32-47, 50, 72 ; budget-export.ts l. 21, 50, 52-58 ;
  analyses/export-pdf.ts l. 15, 45, 46-52 ; export-board.ts l. 11, 39-42 ; timeline-pdf.ts l. 11, 24-26 ; diagram-export.ts l. 21, 61-64 ;
  bao16-common.ts l. 7, 20-23 ; packs.ts l. 69). `bao16-dashboard.ts` non touché.
- **Fichiers modifiés** : `src/backend/util/export-target.ts` (constante `EXPORT_DIRECTORY_REFUSAL`, fonction `refuseDirectoryTarget`,
  option `refuseTypedDirectory` après `extension`, première instruction de `prepareExportTarget`, ancienne l. 72 → `refuseDirectoryTarget(target)`) ;
  les six appelants (ligne et import `node:fs` retirés, option passée ; `checkFileName`/`checkExportName` restent avant l'appel) ;
  `packs.ts` (import + `refuseDirectoryTarget(path, { details: false })` à la même place). Essais neufs `tests/unit/export-chemin-dossier.test.ts`,
  `tests/integration/export-chemin-dossier.test.ts`.
- **Rouge d'abord** [Résultat vérifié] (commit d'essais seul, avant le code) : unité **13 rouges / 2 verts** (verts : Paul « sans l'option »
  et Claire, qui décrivent la conduite gardée) ; intégration **24/24 verts** dès le départ (témoins de conduite, prouvés par les mutations).
  Montage : tableau et frise ont besoin d'une carte (« Aucune carte à imprimer. ») ; une action datée est créée.
- **Vert** : unité + intégration + `bao22-dossier-refus-dossier` : 42/42.
- **Mutations** (une à la fois, fichier remis, `cmp` identique à chaque fois ; toutes tuées) :
  - M1 option ignorée : 11 rouges (Paul, BAO-22 Hugo « Exports », Hugo des huit méthodes, Léa budget dans l'espace).
  - M2 contrôle après `refuseInsideDirectory` : 1 rouge (Léa budget dans l'espace).
  - M3 phrase changée (« choisi » pour « indiqué ») : 15 rouges (Marc, source, Hugo ×8, Nadia, Léa budget).
  - M4 `{ path }` retiré : 10 rouges (Marc, Paul, Hugo ×8).
  - M5 `packs.ts` avec détail : 1 rouge (Nadia).
  - M6 `timeline-pdf.ts` sans `refuseTypedDirectory: true` : 2 rouges (source de timeline-pdf, Hugo frise).
  - M7 `checkFileName` après l'appel dans `export-board.ts` : 1 rouge (Léa tableau « a:b »).
- **Rejeu** [Résultat vérifié] : un seul vitest sur les 60 fichiers de la liste (motifs développés, `studio*` compris) : **757/757**.
  `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` : aucun chevauchement.
  `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les 8 fichiers de la consigne : **12/12**.
- **Limites** : l'aide relit `existsSync` à l'ancienne l. 72 (déjà vrai à cet endroit ; même conduite). Les autres appelants de
  `prepareExportTarget` gardent la conduite d'avant (un dossier « Exports » y devient « Exports.<ext> ») : question 3, décision D-274.
  Pas d'intégration sur l'assemblage faite ici : le chantier n'est pas « terminé ».
- **Demande de BAO-22** (`BAO-22-ANALYSE.md` l. 1221) : faite sur branche, à fermer par la coordination après intégration.

- 2026-12-01 — **Moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves », aucun bloquant ; équivalence prouvée (27 essais verts sur l'ancien code et sur la tête) ; une seule phrase dans `src/` ; mineur : la mutation M5 donne 2 rouges, pas 1 (journal corrigé ici). Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*
