# Consigne de la tranche id-mono (mandat D-288, défaut relevé à l'intégration de la vague 5)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (historique complet, feuilles de style, méthode).

- Branche : `claude/mandat-id-mono`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/id-mono.md`.
- Taille : S.

## 1. Défaut, geste du chef de projet

**Constat de la coordination (vérification de l'assemblage `46995b46c`, 2026-12-08).** `tests/integration/t7-copie-listes.test.ts`, cas « une
carte créée depuis un modèle reçoit ses cases à la suite… », a rendu une fois « Deux, Un, Trois » au lieu de « Un, Deux, Trois » sur la
suite complète (vert 5 fois sur 5 seul). Cause lue dans le code :
- les cases et les listes d'une carte sont rangées par `position, id` (`src/backend/modules/checklists/service.ts`, environ l. 100-114) ;
  un ajout prend une position constante (`APPEND_POSITION`, environ l. 34-42) et compte sur l'identifiant « ordonné par le temps » ;
- `newId` (`src/core/domain/ids.ts`) écrit l'horodatage à la milliseconde puis de l'aléa, **sans compteur** : deux identifiants tirés dans
  la même milliseconde sont rangés au hasard.

**Geste touché.** Claire crée une carte depuis un modèle de carte (ou copie une carte) : ses cases doivent garder l'ordre du modèle. Même
risque pour tout ce qui est rangé par identifiant après une constante (voir § 3).

**Correctif demandé (UUID version 7, RFC 9562 § 6.2, méthode 1 : compteur de longueur fixe).** Dans un même processus, deux appels
successifs de `newId` rendent des identifiants **strictement croissants** (ordre des chaînes) :
- même milliseconde que l'appel précédent : un compteur de 12 bits (champ `rand_a`, après la version) est incrémenté ; à la première
  valeur d'une milliseconde, il part d'une valeur aléatoire bornée (laisser de la marge avant le débordement) ;
- débordement du compteur, ou horloge qui recule : l'horodatage retenu est celui de l'appel précédent (plus une milliseconde au
  débordement) ;
- le reste (`rand_b`, 62 bits) reste aléatoire ; la forme (`UUID_PATTERN`, version 7, variante) ne change pas.
Rien ne change au rejeu : un identifiant imposé est repris tel quel (`newEntityId`, `src/backend/workspace/session.ts`). D'un poste à
l'autre, l'ordre reste celui du temps, et au hasard dans une même milliseconde : c'est la règle déjà écrite, non changée.

## 2. Fichiers attribués

- `src/core/domain/ids.ts` (seule fonction `newId` et son commentaire) ;
- `tests/unit/mandat-id-mono.test.ts` (neuf) ;
- `tests/integration/mandat-id-mono-cases.test.ts` (neuf) ;
- `docs/chantiers/mandat-autonomie/livraisons/id-mono.md` (neuf).

## 3. Fichiers en lecture seule et passages à demander

- Tout le reste, dont `t7-copie-listes` (il doit passer sans changement).
- Relève, sans les modifier, les autres requêtes qui rangent par identifiant après une valeur égale (par exemple
  `ORDER BY position, id`, `ORDER BY created_at, id`) et dis dans ta note lesquelles profitent du correctif.
- Un essai existant qui lit l'horodatage d'un identifiant tiré avec un `now` explicite : s'il devient faux, ne le change pas ; écris
  le passage (fichier, ligne, raison) et garde l'horodatage exact quand c'est possible (un `now` explicite plus grand que le précédent
  donne exactement cet horodatage).

## 4. Recette

**Essais rouges d'abord.**

**Unitaire** `tests/unit/mandat-id-mono.test.ts` :
- 10 000 identifiants tirés à la suite : strictement croissants, tous différents, tous conformes à `UUID_PATTERN`, version 7 ;
- même `now` répété 5 000 fois (plus que le compteur) : toujours croissants ;
- horloge qui recule (`now` plus petit que le précédent) : toujours croissants ;
- `now` explicite plus grand que le précédent : l'horodatage écrit est exactement `now`.

**Intégration** `tests/integration/mandat-id-mono-cases.test.ts` : une carte faite d'un modèle de 20 cases, 20 fois de suite, avec la
même horloge figée de l'espace d'essai si l'aide le permet : l'ordre des cases est toujours celui du modèle (rouge sur la base avec une
horloge figée, si l'aide d'essai le permet ; sinon dis-le).

**Mutation** : retirer le compteur rend l'essai unitaire rouge.

**Essais voisins à rejouer** : suites complètes `tests/unit`, `tests/integration` (avec l'historique complet), `tests/unit-web` ;
`t7-*`, `t5-*` (copie, modèles), `checklists-*`, et les essais de rejeu et de fichier de projet qui imposent des identifiants.

## 5. Contrat, migration, taille

- Contrat : **aucun** (forme des identifiants inchangée). Migration : **aucune**. Droit : **aucun**.
- **Taille : S.**

## Fin

1. Rejoue tout ce que demande le § 4.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note (défaut, cause, correctif, commandes et résultats, requêtes relevées, limites).
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
