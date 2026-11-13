# Créer une méthode

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : une méthode dit comment vos projets se déroulent (étapes, documents attendus, règles) ; on la crée une fois, puis on l’essaie avant de la publier.

## Étapes

1. Dans le menu, ouvrez **Méthodes**. Le bandeau **Créer une méthode** propose quatre chemins.
2. Choisissez **Créer avec un assistant** : la fenêtre **Créer ma méthode** s’ouvre, en sept pages (« Page 2 sur 7 »).
3. Page **Nom de la méthode** : écrivez le nom, puis cliquez sur **Suivant**. Le bouton reste grisé tant que la page est incomplète.
4. Passez les pages **Les étapes**, **Les validations**, **Les documents attendus**, **Les réunions attendues**, **Les niveaux** et **Les règles de la méthode**. **Retour** garde vos réponses.
5. Cliquez sur **Créer et essayer ma méthode**. Le message « Brouillon créé : rien n’est publié. » apparaît, et la fenêtre **Essayer ma méthode** s’ouvre aussitôt par-dessus l’éditeur de votre brouillon (elle est décrite dans le guide « Essayer sa méthode »).
6. Fermez cette fenêtre : cliquez sur **Fermer** en bas de la fenêtre (ou sur la croix en haut, ou appuyez sur Échap). Vous voyez alors l’éditeur : le brouillon est déjà enregistré par la création, l’écran écrit « Toutes les modifications sont enregistrées » et **Enregistrer le brouillon** est grisé. Dès que vous modifiez quelque chose, il se dégrise : cliquez alors dessus.

Autres chemins du bandeau : **Adapter une méthode existante (recommandé)**, **Créer une méthode vide**, **Importer un fichier**.

## Capture

![Galerie des méthodes (ancien écran, image à refaire : le bandeau actuel s’appelle « Créer une méthode »)](../images/studio-01-catalogue.webp)

Capture à ajouter : la fenêtre **Créer ma méthode** (page **Nom de la méthode**).

## Si ça ne marche pas

> « Donnez un nom à votre méthode. » : la page 1 demande un nom avant **Suivant**.
> Le bouton **Créer avec un assistant** est absent : votre compte n’a pas le droit d’écrire un brouillon.

## Où c’est prouvé

- `tests/e2e/sm25-assistant.spec.ts` : cinq étapes, deux validations, trois documents, créés puis essayés.
- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 1 à 6 de la recette.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
