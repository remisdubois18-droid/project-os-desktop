# Relance 1 de la tranche studio-suites (moment C, CH-352)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-studio-suites` (tête `0e183e087`).
Verdict : **prête avec corrections**, aucun point bloquant. D1, D2 et D3 suivent la consigne ; aucun fichier hors attribution ;
l'e2e de s05 est repris sans rien perdre d'autre.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/studio-suites.md`.
Un commit par point au moins. Rejoue ce que chaque point touche, puis la fin du § 5 de ta consigne.

**Extension d'attribution (CH-352)** : aucune. `src/core/domain/values.ts`, `fields.ts` et `text.ts` restent en lecture seule : tu
**importes** leurs aides, tu ne les modifies pas.

## C1. Une seule lecture des nombres et des dates (CH-12)

**Constat.** `numberFromText` (`rule-editing.ts:113`) refait la lecture des nombres que le noyau a déjà (`parseNumber`,
`src/core/domain/values.ts:19`, « règle unique »). Effets : « 4 0000 » est accepté sans rien dire ; « 40 000 € » reste un texte. Même
doublon pour les dates : `dateText` refait l'affichage de `displayValue` (`src/core/domain/fields.ts:122`).

**À faire.** Garde `numberFromText` dans `rule-editing.ts` si l'écran en a besoin, mais qu'il appelle `parseNumber` (et rende `null`
sur un refus, avec la phrase de refus du noyau dite sous le champ). Même chose pour la date : l'aide existante. Essais unitaires :
« 40 000 », « 40 000 € », « 12,5 », « -3 », « 4 0000 » (refusé), « 1.234,5 ».

## C2. « En clair » sans arrondi

`toLocaleString` (`rule-editing.ts:22`, `:125`) arrondit à 3 décimales : « 0,0005 » est enregistré juste mais affiché « 0,001 ».
L'affichage dit la valeur enregistrée, sans arrondi (aide existante d'affichage d'un nombre si elle convient). Essai unitaire.

## C3. Pluriel après une ponctuation

`suggestPlural` (`plural.ts:28-37`) ajoute un « s » à un jeton qui n'est pas un mot : « Document (PDF) » donne « Documents (PDF)s »,
« Question & réponse » donne « Questions &s réponses ». Seuls les mots prennent la marque ; parenthèses, sigles entre parenthèses,
signes et chiffres restent tels quels. Ajoute ces deux cas à la table d'essais.

## C4. Type homonyme : casse et accents

`sameLabel` (`meeting-editing.ts:84`) ignore la casse mais pas les accents : un type « Reunion » existant laisse passer un second type
« Réunion ». Compare par `normalizeLabel` (`src/core/domain/text.ts:28`). Essai unitaire.

## C5. Guide 03 et note

- Guide 03 : le nouveau § des règles dit son état comme les autres sections du mandat (livré sur branche, vérifié sous Linux, non
  qualifié sous Windows) ; « ne s'applique plus » → « ne s'applique pas », comme l'écran.
- Note : effet de `spaced` décrit sans le surestimer ; commit `44b9c0d34` ajouté à la liste ; liste complète des commits avec hash.
- Rejoue **tout** `tests/unit/` et les onze e2e voisins de la consigne (§ 5), et donne les nombres. Un essai non rejoué est dit
  « non joué », jamais « préexistant ».

## Fin

1. Rejoue les essais touchés, la recette du § 5 de ta consigne et `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Complète ta note (section « Relance 1 » : points C1 à C5, commandes et résultats chiffrés).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
