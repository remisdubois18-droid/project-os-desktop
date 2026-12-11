# Consigne de la tranche s06-versions (mandat D-288, versions d'un PV importées comme un seul document, vague 10)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/s06-versions.md`. Taille : M. Registre : CH-380.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A14) ; note `livraisons/doc-f.md` (original gardé à l'import). Cette consigne prévaut.

**Tranches parallèles (vague 10).** x-t-essais (CH-379), s06-versions (CH-380), doc-h2 (CH-381), rd-0e (CH-382), envois (CH-383),
b3-notes (CH-384) : fichiers deux à deux disjoints, sauf `documents/service.ts` partagé par fonctions nommées entre s06-versions et
doc-h2. Ne touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 10 »). Rappel du
propriétaire (2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie
locale de l'application (`src/backend`).

## 1. Geste et critère

**Geste.** Claire importe un dossier où se trouvent trois versions d'un même PV (`PV recette v1.docx`, `… v2.docx`, `… final.docx`) : le
plan d'import les propose comme **trois versions d'un seul document**, dans l'ordre (nom puis date du fichier) ; un conflit de date est
signalé (v2 plus ancienne que v1) ; Claire peut corriger l'ordre ou séparer ; le lot entier reste annulable comme aujourd'hui. Ligne : S06.

## 2. Fichiers attribués

- `src/core/imports/plan.ts` (règle pure de regroupement), `src/backend/modules/imports/service.ts`.
- `src/backend/modules/documents/service.ts` : **seulement** l'appel qui ajoute une version importée (`importVersion` et ce qui y mène),
  sans toucher aux méthodes de doc-h2 ni au relevé de doc-f.
- L'écran du plan d'import (fichier de `src/renderer/features/imports/` que tu nommes dans ta note).
- `docs/guide/10-import.md`. Essais neufs `mandat-s06-versions*`.
- Aucun changement du contrat `documents.ts` (doc-h2 en est seul responsable) ; si un champ manque au contrat des imports, ajout seul.

## 3. Règles

- Aucune fusion silencieuse : deux fichiers ne deviennent versions d'un même document que si Claire le voit dans le plan.
- Un `.doc` converti garde son original (règle de doc-f réemployée).

## 4. Recette

Unitaire (regroupement, ordre, conflit de date, noms ambigus), intégration (import du lot, annulation du lot), e2e. Voisins : `imports*`,
`mandat-doc-f*`, `documents*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
