# Chantier SEC — fuites restantes des modules

Créée le 2026-10-20 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-sec-fuites-modules`).
C'est l'état de reprise si la session s'arrête.



- **UC** : UC-08, UC-12, UC-19, UC-21, UC-36, UC-37, UC-38

## Reprise du 2026-10-23 (après la revue complète du propriétaire)

- **SEC-1 intégrée** par la coordination (`e4b4f8d8`, suite complète verte). Fusion de la coordination `eb3b7ab0` (tête lue
  `976bcdc`) dans cette branche le 2026-10-23.
- **Décisions de la revue qui concernent SEC** (`docs/DECISIONS.md`, « Revue complète du propriétaire (2026-10-20) » ;
  journal `docs/revue/REVUE_2026-10-20.md` ; plan `docs/revue/PLAN_REPRISE_2026-10-20.md`) :
  - grille Aucun / Voir / Modifier par domaine (REV-DR-3, 4), qui fait foi partout ; « pour modifier, il faut voir »,
    partout, serveur compris (REV-DR-8) ;
  - **REV-DR-11** : ligne « Importer et connecteurs », règle par domaine, fermée par défaut sauf Administrateur et
    Responsable ; rien créé dans un domaine qu'on ne voit pas en entier — **remplace SEC-3 et en partie SEC-4** (à refaire
    par domaine **après** le contrat de la grille fixé par la coordination) ;
  - **REV-DO-3 (c)** : ajouter un fichier = ligne Documents, un dossier = ligne Import ;
  - **REV-PI-2** : le portefeuille suit la grille, totaux cohérents avec ce que le compte voit ; le modèle Direction verra
    les vrais chiffres sans détail (grille à venir : construire d'abord le filtrage) ;
  - **REV-IA-3** : le Journal de l'espace suit la grille (fuite à fermer) ;
  - **REV-IA-5 (a)** : extensions à code désactivées sous Windows et macOS.
- **Ordre de travail** (plan §d, validé par le propriétaire selon la coordination) : 1) totaux du portefeuille (tranche
  `SEC-2a`) ; 2) import de dossier sans trace du lot (`SEC-2b` ; `documents.importFile` demandé à SD) ; 3) Journal de
  l'espace (`SEC-2c` ; passage C-3 sur `backup/audit.ts`, place dans la file d'`access/service.ts` à demander) ;
  4) extensions à code sous Windows et macOS (`SEC-2d`) ; 5) SEC-3/SEC-4 par domaine (`SEC-3r`), après le contrat de la grille.
- Question relayée par la coordination (plan §e.5), sens de « rattacher » dans SEC-4 : **répondue** (SEC-7, « Déjà présent,
  ignoré »). Décisions nouvelles du 2026-10-23 : SEC-5 (événements sans projet du Journal : administrateur seul), SEC-6
  (paquet mixte sous Windows/macOS : refusé en entier), SEC-7.
- **Sondes du 2026-10-23** (Opus 5.5 high ; rapports et essais sondes versionnés dans `docs/chantiers/SEC/sondes-2026-10-23/`,
  essais en `.ts.txt`, hors suite) — toutes **confirment** :
  - 2a portefeuille : totaux de `overview` sur tous les projets alors que les lignes sont filtrées (T1) ; ligne d'un projet
    non lu ; avancement et « Décisions attendues » comptant des objets non lus (T2) ; `workload` nomme un projet non lu
    (T4b) ; `excluded.count` compte un projet clos non lu. Correctif possible entièrement dans `portfolio/**`. « Léa privée
    du portefeuille de son projet » : `portfolio.overview/workload/dependencies` visent l'espace sans `anyScope`
    (`src/core/access/catalog.ts` ~328-336, contrat de la coordination) — **demande à la coordination**, à intégrer
    **après** le correctif du module (sinon Léa recevrait tout). Infirmés : titres d'objets, dépendances, export `.vsdx`.
  - 2b import de dossier : `documents.importFile` (groupe `documents`) crée avant le refus de `imports.recordDocuments`
    (groupe `imports`) ; documents sans lot ; second clic = doublon (lecture du code) ; `importFile` en appel direct
    contourne aussi SEC-4. **Le module imports ne peut pas l'empêcher** : demande à SD (ci-dessous) et à H pour l'écran.
  - 2c Journal : `backup.auditQuery`, `auditExportCsv`, `auditFacets`, `auditIntegrity` rendent tout (28 événements au lieu
    de 20, budget ancien/nouveau, projet non lu, total et pagination) ; aucun cas dans `filterResult`. **`history.list` fuit
    aussi** dans cette configuration (il exige le droit Historique, pas la lecture de l'objet) — hors zone SEC, à
    attribuer. Correctif proposé dans `backup/audit.ts` (filtrer avant de compter et paginer).
  - 2d extensions à code : le code n'est jamais exécuté sous Windows/macOS (verrou unique dans `runInternal`), mais
    installation, réactivation, accord de permission, paquet mixte, réception par synchronisation, liste des panneaux et
    écran (« Exécuter », « Accorder ») laissent croire le contraire ; chaque échéance planifiée inscrit un refus.

### Demandes à la coordination (2026-10-23)

- **D-SEC-1 (SD, `documents/**`)** : dans `documents.importFile` (`src/backend/modules/documents/service.ts`), quand la
  provenance est un import (`origin.kind === 'import'`), décider à blanc `imports.recordDocuments` sur le projet et refuser
  aussi pour un compte partiel (critère d'`imports/service.ts`), **avant** toute lecture de la source (chemin `.one`
  compris). Essai rouge : `docs/chantiers/SEC/sondes-2026-10-23/sec2b-sonde-import-dossier.ts.txt` (3 rouges, 3 témoins).
  Rapport : `sonde-2b.md` §5.
- **D-SEC-2 (H ou attribution nouvelle, écran)** : `src/renderer/features/imports/DocumentsImport.tsx` et `ImportsTab.tsx` :
  vérifier le droit avant d'enchaîner les appels, bouton absent sans le droit (REV-DO-3 e), plus de doublon au second clic.
- **D-SEC-3 (contrat, `catalog.ts`)** : `anyScope` pour `portfolio.overview`, `workload`, `dependencies` (Léa, REV-PI-2),
  à intégrer après `SEC-2a`.
- **D-SEC-4 (`backup/audit.ts`)** : inscrire au registre le passage C-3 de `src/backend/modules/backup/audit.ts` à SEC
  (plan §a et §c) pour `SEC-2c` ; et un emplacement commun du décideur de lecture à blanc (quatrième copie sinon).
- **D-SEC-5 (`history.list`)** : attribuer la fuite de `history.list` (droit Historique sans lecture de l'objet) — fichier
  `access/service.ts` (`filterHistoryEvents`), file UC08.
- **D-SEC-6 (`src/main/extension-host/probe.ts`)** : lire la même règle de plateforme que `src/core/extensions` (SEC-2d).


Réponse de la coordination (2026-10-23, `docs/coordination/reponses/REP-20261023-STU-SAV-PIL-SEC.md` §4) : D-SEC-1 transmis à
SD ; D-SEC-2, D-SEC-3, D-SEC-6 acceptés ; D-SEC-4 accepté en partie (copie du décideur tolérée dans `audit.ts`, emplacement
commun reporté) ; D-SEC-5 attribué à UC08.

**Moment A des tranches SEC-2** (2026-10-23) : `check-overlaps --chantier SEC --base HEAD` : 0 bloquant (« vérification
incomplète » due aux seules branches `codex/*` absentes, comme pour les autres sessions) ; revue indépendante (Opus 5.5 xhigh,
clone complet, branches de tranche) : SEC-2a et SEC-2e « aucun chevauchement trouvé » ; **SEC-2c et SEC-2d « chevauchement à
résoudre »** :
- SEC-2c avait créé `backup/reads.ts` (zone SAV) : **corrigé** (`3dabf50f`, décideur recopié dans `audit.ts`, dette D-SEC-4) ;
  reste `backup/index.ts` (aide `audit` et gestionnaires `backup.audit*`, poussé avant son rang) → D-SEC-10 ;
- SEC-2d touche des écrans et une fixture de N sans passage → D-SEC-8, et trois fichiers de la recette Windows modifiés aussi
  par la branche non intégrée `codex/resolution-windows-x4` (N/WIN-X4, 13 commits) → D-SEC-9 ; `probe.ts` (D-SEC-6) n'est pas
  encore aligné : deux listes de plateformes coexistent.

Demandes nouvelles :
- **D-SEC-8** : passage C-3 de `SEC-2d` sur `src/renderer/features/extensions/{CodePanel.tsx,ExtensionPanels.tsx,ExtensionsPage.tsx,code-platform.ts}`
  et `tests/fixtures/extensions/fake-host.ts` (N, non relancé) ; régularisation de `AppliedWrites.tsx` (SEC-1, déjà intégré).
- **D-SEC-9** : arbitrage avec `codex/resolution-windows-x4` (N/WIN-X4) sur `tests/fixtures/extensions/windows-qualification/{cases,qualification-host}.ts`
  et `tests/integration/windows-extension-qualification.test.ts` ; relecture de la dérogation `declareQualificationHost` (seul
  l'hôte de recette X4 l'appelle ; absente du produit construit, vérifié par la seconde relecture) par le responsable de la
  recette ; mise à jour de CORR-WIN-X4 (parcours `product_closed`).
- **D-SEC-10** : ordre sur `backup/index.ts` : `SEC-2c` avant `SAV-1` (SEC-2c prête et poussée, SAV sans code sur ce fichier) ;
  sinon SEC-2c attend `SAV-1` et sera refaite sur sa tête.
- **D-SEC-11 (UC08, `access/service.ts`)** : une décision de lecture « à blanc » refusée (`checkServiceWrite`, branche lecture)
  fabrique le texte du refus, coûteux (~70 µs) ; le portefeuille d'un compte partiel en fait des milliers : `portfolio.overview`
  ~4,8 s (30 permissions de type, 12 000 objets) au lieu de 257 ms. Refus à blanc sans message (une ligne, essayée par la
  relecture : ×1,5 à ×2,9 du mode individuel). **Recommandation de SEC : intégrer SEC-2a après D-SEC-11**, ou accepter le coût
  par écrit. Une lecture par lots (port commun, D-SEC-4) le réduirait encore.
- **Information UC08** : SEC-2c ne touche pas `access/service.ts` (la fiche UC08 v18 lui donne un rang inutile) ; règles du
  Journal (SEC-2c) et de `history.list` (D-SEC-5) à rendre communes ; essais `sec2*` à rejouer à `uc08-LIRE` et `uc08-G1b`.
- **Information SAV** : D-8 couvert en partie par SEC-2c (`backup.created`, `data.exported` sans projet : administrateur seul,
  SEC-5) ; rangement sous « Sauvegardes et exports » : SEC-3r (grille). [O-1] (export CSV du Journal en clair) : non traité.

## Reprise après la pause du 2026-10-20

Pause générale demandée par le propriétaire (coordination, vers 16:30Z). État au moment de la pause :

- **Tranche SEC-1** (fuites de `portfolio`, `extensions`, `imports`) : **faite et livrée à intégrer**, rien à moitié.
  Correctifs `f053947` → `e5d717d` ; fusions de la coordination `edff5a0` (157fb75) puis `ba94e41` (`c08a1ac9`) ; dernier
  commit avant la pause `a577140`. Détail, vérifications et points pour la coordination : section « Livraisons à intégrer ».
- **Aucun agent en cours** à la pause : sondes, conception, constructions, reprises et quatre tours de relecture hostile
  tous terminés ; dernière relecture hostile **approuvée**, ses deux derniers points corrigés (`9a51ff2`, `31fb33b`).
  Rapports d'agents (non versionnés, scratchpad du conteneur, perdus si le conteneur est repris) : leur substance est
  recopiée dans cette fiche. Les quatre essais sondes du début (rouges à la tête d'origine, non livrés) sont gardés pour
  mémoire dans `docs/chantiers/pause-2026-10-20/SEC/` (extension `.ts.txt`, hors suite d'essais).
- **Suite complète** (sur `edff5a0`) : 5 435 passés, 10 échecs, tous d'environnement (lecteur OneNote absent, `extensions-x3*`
  sous TMPDIR /dev), identiques sur la coordination seule. Sur `ba94e41` : seulement les essais ciblés (566 passés, 3 échecs
  `extensions-x3*` d'environnement, verts sans TMPDIR), typecheck 0, frontières et chevauchements conformes.
- **Questions au propriétaire en attente** : aucune posée sans réponse. À confirmer à l'occasion (non posée) : sens de
  « rattacher » dans SEC-4 (compris « déjà présent, ignoré », sans nouvelle version).
- **Messages de la coordination** : passage `c08a1ac9` **intégré** (fusion `ba94e41`) ; décision UC08-RO-IMPORT **examinée,
  sans contradiction** (voir « Cohérence avec UC08-RO-IMPORT » plus bas) ; proposition « Fichiers attribués » examinée et
  laissée à la coordination (attributions anciennes en double) ; identifiant de tranche dans les titres : appliqué depuis
  `a577140`.
- **À faire à la reprise, dans l'ordre** : 1) fusionner la branche de coordination ; 2) attendre l'intégration de SEC-1
  par la coordination et corriger ce qu'elle demanderait ; 3) suivre les points hors zone transmis (`documents.importFile`,
  historique `extensions.run_failed`, commentaires d'`access/service.ts`) seulement si la coordination les attribue ;
  4) éventuel raccourci de performance du journal d'activité (proposé, non posé).
- **Tâches programmées** : la session n'en a créé aucune (rien à désactiver).

## Origine

Points restés ouverts après les chantiers `fuites-historique-listes` (`e7c7ed4d`) et `fuites-preparation-divergences`
(registre, section « Chantiers lancés le 2026-10-17 ») : `extensions.activity` et `extensions.panels` ; limite et position dans
`portfolio.targets` ; oracle d'existence d'`imports.preview` ; totaux de module et textes libres saisis, pour ces modules.
Ce sont des **constats à confirmer** (hypothèses), pas des défauts prouvés : chacun est d'abord sondé à la tête.

## Zone (attribution C-3)

- Fichiers : `src/backend/modules/{extensions,portfolio,imports}/**`, `src/core/extensions/**`, essais nouveaux et témoins de ces modules.
- Exclus : `src/backend/modules/access/service.ts` (`sd-T3a`, puis `uc08-FRR`), `src/backend/modules/documents/**` (`sd-T2c`),
  `src/backend/modules/core/**` (`uc08-E2`), `recordings/**` et `meetings/**` (UC08), `sync/**` (SD). Un correctif qui en aurait
  besoin est décrit ici pour la coordination, sans toucher ces fichiers.

## Fichiers attribués

Proposés par la session le 2026-10-23, à inscrire par la coordination (P-10) : zone C-3 du 2026-10-20 et passages accordés le
2026-10-23 (`docs/coordination/reponses/REP-20261023-STU-SAV-PIL-SEC.md` §4), une tranche à la fois. Toute puce dont le chemin
est aussi cité par une autre fiche (N, K, R, DATA, ODB, WIN-X4, SAV, coordination) porte « seulement » : attribution
conditionnelle, jamais un transfert. Les puces marquées « demande » attendent la réponse de la coordination (D-SEC-8 à D-SEC-11) ;
rien n'y est intégré avant.

- `docs/chantiers/SEC-fuites-modules.md`, `docs/chantiers/SEC/**`
- `tests/integration/sec-{portfolio-cibles,portfolio-activite,portfolio-lectures,lectures-copie-illisible,extensions-accords,extensions-panneaux,extensions-activite,extensions-reprise,imports-oracle,imports-documents}.test.ts`
- `tests/integration/sec2a-*.test.ts`, `tests/integration/sec2b-*.test.ts`, `tests/integration/sec2c-*.test.ts`, `tests/integration/sec2d-*.test.ts`, `tests/integration/sec2e-*.test.ts`, `tests/e2e/sec2c-*.spec.ts`
- `src/backend/modules/portfolio/**` (seulement les tranches de SEC, zone C-3 ; aussi cité par la fiche R, non relancée)
- `src/backend/modules/extensions/**` (seulement les tranches de SEC, zone C-3 ; aussi cité par les fiches N et K, non relancées)
- `src/core/extensions/**` (seulement les tranches de SEC, zone C-3 ; aussi cité par la fiche N, non relancée)
- `src/backend/modules/imports/**` (seulement les tranches de SEC, zone C-3 ; aussi cité par les fiches DATA et ODB)
- `src/backend/modules/backup/audit.ts` (seulement `SEC-2c`, passage C-3, D-SEC-4)
- `src/backend/modules/backup/index.ts` (seulement l'aide `audit` et les gestionnaires `backup.audit*`, `SEC-2c`, à son rang dans la table d'ordre de passage ; demande D-SEC-10 sur l'ordre avec `SAV-1`)
- `src/core/access/catalog.ts` (seulement `sec-SEC-2a-cat`, à son tour dans la file, après l'intégration de `SEC-2a`, D-SEC-3)
- `src/main/extension-host/probe.ts` (seulement `SEC-2d`, passage C-3, D-SEC-6)
- `src/renderer/features/imports/{DocumentsImport,ImportsTab}.tsx` (seulement `SEC-2b`, passage C-3, D-SEC-2)
- `src/renderer/features/extensions/AppliedWrites.tsx` (seulement la mention neutre du bandeau de `SEC-1`, zone N ; demande D-SEC-8)
- `src/renderer/features/extensions/{CodePanel.tsx,ExtensionPanels.tsx,ExtensionsPage.tsx,code-platform.ts}` (seulement `SEC-2d`, zone N ; demande D-SEC-8)
- `tests/fixtures/extensions/fake-host.ts` (seulement `SEC-2d`, zone N ; demande D-SEC-8)
- `tests/fixtures/extensions/windows-qualification/{cases,qualification-host}.ts`, `tests/integration/windows-extension-qualification.test.ts` (seulement `SEC-2d`, zone WIN-X4 de N, branche `codex/resolution-windows-x4` non intégrée ; demande D-SEC-9)
- témoins : `tests/integration/{acces-fuites-imports-apercu,acces-fuites-balayage-complet,acces-fuites-balayage,acces-fuites-charge-colonnes,capture-precablage,portfolio-bench,extensions-code}.test.ts` (seulement les cas de portefeuille, extensions et imports qu'une tranche de SEC fait changer, chaque assertion changée commentée et annoncée au journal de la fiche)

## Fichiers touchés par la session (information ; pas une attribution contrôlée)

Proposition [P] de la coordination (2026-10-20) examinée : une section « Fichiers attribués » donnerait des attributions
doubles avec des fiches anciennes (N : `extensions/**` et `features/extensions/**` ; R : `portfolio/service.ts`,
`portfolio-bench` ; DATA et ODB : `imports/{service,access,index,odb}.ts` ; K : `extensions/network.ts`) et deux
responsabilités de la coordination (`UC21.export-graphe`, `TECH.capture-operations`) : `lint:overlaps` passe alors à
« chevauchement à résoudre ». Laissé tel quel, à trancher par la coordination (clore ou réduire ces attributions anciennes).

- `src/backend/modules/extensions/**`, `src/backend/modules/portfolio/**`, `src/backend/modules/imports/**`
- `src/core/extensions/**`
- `src/renderer/features/extensions/AppliedWrites.tsx` (seule mention neutre du bandeau, tranche SEC-1)
- `tests/integration/sec-*.test.ts`
- témoins adaptés par la tranche SEC-1 : `tests/integration/acces-fuites-imports-apercu.test.ts`,
  `tests/integration/acces-fuites-balayage-complet.test.ts`, `tests/integration/capture-precablage.test.ts`,
  `tests/integration/portfolio-bench.test.ts`
- `docs/chantiers/SEC-fuites-modules.md`

## État

- 2026-10-20 : chantier inscrit au registre ; session `session_01VSE5hr1MzBEhUeiS3MEjaq` lancée.
- 2026-10-20 : session lancée ; quatre sondes de confirmation en cours (Opus 5.5 high, essais sondes `tests/integration/sec-sonde-*.test.ts`, non poussés) : `extensions.activity`/`panels`, `portfolio.targets`, `imports.preview`, totaux et textes libres. Résultats ci-dessous.
- 2026-10-20 : sondes terminées (résultats vérifiés par exécution, sauf mention « lecture du code ») :
  - `extensions.activity` : **confirmé** — un compte qui ne lit que le module voit les exécutions de tous, avec identifiants
    d'objet et de projet (`runs[].appliedWrites`, `calls[].target`) et le message libre de l'extension (titre d'objet) ;
    `activity()` (`extensions/service.ts` ~1968) sans filtre, `filterResult` ne traite pas la méthode.
  - `extensions.panels` : **partiel** — lectures de l'exécution bien filtrées (vert) ; un lien vers un objet illisible posé
    par l'extension est rendu (identifiant seul ; contrôle contre les accords de l'extension, pas le compte : `service.ts`
    ~1765, `broker.ts` ~475). Hypothèse : il faut à l'extension un relais pour connaître l'identifiant.
  - `extensions.get` : **nouveau, confirmé** — `grants[].scopeText` nomme un projet illisible (`service.ts` ~1243, ~1275) ;
    `extensions.inspect` par lecture du code.
  - `portfolio.targets` : **confirmé** — limite posée par le module avant le filtre d'accès (`portfolio/service.ts` ~547) :
    la longueur selon `limit` et `query` révèle le nombre et le contenu d'objets illisibles. Ordre de la liste rendue : infirmé.
  - `portfolio.overview` : **nouveau, confirmé** — `lastActivity.summary` cite titre et référence d'un objet d'un projet
    illisible (`describeEvent`, ~410-436). Déjà limites écrites dans `access/service.ts` (hors zone) : ligne d'un projet
    illisible et totaux (T1), total « Décisions attendues » et avancement comptant des illisibles (T2),
    `portfolio.workload` nom d'un projet illisible (T4b), `imports.list/get` `counts` d'un lot illisible (T6).
    Infirmés : charge partagée (recalculée sur les lus), noms de ressources de `portfolio.capacities` (donnée propre).
  - `imports.preview` / `imports.execute` : **confirmé** — l'erreur neutre du filtre S1 sert d'oracle : référence ou titre
    d'un objet illisible ≠ inexistant, ambiguïté avec un seul candidat, totaux, champ « référence », refus `CONFLICT` à
    l'exécution. Infirmés : référence d'un autre type, deux illisibles de même titre, `imports.scanDocuments`.
- 2026-10-20 : décisions SEC-1 (import d'un compte partiel, interprétation à confirmer) et SEC-2 (journal d'activité :
  masquer ce qu'il ne lit pas) inscrites dans `docs/DECISIONS.md`. Conception des correctifs en cours (Opus 5.5 xhigh).
- 2026-10-20 : conception (Opus 5.5 xhigh) : primitive de lecture « à blanc » `session.checkServiceWrite` (méthode
  `items.get`/`projects.get`, sans trace au Journal, contrairement à `app.checkAccess`), assistant `reads.ts` par module
  (import entre modules interdit). Construction (Opus 5.5 high, arbres isolés, non poussée) : portfolio D (`targets`) et E
  (`overview` dernière activité), extensions C (`scopeText`), B (liens de panneau), A (`activity`, SEC-2), imports F (SEC-1).
- 2026-10-20 : relectures hostiles (Opus 5.5 xhigh) : **à reprendre** pour les trois modules. Bloquant (extensions A) :
  `reads.everything()` (cible d'espace) accordé à un compte partiel par la permission dérivée « copie partielle »
  (`access/reach.ts` ~208) → journal non masqué. À corriger : nom de capacité libre visible, coût de `reads.item`, essais
  trop faibles (défauts injectés restés verts dans les trois modules), import : régression d'un lecteur par portées
  « type », réservation d'un titre par une ligne refusée, doublons par titre → question au propriétaire, réponse SEC-3
  (pas de création par import pour un compte partiel). Reprise (Opus 5.5 high), puis seconde relecture.
- 2026-10-20 : seconde relecture : extensions approuvé avec réserves ; portfolio à reprendre (la reprise citait la charge D8
  d'un autre lien : fuite nouvelle ; choix non confirmé) → retour à la règle de la conception (charge citée seulement à qui
  lit l'objet, prise sur le seul lien de l'événement) ; imports : essais à compléter, et l'import d'un dossier de documents
  crée encore pour un compte partiel → question au propriétaire, réponse SEC-4 (même règle). Troisième tour, relecture
  finale (Opus 5.5 xhigh) : **approuvé** ; deux derniers points corrigés (essai de la charge par lien ; une décision de
  lecture qui échoue rend « non lu »). Correctifs poussés le 2026-10-20 ; voir « Livraisons à intégrer ».
- Hors zone relevés (pour la coordination, non traités) : résumé `extensions.run_failed` qui recopie le message libre dans
  l'historique ; nom de projet dans `permission_granted` ; un refus `items.get` inscrit devient la « dernière activité » du
  projet dans la synthèse du portefeuille ; commentaires des filtres S1 et « sonde PD » d'`access/service.ts` devenus faux ;
  T1, T2, T4b, T6 (limites écrites, en attente de D9 / D-UC08-7) ; emplacement commun de `reads.ts` (contrat partagé).

## Livraisons à intégrer

### Tranches SEC-2 livrées à intégrer (état au 2026-10-24)

**Intégrées le 2026-10-24** par la coordination (fusion `536fd49c`, jusqu'à `eaadadfe`) : SEC-2a, 2c, 2d, 2e, 2f, 2g ;
dérogation `declareQualificationHost` relue et acceptée ; lenteur de SEC-2a écrite comme limite (STATUS UC-21) jusqu'à
D-SEC-11 (UC08). **Reste à intégrer : SEC-2b** (`e3b7f8f5`, `7fafbee9`, `46b02e96`, `67123e98`, fiche `52cb7528`) ; suite
complète sur `52cb7528` : 5 701 passés, 10 échecs d'environnement connus seulement (`documents-one`, `formats-*`,
`extensions-x3*`). Assemblage `9cb46cde` fusionné ensuite (`ce25bff3`). Suivante : SEC-3r, après le contrat de la grille.

Chaque tranche : sonde rouge à la tête, correctif, essais capables d'échouer (défauts réinjectés détectés), relecture
hostile Opus 5.5 xhigh jusqu'à « approuvé ». Branche fusionnée avec l'assemblage de la coordination `34932a51` (`31fb59e2`,
`backup/index.ts` fusionné sans conflit après SAV-1).

| Tranche | Commits (branche SEC) | Objet | Relecture | Point d'intégration |
|---|---|---|---|---|
| **SEC-2c** Journal de l'espace (REV-IA-3, SEC-5) | `ece3bdc1`, `68297d69`, `ddcf02a9`, `3dabf50f` | `backup.auditQuery/auditFacets/auditExportCsv` filtrés avant total, pagination, facettes et export ; événements sans projet et motifs de refus d'autrui réservés à l'administrateur ; lecture tenue d'une seule invitation exclue ; noms (anciens compris) d'un projet non lu neutralisés ; `auditIntegrity` réservé à l'administrateur | approuvé au 2e tour | **livrée** ; `backup/audit.ts` (C-3, D-SEC-4) et aide `audit` de `backup/index.ts` (D-SEC-10, après SAV-1) ; e2e `tests/e2e/sec2c-journal.spec.ts` |
| **SEC-2d** extensions à code sous Windows/macOS (REV-IA-5 a, SEC-6) | `7099f438`, `74a18180`, `14580a8e` | règle unique `src/core/extensions/platform.ts`, fermée par défaut (Linux seul, avec hôte) ; installation, paquet mixte (refusé en entier), réactivation, accord, exécution, planification, panneaux, écran ; contenu seul inchangé ; recette X4 par `declareQualificationHost` (absente du produit construit) | approuvé au 2e tour | **livrée** ; écrans et `fake-host.ts` de N (D-SEC-8, CH-112) ; recette WIN-X4 avant `codex/resolution-windows-x4` (D-SEC-9) ; `probe.ts` aligné par SEC-2g |
| **SEC-2e** lecture d'invité, nom de projet (SEC-2) | `e86b5626`, `fdfc5d35` | `extensions.activity` : exécution qui n'a touché que ce que le compte tient d'une invitation masquée ; pièce jointe absente des tables sur un poste en copie ; `imports.preview` : nom d'un projet non vu masqué | approuvé au 2e tour | **livrée** |
| **SEC-2f** nom d'un projet listé (SEC-9) | `ea69dc27` | l'aperçu d'import affiche le nom d'un projet que le compte voit dans `projects.list` (règle prudente du portefeuille) | approuvé au 1er tour | **livrée** |
| **SEC-2a** totaux du portefeuille (REV-PI-2) | `323aa569`, `5d97c81f`, `5080bdb5` | `overview` et `workload` sur les seuls projets vus (jamais plus que `projects.list`) et objets lus ; totaux = somme des lignes ; agrégats, `excluded`, conflits, code et phase d'un projet non lu | approuvé au 2e tour | **livrée, avec décision du propriétaire SEC-8 « Intégrer tout de suite »** (2026-10-24) : la lenteur (jusqu'à ~5 s pour un compte partiel à 30 permissions de type sur 12 000 objets, ~0,9-1,4 s sinon ; administrateur et mode individuel non ralentis) est une limite écrite, levée par D-SEC-11 (UC08). **Écart à arbitrer** : la coordination demandait (2026-10-24) de ne pas intégrer avant D-SEC-11 ; le propriétaire a choisi l'inverse le même jour — la session SEC suit la décision du propriétaire et le signale ici. `sec-SEC-2a-cat` (D-SEC-3) après l'intégration. |

| **SEC-2g** règle de plateforme unique (D-SEC-6) | `af3795ed` | `src/main/extension-host/probe.ts` lit la règle de `src/core/extensions/platform.ts` : une seule liste ; l'hôte n'est jamais plus permissif que la règle (19 valeurs de plateforme), texte affiché identique ; règle seule dans `dist/main`, `declareQualificationHost` absent | approuvé au 1er tour | **livrée** ; passage D-SEC-6 inscrit pour « SEC-2d » : **à étendre à SEC-2g** au registre ; `codex/resolution-windows-x4` porte encore l'ancien `probe.ts` |

| **SEC-2b** écran d'import de dossier (REV-DO-3 c, e ; D-SEC-2) | `e3b7f8f5`, `7fafbee9`, `46b02e96`, `67123e98` | bouton « Importer des documents… » absent sans les droits de lot et de création ; droits, lecture du dossier et motif de `scanDocuments` (compte partiel SEC-4) vérifiés au clic puis avant chaque fichier ; arrêt si l'écran est quitté ou si le compte change ; « Annuler » bloqué pendant l'import ; plus de doublon ; un refus en cours dit quels documents restent sans lot, rappelés à la réouverture au seul compte du clic ; le lot n'enregistre ni référence ni titre d'un document déjà présent (texte neutre) | approuvée après 3 tours (dernier point corrigé, épinglé par essai) | **livrée** ; passage D-SEC-2. **Limite écrite** : un changement de compte ou de droit pendant l'import laisse sans lot tous les documents déjà créés de cet import (au plus un document créé après le changement) ; le rappel est perdu à la fermeture de l'application. `documents.importFile` en appel direct reste ouvert (D-SEC-1, SD) |

SEC-2b côté serveur (`documents.importFile`) : D-SEC-1, chez SD. Point ouvert pour le propriétaire (lié à SEC-7) : le nom du fichier enregistré dans une ligne « déjà présent » laisse deviner qu'un document de ce titre existe. SEC-3r : attend le contrat de la grille.
(D-SEC-1, transmis à SD) et l'écran d'import (D-SEC-2, passage accordé, à construire). SEC-3r : attend le contrat de la grille.

**Vérifications sur la branche** (`31fb59e2` puis SEC-2f `ea69dc27`) : `npm run typecheck` 0 erreur ; `lint:boundaries`
conformes ; `lint:overlaps` aucun chevauchement ; suite complète `TMPDIR=/dev/shm/sec npx vitest run --maxWorkers=3` sur
`31fb59e2` : 5 659 passés, 10 échecs dans 6 fichiers, tous d'environnement connus (`documents-one`, `formats-pieces` ×2,
`formats-matrix` : lecteur OneNote absent ; `extensions-x3*` : TMPDIR de /dev, verts sans TMPDIR) ; après SEC-2f, essais
ciblés 305 passés. e2e : extensions (15 passés, 1 sauté hôte non root) et Journal (`sec2c-journal` + `access`, 2/2) lancés par
les agents sur les arbres de tranche.

**Ligne proposée pour `ACCESS_NOTICES`** : « Journal de l'espace : chaque compte n'y voit que les événements des éléments qu'il
lit ; les événements sans projet, les motifs de refus des autres et le contrôle d'intégrité sont réservés à l'administrateur.
Extensions qui exécutent du code : désactivées sous Windows et macOS (les extensions de contenu restent utilisables). »

**Restent ouverts** (hors zone ou décision) : D-SEC-1 (SD), D-SEC-5 et D-SEC-11 (UC08), `probe.ts` (D-SEC-6), emplacement commun
des quatre décideurs de lecture (D-SEC-4) ; `listsProject` (`access/service.ts`) ne vérifie pas « Lister les projets » : le
message d'erreur d'une ligne d'aperçu peut nommer un projet à un compte à lecture étroite (hors zone, pour UC08) ; un compte qui
ouvre la fiche sans lister voit le nom dans l'aperçu (déjà donné par `projects.get`) ; « une exécution manuelle refusée n'est
plus inscrite » (SEC-2d) : ADR-N1 à corriger avec N.


**Tranche SEC-1 (2026-10-20)** — UC-08 (droits), UC-21/UC-36 (portefeuille), UC-12/UC-19 (imports), UC-37/UC-38
(extensions). 15 commits, de `f053947` à `e5d717d` (puis fusion de la coordination `edff5a0`), un par correctif ou tour :

| Commit | Objet |
|---|---|
| `f053947`, `0e05550`, `9a51ff2` | `portfolio.targets` : décision de lecture du compte **avant** la limite (plus de fuite par la limite, la position ni `query`) |
| `0e0020b`, `b37f20d`, `9a51ff2` | `portfolio.overview` : `lastActivity.summary` ne cite ni objet ni extrémité de lien non lus ; charge D8 citée seulement à qui lit l'objet, prise sur le seul lien de l'événement ; compte dans la clé du cache |
| `0807c6a` | `extensions.get` / `inspect` : `grants[].scopeText` ne nomme plus un projet non lu (« (projet non visible) ») |
| `e566f46` | `extensions.panels` : un lien vers un objet non lu par le compte invalide le panneau (comme un objet supprimé) |
| `08ea45d`, `7ce0d3d`, `76ffa41` | `extensions.activity` (SEC-2) : exécution qui a touché un objet ou projet non lu → cibles, écritures, message libre et nom de capacité libre remplacés par une mention neutre ; date, extension, statut, nombres restent ; bandeau `AppliedWrites.tsx` neutre |
| `0fc605c`, `b42792a`, `eab75bd`, `31fb33b` | `imports.preview` / `execute` (SEC-1, SEC-3) : pour un compte partiel (critère sur les seules permissions), rapprochement sur les seuls objets lus, aucune création, toute autre ligne refusée par le même message (plus d'oracle d'existence, pas de doublon) ; `imports.scanDocuments` / `recordDocuments` (SEC-4) : idem pour un dossier de documents |
| `e5d717d` | en-tête de `extensions/reads.ts` |

**Fichiers** : `src/backend/modules/{portfolio,extensions,imports}/reads.ts` (nouveaux : décision de lecture « à blanc » par
`session.checkServiceWrite`, sans trace au Journal), `portfolio/service.ts`, `extensions/{service,broker}.ts`,
`extensions/call-targets.ts` (nouveau), `imports/service.ts`, `src/renderer/features/extensions/AppliedWrites.tsx`
(**hors de la zone déclarée** : mention neutre du bandeau, à contrôler au chevauchement) ; essais nouveaux
`tests/integration/sec-{portfolio-cibles,portfolio-activite,portfolio-lectures,lectures-copie-illisible,extensions-accords,extensions-panneaux,extensions-activite,extensions-reprise,imports-oracle,imports-documents}.test.ts` ;
témoins adaptés : `acces-fuites-imports-apercu`, `acces-fuites-balayage-complet` (assertions du filtre S1 remplacées par
SEC-1/SEC-3, chaque assertion changée commentée), `capture-precablage` (examen limité aux écritures : les lectures à blanc
passent par la même décision), `portfolio-bench` (mesure ajoutée, désactivée par défaut). Aucun contrat d'API modifié.

**Ligne proposée pour le journal des contrats** : « SEC-1 (2026-10-20) : forme des réponses inchangée ; valeurs neutres
pour un compte partiel dans `extensions.activity` (SEC-2), `extensions.get/inspect` (`scopeText`), `portfolio.overview`
(`lastActivity.summary`) ; `imports.preview/execute/scanDocuments/recordDocuments` : un compte partiel ne crée rien
(SEC-3, SEC-4), message unique. »

**Ligne proposée pour `ACCESS_NOTICES`** : « Import par un compte qui ne lit pas tout : il ne peut que mettre à jour les
éléments qu'il voit ; un compte qui voit tout fait l'import complet (SEC-3, SEC-4). » Et retirer des limites écrites
`portfolio.targets` (limite et position, « sonde PD ») et l'oracle d'`imports.preview`, désormais fermés.

**Ligne proposée pour STATUS** (UC-08) : « Fuites restantes des modules portefeuille, extensions et imports fermées
(chantier SEC, tranche SEC-1, 2026-10-20) ; restent T1/T2/T4b/T6 (limites écrites, D9 / D-UC08-7). »

**Vérifications exécutées** (sur la branche fusionnée `edff5a0`) : `npm run typecheck` 0 ; `npm run lint:boundaries`
conformes ; `npm run lint:overlaps` aucun chevauchement ; suite complète `TMPDIR=/dev/shm/sec npx vitest run
--maxWorkers=3` : 5 435 essais passés, 10 échecs dans 6 fichiers (`documents-one`, `extensions-x3`,
`extensions-x3-securite`, `formats-pieces` ×2, `formats-matrix`) ; relancés avec le TMPDIR par défaut : `extensions-x3*`
verts, restent 7 échecs liés au lecteur OneNote absent du conteneur (`documents-one`, `formats-pieces`, `formats-matrix`),
**identiques sur la branche de coordination seule** (`157fb75`), donc sans lien avec SEC. Avant fusion (arbre assemblé `a91f0ca`) : suite complète 10 échecs, tous d'environnement
connus (`documents-one`, `extensions-x3*`, `formats-*`) ; e2e `extensions-applied` et `extensions-code` 8/8 (seconde
relecture). Chaque correctif : essai rouge à la tête, vert après, défauts réinjectés rougissant les essais (tableaux dans
les rapports de relecture, non versionnés).

**Pour la coordination (hors zone, non touchés)** :
- `src/backend/modules/documents/service.ts` `importFile` (~1827) : un compte partiel qui appelle directement
  `documents.importFile` avec une provenance d'import crée encore un doublon d'un document caché ; SEC-4 ne tient qu'au
  niveau de l'assistant. Essai rouge proposé : créer par le propriétaire une note « Doc secret » cachée au compte, puis
  `documents.importFile` du compte partiel sur un fichier de même nom → attendu : refus, aucune création.
- `extensions/service.ts` résumé `extensions.run_failed` (~1927) recopie le message libre dans l'historique de l'espace
  (lu par `history.list`), et le nom de projet figure dans `permission_granted` / `policy_changed` : à traiter dans
  `filterHistoryEvents` (`access/service.ts`) ou par une règle d'historique.
- Un refus `items.get` inscrit au Journal devient la « dernière activité » d'un projet dans la synthèse du portefeuille.
- Commentaires d'`access/service.ts` devenus faux : filtre S1 d'`imports.preview` (~1202, ~1378), « sonde PD » de
  `portfolio.targets` (~973-977), `filterDocumentScan`.
- T1, T2, T4b, T6 (portefeuille et lots d'import d'un compte partiel) : limites déjà écrites, en attente de D9 / D-UC08-7.
- Emplacement commun des trois `reads.ts` (contrat partagé, `ModuleContext`) ; nature « portfolio » absente de
  `ServiceOperationKind`.

**Cohérence avec UC08-RO-IMPORT** (décision transmise par la coordination le 2026-10-20) : aucune contradiction. La
tranche SEC-1 ne fait que **restreindre** l'import d'un compte partiel (pas de création, mises à jour des seuls objets lus) ;
elle n'accorde rien. Quand `uc08-RO-2` refusera tout import et tout connecteur à un compte de portée partielle sur le projet,
la règle SEC-3 restera une seconde barrière, et s'appliquera seule aux comptes que RO ne vise pas. À prévoir par `uc08-RO-2` :
les essais `sec-imports-oracle`, `sec-imports-documents` et `acces-fuites-imports-apercu` font importer (aperçu, exécution,
dossier de documents) des comptes qui ne lisent qu'une partie du projet et attendent la mise à jour d'un objet lu ; ils
devront attendre le refus de lecture seule (ou donner au compte une portée complète sur le projet). La session SEC ne touche
ni à la lecture seule ni à `access/service.ts`. Les connecteurs ne sont pas dans la zone SEC (rien de modifié).

**Limites et points ouverts** : coût — journal d'activité du propriétaire en équipe ~64 ms pour les 20 lignes de l'écran,
~1 s pour 500 (raccourci sûr proposé, non posé) ; `portfolio.targets` d'un compte partiel ~270-350 ms au pire sur 12 000
objets (seuil proposé 300 ms ; lecture par lots = emplacement commun) ; un compte qui lit tous les documents reste
« partiel » pour l'import de dossier (critère prudent) ; « rattacher » (SEC-4) compris comme « déjà présent, ignoré »,
sans nouvelle version — à confirmer ; essai d'écran du bandeau neutre non ajouté (harnais e2e hors zone). Rien n'est
« terminé » avant l'intégration sur le produit assemblé.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL3-FILTRES-COMPLETS** (D-63) pour `src/core/access/catalog.ts` et `tests/unit/access.test.ts` (deux lignes « toujours permises » du poste seulement), « uniquement » ce que `docs/chantiers/TL3-FILTRES-COMPLETS.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour SEC.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à T4-ARCHIVER** (D-63, lot T4a : cartes ; le lot T4b suivra séparément) pour `src/core/access/catalog.ts` et `src/backend/app/recovery-fields.ts`, « uniquement » ce que `docs/chantiers/T4-ARCHIVER.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour SEC.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts` et `src/core/journal/action-labels.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour SEC.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, suite de F1A, F2 et F3 ; D-87 (4), D-88 et D-94 du propriétaire : les fichiers du projet sont signés) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts` et `src/core/journal/action-labels.ts` (lignes neuves seulement) et `src/backend/modules/backup/audit.ts` (une ligne de sujet seulement), « uniquement » ce que `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit dans « Fichiers attribués » (ajouts en fin de liste) ; aucune session ne tourne pour SEC.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES** (D-63, D-100 ; lot T5a : copier une carte, choisir plusieurs cartes et agir ; le lot T5b suivra séparément) pour `src/core/access/catalog.ts` et `src/backend/modules/sync/recovery-fields.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour SEC.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES, lot T5b** (D-63, D-100 ; collage de plusieurs lignes, modèles de carte, migration `boards.0008_card_templates`) pour `src/core/access/catalog.ts` et `src/backend/modules/sync/recovery-fields.ts` (lignes neuves seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » pour T5b ; aucune session ne tourne pour SEC.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T6-COLONNES, lot T6a** (D-63, D-100 ; replier, insérer, déplacer et glisser les colonnes, aucune migration) pour `tests/unit/access.test.ts` (plafonds, lots T6b et T6c seulement) et `src/core/access/catalog.ts`, « uniquement » ce que `docs/chantiers/T6-COLONNES.md` écrit dans « Fichiers attribués » pour le lot T6a ; aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER (lot T7c), T8-VUES (lots T8a à T8c) et T9-PROJETS-FAVORIS-COPIE (lot T9a)** (D-63, D-109) pour `tests/unit/access.test.ts` (plafonds) et `src/core/access/catalog.ts`, « uniquement » ce que les fiches `docs/chantiers/T7-LISTES-A-COCHER.md`, `T8-VUES.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent dans « Fichiers attribués » pour ces lots. Ordre pour les fichiers communs : T6 (lots T6b et T6c) d'abord, puis T7c, T8 et T9a dans l'ordre de leur intégration ; le guide 04 est écrit en dernier par chaque lot, après l'intégration de T6. Les lots T7a, T7b, T9b, T9c, T10, T11 et T12 ne sont PAS accordés par cette annonce. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T10-RECHERCHE-GLOBALE, lots T10a et T10b** (D-63, D-111 ; recherche globale dans les projets, cartes, réunions, commentaires, notes) pour `tests/unit/access.test.ts` (plafonds) et `src/core/access/catalog.ts`, « uniquement » ce que `docs/chantiers/T10-RECHERCHE-GLOBALE.md` écrit dans « Fichiers attribués » pour ces lots. T6 est close (D-110). Le lot T10c (cases) n'est PAS accordé : il attend T7a. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER, lots T7a puis T7b** (D-115 ; plusieurs listes à cocher, progression, responsable et échéance par case, conversion en carte ; migrations `checklists.0002_lists` et `checklists.0003_case_details`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que `docs/chantiers/T7-LISTES-A-COCHER.md` écrit pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lot T11a** (D-119 ; socle d'événements, boutons de carte et de tableau) et à **T10-RECHERCHE-GLOBALE, lot T10c** (cases à cocher dans la recherche, aucune méthode neuve) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T10-RECHERCHE-GLOBALE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lots T11b puis T11c** et à **T9-PROJETS-FAVORIS-COPIE, lot T9b** (D-123) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2 (lots T12a, T12b), T9-PROJETS-FAVORIS-COPIE (lot T9c) et T7-LISTES-A-COCHER (étape des rappels des cases)** (D-127) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que leurs fiches écrivent pour ces lots ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2, lot T12c** (D-131 ; commandes sur échéance, migration `rules.0003_due_markers`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md` et les fichiers d'écran que la fiche liste pour ce lot, « uniquement » ce que `docs/chantiers/T12-AUTOMATISATION-2.md` écrit ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-g** (D-170) pour `src/backend/modules/portfolio/service.ts` (uniquement `workload()`) (« uniquement » ce que le bloc « CAL-g » de la fiche CAL écrit).

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1b-α** (D-233 ; décision du propriétaire du 2026-11-15, section D-226, point 14, option (c), « en laissant le choix ») pour `src/core/access/catalog.ts` (trois entrées seulement : `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` ; droits `r` et `w`, jamais `always` ; `tests/unit/access.test.ts` non touché), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués ». Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). Se replacent après elle sur ce fichier : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, à leur moment A), les tranches de CF qui s’y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` (toujours après l’intégration de `SEC-2a`) et `pil-PIL-CR-2`. La trace (`workspace.mount_allowed`, `workspace.mount_forgotten`) ne porte jamais de chemin absolu.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1c** (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») pour `src/core/access/catalog.ts` (seulement les trois entrées déjà annoncées le 2026-11-16 pour D-233, `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount`, qui reçoivent la marque `anyAccount` (lecture d’ORCH de cette réponse, réversible, à confirmer : tout compte actif choisi sur ce poste ; retrait et liste ouverts de même), et une phrase du commentaire du champ `anyAccount` ; jamais `always` : plafond 85 de `tests/unit/access.test.ts` inchangé, fichier non touché), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués », session 1c. La session part de `99f011aa`, en deux parties (serveur, puis écran), et elle est intégrée au même moment C que 1b-α et 1b-β. Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Rangs inchangés : les tranches nommées dans l’annonce du 2026-11-16 (D-233) se replacent après elle.

2026-11-16 — **Annonce d’ORCH (P-6), pour information : D234-IMPORT-DOCUMENT-SANS-LIEN et la demande `D-SEC-1`** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 16, option (a)). La tranche modifie, dans la zone de SD, les gestionnaires `documents.importFile` et `documents.importVersion` (`src/backend/modules/documents/index.ts`) et la lecture de la source dans `src/backend/modules/documents/service.ts` : une source choisie sous le « Dossier des documents » ou le dossier de l’espace (par son chemin ou par son chemin réel) est copiée sur un descripteur contrôlé, jamais lue à travers un lien, et rien n’en est écrit avant le contrôle ; ailleurs, rien ne change. Elle ne construit pas `D-SEC-1` et ne la bloque pas. **Précision d’ORCH sur la place de `D-SEC-1`** (choix réversible, à confirmer par SEC et par SD) : la demande nomme le service, mais le gestionnaire lit déjà la source avant lui ; pour tenir « avant toute lecture de la source (chemin `.one` compris) », la décision à blanc se place dans le gestionnaire `documents.importFile`, juste après la garde des programmes, avant ces lectures et avant `withChosenSourceCopy`. Même précision versée dans `sync-documents.md` (P-9). Aucun fichier de SEC n’est touché.

## Annonce de la coordination — 2026-11-18 (D-253)

passages bornés annoncés : IMP-MPP dans `src/backend/modules/imports/service.ts` (branche `.mpp` seulement) ; RES-PERS dans `src/backend/modules/finance/service.ts` et `src/backend/modules/portfolio/service.ts` (regroupement de la charge par personne).

## Annonce de la coordination — 2026-11-22 (D-267)

passages bornés annoncés : BAO-5 étape 2 dans `src/backend/modules/portfolio/service.ts` (seulement `workload()`, l. 689-699 :
lecture des affectations et des restes à faire de chaque projet vu) et dans `src/backend/modules/access/service.ts` (seulement
`sharedWorkloadOfReadItems`, l. 1963-1989 : les mêmes, filtrés aux éléments lus), rien d'autre (CH-158). Pour mémoire (P-6,
annonces manquantes), passages déjà faits dans `portfolio/service.ts` (et `access/service.ts` pour le dernier) : BAO-17 étape 1
(`798c01ea`), GANTT-LIENS relance 1 (`c4146de5`), BAO-4 relance 6 (`d6162c1c`).

## Annonce de la coordination — 2026-11-23 (D-268)

passages bornés annoncés (P-6) : `COORD-FUITES-D268` (titulaire COORD, niveau 3) dans `src/backend/modules/access/service.ts`,
seulement : (1) le cas `projects.get` de `filterResult` (l. 1228) et une aide privée nouvelle : `moduleData` d'un module vrai
seulement si le compte lit la liste de ce module, décision à blanc (CH-161) ; (2) le message et les détails d'un refus (l. 1028-1140) :
projet absent de la liste du compte et identifiant de projet introuvable rendus indiscernables (CH-162) ; (3) `workloadOfReadItems`
(l. 1924-1925) : affectations seulement avec `resources.project` (CH-163). Aucun rôle ni aucun droit changé (règle des fuites de
D-267). Rien d'autre dans les fichiers de la zone. *(Orchestrateur, moment A, D-268.)*

Ajout du 2026-11-23 (P-6) : fuite 4 de `COORD-FUITES-D268` dans `src/backend/modules/access/service.ts`, seulement le message et les
détails du refus d'une cible d'élément (l. 1028-1140) et trois phrases des aperçus (l. 171, 3211, 3213) : élément existant non lu et
identifiant d'élément inexistant rendus indiscernables (CH-166). Aucun rôle ni aucun droit changé. *(Orchestrateur, moment A, D-268.)*

Correction du 2026-11-23, après la relecture indépendante du moment A (P-6) : les passages de `COORD-FUITES-D268` dans
`src/backend/modules/access/service.ts` sont **étendus** et remplacent ceux annoncés plus haut : fuite 1, `access` reste hors de la
table (l'onglet « Partage » ne change pas) (CH-161) ; fuite 2, aussi les écritures de service (l. 762-824) et l'aperçu `effective()`
(l. 4925-4975, vue du compte lui-même : projet fantôme au lieu de `NOT_FOUND`) (CH-162) ; fuite 4, toute cible d'une règle `item`,
`entity`, `moduleEntity` ou `proposal`, la trace `access.denied` (l. 1157-1166), l'ordre du refus « LIRE » sur une cible
introuvable et les écritures de service (l. 762-824) (CH-166) ; fuite 5, à confirmer par un essai d'observation, cas `default` du
filtrage de l'historique (l. 2649-2651) (CH-167). Aucun rôle ni aucun droit changé. *(Orchestrateur, moment A, D-268.)*

Contre-relecture du 2026-11-23 (P-6) : fuite 4, la trace `access.denied` reste entière (marque ajoutée dans `data`, l. 1157-1166) ;
les refus marqués sont retirés à la lecture de l'historique pour un compte qui n'administre pas l'espace (`filterHistoryEvents`,
`neutralForReader`, l. 2476-2557) (CH-166) ; même règle pour le Journal, `src/backend/modules/backup/audit.ts` (fichier de SEC,
`SEC-2c`), seulement si un essai d'observation le montre rouge (CH-168). Aucun rôle ni aucun droit changé. *(Orchestrateur, moment A, D-268.)*

## Annonce de la coordination — 2026-11-23 (D-268, relance 1 de COORD-FUITES-D268)

Annonce P-6 : la coordination (session COORD-FUITES-D268) a touché `src/backend/modules/backup/audit.ts` (fichier de SEC,
`SEC-2c`) sous deux passages bornés. CH-168 a servi : l'essai d'observation était rouge (le Journal montrait un refus marqué
« refus neutre » à un lecteur de tout le projet) ; une ligne de `AccountJournal.shown` le retire désormais pour un compte qui
n'administre pas l'espace. CH-174 (relance 1, D4 (b)) : le Journal applique la règle des événements de module de l'historique,
par le port `access.historyModuleRule` (une seule implémentation, dans `access/service.ts`), au lieu de sa propre copie.
Aucun rôle ni aucun droit changé. Le repli du port sans règle inscrite sera fermé par la relance 3 (m3). *(Orchestrateur, D-268.)*

## Annonce de la coordination — 2026-11-24 (D-268, relance 3 de COORD-FUITES-D268)

Annonce P-6 : la session COORD-FUITES-D268 (relance 3, m3, passage borné CH-191) a touché `src/backend/modules/backup/audit.ts`
(fichier de SEC, `SEC-2c`) : seulement le repli du port `access.historyModuleRule` (l. 836 et 862 ou voisines), désormais
**fermé** (`CLOSED_HISTORY_MODULE_RULE`, fichier commun `src/core/access/history-module-rule.ts`) : sans règle inscrite, le Journal
ne rend aucun événement soumis à la règle. Aucun rôle ni aucun droit changé. *(Orchestrateur, D-268.)*

2026-11-26 — **Annonce d'ORCH (P-6) : passage borné CH-171 de BAO-8** (seconde moitié du portefeuille, reprise D-271) pour `src/backend/modules/access/service.ts`, **l. 2391 seulement** (sur `77a8e639d`), dans `filterPortfolioOverview` : le champ nouveau `paidOverrunKind` du budget d'une ligne du portefeuille remis à `null` à côté de `alerts: []`, pour un compte qui ne lit pas tous les éléments du projet ; aucune règle ni décision d'accès changée, aucune autre ligne. *(Orchestrateur, moment A, D-271.)*

2026-11-26 — **Annonce d'ORCH (P-6) : passage borné CH-236 de BAO-8** (seconde moitié du portefeuille, reprise D-271, recalée après relecture) : `tests/integration/sec2a-portefeuille-totaux.test.ts` (SEC-2a) peut voir ses attentes alignées sur le champ nouveau `PortfolioBudget.paidOverrunKind`, **seulement** si un rejeu le montre rouge à cause de ce champ (forme d'un `toEqual`) ; la liste des essais touchés est écrite au journal de BAO-8 avant toute modification ; aucune règle d'accès ni aucun autre essai de SEC changé. SEC-2a est inscrit parmi les titulaires de CH-236 au registre. *(Orchestrateur, moment A, D-271.)*

### 2026-11-27 — annonce P-6 de la coordination (D-273, BAO-8, passage CH-237)

Passage borné accordé à BAO-8 (relance des réserves de 4b et du portefeuille) sur `src/backend/modules/access/service.ts` :
**commentaires seuls** l. 2173-2174 et l. 2193 (budget d'un lecteur partiel : « la somme des coûts finaux estimés des lignes lues et le
coût prévu des ressources ») ; aucune ligne de code, aucun droit, aucune règle. *(Orchestrateur, moment A, D-273.)*
