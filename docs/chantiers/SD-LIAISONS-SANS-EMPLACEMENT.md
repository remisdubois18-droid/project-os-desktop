# SD-LIAISONS-SANS-EMPLACEMENT — Documents : une correspondance dont l'emplacement n'est pas dans le fichier n'est ni comptée ni lue (génération, écarts, aperçu, réemploi)

- Chantier inscrit le 2026-12-01 par la coordination (D-274, demande du propriétaire « lance tout ceux qui peut l'être ») ; consigne ci-dessous, relue au moment A ; passage CH-285 au registre. *(Orchestrateur, moment A, D-274.)*

## SD-LIAISONS-SANS-EMPLACEMENT, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*

> **Constat de départ (tête `0f935acbb`, branche `claude/orch-sauvegarde` ; lecture seule)** [Constat vérifié] : rien n'est fait.
> Aucune branche `sd-liaisons*` ; aucun commit sur ce sujet (`git log --all --grep`). La branche en pause `claude/chantier-sd-documents`
> (25/10) touche `generate`, `previewTemplate`, `regenerationSources` et `divergenceReport`, mais aucune ligne qui lit `bindings`.
> La règle existe déjà dans le noyau : `validateBindings` (`src/core/documents/sources.ts` l. 293-296) dit d'une correspondance sans
> emplacement « correspondance sans emplacement dans le modèle (ignorée) » (avertissement). Le service ne tient pas cette promesse :
> il lit la liste brute (`parseJson<Binding[]>(tv.bindings, [])`) pour générer, prévisualiser, vérifier les lectures et comparer.
> L'aide commune existe aussi : `keptBindings` (`src/core/documents/auto-bindings.ts` l. 16-18 : même nom **et** même nature),
> déjà importée par `service.ts` l. 100. Constat du moment C de BAO-14 M5 (mineur 4, demande 2), sondé : sur une copie version 1 de
> `generique.pv_recette`, une correspondance `reserves_campagne` sans emplacement fait dire « Réserves : 1 ligne » à la génération
> restreinte, et `documents.divergences` rend le titre et l'identifiant de la réserve. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : correction étroite, sans règle nouvelle (la règle « ignorée » est déjà écrite dans
  le noyau) ; réemploi d'une aide existante ; aucun contrat, aucun écran ; les essais de droits ne font que rejouer la règle
  d'aujourd'hui (« celui qui génère lit tout ce qu'il reprend »). Branche `claude/sd-liaisons-sans-emplacement`, partie de ``0f935acbb` ou plus récente`
  (branche `claude/orch-sauvegarde`). **UC** : UC-24, UC-25, UC-28 (aucun UC clos). Passage **CH-285 (à numéroter)**. *(Orchestrateur, moment A, D-274.)*
- **Au début** : `node scripts/controle/check-overlaps.mjs --statique --chantier SD-LIAISONS-SANS-EMPLACEMENT` ; relever sur la tête
  chaque ligne citée ci-dessous et écrire au journal celles qui ont bougé. Session en cours à ne pas toucher : EQUIPE-DROITS 1b relance 1
  (CH-277, CH-283 : `access/**`, `core/links.ts`, `core/handlers.ts`, etc.) ; fichiers disjoints. *(Orchestrateur, moment A, D-274.)*

**Choix retenu : ignorer à la lecture, ne pas refuser à l'enregistrement.** Raisons : (1) c'est la règle déjà écrite (« ignorée ») ;
refuser dans `setBindings` serait une règle nouvelle. (2) Un refus ne corrige rien de ce qui est déjà rangé : une version publiée est
figée (`setBindings` refuse `IMMUTABLE`, l. 2007), et les documents déjà générés gardent leurs correspondances. (3) Un refus changerait
le contrat d'un appel rejoué entre postes et l'écran des correspondances (un brouillon garde des liens après un nouveau fichier).
(4) Le filtre est une ligne par lieu, avec l'aide commune. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **`generate`** (`src/backend/modules/documents/service.ts`, méthode l. 3124). L. 3200-3201 : lire d'abord `slots`, puis
   `const allBindings = parseJson<Binding[]>(tv.bindings, []);` et `const bindings = keptBindings(allBindings, slots);`. L. 3227 :
   `validateBindings(allBindings, slots, …)` (l'avertissement « (ignorée) » reste calculé comme aujourd'hui). Toutes les autres lignes
   de la méthode gardent le nom `bindings` et prennent donc la liste filtrée, sans autre changement de texte : modèle rendu (l. 3211),
   lectures vérifiées (l. 3214), lignes rangées et phrases « limitée » (l. 3234-3241), correspondances rangées avec la version
   (`plans[].bindings`, l. 3253), totaux du budget (l. 3281). *(Orchestrateur, moment A, D-274.)*
2. **`regenerationSources`** (l. 2463 ; ligne l. 2479) : `keptBindings(parseJson<Binding[]>(tv.bindings, []), parseJson<TemplateSlot[]>(tv.slots, []))`.
   Sans cela, la vérification des lectures avant la conservation (l. 3144-3145) refuse encore pour une liste qui n'est pas dans le fichier. *(Orchestrateur, moment A, D-274.)*
3. **`previewTemplate`** (l. 2290) : l. 2305 seulement, `buildRenderModel(keptBindings(bindings, slots), …)`. Le mode « exemple » (l. 2297) et l'appel de `validateBindings` (l. 2307) ne changent pas. `keptBindings` écarte aussi une correspondance de nature différente : seul l'aperçu d'un brouillon peut en porter une (erreur déjà affichée, publication refusée) ; elle n'est plus rendue dans l'aperçu. Le journal l'écrit en limite. *(Orchestrateur, moment A, D-274.)*
4. **`reusePlan`** (l. 4827 ; ligne l. 4854) : `keptBindings(parseJson<Binding[]>(tv.bindings, []), parseJson<TemplateSlot[]>(tv.slots, []))`.
   Les lectures vérifiées (l. 4856) et `planSlots` (l. 4908) prennent la liste filtrée. `sourceBindings` (l. 4905) ne change pas. *(Orchestrateur, moment A, D-274.)*
5. **`divergenceReport`** (l. 4920 ; ligne l. 4956) : les correspondances rangées de la version de base (`base.bindings`) sont filtrées
   par les emplacements de **sa** version de modèle : lecture `SELECT slots FROM document_template_versions WHERE id = ?` sur
   `base.template_version_id`. Si la ligne est introuvable (ou `template_version_id` est `null`), la liste rangée reste telle quelle
   (comportement d'aujourd'hui) et le journal le dit. `compare` et la boucle des valeurs retenues (l. 4966-4976) prennent la liste filtrée.
   Raison : les documents générés avant cette tranche gardent la correspondance orpheline dans `document_versions.bindings`. *(Orchestrateur, moment A, D-274.)*
6. **Rien d'autre.** `setBindings` (l. 2004-2014), `validateBindings`, `keptBindings`, `applyDivergence` (l. 5143 : il cherche la
   correspondance d'un écart déjà calculé par `divergenceReport`, donc filtré) et `report()` (l. 2325 : libellés seulement) ne changent
   pas. Aucune phrase nouvelle, aucun contrat, aucun écran, aucun guide (la personne voit déjà l'avertissement « (ignorée) »). Le commentaire de tête d'`auto-bindings.ts` (« appelée par le service (copie d'un modèle, nouvelle version) et par l'écran ») reçoit **une seule ligne** de mise à jour, accordée dans ce passage (D-274) ; aucune autre ligne du fichier ne change. *(Orchestrateur, moment A, D-274.)*
7. **Mineur 5 du moment C (`campaignRestriction`, `src/core/quality/proces-verbal.ts` l. 30-39) : hors de cette tranche.** Aucune
   ligne de `proces-verbal.ts` n'est touchée. Le journal le rappelle en demande (voir « Questions pour la coordination »). *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) : `src/backend/modules/documents/service.ts` (l. 2305, 2479, 3200-3201, 3227, 4854, 4956 et la lecture
des emplacements de la version de base juste avant ; passage CH-285 (à numéroter), titulaire SD) ; essai nouveau
`tests/integration/sd-liaisons-sans-emplacement.test.ts` ; fiche nouvelle `docs/chantiers/SD-LIAISONS-SANS-EMPLACEMENT.md` (cette
consigne et le journal). Une ligne du commentaire de tête de `src/core/documents/auto-bindings.ts` (passage CH-285). Lus, jamais modifiés : `src/core/documents/sources.ts`,
`src/core/quality/proces-verbal.ts`, `tests/integration/bao14-proces-verbal.test.ts`, `tests/fixtures/bao14/methode.ts`. Jamais
`.github/`, le registre, `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/CONTRACTS.md`. Aucune autre aide de filtre écrite (CH-12 :
`keptBindings` est la seule règle). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (`tests/integration/sd-liaisons-sans-emplacement.test.ts`, API réelle, base temporaire ; montage repris de
`bao14-proces-verbal.test.ts` l. 37-55 et de sa copie version 1 l. 226-237, **avec** la correspondance `reserves_campagne` gardée dans
`PV_BINDINGS` ; aucun délai fixe) *(Orchestrateur, moment A, D-274.)*
- **Hugo** (administrateur) garde une copie version 1 et y relie `reserves_campagne` : `documents.setBindings` l'accepte toujours ;
  `documents.validateBindingsOf` rend l'avertissement « correspondance sans emplacement dans le modèle (ignorée) » ; la publication
  passe. Génération restreinte à CP-1 : `report.lists` vaut `[{ slot: 'verifications', label: 'Exécutions', rows: 2 }]` ; la réserve du
  compte rendu (`restricted`, type `reserve`) a `rows: 0` ; aucune phrase « La liste « Réserves » est limitée » ; `report.missing` n'a
  aucun `slot: 'reserves_campagne'` ; le fichier ne contient pas « Réserve C1 » ; la ligne `document_versions` a une clé rangée
  `reserve` avec `itemIds: []` et des `bindings` sans `reserves_campagne`. Rouge sur la tête (« Réserves : 1 »). *(Orchestrateur, moment A, D-274.)*
- **Hugo, écarts** : `documents.divergences` du document ci-dessus : aucun écart sur `reserves_campagne` ; `JSON.stringify` de la
  réponse ne contient ni l'identifiant de `r1` ni « Réserve C1 ». *(Orchestrateur, moment A, D-274.)*
- **Inès, document ancien** : même copie ; après la génération, `document_versions.bindings` de la version est réécrit par SQL avec la
  liste complète (correspondance orpheline comprise), pour simuler un document généré avant la tranche (comme l'essai « Hugo » de
  BAO-14 simule une copie ancienne ; le journal le dit). Une réserve nouvelle de CP-1 est créée. `documents.divergences` : aucun écart
  sur `reserves_campagne`, ni l'identifiant ni le titre d'une réserve. Rouge sur la tête. **Témoin** : même chose avec
  `template_version_id` mis à `null` : la liste rangée est gardée telle quelle (comportement d'aujourd'hui, écrit). *(Orchestrateur, moment A, D-274.)*
- **Nadia** (même rôle que l'essai « Nadia » de BAO-14 l. 288-295 : lit document, exécution, cas de test, campagne, écrit sur l'espace,
  ne lit pas les réserves) : la copie version 1 **avec** la correspondance orpheline se génère (restriction de CP-1) ; le fichier ne
  contient aucune réserve. Puis elle la **régénère** (`documentId`) : acceptée, aucune réserve. Rouge sur la tête (`generation_unread`).
  **Témoin** : le modèle version 2 reste refusé pour elle, même texte, même `details` (règle d'aujourd'hui inchangée). *(Orchestrateur, moment A, D-274.)*
- **Yanis, reprise** : `documents.reusePlan` vers la copie version 1 orpheline, depuis un document précédent : aucune ligne du plan
  pour `reserves_campagne`. Si l'essai est vert sur la tête, le dire au journal et le prouver par la mutation M4. *(Orchestrateur, moment A, D-274.)*
- **Rose, aperçu** : `documents.previewTemplate` de la version orpheline avec `projectId` : `report.lists` sans `reserves_campagne`.
  Rouge sur la tête. *(Orchestrateur, moment A, D-274.)*
- **Témoin Marc** : modèle version 2 (emplacement présent), CP-1 : « Réserves » à 1 ligne, comme aujourd'hui (l'essai « Marc » de
  `bao14-proces-verbal` reste vert sans être modifié). *(Orchestrateur, moment A, D-274.)*
- **Source (CH-12)** : `service.ts` n'a aucun `slots.some((s) => s.slot === b.slot` ni autre filtre écrit à la main ; `keptBindings`
  n'est déclarée qu'une fois (`auto-bindings.ts`). *(Orchestrateur, moment A, D-274.)*

**Mutations** (une à la fois, fichier remis après chacune, `git diff` vide vérifié ; chacune tuée) *(Orchestrateur, moment A, D-274.)*
- M1 : `generate` rend le modèle avec `allBindings` (Hugo rouge).
- M2 : `divergenceReport` sans filtre (Inès rouge).
- M3 : `regenerationSources` sans filtre (Nadia, régénération, rouge).
- M4 : `reusePlan` sans filtre (Yanis rouge).
- M5 : `plans[].bindings` rangé avec `allBindings` (Hugo, « `bindings` sans `reserves_campagne` », rouge).
- M6 : `previewTemplate` sans filtre (Rose rouge).
- M7 : `validateBindings` de `generate` appelé avec la liste filtrée (si aucun essai ne rougit, le dire au journal : l'avertissement
  n'est pas rendu par le compte rendu, qui ne garde que les erreurs, l. 2333). *(Orchestrateur, moment A, D-274.)*

**Rejeu** (un seul vitest à la fois) *(Orchestrateur, moment A, D-274.)*
- Intégration et unité : `sd-liaisons-sans-emplacement`, `bao14-*`, `bao13-*`, `documents*`, `b2-*`, `b3-*`, `b4-reprise-*`,
  `a2-*`, `acces-regeneration`, `acces-fuites-preparation-divergences`, `doc-modeles-deux-postes`, `uc08-*` ; `unit-web` : `b2-*`,
  `bao14-*`.
- `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps`.
- e2e : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/documents.spec.ts
  tests/e2e/bao14-recette.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts`. *(Orchestrateur, moment A, D-274.)*

**Journal** : UC, fichiers, lignes relevées qui ont bougé, rouge puis vert (chiffres), mutations, rejeu, limites (dont le témoin
« version de modèle introuvable »). Demandes : mineur 5 (à BAO-14, plus tard). Pas « terminé » avant
l'intégration vérifiée sur l'assemblage. *(Orchestrateur, moment A, D-274.)*

### Passages à inscrire (inscrits au registre par la coordination)

- **CH-285 (à numéroter)** (titulaire SD, zone `src/backend/modules/documents/**`) — SD-LIAISONS-SANS-EMPLACEMENT :
  `src/backend/modules/documents/service.ts` l. 2305 (`previewTemplate`), l. 2479 (`regenerationSources`), l. 3200-3201 et 3227
  (`generate`), l. 4854 (`reusePlan`), l. 4956 et une lecture des emplacements juste avant (`divergenceReport`) ; aucune autre ligne ; `src/core/documents/auto-bindings.ts` : une ligne du commentaire de tête (accordée) ; `FICHIER_ATTRIBUE_AILLEURS`. Ordre avec la file de `service.ts` (zone SD) : la branche en pause `claude/chantier-sd-documents`
  (`sd-FUITE-PC`) touche ces méthodes mais aucune ligne qui lit `bindings` : partage à accepter comme aux passages D-231 à D-235 ;
  annonce P-6 dans `docs/conception/propositions-2026-10-17/sync-documents.md`.
- Annonce P-6 à BAO-14 (le constat vient de sa fiche) : aucun fichier de BAO-14 modifié ; la demande 2 du moment C de M5 se ferme à
  l'intégration.
- Essai nouveau et fiche nouvelle : fichiers du chantier, aucun passage. `sources.ts`, `proces-verbal.ts`,
  `bao14-proces-verbal.test.ts` : lus seulement.
- Aucun chevauchement avec EQUIPE-DROITS 1b relance 1 (CH-277, CH-283) : fichiers disjoints. Lancement possible en parallèle.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

- Passage : **CH-285**, titulaire SD.
1. Ignorer à la lecture (`keptBindings`) ; `setBindings` inchangé.
2. Accepté : Nadia génère la copie version 1 sans liste des réserves ; la règle « jamais une réserve dans un document pour qui ne la lit pas » tient. Signalé au propriétaire avec la décision « refus de Nadia » (demande 3 du moment C).
3. Version de modèle introuvable (écarts) : garder le comportement d'aujourd'hui (liste rangée telle quelle) ; limite écrite au journal.
4. Mineur 5 (`campaignRestriction`) : hors tranche ; demande à BAO-14 pour plus tard (essai du comportement d'aujourd'hui d'abord, puis décision de la coordination).
5. La ligne du commentaire de tête de `src/core/documents/auto-bindings.ts` est accordée dans CH-285.

## Demandes au coordinateur

- **D1 (mineur 5 du moment C de BAO-14 M5, pour plus tard)** : `campaignRestriction` (`src/core/quality/proces-verbal.ts` l. 30-39) n'est pas touchée par cette tranche (décision 4). À confier à BAO-14 : essai du comportement d'aujourd'hui d'abord, puis décision de la coordination. *(Session SD-LIAISONS-SANS-EMPLACEMENT, 2026-12-01.)*
- **D2 (information)** : la demande 2 du moment C de M5 (BAO-14) se ferme à l'intégration de cette branche, pas avant. *(Session SD-LIAISONS-SANS-EMPLACEMENT, 2026-12-01.)*

## Journal

### 2026-12-01 — session SD-LIAISONS-SANS-EMPLACEMENT (branche `claude/sd-liaisons-sans-emplacement`, partie de `f37827384`)

- **UC** : UC-24, UC-25, UC-28 (aucun UC clos).
- **Contrôle de départ** : `node scripts/controle/check-overlaps.mjs --statique --chantier SD-LIAISONS-SANS-EMPLACEMENT` → « aucun chevauchement trouvé » (note : la fiche n'a pas de section « Fichiers attribués » ; la liste est dans « Fichiers » ci-dessus). Lignes citées relevées sur la tête : **aucune n'a bougé** (2290, 2297, 2305, 2307, 2463, 2479, 3124, 3144-3145, 3200-3201, 3211, 3214, 3227, 3253, 3281, 4827, 4854, 4856, 4905, 4908, 4920, 4956).
- **Fichiers modifiés** : `src/backend/modules/documents/service.ts` (l. 2305 `previewTemplate` ; l. 2479 `regenerationSources` ; l. 3200-3202 `generate` : `slots` puis `allBindings` puis `bindings = keptBindings(allBindings, slots)` — une ligne de plus qu'avant ; l. 3228 `validateBindings(allBindings, …)` ; l. 4855 `reusePlan` ; l. 4957-4958 `divergenceReport` : lecture `SELECT slots FROM document_template_versions WHERE id = ?` puis filtre, ou liste rangée telle quelle si `template_version_id` est nul ou la ligne introuvable) ; `src/core/documents/auto-bindings.ts` (une ligne du commentaire de tête) ; essai nouveau `tests/integration/sd-liaisons-sans-emplacement.test.ts` ; cette fiche. Aucune autre ligne ; aucun contrat, écran, guide, phrase nouvelle.
- **Rouge sur la tête** (service remis à `HEAD` le temps d'un passage) : 6 échecs sur 10 (Hugo génération : « Réserves : 1 » ; Hugo écarts : 3 écarts sur `reserves_campagne` ; Inès : écarts sur la liste orpheline ; Nadia : `generation_unread` ; Yanis sous le rôle de Nadia : `generation_unread` ; Rose : `report.lists` à 2 listes). Verts sur la tête, attendus : témoin Marc, témoin Inès (`template_version_id` nul), Yanis administrateur, source CH-12.
- **Vert après** : 10/10.
- **Écarts à la consigne, dits** :
  - *Yanis* : vert sur la tête, comme prévu. Raison relevée : `planSlots` (`src/core/documents/reuse.ts`) ne lit que les valeurs simples du modèle cible ; une liste cible ne donne jamais de ligne. La liste filtrée n'agit que sur la vérification des lectures (l. 4857). Pour prouver M4, un second essai Yanis sous **le rôle de Nadia** (règle d'aujourd'hui rejouée, aucune règle nouvelle) : plan depuis la version précédente du même document (`documentId` donné, car `documents.reusePlan` sans `documentId` vise le projet, que ce rôle ne lit pas) vers la copie orpheline → rendu, aucune ligne orpheline ; vers la version 2 → `FORBIDDEN` (témoin).
  - *Inès* : génération **sans restriction**. Avec la restriction de CP-1, la clé rangée `reserve` vaut `itemIds: []` après la tranche, ce qui vide la liste à lui seul : M2 n'aurait alors rien tué. La réécriture de `document_versions` (bindings, puis `template_version_id` pour le témoin) passe par la levée et la remise à l'identique du déclencheur `document_versions_no_update` dans l'essai (comme `f3-gardes-usage` pour la suppression) : simulation d'un document ancien, jamais un chemin du produit.
- **Mutations** (une à la fois, fichier remis par copie, `cmp` vérifié après chacune) : M1 (rendu avec `allBindings`) → Hugo rouge ; M2 (écarts sans filtre) → Inès rouge ; M3 (`regenerationSources` sans filtre) → Nadia (régénération) rouge ; M4 (`reusePlan` sans filtre) → d'abord **survivante** (voir Yanis ci-dessus), tuée par l'essai Yanis sous le rôle de Nadia ; M5 (`plans[].bindings` = `allBindings`) → Hugo rouge ; M6 (aperçu sans filtre) → Rose rouge ; M7 (`validateBindings` avec la liste filtrée) → **aucun essai rouge**, attendu : l'avertissement « (ignorée) » n'est pas rendu par le compte rendu de génération, qui ne garde que les erreurs (l. 2333) ; il reste rendu par `documents.validateBindings`, vérifié dans le montage.
- **Rejeu** (un vitest à la fois) : `sd-liaisons-sans-emplacement`, `bao14-*`, `bao13-*`, `documents*`, `b2-*`, `b3-*`, `b4-reprise-*`, `a2-*`, `acces-regeneration`, `acces-fuites-preparation-divergences`, `doc-modeles-deux-postes`, `uc08-*` (intégration et unité), `unit-web` `b2-*` et `bao14-*` : **79 fichiers, 958 essais verts**. `npm run typecheck` : sans erreur. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement trouvé.
- **e2e** : `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/documents.spec.ts tests/e2e/bao14-recette.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts` : **8 passés**.
- **Limites** :
  - Écarts : si la version de modèle de la version de base est introuvable (`template_version_id` nul ou ligne absente), la liste rangée reste telle quelle (décision 3) ; une correspondance orpheline rangée avant la tranche y donne encore des écarts (témoin Inès, écrit).
  - Aperçu d'un brouillon : `keptBindings` écarte aussi une correspondance de **nature** différente de son emplacement ; elle n'est plus rendue dans l'aperçu (l'erreur reste affichée par la validation, la publication reste refusée).
  - Nadia génère la copie orpheline sans liste des réserves (décision 2).
  - Pas « terminé » : intégration sur l'assemblage non faite par cette session.

- 2026-12-01 — **Moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme », aucun bloquant ; `keptBindings` seule règle (CH-12). Intégrée dans `integ-d274c`. D1 (`campaignRestriction`) : rien ici, demande à BAO-14 (essai d'abord) ; D2 : la demande 2 de BAO-14 M5 sera close après la vérification complète. *(Orchestrateur, intégration, D-274.)*
