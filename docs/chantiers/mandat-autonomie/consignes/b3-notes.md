# Consigne de la tranche b3-notes (mandat D-288, diaporama de comité : notes, images, frise, vague 10)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/b3-notes.md`. Taille : M. Registre : CH-384.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-b3-diaporama, première moitié « images et notes ») ; notes `livraisons/b2.md`,
  `deck-doc-g.md` (passage : `speakerNotes` jamais passé par `exportDeck`). Cette consigne prévaut.
- **Choix de la coordination** : l'éditeur complet du diaporama (réordonner, dupliquer, retirer, B1) est la tranche suivante (vague 11) ; la
  charte `.potx` (B2) attend Q12.

**Tranches parallèles (vague 10).** x-t-essais (CH-379), s06-versions (CH-380), doc-h2 (CH-381), rd-0e (CH-382), envois (CH-383),
b3-notes (CH-384) : fichiers deux à deux disjoints, sauf `documents/service.ts` partagé par fonctions nommées entre s06-versions et
doc-h2. Ne touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 10 »). Rappel du
propriétaire (2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie
locale de l'application (`src/backend`).

## 1. Gestes et critères

1. **Notes de l'orateur (B10).** Le diaporama d'un point porte des notes d'orateur (texte du point, écarts, décisions attendues) ; Claire
   peut les écrire avant l'export ; l'édition diffusée les garde et elles se corrigent ensuite dans Project OS (geste de deck-doc-g).
2. **Graphique, frise, photo, schéma (B4, B5, B6, B8).** Une diapositive peut recevoir l'image d'un graphique du tableau de bord, la frise
   des jalons, une photo ou un schéma du projet (parties binaires dans le paquet, texte de remplacement).
3. Le titre d'une diapositive produite est un espace réservé « titre » (accessibilité ; limite relevée par deck-doc-g).

## 2. Fichiers attribués

- `src/core/presentations/deck-build.ts`, `drawingml.ts` ; `src/core/reports/deck.ts`.
- `src/backend/modules/reports/service.ts` (`packageBytes`, `exportDeck`) ; `src/core/contracts/api/reports.ts` (ajout seul).
- `src/renderer/features/reports/ReportsTab.tsx` (choix des notes et des images à l'export).
- Lecture : `src/renderer/components/chart/loader.ts`, `TimelineView.tsx`, `src/renderer/features/diagrams/png-export.ts`.
- Phrases des guides 07 et 08 dans ta note. Essais neufs `mandat-b3-notes*`.

## 3. Règles

- Un diaporama exporté sans ces options reste identique à celui de la base, sauf l'espace réservé du titre (écrit dans la note, essai).
- Image refusée nommée (taille, format) ; aucun programme tiers.

## 4. Recette

Unitaire (paquet : notes, médias, relations), intégration (export avec et sans options), e2e (exporter avec notes et frise, diffuser,
corriger une note dans Project OS). Voisins : `deck*`, `pptx*`, `mandat-deck-doc-g*`, `mandat-l3-4*`, `mandat-b2*`, `reports*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
