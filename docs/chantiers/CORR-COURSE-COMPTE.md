# CORR-COURSE-COMPTE — Aucun faux refus au Journal quand on change de compte

- **Branche** : `claude/corr-course-compte` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `CORR-COURSE-COMPTE`.
- **UC** : UC-36 (comptes et droits), UC-37 (traçabilité : le Journal ne contient que des refus réellement tentés). Correction ; aucune fonction neuve.
- **Décision** : **D-116, confirmée par le propriétaire le 2026-11-02** (« Oui, corriger ») : une lecture préparée par l'écran pour un compte, qui arrive après un changement de compte, est refusée **sans rien lire ni écrire et sans inscription au Journal** ; **tous les vrais refus restent inscrits**.
- **Estimation** : 6 à 12 $ [H]. Un seul lot.

## Constats (relus le 2026-11-02 sur la tête d'intégration ; rouvre-les avant de coder)

1. **La garde du noyau existe déjà** (U-16 (a)) : `src/backend/modules/access/index.ts`, `guardApi` : si l'appel porte `expectedAccountId` et que le compte courant diffère, `PosError('CONFLICT', …, { reason: 'account_changed' })` **avant toute décision et sans inscription** (méthodes de `ACCOUNT_REFRESH_METHODS` exemptées). Transport : `src/main/main.ts` (canal d'appel, forme bornée) → `src/backend/api/dispatcher.ts` (seulement l'appel direct d'un écran, profondeur 0, jamais au rejeu).
2. **Le trou est côté écran** : `src/renderer/api/client.ts` garde **un seul** `expectedAccountId` global, mis à jour par **toute** lecture de `access.status` réussie (`callOnce`). Scénario constaté à l'intégration de T8 (D-113) : l'écran A lit le droit (`permissionFor` : `access.status` puis `access.myPermissions`) sous le compte X ; le compte passe à Y ; l'écran B relit `access.status` → `expectedAccountId = Y` ; l'appel de A (`board.get`) part avec `Y`, passe la garde et s'exécute sous Y → refus inscrit au Journal pour Y, qui n'a rien tenté. Limite écrite en tête de `src/renderer/components/permissions.ts` (LIV-20261006-0735-U, MC84-U-3).
3. Essais qui l'ont montré (D-113) : `tests/e2e/ux-droits-sans-trace.spec.ts`, `tests/e2e/a5b-fiche-supprimee.spec.ts`, `tests/e2e/uc08-lecture-limitee.spec.ts` (rouges sous charge quand le tableau de bord lisait davantage ; la répartition de T8 est depuis repliée au départ). 35 appels de `permissionFor` dans `src/renderer` (65 fichiers citent `permissionFor`, `callIfAllowed`, `isAllowed`, `callOrIfAllowed` ou `readProjectRights`).

## Forme attendue (à confirmer à l'étape 0 ; la session choisit la forme la plus petite qui ferme le trou)

**Épingler le compte au moment de la décision de droit** : la lecture du droit (`permissionFor` et ses dérivés) rend aussi le compte pour lequel elle a décidé (celui que `access.status` a rendu **dans cette même lecture**), et l'appel qui en découle porte **ce** compte comme `expectedAccountId`, pas la valeur globale du moment. Une lecture préparée sous X qui part après le passage à Y est alors refusée par la garde existante (`account_changed`, sans Journal), et l'écran se recharge comme aujourd'hui (`onAccountChanged`). Pistes : une fonction de `client.ts` qui appelle avec un compte épinglé (par exemple `callFor(account, method, params)`), et `callIfAllowed`, `callOrIfAllowed`, `readProjectRights` qui l'emploient ; les sites qui écrivent `permissionFor(…)` puis `call(…)` à la main passent par l'aide commune (liste relevée à l'étape 0, adaptée site par site, sans changer leur comportement hors changement de compte). **Ne change pas la garde du noyau** (elle est juste) sauf si l'étape 0 prouve un manque ; aucune règle de droit ne change ; aucun vrai refus n'est retiré du Journal.

## Mission

**Étape 0** (aucun code) : SHA ; relis `client.ts`, `permissions.ts`, la garde, le dispatcher ; liste au journal chaque site « droit puis appel » et sa forme.

**Étape 1 — essais rouges d'abord** : (a) essai d'écran (`tests/unit-web/corr-course-compte.test.ts`, sans `.tsx` dans le projet node) : droit lu sous X, statut relu sous Y par un autre écran, l'appel préparé part avec X épinglé ; (b) essai d'intégration (`tests/integration/corr-course-compte.test.ts`) : un appel portant un compte attendu périmé est refusé `account_changed`, rien n'est inscrit au Journal, rien n'est lu ; un vrai refus (compte courant sans droit, compte attendu juste) **reste inscrit** ; (c) e2e `tests/e2e/corr-course-compte.spec.ts` : changement de compte pendant que le tableau de bord, le Kanban et la répartition (dépliée) chargent → aucun refus inscrit ; répété (`--repeat-each=5`).

**Étape 2 — correction** ; essais verts ; rejoue `ux-droits-sans-trace`, `a5b-fiche-supprimee`, `uc08-lecture-limitee`, `t8-comptes-limites`, `tl3-comptes-limites` avec `--repeat-each=5`.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest complet, **e2e complet** ; journal, limites (dont : une écriture préparée sous X qui arrive sous Y est elle aussi refusée sans être faite, ce qui est voulu ; à dire).

## Fichiers attribués (seuls modifiables)

