# SM-33-STUDIO-DUREES-JOURS-TRAVAIL — Durées d'étape et formules en jours de travail (D-132 (2), D-136, D-145)

- **Branche** : `claude/sm-33-studio-durees-jours-travail`, depuis la tête de `claude/scr-integration` **`c6d7dae2`** [V exécuté : `git log`, SM-10 à SM-16 et CAL-a à CAL-l intégrés, D-194].
- **Identifiant de chantier** : `SM-33-STUDIO-DUREES-JOURS-TRAVAIL` (lot SM-33 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-33 » ; §3.2 socle d'essais, §3.3 migrations, §3.4 un seul détenteur par contrat, §3.5 files, §3.6 mots).
- **UC** : UC-09 (étapes et date de jalon suggérée), UC-20 (jalons), UC-08 (édition des étapes dans le Studio). Couverts **seulement sur preuve** (voir « Limites »).
- **Décisions** : **D-132 (2)** (« Partout dans le produit on compte que les jours de travail ») ; **D-136 (1)** (calendrier de la personne nommée, sinon de l'équipe) et **(3)** (versions publiées inchangées ; les durées et formules des méthodes **publiées** restent en jours du calendrier) ; **D-145** (« Au choix dans chaque méthode » : réglage par méthode, versions déjà publiées en jours du calendrier) ; **D-194** (SM-14 à SM-16 clos, SM-33 lancé sous Sonnet, fiche écrite par la session).
- **Dépendances** : SM-13 (porte `durationUnit`, clos), CAL-b et CAL-c (calendriers, clos), file `core/**` (942, SM-17 passe **avant** : voir « Fichiers »).
- **Estimation** : 12 à 22 $ [H] (plan).

## Cartographie de départ ([V] lu à `c6d7dae2`)

- **Où une durée d'étape devient une date.** **Un seul endroit** : `suggestMilestoneDates` (`src/core/domain/phases.ts:149-174`). Pour chaque étape, `start` (entrée dans l'étape, création du projet pour la première, sinon fin de l'étape précédente) puis **`addDays(start.date, n)`** (`:158`) avec `n = phaseDef.suggestedDurationDays` (entier de 1 à 3650, `method.ts:423`) ; le texte de la base de calcul est `"${n} jours après …"` (`:159`). Appelée **seulement** par `PhaseService.phaseStates` (`src/backend/modules/core/phases.ts:289-300`), qui la range dans `PhaseState.suggestedEnd` et `suggestionBasis`. `plan` (`:306-`) compare la date saisie à cette suggestion pour tracer « date suggérée » ; **la suggestion n'est jamais écrite** (`planned_end` ne change que par `phases.plan`). Aucune autre durée de la méthode ne devient une date (`grep suggestedDurationDays src/` : contrat, `phases.ts`, `method-diff.ts`, les 8 méthodes de la bibliothèque, `MethodViewer.tsx:217` et `ViewsPhasesEditor.tsx:312-332` en écran).
- **« Formules ».** Les formules des champs (`src/core/domain/expressions.ts`) ont `days_between` et `add_days` (jours du calendrier, :59-67), sans lien avec les durées d'étape. **Rien dans le plan ni dans une décision ne dit quelle formule neuve existe** : voir Demande 3.
- **`addWorkdays` sur la tête actuelle.** `src/core/domain/workdays.ts:285` (le plan citait `:107-121` de la branche `cal-a-domaine`, périmé [V]) : `addWorkdays(cal, from, n)`, **`from` exclu**, `n` entier ≥ 0, `RangeError` sinon ou si 2999-12-31 est atteint. Le noyau est clos : lu, jamais écrit.
- **Lecteur de calendrier.** Pur : `calendarFor(name, calendars, options)` (`src/core/domain/workcal-resolve.ts:142`) rend `{ calendar, origin, person }` (personne → projet porté → équipe → départ lundi à vendredi, `DEFAULT_WEEKDAYS` `:22`). Côté serveur, **lecteur unique** `readCalendarOf(db, name, { projectId })` (`src/backend/modules/workcal/read.ts:261`), qui gère aussi un projet tenu par un prêt (copie portée, CAL-i). Les modules qui l'appellent ont chacun une exception nominative dans `scripts/check-boundaries.mjs:40-58` (rules, automations, projectfile ; `readCalendars` : finance, portfolio, access, planning). **`backend/modules/core/phases.ts` n'en a pas** : voir Demande 1.
- **Qui est « la personne nommée » d'une étape.** `PhaseDef.ownerRole` (`method.ts:425`, « information, jamais une condition ») ; la personne qui tient ce rôle est `projects.role_assignments[ownerRole].person` (lue par `PhaseService.assignments`, `core/phases.ts:206`). **Proposition** [P, réversible] : on compte avec cette personne s'il y en a une, sinon avec l'équipe ; une étape sans `ownerRole` ou dont le rôle n'est tenu par personne est comptée avec l'équipe. Aucune règle neuve : D-136 (1) appliqué à l'étape (voir Demande 4).
- **Marqueur `durationUnit` (SM-13).** Contrat `src/core/contracts/method-v2.ts:210-219` : `DURATION_UNITS = ['calendar', 'work']`, `durationUnit` facultatif à la racine de la définition v2. Modèle interprété `src/core/domain/method-reader.ts:267,303` : `MethodModel.durationUnit` = `definition.durationUnit ?? 'calendar'` (v1 comme v2). `minimalForm` retire `'calendar'` (`:156`) : un brouillon qui choisit « jours du calendrier » redevient v1 s'il n'a rien d'autre de v2. `method-diff.ts:314` dit déjà « jours de travail / jours du calendrier » dans « Ce qui change ». **`MethodDefinition` (v1) n'a pas ce champ en type** : lire par `interpretMethod(def).durationUnit`, jamais par un cast sur la forme stockée.
- **Écran.** `ViewsPhasesEditor.tsx:312-332` : champ « Durée indicative de la phase N (jours, facultatif) » dans `PhasesEditor` (`:264`, props `def`, `onChange(def)`) ; c'est le **seul fichier** d'écran retenu pour le choix de l'unité (voir « Fichiers »). `MethodViewer.tsx:217` écrit « durée indicative : N jours » : voir Demande 2.
- **Essais voisins** [V lu] : `tests/unit/milestone-suggestion.test.ts` (suggestion en jours du calendrier, à garder verte), e2e `milestone-suggestion.spec.ts`, `cal-echeances-jours.test.ts` (modèle d'essai de jours de travail avec calendrier).

## Forme proposée (réversible ; [D] décision citée, [P] proposition, [O] point ouvert)

1. **Unité par méthode** [D] D-145. Sans `durationUnit`, ou `'calendar'` : **jours du calendrier**, comme aujourd'hui, au caractère près (date et texte). Une version **publiée** n'est jamais modifiée (D-136 (3)) : une v1 reste en jours du calendrier tant que personne ne la copie et ne choisit « jours de travail » dans le brouillon.
2. **Date proposée, jamais déplacée** [D]. Avec `'work'` : `suggestedEnd = addWorkdays(calendrier, début, n)` ; **aucune date enregistrée ne bouge** (`planned_end`, entrées, sorties, décisions : intacts) ; seule la **suggestion affichée** change, à la lecture. Une date déjà proposée avant le choix n'est pas « recalculée » sur un projet : le projet reste sur la version qu'il a.
3. **Texte de la base de calcul** [P] : « 20 jours de travail après la création du projet (lundi 2 novembre 2026) » ; en jours du calendrier, texte **inchangé**.
4. **Calendrier** [D] D-136 (1) : de la personne nommée (proposition ci-dessus), sinon de l'équipe, lu **côté serveur** par `readCalendarOf(db, nom, { projectId })` (jamais un calendrier d'écran, D-158) ; projet prêté : jours portés (CAL-i). Calendrier illisible (`carried_unreadable`) : la suggestion de cette étape manque (`null`) avec la phrase déjà dite par CAL-i ; **jamais** un repli sur les jours du calendrier [P].
5. **Calcul pur** dans un **fichier neuf** `src/core/domain/step-durations.ts` : `suggestEnd(start, n, unit, calendar | null)` → `{ date, basis }`, sans accès à la base. Il appelle `addWorkdays` du noyau des jours de travail ; `addDays` de `dates.ts` pour le calendrier.
6. **Studio** [P] : dans `PhasesEditor`, un choix « Les durées des étapes se comptent en : jours du calendrier / jours de travail » (deux choix écrits en toutes lettres, « jours du calendrier » par défaut), un seul réglage par méthode ; le libellé du champ de chaque étape suit ce choix ; aucune clé technique en vue.
7. **Hors lot** : un nouveau type de formule (Demande 3) ; durées de sécurité, préparation de réunion (restent en jours du calendrier, D-136 (3)) ; le texte « durée indicative » du visionneur (Demande 2) ; contrats `method.ts` et `method-v2.ts` (ne changent pas).

## Critères du plan, mot pour mot

(1) Version d'avant le Studio : 20 jours dès le lundi 2 novembre 2026 donnent le dimanche 22 novembre.
(2) Choix « jours de travail » : la date égale `addWorkdays` ; 20 jours de travail dès le lundi 2 novembre 2026, 11 novembre férié, donnent le mardi 1er décembre.
(3) Formules existantes inchangées.
(4) Aucune date enregistrée ne bouge.
(5) Sans `durationUnit`, jours du calendrier [D] D-136 (3).

| Critère | Essai qui le prouve | À l'écriture |
|---|---|---|
| (1) 22 novembre | `sm33-durees-jours` (pur) ; `sm33-durees-etapes` (API, méthode v1 de la bibliothèque) | (1) vert à l'écriture : **témoin**, mutation écrite |
| (2) 1er décembre, = `addWorkdays` | `sm33-durees-jours`, `sm33-durees-etapes` (méthode v2 `work`, 11 novembre férié par le calendrier de l'équipe) ; e2e | rouge attendu (fonction absente) |
| (3) formules existantes inchangées | `expressions` existants + témoin `add_days`/`days_between` au même résultat | témoin |
| (4) aucune date enregistrée ne bouge | `sm33-durees-etapes` : `planned_end`, entrées et décisions identiques avant et après le choix ; `phases.plan` inchangé | rouge ou témoin, dit au journal |
| (5) sans `durationUnit`, calendrier | `sm33-durees-jours`, les 19 méthodes de la bibliothèque : suggestion identique à la référence | témoin, mutation écrite |
| Calendrier de la personne, sinon l'équipe | `sm33-durees-etapes` (rôle tenu / non tenu / personne au rythme différent) | rouge attendu |
| Écran : choix de l'unité | `tests/unit-web/sm33-ecran-unite.test.ts`, e2e | rouge attendu |

## Fichiers attribués (liste FERMÉE)

Neufs : `src/core/domain/step-durations.ts` ; `tests/unit/sm33-durees-jours.test.ts` ; `tests/integration/sm33-durees-etapes.test.ts` ; `tests/unit-web/sm33-ecran-unite.test.ts` ; `tests/e2e/sm33-durees.spec.ts` ; cette fiche.

**Hunks annoncés** dans des fichiers de la file `core/**` (942) — SM-17 passe en premier, ORCH fusionne ; chaque hunk est minimal et ne touche ni documents attendus, ni points, ni clôture :
- H1 — `src/core/domain/phases.ts`, fonction **`suggestMilestoneDates`** : un paramètre facultatif de plus (le compteur de jours de l'étape) et l'appel à `suggestEnd` à la place de `addDays` (`:158-159`) ; sans ce paramètre, comportement et texte **inchangés**.
- H2 — `src/backend/modules/core/phases.ts`, fonction **`phaseStates`** (`:289-300`) : construit le compteur d'après `interpretMethod(def).durationUnit` et `readCalendarOf` (une lecture par étape à calendrier distinct) ; un import.

Écran : **un seul fichier** `src/renderer/features/studio/ViewsPhasesEditor.tsx` (composant `PhasesEditor`, choix de l'unité et libellé du champ de durée).

Lus, jamais écrits : `src/core/domain/workdays.ts`, `workcal-resolve.ts`, `public-holidays.ts`, `src/backend/modules/workcal/*`, `method.ts`, `method-v2.ts`, `method-reader.ts`. **`DraftEditor.tsx` n'est pas touché.**

## Demandes (à ORCH, P-6)

1. **`scripts/check-boundaries.mjs`** : ajouter l'exception nominative `{ from: 'backend/modules/core/phases.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] }` (modèle : les lignes de `rules` et `automations`). Sans elle, `npm run lint:boundaries` échoue sur H2. Je **ne modifie pas** ce fichier.
2. **`src/renderer/features/studio/MethodViewer.tsx:217`** : la phrase « durée indicative : N jours » doit dire l'unité de la méthode (« jours de travail » / « jours du calendrier »). Fichier d'un autre lot : à ORCH.
3. **Formules** : le plan parle de « nouvelles formules » mais aucun type de formule en jours de travail n'est décidé ; en ajouter un change le contrat des expressions (hors lot). Le lot **ne l'invente pas** : critère (3) tenu par témoin. Décision de fond à poser si le propriétaire le veut.
4. **Étape sans personne nommée** : confirmer la proposition « rôle de l'étape (`ownerRole`), sinon l'équipe ».

## Règles de travail

Applique `CLAUDE.md`. Essais rouges d'abord, constatés pour la bonne raison, commités avant le code ; chaque vert à l'écriture a sa mutation annulée, notée au journal ; `npm run typecheck` à 0 erreur à chaque commit ; aucun essai hors `tests/unit-web` n'importe un module d'écran, ni un module qui importe React ou `api/client.ts`, pas même un type ; apostrophe ’, mots simples, aucune clé technique à l'écran, aucun « (s) » ; ne commite jamais `.claude/worktrees` ; **un projet existant ne change pas**, une version publiée non plus ; aucune règle métier inventée : ce que ni le plan, ni une décision du propriétaire ne dit reste une proposition réversible dite telle, ou une Demande. À la fin : `npm run check` (`formats-matrix` : échec connu du conteneur), e2e du lot par `node scripts/run-e2e.mjs <fichiers>`, e2e complet (échecs connus : OneNote, Access, `formats-matrix`, `t6-inserer-colonne`, `f1b-signature-fichier` sous charge). Restitution : critères un par un, fichiers, commandes et résultats, limites, Demandes.

## Journal

- 2026-11-10 — Fiche écrite avant tout code (cartographie lue à `c6d7dae2`). Rien d'autre.
- 2026-11-10 — **Essais rouges** (typecheck à 0 ; `npm ci` fait dans le conteneur). Écart dit : le 4e paramètre de `suggestMilestoneDates` et l'export `withDurationUnit` n'existent pas encore ; les essais passent par un type élargi (`as unknown as`) au lieu d'un `import()` dynamique, pour que le typecheck reste à 0.
  - `sm33-durees-jours` (pur) : **6 rouges** (jours de travail : 1er décembre, 30 novembre sans férié, singulier et chaîne, compteur par étape, date prévue intacte, borne 2999) pour la bonne raison : le compteur est ignoré, la réponse est la date en jours du calendrier (ex. reçu `2026-11-22`, attendu `2026-12-01`). **4 verts à l'écriture, témoins** : le 11 novembre est férié d'office et le 2 est travaillé ; critère (1) sans compteur et avec compteur « calendrier » ou absent ; formules `add_days` et `days_between`.
  - `sm33-durees-etapes` (API) : **5 rouges** (travail égal `addWorkdays`, fermeture/rythme de l'équipe, jours de Paul, rôle non tenu, date prévue puis suite en jours de travail), même raison ; **3 verts, témoins** : méthode sans unité, unité « calendar » écrite, version publiée inchangée.
  - `sm33-ecran-unite` (écran) : **3 rouges** (choix absent, libellé, `withDurationUnit` absente) ; 1 vert témoin (aucune clé technique à l'écran).
  - Mutations des témoins : à noter ci-dessous au moment du vert.
- 2026-11-10 — **Code** : `step-durations.ts` (neuf, pur) ; H1 `suggestMilestoneDates` (4e paramètre facultatif, `addDays` retiré de l'import devenu inutile, la constante `days` remplacée par `stepDurationWords`) ; H2 `PhaseService.phaseStates` → nouvelle méthode privée `stepCounting` (lit `interpretMethod(def).durationUnit`, le rôle `ownerRole` → personne, `readCalendarOf(db, personne, { projectId })`, `PosError` du calendrier porté illisible → pas de date) ; écran : `ViewsPhasesEditor.tsx` (`withDurationUnit`, choix de l'unité, libellé du champ). Les 4 essais verts : `sm33-durees-jours` 10/10, `sm33-durees-etapes` 9/9, `sm33-ecran-unite` 4/4 ; `milestone-suggestion`, `phases`, `phase-roles` verts.
  - **Erreur d'essai corrigée** : l'attendu « 3 jours de travail depuis le lundi 9 novembre = jeudi 12 » oubliait le férié du 11 ; le bon attendu est le vendredi 13 (corrigé dans l'essai, pas dans le code).
  - **Mutations des témoins** (chacune constatée rouge, puis annulée, `git status` revérifié) : M1 « l'unité calendrier est comptée en jours de travail » → rouge sur critère (1)/(5) ; M2 bis « toute méthode est comptée en jours de travail, même sans unité » → 3 rouges (sans unité, `calendar` écrit, version publiée) ; M3 « le choix `work` est ignoré côté serveur » → 6 rouges ; M4 « le libellé écrit la valeur technique » → 3 rouges ; M5 « `add_days` décalé d'un jour » → rouge sur le témoin des formules. Une première mutation M2 (`=== 'calendar'`) n'avait aucun effet (équivalente) : rejetée, refaite en M2 bis. Témoin sans mutation possible : « le 11 novembre est férié d'office » (donnée du noyau, lue seulement) — sa sensibilité est portée par M1 et le test « sans le férié : 30 novembre ».
  - **Frontières** : `npm run lint:boundaries` rouge sur `core/phases.ts → workcal` : attendu tant que la **Demande 1** n'est pas accordée.
- 2026-11-10 — **Libellé conservé** : l'e2e existant `milestone-suggestion.spec.ts` cherche « Durée indicative de la phase 1 (jours, facultatif) » ; ce libellé reste **identique** pour une méthode sans unité (le mot ne change que pour « jours de travail »). L'essai d'écran a été ajusté en conséquence avant le commit.
  - **E2E** `sm33-durees.spec.ts` (écrit **après** le code, écart dit) : choisir « jours de travail », durée 20, publier, créer un projet : la date suggérée affichée est `addWorkdays` du calendrier de l'équipe (le 10 novembre 2026 : **9 décembre 2026**, contre 30 novembre en jours du calendrier), son calcul dit « 20 jours de travail après l’entrée dans la phase (10/11/2026) », et la date prévue reste vide ; aucun mot technique dans l'écran des étapes ni dans la ligne du jalon. Vert avec `milestone-suggestion` (2/2). **Mutation** (choix `work` ignoré côté serveur, build neuf) : rouge (reçu « 30/11/2026 (20 jours après … »), annulée, build refait.

## Restitution (2026-11-10, session SM-33)

**Critères un par un**
1. Version d'avant le Studio : 20 jours dès le lundi 2 novembre 2026 → dimanche 22 novembre. **Prouvé** (`sm33-durees-jours`, pur ; témoin, mutation M1 ; API : méthode sans unité = `addDays`).
2. « Jours de travail » : date = `addWorkdays` ; 20 jours de travail dès le 2 novembre 2026, 11 novembre férié → mardi 1er décembre. **Prouvé** (pur, API, e2e réel : le 10 novembre 2026 → 9 décembre 2026). Calendrier de la personne qui tient le rôle de l'étape, sinon de l'équipe : prouvé par l'API.
3. Formules existantes inchangées. **Prouvé** par témoin (`add_days`, `days_between`, mutation M5) ; aucune formule neuve (Demande 3).
4. Aucune date enregistrée ne bouge. **Prouvé** (API : date prévue, entrées, historique identiques ; la suggestion n'est jamais écrite).
5. Sans `durationUnit`, jours du calendrier. **Prouvé** (pur, API, `milestone-suggestion` pur, intégration et e2e inchangés ; mutation M2 bis).

**Fichiers** : neufs `src/core/domain/step-durations.ts`, 4 fichiers d'essais (`tests/unit/sm33-durees-jours`, `tests/integration/sm33-durees-etapes`, `tests/unit-web/sm33-ecran-unite`, `tests/e2e/sm33-durees.spec.ts`) ; hunks annoncés H1 `domain/phases.ts` (`suggestMilestoneDates`), H2 `backend/modules/core/phases.ts` (`stepCounting`, `phaseStates`) ; écran `ViewsPhasesEditor.tsx`. Rien d'autre (ni `DraftEditor.tsx`, ni contrats, ni noyau des jours de travail).

**Commandes et résultats** (tête de code `687d6a7fe`, ce fichier ensuite)
- `npm run typecheck` : 0 erreur à chaque commit.
- `npm run lint:overlaps` : « aucun chevauchement trouvé ». `npm run lint:boundaries` : **1 écart attendu** (`core/phases.ts → workcal`, Demande 1) ; de ce fait `npm run check` (qui enchaîne) s'arrête là : les étapes ont été lancées séparément.
- vitest complet : 14 481 réussis, 147 ignorés, 1 attendu en échec, **19 échecs** (`documents-one`, `formats-pieces` ×2, `formats-matrix`, `one-wasm-component`, `one-wasm-parity` : ONE/formats, composant absent du conteneur ; aucun fichier du lot).
- e2e du lot (`sm33-durees`, `milestone-suggestion`) : 2/2.
- e2e complet : **516 réussis, 7 ignorés, 2 échecs** : `documents-one` (OneNote, connu) et `t12-echeances` (**non connu** ; rejoué seul : 2/2 verts ; le passage a traversé minuit, hypothèse non prouvée).

**Limites** : rien vu par une personne, rien sous Windows ; le visionneur de méthode dit encore « jours » (Demande 2) ; un projet prêté dont les jours portés sont illisibles n'a pas de date proposée pour les étapes en jours de travail (choix [P]) ; aucun essai de l'étape « en cours » d'un projet dont le rôle change de personne en cours de route (la suggestion suit simplement la personne actuelle, à la lecture) ; e2e écrit après le code (mutation faite).

**Demandes ouvertes** : 1 (exception de frontière `core/phases.ts → workcal/read.ts`, à ajouter à `check-boundaries.mjs`), 2 (`MethodViewer.tsx:217`), 3 (formule neuve : décision de fond), 4 (rôle de l'étape comme personne nommée : à confirmer) ; ligne au registre (moment A d'ORCH).

## Clôture (ORCH, 2026-11-11)

Intégré et clos par l'intégration g33 (D-195) ; résultats, réponses aux Demandes et points ouverts : D-195 et `docs/chantiers/controle/revue-2026-11-11-g33-sm17-sm33.md`.
