# SM-08-STUDIO-CONFIDENTIALITE — Les contrôles de méthode ne révèlent rien à un compte à lecture partielle (D-60 (14))

- **Branche** : `claude/sm-08-studio-confidentialite` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-08-STUDIO-CONFIDENTIALITE` (lot SM-08 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-08 », critères (1) à (4) ; ARB-I-17).
- **UC** : UC-36 (comptes et droits : une lecture partielle ne révèle rien d'un objet non lu), UC-09 (contrôles de jalon), UC-13 (« Utilisée par » d'une méthode). Correction ; aucune règle de droit neuve.
- **Décisions** : **D-60 (14) et D-114, confirmées par le propriétaire** (un compte à lecture partielle n'apprend rien d'un objet qu'il ne lit pas) ; D-152 (ordre de passage sur `access/service.ts` : SM-08 avant les tranches non intégrées d'UC08, en pause depuis le recadrage du 2026-10-25).
- **Estimation** : 8 à 14 $ [H].

## Constats (relus le 2026-11-04 ; rouvre-les avant de coder)

1. `src/core/domain/phases.ts` (vers les lignes 44 à 62) : le texte `detail` d'un contrôle (`all_items` : « N sur M conforme(s) » ; `min_items` : « N élément(s) pour M attendu(s) ») est compté sur **tous** les éléments, lisibles ou non.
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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucun vrai refus retiré du Journal, aucune règle de droit changée. Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
