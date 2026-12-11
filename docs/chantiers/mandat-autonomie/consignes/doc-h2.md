# Consigne de la tranche doc-h2 (mandat D-288, comparer et fusionner deux versions quelconques, vague 10)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/doc-h2.md`. Taille : M. Registre : CH-381.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-doc-h2) ; notes `livraisons/doc-h.md`, `doc-f.md`, `word-langue.md`. Cette consigne prévaut.
- **Choix de la coordination (réversible)** : la provenance d'une version fusionnée est structurée (versions de départ et version commune),
  en ajout seul au contrat, sans migration si la colonne JSON existante suffit.

**Tranches parallèles (vague 10).** x-t-essais (CH-379), s06-versions (CH-380), doc-h2 (CH-381), rd-0e (CH-382), envois (CH-383),
b3-notes (CH-384) : fichiers deux à deux disjoints, sauf `documents/service.ts` partagé par fonctions nommées entre s06-versions et
doc-h2. Ne touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 10 »). Rappel du
propriétaire (2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie
locale de l'application (`src/backend`).

## 1. Gestes et critère

1. Sur la page d'un livrable natif, Claire **choisit deux versions quelconques** (pas seulement N et N-1) et voit leurs différences.
2. Elle **fusionne deux versions déjà enregistrées** (sans brouillon) : changé d'un seul côté, repris ; changé des deux côtés, tranché par
   elle (enregistrement grisé sinon) ; passages verrouillés gardés ; résultat = nouvelle version, avec sa provenance. Ligne : S15-b (reste).

## 2. Fichiers attribués

- `src/core/documents/native-merge.ts` (réemploi du diff3 existant), `src/renderer/features/documents/NativeMergePanel.tsx`,
  `DocumentView.tsx` (sélection de deux versions).
- `src/core/contracts/api/documents.ts` (ajout seul ; **seule tranche** qui le modifie pendant la vague).
- `src/backend/modules/documents/service.ts` : méthode de fusion (fonctions nommées), jamais `importVersion` (s06-versions).
- Droits d'une méthode neuve : `catalog.ts`, `domains.ts` et listes figées g0/g1a pour ta méthode seulement ; totaux s2b par la coordination.
- `docs/guide/08-documents-modeles.md` (seule tranche responsable du guide 08). Essais neufs `mandat-doc-h2*`.

## 3. Recette

Unitaire (fusion à trois versions, versions non consécutives, verrouillés), intégration (version concurrente arrivée pendant la fusion :
refus et reprise ; compte sans droit), e2e. Voisins : `mandat-doc-h*`, `mandat-doc-a*`, `mandat-word-langue*`, `documents*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
