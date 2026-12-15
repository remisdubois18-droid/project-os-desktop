# Migrer un projet

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : faire passer un projet existant à une version plus récente de sa méthode, en voyant d’abord ce qui change.

## Étapes

1. Ouvrez le projet, rubrique **Fiche projet**, section **Version de la méthode**.
2. Cliquez sur **Examiner la migration vers 1.1.0** : rien n’est écrit à ce stade.
3. Lisez les impacts : nouveaux champs, statuts à faire correspondre, valeurs perdues à confirmer.
4. Si des éléments restent à trancher, l’écran le dit dans un bandeau bleu (« Avant de migrer, il reste à faire : ») et le bouton **Migrer** reste grisé : choisissez **À compléter** ou **Non applicable** pour chacun, un par un.
5. Cliquez sur **Migrer vers la version 1.1.0**. Les décisions, documents fournis et réponses restent.
6. Pour revenir en arrière, cliquez sur **Annuler la migration** (possible tant que le projet n’a pas été modifié).

Un projet peut aussi passer à une copie de sa méthode : section **Changer pour une copie de cette méthode**.

## Capture

![Impact d’une migration](../images/11-migration-impact.webp)

## Si ça ne marche pas

> « Avant de migrer, il reste à faire : » (bandeau bleu) : ce n’est pas une erreur ; tranchez chaque élément listé, puis le bouton **Migrer** se dégrise.
> « Migration impossible en l’état : » (bandeau orangé) : l’écran liste chaque raison (par exemple un type ou une étape de la version actuelle qui n’existe plus dans la nouvelle, ou un projet rendu depuis ce poste) ; selon la raison, une autre version peut convenir, sinon le changement n’est pas possible depuis ce poste.

## Où c’est prouvé

- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 17 à 20 (examen sans écriture, migration, annulation).
- `tests/e2e/sm26-changement-version.spec.ts` : changement de version avec des éléments restés derrière.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
