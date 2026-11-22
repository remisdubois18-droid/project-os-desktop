# ONGLETS-PLUS — Barre d'onglets d'un projet sur une ligne, avec un menu « Plus »

- **Préalables** : la vague D-258 et D-259 intégrée et poussée, avec les correctifs d'intégration D-260 (commits
  `6e7ed88a` et suivants, poussés sur `claude/scr-integration` avec la vague). Aucun contrat partagé à changer. L'**étape 2** ne démarre qu'après
  l'intégration de l'étape 1 sur `claude/scr-integration`.
- **Branches** : étape 1 `claude/onglets-plus-aide-essai` ; étape 2 `claude/onglets-plus`.
- **UC** : aucun UC métier nouveau ; ergonomie de l'écran du projet (UI-04 navigation au clavier, UI-06 six familles,
  UI-10 mémoire du dernier onglet). Aucun onglet ne disparaît, aucune fonction ne change de place hors de la barre.
- **Décision** : D-260 (question du 2026-11-19, réponses du propriétaire du 2026-11-20, voir « Questions »).
- **Registre** : la fonction `ERGO.ecran-projet` est tenue par COORD (état intégré). Ce chantier n'en prend pas la
  responsabilité sans écrit : transfert d'une sous-fonction ou passage borné, à écrire par la coordination avant le
  lancement (Demande 1).
- **État** : actif — fiche écrite le 2026-11-19 (question au propriétaire), corrigée le 2026-11-20 (D-260) après relecture ;
  étape 1 lancée le 2026-11-20 (depuis `63d001d9`), livrée sur `claude/onglets-plus-aide-essai` avec ses relances 1 et 2
  du même jour, intégrée par l'orchestrateur (relecture et vérification au journal) ; étape 2 lancée le 2026-11-20 (depuis
  `a8d14f0b`), livrée sur `claude/onglets-plus`, à intégrer (journal, Demandes 6 et 7, question 4).
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen, **pour chaque étape**. Étape 1 : adaptation large mais mécanique
  des essais, plus une garde statique. Étape 2 : composant partagé d'interface, accessibilité (clavier, lecteur d'écran,
  focus), mesure de place. Ni sécurité, ni droits, ni données personnelles : le niveau 3 n'est pas justifié.
