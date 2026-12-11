# Consigne de la tranche jalon-ferme (mandat D-288, jalon posé un jour non travaillé signalé sur la frise, vague 11)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/jalon-ferme.md`. Taille : S. Registre : CH-390.
- Origine : écart 2 de x-t-essais (S07-c), lis `livraisons/x-t-essais.md`. Choix provisoire de la coordination, en attente de la réponse
  du propriétaire (question 2 de x-t-essais) : la frise signale le jalon comme « Mon travail » le fait déjà.

**Tranches parallèles (vague 11).** heures (CH-385), r4-propositions (CH-386), b3-editeur (CH-387), x-c-connecteurs (CH-388),
natif-vues (CH-389), jalon-ferme (CH-390) : fichiers deux à deux disjoints. tablettes-e2e (CH-391) viendra après leur intégration. Ne
touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 11 »). Rappel du propriétaire
(2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de
l'application (`src/backend`). Rien n'est encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères

1. **Frise (S07-c).** Un jalon ponctuel posé un jour non travaillé (week-end, jour fermé du calendrier du projet) est signalé sur la frise
   (texte visible et nom accessible, par exemple « …, jalon le 14 mars 2027, jour non travaillé »), avec **la même règle** que « Mon
   travail » (réemploie la fonction existante ; aucune seconde règle des jours travaillés).
2. **Autres vues.** Vérifie le Gantt et la feuille de route du portefeuille ; signale-le là où la règle s'applique déjà sans nouveau
   calcul, et écris dans ta note ce qui reste.

## 2. Fichiers attribués

- `src/renderer/features/projects/milestones/milestone-marks.ts`, `MilestoneWord.tsx`, `src/renderer/features/projects/views/TimelineView.tsx`.
- `tests/e2e/mandat-x-t-s07.spec.ts` (remplacer l'essai « écart constaté » de S07-c par l'attente du signal). Phrases du guide 04 dans ta
  note. Essais neufs `mandat-jalon-ferme*`.

## 3. Règles

- Aucun changement de contrat ni de migration. Si la règle des jours travaillés n'est pas atteignable depuis l'écran sans passer par la
  partie locale, dis-le dans ta note au lieu de la recopier.

## 4. Recette

Unitaire du nom accessible, e2e S07-c (frise) rejoué vert. Voisins : `milestone*`, `timeline*`, `sm09-frise*`, `mandat-x-t-s07*`,
`ux-mon-travail*`, `bao26*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
