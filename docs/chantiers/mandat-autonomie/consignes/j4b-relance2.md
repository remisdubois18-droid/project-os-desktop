# Relance 2 de la tranche j4b (CH-355)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `be3edd20a`) : **conforme avec réserves**. R1 à R5
sont faits ; R8 est sans objet (le clic ne dépend plus des rôles). Un reste de R2.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/j4b.md` (extension de la relance 1
inchangée). Ne fusionne rien. Un commit au moins. Rejoue tes essais, puis les voisins qui appellent les visas et n'ont pas été rejoués
depuis R1 : tout `tests/integration/` qui cite `docReview.` (au moins `equipe-droits-s2c*`, `x-s-invite*`, `bao21-visa-*`), et tout
`tests/unit/`.

## R1. Visa reçu inscrit le jour même, puis modifié

Un visa reçu inscrit le jour même garde la date par défaut, non envoyée : `received_on` vaut `NULL`. Quand on le modifie plus tard, le
champ part d'aujourd'hui (`visa-model.ts:91`) : visa du 20/12 dans l'absence, source corrigée le 22/12 → le visa sort de l'absence et le
document repasse « À fournir ». Pour un visa **reçu**, le champ part de `r.receivedOn ?? <jour local de r.givenAt>` (la règle de jour
local déjà employée par le jalon, `visaDayOf`, sans copie). Essais unit-web et intégration ; mutation.

## R2. Note et passage du dossier

- Note : l. 45 (un appel d'API sans rôle ne se lit plus « rôle d'aujourd'hui » depuis R1), l. 49-50 (la modification ne part plus
  d'aujourd'hui), hash complet de `cc0970f15` et des commits suivants.
- Passage du dossier exporté (S36-a) : texte exact complet (déclare `line`) ; date d'inscription par le jour **local** (même règle que
  l'encart), jamais le jour UTC.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
