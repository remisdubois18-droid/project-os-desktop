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
- **État** : actif (étape 1, livrée sur `claude/onglets-plus-aide-essai` le 2026-11-20, relance 1 le même jour, à intégrer) — fiche écrite le 2026-11-19 (question au propriétaire), corrigée le 2026-11-20 (D-260) après relecture ;
  chaque étape passe à « actif » à son lancement.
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
  `if (group === 'documents') return 'documents';` (décision D-260 : l'onglet « Schémas » rejoint la famille Documents).
  Rien d'autre.
- `src/renderer/features/diagrams/index.tsx` (zone de SCHEMAS, close à l'intégration) : ajouter `group: 'documents'` à la
  déclaration de l'onglet « Schémas ». Rien d'autre. Les listes d'onglets attendues des e2e (`tranche1`, `ux-six-familles`)
  suivent ce rangement, par l'aide commune.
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
   liste sera écrite au journal : à faire adopter par leurs sessions avant l'intégration de l'étape 1. Sinon, une fois la
   ligne retirée de `EN_ATTENTE_CHANTIERS_ACTIFS`, l'essai « aucun e2e n'accède directement à la barre du projet » de la
   garde échoue en nommant chaque ligne restante. Relance 1 (D-261) : il ne reste que `bao4-temps.spec.ts` (BAO-4).
5. **Onglet « Schémas ».** `features/diagrams/index.tsx` ne déclare pas de `group` : l'onglet tombe dans la famille de
   repli « Suivi ». **Décidé par la coordination (D-260)** : il est rangé dans la famille **Documents**, à l'étape 2 de ce
   chantier (passage borné ci-dessus, « Étape 2 »).

## Questions au propriétaire

Toutes répondues le 2026-11-20 (D-260), mot pour mot :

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
l'intégration, puis la coordination vide la liste ; sinon l'essai « aucun e2e n'accède directement à la barre du projet »
échoue en nommant chaque ligne restante** (précisé et liste réduite à BAO-4 par la relance 1, voir plus bas). Les deux aides `helpers/*.ts` sont hors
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

**e2e adaptés (169).** `a2-documents-premier-projet.spec.ts`, `a4-corbeille.spec.ts`, `a5-projet-corbeille.spec.ts`, `a5-restaurer-fiche.spec.ts`, `a5b-fiche-supprimee.spec.ts`, `access-consequences-reach.spec.ts`, `access.spec.ts`, `ap-t15-donnees-ia.spec.ts`, `aud-3-communications.spec.ts`, `audit-audio-interruption.spec.ts`, `audit-formats.spec.ts`, `b1-visionneuse.spec.ts`, `b2-modeles-champs.spec.ts`, `b3-reprise.spec.ts`, `b4-reprise-autre.spec.ts`, `bao-6-graphiques.spec.ts`, `baselines-cost.spec.ts`, `baselines.spec.ts`, `budget-import.spec.ts`, `c1-compte-rendu-choix.spec.ts`, `c2-moteur-reel.spec.ts`, `c2-transcription.spec.ts`, `cal-cadence-jours.spec.ts`, `cal-charge-jours.spec.ts`, `cal-charge-pret.spec.ts`, `cal-echeances-jours.spec.ts`, `cal-gestes-jours.spec.ts`, `cal-planning-comptes.spec.ts`, `cal-planning-references.spec.ts`, `checklist.spec.ts`, `cockpit.spec.ts`, `communications.spec.ts`, `conn-m365-ecrans.spec.ts`, `connectors.spec.ts`, `copie-partielle.spec.ts`, `corr-audit-47-kanban.spec.ts`, `corr-course-compte.spec.ts`, `corr-t12-reprise.spec.ts`, `d1a-kanban-ordre.spec.ts`, `d1b-kanban-colonnes.spec.ts`, `d234-changement-dossier.spec.ts`, `d2a-kanban-etiquettes-filtres.spec.ts`, `d2b-kanban-commentaires-pieces.spec.ts`, `d3-kanban-terminee.spec.ts`, `f3b-fin-de-pret.spec.ts`, `f3b-pret-confirmation.spec.ts`, `f3d-retour-lecture-seule.spec.ts`, `fin-b1-archivage.spec.ts`, `fin-b1-cout-references.spec.ts`, `fin-b1-editeur.spec.ts`, `fin-b1-objets-lies.spec.ts`, `fin-b1-roles.spec.ts`, `fin-b2-fournisseurs.spec.ts`, `fin-d-divergence-formats.spec.ts`, `finance-capacity-unit.spec.ts`, `finance.spec.ts`, `fmt-pptx-ecarts.spec.ts`, `fmt-pptx2-export-pdf.spec.ts`, `formats.spec.ts`, `forms.spec.ts`, `guide-captures.spec.ts`, `history-amont.spec.ts`, `ia-anon-etape1.spec.ts`, `ia-anon-etape2.spec.ts`, `ia-anon-etape3.spec.ts`, `ia-anon-etape4.spec.ts`, `ia-anon-relance2.spec.ts`, `ia-anon-voix.spec.ts`, `imports-profils.spec.ts`, `imports.spec.ts`, `kanban-scroll.spec.ts`, `klibre-kanban-colonnes.spec.ts`, `m1-mots-refus.spec.ts`, `meetings-invite.spec.ts`, `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings.spec.ts`, `migration.spec.ts`, `milestone-suggestion.spec.ts`, `module-data.spec.ts`, `partage-projet.spec.ts`, `phase-roles.spec.ts`, `phases.spec.ts`, `portfolio-export-vsdx.spec.ts`, `portfolio.spec.ts`, `project-form.spec.ts`, `proposals.spec.ts`, `recordings-micro.spec.ts`, `recordings.spec.ts`, `res-pers-personnes.spec.ts`, `res-pers2-suite.spec.ts`, `resilience.spec.ts`, `risks.spec.ts`, `rules.spec.ts`, `scr-seance-compte-rendu.spec.ts`, `sec2b-import-dossier.spec.ts`, `sm14-points.spec.ts`, `sm15-criticite.spec.ts`, `sm17-documents-attendus.spec.ts`, `sm19-modele-document.spec.ts`, `sm20-reunions-attendues.spec.ts`, `sm22-regles.spec.ts`, `sm26-changement-version.spec.ts`, `sm30-recette-principale.spec.ts`, `sm33-durees.spec.ts`, `stu-bibliotheque.spec.ts`, `stu-jalons.spec.ts`, `stu-migration-copie.spec.ts`, `studio-2.spec.ts`, `studio.spec.ts`, `t10-recherche-globale.spec.ts`, `t11-boutons.spec.ts`, `t11-echeance.spec.ts`, `t11-repetition.spec.ts`, `t12-comptes-limites.spec.ts`, `t12-echeances-comptes.spec.ts`, `t12-echeances.spec.ts`, `t4-archiver-cartes.spec.ts`, `t4-archiver-colonnes.spec.ts`, `t4-archiver-toutes.spec.ts`, `t4-colonne-accueil.spec.ts`, `t4-comptes-limites.spec.ts`, `t5-choisir-cartes.spec.ts`, `t5-comptes-limites.spec.ts`, `t5-copier-carte.spec.ts`, `t5-modeles.spec.ts`, `t6-comptes-limites.spec.ts`, `t6-copier-colonne.spec.ts`, `t6-glisser-colonnes.spec.ts`, `t6-repli-colonnes.spec.ts`, `t6-trier-colonne.spec.ts`, `t7-cases.spec.ts`, `t7-description.spec.ts`, `t7-listes.spec.ts`, `t8-comptes-limites.spec.ts`, `t9-copier-tableau.spec.ts`, `t9-exporter-projet.spec.ts`, `t9-favoris-recents.spec.ts`, `t9-imprimer-colonnes.spec.ts`, `t9-marques-comptes-limites.spec.ts`, `t9-modeles-tableau.spec.ts`, `tl1-tableau-libre-dates.spec.ts`, `tl1b-rappels-cartes.spec.ts`, `tl2-menus-droits.spec.ts`, `tl2-menus-tableau-colonne.spec.ts`, `tl3-comptes-limites.spec.ts`, `tl3-filtres-complets.spec.ts`, `tranche1.spec.ts`, `transition-scope.spec.ts`, `uc08-lecture-limitee.spec.ts`, `ux-charte-captures.spec.ts`, `ux-droits-sans-trace.spec.ts`, `ux-gains-rapides.spec.ts`, `ux-garde-sortie.spec.ts`, `ux-mon-travail-liste.spec.ts`, `ux-personnalisation.spec.ts`, `ux-six-familles.spec.ts`, `w3-1-parcours-sans-ia.spec.ts`, `w3-2-methode-personnalisee.spec.ts`, `w3-3-reunion-assistee.spec.ts`, `w3-4-a-sauvegarde-restauration.spec.ts`, `w3-4-b-incidents-espace.spec.ts`, `w3-4-d-fichier-projet.spec.ts`, `w3-5-equipe-deux-postes.spec.ts`, `w3-6-fournisseurs.spec.ts`, `w4-3-fenetres.spec.ts`, `w4-4-confirmations.spec.ts`, `w5-1-gardes-navigation.spec.ts`, `workflow-models.spec.ts`.

**Points ouverts.** Demande 2 (règle dans `docs/DEVELOPMENT.md`) et Demande 3 (livraison aux sessions actives) restent à la
coordination ; Demande 4 : liste ci-dessus. L'étape 2 n'est pas commencée.

### Étape 1 — relance 1 — 2026-11-20 (même branche, depuis `292d0a37`)

Relecture indépendante : « à corriger » (B1, I1, I2, mineurs). Passage accordé par l'orchestrateur (D-261) pour
`tests/e2e/helpers/t6-colonnes.ts` et `tests/e2e/helpers/tl2-menus.ts` ; décision de l'orchestrateur : les fichiers de
`EN_ATTENTE_CHANTIERS_ACTIFS` sont adaptés ici, sauf les e2e de BAO-4. Aucun fichier de `src/` modifié
(`git diff --name-only 292d0a3 -- src` : 0).

**B1 — garde élargie** (`tests/unit/onglets-projet-garde.test.ts`).
- Formes refusées en plus, quelle que soit la barre : nom donné par un identifiant, un abrégé ou un gabarit (`NOM_VARIABLE`,
  l. 163 ; motif « nom en variable ») ; aide locale qui renvoie `getByRole('tab', …)` sur la ligne d'une fonction fléchée ou
  `function` (`AIDE_LOCALE`, l. 165 ; motif « aide locale ») ; sélecteur `[role="tab"]` ou `[role=tab]` (`ROLE_CSS`, l. 167).
  L'onglet **ouvert** reste admis (`selected: true` ou `toHaveAttribute('aria-selected', 'true')`), nom en variable compris.
- Essai nouveau « le relevé refuse le nom en variable, l'aide locale et `[role="tab"]`, chacun nommé » (l. 253) : onze
  formes refusées, chacune avec son motif, et quatre formes admises (onglet ouvert, `selected: true` seul, `ongletProjet`).
- Essai nouveau « l'aide commune existe et exporte ses deux fonctions » (l. 247, mineur).
- Rouge d'abord : sur l'arbre non adapté (`292d0a3` + garde nouvelle), 1 essai rouge sur 6, **117 lignes dans 62
  fichiers**. Vert après adoption : 6 sur 6.
- Mutations tuées (une à la fois dans `bao2-arbre.spec.ts`, puis remis) : aide locale `const tab = (page, name) =>
  page.getByRole('tab', { name, exact: true })` → rouge `bao2-arbre.spec.ts:49 [aide locale]` ; `getByRole('tab', { name:
  nom, exact: true }).click()` → rouge `:49 [nom en variable]` ; `locator('[role="tab"][data-tab="view:kanban"]')` → rouge
  `:49 [[role="tab"]]` ; `export` retiré de `ongletsProjet` dans l'aide → rouge « l'aide commune existe… ».
- **Formulation précisée** (mineur, commentaire l. 127-134 de la garde, Demande 4 et journal de l'étape 1) : si la ligne
  de `bao4-temps.spec.ts` est retirée sans adapter le fichier, l'essai « aucun e2e n'accède directement à la barre du
  projet » échoue en nommant `bao4-temps.spec.ts:49` ; si le fichier est adapté sans retirer la ligne, l'essai « chaque
  exception et chaque fichier en attente… sert encore » échoue (« retirer la ligne »).

**Exceptions nouvelles** (écrites, bornées par le nombre exact dans le fichier, l. 118-124) : `sm29-accessibilite.spec.ts`
`[role="tab"]` ×1 (l. 74) et « nom en variable » ×2 (l. 76, navigation au clavier sur `getByRole('tablist').first()`,
l. 72-80 ; l. 252, onglets du Studio) ; `sm29-petit-ecran.spec.ts` ×1 (l. 63, Studio) ; `sm09-frise-etapes.spec.ts` ×1
(l. 163, Studio « Parties de la méthode ») ; `helpers/sm29-releves.ts` `[role="tab"]` ×1 (l. 116, relevé d'accessibilité de
toute la page) ; `bao13-modeles-livrables.spec.ts` `[role="tab"]` ×1 (l. 91 : deux onglets du projet nommés « Documents »
sur cette méthode, vue `view:documents` et module ; seul `data-tab` les distingue, `ongletProjet` cherche par nom — choix
de cette session, à confirmer par la relecture) ; `providers-meeting-source.spec.ts` « Propositions » ×1 (l. 73, barre de
la réunion `r1`).

**e2e en attente** : `EN_ATTENTE_CHANTIERS_ACTIFS` (l. 136) ne garde que `tests/e2e/bao4-temps.spec.ts` (BAO-4, relance en
cours ; fiche `docs/chantiers/BAO-4-TEMPS-PASSES.md`, fichiers attribués `tests/e2e/bao4-*.spec.ts`). Toutes les autres
lignes sont retirées et leurs fichiers adaptés.

**e2e adaptés en plus (62 : 60 `*.spec.ts` et 2 aides)**, même passage borné (a)-(d) : `bao-7-meteo`, `bao10-marches`,
`bao12-plan`, `bao12-raci`, `bao12-registre-carte`, `bao12-reprise`, `bao14-recette`, `bao19-burndown`, `bao19-sprints`,
`bao2-arbre`, `bao21-mentions`, `bao22-analyses`, `bao26-jalons`, `bao26-trois-points`, `bao3-gantt`, `bao5-ressources`,
`bao8-budget-complet`, `bao9-envoi-courriel`, `changements-fins`, `changements`, `documents-dossier-partage`,
`documents-exemple`, `documents-export-pdf`, `documents-export-vues`, `documents-macros`, `documents-one`,
`documents-pdf`, `documents-pieces`, `documents-xlsb`, `documents`, `editeur-description`, `editeur-liens`, `gantt-liens`,
`ia-ref-champ-reference`, `pil-boutons-droits`, `pil-champ-personne`, `pil-voir-tout`, `plan-pdf-frise`,
`providers-assistant-projet`, `providers-assistants-accord`, `providers-meeting-source`, `providers`, `raid-decisions`,
`raid-revue`, `raid`, `schemas-t2-carte-reliee`, `schemas-t2-carte`, `schemas-t2b-tache`, `schemas-t3-procedure`,
`schemas-t4-exports`, `sync-capacites`, `t8-calendrier-semaine`, `t8-liste-etiquettes`, `t8-planning-echelle-couloirs`,
`t8-repartition-tableau-de-bord`, `tl1-tableau-libre-dates`, `tl3-filtres-complets`, `tl3b-export-choix`,
`tl3c-export-vues`, `w3-1-parcours-sans-ia` (tous `.spec.ts`), `helpers/t6-colonnes.ts`, `helpers/tl2-menus.ts`.
Aides locales supprimées : `tab(page, n)` dans 11 fichiers, `tab(n)` (`t8-liste-etiquettes`), `onglet(nom)`
(`w3-1-parcours-sans-ia`), `documentsTab` (`documents`), variable `tab` (`changements`). Formes : comme à l'étape 1 ;
en plus, un `focus()` sur un onglet du projet devient `ongletProjet` puis `getByRole('tab', { name, exact: true,
selected: true }).focus()` (`w3-1-parcours-sans-ia` l. 234-235, `tl3-filtres-complets` l. 497).
**Écart corrigé en cours de relance** : le remplacement automatique avait aussi pris des clics d'onglets d'autres barres
(Studio « Types d'éléments », « Étapes », « Modules » ; sous-onglets « Matrice RACI », « Plan de communication »,
« Registre et carte », « Registre des marchés », « Charge partagée », « Actions détaillées »). La première série « après »
l'a montré (18 échecs, « n'est pas (encore) dans la barre du projet ») ; ces clics sont remis à l'identique, et chaque nom
remplacé a été contrôlé contre les libellés de la garde (aucun hors liste).

**I2 — aide liée à la barre** (`tests/e2e/helpers/onglets-projet.ts`). Le bouton « Plus » est cherché dans le conteneur
immédiat de la liste « Rubriques du projet » (`conteneurBarre`, l. 35), plus dans toute la page ; l'entrée est cherchée dans
le menu que nomme son `aria-controls` (`menuPlus`, l. 41). Mineur : l'attente `onglet.or(Plus)` est remplacée par une boucle
`toPass()` (l. 62-76) qui relit la barre à chaque essai, regarde le menu seulement si l'onglet n'y est pas, le referme
(Échap) si l'entrée n'y est pas encore, et recommence, sans délai fixe ni limite propre (comme le clic direct remplacé).
Hypothèse : les onglets des modules sont rendus en même temps que la barre (`projectTabs().filter(isAvailable)`,
`ProjectPage.tsx` l. 235) ; seuls les onglets lus à part (ex. « Propositions ») arrivent après — c'est eux que la boucle
couvre. Limite inchangée : la branche « menu Plus » n'est éprouvée qu'à l'étape 2.

**I1 — les 6 fichiers sortis de la série de l'étape 1.** La liste des 175 candidats n'avait pas été gardée. Reconstitution :
la garde de `292d0a3` lancée sur l'arbre `63d001d` refuse 222 fichiers = 169 adaptés + 48 en attente + **5 fichiers
qui n'ont plus que des exceptions** (`bao17-feuille-de-route`, `dashboard`, `sm09-frise-etapes`, `sm23-essai-scenarios`,
`sm30-tests-a-e` : clics remis à l'origine, autres barres). Le sixième **ne peut pas être nommé** à partir des commits
(hypothèse : un filtre de `run-e2e` sans préfixe, qui a pris un fichier de plus ; non vérifiable). La comparaison est donc
**refaite sur une série fixe et écrite de 174 fichiers** (169 + 5), jouée des deux côtés :
- avant, arbre `63d001d` : **426 réussis, 0 échec, 3 ignorés** (37,3 min) ;
- après, arbre `292d0a3` : **426 réussis, 0 échec, 3 ignorés**.
`meetings.spec.ts:17` (« strict mode » sur `getByLabel('Échéance')`) **est passé** des deux côtés dans ces passages : son
échec de l'étape 1 n'est pas reproduit ici (intermittent ou lié à l'environnement : non établi).

**Commandes et décomptes réels de la relance.**
- `npm ci --ignore-scripts` (dépendances absentes), `node scripts/ensure-electron.mjs`, `node scripts/build.mjs`
  (« Build terminé ») sur chaque arbre joué.
- `npm run typecheck` : avant (`292d0a3`) 0 erreur ; après 0 erreur. `npm run lint:boundaries` : « Frontières
  d'architecture : conformes ».
- Garde `npx vitest run tests/unit/onglets-projet-garde.test.ts` : avant (`292d0a3`, garde d'origine) 4 réussis sur 4 ;
  garde nouvelle sur l'arbre non adapté 1 échec, 5 réussis (117 lignes, 62 fichiers) ; après 6 réussis sur 6.
- e2e, `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers> --reporter=line,json --trace off`, série B =
  les 60 `*.spec.ts` adaptés + les 31 `*.spec.ts` qui emploient `helpers/t6-colonnes.ts` ou `helpers/tl2-menus.ts`
  (91 fichiers, 220 essais), même série des deux côtés :
  - **avant** (`292d0a3`) : 217 réussis, 3 échecs — `bao9-envoi-courriel.spec.ts:159` (pièce jointe non vue ; rejoué seul :
    2 réussis), `documents-one.spec.ts:18` (« Le lecteur OneNote facultatif est absent », environnement),
    `t8-planning-echelle-couloirs.spec.ts:222` (847,25 > 813 : échec connu, réglages du planning à 1280) ;
  - après, premier passage : 202 réussis, 18 échecs (écart ci-dessus) ;
  - **après** (code final) : 217 réussis, 3 échecs — `documents-one.spec.ts:19` (même cause), `t8-planning-echelle-couloirs
    .spec.ts:222` (même échec connu), `editeur-description.spec.ts:491` (bouton « Souligné » `aria-pressed`, sans lien avec
    les onglets ; rejoué seul : 7 réussis sur 7, et 7 sur 7 avant). Les deux intermittents (`bao9`, `editeur-description`)
    passent seuls avant comme après.
  Les deux premières séries (174 et 237 fichiers) ont tourné en même temps, sur deux copies de l'arbre.

**Points ouverts.** `bao4-temps.spec.ts` attend la session de BAO-4 ; l'exception `bao13-modeles-livrables` (deux onglets
« Documents ») est un choix de cette session ; sixième fichier de l'ancienne série non identifié ; Demandes 2 et 3 restent
à la coordination ; l'étape 2 n'est pas commencée.
