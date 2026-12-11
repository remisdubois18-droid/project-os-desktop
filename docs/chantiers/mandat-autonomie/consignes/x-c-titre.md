# Consigne de la tranche x-c-titre (mandat D-288, outil connecté remplacé : rapprochement par le titre, Q9, vague 12)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/x-c-titre.md`. Taille : S. Registre : CH-393.
- Source : `livraisons/x-c-connecteurs.md` (S36-b, question 2) et `docs/DECISIONS.md` D-310 (Q9). Cette consigne prévaut.

**Tranches parallèles (vague 12).** suites-cr (CH-392) et x-c-titre (CH-393) : fichiers disjoints. Ne touche à aucun fichier attribué à
l'autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 12 »). Rappel du propriétaire (2026-12-10) : Project OS est un logiciel
local pour le chef de projet seul, sans serveur. Rien n'est encore en usage : prends la solution la plus propre.

## 1. Geste et critère (décision du propriétaire, D-310 Q9)

**Outil connecté remplacé.** Quand une connexion directe à un outil (Redmine) est remplacée par une autre (OpenProject), le premier
échange de la nouvelle connexion **retrouve les éléments déjà repris par leur titre**, comme le font l'import et les tableurs : ni
doublon ni perte. Un titre ambigu (deux éléments du même titre) n'est jamais rapproché au hasard : il est montré à Claire, comme dans
le plan d'import. Après ce premier rapprochement, l'élément retient le numéro du nouvel outil (même règle que S28, D-310 Q4) et la
provenance dit le nouvel outil.

## 2. Fichiers attribués

- `src/core/connectors/spreadsheet.ts` (source entrante), `src/backend/modules/connectors/service.ts` (si le premier lot doit le
  demander), `src/core/imports/plan.ts` (lecture seule de la règle `byTitle` ; ajout seul s'il faut l'exporter).
- Essai `tests/integration/mandat-x-c-connecteurs.test.ts` (S36-b : l'attente « doublons » devient « rapprochés par le titre »). Essais
  neufs `mandat-x-c-titre*`. Phrase du guide 12 dans ta note.

## 3. Règles

- Aucun contrat changé si possible ; sinon ajout seul, dit dans ta note pour `docs/CONTRACTS.md` § 8.
- Le rapprochement se fait dans le plan présenté avant « Appliquer » ; annuler le lot l'oublie.

## 4. Recette

Intégration avec deux sources simulées (Redmine puis OpenProject) : ni doublon ni perte, titre ambigu montré, numéro retenu, provenance
du nouvel outil ; e2e court du remplacement dans l'interface. Voisins : `connectors*`, `imports*`, `mandat-x-c*`, `mandat-x-t-s28*`,
`sync*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
