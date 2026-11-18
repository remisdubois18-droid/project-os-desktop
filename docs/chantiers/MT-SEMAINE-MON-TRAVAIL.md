# MT-SEMAINE — « À faire cette semaine » dans « Mon travail »

- **Branche** : `claude/mt-semaine`
- **UC** : UC-15
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 2, Sonnet 5.5, effort moyen
- **Mission** : Ajouter à « Mon travail » un encart « À faire cette semaine » (éléments qui me concernent, non terminés, échéance dans la fenêtre de la semaine (voir les précisions du moment A)), à côté de « En retard », « Réunions de la semaine » et « Décisions à prendre » ; même filtre « Tous mes projets » ; ouverture de la fiche au clic ; décision du propriétaire du 2026-11-18 (point (b) « vague 3 » n° 5 de l'ordre du jour). Si un contrat partagé doit changer, écris la demande.

## Résultats attendus

Encart présent, compté, ouvert au clic, prouvé par un e2e ; guide ch. 4 (« Mon travail »).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/my-work/**`
- `src/core/domain/my-work*.ts`
- `tests/unit/mt-semaine-*.test.ts`
- `tests/unit-web/mt-semaine-*.test.ts`
- `tests/e2e/mt-semaine-*.spec.ts`
- `docs/chantiers/MT-SEMAINE-MON-TRAVAIL.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- docs/guide/04-projets-vues.md (paragraphe « Mon travail »)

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

## Précisions du moment A pour MT-SEMAINE

- **Règle de « cette semaine »** (décision technique de l'orchestrateur, pour rester cohérent avec l'écran) : la même fenêtre
  que l'encart « Réunions de la semaine » de « Mon travail » (aujourd'hui et les six jours suivants, `my-work/data.ts`,
  vers la l. 227), en jours civils ; un élément déjà « En retard » n'y figure pas deux fois. Réutilise la fonction existante.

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

- `src/core/ui/templates.ts` (hors attribution) : `MY_WORK_ENCARTS` ne contient pas la clé `this-week`. Pour ne pas toucher ce fichier,
  la clé est déclarée dans `my-work/data.ts` (`MY_WORK_WEEK`, `myWorkEncarts()`) et ajoutée à la fin de la liste des encarts de l'écran ;
  les modèles fournis (`providedHome`) ne la portent pas, elle est donc reçue « en dernier » par toute disposition. Si le propriétaire veut
  la clé dans les trois modèles ou à une autre place, c'est une modification de `templates.ts` (et de `tests/unit/ui-documents.test.ts`).

## Questions au propriétaire

(aucune)

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 — MT-SEMAINE, session de réalisation (UC-15). **Résultat vérifié** : encart « À faire cette semaine » présent, compté, ouvert au clic.
  - **Règle** (décision de l'orchestrateur, reprise telle quelle) : éléments ouverts à échéance dans [aujourd'hui ; aujourd'hui+6] (`weekEnd` de
    `loadMyWork`, la fenêtre des réunions de la semaine) ; borne basse = aujourd'hui, donc jamais un élément déjà « En retard ». Seuls les types
    ayant un rôle « échéance » comptent (une date de réunion n'est pas une échéance).
  - **Repris** : `viewCardEntries` (éléments ouverts, date utile, tri) ; `loadMyWork`/`weekEnd`, `scopeWork`/`hasMine`, `workRows`/`rowMeta`,
    `MyWorkFullList` (liste complète au-delà de douze lignes), `designatedOn` pour « me concerne ». Rien de recopié.
  - **Fichiers créés** : `src/core/domain/my-work-week.ts`, `tests/unit-web/mt-semaine-encart.test.ts`, `tests/e2e/mt-semaine-encart.spec.ts`.
    **Modifiés** : `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`. **Partagé (ajout seul, fin de fichier)** :
    `docs/guide/04-projets-vues.md` — nouvelle section « Mon travail : « À faire cette semaine » » (le guide n'avait pas de paragraphe « Mon travail »).
    Aucun contrat, catalogue des droits, `recovery-fields.ts` ni méthode d'écriture touchés ; aucune couleur nouvelle.
  - **Vérifications** : `check-overlaps --statique --chantier MT-SEMAINE` : aucun chevauchement (avant). `npm run typecheck` : sans erreur ;
    `npm run lint:boundaries` : conforme. `vitest` (un à la fois) : `mt-semaine-encart` 3/3 verts (rouge d'abord : 3 échecs, `dueThisWeek`
    existait déjà mais l'essai de fenêtre a aussi échoué sur un état de test erroné corrigé ensuite) ; non-régression `pil-mon-travail-moi`,
    `ux-mon-travail-liste`, `ux-mon-travail-copie`, `ui-documents` : 50/50 verts avec le nouveau fichier (0 ignoré). **Cinq mutations tuées** :
    borne haute `<=`→`<`, borne basse supprimée, filtre « me concerne » retiré, encart absent de `hasMine`, filtre « rôle échéance » retiré.
    e2e (`build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 run-e2e.mjs`) : `mt-semaine-encart` 1/1, `pil-mon-travail` 1/1, `ux-mon-travail-liste` 3/3.
  - **Limites** : l'e2e couvre l'espace individuel (nom du profil) ; le cas « équipe » est couvert par l'essai unitaire (compte) seulement.
    Un élément de type « décision » à échéance peut figurer dans « À faire cette semaine » et dans « Décisions à prendre » (seul le doublon avec
    « En retard » est exclu, comme demandé). Fuseau : `today` suit l'horloge du poste, comme le reste de l'écran. Ni capture d'écran du guide ni
    dark theme revus. Dépendances installées par `npm ci --ignore-scripts` puis Electron par le script du dépôt (aucun fichier suivi modifié).
  - **Décisions ouvertes** : clé `this-week` dans `templates.ts` (voir la demande ci-dessus) ; aucune ligne de contrat à verser au § 8.
