# BAO-2 — Sous-tâches et découpage du projet (WBS)

- **Préalables** : aucun chantier. Passages **accordés : CH-137, moment A de D-259** (contrat des éléments :
  `entities.ts` interface `Item`, `api/core.ts`, `core/items.ts`, `core/migrations.ts` migration `core.0019_item_parent`,
  `core/handlers.ts`, `catalog.ts` bloc après l. 263, `extensions/permissions.ts`, `history-text.ts`, `ProjectPage.tsx`,
  `ItemEditor.tsx` aux emplacements de cette fiche ; `recovery-fields.ts`, zone SD ; étape 4 : `imports/service.ts`, zone
  SEC, `api/imports.ts`, `plan.ts`, `ImportWizard.tsx`). BAO-2 est **titulaire du contrat de l'objet `Item`** pendant la
  vague ; GANTT-LIENS tient celui de `Link` (CH-128). Les deux chantiers écrivent dans `entities.ts` et `api/core.ts`, à des **emplacements distincts** (écrits
  plus bas) : ils peuvent partir en même temps.
- **Branche** : `claude/bao-2-sous-taches`
- **UC** : UC-16 (une vue de plus sur les mêmes éléments : l'arbre ; même identifiant dans toutes les vues) ; UC-18 (cumul
  de la charge, en lecture) ; UC-06 (import d'un planning déjà commencé : la hiérarchie de MS Project est gardée) ; UC-42
  (migration additive, sans réécrire le modèle). Confirmé d'après `docs/USE_CASES.md` (l. 14, 34, 36, 75).
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étapes 1 à 4 (contrat et noyau, arbre et cumuls, écrans, import MS Project) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche
- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen** (confirmé par la coordination, moment A de D-259). Raison :
  le cœur du travail est un contrat additif, un calcul pur du noyau, un écran et l'import, comme GANTT-LIENS. Les droits ne
  changent pas de forme (une méthode de plus dans le groupe « Objets »). Le seul point de droits délicat (masquer
  `parentId` quand le parent n'est pas lisible en équipe) est une demande à la coordination, rangée avec le partage en
  équipe (voir « Demandes »).
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Sous-tâches (WBS) » parmi les
  outils primordiaux à lancer maintenant. Mission tirée de la ligne BAO-2 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` l. 31, « gros », ★★★ : « un élément n'a aucun parent
  (`src/core/contracts/entities.ts:372-403`) ; l'import aplatit (`src/core/imports/mspdi.ts:191-233`) ») :
  1. **Parent et niveaux.** Un élément peut avoir un parent dans le même projet. Les niveaux se suivent sans cycle et avec
     une profondeur bornée.
  2. **Cumuls calculés dans le noyau** : charge, dates, avancement. Ils sont calculés, jamais écrits dans les champs.
  3. **Vue en arbre accessible au clavier**, en français, au thème clair et sombre, lisible au lecteur d'écran.
  4. **Import MS Project qui garde la hiérarchie** (XML de projet, MPX, `.mpp` par le lecteur facultatif).

  La mission est **grosse** (relevé : 1,5 à 3 semaines). Elle est découpée en **quatre étapes livrables seules**, dans
  l'ordre (voir « Précisions »). Une session livre au moins l'étape 1 ; l'orchestrateur relance pour la suite.
  Hors mission : le Gantt en arbre et les cartes d'idées reliées (SCHEMAS) ; ils sont écrits en demandes.

## Résultats attendus

Chaque résultat a son essai. Tous les essais sont écrits **rouges d'abord** (sortie gardée au journal).

**Étape 1 — contrat et noyau (écritures)**

- **Contrat additif, lu comme avant.** Un élément sans parent est rendu **exactement** comme aujourd'hui : aucune clé
  `parentId` dans l'objet de `items.get` et `items.list`. Un élément créé avant la migration n'a pas de parent. Essai :
  `tests/integration/bao2-contrat.test.ts` (base migrée jusqu'à `core.0017`, puis migrée ; comparaison clé par clé).
- **`items.create` accepte `parentId`, `items.setParent` change le parent.** Refus en `VALIDATION`, phrase en français,
  rien écrit : parent d'un autre projet ; parent supprimé ; parent introuvable ; élément parent de lui-même ; **cycle**
  (le parent choisi est un descendant) ; **profondeur** au-delà de la borne ; projet non modifiable (`assertWritable`) ;
  copie partielle ; compte sans le droit. `items.setParent` avec `parentId: null` remet l'élément à la racine. Même parent :
  rien d'écrit, rien inscrit. `items.setParent` ne change ni `rev`, ni `updated_at`, ni `updated_by` (comme `reorder`) :
  une fiche ouverte ailleurs s'enregistre encore. Supprimer, déplacer, restaurer ne crée ni cycle ni 11ᵉ niveau. Compte
  partiel : `items.setParent` refusé (règle 8 de `partial-write.ts`) ; `items.create` avec `parentId` reste permis dans sa
  réunion (`MEETING_WRITES`) : limite écrite, couverte par un essai. Essai : `tests/integration/bao2-parent.test.ts`.
- **Historique.** Le changement est inscrit (`action: 'updated'`, changement `parentId` avant et après) ; l'historique du
  projet l'écrit en clair avec les références (« Parent : A-3 → A-7 », « (aucun) »), jamais un identifiant. Limite écrite :
  le Journal (`JournalPage.tsx` l. 378, `audit.ts` l. 702) affiche « parentId : <identifiant> → <identifiant> » (demande à
  la coordination si un libellé est voulu). Essais : `tests/integration/bao2-parent.test.ts` et
  `tests/unit-web/bao2-historique.test.ts`.
- **Réplication, fichier du projet, export.** Deux postes : un parent posé puis changé sur l'un se lit pareil sur l'autre ;
  deux déplacements croisés (A sous B sur un poste, B sous A sur l'autre) ne laissent **jamais** de cycle après rejeu (le
  second est refusé au rejeu et suit le chemin habituel des écritures non retenues). Fichier du projet (`.posprojet`)
  déposé puis relu : le parent est gardé. Fichier fait avant `core.0019` : refusé (`schema_differs`, côté `here-newer`,
  `projectfile/verify.ts` l. 106, comme `t7-listes-versions.test.ts` l. 66), rien écrit ; fichier d'un poste plus récent
  refusé sur un poste ancien (`file-newer`). Export JSON (anonymisé ou non) : `parentId` présent seulement quand il existe. Essais : `tests/integration/bao2-replication.test.ts`,
  `tests/integration/bao2-fichier-export.test.ts`.
- **Extensions.** Une extension qui appelle `items.setParent` est refusée (même message que `items.update`). Essai dans
  `tests/integration/bao2-parent.test.ts`.

**Étape 2 — arbre et cumuls (noyau, pur)**

- **Arbre.** Une aide pure construit l'arbre d'une liste d'éléments : enfants rangés par `rank` (règle unique de
  `core/domain/rank.ts`), numéro hiérarchique lisible (« 1.2.3 »), niveau. Elle **résiste à des données fausses** (cycle
  reçu, parent absent, parent supprimé, parent hors de la liste) : l'élément remonte à la racine avec un motif, sans boucle
  infinie. Essais : `tests/unit/bao2-arbre.test.ts`, valeurs écrites à la main.
- **Cumuls.** Une aide pure calcule pour chaque parent : charge cumulée, dates cumulées (début au plus tôt, fin au plus
  tard), avancement. Règles : celles des propositions appliquées (questions 1 à 3). Les éléments annulés sont hors des
  cumuls ; les supprimés aussi. Sans configuration de charge dans la méthode, pas de cumul de charge, et une phrase le dit.
  Essais : `tests/unit/bao2-cumuls.test.ts`, valeurs écrites à la main (chaîne de trois niveaux, frère annulé, feuille
  sans date, feuille sans charge, parent avec une valeur propre, unité de la charge).
- **Au moins trois mutations tuées** sur chaque aide (règle commune), écrites au journal.

**Étape 3 — écrans**

- **Bascule « Liste | Arbre »** dans chaque vue Liste. La liste reste la vue par défaut et ne change pas. L'arbre montre
  les mêmes colonnes que la liste (`viewColumnKeys`, `viewColumn`), plus le numéro hiérarchique et les cumuls. Filtre de la
  vue : un élément filtré garde ses ancêtres visibles, marqués « hors filtre ».
- **Clavier et lecteur d'écran** (motif `treegrid` de WAI-ARIA) : ↑ ↓ pour changer de ligne, → déplie, ← replie,
  Entrée ouvre la fiche ; Alt + Maj + → « abaisser » (devient sous-élément de la ligne au-dessus), Alt + Maj + ← « remonter »
  (même raccourci que MS Project ; Alt + Maj + flèches est pris dans le Gantt, « allonger », `gantt-messages.ts` l. 15-16,
  et dans le Kanban, colonnes, `use-column-drag.ts` l. 23 : sans collision dans l'arbre ; le Gantt en arbre, demande 6,
  devra choisir). Attributs `aria-level`, `aria-expanded`, `aria-setsize`,
  `aria-posinset`. Chaque changement est annoncé (`aria-live`) avec un bouton « Annuler » atteignable au clavier.
- **Fiche d'un élément** : une section « Découpage » : parent (choix parmi les éléments du projet, ou « aucun »), liste des
  sous-éléments, bouton « Ajouter un sous-élément ». Le bouton crée dans `projects/wbs/` (titre seul, `items.create` avec
  `parentId`), puis ouvre la fiche ; `ItemEditor.tsx` l. 193 reste inchangée. La confirmation de suppression d'un parent dit combien de
  sous-éléments remontent à la racine (proposition de la question 4).
- **Droits sans trace** : la bascule, les gestes et la section ne s'affichent que si le compte a le droit
  (`permissionFor`), sans appel « pour voir » (règle de D-257).
- Essais : `tests/unit-web/bao2-*.test.tsx` (rendu, attributs, clavier) et e2e `tests/e2e/bao2-arbre.spec.ts` sur le
  produit construit (créer un sous-élément, abaisser au clavier, annuler, cumuls affichés, thème sombre, liste inchangée).
- **Guide** : section « Sous-éléments et découpage du projet » au chapitre 4 (gestes, raccourcis, cumuls et leurs règles,
  limites).

**Étape 4 — import MS Project qui garde la hiérarchie**

- Une case « Garder la hiérarchie » dans l'assistant d'import, **cochée par défaut pour un XML de projet, un MPX ou un
  `.mpp`**, absente pour les autres formats. Cochée : chaque tâche reçoit pour parent la tâche du niveau au-dessus (colonne
  « Niveau hiérarchique ») ; l'aperçu le montre (« sous la ligne N ») avant toute écriture. Décochée, ou réglage absent :
  l'import aplatit **comme aujourd'hui** (un lot ancien rejoué donne le même résultat).
- Cas : tâche dont le parent est une ligne non importée (erreur, ignorée) → rattachée à l'ancêtre importé le plus proche,
  avec un avertissement ; niveau au-delà de la borne → rattachée au niveau le plus bas permis, avec un avertissement ;
  parent rapproché d'un élément existant (mise à jour) → l'élément existant devient le parent ; un élément existant mis à
  jour **garde son parent** (limite écrite).
- Le lot rejoué sur un autre poste donne le même arbre ; « Annuler le lot » retire aussi les sous-éléments créés.
- Essais : `tests/unit/bao2-import-hierarchie.test.ts` (aide pure), `tests/integration/bao2-import.test.ts` (XML de projet
  et MPX réels de `tests/fixtures/bao2/`, aperçu, exécution, rejeu, annulation) ; `.mpp` par l'essai existant du lecteur
  facultatif seulement s'il est préparé sur le poste (sinon : limite écrite). Guide : chapitre 10, une phrase dans
  « Importer un planning Microsoft Project » et dans le tableau des formats.

**Toutes étapes** : `npm run typecheck`, `npm run lint:boundaries`, essais touchés verts ;
`node scripts/controle/check-overlaps.mjs --statique --chantier BAO-2` rend « aucun chevauchement trouvé » au début et à
la fin (BAO-2 est inscrit au registre ; au 2026-11-19 le script rend ce verdict, avec trois alertes `UC_PARTAGE` à examiner).

## Fichiers attribués (seuls modifiables)

- `src/core/domain/wbs-tree.ts` (nouveau : arbre, niveaux, numéro hiérarchique, contrôle de cycle et de profondeur, borne
  `WBS_MAX_DEPTH`)
- `src/core/domain/wbs-rollup.ts` (nouveau : cumuls de charge, de dates et d'avancement)
- `src/core/imports/hierarchy.ts` (nouveau : parent de chaque ligne d'un planning, d'après le niveau)
- `src/renderer/features/projects/wbs/**` (nouveau : vue en arbre, bascule, section « Découpage », messages, CSS, annulation)
- `tests/unit/bao2-*.test.ts`
- `tests/unit-web/bao2-*.test.ts`
- `tests/unit-web/bao2-*.test.tsx`
- `tests/integration/bao2-*.test.ts`
- `tests/e2e/bao2-*.spec.ts`
- `tests/fixtures/bao2/**`
- `docs/chantiers/BAO-2-SOUS-TACHES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/04-projets-vues.md` : une section nouvelle « ## Sous-éléments et découpage du projet », placée **juste
  avant** « ## Les vues » (l. 55). Rien d'autre. GANTT-LIENS écrit dans « ### Le Gantt » (l. 961 et suivantes) : aucun
  recouvrement.
- `docs/guide/10-import.md` : dans « ## Importer un planning Microsoft Project `.mpp` » (l. 79-98), une puce nouvelle sur la
  hiérarchie ; et une phrase ajoutée sous le tableau des formats (l. 16). Aucune phrase existante modifiée.
- `docs/DEPENDENCIES.md` : rien à ajouter (arbre maison, aucune dépendance nouvelle ; voir « Précisions »). Si la session
  croit avoir besoin d'une bibliothèque, elle s'arrête et écrit une demande.

## Passages bornés

Tous les passages ci-dessous sont **accordés (CH-137, moment A de D-259)**. Ceux du contrat des éléments (`entities.ts`,
`api/core.ts`, `migrations.ts`, `items.ts`, `handlers.ts`, `catalog.ts`, `permissions.ts` des extensions) se font tels
qu'écrits dans « Contrat des éléments : ce qui change », et rien d'autre.

- `src/core/contracts/entities.ts` (zone COORD, contrat) : dans `interface Item` (l. 372-403), **un champ facultatif**
  `parentId?: Id;` avec son commentaire, placé **après `methodElement?`** (l. 400) et avant `copy?` (l. 401-402). Rien
  d'autre. **Emplacement distinct de GANTT-LIENS**, qui écrit dans `interface Link` (l. 660-674) et juste au-dessus
  (constante `DEPENDENCY_TYPES`, vers l. 650-659). Aucune constante de BAO-2 dans ce fichier : la borne de profondeur vit
  dans `wbs-tree.ts`.
- `src/core/contracts/api/core.ts` (zone COORD, contrat) : dans `items.create` (l. 474-483), une clé facultative
  `parentId: idSchema.optional()` après `methodElement` ; après `items.reorder` (l. 504), le schéma nouveau de
  `items.setParent` ; après `'items.reorder': Item;` (l. 653), `'items.setParent': Item;`. Rien d'autre. **Distinct de
  GANTT-LIENS** (l. 516-517 et après l. 659).
- `src/backend/modules/core/migrations.ts` (zone COORD) : **une migration nouvelle**, ajoutée à la fin du tableau (avant
  `];`, l. 507). Nom proposé : `core.0019_item_parent` (GANTT-LIENS prend `core.0018_link_timing`). Si l'ordre
  d'intégration change, l'orchestrateur fixe le numéro ; la session ne renumérote rien elle-même. Aucune migration
  existante modifiée.
- `src/backend/modules/core/items.ts` (zone COORD) : `ItemRow` (l. 24-45 : `parent_id?: string | null`) ; `toItem`
  (l. 47-77 : `...(r.parent_id ? { parentId: r.parent_id } : {})`, après `methodElement`) ; `create` (l. 206-288 : paramètre
  `parentId`, contrôles, colonne dans l'`INSERT` l. 253-273, `parentId` dans `data` de l'événement seulement s'il existe) ;
  une méthode `setParent` nouvelle de la classe, **après `reorder`** (l. 429-447), sans `rev` (même modèle que
  `reorder`). `update`, `transition`, `reorder`, `delete`, `restore` et `itemFromCopy` ne changent pas.
- `src/backend/modules/core/handlers.ts` (zone COORD) : après `'items.reorder'` (l. 288), une entrée
  `'items.setParent': (p) => write(() => s().items.setParent(p)),`. Rien d'autre.
- `src/core/access/catalog.ts` (zone COORD) : après `items.reorder` (l. 263), dans un bloc commenté « BAO-2 (D-259) », une
  ligne `'items.setParent': w('Changer le parent d’un objet', 'items', item()),`. Groupe `items` existant ; **aucun groupe
  nouveau**. Distinct du bloc GANTT-LIENS (après l. 268).
- `src/core/extensions/permissions.ts` (zone COORD) : `'items.setParent'` ajouté à `REFUSED_WRITE_CAPABILITIES`
  (l. 118-133), juste après `'items.restore'` (l. 123). GANTT-LIENS ajoute `links.update` après `links.delete` (l. 129) :
  lignes voisines, l'orchestrateur fusionne.
- `src/backend/modules/sync/recovery-fields.ts` (zone **SD**, active) : après `'items.reorder': none(),` (l. 118), une ligne
  `'items.setParent': none(),` (un choix de parent n'est pas un texte saisi : rien à verser au dossier de récupération).
  Ajout seul. SD est prévenue par la coordination. GANTT-LIENS touche les l. 121-122 : distinct.
- `src/renderer/features/projects/history-text.ts` (zone COORD) : dans `describeItemEvent` (l. 164), branche `'updated'`
  (l. 184-185) : le changement `parentId` est écrit « Parent : A-3 → A-7 » avec les références portées par `data`
  (jamais l'identifiant). Les autres phrases ne changent pas. Distinct de GANTT-LIENS (`linkEventDetail` l. 126-162 et
  branche `link` de `describeProjectEvent`).
- `src/renderer/features/projects/ProjectPage.tsx` (zone COORD) : seulement la branche `case 'list'` de `renderView`
  (l. 54-55), qui rend le composant de bascule de `projects/wbs/` ; celui-ci rend `ListView` **telle quelle** quand
  « Liste » est choisi. Seule autre ligne permise : l'import correspondant (l. 37). Même modèle que BAO-3 pour
  `case 'timeline'`.
- `src/renderer/features/projects/ItemEditor.tsx` (zone COORD) : une ligne après `<CardReuse … />` (l. 493) qui rend la
  section « Découpage » de `projects/wbs/`, et son import, placé juste après l'import de `CardReuse` (BAO-18 écrit après
  `<CardAutomations … />`, l. 494, et après l'import de `CardAutomations` : distinct) ; dans `remove` (l. 285-301), le nombre de sous-éléments ajouté à
  l'avertissement de la confirmation (même forme que les dépendances entrantes, l. 287-291). Rien d'autre.
- **Étape 4 seulement** (CH-137 ; `src/backend/modules/imports/service.ts` est en **zone SEC**, registre l. 91 ; contrat
  `api/imports.ts` à la coordination ; `plan.ts` et `ImportWizard.tsx` de H, clos) :
  - `src/core/contracts/api/imports.ts` : dans `importSettingsSchema` (l. 46 et suivantes), une clé facultative
    `keepHierarchy: z.boolean().optional()` ; dans le `write` de `applyRowSchema` (l. 132-146), une clé facultative
    `parentIndex: z.number().int().min(0).max(IMPORT_MAX_ROWS).optional()` ; dans `ImportRowPreview` (l. 312-345), un
    champ facultatif `parentLine?: number`. Rien d'autre.
  - `src/core/imports/plan.ts` : dans `buildPlan` (l. 110), l'appel de `hierarchy.ts` quand `keepHierarchy` est vrai, et
    le report de `parentLine` dans chaque ligne ; un champ facultatif `parentIndex` dans `PlannedRow` (l. 41-58).
  - `src/backend/modules/imports/service.ts` : `writeOf` (l. 868-881 : `parentIndex` recopié) ; `applyWrite` (l. 893-940 :
    un paramètre de plus, l'identifiant du parent résolu, passé à `items.create`) ; les deux boucles qui appellent
    `applyRow` / `applyWrite` (l. 813-825 et l. 1197-1214) : une table « index de ligne → élément écrit » pour résoudre
    `parentIndex`. Rien d'autre (la minimisation `journalParamsOf` garde `write` tel quel : à vérifier par essai).
  - `src/renderer/features/imports/ImportWizard.tsx` : la case « Garder la hiérarchie » et la mention « sous la ligne N »
    dans l'aperçu. Rien d'autre.

## Règles de la session (communes aux chantiers de D-259)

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

## Précisions du moment A pour BAO-2

**Ordre et livraison.** Livre et pousse les étapes dans l'ordre 1, 2, 3, 4. Une étape est close par ses essais (et son
e2e pour l'étape 3) ; écris au journal l'étape atteinte. L'étape 2 ne dépend que du contrat (elle peut se faire sur des
éléments fabriqués dans l'essai). Si le temps manque, les étapes 1 et 2 livrées valent mieux que quatre étapes à moitié.

**État réel (relevé du 2026-11-19 sur `claude/scr-integration`, tête `4963815d`)**

- `Item` n'a pas de parent (`src/core/contracts/entities.ts` l. 372-403). La table `items` est créée par `core.0001_init`
  (`src/backend/modules/core/migrations.ts` l. 81) ; dernières colonnes ajoutées : `rank` (`core.0012_item_rank`, l. 377-395)
  et `method_element` (`core.0016_item_method_element`, l. 471-477). Dernière migration : `core.0017_migration_resolutions`
  (l. 479-506).
- Aucune branche ne pose déjà un parent : `git log --all -S parent_id`, `-S parentId` (sur `src/core/contracts`,
  `src/backend/modules/core`) et `-S items.setParent` ne rendent rien (2026-11-19). Seul `src/core/formats/mspdi-writer.ts`
  écrit des niveaux hiérarchiques (export vers MS Project, hors mission).
- Import : `mspdi.ts` lit déjà `OutlineLevel`, `OutlineNumber`, `WBS`, `Summary` (l. 143-161) et les met en colonnes
  « Niveau hiérarchique », « Numéro hiérarchique », « WBS », « Récapitulative » (l. 172-188, 191-233) ; `mpx.ts` aussi
  (l. 23-24) ; `mpp.ts` passe par la même table (`mppTaskTable`, l. 91-106). La tâche UID 0 (résumé du projet) est
  déjà écartée (`mspdi.ts` l. 143). Mais chaque ligne devient un élément **à plat** (`imports/service.ts` l. 906-920).

**Contrat des éléments : ce qui change (accordé : CH-137, moment A de D-259)**

- **Table** : migration nouvelle `core.0019_item_parent` :
  `ALTER TABLE items ADD COLUMN parent_id TEXT; CREATE INDEX items_parent ON items (project_id, parent_id);`. Colonne
  **nulle** pour tous les éléments existants. **Aucune clé étrangère** (comme `links.to_id` depuis `core.0010`, l. 290-310) :
  les copies, le rejeu et le fichier du projet n'ont pas d'ordre d'insertion imposé. Aucune ligne réécrite. Migration
  autonome (aucun import), à sens unique (D-139), description sur le modèle de `core.0016`.
- **`Item`** : `parentId?: Id` — **absent quand l'élément n'a pas de parent**. Chaque `Item` rendu aujourd'hui reste
  identique, clé pour clé : les essais qui comparent des éléments ne bougent pas.
- **`items.create`** : `parentId` facultatif. Contrôles (avant `authorizeServiceWrite`, comme `methodElement`) : parent
  existant, même projet, non supprimé, profondeur. L'écran ne l'envoie que s'il est choisi.
- **`items.setParent`** (méthode nouvelle) : `{ id, parentId: Id | null }`, **sans `rev`, comme `items.reorder`**.
  Pourquoi une méthode plutôt qu'une clé de `items.update` : un droit lisible à part (« Changer le parent d'un objet »),
  une seule écriture et un seul événement, et un `items.update` d'aujourd'hui reste rejouable par un poste ancien. Gardes,
  dans l'ordre de `reorder` : élément introuvable ou supprimé, `assertWritable`, contrôles du parent, puis
  `authorizeServiceWrite('update', 'items.setParent', { projectId, typeKey, objectId })`. Écriture : `parent_id` seul ; ni
  `rev`, ni `updated_at`, ni `updated_by` (un rangement, comme le rang : une fiche ouverte ailleurs, la section
  « Découpage » de la fiche ouverte et l'annulation d'un lot d'import ne sont pas bloquées) ; le cycle est refait au
  rejeu. Historique :
  `action: 'updated'`, `changes: [{ field: 'parentId', before, after }]` (identifiants, `null` pour la racine),
  `data: { ref, parentRefs: { before, after } }` (références seulement : ni titre ni nom, rien à anonymiser).
- **Cycle et profondeur** : une seule règle, dans `wbs-tree.ts` (CH-12), employée par le service et par l'écran. Le
  service remonte la chaîne des parents par SQL (`SELECT parent_id FROM items WHERE id = ?`, borne de tours = profondeur
  maximale + 1, sur le modèle de `wouldCycle`, `core/links.ts` l. 109-120) et passe la chaîne à l'aide pure. Refus :
  « Boucle : A-7 est déjà un sous-élément de A-3. » ; « Trop de niveaux : 10 au plus. » La profondeur compte aussi le
  sous-arbre de l'élément déplacé (déplacer une branche de 4 niveaux sous un niveau 8 est refusé). Remontée et descente
  suivent **toutes les lignes, supprimées comprises**. La descente (`SELECT id FROM items WHERE project_id = ? AND
  parent_id = ?`, bornée) mesure le sous-arbre. Essai : supprimer, déplacer, restaurer ne crée ni cycle ni 11ᵉ niveau.
- **Borne** : `WBS_MAX_DEPTH = 10` niveaux (décision de la coordination, moment A de D-259). Constante exportée de
  `wbs-tree.ts`.
- **Suppression d'un parent** : `items.delete` **ne change pas** (proposition de la question 4). Les sous-éléments gardent
  `parentId` ; l'arbre les montre à la racine avec « parent supprimé » ; restaurer le parent les remet en place sans écrire.
  `setParent` refuse un parent supprimé.
- **Droits** : groupe `items` existant. Les préréglages par groupe (`src/core/access/presets.ts` l. 47) donnent la méthode
  nouvelle sans changement. Limite écrite : un compte qui n'a reçu que la capacité `items.update` (préréglage par
  capacité, `presets.ts` l. 10) n'a pas `items.setParent`. Le service ne contrôle pas la lecture du parent (même règle que
  `links.create`, qui ne contrôle que l'écriture de la source, `core/links.ts` l. 140). En équipe, `parentId` peut désigner
  un élément que le compte ne lit pas : **demande 2** (à la coordination, rangée avec le partage en équipe, reporté par le
  propriétaire à D-259 ; UC08 est sans activité depuis D-152). En attendant, limite écrite au guide ; l'écran traite un
  parent absent de sa liste comme « hors de votre vue » et range l'élément à la racine, sans autre détail. Pour dire
  « parent supprimé », l'écran lit les éléments supprimés par `createDeletedItemsLoader` (`ProjectPage.tsx` l. 44) ; sinon
  les deux cas portent le même libellé. Limite écrite : l'historique (`parentRefs`) et le message de cycle citent la
  référence d'un parent illisible, comme `links.create` (`core/links.ts` l. 136).
- **Compte partiel** (`src/core/access/partial-write.ts`) : `items.setParent` est refusé (règle 8, refus par défaut) ;
  `items.create` avec `parentId` reste permis dans sa réunion (`MEETING_WRITES`) : limite écrite, essai.
- **Équipe aux versions mêlées** (règle R-ANCIEN, D-51) : un poste ancien refuse `items.setParent`, un `items.create` avec
  `parentId` et un `imports.apply` avec `parentIndex` ou `keepHierarchy` (schémas stricts). L'écran n'envoie ces clés que
  si elles servent. Guide : « mettez à jour le point d'abord, puis tous les postes, avant de créer des sous-éléments »,
  avec la limite. **Demande 3** (message « Ce poste doit être mis à jour ») : à la coordination, rangée avec le partage
  en équipe (reporté, D-259).
- **Réplication** : `items` est une table répliquée du noyau (`src/backend/modules/core/index.ts` l. 15-31), qui converge
  par le rejeu des paramètres : rien à déclarer. Le rejeu refait les contrôles (cycle, profondeur) : un déplacement croisé
  est refusé au second rejeu ; essai à deux postes obligatoire. Les copies de tables (`sync/realign.ts`,
  `sync/reduced.ts`) lisent les colonnes réelles : la colonne passe sans changement. Hors de `core/items.ts`, des écritures
  directes de `items` existent (`boards/archive.ts` l. 487, `boards/sort-copy.ts` l. 141, `core/project-migration.ts`
  l. 276 et 506) ; aucune ne touche `parent_id` (vérifié le 2026-11-19).
- **Copies partielles** : le document `item` du protocole 2 (`itemFromCopy`, `core/items.ts` l. 86-105) ne porte pas de
  parent. Dans une copie, l'arbre est **à plat**, avec une phrase (limite écrite). Ne change pas le protocole.
- **Fichier du projet** : `projectfile/select.ts` copie les lignes entières par projet (l. 330-366 ; `linkedToProject`
  l. 97-102) : rien à changer ; essai de relecture. Fichier fait avant `core.0019` : refusé (`schema_differs`, côté
  `here-newer`), rien écrit ; fichier d'un poste plus récent refusé sur un poste ancien (`file-newer`).
- **Export JSON** : `backup/export.ts` l. 530-553 écrit les `Item` rendus par `items.list` : `parentId` y paraît quand il
  existe. **Ne touche pas `export.ts`** (la ligne de description l. 38 reste telle quelle : SAV-ANON-COURRIELS y travaille).
- **Anonymisation** : `backup/anonymize.ts` l. 224-229 ne lit d'un élément que les champs « personne », `createdBy`,
  `updatedBy` et le validateur. `parentId` est un identifiant ; les références de l'événement ne sont pas des noms :
  **rien à ajouter dans `anonymize.ts`** (seul titulaire : SAV-ANON-COURRIELS). Aucune table nouvelle. Essai : l'export
  anonymisé garde `parentId`.

**Arbre et cumuls (étape 2) : réutilise l'existant (règle CH-12)**

- Ordre des frères : `rank` (`Item.rank`, `core/domain/rank.ts`), sans rang après les éléments à rang, puis `ref`
  (`refNumber`, `core/domain/view-table.ts` l. 47). **Piège** : `rank` est l'ordre manuel unique du projet (D1A), partagé
  avec le Kanban. Monter ou descendre un frère dans l'arbre passe par `items.reorder` existant et change aussi l'ordre des
  cartes : dis-le au guide. Aucune clé d'ordre nouvelle.
- Dates d'un élément : `planningSpan` (`core/domain/workday-spans.ts` l. 67-74), la même règle que la frise et le Gantt.
  Ne crée pas une seconde règle.
- Charge : le champ de charge vient de la configuration de la méthode, `resolveFinanceConfig(def).config?.workload?.types`
  (`loadField` par type, `core/finance/config.ts` l. 38-51 ; lu de la même façon par `core/domain/workcal-lent.ts` l. 84).
  Une seule unité (`workload.unit`). Pas de configuration : pas de cumul de charge, phrase « la méthode ne suit pas la
  charge ». BAO-2 ne touche **jamais** `finance/workload.ts` (charge par ressource et par période) : limite écrite (un
  parent qui a sa propre charge et des sous-éléments chargés est compté deux fois dans l'onglet « Charge »). La règle du
  double compte suit la réponse à la question 1, par demande (7), après BAO-5 étape 1 → BAO-4 étape 2 → BAO-5 étape 2.
- Catégorie d'état : `stateCategory` / `findState` (`core/domain/method-model.ts`), comme `computeCockpit`
  (`core/domain/cockpit.ts` l. 101-125 : annulés hors du dénominateur). L'encart « Avancement » du tableau de bord ne
  change pas.
- Les cumuls se calculent **sur le poste**, sur les éléments que l'écran a lus : un sous-élément invisible au compte n'y
  entre pas. L'écran le dit (« cumul des éléments que vous voyez ») quand le projet est lu en partie.
- Aucun cumul n'est écrit dans un champ, ni au serveur : pas de conflit de réplication, rien à migrer.

**Écrans (étape 3)**

- **Arbre maison**, sans bibliothèque (étude BAO-0, `docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.6 l. 167-177 :
  « arbre maison (un tableau avec retrait et bouton « déplier » avec `aria-expanded`) ou TanStack Table si les tris, filtres
  et colonnes de l'arbre se multiplient »). Proposition retenue : arbre maison — aucune licence à revoir, aucun passage
  dans `package.json`. TanStack Table 9.3.1 (MIT, API 9 toute neuve) seulement par une demande, si un besoin mesuré
  apparaît.
- Colonnes, libellés, filtre et tri de la vue : `viewColumnKeys`, `viewColumn`, `viewRows`, `viewCellText`
  (`core/domain/view-table.ts` l. 64-134), comme `ListView.tsx` (l. 33-40). Colonnes de module :
  `useModuleColumnValues` (`views/module-columns`). Filtre partagé : `useViewFilter` (`views/use-shared-filter`). Ne
  réécris aucune de ces aides. **Piège** : un tri de colonne dans l'arbre trie les frères entre eux, jamais à travers les
  niveaux.
- Vue limitée à des types (`view.typeKeys`) : un élément dont le parent est d'un type hors de la vue est rangé à la racine
  avec « parent hors de cette vue » (lien vers la fiche du parent).
- Lecture facultative (cumuls de charge, droits des gestes) : **toujours** par `callIfAllowed` / `permissionFor`
  (`src/renderer/components/permissions.ts` l. 80), jamais un appel « pour voir » qui inscrirait un refus au Journal en
  équipe (défaut trouvé à D-257). Modèle : `ProjectPage.tsx` l. 106-112.
- « Annuler » : suis `views/automation-undo.ts` (l. 86-93) : relire par `items.get`, comparer à la valeur écrite, réécrire
  l'ancienne par `items.setParent` (sans `rev`) ; sinon, dire pourquoi on ne peut pas annuler.
- Copie partielle : `isCopy` (`projects/copy-text.ts`) ; aucune écriture proposée, arbre à plat avec la phrase.
- Thème : jetons de `src/renderer/styles.css` seulement (`:root` et `:root[data-theme='dark']`) ; CSS propre dans
  `projects/wbs/`. Aucune ligne de `styles.css` modifiée. Dates : `formatDateFr` (`core/domain/dates.ts`).
- Raccourcis : ne reprends pas Alt + flèches seules, déjà prises par le Kanban (`UC16.ordre-cartes`) et par le Gantt
  (BAO-3, GANTT-LIENS) ; Alt + Maj + flèches est pris dans le Gantt (« allonger », `gantt-messages.ts` l. 15-16) et le
  Kanban (colonnes, `use-column-drag.ts` l. 23), sans collision dans l'arbre ; le Gantt en arbre (demande 6) devra choisir.

**Import (étape 4)**

- Aide pure `core/imports/hierarchy.ts` : entrée = niveaux des lignes dans l'ordre du fichier (et lignes gardées ou non) ;
  sortie = index du parent de chaque ligne et avertissements. Pile des niveaux ; un saut de niveau (1 → 3) rattache au
  dernier niveau ouvert, avec un avertissement ; ligne non importée → ancêtre importé le plus proche ; au-delà de
  `WBS_MAX_DEPTH` → niveau le plus bas permis.
- La colonne lue est « Niveau hiérarchique » de `MSPDI_TASK_HEADERS` (`mspdi.ts` l. 172-188) et de `mpx.ts` (l. 24) ; ne la
  recherche pas par un autre texte. Les autres formats (CSV, XLSX, outils de gestion) ne gardent pas de hiérarchie dans
  ce chantier : limite écrite.
- Sans `keepHierarchy` (lots anciens, autres formats) : **aucun changement** du plan, de l'empreinte de l'aperçu et du
  rejeu. Avec : l'empreinte de l'aperçu change (le réglage en fait partie), c'est voulu.
- **Piège du rejeu** (`imports/service.ts` l. 1197-1214) : un poste peut refuser une ligne que l'autre applique
  (`replayGuard`). Si la ligne parent n'est pas appliquée sur ce poste, la ligne enfant ne l'est pas non plus, avec le même
  motif (« parent non importé sur ce poste ») : un poste a les deux ou aucun, jamais un enfant rangé ailleurs. La création
  ignorée consomme quand même son identifiant (l. 1203-1206), comme aujourd'hui. Essai.
- Les colonnes « Prédécesseurs », « Types des liens » et « Décalages des liens » ne deviennent pas des liens dans ce
  chantier (inchangé ; GANTT-LIENS l'écrit aussi en limite).

**Inventaires et listes figées**

- `src/core/access/catalog.ts` : bloc commenté BAO-2 (passage borné) ; aucun groupe nouveau.
- `src/backend/modules/sync/recovery-fields.ts` : passage borné (zone SD). `tests/integration/recovery-fields-inventory.test.ts`
  refuse une méthode d'écriture non classée : il passe avec la ligne `none()`. Rejoue-le.
- `tests/integration/f3b-garde-inventaire.test.ts` (fermé : chaque méthode d'écriture classée, `BY_SERVICE` l. 69-90)
  deviendra **rouge** avec `items.setParent`. **Demande 4.**
- `tests/unit/migrations-frozen.test.ts` deviendra **rouge** avec `core.0019_item_parent`. **Demande 5.**
- `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts` : non concernés (aucun
  connecteur, aucun préréglage de l'assistant). Rejoue-les une fois.
- Export anonymisé (`backup/anonymize.ts`) : aucune table nouvelle, aucun nom ni texte libre nouveau (voir plus haut).
- Essais d'autres chantiers qui figent une liste de méthodes ou de colonnes : cherche `'items.reorder'` et `method_element`
  dans `tests/` ; s'ils deviennent rouges, écris une demande (l'orchestrateur les adapte), ne les modifie pas.

**Ce que la hiérarchie servira ensuite (ne touche pas leurs fichiers)**

- Gantt (`src/renderer/features/projects/gantt/**`, `src/core/domain/critical-path.ts` : GANTT-LIENS, seul titulaire) :
  demande 6.
- Schémas (`src/core/diagrams/**`, `src/renderer/features/diagrams/**` : SCHEMAS) : demande 6.
- Duplication (BAO-18), exports et impression (BAO-16), agile (BAO-19), ressources et charge (BAO-5) : demande 7.

## Demandes au coordinateur

Recopiées et complétées par la session (2026-11-19). Les demandes 1 à 7 sont celles préparées au moment A (ci-dessous) ;
8 à 12 sont nouvelles ; 13 vient de la relance 1.

1. **Contrat des éléments** : entrée au journal § 8 de `docs/CONTRACTS.md` à l'intégration (`Item.parentId?`,
   `items.create.parentId`, `items.setParent`, migration `core.0019_item_parent`).
2. **Masquage de `parentId` en équipe** : inchangée (voir plus bas).
3. **Postes anciens** : inchangée (voir plus bas).
4. **`f3b-garde-inventaire`** (rouge constaté, sortie au journal) : ajouter, après les blocs CONN-M365, SONDAGES et
   GANTT-LIENS, un bloc commenté « BAO-2 (ajout seul) » : `BY_SERVICE.core!.push('items.setParent');` (le service passe par
   `assertWritable` dans `ItemService.setParent`).
5. **`migrations-frozen`** (rouge constaté) : ligne
   `'core.0019_item_parent': 'e1725e4c86eaa0118605cea4e9951ffad3454745fa50b5c758c1592e6b535f1e',` dans `INTEGRATED`, après
   `core.0018_link_timing` (ou après `core.0017_migration_resolutions`, l. 288, si GANTT-LIENS n'est pas intégré). Empreinte
   relevée par `MIGRATIONS_FINGERPRINTS_OUT=<fichier> npx vitest run tests/unit/migrations-frozen.test.ts` le 2026-11-19.
6. **Gantt et schémas** : inchangée (voir plus bas).
7. **Autres chantiers** : inchangée (voir plus bas).
8. **Historique du projet (tableau de bord) — nouveau.** `describeProjectEvent` (`history-text.ts`, branche `updated`,
   l. 258-270) n'est pas dans le passage accordé : l'historique du **projet** (encart du tableau de bord, historique du point)
   écrit aujourd'hui « parentId : <identifiant> → <identifiant> ». L'historique de la **fiche** (`describeItemEvent`) écrit
   bien « Parent : A-3 → A-7 ». Proposition (une ligne, même aide) : dans le `map` de la branche `updated`,
   `if (c.field === 'parentId') return parentChangeText(c, parentRefsOf(ev.data));` (aides de
   `projects/wbs/wbs-history.ts`). À accorder à BAO-2 ou à faire à l'intégration.
9. **Courtier des extensions — nouveau.** Le motif `CAPABILITY_NAME_PATTERN` (`extensions/broker.ts` l. 117-118) n'admet
   que des minuscules : `items.setParent` est refusé en `malformed` (« Appel mal formé ») **avant** la liste
   `REFUSED_WRITE_CAPABILITIES`, où il est pourtant inscrit. Le refus est réel et rien n'est écrit (essai), mais le message
   diffère de celui de `items.update` (`write_refused`), contrairement au résultat attendu de la fiche. Même cas, déjà
   aujourd'hui, pour `items.availableTransitions` (lecture). Décision au titulaire du courtier : élargir le motif aux
   majuscules, ou garder le refus « malformed » (limite écrite).
10. **Journal (`JournalPage.tsx` l. 378, `audit.ts` l. 702)** : affiche « parentId : <identifiant> → <identifiant> » (limite
    déjà écrite par la fiche) ; un libellé peut reprendre `parentChangeText`.
11. **Code d'avertissement de l'import — nouveau (étape 4).** `IMPORT_WARNING_CODES` (`api/imports.ts` l. 294-305) n'est
    pas dans le passage accordé : les avertissements de hiérarchie (saut de niveau, parent non importé, plus de 10 niveaux)
    passent par le code générique existant `method_rule` (comme les dates ambiguës). Proposition : un code `hierarchy`
    ajouté à la liste, et `plan.ts` qui l'emploie (une ligne).
12. **Colonne « Niveau hiérarchique » d'un MPX à libellés propres — nouveau.** Un MPX dont l'enregistrement 60 nomme la
    colonne autrement (ex. « Outline Level ») n'est pas hiérarchisé (la fiche interdit de chercher un autre texte). Si un
    export réel le montre, lire le niveau par le numéro de champ 3 dans `mpx.ts` (titulaire du lecteur).
13. **Déplacements croisés : divergence sans conflit présenté — nouveau (relance 1, zone SD).** Constat
    (`tests/integration/bao2-replication.test.ts`, essai « déplacements croisés ») : X sous Y sur A, Y sous X sur N ; le point
    garde Y sous X et refuse X sous Y ; A refuse l'opération reçue (« reçue non appliquée ici ») et **garde X sous Y**.
    `items.setParent` est classé `none()` (`sync/recovery-fields.ts` l. 120) : aucun conflit n'est présenté, aucune valeur
    n'est versée ; A montre un arbre différent des autres postes jusqu'à un geste de la personne. BAO-2 ne touche pas
    `recovery-fields.ts`. Demande au titulaire de SD, au choix :
    (a) **réaligner sur le point** : quand une opération locale `items.setParent` est refusée par le point, relire la
    valeur du point pour cet élément (`parent_id` seul) et l'écrire localement sans opération nouvelle (même chemin que
    l'abandon d'une écriture refusée, si SD en a un pour les rangements comme `items.reorder`) ;
    (b) **présenter un conflit** : classer `items.setParent` en `update({ path: 'parentId', key: 'parentId' })` pour que la
    réception refusée sur A ouvre un conflit « Parent » (valeur locale / valeur du point) dans la liste des conflits.
    Proposition de BAO-2 : (a), car un parent n'est pas un texte saisi et (b) demande un libellé de conflit pour un
    identifiant (références à lire). Essai prêt à adapter : la fin de l'essai « déplacements croisés » (`ROWS(w.a)` doit
    alors valoir `pointView` sans les deux gestes). En attendant : limite écrite au guide (`04-projets-vues.md`, « Limites »).

Demandes **préparées au moment A**, à recopier ici par la session au lancement si elles restent utiles :

1. **Contrat des éléments.** Accordé (CH-137, moment A de D-259 ; BAO-2 titulaire du contrat de l'objet `Item` pendant
   la vague) ; inscrire l'entrée au journal § 8 de `docs/CONTRACTS.md` à l'intégration.
2. **Masquage de `parentId` en équipe (à la coordination, rangée avec le partage en équipe, reporté à D-259).** Dans `filterResult` (`src/backend/modules/access/service.ts`
   l. 1214), pour `items.list`, `items.get` et les écritures qui rendent un `Item`, retirer `parentId` quand le compte ne lit
   pas le parent (décision `items.get`). Proposition ; la session ne touche pas ce fichier.
3. **Postes anciens (à la coordination, rangée avec le partage en équipe, reporté à D-259 ; zone SD).** Étendre le message « Ce poste doit être mis à jour » (`sync/service.ts` l. 3151, pour
   `documents.record*`) à `items.setParent`, à `items.create` avec `parentId` et à `imports.apply` avec `parentIndex`.
4. **`f3b-garde-inventaire`.** Un bloc commenté « BAO-2 (ajout seul) » avec `BY_SERVICE.core!.push('items.setParent');`
   (`assertWritable` dans le service), placé après les blocs CONN-M365 (l. 87-89), SONDAGES et GANTT-LIENS ; jamais en
   modifiant la ligne `core` (l. 70).
5. **`migrations-frozen`.** Empreinte relevée par `MIGRATIONS_FINGERPRINTS_OUT=<fichier> npx vitest run
   tests/unit/migrations-frozen.test.ts`, ligne `'core.0019_item_parent': '<sha256>'` dans `INTEGRATED`, après
   `core.0018_link_timing` (ou `core.0017_migration_resolutions`, l. 288, si GANTT-LIENS n'est pas intégré).
6. **Suites pour le Gantt et les schémas (après intégration).** Gantt : rendre l'arbre (champ `parent` des tâches de SVAR,
   barres récapitulatives tirées de `wbs-rollup.ts`) ; décider si un parent entre dans le calcul du chemin critique
   (proposition : non, seules les feuilles). Schémas : la carte d'idées « reliée aux tâches » lit `Item.parentId` et
   `wbs-tree.ts`, et n'écrit un parent que par `items.setParent`, jamais une seconde hiérarchie.
7. **Autres chantiers de la vague.** BAO-19 (agile) : sa fiche ne prévoit ni épopée ni récit ; si elle en prévoit un
   jour, ils emploient `parentId`, pas une seconde hiérarchie. BAO-18 (duplication) : copier un parent avec ses sous-éléments (la copie de carte d'aujourd'hui,
   `card-copy-run.ts`, ne garde pas le parent). BAO-16 (exports) : arbre dans les exports et vrais niveaux dans
   `core/formats/mspdi-writer.ts`. BAO-5 et BAO-4 (ressources, temps) : BAO-2 ne touche jamais `finance/workload.ts` ; la
   règle du double compte de la charge d'un parent suit la réponse à la question 1, après BAO-5 étape 1 → BAO-4 étape 2 →
   BAO-5 étape 2.

## Questions au propriétaire

Chaque question porte une proposition prudente, **appliquée en attendant** la réponse.

1. **Charge d'un parent.** Le parent a parfois sa propre charge, et ses sous-éléments aussi. Proposition appliquée : le
   cumul est la **somme des sous-éléments** ; la valeur propre du parent reste affichée à côté, et une mention signale
   l'écart. Rien n'est écrit dans le champ. Autre choix : additionner la valeur propre et celle des sous-éléments. Même
   question pour l'onglet « Charge » (`finance/workload.ts`, non touché ici) : aujourd'hui un parent chargé dont les
   sous-éléments sont chargés y est compté deux fois (limite écrite ; la règle suivra par demande).
2. **Dates d'un parent.** Proposition appliquée : les dates cumulées (début le plus tôt, fin la plus tardive des
   sous-éléments) sont **calculées et montrées**, jamais écrites ; une mention signale des dates propres qui ne couvrent
   pas les sous-éléments. Autre choix : comme MS Project, les dates du parent suivent toujours les sous-éléments (écriture
   automatique, à réfléchir avec le repoussement de GANTT-LIENS).
3. **Avancement d'un parent.** Proposition appliquée : part des sous-éléments **sans enfants** terminés, en nombre (annulés
   exclus, comme l'encart « Avancement ») ; si la méthode suit la charge, la part pondérée par la charge est montrée en
   plus. Autre choix : pondérer d'office par la charge, ou par la durée.
4. **Supprimer un parent.** Proposition appliquée : permis ; les sous-éléments restent et remontent à la racine avec
   « parent supprimé » ; restaurer le parent les remet en place ; la confirmation le dit. Autres choix : refuser tant qu'il
   reste des sous-éléments, ou supprimer aussi les sous-éléments.
5. **Quels éléments peuvent avoir un parent ?** Proposition appliquée : tout élément du même projet, quel que soit son
   type (une action sous un livrable, une tâche sous une tâche) ; aucune règle dans la méthode pour ce chantier. Autre
   choix : une règle par méthode (types parents permis), qui changerait le contrat des méthodes.
6. **Nombre de niveaux.** Plus une question : **décision de la coordination (moment A de D-259) : 10 niveaux** au plus ;
   un planning plus profond s'importe avec les niveaux du bas rattachés au 10ᵉ, et un avertissement.
7. **Où voir l'arbre ?** Proposition appliquée : une bascule « Liste | Arbre » dans chaque vue Liste, la liste restant
   affichée par défaut (même forme que « Frise | Gantt »). Autre choix : un onglet « Découpage » à part, qui touche la
   navigation du projet.
8. **Élément annulé qui a des sous-éléments** (posée par la session, étape 2). Proposition appliquée : chaque élément
   annulé est hors des cumuls **pour lui-même** ; ses sous-éléments vivants comptent encore dans les cumuls de ses
   ancêtres. Autre choix : un parent annulé retire toute sa branche des cumuls.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.

### 2026-11-19 — Étape 1 livrée (contrat et noyau, écritures)

**UC** : UC-16 (même élément, un parent de plus), UC-42 (migration additive `core.0019_item_parent`). Branche
`claude/bao-2-sous-taches`, partie de `claude/scr-integration` (`9f965d0`).

**Fichiers modifiés** (passages bornés CH-137, aux emplacements de la fiche, rien d'autre) :
- `src/core/contracts/entities.ts` : `Item.parentId?: Id` après `methodElement?`.
- `src/core/contracts/api/core.ts` : `items.create.parentId` (facultatif) ; schéma `items.setParent` après `items.reorder` ;
  `'items.setParent': Item` dans les résultats.
- `src/backend/modules/core/migrations.ts` : `core.0019_item_parent` en fin de tableau (colonne nulle, index
  `items_parent`, aucune clé étrangère, aucune ligne réécrite).
- `src/backend/modules/core/items.ts` : `ItemRow.parent_id`, `toItem` (clé seulement si parent), `create` (contrôles avant le
  droit, colonne, `parentId` dans `data` seulement s'il existe), aides privées `ancestorsOf` / `subtreeHeight` /
  `checkParent`, méthode `setParent` après `reorder` (sans `rev`, ni `updated_at`, ni `updated_by`).
- `src/backend/modules/core/handlers.ts`, `src/core/access/catalog.ts` (bloc « BAO-2 (D-259) »),
  `src/core/extensions/permissions.ts` (`REFUSED_WRITE_CAPABILITIES`), `src/backend/modules/sync/recovery-fields.ts`
  (zone SD : `'items.setParent': none()`, ajout seul).
- `src/renderer/features/projects/history-text.ts` : branche `updated` de `describeItemEvent` seulement, + son import.
- Nouveaux (attribués) : `src/core/domain/wbs-tree.ts` (borne `WBS_MAX_DEPTH = 10`, `judgeParentMove`, messages),
  `src/renderer/features/projects/wbs/wbs-history.ts` (« Parent : A-3 → A-7 »).
- Essais nouveaux : `tests/integration/bao2-contrat.test.ts`, `bao2-parent.test.ts`, `bao2-replication.test.ts`,
  `bao2-fichier-export.test.ts`, `tests/unit-web/bao2-historique.test.ts`.

**Vérifications exécutées** :
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-2` avant le premier changement : « aucun
  chevauchement trouvé » (3 alertes `UC_PARTAGE` UC-06, UC-16, UC-18, déjà connues de la fiche).
- **Rouge d'abord** (code de `src/` retiré, essais présents) : `npx vitest run tests/integration/bao2-contrat.test.ts
  tests/integration/bao2-parent.test.ts` → 2 fichiers en échec (contrat : colonne absente ; parent : module `wbs-tree`
  introuvable). `tests/unit-web/bao2-historique.test.ts` avant la branche `parentId` : 1 échec, 2 réussis.
- **Vert** : `bao2-contrat` 1/1, `bao2-parent` 14/14, `bao2-replication` 2/2, `bao2-fichier-export` 4/4,
  `bao2-historique` 3/3.
- **Mutations tuées (6)** : cycle non contrôlé (`judgeParentMove`) → 2 échecs ; hauteur du sous-arbre ignorée → 2 ;
  `parentId: undefined` toujours présent dans `toItem` → 3 ; parent supprimé accepté → 3 ; `setParent` qui monte `rev` → 1 ;
  historique sans phrase « Parent » → 1.
- `npm run typecheck` : vert. `npm run lint:boundaries` : « conformes ».
- Inventaires rejoués : `recovery-fields-inventory`, `connectors-portees`, `presets-sans-assistant`, `sm34-retour-arriere`,
  `d1a-ordre-api`, `extensions-writes` : verts. **Rouges attendus** : `f3b-garde-inventaire` (« méthode d'écriture non
  classée : items.setParent ») → demande 4 ; `migrations-frozen` (complétude) → demande 5 (empreinte relevée).
- `npx vitest run tests/unit tests/unit-web` : 10 508 réussis, 15 échecs, 72 ignorés. Échecs : `migrations-frozen` (attendu)
  et 14 dans `formats-matrix`, `formats-pieces`, `one-wasm-component`, `one-wasm-parity` — **préexistants** : les mêmes 14
  échouent avec le code de `src/` retiré (lecteur natif / wasm absents de ce conteneur).
- Voisins d'intégration : `copies-lecture`, `acces-lire-pour-modifier`, `capture-precablage`, `sync-conflicts`,
  `f1a-application`, `t4-api`, `acces-canaux-reunion`, `sm05-journal-technique`, `t12-sans-methode-cachee`,
  `ap-t15-donnees-ia`, `sm17-donner-reprendre`, `d1a-ordre-deux-postes`, `backup`, `t7-listes-versions` : 283/283.

**Limites constatées (écrites, à porter au guide à l'étape 3)** :
- **Déplacements croisés** (essai à deux postes) : jamais de boucle sur aucun poste ; le point refuse le second
  (« Boucle : A-2 est déjà un sous-élément de A-1. »), l'écriture est dite refusée sur le poste qui l'a faite, et ce poste
  refuse aussi l'opération reçue (« reçue non appliquée ici »). Ce poste **garde sa propre valeur** tant que la personne
  n'agit pas (comme les autres écritures non retenues) ; deux gestes « Changer le parent » ramènent les trois postes ensemble.
- **Extension** : `items.setParent` est refusé, rien n'est écrit, mais en `malformed` (motif des capacités du courtier),
  pas avec le message de `items.update` → demande 9.
- **Historique du projet** (tableau de bord) : « parentId : <identifiant> → … » tant que la demande 8 n'est pas faite ;
  l'historique de la fiche est juste. Journal : demande 10 (limite déjà prévue).
- **Poste ancien** (fichier `file-newer`) simulé par sa liste de versions (ligne de `_migrations` retirée le temps de
  l'essai), pas par un vrai code ancien.
- Copie partielle : `items.setParent` sur un élément copié est refusé (`FORBIDDEN`) ; un élément copié n'est jamais parent
  d'un élément réel (`VALIDATION`, « introuvable »).
- Compte partiel : `items.setParent` refusé même dans sa réunion (règle 8) ; `items.create` avec `parentId` permis dans sa
  réunion (essai sur `partialWriteRule`, pas sur un compte réel).

### 2026-11-19 — Étape 2 livrée (arbre et cumuls, noyau pur)

**UC** : UC-16 (une vue de plus sur les mêmes éléments), UC-18 (cumul de la charge, en lecture).

**Fichiers** : `src/core/domain/wbs-tree.ts` (ajouts : `buildWbsTree`, `visibleWbsRows`, `compareWbsSiblings` qui reprend
`compareItemsByRank` de `rank.ts`, motifs `cycle` / `parent_deleted` / `parent_outside` / `parent_missing`) ;
`src/core/domain/wbs-rollup.ts` (nouveau : `computeWbsRollups`, `WBS_NO_LOAD_TEXT`) ; essais
`tests/unit/bao2-arbre.test.ts`, `tests/unit/bao2-cumuls.test.ts`. Aucune dépendance nouvelle. Dates par `planningSpan`,
charge par `resolveFinanceConfig(def).config.workload` (champ par type, une seule unité), catégories par `stateCategory` :
aucune seconde règle.

**Règles appliquées** (propositions des questions 1 à 3, en attendant les réponses ; question 8 nouvelle) : charge = somme
des sous-éléments (un sous-élément parent compte pour sa somme), valeur propre rendue à part avec un drapeau d'écart ; dates
= début le plus tôt, fin la plus tardive, drapeau quand les dates propres ne couvrent pas ; avancement = feuilles terminées
sur feuilles à statut, pondéré par la charge en plus si la méthode la suit ; annulés et supprimés hors des cumuls ; sans
configuration de charge : `load: null` et la phrase « La méthode ne suit pas la charge : pas de cumul de charge. ».

**Vérifications** :
- **Rouge d'abord** : `npx vitest run tests/unit/bao2-arbre.test.ts tests/unit/bao2-cumuls.test.ts` → 2 fichiers en échec
  (`buildWbsTree is not a function` ×4 ; module `wbs-rollup` introuvable).
- **Vert** : 10/10 (arbre 5, cumuls 5) ; `bao2-parent` rejoué 14/14 ; `npm run typecheck` vert ; `npm run lint:boundaries`
  « conformes ».
- **Mutations** : arbre — 5 tuées (motif « parent supprimé » dans la liste, numéro hiérarchique, tri des frères, motif
  « hors de la vue », choix du premier de la boucle) ; cumuls — 6 tuées (annulés comptés, supprimés comptés, début le plus
  tard, drapeau de dates sur le début seul, valeur propre ajoutée à la somme, pondération par toute la charge). Deux
  mutants avaient d'abord **survécu** (premier de la boucle ; fin propre trop tôt) : deux cas écrits à la main les ont
  tués.

**Limites** : les cumuls portent sur les éléments passés à l'aide (ceux que l'écran a lus) ; un sous-élément invisible au
compte n'y entre pas (la phrase « cumul des éléments que vous voyez » est à l'écran, étape 3). Rien n'est écrit dans un
champ. `finance/workload.ts` n'est pas touché (double compte possible dans l'onglet « Charge », demande 7).

### 2026-11-19 — Étape 3 (écrans) : livrée, e2e vert sur le produit construit

**UC** : UC-16 (vue en arbre des mêmes éléments, même identifiant), UC-18 (cumuls affichés, en lecture).

**Fichiers** — attribués (nouveaux, `src/renderer/features/projects/wbs/`) : `ListTreeSwitch.tsx` (bascule « Liste |
Arbre », liste rendue telle quelle), `WbsTreeView.tsx` (`treegrid`, clavier, gestes, annonce et « Annuler »),
`WbsSection.tsx` (section « Découpage », phrase de suppression), `wbs-model.ts` (modèle pur : filtre qui garde les
ancêtres « hors filtre », tri entre frères, cible d'un geste par `judgeParentMove`), `wbs-keys.ts`, `wbs-undo.ts`,
`wbs-mode.ts`, `wbs-messages.ts`, `wbs.css` (jetons de `styles.css` seulement) ; essais `tests/unit-web/bao2-arbre-vue.test.ts`,
`tests/unit-web/bao2-gestes.test.ts`, `tests/e2e/bao2-arbre.spec.ts`. Passages bornés : `ProjectPage.tsx` (branche
`case 'list'` et l'import l. 37, `ListView` remplacé par `ListTreeSwitch`) ; `ItemEditor.tsx` (import après `CardReuse`, une
ligne `<WbsSection … />` après `<CardReuse … />`, et `+ childrenWarning(items, item.id)` dans l'avertissement de `remove`).
Correction du noyau (étape 2) trouvée par l'essai de la vue : un sous-élément intermédiaire dont les enfants n'ont ni charge
ni dates apporte sa valeur et ses dates propres à son parent (avant : rien) ; cas écrit à la main dans `bao2-cumuls`.
Fichier partagé : `docs/guide/04-projets-vues.md`, section nouvelle « ## Sous-éléments et découpage du projet » placée juste
avant « ## Les vues » (ajout seul).

**Vérifications** :
- Rouge d'abord : essais de la vue lancés avec le dossier `wbs/` retiré (sauf `wbs-history.ts` de l'étape 1) → 2 fichiers
  en échec (modules `wbs-model`, `wbs-keys` introuvables). **Écart à la règle** : pour cette étape, le code a été écrit avant
  les essais ; le rouge est montré en retirant le code, pas avant de l'écrire.
- Vert : `bao2-arbre-vue` 7/7, `bao2-gestes` 10/10 ; avec `bao2-arbre`, `bao2-cumuls`, `bao2-historique` : 31/31 puis 23/23
  sur le lot des mutations.
- **e2e** : `node scripts/build.mjs` (0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao2-arbre.spec.ts
  --trace off` → 1 réussi (bascule, liste inchangée, niveaux, cumul de dates, ← → repli, Fin, Alt + Maj + → abaisser avec
  annonce, « Annuler » au clavier, thème sombre, Entrée ouvre la fiche, « Ajouter un sous-élément » crée sous la fiche et
  l'ouvre, choix gardé pour la session). Captures relues : `test-results/screens/bao2-arbre.png`, `bao2-arbre-sombre.png`.
- **Mutations** : 6 tuées (ancêtres non gardés au filtre, abaisser sans sauter les descendants, geste sans le droit,
  annulation sans comparaison, tri des frères ignoré, repli sur la valeur propre retiré) ; 1 **équivalente** (filtre
  « pas soi-même » dans `parentChoices` : la règle unique refuse déjà « son propre parent »).
- `npx vitest run tests/unit-web` : 325 fichiers, 3 379 réussis, 0 échec (écrans touchés : `ProjectPage`, `ItemEditor`).
- `npm run typecheck` vert ; `npm run lint:boundaries` « conformes » ; essais du guide (`guide-*`, `w3-2-guide-studio`,
  `cal-*` qui lisent `04-projets-vues.md`) : 112/112.

**Limites** : les éléments supprimés ne sont pas relus (`createDeletedItemsLoader` non employé) : « parent supprimé » et
« hors de votre vue » portent le même libellé ; « Monter / descendre » un frère passe par l'ordre du Kanban (`rank`), pas
par un geste de l'arbre ; la colonne « Avancement » est vide pour un type sans statut (ex. « carte » du Tableau libre).

### 2026-11-19 — Étape 4 livrée (import MS Project qui garde la hiérarchie)

**UC** : UC-06 (planning déjà commencé : hiérarchie gardée), UC-42 (lots anciens rejoués à l'identique).

**Fichiers** : nouveaux (attribués) `src/core/imports/hierarchy.ts` (pile des niveaux, saut, ligne non importée, borne de
10 niveaux), `src/renderer/features/projects/wbs/ImportHierarchyField.tsx` (case « Garder la hiérarchie », cochée par défaut
pour la table « Tâches » d'un XML de projet, d'un MPX ou d'un `.mpp`), `tests/fixtures/bao2/decoupage.xml`,
`decoupage.mpx`, `LISEZMOI.md`, essais `tests/unit/bao2-import-hierarchie.test.ts`, `tests/integration/bao2-import.test.ts`,
`tests/unit-web/bao2-import-case.test.ts`. Passages bornés (CH-137, étape 4) : `api/imports.ts` (`keepHierarchy`,
`write.parentIndex`, `ImportRowPreview.parentLine`) ; `plan.ts` (`PlannedRow.parentIndex`, appel de `hierarchy.ts` en fin de
`buildPlan` quand `keepHierarchy === true`, `parentIndex` retiré de `toPreviewRow`) ; `imports/service.ts` (zone SEC :
`writeOf`, `applyRow`/`applyWrite` avec un paramètre `parentId`, table « index de ligne → élément » dans la simulation et
dans `applyBatch`, motif « parent non importé sur ce poste ») ; `ImportWizard.tsx` (import, `<ImportHierarchyField …/>` sous
le choix de la table, mention « sous la ligne N » dans l'aperçu). Fichier partagé : `docs/guide/10-import.md` (un paragraphe
sous le tableau des formats, une puce dans « Importer un planning Microsoft Project `.mpp` » ; ajouts seuls).

**Vérifications** :
- Rouge d'abord : `bao2-import-hierarchie` sans `hierarchy.ts` → module introuvable ; `bao2-import` avec `api/imports.ts`,
  `plan.ts`, `service.ts` remis à l'état d'avant → 7 échecs sur 7.
- Vert : `bao2-import-hierarchie` 5/5, `bao2-import` 7/7 (XML : aperçu « sous la ligne N » avant écriture, saut de niveau
  averti, arbre gardé, annulation du lot qui retire les sous-éléments ; réglage absent ou faux : aperçu identique, à plat,
  empreinte inchangée ; ligne ignorée ; parent rapproché d'un élément existant qui garde son parent ; MPX ; deux postes :
  même arbre, `parentIndex` dans l'opération journalisée, annulation répliquée ; piège du rejeu : parent non appliqué sur B
  → enfant « Non appliquée : parent non importé sur ce poste », identifiants des lignes suivantes identiques à A),
  `bao2-import-case` 2/2.
- **Mutations** : 7 tuées (ancêtre importé ignoré, borne de profondeur, saut de niveau, piège du rejeu, hiérarchie sans le
  réglage, `parentIndex` non recopié dans `writeOf`, ligne parent inchangée non résolue — celle-ci avait **survécu** :
  assertion ajoutée côté A).
- Essais d'import voisins (31 fichiers : `imports*`, `imp-mpp-*`, `aud-4-imports-*`, `acces-fuites-imports-apercu`,
  `sm18-import`, `sec-imports-oracle`, unitaires d'import) : 333 réussis, 7 **ignorés** (lecteur `.mpp` non préparé sur ce
  poste : `npm run prepare:mpp -- --echantillons`, JDK 21).
- `node scripts/build.mjs` (0) puis e2e `imports-formats-extra.spec.ts`, `imports.spec.ts`, `bao2-arbre.spec.ts` : 7/7.
- `npm run typecheck` vert ; `npm run lint:boundaries` « conformes ».

**Limites** : `.mpp` non prouvé (lecteur facultatif absent) ; aucun e2e de la case (essais de rendu et d'intégration
seulement) ; avertissements sous le code `method_rule` (demande 11) ; un MPX à libellés propres n'est pas hiérarchisé
(demande 12) ; une ligne « mettre à jour » garde son parent ; l'API applique la hiérarchie à toute table qui a la colonne
« Niveau hiérarchique » quand `keepHierarchy` est vrai, l'écran ne la propose que pour un planning ; les colonnes
« Prédécesseurs », « Types des liens » et « Décalages des liens » ne deviennent toujours pas des liens.

### 2026-11-19 — Fin de session : récapitulatif

- **Étapes livrées et poussées une à une** sur `claude/bao-2-sous-taches` : 1 (`78054e8`), 2 (`d13357b`), 3 (`0b0338e`),
  4 (ce commit). Rien n'est déclaré « terminé » : l'orchestrateur intègre et vérifie sur le produit assemblé.
- **UC couverts** : UC-16, UC-18 (lecture), UC-06, UC-42 — dans les limites écrites ci-dessus.
- **Rouges attendus hors de mes fichiers** : `f3b-garde-inventaire` (demande 4), `migrations-frozen` (demande 5).
- **Échecs préexistants constatés** (identiques sans mes changements) : `formats-matrix`, `formats-pieces`,
  `one-wasm-component`, `one-wasm-parity` (14 essais ; lecteur natif / wasm absents du conteneur).
- **Décisions ouvertes** : questions 1 à 5, 7 et 8 au propriétaire (propositions appliquées) ; demandes 1 à 12 à la
  coordination ; numéro de migration `core.0019` à confirmer à l'intégration (GANTT-LIENS prend `core.0018`).
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-2` en fin de session : « aucun chevauchement
  trouvé » ; 0 bloquant ; les trois mêmes alertes `UC_PARTAGE` (UC-06, UC-16, UC-18) qu'au début, à examiner par la revue.

### 2026-11-19 — Relance 1 (relecture adverse « à corriger »)

Partie de `claude/bao-2-sous-taches` (`fbd1bca`). Migration inchangée (`core.0019_item_parent` ; l'orchestrateur fixe
l'ordre `core.0018_link_timing` puis `core.0019_item_parent`). Non faits ici (orchestrateur) : D1, D4, D5, D8, registre,
STATUS, DECISIONS. Conteneur neuf : `npm ci` lancé avant le premier `npm run typecheck` (dépendances absentes).

**1. Bloquant — import : enfant créé à la racine en silence. Fait.**
- `src/core/imports/plan.ts` l. 424 et l. 428-475 : la hiérarchie sort de `buildPlan` dans une aide exportée
  `assignHierarchy(rows, table, settings)`, qu'on peut refaire : elle efface `parentIndex` / `parentLine` de chaque ligne,
  retire l'avertissement de hiérarchie qu'elle avait posé (table `hierarchyWarningOf`, l. 430), puis recalcule ; une
  ligne en erreur ou ignorée n'est jamais parent (son enfant va à l'ancêtre importé, avec l'avertissement « La ligne N
  (parent) n'est pas importée : rattachée à la ligne M. ») ; rend vrai si le parent d'une ligne écrite a changé.
- `src/backend/modules/imports/service.ts` l. 732 : refaite après l'état NULL d'Access/ODB et `refuseOverApplyLimits` ;
  l. 736-757 : simulation refaite tant que `assignHierarchy` change un parent (chaque tour ajoute au moins une erreur ;
  avertissements du noyau pris au premier tour seulement, l. 742).
- Exécution et rejeu : `parentOf` (l. 1221-1232) ; un enfant dont le parent n'est pas résolu est refusé **même sans garde**
  (l. 1239, « parent non importé sur ce poste », identifiant consommé) : jamais créé à la racine.
- Essais : `bao2-import.test.ts` l. 135 (parent refusé par le noyau à la simulation — 11ᵉ niveau — : l'enfant n'a plus
  « sous la ligne N », il est rattaché à L10 avec l'avertissement, refusé lui aussi ; l'exécution est refusée entière, rien
  écrit) ; l. 308 (parent refusé par les bornes du partage : aperçu « sous la ligne » de l'ancêtre, avertissement une seule
  fois, même arbre sur A et B).

**2. Rejeu et parent supprimé. Fait.** `src/backend/modules/core/items.ts` l. 506-508 (`checkParent`) : au rejeu
(`callInfo().replayed`), un parent supprimé est accepté ; introuvable, autre projet, cycle et profondeur restent refusés.
Vaut pour `items.create` et `items.setParent` rejoués. Hors rejeu : inchangé (refus). Essai à deux postes et un point :
`bao2-replication.test.ts` l. 165 (N supprime P, A crée C sous P ; le point et N acceptent ; C sous P supprimé partout ;
hors rejeu, D sous P est refusé).

**3. Import et rejeu : parent « mettre à jour » refusé par la garde. Fait.** `parentOf` (`service.ts` l. 1221-1232) :
ligne parent créée ici → son élément ; ligne parent « mettre à jour » (même refusée par la garde) ou inchangée → `itemId` ;
l'élément doit exister dans le projet (supprimé accepté, comme au point 2). Essais : `bao2-import.test.ts` l. 285 (B modifie
le lot ; sa mise à jour est « skipped » sur B, « Cadrer » est créé sous le lot sur B comme sur A) ; l. 267 (lot inchangé
supprimé sur B : « Cadrer » rangé sous lui partout). **Changement d'essai assumé** : l'ancien « piège du rejeu » reposait
sur ce cas (lot inchangé supprimé sur B → enfant refusé) ; il est réécrit (l. 233) sur le vrai piège qui reste : la ligne
parent est une **création** refusée sur B (numéro de ticket en double) → l'enfant aussi, même motif, identifiants suivis.

**4. Déplacements croisés. Non corrigé dans le code (zone SD) ; demande 13 écrite** (réaligner sur le point, proposé, ou
présenter un conflit), `recovery-fields.ts` non modifié. Limite écrite au guide : `docs/guide/04-projets-vues.md` l. 100-101
(« Aucun conflit n'est présenté… ») ; l. 102-103 : sous-élément créé sous un parent supprimé ailleurs (point 2).
`docs/guide/10-import.md` (ma puce) : parent refusé à l'aperçu, parent rapproché non mis à jour ou supprimé sur un poste.

**5. Mineurs. Fait.** `wbs-model.ts` l. 85-130 : `wbsIndex(items, deleted)` construit **une seule** table (par
identifiant, enfants), le vivant gagne ; `ancestorsIn` / `subtreeHeightIn` acceptent l'index ; `moveTarget` (l. 157) le
construit une fois. `WbsSection.tsx` l. 28-35 : `parentChoices(item, items, deleted)` compte les ancêtres et descendants
supprimés comme le service, ne les propose jamais ; l. 63 : `useMemo` ; l. 142-145 : supprimés lus par
`createDeletedItemsLoader` (droit vérifié sans trace, seulement si le geste est permis). Essai : `bao2-gestes.test.ts`
l. 117 (chaîne sous deux ancêtres supprimés : le 10ᵉ niveau n'est plus proposé).

**Commandes exécutées et décomptes (recopiés de la sortie)** :
- Début : `npm run typecheck` → exit 0 (après `npm ci`) ; `node scripts/controle/check-overlaps.mjs --statique
  --chantier BAO-2` → « Verdict : aucun chevauchement trouvé ».
- **Rouge** : `npx vitest run tests/unit-web/bao2-gestes.test.ts tests/integration/bao2-import.test.ts
  tests/integration/bao2-replication.test.ts` → « Test Files 3 failed (3) », « Tests 6 failed | 19 passed (25) » : simulation
  (`expected 'create' to be 'error'`), parent supprimé rejoué à l'import (`expected [ { …(4) } ] to deeply equal [ { …(4) },
  { …(4) } ]`), mise à jour refusée (`expected 'skipped' to be 'created'`), bornes du partage (`expected 3 to be 2`),
  réplication (`refused` ≠ 0), choix du parent (`to not include 'A-108'`). Le « piège » réécrit passait déjà (comportement
  conservé).
- **Vert** : même commande → « Test Files 3 passed (3) », « Tests 25 passed (25) ». (Une première passe verte avait montré
  que l'exécution est refusée « Aucune ligne à importer » quand plus rien n'est à créer : l'essai l'attend désormais.)
- **Mutations** (une à la fois, fichier restauré) : 8 tuées — simulation non refaite ; résolution par `itemId` d'une ligne
  « mettre à jour » retirée ; refus « parent non importé » sans garde retiré ; parent supprimé refusé au rejeu ; contrôle du
  supprimé retiré partout ; supprimés ignorés dans `parentChoices` ; avertissement de hiérarchie non retiré (avait
  **survécu**, assertion « une seule fois » ajoutée, puis tuée). 1 **équivalente** : retirer l'appel de `assignHierarchy`
  avant la simulation (`service.ts` l. 732) — la boucle après la simulation corrige au tour suivant ; l'appel évite ce tour.
- Voisins : 51 fichiers (`bao2-*`, `imports*`, `imp-mpp-*`, `aud-4-imports-*`, `acces-fuites-imports-apercu*`,
  `sm18-import*`, `sec-imports-oracle*`, `tests/unit/import*`, `recovery-fields-inventory`, `d1a-ordre-deux-postes`,
  `sync-conflicts`, `guide-*`) → « Test Files 50 passed | 1 skipped (51) », « Tests 487 passed | 92 skipped (579) »
  (ignorés : lecteur `.mpp` non préparé et essais conditionnels du poste).
- `npx vitest run tests/unit tests/unit-web` → « Test Files 5 failed | 856 passed | 2 skipped (863) », « Tests 15 failed |
  10546 passed | 72 skipped (10633) » : `migrations-frozen` (1, attendu, demande 5) et 14 connus du lecteur OneNote
  (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2), non touchés.
- `node scripts/build.mjs` → exit 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao2-arbre.spec.ts
  tests/e2e/imports.spec.ts tests/e2e/imports-formats-extra.spec.ts --trace off` → « 7 passed ».
- Fin : `npm run typecheck` → exit 0 ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-2` → « Verdict : aucun chevauchement trouvé », avec les
  trois mêmes alertes `UC_PARTAGE` (UC-06, UC-16, UC-18).

**Limites et points ouverts** : point 4 en attente de SD (demande 13) ; `.mpp` toujours non prouvé (lecteur absent) ;
aucun e2e nouveau pour ces cas (essais d'intégration à deux postes et un point) ; la règle « parent supprimé accepté au
rejeu » laisse un sous-élément rangé à la racine « parent supprimé » sur tous les postes (dit au guide) ; demandes 1 à 12
inchangées. Rien n'est déclaré « terminé » : l'intégration sur le produit assemblé revient à l'orchestrateur.

### 2026-11-19 — Relance 2 (relecture de suivi « à corriger »)

Partie de `claude/bao-2-sous-taches` (`e80e77a`, relance 1 ; la copie locale du conteneur était restée à `fbd1bca` :
avance rapide sur la branche distante avant tout changement). Non faits ici (orchestrateur) : D1, D4, D5, D8, demande 13
(zone SD), chemin de CH-137 au registre, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`. Conteneur neuf :
`npm ci --ignore-scripts` avant le premier `npm run typecheck`. Aucun fichier hors des fichiers attribués et des passages
bornés déjà accordés (`imports/service.ts`, étape 4).

**1. Important — le champ d'ajout cassait la fiche d'un élément. Fait.**
- `src/renderer/features/projects/wbs/wbs-messages.ts` l. 24 : `ADD_CHILD_LABEL = 'Nouveau sous-élément'` (nom accessible
  sans le mot « titre ») ; `ADD_CHILD_TITLE` (« Titre du sous-élément ») gardé comme texte d'aide (placeholder).
- `src/renderer/features/projects/wbs/WbsSection.tsx` l. 126 : le `<label>` (masqué, `sr-only`) du champ lit
  `ADD_CHILD_LABEL`. `ItemEditor.tsx` non touché.
- Essai de rendu : `tests/unit-web/bao2-gestes.test.ts` l. 146 (aucun `<label>` ni `aria-label` de la section ne contient
  « titre », sans tenir compte de la casse ; libellé « Nouveau sous-élément » ; texte d'aide présent).
- Rouge e2e reproduit sur ce poste (libellé ancien remis le temps d'une construction) : `a5-restaurer-fiche` et
  `a5b-fiche-supprimee` → « 2 failed », « 2 passed », « strict mode violation: getByRole('dialog').getByLabel('Titre')
  resolved to 2 elements ». Code remis, reconstruit.

**2. Mineurs. Faits.**
- **Supprimés relus à chaque changement de `items`** : `WbsSection.tsx` l. 47 (`deletedReloadKey` : identifiants des
  éléments vivants, triés) ; l. 158-163 : la lecture dépend de cette clé, de l'identifiant du projet et de sa nature de copie
  (plus de l'objet `project.data`, neuf à chaque relecture de `projects.get`), et `refreshOn` rend toujours faux (avant :
  `useQuery` relisait aussi à **chaque** avis de changement, par défaut). Une modification (titre, champs, parent, révision)
  ne relit plus ; une suppression, une restauration ou une création relit. Essai : `bao2-gestes.test.ts` l. 155. Limite :
  la suppression d'un élément que le compte ne voit pas ne relit pas (il n'était pas dans `items`).
- **Parent rapproché supprimé entre l'aperçu et l'exécution locale** : `src/backend/modules/imports/service.ts` l. 1237-1239
  (`parentOf`, qui reçoit désormais la ligne, l. 1248) : hors rejeu, refus du lot entier en `CONFLICT` : « La ligne N ne
  peut plus être importée : son parent A-1 (ligne M) a été supprimé depuis l’aperçu. Rien n’a été importé : relancez
  l’aperçu. » (avant : « La ligne 2 ne peut plus être importée (Le parent choisi (A-1) est supprimé : restaurez-le
  d’abord.) : rien n’a été importé. Relancez l’aperçu. »). Au rejeu : inchangé (parent supprimé accepté, relance 1).
  `core/items.ts` l. 508 non modifié (sa phrase reste juste pour un geste direct). Essai : `bao2-import.test.ts` l. 172 ; la
  suppression est glissée juste après l'analyse de l'exécution (espion sur `ImportService.prototype.analyse`) : par l'API
  seule, l'empreinte de l'aperçu la voit déjà (« … ont changé depuis l’aperçu », constaté par un essai d'exploration retiré).
- **Avertissements du noyau du dernier tour** : `service.ts` l. 737-759 : table `simulated` (ligne → avertissements posés
  au tour précédent) ; à chaque tour ils sont retirés par identité puis remplacés ; une ligne refusée à un tour suivant n'en
  garde aucun. Essai : `bao2-import.test.ts` l. 156 (C « en cours » sans responsable : alerte au 1er tour, refusé au 2e
  sous L10 ; D garde son alerte une seule fois).

**Commandes exécutées et décomptes (recopiés de la sortie)** :
- Début : `npm run typecheck` → exit 0 ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-2` →
  « Bloquants nouveaux (0) », « Bloquants déjà connus (registre) (0) », « Verdict : aucun chevauchement trouvé » (trois
  alertes `UC_PARTAGE` UC-06, UC-16, UC-18).
- **Rouges** : `npx vitest run tests/unit-web/bao2-gestes.test.ts` → « Tests 2 failed | 11 passed (13) »
  (`expected [ 'Titre du sous-élément' ] to deeply equal []` ; `deletedReloadKey is not a function`) ;
  `npx vitest run tests/integration/bao2-import.test.ts -t "parent rapproché supprimé"` → « Tests 1 failed | 11 skipped
  (12) » (message reçu imbriqué, cité plus haut) ; `-t "avertissements du noyau"` → « Tests 1 failed | 12 skipped (13) »
  (`expected [ …(2) ] to not include 'Alerte de la méthode : Une action en …'`).
- **Verts** : `bao2-gestes` → « Tests 13 passed (13) » ; `bao2-import` → « Tests 13 passed (13) ».
- **Mutations** (une à la fois, fichier restauré) : 5 tuées — clé sans tri ; titre dans la clé ; supprimés comptés dans la
  clé (avait **survécu**, cas « supprimé resté dans la liste » ajouté, puis tuée) ; contrôle du parent supprimé retiré
  (`service.ts` l. 1237) ; même contrôle appliqué aussi au rejeu (tue l'essai de relance 1, l. 267). Le libellé ancien et
  l'ancienne boucle de simulation sont les rouges ci-dessus.
- Voisins : `npx vitest run` sur `bao2-*` (intégration, unitaires, rendu), `imports*`, `imp-mpp-*`, `aud-4-imports-*`,
  `acces-fuites-imports-apercu*`, `sm18-import*`, `sec-imports-oracle*`, `tests/unit/import*` → « Test Files 47 passed |
  1 skipped (48) », « Tests 403 passed | 92 skipped (495) ».
- `npx vitest run tests/unit tests/unit-web` → « Test Files 5 failed | 856 passed | 2 skipped (863) », « Tests 15 failed |
  10548 passed | 72 skipped (10635) » : `migrations-frozen` (1, attendu, demande 5) et 14 connus du lecteur OneNote
  (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2), non touchés.
- `node scripts/build.mjs` → exit 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/a5-restaurer-fiche.spec.ts
  tests/e2e/a5b-fiche-supprimee.spec.ts tests/e2e/bao2-arbre.spec.ts --trace off` → « 5 passed (20.0s) ».
- Fin : `npm run typecheck` → exit 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-2` → « Bloquants nouveaux (0) », « Verdict : aucun
  chevauchement trouvé », mêmes trois alertes `UC_PARTAGE`.

**Limites et points ouverts** : les e2e ont tourné sur cette branche, pas sur le produit assemblé (l'intégration revient à
l'orchestrateur) ; dans l'exécution locale, un parent **non résolu** (et non supprimé) garde le motif « parent non importé
sur ce poste » (cas que la relance 1 rend inatteignable par l'aperçu) ; demandes 1 à 13 inchangées.

- 2026-11-24 — **annonce P-6 (D-271, moment A, ORCH)** : passages bornés **CH-211** et **CH-218** de BAO-8 (sous-étape 4a, relance 1)
  sur deux fichiers où BAO-2 tient des passages (titulaire du contrat `Item`, CH-137). **CH-211** — `src/backend/modules/core/items.ts` :
  dans `readItem` (l. 149-156, contrôle l. 153) et dans `update` (l. 315-317), les définitions passées deviennent les champs du type +
  `budgetToolFields` (quatre clés de l'outil portées par une ligne budgétaire) ; rien d'autre : ni `ItemRow`, ni `toItem`, ni `create`,
  ni `checkParent`, ni le contrat `Item`, ni la méthode `items.update`. **CH-218** — `src/renderer/features/projects/history-text.ts` :
  aides `label` et `value` de `describeItemEvent` (l. 170 et 174 ; la branche `updated`, votre passage, et le cas `parentId` ne changent
  pas) et branche `updated` de `describeProjectEvent` (l. 266-268) : une clé de l'outil est nommée par la définition de
  `budgetToolFields`, jamais la clé technique ; rien d'autre. Les essais `tests/unit-web/bao2-historique.test.ts` et ceux de la lecture
  des éléments sont rejoués par BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-25 — **annonce P-6 (D-271, moment A de la relance 2 de 4a, ORCH)** : deux passages bornés nouveaux de BAO-8. **CH-231** sur
  `src/backend/modules/core/items.ts` : `readItem` (l. 156) relit avec une aide de lecture de BAO-8, `budgetToolReadFields`, au lieu de
  `budgetToolFields` (bornes non appliquées à la lecture ; clés de l'outil bien typées tolérées sous un bloc Finance mal formé), et son
  import (l. 25) ; `update` (l. 318) inchangé ; ni `create`, ni le contrat `Item`, ni la méthode `items.update`. **CH-232** sur
  `src/renderer/features/projects/history-text.ts` (l. 172 dans `describeItemEvent`, l. 269 dans `describeProjectEvent`) : repli des
  libellés et des valeurs des clés de l'outil sur `budgetToolFieldDef` quand la version actuelle ne fait plus du type un type budgétaire ;
  rien d'autre, aucune ligne de vos passages. Les essais `tests/unit-web/bao2-historique.test.ts` et ceux de la lecture des éléments sont
  rejoués par BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-25 — **annonce P-6 (D-271, réponse 15, moment A, ORCH)** : passage borné **CH-233** de BAO-8 (relance 2 de 4a, point 3) sur
  `src/backend/modules/core/items.ts`, `update` seulement : après le calcul des formules (l. 321), les valeurs écrites reçoivent la marque
  `outil_depassement_disparu` (« dépassement disparu ») rendue par une aide pure de BAO-8, `paidOverrunGoneMark`, quand la modification
  fait disparaître un dépassement traité ; même transaction, même écriture, même événement d'historique, même contrôle des droits ; ni
  `create`, ni `transition`, ni le contrat `Item`, ni la méthode `items.update` ; aucune ligne de vos passages. Les essais de
  `items.update` et de la lecture des éléments sont rejoués par BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-25 — **annonce P-6 complétée (D-271, relecture de la relance 2 de 4a, ORCH)** : le passage **CH-233** garde les mêmes lignes de
  `update` (après le calcul des formules, l. 321) ; l'aide `paidOverrunGoneMark` y reçoit aussi les valeurs d'avant (`current.fields`) et
  ne pose la marque que si le correctif change le payé ou le commandé ; `transition`, `delete` et `restore` ne la posent jamais. Rien
  d'autre. *(Orchestrateur, moment A, D-271.)*
- 2026-11-25 — **annonce P-6 complétée (D-271, relance 3 de 4a, ORCH)** : le passage **CH-233** garde la même ligne de `update`
  (l. 324) ; les valeurs écrites y deviennent celles que rend l'aide de BAO-8 : marque « dépassement disparu » posée comme avant, ou
  **retirée** (clé ôtée des valeurs) quand une modification du payé ou du commandé ramène la ligne exactement aux montants du geste ;
  même transaction, même écriture, même événement, même contrôle des droits. Rien d'autre, aucune ligne de vos passages. *(Orchestrateur, moment A, D-271.)*
