# Ajouter un document

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : une méthode peut nommer les documents attendus à une étape, pour que le projet sache ce qu’il doit produire.

## Étapes

1. Ouvrez votre brouillon, onglet **Étapes**, puis cliquez sur l’étape voulue dans la **Frise des étapes**.
2. Dans son panneau, cliquez sur **Ajouter un document**.
3. Remplacez le nom proposé dans **Nom du document**.
4. Réglez **Obligation du document** (« Obligatoire » ou « Facultatif ») et, si vous voulez, sa catégorie.
5. Choisissez le point de validation qui demande ce document (**Point de validation qui demande le document**).
6. Cliquez sur **Enregistrer le brouillon**.
7. Dans un projet, la rubrique **Étapes et jalons** liste les **Documents à fournir** ; **Créer ce document** crée le document.

Un document est **fourni** seulement quand il est dans un statut « fait », par exemple « Validé ». Rien n’est créé d’office.

## Capture

Capture à ajouter : le panneau d’une étape avec **Ajouter un document**, et la liste **Documents à fournir** d’un projet.

## Si ça ne marche pas

> « Le document obligatoire « … » est dans une étape sans point de validation. » : à vérifier ; ajoutez un point, sinon le document n’est qu’un rappel.
> Un passage refusé faute de document peut se faire par **exception justifiée**, si le point la permet.

## Où c’est prouvé

- `tests/e2e/sm17-documents-attendus.spec.ts` : saisie au clavier, **Créer ce document**, « fourni » seulement s’il est réussi.
- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 4 et 11 (six documents, fiche de demande à fournir).

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
