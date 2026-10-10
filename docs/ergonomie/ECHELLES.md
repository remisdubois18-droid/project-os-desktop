# Échelles et seuils d'exemple — proposition documentaire

- Chantier U — Ergonomie, lot U6 (écart EC-12), version 1, 2026-10-10.
- Statut : **proposition**. Ce document explique les valeurs d'exemple des modules pour aider un utilisateur junior
  à les lire et à les adapter. Il ne fixe aucune règle.
- Les configurations d'exemple ne s'appliquent que sur demande explicite : « Partir de l'exemple recommandé » dans
  Méthodes. Tout est ensuite modifiable dans Méthodes : échelles, seuils, catégories, états, libellés.
- **Rien n'est une règle de votre organisation.** Ce sont des points de départ génériques, à faire confirmer ou
  adapter par un responsable métier avant de publier la méthode.

## 1. Probabilité d'un risque — quatre niveaux

La probabilité dit la chance que le risque arrive. L'exemple propose quatre niveaux, du plus faible au plus fort.

| Niveau | Lecture simple |
|---|---|
| Rare | Peu probable, mais pas impossible. |
| Possible | Peut arriver ; déjà vu ailleurs. |
| Probable | Arrivera sans doute si rien ne change. |
| Quasi certain | Arrivera presque sûrement. |

Exemple : pour un risque « retard de livraison d'un matériau », choisissez « Possible » si un retard est déjà arrivé
sur un autre chantier, « Rare » si le fournisseur n'a jamais eu de retard.

## 2. Impact d'un risque — quatre niveaux

L'impact dit l'effet sur le projet si le risque arrive. L'exemple propose quatre niveaux, du plus faible au plus fort.

| Niveau | Lecture simple |
|---|---|
| Faible | Gênant, sans conséquence durable. |
| Modéré | Retard ou surcoût absorbable. |
| Fort | Retard ou surcoût sensible. |
| Critique | Remet en cause le projet ou sa date de fin. |

Exemple : le même retard de livraison est « Fort » s'il bloque d'autres travaux, « Faible » si le matériau n'est pas
urgent.

## 3. Criticité = probabilité × impact (de 1 à 16)

Chaque niveau a un rang de 1 à 4 : sa place dans la liste (Rare = 1 … Quasi certain = 4 ; Faible = 1 … Critique = 4).
La criticité est le produit des deux rangs. Elle est calculée par l'application ; vous ne la saisissez pas.

| Lecture | Calcul | Criticité |
|---|---|---|
| Rare × Faible | 1 × 1 | 1 |
| Possible × Fort | 2 × 3 | 6 |
| Probable × Modéré | 3 × 2 | 6 |
| Quasi certain × Critique | 4 × 4 | 16 |

L'exemple répartit ensuite la criticité en quatre niveaux de couleur. Le niveau retenu est le plus élevé dont le
seuil est atteint.

| Niveau | À partir de |
|---|---|
| Faible | 1 |
| Moyen | 4 |
| Élevé | 8 |
| Critique | 12 |

Exemples : une criticité de 6 est « Moyen » ; une criticité de 9 est « Élevé » ; une criticité de 16 est « Critique ».

## 4. Budget : prévu, engagé, réalisé

Chaque ligne budgétaire suit trois montants, dans l'ordre du cycle d'achat.

- **Montant prévu** : la somme prévue avant toute commande. Exemple : « 1 500 » pour l'achat de licences prévu.
- **Montant engagé** : la somme commandée, pas encore payée. Exemple : un bon de commande de 1 200 € signé.
- **Montant réalisé** : la somme réellement payée. Exemple : une facture de 1 200 € réglée.
- **Reste à engager** : calculé par l'application (prévu − engagé). Exemple : 1 500 € prévus, 1 200 € commandés →
  300 € restent à engager.

### Seuil d'alerte de 90 %

L'exemple affiche un avertissement quand le total engagé (ou réalisé) atteint 90 % du total prévu. Exemple :
10 000 € prévus → avertissement dès 9 000 € commandés. Au-delà du prévu, l'écart est signalé comme un dépassement.

L'enveloppe budgétaire du projet est un champ à part : un total prévu, engagé ou réalisé au-dessus de l'enveloppe est
signalé. Exemple : enveloppe « 50 000 » et 52 000 € prévus → dépassement signalé.

Le seuil de 90 % se règle dans Méthodes (module « Budget et charge »), comme tout le reste.

### Cycle d'achat

Chaque ligne budgétaire suit quatre états : **Demandée → Commandée → Réceptionnée → Payée**, avec « Annulée »
possible tant qu'elle n'est pas payée. « Commander » exige le montant engagé ; « Payer » exige le montant réalisé.
Exemple : une ligne « achat de licences » passe à « Commandée » quand le bon de commande est signé.

## 5. Documents : cycle d'exemple

Le type « Document » d'exemple suit quatre états : **En rédaction → À valider → Validé**, avec « Abandonné »
possible. Les états et leurs libellés se règlent dans Méthodes. Exemple : une note de cadrage passe à « À valider »
quand le rédacteur la soumet.

## 6. Ce qui reste à valider

Ces valeurs sont un point de départ, pas une règle : nombre de niveaux, seuils, catégories, états et libellés sont à
confirmer ou à adapter par un responsable métier avant de publier la méthode. Dans la fiche de chaque élément, la
description du champ rappelle quoi saisir et donne un exemple neutre.

Source : configurations d'exemple des modules (`src/core/risks/recommended.ts`,
`src/core/finance/recommended.ts`, `src/core/documents/recommended.ts`).
