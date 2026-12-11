# Consigne de la tranche tablettes-e2e (mandat D-288, recette Tablettes sur un poste, vague 11, en dernier)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/tablettes-e2e.md`. Taille : M. Registre : CH-391.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-tablettes-e2e ; L2bis-R, partie poste seul). Cette consigne prévaut.
- Lancée après l'intégration des autres tranches de la vague 11 : elle joue le produit assemblé.

**Tranche seule.** Aucune autre tranche ne tourne en même temps. Rappel du propriétaire (2026-12-10) : Project OS est un logiciel local
pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de l'application (`src/backend`).

## 1. Gestes et critères

1. **Deux comités d'un trait.** Rejoue, sur un poste, les deux comités de la recette Tablettes : support daté, PPTX reçu corrigé dans
   Project OS, PV PDF joint, second écran simulé, noir et reprise, réserve suivie d'un comité à l'autre, diffusion V1 puis V2 du compte
   rendu, envoi par le relais simulé.
2. **Sorties comptées.** Compte les sorties imposées restantes (un geste qui exige un autre programme) et les ressaisies ; écris-les dans
   ta note avec leur cause et la tranche ou la question qui les lèverait.
3. **Protocole physique.** Écris `docs/chantiers/mandat-autonomie/recette-tablettes.md` : le même parcours sur un vrai poste Windows,
   avec un vrai second écran et le vrai relais (Q12). Ce protocole ne clôt pas la recette : c'est un humain qui la joue.

## 2. Fichiers attribués

- `tests/e2e/mandat-l2bis-tablettes.spec.ts` (nouveau), ses fixtures, `docs/chantiers/mandat-autonomie/recette-tablettes.md`.
- Aucun fichier de code : un rouge sur le produit est décrit dans ta note (classe b), épinglé si besoin, jamais corrigé ici.

## 3. Règles

- Un geste principal se joue dans l'interface ; la préparation par le pont est permise et déclarée en tête d'essai.

## 4. Recette

L'e2e lui-même, rejoué deux fois de suite vert ; voisins : `mandat-x-t-*`, `mandat-deck-doc-g*`, `mandat-envois*`, `mandat-l3-4b*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