- **Mission** : Question posée au propriétaire (2026-11-19, D-260) : « Barre d'onglets d'un projet : avec les nouveaux
  outils, un projet compte 5 onglets de plus (Points d'avancement, RAID, Analyses, Sondages, Schémas) et la barre passe sur
  deux lignes sur un écran de portable. Que préférez-vous ? ». Réponse choisie, mot pour mot : « Menu « Plus »
  (Recommandé) », décrit ainsi : « Les onglets principaux restent visibles ; les autres vont dans un menu « Plus » au bout
  de la barre. Tout reste accessible et la barre tient sur une ligne. Petit chantier d'interface à lancer. »
  La relecture a montré un coût plus gros que prévu ; le propriétaire a choisi de procéder « En deux temps » (Q1).

  **Étape 1 (seule, intégrée avant tout) — aide commune d'essai.**
  1. **Aide** `tests/e2e/helpers/onglets-projet.ts`, asynchrone :
     - `ongletProjet(page, nom, { exact? })` : clique l'onglet s'il est visible dans la liste « Rubriques du projet » ;
       sinon ouvre le bouton « Plus » et choisit l'entrée ; puis attend `aria-selected="true"` sur l'onglet ouvert.
     - `ongletsProjet(page)` : rend la liste complète, barre et menu, dans l'ordre des familles, sous la forme
       `{ famille, onglets }[]`, sans rien activer, menu refermé à la fin.
     - L'aide marche **aussi avant le menu** (barre seule, aucun bouton « Plus ») : c'est le cas à l'étape 1.
  2. **Adoption mécanique** dans les e2e qui cliquent ou listent un onglet de la barre du projet (passages bornés).
  3. **Garde statique** : un essai unitaire refuse, dans `tests/e2e/**` hors de l'aide, `getByRole('tab', { name:
     <libellé d'onglet du projet> })`, `getByRole('tablist', { name: 'Rubriques du projet' })` et `.tab-group-label`.
     Les libellés pris dans d'autres barres (réunion, Studio…) passent par une liste d'exceptions écrite dans l'essai,
     chaque entrée avec son fichier et sa raison. La session écrit au journal comment la liste des libellés suit le code.
  4. **Règle écrite** dans un document commun (Demande 2) et **livrée aux sessions actives** (moment B, `LIVRAISONS.md`,
     Demande 3) : « un e2e n'ouvre ni ne liste un onglet du projet que par `ongletProjet` / `ongletsProjet` ».

  **Étape 2 (après l'intégration de l'étape 1) — la barre avec le menu « Plus ».**
  1. **Barre du projet sur une ligne.** Elle ne passe plus à la ligne ; les onglets qui ne tiennent pas vont dans un bouton
     « Plus » au bout de la barre. L'onglet ouvert est toujours visible.
  2. **Règle de place**, dans l'ordre de priorité choisi (Q3), et **trait à la place des intitulés** quand la place manque
     (Q2).
  3. **Menu « Plus » accessible** : onglets rangés, dans l'ordre des familles ; choisir une entrée ouvre l'onglet comme un
     clic. Clavier et lecteur d'écran comme décrit plus bas.
  4. **Liens directs conservés.** `showTab`, `showView`, `initialTab`, les liens des réunions, de la recherche, de « Mon
     travail » et des encarts du tableau de bord ouvrent l'onglet demandé, même rangé dans « Plus ».
  5. `tests/e2e/t8-planning-echelle-couloirs.spec.ts:222` passe.

  Hors mission : toute autre barre `Tabs` (Studio, portefeuille, membres, préférences…) et la barre des étapes d'une réunion
  (`MeetingView.tsx`, `TabGroups`) restent telles quelles. Aucune règle métier, aucune dépendance nouvelle.

## Résultats attendus

**Étape 1**

- L'aide existe, est employée par tous les e2e qui ouvrent ou listent un onglet du projet, et marche sur la barre actuelle
  (sans menu). La liste des fichiers adaptés est écrite au journal.
- `tests/e2e/tranche1.spec.ts` et `tests/e2e/ux-six-familles.spec.ts` comparent `ongletsProjet(page)` à **la même liste
  réelle, relevée au lancement** sur `claude/scr-integration` (celle mise par l'orchestrateur au commit `6e7ed88a`), et
  restent verts. Pas de liste « mot pour mot » d'une ancienne version.
- Garde statique `tests/unit/onglets-projet-garde.test.ts` : rouge d'abord sur l'arbre non adapté (sortie gardée, nombre
  de lignes refusées), verte après adoption ; au moins trois mutations tuées (un clic direct réintroduit, une aide locale
  `tab(…)` réintroduite, un `.tab-group-label` réintroduit).
- Toute la série e2e adaptée passe (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`, par lots, chaque lot
  joué et noté au journal).
- `npm run typecheck`, `npm run lint:boundaries` passent. Aucun fichier de `src/**` modifié.

**Étape 2**

- Règle pure (proposition plus bas), essai `tests/unit-web/onglets-plus-regle.test.ts`, rouge d'abord, au moins trois
  mutations tuées : actif toujours visible ; ordre de priorité respecté ; ordre des familles gardé à l'affichage ; rien de
  perdu (barre + Plus = groupes reçus) ; intitulé ou trait et séparateur comptés dès le premier onglet visible d'une
  famille ; pas de « Plus » quand tout tient ; trait choisi quand les intitulés ne laissent pas tout tenir.
- Rendu statique du composant (`createElement` + rendu en chaîne, environnement `node`) :
  `tests/unit-web/onglets-plus-composant.test.ts`. **Pas de `.test.tsx`** : `tests/helpers/config-essais.mts` (l. 10)
  n'inclut que `tests/unit-web/**/*.test.ts`. Le clavier s'essaie en e2e.
- `tests/e2e/onglets-plus.spec.ts`, à 1280×813 et à 1008×663 (`page.setViewportSize`), thème clair et sombre, méthode
  simple avec tous les modules disponibles : la barre tient sur une ligne (hauteur de la liste ≤ hauteur d'un onglet
  + 4 px) ; chaque onglet est soit visible, soit dans « Plus » ; l'onglet choisi dans « Plus » devient visible et actif ;
  s'il en déplace un autre dans « Plus », l'essai le constate (l'onglet déplacé est dans le menu). Aussi : zoom 125 %
  à 1280, et copie partielle (`project.copy`) aux deux largeurs.
- Clavier (même essai) : flèches, Origine, Fin dans la liste ; Tab va au bouton « Plus » ; Entrée, Espace ou Bas ouvrent ;
  Haut, Bas, Origine, Fin circulent ; Échap ferme et rend le focus au bouton ; un choix met le focus sur l'onglet ouvert ;
  si le choix ouvre la garde « saisie non enregistrée » (UI-02) et qu'on l'annule, le focus revient sur « Plus ».
- Liens directs (même essai) : `tab:meetings` depuis « Toutes les réunions », un encart du tableau de bord
  (`ctx.showTab('reports')` ou `'risks'`) et un `initialTab` vers un onglet rangé ouvrent cet onglet, visible et actif. La
  mémoire UI-10 rend le dernier onglet ouvert, même s'il était dans « Plus ».
- `tests/e2e/t8-planning-echelle-couloirs.spec.ts:222` passe ; `tranche1`, `ux-six-familles` et toute la série adoptée à
  l'étape 1 restent verts sans changement.
- `npm run typecheck`, `npm run lint:boundaries`, `tests/unit-web/ux-six-familles.test.ts`,
  `tests/unit-web/ux-saisie-fiable.test.ts` et la garde de l'étape 1 passent sans changement.
- Guide : un paragraphe sur le menu « Plus » au chapitre 4.

## Fichiers attribués (seuls modifiables)

**Étape 1**

- `tests/e2e/helpers/onglets-projet.ts` (nouveau)
- `tests/unit/onglets-projet-garde.test.ts` (nouveau)
- `docs/chantiers/ONGLETS-PLUS.md`

**Étape 2**

- `src/renderer/features/projects/tab-bar/**` (nouveaux : règle pure, composant de la barre, mesure de place)
- `tests/unit-web/onglets-plus-*.test.ts`
- `tests/e2e/onglets-plus*.spec.ts`
- `tests/e2e/helpers/onglets-projet.ts` (seulement pour lire le menu et le trait ; ses deux fonctions gardent leur forme)
- `docs/chantiers/ONGLETS-PLUS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal) — étape 2

- `src/renderer/styles.css` : un bloc nouveau, à la fin du fichier, commenté `/* ONGLETS-PLUS */`. Classes nouvelles
  seulement (par exemple `.tab-bar`, `.tab-bar-more`, `.tab-bar-measure`, `.tab-bar-trait`), couleurs par les variables
  existantes (aucune couleur en dur : le thème sombre suit). Les règles existantes `.tabs`, `.tab`, `.tab-groups`,
  `.tab-group-label`, `.tab-group-next` (l. 399-406) ne sont pas modifiées.
- `docs/guide/04-projets-vues.md` : un paragraphe nouveau après celui des six familles (l. 18-25), « Le menu Plus ».
  Aucune phrase existante modifiée.

## Passages bornés

**Étape 1** (zones closes à la base ; la coordination accorde le passage, Demande 1)

- `tests/e2e/**/*.spec.ts` : seulement (a) un clic ou une attente sur un onglet de la barre du projet
  (`getByRole('tab', { name })` ou l'aide locale `tab(page, n)`) remplacé par `await ongletProjet(page, nom)` ; l'aide
  étant asynchrone, **chaque appel** d'une aide locale `tab(…)` change (l'aide locale est supprimée, pas réécrite en une
  ligne) ; (b) une assertion d'absence d'un onglet du projet (`toHaveCount(0)`, `not.toBeVisible`, `toBeHidden`)
  remplacée par une absence dans `ongletsProjet(page)`, sinon elle deviendrait vraie sans rien prouver une fois l'onglet
  rangé ; (c) une liste `page.getByRole('tab')` ou `.tab-group-label` de la barre du projet remplacée par
  `ongletsProjet(page)`, avec la liste réelle relevée au lancement ; (d) l'import de l'aide. Aucune autre ligne. Les onglets
  d'autres barres (Studio, réunion — dont `ux-mon-travail-liste.spec.ts` l. 200 —, portefeuille, comptes, préférences) ne
  sont pas touchés.
- Coût : **environ 160 fichiers e2e** (relecture D-260 ; 254 fichiers contiennent `getByRole('tab'`, dont 26 ont une aide
  locale sur « Rubriques du projet »). Refaire le `grep` au lancement et écrire au journal la commande, le nombre et la
  liste.
- Ne touche aucun fichier qu'un chantier actif modifie au lancement (vérifier par
  `node scripts/controle/check-overlaps.mjs --statique`) : le mettre en Demande ; ces fichiers adoptent l'aide par la
  session qui les tient (règle livrée, Demande 3).

**Étape 2**

- `src/renderer/components/ui.tsx` (zone COORD) : ajouter le mot `export` devant `function useTabNav` (l. 368) et devant
  `function TabPanel` (l. 399). Rien d'autre : `Tabs`, `TabGroups` et `nextTabKey` ne changent pas (CH-12).
- `src/renderer/features/projects/ProjectPage.tsx` (zone COORD, `ERGO.ecran-projet`) : l. 18, retirer `TabGroups` de
  l'import et importer le composant de `./tab-bar/` ; l. 309 et l. 342, remplacer la balise `TabGroups` par ce composant,
  avec les mêmes propriétés (`label`, `groups`, `active`, `onChange`, `panelClassName`, enfants). Rien d'autre : `groups`,
  `active`, `setTab`, `showTab`, `rememberNavTab` et le calcul de `active` (l. 232-252) restent tels quels.
- `src/renderer/features/projects/projectNavAdapter.ts` (zone COORD) : dans `moduleTabGroupKey`, une ligne
  `if (tab.key === 'diagrams') return 'documents';` à côté de celle de `'documents'` (décision D-260 : l'onglet « Schémas »
  rejoint la famille Documents). Rien d'autre. *(Corrigé par l'orchestrateur au moment A, D-261.)* La forme d'abord écrite
  (`group: 'documents'` dans `features/diagrams/index.tsx` et `if (group === 'documents')`) ne passe pas le contrôle des
  types : `ProjectTabGroup` (`src/renderer/features/types.ts` l. 43) n'a pas de valeur `'documents'`, et l'en-tête de
  `projectNavAdapter.ts` dit que ce type partagé ne change pas, la correspondance étant faite dans l'adaptateur (comme pour
  `meetings` et `documents`, par la clé). Donc **aucun passage** sur `features/diagrams/index.tsx` ni sur `types.ts`. Les
  listes d'onglets attendues des e2e (`tranche1`, `ux-six-familles`) suivent ce rangement, par l'aide commune.
- Numéros de ligne relevés le 2026-11-19 : à vérifier au lancement.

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

## Précisions pour ONGLETS-PLUS

**État vérifié dans le code (arbre `wt-g54`, produit assemblé D-258 et D-259).**

- `TabGroups` (`src/renderer/components/ui.tsx`, l. 457-500) rend une seule `div.tabs.tab-groups` `role="tablist"` : les
  intitulés de famille sont des `span` `aria-hidden`, les onglets des `button role="tab"`. La navigation vient de
  `useTabNav` (l. 368-396 : tabindex mobile, flèches gauche et droite, Origine, Fin, `nextTabKey` l. 354) et le panneau de
  `TabPanel` (l. 399). `.tab-groups` porte `flex-wrap: wrap; overflow: visible` (`styles.css` l. 403), `.tabs` porte
  `flex-wrap: wrap; overflow-x: auto` (l. 399) : la barre passe à la ligne.
- `ProjectPage.tsx` : `projectNavGroups` (l. 237-246), `active` (l. 251, repli sur le premier onglet), mémoire UI-10
  (`rememberedNavTab` l. 122, `rememberNavTab` l. 250-252, `navScopeChanged` l. 222-224), `showTab` (l. 147-149,
  `SCREEN_TABS` l. 50), `showView` (l. 150-152), balise `TabGroups` l. 309-342. `TabGroups` sert aussi `MeetingView.tsx`
  (l. 164) : il ne doit pas changer.
- `projectNavAdapter.ts` range les onglets en familles (`projectNavGroups`, une seule règle) : la nouvelle règle **reçoit**
  ses groupes, elle ne refait pas le rangement.
- Fenêtre du produit : 1280×840, minimum 960 (`src/main/main.ts` l. 273-276) ; barre latérale 256 px (`--sidebar`).
  L'ouvrier Windows ramène la fenêtre à 1008×663. Place utile de la barre : environ 990 px à 1280, environ 720 px à 1008.
  La méthode simple avec tous les modules compte plus de 20 onglets et 7 familles.
- Le menu existant `MenuButton` (`src/renderer/components/Menu.tsx`) fait déjà Entrée, Espace et Bas pour ouvrir, Haut, Bas,
  Origine, Fin, Échap (rend le focus au bouton), Tab, clic ailleurs, liste flottante (`floating`), séparateurs
  (`separatorBefore`). Réutilise-le tel quel, **avec `floating`** (CH-12) ; ne le modifie pas.

**Étape 2 — règle et composant (réponses du 2026-11-20 appliquées).**

- *Règle pure, sans DOM.* Signature : `(groupes, actif, largeursOnglets, largeursIntitules, largeurTrait, largeurPlus,
  place) → { barre, plus }`. `barre` donne les familles visibles dans l'ordre des familles, chacune avec son en-tête
  (`intitule` ou `trait`) et ses onglets ; `plus` donne les onglets rangés dans l'ordre des familles.
- *Gloutonne, dans l'ordre de priorité* (Q3) : (1) l'onglet ouvert ; (2) « Tableau de bord » ; (3) les vues de travail
  (Liste, Kanban…) ; (4) « Réunions » ; (5) « Documents » ; (6) « Fiche projet » ; (7) « Étapes et jalons » ;
  (8) « Historique » ; (9) le reste dans l'ordre d'affichage. Chaque onglet ajouté coûte sa largeur, plus l'en-tête et le
  séparateur de sa famille **dès son premier onglet visible**. La place réservée à « Plus » compte dès qu'un onglet reste
  dehors. **Choix : la règle s'arrête au premier onglet qui ne tient pas** (elle ne le saute pas). Raison : le propriétaire
  a dit « tant que ça tient sur la ligne » ; s'arrêter garde la promesse qu'aucun onglet moins prioritaire n'est visible
  quand un plus prioritaire est rangé, et le résultat reste prévisible d'une largeur à l'autre.
- *Trait à la place des intitulés* (Q2). La règle essaie d'abord avec les intitulés ; si au moins un onglet reste dehors,
  elle refait le calcul avec un trait pour **toutes** les familles (pas de mélange). Le trait est `aria-hidden`, comme
  l'intitulé aujourd'hui, et porte la famille en attribut pour l'aide d'essai.
- *Affichage.* Les onglets gardés s'affichent dans l'ordre des familles, pas dans l'ordre de priorité. Choisir un onglet
  dans « Plus » le rend actif donc visible ; il peut en pousser un autre dans « Plus » : c'est voulu, et essayé.
- *Composant.* Une seule liste `role="tablist"` (onglets visibles), puis le bouton « Plus » **hors** de la liste.
  `useTabNav` reçoit **les seules clés visibles**. Copies de mesure hors de `listRef`, sans `id` ni `data-tab`, sans `role`,
  `aria-hidden="true"`, `inert`, hors écran : jamais dans `getByRole('tab')`. Mesurer les copies, pas la barre rendue (pas
  de boucle). `ResizeObserver` sur le conteneur, recalcul quand la police est chargée, `useLayoutEffect`. Sans mesure
  (rendu statique) : tous les onglets dans la liste, pas de « Plus ». Le recalcul ne change ni `active` ni la mémoire.
- *Menu « Plus ».* Texte visible « Plus (N) ▾ » ; nom lu « Plus (N) : onglets rangés » (il contient le « Plus (N) »
  visible). Entrées dans l'ordre des familles, un séparateur entre deux familles ; nom d'une entrée = libellé exact de
  l'onglet. Absent quand tout tient. Choisir une entrée appelle le même `onChange(clé)` qu'un clic (garde UI-02 comprise).
  Focus après un choix : sur l'onglet ouvert, posé après le rendu (le menu rend d'abord le focus au bouton) ; si la garde
  UI-02 s'ouvre puis est annulée, le focus reste sur « Plus ».
- *Clavier.* `useTabNav` inchangé dans la liste ; Tab passe de la liste au bouton « Plus » ; les flèches ne sortent pas de
  la liste (W3C APG). Entrée et Espace gardent l'activation manuelle.
- *Liens directs et mémoire UI-10.* Rien à changer dans `ProjectPage` : `setTab(clé)` rend l'onglet actif, la priorité (1)
  le rend visible. Ne pas toucher aux clés (`tab:<clé>`, `view:<clé>`, clés nues).
- *Thème sombre.* Variables existantes seulement (`--border`, `--text-2`, `--primary`, `--surface-2`). Captures `shot()`
  claire et sombre à 1280 et 1008.
- *Aide d'essai à l'étape 2.* `ongletsProjet` lit la barre, le menu et, pour les familles, l'attribut de famille des
  en-têtes (intitulé ou trait) ; elle vérifie que barre + menu ne perdent aucun onglet. Ses deux fonctions gardent leur
  forme : aucun e2e adopté ne change.

**Inventaires et gardes.** Aucune table, aucune méthode d'API, aucun droit, aucune donnée nouvelle : rien à ajouter à
`src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
`tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts`,
`tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts`, `src/core/access/catalog.ts`
ni `src/backend/modules/backup/anonymize.ts`. La barre ne fait **aucune** lecture : aucun appel par `call`. Ne touche pas
`src/backend/modules/backup/**`, `src/renderer/features/backup/**` ni les essais d'anonymisation (`ia-anon-*`) tant qu'un
autre chantier les modifie.

**Pièges.**

- Un onglet rangé n'est plus trouvé par `getByRole('tab')` : une assertion d'absence deviendrait vraie sans rien prouver
  (passage borné (b) de l'étape 1).
- La mesure ne doit pas boucler (mesure → rendu → mesure) : mesurer les copies hors écran.
- Une famille sans onglet visible n'affiche ni intitulé, ni trait, ni séparateur.
- La copie partielle (`project.copy`) a peu d'onglets : pas de « Plus » attendu à 1280 ; garder l'essai a5 et copie verts.
- Un chantier lancé après l'étape 1 qui écrit `getByRole('tab', …)` sur la barre du projet est refusé par la garde : la
  règle doit lui avoir été livrée (Demande 3).

## Relance D-267 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd`. Rien n'est construit ici. **Niveau 2.**
Deux points : M1 (focus en attente, ouvert au registre) et l'essai `fin-b1` instable sous charge (D-266, « `fin-b1` et
`conn-m365-ecrans` instables sous charge »). *(Orchestrateur, moment A, D-267.)*

**UC** : aucun UC métier ; ergonomie de l'écran du projet (UI-02 garde, UI-04 clavier). *(Orchestrateur, moment A, D-267.)*

### M1 — focus après un choix dans « Plus »

- **Constat (vérifié sur `2b85a2cd`)** : `src/renderer/features/projects/tab-bar/ProjectTabBar.tsx`. Un choix du menu « Plus » remplit
  `focusApresChoix` (`onSelect`, l. 166-169) ; l'effet l. 149-155 pose le focus quand `active` devient l'onglet voulu. Le menu
  appelle `onClose` (l. 209-211) **avant** `onSelect` : `onClose` remet `focusApresChoix` à zéro, puis `onSelect` le remplit de
  nouveau. Si la garde UI-02 s'ouvre et que la personne l'annule, `active` ne change pas, la valeur reste en attente, et le focus
  **saute plus tard** sur cet onglet, le jour où il devient actif par un autre chemin (clic dans la barre, lien direct).
  *(Orchestrateur, moment A, D-267.)*
- **À corriger** : une valeur en attente ne survit pas à un choix non abouti. Par exemple : l'effet efface la valeur dès le rendu
  qui suit le choix quand `active` n'est pas l'onglet voulu, ou `onChange` dit si le changement a eu lieu. Choix de la session,
  sans changer le comportement de la fiche (« si la garde UI-02 s'ouvre puis est annulée, le focus reste sur « Plus » »).
  *(Orchestrateur, moment A, D-267.)*

### Essai `fin-b1` instable sous charge

- **Constat (vérifié)** : l'aide `tests/e2e/helpers/onglets-projet.ts`, dans `toPass` (l. 88-119, délai `ATTENTE_ONGLET_MS`
  15 s, l. 53), clique l'onglet (l. 98) et l'entrée du menu (l. 118) par `click()` **sans délai propre** ; `playwright.config.ts`
  n'a pas d'`actionTimeout` : sous charge, un clic peut attendre au-delà de `toPass`. Seule l'attente l. 104 est bornée à 2 s. Le
  message d'erreur (l. 120-127, et la phrase `SEULEMENT_BARRE` l. 56-58) ne liste que les onglets de la barre, pas les entrées du
  menu « Plus ». *(Orchestrateur, moment A, D-267.)*
- **À faire** : `click({ timeout: 2_000 })` aux deux clics dans `toPass`, pour que chaque tour reste court et relise la barre ; le
  message d'erreur liste aussi les entrées du menu « Plus ». *(Orchestrateur, moment A, D-267.)*
- Rejouer **une fois** `tests/e2e/fin-b1-cout-references.spec.ts` sous charge (pendant un autre e2e ou une construction), **avec la
  trace** (`--trace on`), **avant** la correction, pour confirmer la cause ; lire la trace et l'écrire au journal. Si la cause n'est
  pas l'aide, ne rien corriger à l'aveugle : le dire. **Ni tolérance, ni retentative** (pas de `retries`, pas de délai allongé).
  *(Orchestrateur, moment A, D-267.)*

### Fichiers attribués et passages bornés

- Fichiers du chantier : `src/renderer/features/projects/tab-bar/ProjectTabBar.tsx` (l. 149-170 et 209-211 seulement),
  `tests/e2e/helpers/onglets-projet.ts` (l. 53-58 et 86-127 seulement ; les deux fonctions gardent leur forme),
  `tests/unit-web/onglets-plus-*.test.ts`, `tests/e2e/onglets-plus*.spec.ts`, cette fiche. Aucun passage sur un autre fichier ;
  `fin-b1-cout-references.spec.ts` est **rejoué**, pas modifié. *(Orchestrateur, moment A, D-267.)*
- Contrats partagés : aucun. *(Orchestrateur, moment A, D-267.)*

### Essais attendus

- Rouge d'abord : essai d'écran (ou e2e `onglets-plus`) — choix dans « Plus », garde UI-02 annulée, puis l'onglet rendu actif par la
  barre : le focus ne doit pas sauter ; aujourd'hui il saute. *(Orchestrateur, moment A, D-267.)*
- Puis verts : `onglets-plus*` (unit-web et e2e), `tests/unit/onglets-projet-garde.test.ts`, `fin-b1-cout-references`, et trois e2e
  qui emploient le menu « Plus » au choix de la session. *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois)** : (1) l'effacement ajouté pour M1 retiré ; (2) `onClose` qui n'efface plus rien ; (3) `click()`
  sans délai rétabli dans l'aide : un essai de l'aide (page de l'essai où le premier clic est bloqué, par exemple un calque posé sur
  l'onglet, retiré seulement quand l'aide relit la barre au tour suivant, par exemple à l'appel suivant de `count()` ou à l'ouverture du
  menu) montre que le tour suivant de `toPass` constate le clic bloqué et réussit ; sans le délai de 2 s, le premier clic reste bloqué
  au-delà des 15 s de `toPass` et l'essai rougit, sans attente minutée ; (4) message d'erreur
  sans les entrées du menu « Plus ». *(Orchestrateur, moment A, D-267.)*

**Règles de la session (D-267)** *(Orchestrateur, moment A, D-267.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

### Chevauchements

- BAO-22 (CH-147) a modifié `tests/e2e/onglets-plus.spec.ts` l. 37 ; rien d'autre de commun. *(Orchestrateur, moment A, D-267.)*

## Demandes au coordinateur

1. **Registre (C1).** `ERGO.ecran-projet` est tenue par COORD. Écrire avant le lancement : soit le transfert d'une
   sous-fonction (proposition : `ERGO.ecran-projet.barre-plus`, « barre du projet sur une ligne, menu Plus, aide d'essai
   commune », responsable ONGLETS-PLUS, état `prévu`), soit un passage borné nommé au registre pour `ProjectPage.tsx`,
   `ui.tsx` et les e2e de l'étape 1. Citer D-260.
2. **Document commun (étape 1).** Choisir où écrire la règle « un e2e n'ouvre ni ne liste un onglet du projet que par
   `ongletProjet` / `ongletsProjet` (`tests/e2e/helpers/onglets-projet.ts`) ; la garde `tests/unit/onglets-projet-garde.test.ts`
   le vérifie ». Proposition : `docs/DEVELOPMENT.md` (section des essais e2e).
3. **Livraison (moment B).** Livrer cette règle à chaque session active dont les e2e touchent la barre du projet, avec
   preuve dans `docs/coordination/LIVRAISONS.md`, dès l'intégration de l'étape 1 ; et recopier la consigne dans leurs
   fiches (P-9).
4. **Fichiers des chantiers actifs.** Les e2e qu'un chantier actif modifie au lancement ne sont pas adaptés ici ; leur
   liste sera écrite au journal : à faire adopter par leurs sessions avant l'intégration de l'étape 1, sinon la garde est
   rouge à l'intégration.
5. **Onglet « Schémas ».** `features/diagrams/index.tsx` ne déclare pas de `group` : l'onglet tombe dans la famille de
   repli « Suivi ». **Décidé par la coordination (D-260)** : il est rangé dans la famille **Documents**, à l'étape 2 de ce
   chantier (passage borné ci-dessus, « Étape 2 »).

6. **`bao13-modeles-livrables.spec.ts` l. 91 (étape 2, ouverte le 2026-11-20).** L'essai clique
   `[role="tab"][data-tab="view:documents"]` (exception écrite de la garde, raison « Étape 2 : vue de travail, toujours
   visible (priorité 3) »). Constat de l'étape 2 : sur la méthode hybride, la famille Travail compte **9 vues** (Carnet,
   Tableau des tâches, Itérations, Versions, Actions, Tableau des actions, Planning, Calendrier, Décisions) ; à 1280×813,
   8 onglets tiennent (Tableau de bord + 7 vues, relevé par une sonde e2e non commitée). La vue « Documents » (famille
   Documents) est donc dans « Plus » sous **toute** lecture de l'ordre Q3, et l'essai est rouge (`locator.click` : 30 s).
   Il passe sur la base `a8d14f0`. `ongletProjet` ne peut pas la viser : deux onglets s'appellent exactement « Documents »
   (la vue et le module). Fichier hors de mes attributions, non touché. Propositions, au choix de la coordination :
   (a) une option `cle` (valeur `data-tab`) ajoutée à `ongletProjet` pour les onglets homonymes, puis `bao13` l. 91 →
   `await ongletProjet(page, 'Documents', { cle: 'view:documents' })` et l'exception retirée de la garde ; (b) le libellé
   de la vue changé dans la méthode hybride (décision métier : question 4). Dans les deux cas, la raison de l'exception
   `bao13` de la garde est à corriger (elle n'est plus vraie).
7. **Garde, raison de l'exception `ux-garde-sortie`** (« l'essai est à revoir avec la barre ») : revu à l'étape 2, sans
   changement du fichier : `.first()`, `.nth(1)` et `.last()` de `[role="tablist"] [data-tab]` désignent les onglets
   **visibles** (la liste ne contient qu'eux, les copies de mesure n'ont ni rôle ni `data-tab`) ; Fin va au dernier
   visible, comme l'essai l'attend, et `ux-garde-sortie` passe (journal). Phrase de la raison à mettre à jour par la
   coordination (fichier de la garde hors de mes attributions à l'étape 2).

## Questions au propriétaire

Questions 1 à 3 répondues le 2026-11-20 (D-260), mot pour mot ; question 4 répondue (D-264, D-265) :

1. **Répondue.** « Menu « Plus » de la barre d'onglets : la relecture montre qu'il est plus gros que prévu. Environ 160
   essais automatiques cliquent un onglet qui pourrait passer dans « Plus », et les chantiers en cours devront suivre une
   règle nouvelle. Comment procéder ? » → « En deux temps (Recommandé) » : « D'abord une petite aide d'essai partagée,
   intégrée seule (les autres chantiers l'adoptent tout de suite) ; ensuite la barre avec le menu « Plus ». »
2. **Répondue.** « Quand la place manque (écran de portable), garde-t-on les intitulés des familles d'onglets (Travail,
   Pilotage…) au-dessus des onglets ? » → « Trait à la place (Recommandé) » : « Sur un écran étroit, l'intitulé de famille
   devient un simple trait : environ deux onglets de plus restent visibles. »
3. **Répondue.** « Quels onglets restent visibles en priorité dans la barre, le reste allant dans « Plus » ? » → « Ordre
   proposé (Recommandé) » : « Onglet ouvert, puis Tableau de bord, vues de travail (Liste, Kanban…), Réunions, Documents,
   Fiche projet, Étapes et jalons, Historique, puis le reste, tant que ça tient sur la ligne. »

4. **Répondue (D-264, D-265) et transférée à la fiche** `docs/chantiers/METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md` : D-264 « Renommer la vue (Recommandé) », puis D-265 « Partout, en un lot (Recommandé) » (vue « Registre des documents » dans une version nouvelle de chaque méthode de la bibliothèque). *(Orchestrateur, moment A, D-265, après relecture.)* Texte d'origine : « Un projet sur la méthode hybride a deux onglets qui s'appellent tous deux
   « Documents » (la vue de la méthode qui liste les éléments Document, et le module Documents). Dans le menu « Plus », on
   voit alors deux entrées « Documents » identiques. Que préférez-vous ? » Propositions : (A, recommandée) renommer la vue
   de la méthode hybride, par exemple « Registre des documents » (comme « Registre des réunions ») ; (B) garder les deux
   noms et laisser l'ordre de la barre les distinguer. Dans l'ordre de priorité, « Documents » (rang 5) est appliqué au
   **module** Documents, par sa clé ; une vue homonyme suit le reste (choix provisoire de la session, écrit dans
   `tab-bar/regle.ts`).

Le menu « Plus » ne montre pas le nom des familles : un séparateur entre familles (le menu partagé ne sait pas afficher un
titre de groupe). Proposition du moment A gardée, non contestée.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-20 — fiche corrigée après la relecture indépendante et les réponses du propriétaire (D-260) : mission découpée en
  deux étapes (aide d'essai d'abord, intégrée seule ; barre ensuite) ; coût réel ≈ 160 fichiers e2e ; listes de
  `tranche1` et `ux-six-familles` = liste réelle relevée au lancement (après `6e7ed88a`) ; pas d'essai `.test.tsx` ;
  règle gloutonne qui s'arrête au premier onglet qui ne tient pas ; trait à la place des intitulés ; ordre de priorité
  confirmé ; focus après choix et garde UI-02 ; nom lu du bouton ; zoom 125 % et copie partielle ; demandes de registre,
  de document commun, de livraison et sur « Schémas ».

### Étape 1 — 2026-11-20 (session `claude/onglets-plus-aide-essai`, depuis `claude/scr-integration` `63d001d9`)

Décision confirmée : D-260 (« En deux temps »), sous-fonction `ERGO.ecran-projet.barre-plus` au registre. Résultats
vérifiés ci-dessous ; aucun fichier de `src/` modifié (`git diff --name-only 63d001d -- src` : 0) ; `docs/DEVELOPMENT.md`
non touché (Demande 2, coordination).

**Fichiers changés.** `tests/e2e/helpers/onglets-projet.ts` (nouveau), `tests/unit/onglets-projet-garde.test.ts`
(nouveau), cette fiche, et 169 e2e adaptés (passage borné (a) à (d), liste plus bas).

**Aide.** `ongletProjet(page, nom, { exact? })` : attend l'onglet dans la liste « Rubriques du projet » (ou le bouton
« Plus »), clique l'onglet ou, s'il n'est pas dans la barre, ouvre « Plus » et choisit l'entrée `menuitem` de même nom,
puis attend `aria-selected="true"`. `ongletsProjet(page)` : `{ famille, onglets }[]` lu dans l'ordre de la barre, sans
rien activer ni attendre (barre absente → `[]`, comme un `count()` direct) ; l'attente passe par `expect.poll(…)` dans
l'essai. Limite : la branche « menu Plus » n'est pas éprouvée (le menu n'existe pas encore) ; `ongletsProjet` lève une
erreur explicite si un bouton « Plus » apparaît, sa lecture revient à l'étape 2.

**Formes adoptées.** Clic → `await ongletProjet(page, nom[, { exact: true }])` ; présence (`toBeVisible`) →
`expect.poll(() => noms).toContain(nom)` ; absence (`toHaveCount(0)`) → `expect.poll(() => noms).not.toContain(nom)`
(nom non exact : sur les noms joints, pour garder la recherche partielle d'origine) ; attente de la barre →
`expect.poll(() => familles.length).toBeGreaterThan(0)` ; listes → `ongletsProjet(page)` ; aides locales supprimées
(`tab(page, n)` dans 11 fichiers, `documentsTab`, `meetingsTab`, `reunions`, `moduleTab`, variables `tablist`/`tabs`).
Gardées telles quelles, admises par la garde : les assertions de l'onglet **ouvert** (`aria-selected="true"`,
`selected: true`), car l'onglet ouvert restera toujours visible (étape 2, priorité 1) et un clic retirerait la preuve
d'un lien direct.

**`tranche1` et `ux-six-familles`.** Comparent `ongletsProjet(page)` à la liste réelle relevée au lancement (passage de
l'essai le 2026-11-20 sur ce produit, même ordre aplati que la liste précédente) : vierge = Synthèse [Tableau de bord] ·
Travail [Liste, Kanban, Calendrier] · Pilotage [Points d’avancement, RAID, Analyses, Dépendances, Sondages] · Documents
[Documents] · Projet [Fiche projet, Historique, Éléments supprimés, Imports] · Suivi [Schémas, Communications] ; simple
1.6.0 = la même avec Travail [Actions, Kanban, Planning, Calendrier, Décisions] et Réunions [Réunions, Registre des
réunions]. À l'étape 2, « Schémas » passe dans Documents (D-260) : ces deux listes changeront avec lui.

**Recherche au lancement.** `grep -rlE "getByRole\(['\"]tab['\"]" tests/e2e --include=*.ts | wc -l` → **254** fichiers ;
`grep -rlE "Rubriques du projet|tab-group-label" tests/e2e | wc -l` → **29**. La garde, sur l'arbre non adapté, refuse
**678 lignes dans 220 fichiers** (sortie gardée, rouge d'abord). Les libellés comptés suivent le code : déclarations
`projectTabs` de `src/renderer/features/*/index.tsx` (constante comprise, ex. `RESOURCES_TAB_LABEL` → « Ressources »,
attrapée par le contrôle « un libellé par entrée »), onglets de `projectNavAdapter.ts`, vues de `BUILTIN_METHODS` et
`METHOD_LIBRARY`. Limite : un nom de vue créé dans un essai (Studio, ex. « Kanban bis ») n'est pas dans la liste.

**Garde.** `tests/unit/onglets-projet-garde.test.ts` refuse `getByRole('tablist', { name: 'Rubriques du projet' })`,
`.tab-group-label`, `getByRole('tab', { name: <libellé du projet> })` (chaîne ou expression régulière) et les listes
`getByRole('tab')` lues d'un bloc. Rouge d'abord (678 lignes), verte après adoption (4 essais sur 4). Mutations tuées (une
à la fois sur `phases.spec.ts`, puis remis) : clic direct réintroduit, aide locale `tab(…)` réintroduite,
`.tab-group-label` réintroduit, absence directe `toHaveCount(0)` réintroduite : chaque fois 1 essai rouge, la ligne
nommée. Exceptions écrites (fichier, nombre exact, raison) : autres barres (Studio `dashboard`, `sm09`, `sm23`, `sm30`,
`w3-2` ; réunion `meetings` ×5, `w3-1`, `w3-3` ×2, `ux-mon-travail-liste` ; portefeuille `portfolio`,
`portfolio-export-vsdx`, `bao17-feuille-de-route`) et `ux-garde-sortie` ×2 (clic « Actions » qui doit ouvrir la garde
UI-02 sans changer d'onglet : `ongletProjet` ne convient pas). Ces deux derniers cas ont été trouvés par la série e2e
« après » (premier passage rouge), puis remis au clic d'origine et inscrits.

**e2e laissés aux chantiers actifs (Demande 4)** — liste `EN_ATTENTE_CHANTIERS_ACTIFS` de la garde, tolérée tant que la
ligne existe (un essai vérifie qu'elle sert encore) ; actifs relevés au registre (état « actif ») et leurs fichiers
attribués, `check-overlaps --statique` : « aucun chevauchement trouvé ». BAO-7 : `bao-7-meteo.spec.ts`; BAO-10 : `bao10-marches.spec.ts`; BAO-12 : `bao12-plan.spec.ts`, `bao12-raci.spec.ts`, `bao12-registre-carte.spec.ts`, `bao12-reprise.spec.ts`; BAO-14 : `bao14-recette.spec.ts`; BAO-19 : `bao19-burndown.spec.ts`, `bao19-sprints.spec.ts`; BAO-21 : `bao21-mentions.spec.ts`; BAO-22 : `bao22-analyses.spec.ts`; BAO-26 : `bao26-jalons.spec.ts`, `bao26-trois-points.spec.ts`; BAO-4 : `bao4-temps.spec.ts`; BAO-5 : `bao5-ressources.spec.ts`; BAO-8 : `bao8-budget-complet.spec.ts`; BAO-9 : `bao9-envoi-courriel.spec.ts`; BAO-15 : `changements-fins.spec.ts`, `changements.spec.ts`; SD : `documents-dossier-partage.spec.ts`, `documents-exemple.spec.ts`, `documents-export-pdf.spec.ts`, `documents-export-vues.spec.ts`, `documents-macros.spec.ts`, `documents-one.spec.ts`, `documents-pdf.spec.ts`, `documents-pieces.spec.ts`, `documents-xlsb.spec.ts`, `documents.spec.ts`, `sync-capacites.spec.ts`; EDITEUR : `editeur-description.spec.ts`, `editeur-liens.spec.ts`; COORD — aide `tests/e2e/helpers/*.ts`, hors du passage borné de l’étape 1 (seuls les `*.spec.ts`) : `helpers/t6-colonnes.ts`, `helpers/tl2-menus.ts`; IA-REF : `ia-ref-champ-reference.spec.ts`; PIL : `pil-boutons-droits.spec.ts`, `pil-champ-personne.spec.ts`, `pil-voir-tout.spec.ts`; AP : `providers-assistant-projet.spec.ts`, `providers-assistants-accord.spec.ts`, `providers-meeting-source.spec.ts`, `providers.spec.ts`; BAO-11 : `raid-decisions.spec.ts`, `raid-revue.spec.ts`, `raid.spec.ts`; SCHEMAS : `schemas-t2b-tache.spec.ts`, `schemas-t3-procedure.spec.ts`, `schemas-t4-exports.spec.ts`. **À adopter par ces sessions avant
l'intégration, puis la coordination vide la liste ; sinon la garde est rouge.** Les deux aides `helpers/*.ts` sont hors
du passage borné (seuls les `*.spec.ts`) : à faire par la coordination ou à accorder.

**Commandes et décomptes réels.**
- Début : `npm run typecheck` → 0 erreur. Fin : `npm run typecheck` → 0 erreur ; `npm run lint:boundaries` →
  « Frontières d’architecture : conformes ».
- Garde : `npx vitest run tests/unit/onglets-projet-garde.test.ts` → avant : 1 échec, 3 réussis (678 lignes) ; après :
  4 réussis.
- e2e, `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers> --reporter=line`,
  par 4 lots. **Avant** (copie de `63d001d9`, 175 fichiers candidats) : lot 1 108 réussis, 2 ignorés ; lot 2 80
  réussis, 1 échec ; lot 3 114 réussis ; lot 4 113 réussis, 1 ignoré. **Après** (169 fichiers modifiés) : lot 1 108
  réussis, 2 ignorés ; lot 2 75 réussis, 2 échecs ; lot 3 108 réussis ; lot 4 112 réussis, 1 échec, 1 ignoré. Puis
  `portfolio-export-vsdx` et `ux-garde-sortie` corrigés (voir Garde) et rejoués : 2 réussis.
- Échec rouge **avant comme après**, autre cause, non corrigé : `meetings.spec.ts:17` (« strict mode violation » sur
  `getByLabel('Échéance')` dans la fiche, l. 199 : trois éléments, dont la section de répétition). Le planning
  `t8-planning-echelle-couloirs` n'est pas dans les fichiers adaptés : non joué. Aucun échec OneNote dans ces lots.
  *(Ajout de l'orchestrateur à l'intégration, D-261.)* Dans la relance 1 (journal `ecfb78d8`, ci-dessous), `meetings.spec.ts:17`
  est passé des deux côtés : son échec n'est pas reproduit ; intermittent ou lié au conteneur, cause non établie.

**e2e adaptés (169).** `a2-documents-premier-projet.spec.ts`, `a4-corbeille.spec.ts`, `a5-projet-corbeille.spec.ts`, `a5-restaurer-fiche.spec.ts`, `a5b-fiche-supprimee.spec.ts`, `access-consequences-reach.spec.ts`, `access.spec.ts`, `ap-t15-donnees-ia.spec.ts`, `aud-3-communications.spec.ts`, `audit-audio-interruption.spec.ts`, `audit-formats.spec.ts`, `b1-visionneuse.spec.ts`, `b2-modeles-champs.spec.ts`, `b3-reprise.spec.ts`, `b4-reprise-autre.spec.ts`, `bao-6-graphiques.spec.ts`, `baselines-cost.spec.ts`, `baselines.spec.ts`, `budget-import.spec.ts`, `c1-compte-rendu-choix.spec.ts`, `c2-moteur-reel.spec.ts`, `c2-transcription.spec.ts`, `cal-cadence-jours.spec.ts`, `cal-charge-jours.spec.ts`, `cal-charge-pret.spec.ts`, `cal-echeances-jours.spec.ts`, `cal-gestes-jours.spec.ts`, `cal-planning-comptes.spec.ts`, `cal-planning-references.spec.ts`, `checklist.spec.ts`, `cockpit.spec.ts`, `communications.spec.ts`, `conn-m365-ecrans.spec.ts`, `connectors.spec.ts`, `copie-partielle.spec.ts`, `corr-audit-47-kanban.spec.ts`, `corr-course-compte.spec.ts`, `corr-t12-reprise.spec.ts`, `d1a-kanban-ordre.spec.ts`, `d1b-kanban-colonnes.spec.ts`, `d234-changement-dossier.spec.ts`, `d2a-kanban-etiquettes-filtres.spec.ts`, `d2b-kanban-commentaires-pieces.spec.ts`, `d3-kanban-terminee.spec.ts`, `f3b-fin-de-pret.spec.ts`, `f3b-pret-confirmation.spec.ts`, `f3d-retour-lecture-seule.spec.ts`, `fin-b1-archivage.spec.ts`, `fin-b1-cout-references.spec.ts`, `fin-b1-editeur.spec.ts`, `fin-b1-objets-lies.spec.ts`, `fin-b1-roles.spec.ts`, `fin-b2-fournisseurs.spec.ts`, `fin-d-divergence-formats.spec.ts`, `finance-capacity-unit.spec.ts`, `finance.spec.ts`, `fmt-pptx-ecarts.spec.ts`, `fmt-pptx2-export-pdf.spec.ts`, `formats.spec.ts`, `forms.spec.ts`, `guide-captures.spec.ts`, `history-amont.spec.ts`, `ia-anon-etape1.spec.ts`, `ia-anon-etape2.spec.ts`, `ia-anon-etape3.spec.ts`, `ia-anon-etape4.spec.ts`, `ia-anon-relance2.spec.ts`, `ia-anon-voix.spec.ts`, `imports-profils.spec.ts`, `imports.spec.ts`, `kanban-scroll.spec.ts`, `klibre-kanban-colonnes.spec.ts`, `m1-mots-refus.spec.ts`, `meetings-invite.spec.ts`, `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings.spec.ts`, `migration.spec.ts`, `milestone-suggestion.spec.ts`, `module-data.spec.ts`, `partage-projet.spec.ts`, `phase-roles.spec.ts`, `phases.spec.ts`, `portfolio-export-vsdx.spec.ts`, `portfolio.spec.ts`, `project-form.spec.ts`, `proposals.spec.ts`, `recordings-micro.spec.ts`, `recordings.spec.ts`, `res-pers-personnes.spec.ts`, `res-pers2-suite.spec.ts`, `resilience.spec.ts`, `risks.spec.ts`, `rules.spec.ts`, `scr-seance-compte-rendu.spec.ts`, `sec2b-import-dossier.spec.ts`, `sm14-points.spec.ts`, `sm15-criticite.spec.ts`, `sm17-documents-attendus.spec.ts`, `sm19-modele-document.spec.ts`, `sm20-reunions-attendues.spec.ts`, `sm22-regles.spec.ts`, `sm26-changement-version.spec.ts`, `sm30-recette-principale.spec.ts`, `sm33-durees.spec.ts`, `stu-bibliotheque.spec.ts`, `stu-jalons.spec.ts`, `stu-migration-copie.spec.ts`, `studio-2.spec.ts`, `studio.spec.ts`, `t10-recherche-globale.spec.ts`, `t11-boutons.spec.ts`, `t11-echeance.spec.ts`, `t11-repetition.spec.ts`, `t12-comptes-limites.spec.ts`, `t12-echeances-comptes.spec.ts`, `t12-echeances.spec.ts`, `t4-archiver-cartes.spec.ts`, `t4-archiver-colonnes.spec.ts`, `t4-archiver-toutes.spec.ts`, `t4-colonne-accueil.spec.ts`, `t4-comptes-limites.spec.ts`, `t5-choisir-cartes.spec.ts`, `t5-comptes-limites.spec.ts`, `t5-copier-carte.spec.ts`, `t5-modeles.spec.ts`, `t6-comptes-limites.spec.ts`, `t6-copier-colonne.spec.ts`, `t6-glisser-colonnes.spec.ts`, `t6-repli-colonnes.spec.ts`, `t6-trier-colonne.spec.ts`, `t7-cases.spec.ts`, `t7-description.spec.ts`, `t7-listes.spec.ts`, `t8-comptes-limites.spec.ts`, `t9-copier-tableau.spec.ts`, `t9-exporter-projet.spec.ts`, `t9-favoris-recents.spec.ts`, `t9-imprimer-colonnes.spec.ts`, `t9-marques-comptes-limites.spec.ts`, `t9-modeles-tableau.spec.ts`, `tl1-tableau-libre-dates.spec.ts`, `tl1b-rappels-cartes.spec.ts`, `tl2-menus-droits.spec.ts`, `tl2-menus-tableau-colonne.spec.ts`, `tl3-comptes-limites.spec.ts`, `tl3-filtres-complets.spec.ts`, `tranche1.spec.ts`, `transition-scope.spec.ts`, `uc08-lecture-limitee.spec.ts`, `ux-charte-captures.spec.ts`, `ux-droits-sans-trace.spec.ts`, `ux-gains-rapides.spec.ts`, `ux-garde-sortie.spec.ts`, `ux-mon-travail-liste.spec.ts`, `ux-personnalisation.spec.ts`, `ux-six-familles.spec.ts`, `w3-1-parcours-sans-ia.spec.ts`, `w3-2-methode-personnalisee.spec.ts`, `w3-3-reunion-assistee.spec.ts`, `w3-4-a-sauvegarde-restauration.spec.ts`, `w3-4-b-incidents-espace.spec.ts`, `w3-4-d-fichier-projet.spec.ts`, `w3-5-equipe-deux-postes.spec.ts`, `w3-6-fournisseurs.spec.ts`, `w4-3-fenetres.spec.ts`, `w4-4-confirmations.spec.ts`, `w5-1-gardes-navigation.spec.ts`, `workflow-models.spec.ts`.

**Points ouverts.** Demande 2 (règle dans `docs/DEVELOPMENT.md`) et Demande 3 (livraison aux sessions actives) restent à la
coordination ; Demande 4 : liste ci-dessus. L'étape 2 n'est pas commencée.

### Étape 1 — relance 1 (2026-11-20, commit `21f6313b`, écrite par la relance 2)

La relance 1 a d'abord poussé son code sans journal (message du commit : « Série e2e « après » et journal à suivre dans le
commit suivant »). Ce qui suit est relevé dans `git diff 292d0a3 21f6313`. *(Correction de l'orchestrateur à
l'intégration, D-261, après relecture indépendante.)* Le journal de la relance 1 existe : elle l'a poussé dans `ecfb78d8`
pendant la relance 2, et la fusion `7a4156c6` l'a perdu (la fiche de la tête est celle de `7c10f8eb`). Il reste lisible
par `git show ecfb78d8:docs/chantiers/ONGLETS-PLUS.md`. Ses décomptes : série fixe de 174 fichiers, 426 réussis, 0 échec,
3 ignorés des deux côtés ; série de 91 fichiers, 217 réussis et 3 échecs des deux côtés (`editeur-description:491`, bouton
« Souligné », intermittent : rejoué seul, 7 sur 7 avant comme après) ; garde 6 sur 6. Il range à tort « Registre des
marchés » et « Actions détaillées » parmi les autres barres : ce sont des onglets du projet (voir « Intégration du commit
tardif » plus bas).

**Ce qu'elle a fait (résultat vérifié dans le diff).**
- Garde : refus nouveaux du nom en variable (`{ name }`, `{ name: nom }`, gabarit), de l'aide locale qui renvoie
  `getByRole('tab', …)` et du sélecteur `[role="tab"]` ; exceptions écrites nouvelles : `sm29-accessibilite` (`[role="tab"]`
  ×1, nom en variable ×2), `sm29-petit-ecran` et `sm09-frise-etapes` (nom en variable, Studio), `helpers/sm29-releves.ts`
  (relevé de page), `bao13-modeles-livrables` (deux onglets « Documents », `data-tab`), `providers-meeting-source`
  (« Propositions » de la réunion).
- `EN_ATTENTE_CHANTIERS_ACTIFS` réduite à `bao4-temps.spec.ts` (décision de l'orchestrateur, D-261 : les autres chantiers
  relevés n'ont plus de session ouverte) ; leurs e2e adaptés par le passage borné, avec les deux aides accordées
  `helpers/t6-colonnes.ts` et `helpers/tl2-menus.ts`.
- Aide : bouton « Plus » cherché dans le conteneur de la barre (`conteneurBarre`), menu lu par son `aria-controls`,
  attente par `toPass` sans limite propre.
- **Fichiers** : 64 (60 `*.spec.ts`, les deux aides accordées, l'aide commune, la garde) : `bao-7-meteo`, `bao10-marches`,
  `bao12-plan`, `bao12-raci`, `bao12-registre-carte`, `bao12-reprise`, `bao14-recette`, `bao19-burndown`, `bao19-sprints`,
  `bao2-arbre`, `bao21-mentions`, `bao22-analyses`, `bao26-jalons`, `bao26-trois-points`, `bao3-gantt`, `bao5-ressources`,
  `bao8-budget-complet`, `bao9-envoi-courriel`, `changements-fins`, `changements`, `documents-dossier-partage`,
  `documents-exemple`, `documents-export-pdf`, `documents-export-vues`, `documents-macros`, `documents-one`,
  `documents-pdf`, `documents-pieces`, `documents-xlsb`, `documents`, `editeur-description`, `editeur-liens`,
  `gantt-liens`, `ia-ref-champ-reference`, `pil-boutons-droits`, `pil-champ-personne`, `pil-voir-tout`, `plan-pdf-frise`,
  `providers-assistant-projet`, `providers-assistants-accord`, `providers-meeting-source`, `providers`, `raid-decisions`,
  `raid-revue`, `raid`, `schemas-t2-carte-reliee`, `schemas-t2-carte`, `schemas-t2b-tache`, `schemas-t3-procedure`,
  `schemas-t4-exports`, `sync-capacites`, `t8-calendrier-semaine`, `t8-liste-etiquettes`, `t8-planning-echelle-couloirs`,
  `t8-repartition-tableau-de-bord`, `tl1-tableau-libre-dates`, `tl3-filtres-complets`, `tl3b-export-choix`,
  `tl3c-export-vues`, `w3-1-parcours-sans-ia` (`.spec.ts`).
- **Défaut relevé par la relecture (B1)** : 21 clics sur d'autres barres remplacés par `ongletProjet` (corrigés par la
  relance 2, ci-dessous).

**I1 de la relecture de l'étape 1 — les 6 fichiers sortis de la série.** La série « avant » de l'étape 1 comptait 175
fichiers candidats, la série « après » les 169 fichiers modifiés : les deux séries n'étaient pas les mêmes. Cinq des six
fichiers sortis se retrouvent par le dépôt : les fichiers d'exception d'autres barres, non modifiés et donc absents de la
série « après » (`dashboard`, `sm09-frise-etapes`, `sm23-essai-scenarios`, `sm30-tests-a-e`, `bao17-feuille-de-route`) ;
le sixième ne se retrouve pas (la liste des 175 n'a pas été écrite). La relance 1 n'a laissé aucune comparaison sur une
même série. **La relance 2 la fait (ci-dessous)**, sur une série unique écrite fichier par fichier.

### Étape 1 — relance 2 (2026-11-20, depuis `21f6313b`)

Aucun fichier de `src/` (`git diff --name-only 63d001d -- src` : 0). `tests/e2e/bao4-temps.spec.ts` laissé en attente
(non touché).

**B1 — clics d'autres barres rétablis (21 lignes, 13 fichiers).** Chaque ligne revient **mot pour mot** à la base
`63d001d9` (`git diff 63d001d -- tests/e2e` ne montre plus aucune ligne sur ces libellés) : Studio, réglages de l'éditeur
de méthode (`DraftEditor.tsx` l. 54-65) : « Types d'éléments » ×8 (`raid:27`, `bao26-jalons:68`, `bao26-trois-points:50`,
`bao10-marches:198`, `bao12-registre-carte:55`, `bao19-sprints:60`, `changements:37`, `pil-champ-personne:54`),
« Étapes » (`pil-champ-personne:49`), « Modules » (`bao8-budget-complet:58`) ; portefeuille, « Charge partagée » ×3
(`pil-boutons-droits:123`, `sync-capacites:407`, `sync-capacites:456`) ; sous-onglets de « Parties prenantes »
(`StakeholdersTab.tsx` l. 205-209) : « Registre et carte » ×2 (`bao12-raci:171,190`), « Matrice RACI » ×3
(`bao12-raci:49,84,160`), « Plan de communication » ×3 (`bao12-raci:175`, `bao12-plan:52,95`).
**Recherche complète faite par la relance 2** : tous les appels `ongletProjet(<page>, '<libellé>')` de `tests/e2e`
(51 libellés distincts) comparés à `libellesProjet()` de la garde (75 libellés, lus dans le code) : hors de cette liste,
seuls les 21 ci-dessus. Les trois autres libellés absents de la liste sont des vues créées dans l'essai, donc des onglets
du projet (`Registre des marchés` : vue de l'exemple recommandé, `core/procurement/recommended.ts:189` ; `Idées` :
`t4-archiver-cartes:37` ; `Actions détaillées` : `documents-export-vues:42`). Les libellés partagés avec d'autres barres
(« Tableau de bord » ×36, « Dépendances » ×6, « Propositions » ×1) et les 11 noms en variable ont été relus un par un dans
leur contexte : tous visent la barre du projet.

**Aide (`tests/e2e/helpers/onglets-projet.ts`).** `toPass({ timeout: 15 000 })` (limite propre, au lieu du délai de
l'essai, 120 s) ; à l'échec, un message qui nomme l'onglet cherché, dit si la barre « Rubriques du projet » est absente ou
liste les onglets présents, et finit par « L'aide ne sert qu'à la barre du projet… ». Nom partiel qui désigne plusieurs
onglets : erreur **immédiate** qui les nomme (sans nouvel essai). Commentaire de `conteneurBarre` : aujourd'hui le
parent de la liste est tout le conteneur de la page du projet, **point à resserrer à l'étape 2** (conteneur propre à la
barre). Vérifié par un essai temporaire, non commité (`zz-aide-echecs.spec.ts`, joué puis retiré), sur le produit
construit : 1 réussi (31,8 s) ; sorties réelles :
- `ABSENTE 14996 ms : ongletProjet(« Kanban ») : après 15 s, la barre « Rubriques du projet » est absente de la page. L'aide
  ne sert qu'à la barre du projet…`
- `AUTRE BARRE 14183 ms : ongletProjet(« Types d'éléments ») : après 15 s, l'onglet cherché n'y est pas ; onglets
  présents : « Tableau de bord », « Actions », « Kanban », … « Communications ». L'aide ne sert qu'à la barre du projet…`
- `AMBIGU 17 ms : ongletProjet(« Ré ») : nom ambigu, 2 onglets de la barre du projet y répondent (« Réunions », « Registre
  des réunions ») ; préciser le nom ou passer { exact: true }.`
- puis `ongletProjet(page, 'Kanban', { exact: true })` réussit sur le même projet.

**Garde (`tests/unit/onglets-projet-garde.test.ts`).**
- B1 : `ongletProjet(<page>, '<libellé>')` refusé quand le libellé est dans `LIBELLES_AUTRES_BARRES`. C'est une liste
  écrite et bornée (40 au plus), relevée dans le code : Studio (`DraftEditor.tsx`, `mots-methodes.ts`, `TrialPanel.tsx`),
  portefeuille, parties prenantes, réunion, comptes, aide, espace d'équipe. Chaque entrée porte son fichier. Un essai
  vérifie que le libellé y est encore écrit et qu'il n'est pas devenu un onglet du projet. Les libellés partagés avec la
  barre du projet (« Tableau de bord », « Dépendances », « Cartes », « Propositions ») n'y sont pas : la garde ne peut pas
  les départager, et c'est l'aide qui échoue alors vite et nommément.
- I1 : refus de `[data-tab`, `[role="tablist"]` (ou `[role=tablist]`) et `getByRole('tablist')` sans nom (sans options,
  ou options sans `name`). Exceptions écrites et bornées : `ux-garde-sortie` `[role="tablist"]` ×3 et `[data-tab` ×3 (l.
  102, 103, 112 : essai au clavier UI-04, flèche, Entrée, Fin, `tabindex`, panneau relié ; à revoir à l'étape 2, car le
  dernier onglet de la liste sera le dernier visible) ; `sm29-accessibilite` `tablist sans nom` ×1 (l. 73, même essai au
  clavier que son exception `[role="tab"]`) ; `bao13-modeles-livrables` `[data-tab` ×1 (même ligne que son exception
  `[role="tab"]`).
- **Rouge d'abord** (garde nouvelle sur les 13 e2e de `21f6313`, remis de côté par `git stash`) :
  `npx vitest run tests/unit/onglets-projet-garde.test.ts` → « Tests 2 failed | 7 passed (9) ». L'essai « aucun e2e
  n'accède directement… » nomme les **21** lignes (`tests/e2e/raid.spec.ts:27 [autre barre : Types d'éléments] await
  ongletProjet(page, 'Types d'éléments');` … `sync-capacites.spec.ts:456 [autre barre : Charge partagée]`, « expected 21
  to be +0 »). L'autre échec, « nom en variable… », vient d'un essai existant dont la ligne `[role="tab"][data-tab=…]`
  donne désormais aussi `[data-tab` : attente complétée (`10:[data-tab`).
- **Vert ensuite** (e2e rétablis) : « Tests 9 passed (9) ».
- **Mutations**, une à la fois, remises chaque fois ; chaque fois « Tests 1 failed | 8 passed (9) », ligne nommée :
  M1, retrait des 4 exceptions I1 → 8 lignes nommées (`bao13:91 [[data-tab]`, `sm29-accessibilite:73 [tablist sans nom]`,
  `ux-garde-sortie:102,103,112` ×2 motifs) ; M2, `raid.spec.ts:27` remis à `ongletProjet(page, 'Types d'éléments')` →
  `raid.spec.ts:27 [autre barre : Types d'éléments]` ; M3, `page.locator('[data-tab="view:kanban"]').click()` ajouté à
  `phases.spec.ts` → `phases.spec.ts:114 [[data-tab]` ; M4, `page.getByRole('tablist').first().focus()` →
  `phases.spec.ts:114 [tablist sans nom]`. Après remise : 9 sur 9.

**e2e, même série avant et après.** Série unique de **94 fichiers**, écrite ici : les 60 `*.spec.ts` de la relance 1
(qui comprennent les 13 fichiers des 21 lignes de B1), les 31 e2e qui importent `helpers/t6-colonnes.ts` ou
`helpers/tl2-menus.ts` (`bao18-repetition`, `cal-cadence-jours`, `cal-echeance-repetee-jours`, `cal-echeances-jours`,
`cal-gestes-jours`, `corr-audit-47-kanban`, `corr-t12-reprise`, `d1b-kanban-colonnes`, `d2a-kanban-etiquettes-filtres`,
`klibre-kanban-colonnes`, `t11-boutons`, `t11-echeance`, `t11-repetition`, `t12-comptes-limites`,
`t12-echeances-comptes`, `t12-echeances`, `t12-plafond`, `t12-regles`, `t5-collage`, `t5-modeles`, `t6-copier-colonne`,
`t6-glisser-colonnes`, `t6-inserer-colonne`, `t6-repli-colonnes`, `t6-trier-colonne`, `t9-copier-tableau`,
`t9-exporter-projet`, `t9-imprimer-colonnes`, `t9-modeles-tableau`, `tl2-menus-droits`, `tl2-menus-tableau-colonne`), et
les trois fichiers des exceptions I1 (`ux-garde-sortie`, `sm29-accessibilite`, `bao13-modeles-livrables`).
`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <les 94> --reporter=line`.
- **Avant** : les 94 fichiers et les deux aides remis à leur état de `63d001d9` (`git checkout 63d001d -- …`, `src/`
  identique) → **220 réussis, 4 échecs** (19,7 min) : `bao9-envoi-courriel:159` (l. 211, `[data-send-mail-sent]` « envoyé
  avec la pièce jointe CR-R-1-v1.docx » introuvable), `documents-one:18` (« Le lecteur OneNote facultatif est absent »),
  `editeur-description:490` (`toBe`, contenu de l'éditeur), `t8-planning-echelle-couloirs:222` (réglages du planning à
  1280, échec connu).
- **Après** : état commité de la relance 2 → **221 réussis, 3 échecs** (19,1 min) : `bao9-envoi-courriel:160` (même
  cause, l. 212), `documents-one:19` (même cause, OneNote absent de ce conteneur), `t8-planning-echelle-couloirs:222`
  (même échec connu, `toHaveAttribute`, attendu « false », reçu « true »). `editeur-description:490` passe après : il échouait
  avant sur les fichiers de la base, sans lien avec la barre ; je n'en conclus rien de plus. Aucun échec nouveau.
  `meetings.spec.ts` n'est pas dans la série (non touché par les relances 1 et 2) : non joué ici.
- Hypothèse non vérifiée : l'échec de `bao9` (pièce jointe d'Outlook simulé) vient de ce conteneur ; il est le même avant
  et après.

**Commandes.** `npm run typecheck` au début (0 erreur) et à la fin (0 erreur) ; `npm run lint:boundaries` à la fin.

**Points ouverts.** *(Mis à jour par l'orchestrateur à l'intégration, D-261.)* Relecture indépendante de la relance 2 faite :
« conforme avec réserves », aucun bloquant (journal corrigé ici). Relance 2 intégrée (`e055668c`) ; `bao4-temps.spec.ts`
adapté par l'orchestrateur (`b0d0bb4c`), `EN_ATTENTE_CHANTIERS_ACTIFS` vide, garde 9 sur 9. Limite d'attente de l'aide
(`ATTENTE_ONGLET_MS`, 15 s) : à surveiller sur l'ouvrier Windows, à allonger si un e2e lent échoue. Un libellé d'une autre
barre absent de `LIBELLES_AUTRES_BARRES` n'est attrapé qu'à l'exécution (message de l'aide). Étape 2 : resserrer `conteneurBarre` et revoir l'essai au clavier de
`ux-garde-sortie` avec la barre ; Demandes 2 et 3 inchangées (coordination). *(Orchestrateur, D-261 : Demandes 2 et 3
faites — règle dans `docs/DEVELOPMENT.md`, Conventions ; livraison LIV-20261120-ONGLETS-PLUS-REGLE dans
`docs/coordination/LIVRAISONS.md`.)*

**Intégration du commit tardif de la relance 1 (`22a33f30`).** Au push, la branche distante portait un commit de la
relance 1, poussé pendant la relance 2 (« clics d'onglets du Studio et des modules remis »). Il a été fusionné sans conflit
(`git merge`) : ses 21 lignes sont les mêmes que celles de B1 ci-dessus. Il remettait aussi au clic direct deux onglets
**de la barre du projet** : `bao10-marches:142` (« Registre des marchés », vue de l'exemple recommandé,
`core/procurement/recommended.ts:189`) et `documents-export-vues:95` (« Actions détaillées », vue ajoutée à la méthode
l. 42). La relance 2 les rétablit à `ongletProjet`. Les deux fichiers ont réussi avec `ongletProjet` dans la série
« après », et l'aide ne cherche que dans « Rubriques du projet ».

### Étape 2 — 2026-11-20 (session `claude/onglets-plus`, depuis `claude/scr-integration` `a8d14f0b`)

Décisions appliquées : D-260 (Q1 à Q3), correction du moment A (D-262 : « Schémas » dans Documents par sa clé). UC servis :
aucun UC métier nouveau ; UI-04 (clavier), UI-06 (familles), UI-10 (mémoire), UI-02 (garde de saisie) gardés.

**Fichiers.** Nouveaux : `src/renderer/features/projects/tab-bar/regle.ts` (règle pure),
`src/renderer/features/projects/tab-bar/ProjectTabBar.tsx` (composant), `tests/unit-web/onglets-plus-regle.test.ts`,
`tests/unit-web/onglets-plus-composant.test.ts`, `tests/e2e/onglets-plus.spec.ts`. Modifiés : `tests/e2e/helpers/onglets-projet.ts`
(lecture du menu et du trait, conteneur `.tab-bar` ; forme des deux fonctions inchangée), cette fiche. Passages bornés :
`ui.tsx` (`export` devant `useTabNav` et `TabPanel`, rien d'autre), `ProjectPage.tsx` (import et balise `TabGroups` →
`ProjectTabBar`, mêmes propriétés), `projectNavAdapter.ts` (une ligne `if (tab.key === 'diagrams') return 'documents';`),
`tranche1.spec.ts` et `ux-six-familles.spec.ts` (listes attendues : « Schémas » passe de Suivi à Documents, passage
« Étape 2 » de la fiche ; une ligne chacune, deux listes). Ajouts aux fichiers partagés : `styles.css` (bloc final
`/* ONGLETS-PLUS */`, classes nouvelles `.tab-bar`, `.tab-bar-list`, `.tab-bar-more`, `.tab-bar-trait`, `.tab-bar-measure`,
variables existantes seulement) ; `docs/guide/04-projets-vues.md` (paragraphe « Le menu Plus » après les six familles).
Aucune dépendance nouvelle, aucun appel `call`, aucun autre fichier.

**Ce qui est fait.** Règle gloutonne dans l'ordre Q3 (ouvert, `cockpit`, onglets de la famille Travail, `tab:meetings`,
`tab:documents`, `sheet`, `phases`, `history`, le reste), arrêt au premier onglet qui ne tient pas, place de « Plus »
réservée dès qu'un onglet reste dehors, trait pour toutes les familles si les intitulés ne laissent pas tout tenir (la
première famille visible ne porte pas de trait : le trait sépare). Composant : une liste `tablist` des onglets visibles
(`useTabNav` sur ces seules clés), bouton `MenuButton` flottant hors de la liste (« Plus (N) ▾ », nom lu « Plus (N) :
onglets rangés », séparateur entre familles), copies de mesure `aria-hidden`, `inert`, sans rôle, `id`, `data-tab` ni texte
(libellé posé par `::before`), `ResizeObserver` et `document.fonts.ready`. Choix dans « Plus » → même `onChange` qu'un
clic, focus posé sur l'onglet ouvert après rendu ; toute fermeture du menu efface un focus en attente (garde annulée :
le focus reste sur « Plus »). `ongletsProjet` lit `data-famille` et `data-rang` de chaque onglet et entrée, ouvre puis
referme le menu, rend le focus, et vérifie « N annoncé = N entrées » et des rangs sans trou ni doublon.

**Constats.** À 1280×813 la méthode simple montre 8 onglets et « Plus (12) », traits (les intitulés ne tiennent plus) ; à
1008×663, 6 onglets et « Plus (14) » (captures `test-results/screens/onglets-plus-*`, regardées). `ux-garde-sortie` passe
sans changement (Demande 7).

**Commandes et résultats réels.**
- `npm ci` (dépendances absentes du conteneur au départ). `npm run typecheck` → 0 erreur ; `npm run lint:boundaries` →
  « Frontières d'architecture : conformes » ; `node scripts/controle/check-overlaps.mjs --statique` → « aucun chevauchement
  trouvé ».
- Rouge d'abord : `npx vitest run tests/unit-web/onglets-plus-regle.test.ts` sans la règle → « Cannot find module …/regle »
  (Test Files 1 failed) ; avec → 9 puis 10 réussis. Composant : premier passage 2 échecs (assertions de l'essai mal
  écrites : « Plus ( » présent dans `data-libelle` des copies, découpe de la chaîne), corrigées → 6 réussis.
- Mutations, une à la fois, remises : M1 onglet ouvert non gardé (1 échec), M2 sauter au lieu de s'arrêter (1), M3 pas de
  trait (4), M4 place de « Plus » non réservée (2), M5 famille vide affichée (2), M6 trait non compté (1) ; M7 texte dans
  les copies de mesure (composant, 1) ; M8 focus après choix retiré (e2e `onglets-plus` « clavier » : `toBeFocused` en
  échec). Après remise : 10 + 6 réussis.
- Unitaires demandés : `npx vitest run tests/unit-web/ux-six-familles.test.ts tests/unit-web/ux-saisie-fiable.test.ts
  tests/unit/onglets-projet-garde.test.ts tests/unit-web/onglets-plus-regle.test.ts tests/unit-web/onglets-plus-composant.test.ts`
  → 5 fichiers, 44 réussis. Garde seule : 9 sur 9 avant (base) et après. Essais qui lisent le guide (7 fichiers) → 72 réussis.
- e2e « avant », base `a8d14f0b` (arbre séparé, `node scripts/build.mjs`) : `tranche1`, `ux-six-familles`,
  `ux-personnalisation`, `ux-garde-sortie`, `t8-planning-echelle-couloirs` → 11 réussis, 1 échec
  `t8-planning-echelle-couloirs:222` (l. 241 : frise sous la fenêtre de 813 px, reçu 847,25). Puis `bao13`,
  `copie-partielle`, `sm29-accessibilite` → 4 réussis.
- e2e « après » (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --reporter=line`) :
  mêmes 5 fichiers + `onglets-plus`, `copie-partielle`, `a5-projet-corbeille`, `a5-restaurer-fiche`, `a5b-fiche-supprimee`,
  `bao13-modeles-livrables`, `sm29-accessibilite` → 24 réussis, 1 échec (`bao13`, Demande 6). **`t8:222` passe.**
- Série complète de l'aide commune : 236 fichiers (tous les `*.spec.ts` qui importent `helpers/onglets-projet`, ceux qui
  importent `helpers/t6-colonnes` ou `helpers/tl2-menus`, plus `onglets-plus`, `bao13`, `sm29-accessibilite`), 4 lots :
  lot 1 106 réussis, 2 échecs, 2 ignorés ; lot 2 133 réussis, 1 échec ; lot 3 122 réussis ; lot 4 160 réussis, 1 ignoré.
  Échecs : `bao13-modeles-livrables:24` (dû à la barre, Demande 6) ; `bao9-envoi-courriel:160` (rejoué seul sur la branche :
  2 réussis ; intermittent, déjà relevé avant et après à l'étape 1) ; `documents-one:19` (OneNote absent du conteneur,
  échoue aussi sur la base).

**Limites.** Copie partielle : essayée par `copie-partielle.spec.ts` (fenêtre par défaut) et par la règle, pas par
`onglets-plus` aux deux largeurs (montage à deux postes trop lourd pour cet essai). Ouvrier Windows non joué : limite
`ATTENTE_ONGLET_MS` (15 s) gardée ; la branche « menu » de l'aide ajoute une ouverture de menu, aucun dépassement vu ici.
Liens directs essayés : encart du tableau de bord (`showTab('reports')`), `tab:meetings` depuis la page des réunions
(`initialTab`, onglet rangé à 1008), mémoire UI-10 ; la recherche et « Mon travail » passent par le même `setTab`, non
essayés à part. La garde ne relève pas les accès par classe de la barre (`.tab-bar-list`) : seul `onglets-plus.spec.ts`
les emploie, pour mesurer et essayer le clavier.

**Points ouverts.** Demande 6 (`bao13`, rouge après l'étape 2), Demande 7 (texte d'exception de la garde), question 4
(deux onglets « Documents »).
- 2026-11-20 — **Annonce P-6 (coordination)** : BAO-22 (relance D-264) reçoit un **passage borné** sur `tests/e2e/onglets-plus.spec.ts` l. 37 (liste `TOUS` de la méthode simple : « Analyses » retiré, l'onglet « Analyses » n'étant plus présent par défaut sur les méthodes simples) ; rien d'autre dans ce fichier. Question 4 répondue (D-264, D-265) et transférée à `docs/chantiers/METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`. *(Orchestrateur, moment A, D-265, après relecture.)*
- 2026-11-22 — **Relance D-267 (moment A, ORCH) — M1 et aide d'essai.** Niveau 2, aucun UC, aucun contrat. Base `0e4d750c`.
  - **M1 (fait, vérifié).** `ProjectTabBar.tsx` : l'effet de focus tourne à chaque rendu, consomme la valeur en attente et ne
    rend le focus que si `active` est l'onglet voulu ; sinon la valeur est effacée (le focus ne saute plus). `onClose` garde son
    effacement. Essai e2e ajouté, `onglets-plus.spec.ts` : « M1 (D-267) » (choix dans « Plus », garde annulée, fenêtre élargie,
    clic sans focus sur l'onglet, « Quitter sans enregistrer » : le focus ne saute pas). **Rouge avant** (ancien effet) :
    `expect(locator).not.toBeFocused() failed … Received: focused` sur `view:decisions`. **Vert après** ; l'essai « clavier »
    (garde acceptée : l'onglet prend le focus) reste vert.
  - **Cause de `fin-b1` (non confirmée).** Rejeu unique, avant correction, `--trace on`, sous charge (12 boucles actives sur
    4 cœurs, `fin-b1-cout-references.spec.ts` : **passé**, 9,4 s). Trace lue : 83 étapes clic/`expect`, la plus longue 437 ms (un
    clic), aucun tour de `toPass` au-delà de 384 ms ; l'instabilité n'est **pas reproduite**, donc ni confirmée ni exclue. Les
    corrections ci-dessous sont celles que la fiche demande ; elles ne sont pas prouvées comme la cause.
  - **Aide d'essai (fait).** `tests/e2e/helpers/onglets-projet.ts` : `CLIC_MS = 2_000` sur les trois clics de `toPass` (onglet,
    bouton « Plus », entrée) ; message d'échec : « onglets de la barre : … ; entrées du menu « Plus » : … » (`entreesPlusLues`
    ouvre le menu, le lit, le referme ; fonction ajoutée à côté de `ErreurDefinitive`, l. ~61, juste hors des passages 53-58 et
    86-127). Essai de l'aide : `tests/e2e/onglets-plus-aide.spec.ts` (navigateur seul, page minimale) — clic bloqué par un
    calque retiré au 2ᵉ `count()` de la liste (page enveloppée), et message d'erreur.
  - **Mutations.** (1) effacement M1 retiré (ancien effet) : tuée, essai M1 rouge. (3) `click()` sans délai : tuée,
    `Timeout 15000ms exceeded while waiting on the predicate`, essai « clic bloqué » rouge (15,2 s). (4) message sans les entrées
    du menu : tuée, `Expected substring: "entrées du menu « Plus » : …"`. **(2) `onClose` qui n'efface plus rien : SURVIT** (4 essais
    `onglets-plus` verts) : avec l'effet consommé à chaque rendu, l'effacement de `onClose` ne change plus rien d'observable
    (un onglet n'entre dans la barre ou n'est ouvert que par un rendu, qui efface déjà). Point ouvert pour la coordination :
    soit accepter la survie (équivalente), soit retirer l'effacement de `onClose` (code mort), soit un autre découpage ; non
    tranché ici.
  - **Vérifié (sorties réelles).** `npm run typecheck` ; `npm run lint:boundaries` (« conformes ») ; vitest
    `onglets-plus-composant`, `onglets-plus-regle`, `onglets-projet-garde` : 3 fichiers, 25 essais passés. Après
    `node scripts/build.mjs`, e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : `onglets-plus`, `onglets-plus-aide`,
    `fin-b1-cout-references`, `ux-garde-sortie`, `tranche1`, `ux-six-familles` : 14 passés.
  - **Limites.** Cause de `fin-b1` non reproduite (un seul rejeu, comme demandé). La garde `onglets-projet-garde` a refusé
    deux accès directs dans mes essais (`[data-tab`, `[role=tab]`) : réécrits sans ces sélecteurs, garde non modifiée.
