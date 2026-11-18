# BAO-0 — Évaluation des briques libres

- **Branche** : `claude/bao-0-briques`
- **UC** : UC-15, UC-16, UC-21 (graphiques, Gantt, schémas, notes, sondages, sous-tâches, import .mpp)
- **État** : actif — session lancée le 2026-11-18 (moment A, D-253) ; évaluation remise, à intégrer et vérifier par l'orchestrateur
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Évaluer, **sans rien intégrer au produit**, les composants libres qui pourraient faire gagner du temps sur les chantiers BAO-3 (Gantt), BAO-6 (graphiques), BAO-23 (schémas : tableau blanc, organigramme des tâches, carte mentale, BPMN), BAO-20 (notes et wiki : éditeur riche), BAO-25 (sondages), BAO-2 (affichage en arbre). Candidats de départ, à compléter : Apache ECharts, Chart.js, Recharts ; Frappe Gantt, SVAR React Gantt, gantt-task-react ; Excalidraw, React Flow (xyflow), Mind Elixir, bpmn-js ; Tiptap, Lexical, BlockNote ; SurveyJS (formulaire) ; TanStack Table. Pour chacun : licence exacte (fichier du dépôt **et** du paquet publié, dépendances transitives), compatibilité avec une licence propriétaire, projet entretenu (dernière version, activité), poids ajouté, sécurité (alertes connues), fonctionnement sans Internet, traduction française, accessibilité ; un petit essai dans un dossier jetable **hors du produit** (une page React minimale) ; recommandation par chantier, points juridiques à faire relire.

## Résultats attendus

`docs/conception/BRIQUES_LIBRES_2026-11-18.md` : un tableau par chantier (candidat, licence, verdict « adoptable », « à faire relire » ou « écarté », raison), la recommandation, le gain estimé en jours, les points au propriétaire. Aucun fichier du produit modifié.

## Fichiers attribués (seuls modifiables)

