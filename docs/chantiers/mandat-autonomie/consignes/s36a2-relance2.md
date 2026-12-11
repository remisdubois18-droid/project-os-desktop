# Relance 2 de la tranche s36a2 (CH-359)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `83f6d053b`) : **conforme avec réserves**. R1 à R7
sont faits ; la borne de taille, la place libre et le refus de la copie sont en place. Une entrée hostile passe encore.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/s36a2.md` (extensions de la
relance 1 inchangées). Ne fusionne rien. Un commit par point au moins. Rejoue le § 5 de ta consigne et tout `tests/unit/`.

## R1. Entrées « dossier » contrôlées comme les autres

Les entrées dont le nom finit par « / » (0 octet) échappent au contrôle des noms (`project-dossier.ts:730`) : un `.posdossier` qui porte
`../evade/`, `/abs/` ou `C:/x/` est recopié en `.zip` sans refus. Contrôle leur nom par la même règle (`isDossierEntryName` ou la règle
des entrées refusées) : refus de la copie `.zip` comme pour un fichier hors structure ; jamais créées à l'extraction. Essais
d'intégration (`../evade/`, `/abs/`, `C:/x/`) et mutation. Écris dans la note la limite des données glissées entre les entrées
(recopiées telles quelles par la copie `.zip`), ou refuse-les si la règle existante le permet sans seconde implémentation.

## R2. Essai du refus par la taille totale et la place libre

Aucun essai d'intégration n'éprouve le second appel de `dossierSizeRefusal` (total déclaré et place libre, `:767`). Ajoute-en un (total
au-delà de la borne, place insuffisante simulée par la règle pure ou un paramètre d'essai déjà prévu) : refus avant toute écriture,
rien laissé. Le produit ne lit aucune variable d'essai.

## R3. CH-12 et restes

- Marge de 16 Mo (`dossier.ts:690`, littéral d'`archive.ts:686`) : une seule constante, exportée d'`archive.ts` (extension de la
  relance 1) ; `DOSSIER_DATA_MAX_BYTES` : réemploie la borne de `readSmall` au lieu d'en recopier la valeur ; `requireAbsolute` : la
  règle existante au lieu de la ligne réécrite (`:640`).
- Commentaire périmé de `ProjectDossierOpen.tsx:243-245` (`welcomeActions` n'est plus un passage).
- Note : passages 3 et 4 « faits par la relance 1 » ; passage 5 réécrit selon la relecture (lien posé par l'API des réunions puis
  modifié ; aucun des deux codes dans `dossier.json`, ses événements, `journal.csv`, l'index, `LISEZMOI.txt` ou les octets ;
  `notCarried.meeting_access_links` vaut 1) ; ligne proposée pour `docs/CONTRACTS.md` § 8.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
