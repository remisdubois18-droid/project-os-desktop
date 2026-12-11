# Livraison decision-motif — Pourquoi « Validé » n'est pas proposé : le motif dit dans la fenêtre de décision (mandat D-288, vague 7 bis)

- Branche `claude/mandat-decision-motif`, base `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (branche `claude/mandat-autonomie-cp`),
  passage **CH-356**. Consigne : `docs/chantiers/mandat-autonomie/consignes/decision-motif.md` ; cadrage `cadrage/v7-studio.md` § 2 « D4 »
  et § 3 « Tranche B ».
- Lignes : Demande **D4** de s05 ; **S05** (suite). UC-20 (et UC-22 pour la clôture).
- Décisions respectées : D-288 (le chef de projet comprend chaque refus à l'écran), D-289 (poste seul), D-292 (une tranche, une
  conversation). Aucune règle de décision changée.
- Données fictives seulement (« Square des Tilleuls », « Refonte du portail », Claire, Marie Martin, Luc Petit).
- **Relance 1** (moment C, `consignes/decision-motif-relance1.md` sur `fb7fb17d8b7b355986af1b4b10d71a68abe39797`) : R1, R2, R3 faits ;
  voir « Relance 1 ».
- **Statut : livré sur la branche, non intégré.** La tranche n'est terminée qu'après l'intégration et la vérification sur le produit
  assemblé, par la coordination.

## Ce que le chef de projet peut faire

Quand il ouvre **Décider le point « … »…**, **Décider le jalon…** ou **Clôturer le projet…** et que « Validé » n'est pas proposé, la
fenêtre affiche sous « Décision » un bloc **Pourquoi « Validé » n’est pas proposé**. Ce bloc reprend ce que l'écran dit déjà : le document
ou le visa manquant, les points obligatoires non décidés, les étapes non passées, ou la phrase du noyau quand l'approbation est réservée à
un autre compte.

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| D4 — point bloqué par un document | Le bloc dit « Documents obligatoires fournis : 0 sur 1 fourni. Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable du budget ») manquant sur la version 1) » ; un prérequis rempli n'est pas cité | unit-web (2 essais) ; e2e s05 étape 6c (geste réel, Electron) |
| D4 — approbation réservée à un autre compte | Seul « Refusé » est proposé ; le bloc dit `approval.reason`. S'il manque aussi un prérequis, la phrase du noyau vient d'abord, puis le manque. Un compte qui peut décider ne voit pas cette phrase. Pour un point « pour information » réservé, seule la phrase du noyau est dite (ses prérequis ne l'arrêtent pas) | unit-web (4 essais) |
| D4 — jalon avec un point obligatoire non décidé | Le bloc dit « Points obligatoires à décider avant le passage : « Arbitrage budgétaire ». » (`missingPointsText` par `missingTexts`), plus les prérequis manquants | unit-web (1 essai ; un second couvre le jalon réservé, ligne précédente) ; e2e s05 étape 6c |
| D4 — clôture | Étapes non passées, clôture dérogeable : seul « Passage par exception justifiée » est proposé ; le bloc dit `PHASES_FIRST_NOTE` (et les prérequis), depuis la fiche **et depuis le menu du tableau** (même bloc aux deux portes, relance 1 R1) | unit-web (2 essais fiche, 2 essais menu) ; e2e neuf `mandat-decision-motif.spec.ts` (fiche) |
| Aucun bloc quand « Validé » est proposé | Point « pour information » avec un prérequis non rempli, jalon validable, clôture possible : aucun bloc ni `aria-describedby` ; une fenêtre sans `why` est rendue à l'identique d'avant | unit-web (4 essais) |
| Une seule source de texte | `missingTexts` est importée sans être modifiée (son appel est compté dans l'essai) ; `approval.reason` est reprise | unit-web ; mutation 3 |
| Accessibilité | Le groupe « Décision » porte `aria-describedby="decision-why"` ; le bloc a `role="note"`, il est placé après le groupe et avant le motif à saisir ; le texte est écrit, jamais porté par la seule couleur | unit-web ; e2e (`toHaveAccessibleDescription`) |
| Rien d'écrit | Ouvrir la fenêtre puis « Annuler » laisse le même instantané (vue, projet, éléments, décisions, historique) | e2e s05 6c et e2e neuf |

**E2e retenus (consigne « dis lequel ») : les deux.**
- L'**étape 6c** de `mandat-s05-methode-adaptable.spec.ts` couvre le point et le jalon.
- La clôture est jouée par un **e2e neuf**, `tests/e2e/mandat-decision-motif.spec.ts`, car dans la méthode de s05 la clôture n'admet pas
  d'exception : « Clôturer le projet… » y reste grisé et la fenêtre ne s'ouvre pas. L'e2e neuf importe la méthode de la bibliothèque
  « Agile » 1.3.0, dont la clôture est dérogeable.

**Non couvert, avec le motif :**
- **« Aucun bloc quand « Validé » est proposé » n'est pas joué en e2e.** L'étape 6d, où « Validé » est proposé, n'est pas attribuée. Ce cas
  est prouvé en unit-web.
- **Accès limité non joué.** La tranche n'ajoute aucun geste, aucun droit ni aucune lecture : le bloc ne reprend que des données déjà lues
  par le compte.

## Pannes jouées

- **Refus.** Le passage du point est refusé tant que la délibération n'est pas visée (6c). Le point et le jalon disent pourquoi.
- **Donnée manquante.** Les étapes ne sont pas passées (e2e neuf) : la clôture dit pourquoi.
- Dans les deux cas, « Annuler » n'écrit rien (instantané identique).

## Changements visibles

- Fenêtres **Point « … »**, **Jalon « … »** et **Clôturer le projet** : un bloc « Pourquoi « Validé » n’est pas proposé » apparaît sous
  « Décision », seulement quand « Validé » n'est pas proposé. Il utilise la classe existante `small` ; aucune feuille de style n'est
  ajoutée ni modifiée.
- Le texte reprend celui de l'écran du jalon, avec la liaison de `missingTexts` : « libellé : détail ». `CheckList`, sous le point, écrit
  « libellé Non rempli — détail ». Ce sont les mêmes mots, liés autrement, parce que la source unique imposée par la consigne est
  `missingTexts`.
- Aucun autre changement : décisions proposées, boutons, appels et écritures sont inchangés. Une fenêtre qui ne reçoit pas `why` est rendue
  à l'identique d'avant (vérifié).

## Contrat et migration

Aucun contrat, aucune migration, aucun droit. `entities.ts`, `phases.overview` et `closureOverview` sont inchangés. `docs/CONTRACTS.md`
§ 8 n'a pas de ligne à ajouter.

## Fichiers modifiés

- `src/renderer/features/projects/decision-why.ts` (nouveau, pur) : `decisionWhy`, `pointWhy`, `exitWhy`, `DECISION_WHY_TITLE`.
  Seul import de code : `missingTexts`.
- `src/renderer/features/projects/PhasesTab.tsx` : `DecisionDialog` (propriété `why`, bloc rendu, `aria-describedby` du groupe) et ses deux
  appels (point, jalon), plus l'import. Rien d'autre.
- `src/renderer/features/projects/ClosurePanel.tsx` :
  - `closureWhy` (exportée) ;
  - `closureExtraMissing` (interne), partagée avec `closureRequestTarget`, dont le résultat est inchangé ;
  - propriété facultative `why` de `ClosureDialog`, passée par `ClosurePanel`.
- `src/renderer/features/projects/views/KanbanBoardMenu.tsx` (extension d'attribution CH-356, relance 1) : l'appel de `ClosureDialog`
  dans `ClosureEntryDialogs` (`why={closureWhy(o, kinds)}`) et son import, rien d'autre.
- `tests/unit-web/mandat-decision-motif.test.ts` (nouveau, 15 essais).
- `tests/e2e/mandat-s05-methode-adaptable.spec.ts` : étape 6c (motif du point et du jalon), plus une phrase dans l'en-tête.
- `tests/e2e/mandat-decision-motif.spec.ts` (nouveau, clôture).
- Cette note.

## Commandes exécutées et résultats

L'historique est complet : `git fetch --unshallow origin`, puis `git cat-file -e 990da057^{commit}` réussit.

| Commande | Résultat |
|---|---|
| Essai rouge sur la base (arbre jetable sur `559b783e3`, essai unit-web seul copié) `npx vitest run tests/unit-web/mandat-decision-motif.test.ts` | rouge : `Cannot find module …/decision-why` (aucun essai joué) |
| Même essai sur la branche | 13 réussis sur 13 |
| `npx vitest run` unit-web `mandat-decision-motif`, `mandat-j3-approbation-ecrans`, `w4-6-boutons-grises` | 3 fichiers, 27 essais réussis |
| `npx vitest run tests/unit/` | 783 fichiers réussis, 2 ignorés ; 11 567 essais réussis, 49 ignorés |
| `npm run typecheck` | 0 erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur 8 fichiers : `mandat-decision-motif`, `sm14-points`, `phase-roles`, `mandat-j3-go-mep`, `mandat-ch-rd-reserves`, `mandat-ch-rd-m-methodes`, `mandat-s05-methode-adaptable`, `phases` (`--trace off`) | 29 réussis (1,2 min) |

ESLint n'a pas de configuration dans ce dépôt (le message de migration s'affiche) : il ne compte pas comme une vérification.

## Mutations

Une à la fois, puis le code est restauré (diff vérifié identique) :

| Mutation | Résultat |
|---|---|
| 1. Bloc vide (`<li>` sans texte) | unit-web : 4 essais rouges sur 12 |
| 2. Bloc rendu même quand « Validé » est proposé (retour anticipé de `decisionWhy` retiré) | unit-web, rejouée sur la tête de la relance 1 (15 essais) : 2 rouges (« point « pour information » avec un prérequis non rempli » et « `decisionWhy` : « Validé » dans les décisions ») |
| 3. Texte recopié au lieu de `missingTexts` (même format réécrit à la main) | unit-web : 2 rouges (compteur d'appels) |
| 4. `aria-describedby` retiré du groupe | unit-web : 1 rouge |
| 5. `why=` retiré de l'appel du point (`PhasesTab.tsx`), application reconstruite | e2e s05 : étape 6c rouge (`#decision-why` introuvable) |
| 6. `why=` retiré de l'appel de la clôture (`ClosurePanel.tsx`), application reconstruite | e2e `mandat-decision-motif` rouge (`#decision-why` introuvable) |
| 7. (R1) `why=` retiré de l'appel du menu du tableau (`KanbanBoardMenu.tsx`) | unit-web : 1 rouge sur 15 |
| 8. (R2) `pointWhy` cite tous les prérequis (`p.canApprove ? [] : p.checks` → `p.checks`) | unit-web : 1 rouge sur 15 (point « pour information » réservé) |