- `docs/conception/BRIQUES_LIBRES_2026-11-18.md`
- `docs/chantiers/BAO-0-BRIQUES-LIBRES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- aucun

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

## Précisions du moment A pour BAO-0

- **MPXJ est retiré de ce chantier** : son évaluation appartient à IMP-MPP (BAO-1 de la revue).
- Pars des évaluations déjà écrites : `docs/analyse-2026-10-05-inventaire-bibliotheques.md` (vers la l. 95) et
  `DEPENDENCIES.md` (vers les l. 185-197) ; ne refais pas ce qui y est déjà établi, dis ce qui a changé.
- L'essai jetable se fait **hors du dépôt** (dossier temporaire de ta machine), jamais dans `src/` ni `tests/`.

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

1. Aucune demande de fichier : aucun fichier du produit n'a été modifié.
2. À l'adoption éventuelle d'Excalidraw (hors de ce chantier) : une **exception locale bornée** pour `pako`
   (« MIT AND Zlib ») et `khroma` (aucun champ de licence, fichier MIT), sur le modèle de la reconnaissance de Zlib
   limitée à ONE (`scripts/licences-lib.mjs:36-38`), plutôt qu'un ajout de `Zlib` à `PERMISSIVE` (relance 1, m7) ;
   forcer `nanoid` et `sass` par `overrides` avant tout `npm audit` (détail : § 6 du document de résultats).

## Questions au propriétaire

Détail et raisons : `docs/conception/BRIQUES_LIBRES_2026-11-18.md`, § 5. Rien n'est décidé par ce chantier.

1. Graphiques (BAO-6) : ECharts (proposé, +172 Kio), Recharts (+118 Kio) ou Chart.js (+52 Kio) ? Compromis poids
   contre travail ; la description accessible d'ECharts reste à réécrire.
2. Gantt (BAO-3) : affichage par SVAR React Gantt (gratuit ; recalcul, chemin critique et marge restent à écrire dans
   le noyau) ou prolongement de la frise maison ?
3. Éditeur riche (BAO-20) : en veut-on un, sachant que le format des sections publiées change ? Si oui, Lexical ou
   TipTap, présentés **à égalité** (aucune proposition ; faits comparés au § 5 du document).
4. Schémas (BAO-23) : par quoi commencer (carte mentale, organigramme des tâches, tableau blanc, BPMN) ? Tableau blanc
   (Excalidraw) et BPMN (bpmn-js) attendent une relecture juridique et de sécurité (§ 4 du document).
5. Sondages (BAO-25) : accord pour du code maison sur les formulaires existants plutôt que SurveyJS ?

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 : **évaluation remise** (session BAO-0).
  - **UC** : UC-15, UC-16, UC-21 en préparation seulement (aucune fonction livrée ; le document sert les chantiers
    BAO-2, BAO-3, BAO-6, BAO-20, BAO-23, BAO-25, non lancés).
  - **Fichiers modifiés** : `docs/conception/BRIQUES_LIBRES_2026-11-18.md` (nouveau) ; cette fiche. Aucun fichier
    partagé, aucun fichier du produit (`src/`, `tests/`, `scripts/`, `package.json` intacts).
  - **Repris de l'existant** : inventaire du 2026-10-05 (licences et constats déjà établis, non refaits) ;
    `isPermissive` de `scripts/licences-lib.mjs` (lu, appelé depuis un script hors dépôt, non modifié) pour juger les
    licences transitives.
  - **Vérifications exécutées** (détail en annexe du document) : `check-overlaps --statique --chantier BAO-0` avant
    tout changement → « aucun chevauchement trouvé », code 0 (deux remarques UC_PARTAGE à examiner par la revue :
    UC-16, UC-21) ; `npm view` de 38 paquets ; installation jetable hors dépôt (465 paquets) ; fermeture des licences
    transitives de 28 racines ; regroupement esbuild de 21 pages React (21 réussies après deux corrections de chemins
    CSS et le passage à l'API 9 de TanStack Table) ; essai Chromium réseau extérieur bloqué + axe-core sur 23 pages
    (23 affichées ; requêtes extérieures relevées pour SVAR, dhtmlx-gantt et Excalidraw par défaut) ; avis de
    sécurité du registre sur 438 paquets (HTTP 200) et `npm audit` (17 alertes, toutes sous Excalidraw) ; lecture des
    LICENSE de bpmn-js, tldraw, survey-creator-core, @blocknote/xl-docx-exporter, khroma, SVAR.
  - **Essais du produit** : aucun lancé (ni vitest, ni typecheck, ni e2e) : aucun code du produit touché, donc ni
    essai rouge ni mutation à prouver ; ignorés, sans objet pour une évaluation.
  - **Limites** : essai de rendu sans Vite, Electron ni feuilles du produit ; poids mesurés sur des pages minimales ;
    accessibilité par axe et une touche Tab seulement ; activité estimée par les publications npm ; aucun avis
    juridique ; gains en jours estimés, non relus par les chantiers concernés.
  - **Décisions ouvertes** : cinq questions au propriétaire ci-dessus ; huit points juridiques (§ 4 du document) ;
    format des sections publiées si un éditeur riche est retenu (ouvert depuis le 2026-10-05).
  - **Contrôle de fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-0` après les changements → « aucun chevauchement trouvé », code 0 (mêmes deux remarques UC_PARTAGE).
