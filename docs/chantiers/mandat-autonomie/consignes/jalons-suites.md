# Consigne de la tranche jalons-suites (mandat D-288, jalon réservé visible partout, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-jalons-suites`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/jalons-suites.md`.
- Taille : S+ (deux commits au moins : affichage ; journal de l'absence).
- Passage au registre : CH-364.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-lots2.md` (V8-jalons-suites) ; notes `livraisons/j3.md`, `livraisons/J1.md`,
  `livraisons/j4a.md` (relance 1 : rejeu reçu ; limite « relevé envoyé par l'appelant »), `livraisons/j4b.md` (R1 : `JOURNAL_ADDABLE_KEYS`).
  Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions** : D-297 (délégataire prévu par la méthode) ; D-288 ; aucune règle de décision changée (EXT-A-7 inchangée).

**Tranches parallèles.** anon-v2 (CH-362), kanban-focus (CH-363), doc-i (CH-365), suites-libelles (CH-366), s21-options (CH-367),
seance-points (CH-368) : fichiers disjoints. Ne touche pas à `src/backend/modules/backup/**` (anon-v2), `KanbanView.tsx`.

## 1. Titre, geste, lignes couvertes

**Titre.** « Jalon réservé : averti au Studio, dit dans « Mon travail » et dans « Rôles du projet » ».

**Gestes.**
- Au Studio, l'essai d'une méthode avertit qu'un jalon à approbation réservée n'a **aucun délégataire prévu** (« si le titulaire est
  absent, personne ne pourra décider ») ; avertissement, jamais blocage.
- Dans **Mon travail → Décisions à prendre**, une décision réservée dit « réservée à « Responsable du budget » » ; pendant une absence
  datée, « Luc Petit peut décider à sa place ».
- Dans **Étapes et jalons → Rôles du projet**, chaque rôle dit les points et la clôture qu'il décide (et s'ils sont réservés).
- Déclarer une absence (`phases.assignRole`) : le relevé des délégataires est **calculé au poste d'origine** et ajouté aux paramètres
  journalisés (`JOURNAL_ADDABLE_KEYS`), jamais pris de l'appelant ; rejeu reçu à l'identique (modèle de j4b, R1).

**Lignes couvertes.** EXT-A-4, EXT-A-6 (affichage), EXT-A-10 (suite J1, `roleViews`) ; suites de j4a et j4b. UC-20.

## 2. Fichiers attribués

- `src/core/studio/simulation.ts` (avertissement de l'essai, fonction nommée) ; `src/renderer/features/studio/**` seulement l'endroit qui
  affiche les avertissements de l'essai (dis lequel).
- `src/renderer/features/my-work/data.ts`, `MyWorkPage.tsx` (ligne d'une décision).
- `src/backend/modules/core/phases.ts` : `roleViews` (ou la fonction qui construit `ProjectRoleView`) et `assignRole` (relevé calculé à
  l'origine, journal) **seulement**.
- `src/core/contracts/entities.ts` : `ProjectRoleView` (ajout seul, facultatif, par exemple `decides?: { pointKey, label, reserved }[]`).
- `src/renderer/features/projects/PhasesTab.tsx` : `ProjectRoles` seulement.
- `src/backend/api/dispatcher.ts` : la seule constante `JOURNAL_ADDABLE_KEYS` (`'phases.assignRole': [<clé du relevé>]`).
- Une ligne par méthode touchée dans `src/core/access/profiles.ts` (raisons) et `src/backend/modules/sync/recovery-fields.ts` si les
  paramètres de `phases.assignRole` changent (transferts P-6 : coordination).
- Essais neufs `tests/unit/mandat-jalons-suites*.test.ts`, `tests/unit-web/mandat-jalons-suites*.test.ts`,
  `tests/integration/mandat-jalons-suites*.test.ts` (deux postes pour le journal), e2e au besoin ; attentes nommées de `mandat-j4a-*`.
- Guide 03 (avertissement) : une phrase. La phrase pour le guide 05 (rôles ; tenu par s21-options pendant la vague) va dans ta
  note ; la coordination la pose.
- Note `docs/chantiers/mandat-autonomie/livraisons/jalons-suites.md`.

## 3. Règles et passages

- Une seule règle des délégataires prévus : `milestoneDelegateRoles` de `src/core/domain/role-absence.ts` (lecture seule) ; aucune copie.
- Ce qui fait compter une décision ou un visa est inchangé ; la garde EXT-A-7 est inchangée.
- Passages : essais existants devenus faux, `CONTRACTS.md` § 8 (si `entities.ts`), totaux des droits si un droit change (attendu : non).

## 5. Recette

Essais rouges d'abord. Unitaire (avertissement présent ou absent ; rôles et points décidés) ; unit-web (Mon travail, Rôles du projet) ;
intégration (absence déclarée sans relevé envoyé → relevé gardé ; rejeu reçu → même relevé ; deux postes) ; mutations (clé non ajoutée ;
relevé recalculé au rejeu ; avertissement bloquant). Voisins : `mandat-j3-*`, `mandat-j4a-*`, `mandat-j4b-*`, `mandat-x-f1*`,
`phase-roles`, `sm14-points`.

## 6. Contrat, migration, droit, taille

`entities.ts` en ajout seul (facultatif) ; aucune migration ; aucun droit. **Taille : S+.**

## Fin

1. Rejoue le § 5, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages avec valeurs exactes,
   phrases des guides, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