Les mutations 1, 3 et 4 ont été jouées sur la version de l'essai qui en comptait 12 ; la mutation 2 a été rejouée sur la tête de la
relance 1 (15 essais).

## Commits

- `76b19595d032bd3c37dfbc08b2f1a75f37f2fec0` : motif dans la fenêtre de décision (point, jalon, clôture), essais unit-web et étape 6c.
- `c96c048a4c321c9d7e75db363b864ed2835a7161` : corrections de la relecture, e2e neuf de la clôture, cette note.
- `f1c92b66d` (fusion de `origin/claude/mandat-autonomie-cp`, tête `fb7fb17d8b7b355986af1b4b10d71a68abe39797`, sans réécriture).
- `64af622e8dbee9bbcafdbc598c8e4563bf03bc61` : relance 1 R1 (motif depuis le menu du tableau).
- `b0bac61c35316b1d38a970a77a7baac9d4a0ac70` : relance 1 R2 (une seule règle « point pour information »).
- Le commit de R3 (cette note) : son hash complet est donné dans le message de fin de la session.

## Relecture indépendante

Un agent en lecture seule a relu le diff à partir du code et de la consigne, sans les conclusions de la session. Verdict : rien de
bloquant.

**Retenu :**
- **Câblage de la clôture non prouvé.** Mon premier essai de clôture dans 6c était faux : le bouton y est grisé, donc la « rougeur » sous
  mutation venait d'un délai dépassé. Cet essai est retiré et remplacé par l'e2e neuf ; la mutation 6 est maintenant vraiment rouge.