- 2026-11-18 : **Relance 1** (corrections de la relecture adverse indépendante : « conforme sur le périmètre, à corriger
  sur la rigueur juridique »). Partie de `claude/bao-0-briques`. Seuls les deux fichiers attribués sont modifiés.
  - **I1 (MPL-2.0) — fait.** BlockNote (§ 2.4 et point juridique 4) : conditions citées depuis
    `docs/DEPENDENCIES.md:42-53` (§ 3.1-3.2 source des fichiers couverts, § 3.3 intégration dans un logiciel
    propriétaire plus large, § 3.4 notices) ; adoption = décision explicite du propriétaire + exception bornée sur le
    modèle `ONE_MPL_EXCEPTION` (`scripts/licences-lib.mjs:21-27`) ; règles rappelées en tête du document.
    `dompurify` : paquet 3.4.18 lu (LICENSE Apache-2.0, LICENSE-MPL, en-tête double, aucun NOTICE) [V] ; utilisation
    proposée **sous Apache-2.0** [P], branche que `isPermissive` accepte déjà [V] ; choix à écrire dans l'avis livré.
  - **I2 (elkjs) — fait.** Identifiant « EPL-2.0 OR GPL-3.0-or-later » repris (inventaire du 2026-10-05, confirmé par
    le paquet 0.12.1 [V]) ; conditions EPL-2.0 lues dans le `LICENSE.md` du paquet : copyleft par module, source à
    rendre disponible (§ 3.1 a), clause « Secondary License » (§ 3.2 a, annexe A).
  - **I3 (éditeur) — fait.** Plus aucune proposition : Lexical et TipTap à égalité dans le § 2.4 et la question 3, avec
    les mêmes faits (poids, axe, offre payante, numérotation) et la même mesure de cadence (15 contre 69 versions
    stables en 12 mois). Le « Changé » du § 1 est retiré.
  - **I4 (ECharts) — fait.** Argument « rendu SVG, donc imprimable par `printToPDF` » retiré (aucun essai d'impression
    fait ; ajouté aux limites) ; ECharts reste une proposition [P] avec le compromis +120 Kio contre Chart.js et la
    description générée à réécrire. Cadence : nouveau § 2.0, même mesure pour 29 paquets, sans appréciation ; les
    remarques d'activité propres à une ligne (« mûr », « très actif ») sont retirées.
  - **m5 (Apache-2.0) — fait.** Point juridique 6 : § 4 (a) copie de la licence, (b) mention des modifications, (c)
    avis, (d) `NOTICE` ; `NOTICE` d'`echarts` 6.1.0 **présent [V]** (et `licenses/LICENSE-d3`) ; transitives Apache-2.0
    d'Excalidraw, bpmn-js et `@rjsf/core` : [H] non vérifié.
  - **m6 — fait.** React Flow : source citée (`dist/index.d.ts:181-187` et `README.md:34` du paquet 13.0.2 ; la MIT
    n'impose aucune mention) [V]. tldraw : « licence non lue » (le paquet ne contient qu'un lien), conditions de
    production marquées inconnues [H].
  - **m7 — fait.** Demande au coordinateur 2 et § 6 : exception locale bornée (`pako`, `khroma`) sur le modèle de
    `scripts/licences-lib.mjs:36-38`, au lieu de `Zlib` dans `PERMISSIVE`.
  - **m8 — corrigé, pas complété.** Les deux pages manquantes ne peuvent pas être nommées : le dossier jetable du
    premier passage n'existe plus (recherche `find / -name bao0` vide) et aucune trace n'a été gardée. Le nombre est
    corrigé à **19 pages nommées** (+ 2 variantes Excalidraw) au § 3, en annexe 6 et aux limites ; résultat axe de
    gantt-task-react signalé non consigné. L'essai n'a pas été refait (coût d'une réinstallation de 581 Mio jugé sans
    rapport avec la correction).
  - **m9 — fait.** Annexe 5 complétée : extraits et empreintes SHA-256 des LICENSE de bpmn-js, khroma, SVAR, relus à
    la relance 1 (ainsi que dompurify, echarts, elkjs, React Flow, tldraw).
  - **Vérifications exécutées** : `npm pack` de 8 paquets dans un dossier jetable hors dépôt (`$SP/r1/pk`), lecture des
    fichiers de licence ; `cadence.mjs` (npm view time, 29 paquets) ; `isPermissive` sur 4 expressions ; aucun paquet
    ajouté au projet, aucune dépendance adoptée.
  - **Contrôle de fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-0` → « aucun
    chevauchement trouvé », code 0 (mêmes deux remarques UC_PARTAGE : UC-21, UC-16).
