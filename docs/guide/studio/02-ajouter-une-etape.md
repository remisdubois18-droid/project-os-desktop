# Ajouter une étape

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : une étape est une grande partie de la méthode (par exemple « Demande », « Étude », « Réalisation », « Bilan ») ; un projet les suit dans l’ordre.

## Étapes

1. Dans **Méthodes**, ouvrez votre brouillon avec **Modifier**, puis l’onglet **Étapes**.
2. Dans la **Frise des étapes**, cliquez sur **Ajouter une étape** (ou, plus bas, écrivez le **Libellé de la nouvelle étape** puis **Ajouter l’étape**).
3. Cliquez sur l’étape dans la frise : son panneau, nommé **Étape** suivi de son nom, s’ouvre.
4. Pour changer l’ordre, utilisez **Déplacer l’étape plus tôt** ou **Déplacer l’étape plus tard**.
5. Pour exiger une décision avant de passer à la suite, cliquez sur **Ajouter un point de validation** dans le panneau.
6. Cliquez sur **Enregistrer le brouillon**.

Avec l’assistant, la page **Les étapes** demande **Vos étapes, une par ligne**.

## Capture

Capture à ajouter : la **Frise des étapes** et le panneau d’une étape dans le Studio.

## Si ça ne marche pas

> « Aucune étape : ajoutez la première. » : la frise est vide, ce n’est pas une erreur.
> « Donnez un nom au point de validation de l’étape « … ». » : l’assistant veut un nom pour chaque point.

## Où c’est prouvé

- `tests/e2e/sm30-recette-principale.spec.ts` : étape 2 (quatre étapes) et étape 8 (correction dans le panneau de l’étape).
- `tests/e2e/sm17-documents-attendus.spec.ts` : ouverture d’une étape dans la frise.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
