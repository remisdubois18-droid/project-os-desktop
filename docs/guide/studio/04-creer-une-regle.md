# Créer une règle

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : une règle adapte la méthode à chaque projet. Elle se lit « Si… alors… ».
Exemple : si le budget est supérieur à 40 000, alors le document « Dossier d’étude » devient obligatoire.

## Étapes

1. Ouvrez votre brouillon et cliquez sur **Réglages avancés**.
2. Dans **Champs du projet**, vérifiez que la question dont dépend la règle existe. Sinon, ajoutez-la (voir plus bas).
3. Dans **Règles de la méthode**, cliquez sur **Ajouter une règle de la méthode**, puis écrivez son **Nom**.
4. Sur la ligne « Si », choisissez la question, la comparaison et la valeur.
5. Cliquez sur **Ajouter un effet**. Choisissez l’élément visé et ce qui lui arrive.
6. Relisez la phrase **En clair**, puis cliquez sur **Enregistrer le brouillon**.

Tout se choisit dans des listes. Vous n’avez aucun code à écrire.

![Règle « Gros budget » remplie, avec sa phrase « En clair »](../images/img-studio-regle.webp)

## Ajouter une question à la fiche du projet

1. Dans **Champs du projet**, écrivez la question dans **Libellé du nouveau champ**.
2. Choisissez le **Type du nouveau champ**, par exemple « Liste (un choix) ».
3. Cliquez sur **Ajouter le champ**. Pour une liste, ajoutez ensuite les réponses possibles avec **Ajouter l’option**.

Le chef de projet y répond à la création du projet, ou plus tard dans la fiche du projet.

## Les conditions possibles

| Ce que la règle lit | Comparaisons |
|---|---|
| Une question à liste | « est », et « au moins » à partir de trois choix |
| Un nombre | « est », « est inférieur à », « est supérieur à », et les mêmes avec « ou égal à » |
| Une date | « est », « est avant le », « est au plus tard le », « est après le », « est au plus tôt le » |
| La décision d’un point de validation | « est accordé », « est refusé », « est passé par exception », « n’est pas encore décidé » |
| Une autre question | « est » |
| Toutes les questions | « est renseigné », « n’est pas renseigné » |

Pour une deuxième condition, cliquez sur **Ajouter une condition**. Choisissez ensuite **et** ou **ou** pour les lier.

## Les effets possibles

| Élément visé | Ce qui peut lui arriver |
|---|---|
| Un document ou une réunion | « devient obligatoire », « devient facultatif », « est ajouté », « est retiré » |
| Une question | « devient obligatoire », « devient facultatif » |
| Un point de validation | « est ajouté », « est retiré » |

**À savoir :**

- **Choisir un modèle…** prépare la condition d’une règle courante, comme la criticité ou le fournisseur. Ajoutez vous-même l’effet.
- Le modèle cherche une question de la fiche du projet dont le nom contient un de ces mots :
  - **Criticité** : la question cochée **Criticité du projet**, sinon « criticité », « urgence » ou « priorité ». C’est une liste de deux réponses ou plus ;
  - **Type de projet** : « type ». C’est aussi une liste de deux réponses ou plus ;
  - **Budget** : « budget », « coût » ou « montant ». La réponse est un nombre ou un texte ;
  - **Fournisseur** : « fournisseur » ou « prestataire ». La réponse est oui ou non, ou une liste avec « Oui » ;
  - **Données personnelles** : « données personnelles » ou « RGPD ». La réponse est oui ou non, ou une liste avec « Oui ».
- **Décision d’un point** ne cherche aucune question : il prend le premier point de validation de la méthode qu’aucune règle n’ajoute ni ne retire.
- Si deux règles se contredisent, « obligatoire » l’emporte sur « facultatif », et « ajouté » sur « retiré ». L’écran le dit.
- Tant que le projet n’a pas répondu à un nombre ou à une date, la comparaison reste sans effet.
- « Est ajouté » retire l’élément du départ : le projet ne le demande que quand la règle joue. Dans la méthode, le réglage **Dans le projet** de cet élément passe alors sur « Seulement si une règle l’ajoute ».
- Une règle ne change jamais l’étape du projet, ni une décision déjà prise.
- **Dupliquer** copie une règle. **Retirer** l’enlève.

## Si ça ne marche pas

> « Ajoutez d’abord une question à la fiche du projet » : créez la question dans **Champs du projet**.

> « Aucune question ou aucun point de la méthode ne correspond à ce modèle » : ajoutez la question,
> puis choisissez de nouveau le modèle.

> « Cette règle de la méthode n’a aucun effet. » : cliquez sur **Ajouter un effet**.

> « Cette condition est avancée » : la règle fonctionne, mais sa condition ne se modifie pas.
> Pour la changer, écrivez une nouvelle règle, puis retirez celle-ci.

> « Ce point est déjà lu par une règle de la méthode » : une autre règle ne peut ni l’ajouter ni le retirer.

> « Cette question est lue par la règle de la méthode « … » : modifiez-la d’abord. » : changez cette règle,
> puis retirez la question.
