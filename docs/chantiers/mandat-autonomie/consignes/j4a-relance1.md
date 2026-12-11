# Relance 1 de la tranche j4a (moment C, CH-351)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-j4a` (tête `b92560408`).
Verdict : **prête avec corrections**. Rien ne bloque sur un poste seul (V1). Mais la réplication à deux postes, que ta consigne
demande de prouver (§ 4.4), a trois défauts qui font diverger les postes **en silence** : ils sont à corriger avant intégration.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/j4a.md`.
Un commit par point au moins. Rejoue ce que chaque point touche, puis la recette du § 5 de ta consigne.

**Extension d'attribution (CH-351)** : `src/renderer/features/sync/ConflictsSection.tsx`, fonction `keyLabel` seulement ;
`src/renderer/features/history/journal-labels.ts`, fonction `changeLabel` seulement (C6). Annonce P-6 à SD (en pause) : faite par
la coordination. `src/backend/modules/sync/**` reste en lecture seule : si un changement y est indispensable, décris le passage.

## C1 à C3. Le point fait foi au rejeu

**Constats** (`src/backend/modules/core/phases.ts`) :
- **C1** (l. 694-699) : au rejeu d'une absence déjà acceptée par le point, un poste qui a changé le titulaire entre-temps refait le
  contrôle local et échoue ; il perd l'absence. Contraire à « le point fait foi » (`sync/service.ts:3107-3110` : au rejeu reçu, les
  modules ne refont pas les contrôles de l'état local, `callInfo().replaySource === 'received'`).
- **C2** (l. 710) : l'identifiant de l'absence dépend de l'état du poste qui rejoue (nombre de retraits des mêmes dates). Chemin : A
  déclare puis retire l'absence, B déclare les mêmes dates → les postes divergent sans conflit.
- **C3** (l. 700) : les délégataires relevés (A+) sont recalculés à chaque rejeu, et la valeur de la trace ne les contient pas. Si le
  « Suppléant » change en même temps, les postes divergent sans conflit.

**À faire.**
- L'identifiant, le titulaire relevé et les délégataires relevés sont fixés **au poste d'origine** et voyagent avec l'opération (mécanisme
  existant : `createdIds` pour un identifiant créé ; pour les valeurs relevées, le mécanisme que les autres méthodes répliquées emploient
  déjà — trouve-le et nomme-le dans la note ; s'il n'existe pas sans toucher `sync/**`, décris le passage exact).
- Au rejeu reçu, aucun contrôle de l'état local ne refuse une absence acceptée par le point.
- La valeur de la trace contient l'absence entière (dates, titulaire, délégataires relevés).
- Essais d'intégration à deux postes : les trois chemins ci-dessus → mêmes absences, mêmes identifiants et mêmes délégataires partout
  (`replicatedFingerprints` égales), ou un conflit présenté, jamais une divergence silencieuse.

## C4. Vider la personne du rôle garde les absences

`phases.ts:604` : `person === null` supprime l'entrée du rôle, donc ses absences. Marie → personne → Marie perd l'absence, alors que
Marie → Paul → Marie la garde. Contraire à ta consigne (« absences gardées quand la personne du rôle change ») et à D-64. Garde les
absences (rôle non attribué, absences sans effet) ; même forme canonique ; essai.

## C5. Note d'approbation cohérente

`PhasesTab.tsx:84` lit les délégataires d'aujourd'hui, `PhasesTab.tsx:88` le relevé A+. Quand le « Suppléant » change, la note se
contredit. Une seule source : le relevé de l'absence (A+), avec, s'il diffère d'aujourd'hui, une phrase qui le dit. Sur un point réservé
sans délégataire alors qu'un autre jalon du même rôle en prévoit, la phrase ne dit pas « la méthode ne prévoit aucun délégataire pour
ce rôle ».

## C6. Libellés lisibles

L'écran des conflits affiche la clé brute `absences.<rôle>.abs-<32 hex>` (`ConflictsSection.tsx:155-183`) ; le Journal affiche la clé
dans le détail. `keyLabel` et `changeLabel` disent « Absence du titulaire du rôle « … » (du … au …) ». L'action du Journal
(« Rôle de projet (attribution ou retrait) ») reste ; le détail dit l'absence. Essais unit-web.

## C7. Délégataire qui déclare l'absence

En équipe, un compte qui tient un rôle délégataire prévu ne déclare pas lui-même l'absence du titulaire (refus expliqué, comme le refus
d'auto-désignation, `phases.ts:559-569`). Choix prudent, à écrire « à confirmer ». Sans effet sur un poste seul.

## C8. Textes

- Champ de date vide : le message ne montre jamais « AAAA-MM-JJ » à l'écran ; il dit « Saisissez la date de début » (ou de fin).
- Redites « Retirée : … — absence retirée » et « Sans effet : … — sans effet : … » (`PhasesTab.tsx:477`, `role-absence.ts:99`) : une
  seule fois.
- « délégataires prévus relus », « relevés à l'enregistrement » (`PhasesTab.tsx:583`) : mots simples.
- `validDay` (`role-absence.ts:23`) : réemploie la borne 2000-2999 existante (`workdays.ts:17-20`) si elle convient (CH-12).

## C9. Note

Réplication : n'affirme que ce que les essais prouvent après C1 à C3. Dis ce que voit un compte à accès limité (absences d'un rôle d'un
projet qu'il ne lit pas en entier). Homonyme sans compte (R6) : limite écrite, à reprendre en j4b.

## Fin

1. Rejoue les essais touchés, la recette du § 5 de ta consigne, puis `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Complète ta note (section « Relance 1 » : points C1 à C9, commandes et résultats chiffrés).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
