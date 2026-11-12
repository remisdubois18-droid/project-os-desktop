# Essayer sa méthode

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : voir comment la méthode se comporte avant de la publier, sans créer de vrai projet.

## Étapes

1. Ouvrez votre brouillon et cliquez sur **Essayer ma méthode**, en haut de l’éditeur.
2. La fenêtre s’ouvre sur l’onglet **Scénarios**. Le **Scénario 1** est déjà là ; **Ajouter un scénario** en crée un second.
3. Dans chaque scénario, répondez aux questions du projet (par exemple **Criticité** ou **Fournisseur externe**).
4. Lisez les écarts écrits entre les scénarios : documents et réunions demandés, point par point.
5. Dans l’onglet **Cartes**, ajoutez des cartes et faites-les passer d’un statut à l’autre : les refus donnent leur raison.
6. Fermez la fenêtre : tout disparaît, rien n’a été enregistré.

L’essai ne montre pas les droits, les liens entre éléments ni les vues Planning et Calendrier. L’onglet **Simulation** de l’éditeur complète l’essai.

## Capture

![Onglet Simulation de l’éditeur, ancien écran (l’onglet « Phases » s’appelle aujourd’hui « Étapes »)](../images/studio-04-simulation.webp)

Capture à ajouter : la fenêtre **Essayer ma méthode** avec deux scénarios.

## Si ça ne marche pas

> « Rien n’est enregistré et aucun projet n’est créé. » : c’est voulu ; pour garder votre travail, cliquez sur **Enregistrer le brouillon**.

## Où c’est prouvé

- `tests/e2e/sm23-essai-scenarios.spec.ts` : deux scénarios, écarts écrits, aucun projet créé, aucun appel d’écriture.
- `tests/e2e/sm30-recette-principale.spec.ts` : étape 7.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
