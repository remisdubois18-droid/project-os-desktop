# Consigne de la tranche deck-doc-g (mandat D-288, diaporama diffusé puis corrigé dans Project OS, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/deck-doc-g.md`.
- Taille : S. Passage au registre : CH-373.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-deck-doc-g) ; notes `livraisons/doc-g.md` (choix 3 : repères FMT-PPTX), `l3-4b.md`,
  `l3-5b.md` (édition diffusée). Cette consigne prévaut.

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Geste et critère

**Geste.** Claire diffuse le diaporama d'un point d'avancement (édition gardée comme document), puis, sans PowerPoint, corrige dans
Project OS le texte, les notes et une cellule de tableau d'une diapositive : nouvelle version, original intact à l'octet.

**Critère.** **Vérifie d'abord l'hypothèse** : les repères FMT-PPTX du diaporama généré verrouillent-ils ses paragraphes dans l'éditeur
doc-g ? Écris le résultat (preuve : essai). Si oui, corrige à la source (`deck-build.ts` ou `slide-text.ts` : un diaporama produit par
Project OS doit être modifiable comme un fichier reçu simple), sans changer ce que lit PowerPoint ni le rendu exporté. Si non, l'e2e
suffit. Lignes : L2bis-B7 et B10 (voie courte), T-PPTX sur un fichier produit par Project OS.

## 2. Fichiers attribués

- `src/core/presentations/deck-build.ts`, `src/core/presentations/slide-text.ts` (au besoin).
- `src/backend/modules/documents/pptx.ts` (au besoin, sans toucher aux bornes ni à la règle de verrouillage des fichiers reçus).
- Essais neufs `tests/e2e/mandat-deck-doc-g.spec.ts`, `tests/unit/mandat-deck-doc-g*.test.ts`.
- Guide 08 (tenu par doc-f) : phrases dans ta note.

## 3. Règles

- Un diaporama exporté avant ta tranche reste lisible et modifiable comme aujourd'hui (essai sur un fichier produit par la base).
- Aucune modification de `documents/service.ts` (doc-f) : passage décrit si indispensable.

## 4. Recette

E2e : point → « Diffuser… » (PPTX) → document → « Modifier dans Project OS » → texte, notes, cellule → V2 ; original à l'octet ; panne :
version concurrente. Voisins : `mandat-doc-g*`, `mandat-l3-4b*`, `mandat-l3-5*`, `deck*`, `pptx*`, `slides*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
