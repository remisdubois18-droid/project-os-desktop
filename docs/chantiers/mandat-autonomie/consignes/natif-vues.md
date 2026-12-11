# Consigne de la tranche natif-vues (mandat D-288, une seule vue de comparaison dans l'éditeur natif, vague 11)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/natif-vues.md`. Taille : S. Registre : CH-389.
- Origine : relecture de doc-h2 (vague 10), lis `livraisons/doc-h2.md` (« Passages demandés »). Dette technique, sans changement de
  comportement attendu de l'utilisateur.

**Tranches parallèles (vague 11).** heures (CH-385), r4-propositions (CH-386), b3-editeur (CH-387), x-c-connecteurs (CH-388),
natif-vues (CH-389), jalon-ferme (CH-390) : fichiers deux à deux disjoints. tablettes-e2e (CH-391) viendra après leur intégration. Ne
touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 11 »). Rappel du propriétaire
(2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de
l'application (`src/backend`). Rien n'est encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères

1. **Une seule vue.** `NativeVersionsCompare`, `VersionsCompareRows` et `NativeBlockView` (`NativeMergePanel.tsx`) copient
   `NativeCompareView`, `CompareRows` et `NativeReadView` (`NativeEditor.tsx`). Fais-en un seul composant partagé, employé par les deux
   écrans ; les textes visibles et les noms accessibles ne changent pas (les e2e existants restent verts sans retouche).
2. **Durcissement de `draftEdit` (cas `locked`).** `NativeEditor.tsx` : le cas d'un rang 0 gardé quand `start === null` sur un bloc
   verrouillé lève une erreur au lieu de réécrire, comme `savedMergeEdit` de doc-h2.

## 2. Fichiers attribués

- `src/renderer/features/documents/NativeEditor.tsx`, `NativeMergePanel.tsx`, un nouveau fichier partagé dans
  `src/renderer/features/documents/`. Essais neufs `mandat-natif-vues*`.

## 3. Règles

- Aucun changement du noyau, du contrat ni de la partie locale. Aucun guide à changer.

## 4. Recette

unit-web de rendu des deux écrans (marqueur « (à compléter) », bloc verrouillé, ligne de tableau), essai du durcissement, e2e voisins
rejoués : `mandat-doc-h*`, `documents-natif*`, `mandat-word-langue*`, `mandat-doc-b3*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
