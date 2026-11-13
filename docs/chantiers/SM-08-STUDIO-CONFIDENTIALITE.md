# SM-08-STUDIO-CONFIDENTIALITE — Les contrôles de méthode ne révèlent rien à un compte à lecture partielle (D-60 (14))

- **Branche** : `claude/sm-08-studio-confidentialite` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-08-STUDIO-CONFIDENTIALITE` (lot SM-08 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-08 », critères (1) à (4) ; ARB-I-17).
- **UC** : UC-36 (comptes et droits : une lecture partielle ne révèle rien d'un objet non lu), UC-09 (contrôles de jalon), UC-13 (« Utilisée par » d'une méthode). Correction ; aucune règle de droit neuve.
- **Décisions** : **D-60 (14) et D-114, confirmées par le propriétaire** (un compte à lecture partielle n'apprend rien d'un objet qu'il ne lit pas) ; D-152 (ordre de passage sur `access/service.ts` : SM-08 avant les tranches non intégrées d'UC08, en pause depuis le recadrage du 2026-10-25).
- **Estimation** : 8 à 14 $ [H].

## Constats (relus le 2026-11-04 ; rouvre-les avant de coder)

1. `src/core/domain/phases.ts` (vers les lignes 44 à 62) : le texte `detail` d'un contrôle (`all_items` : « N sur M conforme(s) » ; `min_items` : « N élément(s) pour M attendu(s) » ; 2026-11-13 : textes accordés depuis, « N sur M conformes » et « N éléments pour M attendus », V2-2) est compté sur **tous** les éléments, lisibles ou non.
2. `src/backend/modules/access/service.ts` (vers les lignes 1405 à 1411) : pour `phases.overview`, `projects.closureOverview` et voisins, seul `failing` est filtré par ce que le compte lit ; `detail` reste compté sur tout. Une note vers la ligne 155 (`ACCESS_NOTICES`) l'écrit comme limite.
3. « Utilisée par » d'une méthode (`projectCount`) compte tous les projets, lus ou non (`src/backend/modules/core/methods.ts` vers la ligne 49). **`methods.ts` est dans la file `core/**`** (SM-04 puis SM-06, SM-07) : SM-08 ne le touche pas ; il filtre le résultat dans le service d'accès (filtre de résultat de la méthode concernée), comme pour les autres lectures.

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-08 du plan, ARB-I-17, les constats ; relève chaque méthode dont le résultat porte un compte ou un texte calculé sur des éléments ou des projets que le compte peut ne pas lire ; écris au journal la forme retenue (recompter sur les seuls éléments lus ; quand des éléments non lus sont couverts : « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. », sans nombre ni nom).

**Étape 1 — essais rouges d'abord** (`tests/integration/sm08-confidentialite.test.ts`) : (1) un compte qui lit un projet sur trois : « Utilisée par » vaut au plus 1 ; (2) un compte qui ne lit que les réunions : jamais « 1 sur 1 conforme » à côté de « Non rempli » ; (3) la phrase « Vérification incomplète… » apparaît quand des éléments non lus sont couverts, et jamais un nombre ni un nom d'élément non lu ; (4) un compte qui lit tout : textes inchangés ; essais de fuite et d'UC08 existants verts.

**Étape 2 — correction** dans le service d'accès (filtres de résultat) et, si nécessaire, dans `phases.ts` (texte rendu sans nombre quand la liste est partielle). **Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest `sm08-*`, essais de fuite (`grep -l "lecture partielle\|fuite" tests/integration/*.test.ts`) et d'UC08, puis vitest complet ; build ; e2e des comptes limités puis e2e COMPLET. La note de `ACCESS_NOTICES` qui écrivait la limite est mise à jour (limite levée). Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/access/service.ts` (uniquement les filtres de résultat des contrôles et de « Utilisée par », et la note de la limite ; file de ce fichier : SM-08 en premier, D-152 ; COORD, K ; passage accordé le 2026-11-04 par ORCH).
- `src/core/domain/phases.ts` (uniquement le texte `detail` des contrôles quand la liste est partielle ; COORD, R ; passage accordé le 2026-11-04 par ORCH).
- Nouveau : `tests/integration/sm08-confidentialite.test.ts`.
- `docs/chantiers/SM-08-STUDIO-CONFIDENTIALITE.md` (cette fiche).

**Jamais** : `src/backend/modules/core/**` (file `core/**` : SM-04, SM-06, SM-07). S'il faut y toucher, écris une Demande.

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147, D-152). CAL-c (`workcal`, `catalog.ts`), SM-04 (file `core/**`) et la mise à jour des dépendances sont en cours ou en intégration : n'y touche pas. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement (toute règle de droit neuve est une décision du propriétaire : arrête-toi). Leçons : e2e COMPLET ; `decisionFor`/`callFor` (D-121) ; aucun essai qui fige des totaux de tout le produit ; pousse souvent.

2026-11-04 — **Étape 0** (aucun code). Base : tête de `claude/scr-integration` = `9fe85932`. Relevé des résultats qui portent un compte ou un texte calculé sur des éléments ou projets que le compte peut ne pas lire : (a) `phases.overview`, `phases.decide`, `phases.plan`, `phases.assignRole`, `projects.closureOverview` : `detail` de `all_items` et `min_items`, et `detail` gardé avec chaque décision de jalon (texte enregistré) ; (b) `projectCount` (« Utilisée par ») : `methods.list`, `methods.get`, `methods.createDraft/updateDraft/publish/deprecate/reinstate/importDefinition`, et `extensions.*` qui rendent `InstalledContribution.method.projectCount`. Le contrôle `project` (champs du projet) ne compte aucun élément : inchangé. **Forme retenue** : `phases.ts` range à part (WeakMap, jamais sérialisé ni enregistré, aucun contrat touché) la liste des éléments couverts et de ceux qui satisfont la condition ; le service d'accès recompte sur les seuls éléments lus et ajoute « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. » quand des éléments couverts ne sont pas lus ; si aucun élément couvert n'est lu, la phrase seule (ni « Aucun élément concerné », ni nombre) ; `ok` et `canApprove` restent calculés sur tout (ARB-I-17). Texte enregistré avec une décision (sans liste couverte) : la phrase seule remplace un texte d'éléments pour un compte à lecture partielle. « Utilisée par » : nombre du noyau moins les projets non lus (`projects.get`) ; la corbeille reste à SM-07.
2026-11-04 — **Étape 1, essais rouges** : `tests/integration/sm08-confidentialite.test.ts` (4 essais), joué sur le code d'origine : 3 rouges (« Utilisée par » 3 au lieu de ≤ 1 ; « 0 sur 1 conforme(s). » au lieu de la phrase ; texte de décision gardé avec le nombre), le 4ᵉ (lit tout, textes inchangés) vert comme témoin. `decisionFor`/`callFor` (D-121) : aides du client d'écran (essais unit-web) ; ces essais d'intégration appellent le service par `app.call` + `access.selectAccount`, sans client : non applicables.
2026-11-04 — **Étape 2, correction** : `src/core/domain/phases.ts` (couverture, `partialCheckDetail`, `isItemCheckDetail`), `src/backend/modules/access/service.ts` (filtre `phases.*`/`closureOverview`, `METHOD_COUNT_VIEWS`, `readableProjectCount`, note `ACCESS_NOTICES` : limite levée). Les 4 essais verts ; rouge constaté sans la correction (stash de `src`).

2026-11-04 — **Étape 3, preuve exécutée** : typecheck, `lint:boundaries`, `lint:overlaps` verts ; vitest `sm08-*` 4/4 ; essais de fuite (73 fichiers) verts après mise à jour d'`acces-fuites-listes.test.ts` ; vitest complet : 12 815 réussis, 19 échecs, tous connus du conteneur (lecteur OneNote absent : `documents-one` ×4, `formats-pieces` ×2, `formats-matrix`, `one-wasm-component` ×10, `one-wasm-parity` ×2), non corrigés ; `npm run build` à 0 ; e2e ciblé comptes limités (`access`, `access-consequences-reach`, `copie-partielle`) 4/4 ; e2e COMPLET : 456 réussis, 7 ignorés, 1 échec connu (`documents-one.spec.ts`, lecteur OneNote). Rien sous Windows.

2026-11-05 — **Intégration et clôture par ORCH (D-157)**. `acces-fuites-listes.test.ts` modifié : ratifié. Relecture adverse du groupe : quatre défauts confirmés sur SM-08, **corrigés par ORCH à l'intégration** (`src/backend/modules/access/service.ts`, essai `tests/integration/sm08-integration.test.ts` rouge constaté puis vert, chaque correctif retiré à son tour fait échouer l'essai) : (1) « Utilisée par » d'une contribution d'extension recompté deux fois (`extensions.get` lit `methods.list`, déjà filtré) : nombre faux qui laissait déduire les projets non lus — recompte rendu idempotent (`min(nombre reçu, projets lus)`) ; (2) `projects.get` (`method.projectCount`) et (3) `studio.importPack` (`record.projectCount`) ajoutés aux vues recomptées ; (4) texte enregistré d'une décision de jalon gardé pour un compte qui lit tout le projet de la décision (critère (4)). Preuve : vitest 13 021 réussis (1 échec connu), e2e 461 réussis, 0 échec. Chantier clos ; la file `access/service.ts` est libre (Demande 24 de CAL-c).

## Demandes au coordinateur

- **Essai hors attribution modifié** : `tests/integration/acces-fuites-listes.test.ts` figeait la limite des textes chiffrés (« n sur m conformes » sur tout le projet) que SM-08 lève (ARB-I-17, annoncé). Modifié au minimum (compare message et état, plus le texte chiffré ; commentaire de renvoi). À ratifier par COORD.

## Limites

- Un projet lu seulement par une lecture limitée à un type ou à un objet figure dans la liste du compte (résumé réduit) mais n'est pas compté dans « Utilisée par » : sous-comptage voulu.
- Le texte enregistré avec une décision de jalon n'a pas de liste couverte : pour un compte à lecture partielle, la phrase seule le remplace, même si tous les éléments étaient lus.
- La corbeille dans « Utilisée par » reste à SM-07 (`core/methods.ts`).
- Le service d'accès recompte `projectCount` d'après la table `projects` ; aucun affichage d'écran (`StudioPage`, `MethodViewer`, `ExtensionsPage`) n'a été modifié ni vérifié visuellement.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucun vrai refus retiré du Journal, aucune règle de droit changée. Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
