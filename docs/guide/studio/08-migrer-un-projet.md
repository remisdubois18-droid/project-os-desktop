# Migrer un projet

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : faire passer un projet existant à une version plus récente de sa méthode, en voyant d’abord ce qui change.

## Étapes

1. Ouvrez le projet, onglet **Fiche projet**, section **Version de la méthode**.
2. Cliquez sur **Examiner la migration vers 1.1.0** : rien n’est écrit à ce stade.
3. Lisez les impacts : nouveaux champs, statuts à faire correspondre, valeurs perdues à confirmer.
4. Si l’écran demande des choix, faites-les un par un.
5. Cliquez sur **Migrer vers la version 1.1.0**. Les décisions, documents fournis et réponses restent.
6. Pour revenir en arrière, cliquez sur **Annuler la migration** (possible tant que le projet n’a pas été modifié).

Un projet peut aussi passer à une copie de sa méthode : section **Changer pour une copie de cette méthode**.

## Capture

![Impact d’une migration](../images/11-migration-impact.webp)

## Si ça ne marche pas

> « Migration impossible en l’état : » : l’écran liste ce qui bloque ; corrigez-le puis recommencez.

## Où c’est prouvé

- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 17 à 20 (examen sans écriture, migration, annulation).
- `tests/e2e/sm26-changement-version.spec.ts` : changement de version avec des éléments restés derrière.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
