# ONGLETS-PLUS — Barre d'onglets d'un projet sur une ligne, avec un menu « Plus »

- **Préalables** : la vague D-258 et D-259 intégrée et poussée (tête intégrée de la vague, branche `claude/scr-integration`).
  Aucun contrat partagé à changer. À lancer après les chantiers qui ajoutent des onglets de projet (ils ajoutent des clés,
  la règle de cette fiche n'en dépend pas).
- **Branche** : `claude/onglets-plus`
- **UC** : aucun UC métier nouveau ; ergonomie de l'écran du projet (UI-04 navigation au clavier, UI-06 six familles,
  UI-10 mémoire du dernier onglet). Aucun onglet ne disparaît, aucune fonction ne change de place hors de la barre.
- **État** : prévu — moment A du 2026-11-19 (D-259) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen. Raison : composant partagé d'interface, accessibilité (clavier,
  lecteur d'écran, focus), mesure de place, et une adaptation large mais mécanique des essais e2e. Ni sécurité, ni droits,
  ni données personnelles : le niveau 3 n'est pas justifié ; le niveau 2 ne suffit pas pour le composant (accessibilité).
- **Mission** : Question posée au propriétaire (2026-11-19, D-260) : « Barre d'onglets d'un projet : avec les nouveaux
  outils, un projet compte 5 onglets de plus (Points d'avancement, RAID, Analyses, Sondages, Schémas) et la barre passe sur
  deux lignes sur un écran de portable. Que préférez-vous ? ». Réponse choisie, mot pour mot : « Menu « Plus »
  (Recommandé) », décrit ainsi : « Les onglets principaux restent visibles ; les autres vont dans un menu « Plus » au bout
  de la barre. Tout reste accessible et la barre tient sur une ligne. Petit chantier d'interface à lancer. »
  À construire :
  1. **Barre du projet sur une ligne.** La barre « Rubriques du projet » ne passe plus à la ligne. Les onglets qui ne
     tiennent pas vont dans un bouton « Plus » au bout de la barre. L'onglet actif est toujours visible.
  2. **Menu « Plus » accessible.** Il liste les onglets rangés, dans l'ordre des familles. Choisir une entrée ouvre l'onglet,
     comme un clic sur l'onglet. Clavier et lecteur d'écran comme décrit plus bas.
  3. **Liens directs conservés.** `showTab`, `showView`, `initialTab`, les liens des réunions, de la recherche, de « Mon
     travail » et des encarts du tableau de bord ouvrent l'onglet demandé, même rangé dans « Plus ».
  4. **Essais rendus vrais.** Les trois e2e rouges du produit assemblé repassent ; les autres e2e qui cliquent un onglet du
     projet passent par une aide commune d'essai.
  Hors mission : toute autre barre `Tabs` (Studio, portefeuille, membres, préférences…) et la barre des étapes d'une réunion
  (`MeetingView.tsx`, `TabGroups`) restent telles quelles. Aucune règle métier, aucune dépendance nouvelle.

## Résultats attendus

- Une règle pure range les onglets entre « barre » et « Plus » (proposition prudente décrite plus bas). Elle est testée
  (rouges d'abord, au moins trois mutations tuées) : actif toujours visible, ordre des familles gardé, rien de perdu
  (barre + Plus = liste de `projectNavGroups`), pas de bouton « Plus » quand tout tient. Essai : `tests/unit-web/onglets-plus-regle.test.ts`.
- Le composant rend une seule liste `role="tablist"` (les onglets visibles), puis le bouton « Plus » hors de la liste.
  Rendu statique et comportement clavier vérifiés par `tests/unit-web/onglets-plus-composant.test.tsx`.
- À 1280×813 et à 1008×663 (`page.setViewportSize`), thème clair et thème sombre, sur la méthode simple avec tous les modules
  disponibles : la barre tient sur une ligne (hauteur de la liste ≤ hauteur d'un onglet + 4 px), chaque onglet de
  `projectNavGroups` est soit visible, soit dans « Plus », et l'onglet choisi dans « Plus » devient visible et actif.
  Essai : `tests/e2e/onglets-plus.spec.ts`.
- Clavier (même essai e2e) : flèches, Origine, Fin dans la liste ; Tab va au bouton « Plus » ; Entrée, Espace ou Bas
  ouvrent ; Haut, Bas, Origine, Fin circulent ; Échap ferme et rend le focus au bouton ; un choix met le focus sur l'onglet
  ouvert.
- Liens directs (même essai e2e) : `tab:meetings` depuis « Toutes les réunions », un encart du tableau de bord
  (`ctx.showTab('reports')` ou `'risks'`) et un `initialTab` vers un onglet rangé ouvrent cet onglet, visible et actif.
  La mémoire UI-10 rend le dernier onglet ouvert, même s'il était dans « Plus ».
- `tests/e2e/t8-planning-echelle-couloirs.spec.ts:222`, `tests/e2e/tranche1.spec.ts:177` et
  `tests/e2e/ux-six-familles.spec.ts:52` passent sur le produit construit.
- Les e2e qui cliquent un onglet du projet passent par l'aide commune ; la liste des fichiers adaptés est écrite au journal ;
  la série e2e touchée passe (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`).
- `npm run typecheck`, `npm run lint:boundaries`, `tests/unit-web/ux-six-familles.test.ts` et
  `tests/unit-web/ux-saisie-fiable.test.ts` passent sans changement.
- Guide : un paragraphe sur le menu « Plus » au chapitre 4.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/projects/tab-bar/**` (nouveaux : règle pure de rangement, composant de la barre, mesure de place)
- `tests/unit-web/onglets-plus-*.test.ts`
- `tests/unit-web/onglets-plus-*.test.tsx`
- `tests/e2e/onglets-plus*.spec.ts`
- `tests/e2e/onglets-projet.ts` (aide commune d'essai, nouvelle)
- `docs/chantiers/ONGLETS-PLUS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/renderer/styles.css` : un bloc nouveau, à la fin du fichier, commenté `/* ONGLETS-PLUS */`. Classes nouvelles
  seulement (par exemple `.tab-bar`, `.tab-bar-more`, `.tab-bar-measure`), couleurs par les variables existantes (aucune
  couleur en dur : le thème sombre suit). Les règles existantes `.tabs`, `.tab`, `.tab-groups`, `.tab-group-label`,
  `.tab-group-next` (l. 399-406) ne sont pas modifiées : les autres barres gardent leur rendu.
- `docs/guide/04-projets-vues.md` : un paragraphe nouveau après celui des six familles (l. 18-25), « Le menu Plus ».
  Aucune phrase existante modifiée.

## Passages bornés

- `src/renderer/components/ui.tsx` (zone COORD) : ajouter le mot `export` devant `function useTabNav` (l. 368) et devant
  `function TabPanel` (l. 399). Rien d'autre : `Tabs`, `TabGroups` et `nextTabKey` ne changent pas (CH-12 : la nouvelle
  barre réutilise `useTabNav` et `TabPanel`, elle ne les réécrit pas).
- `src/renderer/features/projects/ProjectPage.tsx` (zone COORD, `ERGO.ecran-projet`) : l. 18, retirer `TabGroups` de
  l'import et importer le composant de `./tab-bar/` ; l. 309 et l. 342, remplacer la balise `TabGroups` par ce composant,
  avec les mêmes propriétés (`label`, `groups`, `active`, `onChange`, `panelClassName`, enfants). Rien d'autre : `groups`,
  `active`, `setTab`, `showTab`, `rememberNavTab` et le calcul de `active` (l. 232-252) restent tels quels.
- `tests/e2e/tranche1.spec.ts` (l. 191) et `tests/e2e/ux-six-familles.spec.ts` (l. 81-99) (zone COORD) : remplacer
  seulement les assertions de liste `page.getByRole('tab')` et `.tab-group-label` par l'aide commune `ongletsProjet`
  (même liste attendue, mot pour mot), et les clics d'onglet du projet par `ongletProjet`.
- `tests/e2e/ux-mon-travail-liste.spec.ts` (l. 190) et `tests/e2e/a2-documents-premier-projet.spec.ts` (l. 276) :
  seulement l'assertion `.tab-group-label` de la barre du projet, remplacée par l'aide commune. La l. 200 de
  `ux-mon-travail-liste` (barre d'une réunion) ne change pas.
- `tests/e2e/**/*.spec.ts` d'autres chantiers (zones closes à la base ; la coordination accorde le passage) : seulement
  (a) un clic ou une attente sur un onglet de la barre du projet (`getByRole('tab', { name })` ou l'aide locale `tab(…)`)
  remplacé par `ongletProjet(page, nom)` ; (b) une assertion d'absence d'un onglet du projet (`toHaveCount(0)`,
  `not.toBeVisible`, `toBeHidden` : 17 lignes dans 16 fichiers aujourd'hui) remplacée par une absence dans
  `ongletsProjet(page)`, sinon elle deviendrait vraie sans rien prouver ; (c) l'import de l'aide. Aucune autre ligne. Les
  onglets d'autres barres (Studio, réunion, portefeuille, comptes, préférences) ne sont pas touchés. Ne touche aucun fichier
  qu'un chantier actif modifie au lancement (vérifier par `node scripts/controle/check-overlaps.mjs --statique`) : le mettre
  en Demande.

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

## Précisions du moment A pour ONGLETS-PLUS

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
- `projectNavAdapter.ts` range les onglets en familles (`projectNavGroups`, une seule règle ; « aucun autre calcul de
  familles ailleurs ») : la nouvelle règle **reçoit** ses groupes, elle ne refait pas le rangement. L'onglet « Schémas »
  (`features/diagrams/index.tsx`, sans `group`) tombe dans la famille de repli « Suivi » : constat, hors mission.
- Fenêtre du produit : 1280×840, minimum 960 (`src/main/main.ts` l. 273-276) ; barre latérale 256 px (`--sidebar`).
  L'ouvrier Windows ramène la fenêtre à 1008×663. Place utile de la barre : environ 990 px à 1280, environ 720 px à 1008.
  La méthode simple avec tous les modules compte plus de 20 onglets et 7 familles : à 1280 px, même une liste fixe de
  « principaux » (tableau de bord, vues, réunions, documents, fiche, historique) dépasse une ligne.
- Le menu existant `MenuButton` (`src/renderer/components/Menu.tsx`) fait déjà Entrée, Espace et Bas pour ouvrir, Haut, Bas,
  Origine, Fin, Échap (rend le focus au bouton), Tab, clic ailleurs, liste flottante (`floating`), séparateurs
  (`separatorBefore`). Réutilise-le tel quel (CH-12) ; ne le modifie pas.

**Proposition prudente appliquée (à confirmer au moment A, voir Questions).**

- *Onglets « principaux » : règle de place avec un ordre de priorité fixe.* La barre garde le plus grand nombre d'onglets
  qui tiennent sur une ligne (largeur mesurée, bouton « Plus » compris). Ordre de priorité : (1) l'onglet actif ;
  (2) « Tableau de bord » ; (3) les vues de la méthode de la famille Travail ; (4) « Réunions » et « Documents » (onglets
  de module de leur famille) ; (5) « Fiche projet » ; (6) « Étapes et jalons » ; (7) « Historique » ; (8) le reste dans
  l'ordre d'affichage. Les onglets gardés s'affichent **dans l'ordre des familles** (pas dans l'ordre de priorité), avec
  l'intitulé de chaque famille qui garde au moins un onglet visible. Raison : aucune liste fixe ne tient à 1008 px, et
  « ce qui tient » garantit une ligne ; l'ordre de priorité rend le résultat prévisible.
- *Menu « Plus ».* Bouton placé **après** la liste `tablist` (une liste d'onglets ne contient que des onglets). Texte
  visible « Plus (N) ▾ » ; nom lu « Plus d'onglets, N rubriques » (le nom lu contient le mot visible « Plus »). Entrées dans
  l'ordre des familles, un séparateur entre deux familles ; le nom d'une entrée est le libellé exact de l'onglet. Absent
  quand tout tient. Choisir une entrée appelle le même `onChange(clé)` qu'un clic (garde « saisie non enregistrée » UI-02
  comprise) ; l'onglet devient actif donc visible, et le focus va sur lui (le menu rend d'abord le focus au bouton : poser
  le focus sur l'onglet après le rendu).
- *Lecteur d'écran.* La liste annonce les onglets visibles (« onglet 3 sur 9 ») ; le bouton annonce le nombre d'onglets
  rangés et son état ouvert ou fermé (`aria-expanded`, déjà fait par `MenuButton`). Les copies de mesure ne portent ni
  `role`, ni nom : `aria-hidden="true"`, `inert`, hors écran ; elles ne doivent jamais apparaître dans `getByRole('tab')`.
- *Clavier.* `useTabNav` inchangé dans la liste. Tab passe de la liste au bouton « Plus ». Les flèches ne sortent pas de la
  liste (comportement actuel, W3C APG).
- *Liens directs.* Rien à changer dans `ProjectPage` : `setTab(clé)` rend l'onglet actif, la règle (1) le rend visible.
  Ne pas toucher aux clés (`tab:<clé>`, `view:<clé>`, clés nues).
- *Mémoire UI-10.* Inchangée (elle garde une clé). Un onglet repris depuis la mémoire est actif, donc visible.
- *Mesure.* `ResizeObserver` sur le conteneur et sur la police chargée ; calcul avant peinture (`useLayoutEffect`). Sans
  mesure (rendu statique, essais unitaires) : tous les onglets sont rendus dans la liste, pas de « Plus ». Le recalcul ne
  change ni `active` ni la mémoire.
- *Thème sombre.* Variables existantes seulement (`--border`, `--text-2`, `--primary`, `--surface-2`) ; `MenuButton` est déjà
  thématisé. Captures `shot()` claire et sombre à 1280 et 1008 dans l'essai e2e.

**Essais e2e : comment ils restent vrais.**

- Constat : 916 appels `getByRole('tab', { name })` dans 254 fichiers e2e ; environ 74 fichiers cliquent un onglet de
  module (Budget, Charge, Partage, Imports, Assistants, Éléments supprimés, Communications, RAID…). Avec une règle de place,
  n'importe quel onglet peut aller dans « Plus » selon la largeur (1280 sous Linux, 1008 sous Windows) : aucune règle ne
  garde visibles tous les onglets qu'ils emploient.
- Donc une **aide commune** `tests/e2e/onglets-projet.ts`, écrite une fois (CH-12) :
  `ongletProjet(page, nom, { exact? })` clique l'onglet s'il est visible dans la liste « Rubriques du projet », sinon ouvre
  « Plus » et choisit l'entrée ; puis attend `aria-selected="true"`. `ongletsProjet(page)` rend la liste complète
  (visibles + « Plus », dans l'ordre des familles) sans rien activer et en refermant le menu ;
  `famillesProjet` n'est pas nécessaire si `ongletsProjet` rend aussi les familles (au choix de la session, une seule aide).
- À adapter : les trois rouges (l'essai t8 repasse sans changement si la barre tient sur une ligne ; vérifier), les listes
  de `tranche1` et `ux-six-familles`, les assertions `.tab-group-label` de la barre du projet, puis, mécaniquement, les clics
  et absences d'onglets **de la barre du projet** dans les autres e2e (liste tirée par `grep` au lancement, écrite au
  journal). Les aides locales `const tab = (page, name) => …getByRole('tablist', { name: 'Rubriques du projet' })…` (une
  dizaine de fichiers) se réécrivent en une ligne qui appelle l'aide commune.
- Ordre conseillé : (1) règle pure et essais unitaires ; (2) composant et passage dans `ProjectPage` ; (3) aide commune et
  `onglets-plus.spec.ts` ; (4) les trois rouges ; (5) l'adaptation mécanique des autres e2e, par lots, chaque lot joué.
  Les étapes 1 à 4 sont livrables seules ; l'intégration attend l'étape 5 (sinon des e2e deviennent rouges).

**Inventaires et gardes.** Aucune table, aucune méthode d'API, aucun droit, aucune donnée nouvelle : rien à ajouter à
`src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
`tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts`,
`tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts`, `src/core/access/catalog.ts`
ni `src/backend/modules/backup/anonymize.ts`. La barre ne fait **aucune** lecture : aucun appel par `call`, donc aucun
besoin de `callIfAllowed`/`permissionFor` (`src/renderer/components/permissions.ts`). Ne touche pas
`src/backend/modules/backup/**`, `src/renderer/features/backup/**` ni les essais `ia-anon-*` tant qu'un autre chantier les
modifie.

**Pièges.**

- Un onglet rangé n'est plus trouvé par `getByRole('tab')` : une assertion d'absence deviendrait vraie sans rien prouver
  (voir passage borné (b)).
- La mesure ne doit pas boucler (mesure → rendu → mesure) : mesurer les copies hors écran, pas la barre rendue.
- Les intitulés de famille comptent dans la largeur ; une famille sans onglet visible n'affiche pas son intitulé.
- La copie partielle (`project.copy`) a peu d'onglets : pas de « Plus » attendu ; garder l'essai a5 et copie verts.
- Entrée et Espace sur un onglet gardent l'activation manuelle (bouton) : ne pas activer à la flèche.

## Demandes au coordinateur

(aucune pour l'instant)

## Questions au propriétaire

1. **Quels onglets restent visibles ?** Proposition appliquée en attendant : « ce qui tient » sur la ligne, dans l'ordre de
   priorité ci-dessus (actif, Tableau de bord, vues du travail, Réunions, Documents, Fiche projet, Étapes et jalons,
   Historique, puis le reste), l'onglet ouvert toujours visible. Autre choix possible : une liste fixe de principaux par
   famille, mais elle ne tient pas sur une ligne à 1008 px.
2. **Le menu « Plus » montre-t-il le nom des familles ?** Proposition appliquée en attendant : non, un simple séparateur
   entre familles (le menu partagé ne sait pas afficher un titre de groupe ; le changer toucherait un composant commun).

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