- **Faux motif pour un point « pour information » réservé.** `pointWhy` citait un prérequis non rempli alors qu'il n'arrête pas un tel
  point. Il ne cite plus les prérequis d'un point « pour information » ; un essai est ajouté.
- **Titre de l'essai « mot pour mot » trop fort** : il est reformulé (libellé et détail, liaison de `missingTexts`).
- **Commentaire de `closureWhy`** : il précise qu'une clôture réservée à un autre compte n'ouvre pas la fenêtre.

**Non retenu, avec la raison :**
- **Menu du tableau.** `KanbanBoardMenu.tsx` n'était pas attribué ; fait à la relance 1 (R1), après extension d'attribution.
- **Identifiant fixe `decision-why`.** Il suit `decision-comment` et `decision-reserves`, et une seule fenêtre de décision est montée à la
  fois.

## Choix de la session, à confirmer

- **Approbation réservée et prérequis manquant à la fois** : le bloc dit les deux, la phrase du noyau d'abord. Le cadrage écrit « ou » ;
  les deux raisons sont vraies et la seconde resterait vraie pour le titulaire.
- **Prérequis cités pour un point** : seulement s'ils arrêtent le point, selon l'aperçu du noyau (`canApprove`) ; donc jamais pour un
  point « pour information » (relance 1 R2).
