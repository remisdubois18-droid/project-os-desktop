# Créer une nouvelle version

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : faire évoluer une méthode déjà publiée sans toucher aux projets qui l’utilisent.

## Étapes

1. Dans **Méthodes**, repérez la version publiée de votre méthode.
2. Cliquez sur **Nouvelle version** (nom complet : « Nouvelle version de « … » v1.0.0 »).
3. Vérifiez le champ **Version** (proposé : 1.1.0), puis cliquez sur **Créer le brouillon**.
4. Modifiez le brouillon : étapes, documents, règles. La version publiée ne bouge pas.
5. Cliquez sur **Enregistrer le brouillon**, puis publiez comme à la page [Publier](06-publier.md). La fenêtre montre **Ce qui change**.
6. Ouvrez un projet, rubrique **Fiche projet** : « Ce projet suit la version 1.0.0 … rien ne change pour ce projet tant que vous ne changez pas de version. »

## Capture

![Galerie des méthodes avec une méthode en deux versions, ancien écran (le texte d’introduction dit encore « phases »)](../images/studio-07-versions.webp)

## Si ça ne marche pas

> « Version attendue au format 1.0.0. » : corrigez le numéro dans **Version**.
> Un brouillon retrouvé plus tard : section **Brouillons archivés**, qui annonce la version où il sera restauré.

## Où c’est prouvé

- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 12 à 14 et 16 (version 1.1.0 créée, 1.0.0 intacte).
- `tests/e2e/sm26-changement-version.spec.ts` : comparaison de deux projets.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
