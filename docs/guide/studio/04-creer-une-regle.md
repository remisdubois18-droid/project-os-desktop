# Créer une règle

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : une règle de la méthode se lit « Si… alors… » ; elle rend un document, une réunion, une question ou un point obligatoire, facultatif, ajouté ou retiré.

## Étapes

1. Ouvrez votre brouillon, onglet **Règles de la méthode**. Les questions du projet se créent d’abord sous **Champs du projet**.
2. Cliquez sur **Ajouter une règle de la méthode**, ou sur **Choisir un modèle** pour partir d’un exemple.
3. Écrivez le nom de la règle. Dans la condition, choisissez la question, la comparaison (par exemple « au moins ») et la valeur.
4. Pour une deuxième condition, cliquez sur **Ajouter une condition**, puis choisissez **et** ou **ou** dans **Lier les conditions**.
5. Cliquez sur **Ajouter un effet** et choisissez l’élément visé : « devient obligatoire », « devient facultatif », « est ajouté » ou « est retiré ».
6. Relisez la ligne **En clair**, puis cliquez sur **Enregistrer le brouillon**.

Tout se choisit dans des listes, sans écrire de syntaxe. Si deux règles se contredisent, « obligatoire » l’emporte, et l’écran le dit.

## Capture

Capture à ajouter : l’onglet **Règles de la méthode** avec une règle et sa ligne **En clair**.

## Si ça ne marche pas

> « Ce point est déjà lu par une règle de la méthode : il ne peut pas être ajouté ou retiré par une autre. »
> « Cette question est lue par la règle de la méthode « … » : modifiez-la d’abord. »

## Où c’est prouvé

- `tests/e2e/sm22-regles.spec.ts` : règles composées, enregistrées, publiées ; obligation née après coup au prochain point.
- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 6 et 12.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