- **Clôture réservée à un autre compte** : la fenêtre ne s'ouvre pas (`closureKinds` vide, inchangé). La raison reste celle déjà dite
  dans le panneau (`closureBlockedNote`).

## Passages demandés à la coordination

Aucun : le passage du menu du tableau est fait (relance 1 R1).

## Phrases du guide pour la coordination

- **Guide** : `docs/guide/05-phases-jalons.md`, tenu par j4b.
- **Paragraphe** : celui qui commence par « Dans l’onglet **Étapes et jalons** du projet, la liste **Points de validation de l’étape** »
  (l. 188-193 sur la base). La phrase s'ajoute après « … précédentes restent dans l’historique). ».
- **Texte** : « Quand « Validé » n’est pas proposé, la fenêtre de décision dit pourquoi, sous « Décision » : documents ou visa
  manquants, prérequis non remplis, points obligatoires non décidés, étapes non passées (clôture), ou décision réservée à un autre rôle.
  Il en va de même pour **Décider le jalon…** et **Clôturer le projet…**, depuis la fiche du projet comme depuis le menu du tableau. »

## Questions pour le propriétaire

Aucune.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel n'a été joué. Linux seulement (Electron réel, xvfb).
- **Motif figé comme les décisions proposées.** `why` est calculé avec les mêmes données que `kinds`. Pour le point, ce sont celles de
  l'ouverture (l'aperçu gardé à l'ouverture) : le motif reste celui de l'ouverture tant que la fenêtre est ouverte. Pour le jalon et la
  clôture, `kinds` et `why` suivent la vue relue ; le choix déjà coché, lui, reste celui de l'ouverture, comme avant la tranche.

## Relance 1 (moment C, consigne `consignes/decision-motif-relance1.md` sur `fb7fb17d8`)

Verdict de la coordination : prête avec corrections, aucun point bloquant. Fusion de `origin/claude/mandat-autonomie-cp` d'abord
(`f1c92b66d`), sans réécriture.

- **R1 — motif depuis le menu du tableau.** `ClosureEntryDialogs` passe `why={closureWhy(o, kinds)}` (`KanbanBoardMenu.tsx`, extension
  d'attribution CH-356). Deux essais unit-web : depuis le menu, le bloc est présent et identique à celui de la fiche (étapes non passées,
  exception possible) ; il est absent quand la clôture est possible. Mutation 7 : rouge.
- **R2 — une seule règle (CH-12).** `pointWhy` ne réécrit plus `level === 'info'` ; il suit `p.canApprove` de l'aperçu du noyau
  (`canApprove: point.level === 'info' || checks.every((c) => c.ok)`, `src/core/domain/phases.ts`). Données réelles : l'étape 6c de s05
  (point obligatoire, `canApprove` faux) cite toujours le visa manquant ; l'essai du point « pour information » réservé n'en cite aucun.
  Mutation 8 : rouge.
- **R3 — note.** Mutation 2 rejouée (2 rouges) ; compte du jalon corrigé ; hash complets ; phrase du guide 05 réécrite sans « le dit » ;
  limite du motif figé ajoutée.

**Commandes rejouées sur la tête de R2 (`b0bac61c3`), historique complet :**

| Commande | Résultat |
|---|---|
| unit-web `mandat-decision-motif`, `mandat-j3-approbation-ecrans`, `w4-6-boutons-grises` | 3 fichiers, 29 essais réussis |
| `npx vitest run tests/unit/` | 783 fichiers réussis, 2 ignorés ; 11 567 essais réussis, 49 ignorés |
| `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | 0 erreur ; conformes ; aucun chevauchement |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : les 8 fichiers du § 5, plus `tl2-menus-droits` (menu du tableau) | 30 réussis (1,4 min) |

