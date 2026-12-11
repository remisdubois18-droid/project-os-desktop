# Relance 2 de la tranche seance-points (relecture de conformité, CH-368)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `3c289a0ab`). Verdict : **conforme avec
réserves**, aucun bloquant. R1 à R4 faits ; `foldText` et `pieceText` réemployées ; frontières tenues.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md`, `consignes/seance-points.md` et
`consignes/seance-points-relance1.md`. Commence par fusionner `origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Un
commit par point au moins. Rejoue ce que chaque point touche, tout le § 5 sur ta nouvelle tête, `npm run lint:boundaries` et tout
`tests/unit/`.

**Sur l'assemblage**, la coordination a posé la phrase du guide 04 (« la prochaine réunion ouverte à venir est proposée… ») ; ajuste
ta note si R1 change ce qui est proposé.

## R1. Repli limité aux méthodes sans type « comité » (choix de la coordination)

Le repli de la relance 1 (`MeetingsTab.tsx:67-70`) va plus loin que demandé : une méthode qui a un type « comité » mais aucun comité
prévu propose par défaut une autre réunion ouverte (une réunion d'équipe, par exemple). Choix retenu (réversible) : le repli ne vaut
que si la méthode n'a **pas** de type « comité » ; sinon, sans comité à venir, « Nouvelle réunion » (de type comité). Essai pour ce cas.
Guide 09, note et phrase proposée pour le guide 04 à jour.

## R2. Textes justes

- Liste des réunions non chargée : le bouton reste grisé et l'aide dit à tort « Aucune réunion ouverte à venir… » (l. 148, 164, 478).
  Dis le chargement en cours ou l'échec de lecture.
- Toutes les décisions refusées : « aucune décision attendue à ajouter » puis « … non ajoutée » (`PreparationPanel.tsx:233`). Une
  seule phrase juste.
- Guide 09 l. 71 : « son nom porte sa version » n'est vrai que pour une version jointe depuis Documents, pas pour le diaporama du point.
- Guide 09 l. 648 : « closez-le » (sondage) : le nom exact du bouton.
- Restes : `PresentedPiece.sha256` qui n'est plus lu, commentaires périmés de `SlidesPane.tsx` (l. 33, 73, 90), double ligne vide.

## R3. Note

- l. 21 : 11 essais (pas 12) pour L2bis-A1 ; l. 205 : ligne restée (« § Points d'avancement… ») à retirer.
- Question 1 et choix 8 à reformuler après R3 de la relance 1 : l'empreinte n'est plus dans le compte rendu ; la trace durable
  vérifiée par le service demanderait une méthode neuve et des droits (P-6) : c'est une suite possible, pas une question au
  propriétaire. Dis que le journal de séance est propre au poste et borné à 5 000 entrées (`meetings/index.ts:166`, `session-log.ts:21`).
- m5 : le schéma vide (image blanche agrandie, sans message) dans les limites.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
