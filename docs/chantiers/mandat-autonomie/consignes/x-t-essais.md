# Consigne de la tranche x-t-essais (mandat D-288, situations rejouées de bout en bout, vague 10)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/x-t-essais.md`. Taille : M. Registre : CH-379.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A10, tranche 51 du plan). Cette consigne prévaut.

**Tranches parallèles (vague 10).** x-t-essais (CH-379), s06-versions (CH-380), doc-h2 (CH-381), rd-0e (CH-382), envois (CH-383),
b3-notes (CH-384) : fichiers deux à deux disjoints, sauf `documents/service.ts` partagé par fonctions nommées entre s06-versions et
doc-h2. Ne touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 10 »). Rappel du
propriétaire (2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie
locale de l'application (`src/backend`).

## 1. Gestes et critère

Rejouer de bout en bout, sur l'application construite, avec des données fictives :
- **S03** (demande refusée ou différée, puis reprise), dans la mesure de ce qui existe sans Q11 ;
- **S07-c, S07-d** (site fermé : jours chômés d'un site ; même date de jalon lue dans trois vues : Gantt, portefeuille, rapport d'un point) ;
- **S35-b, OUT-2** (reprise d'un connecteur coupée en cours, rejeu sans doublon, connecteur simulé) ;
- **S28** (réserve liée à un ticket repris par le profil CSV GLPI) ;
- l'atelier (sondage de réunion → action ou exigence, livré en vague 9).

**Critère.** Essais d'abord ; on ne corrige **que** ce qui échoue, et chaque correction cite l'essai rouge qui la justifie. Un écart qui
exige une décision ou du matériel est écrit dans la note (classé b ou c), sans code.

## 2. Fichiers attribués

- Essais neufs `tests/e2e/mandat-x-t-*.spec.ts`, `tests/integration/mandat-x-t-*.test.ts`, données fictives sous `tests/fixtures/`.
- Code : seulement après un rouge, et seulement dans `src/core/portfolio/roadmap.ts`, `src/core/reports/snapshot.ts`, `src/core/imports/plan.ts`
  (fonctions nommées dans la note ; `plan.ts` est aussi tenu par s06-versions : passage décrit si tu dois y toucher). Tout autre fichier :
  passage décrit.

## 3. Recette

Chaque situation : un e2e qui relie le geste réel du chef de projet ; une panne par situation (coupure, donnée manquante). Voisins des
fichiers touchés. La note donne, situation par situation : vert du premier coup, rouge corrigé (cause, correction), ou écart (b ou c).

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