- `src/renderer/api/client.ts` (uniquement l'appel avec compte épinglé ; fichier de COORD ; passage accordé le 2026-11-02 par ORCH, annonce dans `docs/coordination/LIVRAISONS.md`).
- `src/renderer/components/permissions.ts` (uniquement l'épinglage du compte dans la lecture du droit et les aides d'appel ; fichier de U et d'IDENTITE ; passage accordé le 2026-11-02 par ORCH, annonces aux journaux de U et d'IDENTITE).
- Les écrans qui lisent un droit puis appellent, **sauf les fichiers que T7a+T7b modifie en ce moment** (`ChecklistCaseConvert.tsx`, `ChecklistPanel.tsx`, `ItemEditor.tsx`, `checklist-text.ts`, `views/KanbanCard.tsx`, `views/KanbanCardBadges.tsx`, `views/card-copy-run.ts`, `views/case-convert-run.ts`, `views/use-card-copy.ts`, `views/use-card-counts.ts`, `views/use-case-convert.ts` : si l'un d'eux doit changer, écris-le en Demande, ORCH le fera à l'intégration) (uniquement le remplacement de l'appel par l'aide commune ; liste exacte relevée à l'étape 0 et écrite au journal avant toute modification ; fichiers de U et des chantiers du Kanban clos ; passage accordé le 2026-11-02 par ORCH).
- `src/backend/modules/access/index.ts` (uniquement si l'étape 0 prouve un manque de la garde ; fichier de K ; passage accordé le 2026-11-02 par ORCH, annonce au journal de K).
- Nouveaux : `tests/unit-web/corr-course-compte.test.ts`, `tests/integration/corr-course-compte.test.ts`, `tests/e2e/corr-course-compte.spec.ts`.
- `docs/chantiers/CORR-COURSE-COMPTE.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-02 — **Accord d'ORCH avant lancement** (D-116) : annonces P-6 écrites aux journaux de U et de K et à `docs/coordination/LIVRAISONS.md` ; T7a+T7b tourne en parallèle sur les fichiers listés en exception : ne les touche pas. Enchaîne les étapes 0 à 3 SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement (toute idée de retirer un vrai refus du Journal est une décision du propriétaire : arrête-toi).

2026-11-02 — **Étape 0** : base = tête de `claude/scr-integration`, SHA `67122a5c576d35b051f03fa88c954add2f893d92`. Garde du noyau relue (`guardApi`, dispatcher, `main.ts`) : juste, **inchangée** (`access/index.ts` non touché). Sites « droit puis appel à la main » adaptés : `use-board-state`, `use-archive-state`, `use-done-state`, `use-labels-state`, `ProjectHistory`, `recordings/reads`. Sites « `readProjectRights` puis appels » adaptés : `reminders/data`, `my-work/data`, `projects/deleted-items`, `meetings/AllMeetingsPage`, `trash/TrashPanel`. `callIfAllowed` épingle seul. Sites qui lisent un droit pour l'afficher sans appel dépendant : inchangés. Aucun fichier de l'exception T7a+T7b touché (`use-card-copy.ts` et `ItemEditor.tsx` lisent des droits : voir Limites).

2026-11-02 — **Étape 1** : essais d'abord. Écran `tests/unit-web/corr-course-compte.test.ts` (rouge avant : `decisionFor` absent, appel parti sous le compte global). Intégration `tests/integration/corr-course-compte.test.ts` : verte d'emblée (la garde du noyau est juste ; l'essai la fige, et prouve qu'un vrai refus reste inscrit, avec ou sans compte attendu). E2e `tests/e2e/corr-course-compte.spec.ts` : **rouge 5/5 sur la base** (refus inscrits), vert 5/5 après correction.

2026-11-02 — **Étape 2** : `client.ts` (`callFor`, `accountOfStatus`, compte épinglé aussi au rejeu coffre et projet donné) ; `permissions.ts` (`decisionFor`, `ProjectRights.account`, `callIfAllowed` épinglé) ; écrans ci-dessus. Simulations du client de 18 essais d'écran adaptées (`tests/helpers/client-pin-mock.ts`). `--repeat-each=5` sur ux-droits-sans-trace, a5b-fiche-supprimee, uc08-lecture-limitee, t8-comptes-limites, tl3-comptes-limites : 35/35 verts.

2026-11-02 — **Étape 3** : typecheck, `lint:boundaries`, `lint:overlaps` verts ; vitest unit-web 189 fichiers / 1874 essais verts ; e2e complet : 409 verts, 7 ignorés, 2 rouges — `documents-one` (composant ONE absent de ce poste, hors périmètre) et `f1b-signature-fichier` (rouge une fois sous charge, 6/6 vert rejoué seul ; fichier sans lien avec les comptes courus).

## Demandes au coordinateur

- À l'intégration : `use-card-copy.ts` (`permissionFor` puis appels) et `ItemEditor.tsx` (`permissionFor`, `callIfAllowed`), fichiers de T7a+T7b, ne sont pas épinglés. `callIfAllowed` l'est déjà pour ses appels ; seuls les appels manuels après `permissionFor` restent sur le compte appris.

## Limites

- Un appel manuel après `permissionFor` (sans `decisionFor`/`callFor`) suit encore le compte appris du client : ancienne limite, écrite en tête de `permissions.ts`.
- Une écriture préparée sous X qui arrive sous Y est refusée sans être faite, sans inscription au Journal : voulu (D-116). L'écran se recharge.
- Épinglage à `undefined` (mode individuel ou statut non lu) : l'appel suit le compte appris.
- Aucun vrai refus n'est retiré du Journal (essais d'intégration et témoin e2e).
- Vitest complet : échecs restants hors périmètre, liés à l'absence des composants ONE `build/one/win32-x64/*` (documents-one, formats-*, one-wasm-*) ; non rejoués sur la base.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer. Restitution : UC, fichiers, commandes et résultats, limites, décisions ouvertes ; jamais « terminé » sans preuve sur le produit assemblé.
