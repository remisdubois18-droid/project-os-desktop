# Relance 1 de la tranche kanban-focus (moment C, CH-363)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-kanban-focus` (tête `61bb33790`).
Verdict : **prête avec corrections**, aucun point bloquant. Le correctif du produit est juste, ciblé et prouvé par un essai
déterministe. La cause du rouge isolé de `5219a2524` reste « probable, non prouvée » : la coordination ne la clôt pas comme établie.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/kanban-focus.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu), et ces voisins, qui lisent le
chemin du focus en attente : unit-web `tl3-touches`, `equipe-droits-1b-suite-ecrans`, `f3d-ecrans` ; e2e `t4-archiver-cartes`,
`t4-archiver-toutes`, `t5-choisir-cartes`, `d3-kanban-terminee`, `d1b-kanban-colonnes`, `klibre-kanban-colonnes`,
`corr-audit-47-kanban`.

Aucune extension d'attribution : tout reste dans `KanbanView.tsx` et dans tes essais.

## R1. Attente de l3-6 qui nomme la cause (C1)

La note dit que les attentes ajoutées à `mandat-l3-6-kanban-statuts.spec.ts:154-161` « nommeraient la cause si l'échec revenait ».
C'est faux : le `expect.poll` sur T-2 (l. 157) échoue d'abord, la ligne sur T-4 (l. 161) n'est jamais atteinte, et le message reste
« attendu en_cours, reçu a_faire ». Remplace par une seule attente sur les deux cartes, par exemple
`await expect.poll(async () => [await stateOf(page, t2.id), await stateOf(page, t4.id)]).toEqual(['en_cours', 'a_faire'])`.
Même retouche pour l'essai 1 de `mandat-kanban-focus.spec.ts:86-89`.

## R2. Touche ignorée pendant le rechargement : dite, plus jamais en silence (C2, choix de la coordination)

`KanbanView.tsx:612-613` : une touche Alt + flèche est ignorée **sans aucun message** tant que `ctx.items` n'a pas changé (2 s au
plus), quelle que soit la carte. Chemin : Alt + ↑ sur T-4, puis Alt + → sur T-2 avant le rechargement : rien ne bouge, rien n'est dit.
Choix de la coordination (réversible) : **le verrou reste** (D1A étape 5) ; la touche ignorée est **annoncée** par la zone d'état que
le tableau emploie déjà pour ses annonces (par exemple « Déplacement en cours : réessayez dans un instant. »), sans feuille de style
nouvelle. Essai unit-web ou e2e : touche pendant le verrou → annonce présente, carte non déplacée ; mutation « annonce retirée » :
rouge. Écris dans la note ce qui reste (la touche n'est pas rejouée).

## R3. Même défaut sur l'archivage (R2 de la relecture)

`KanbanView.tsx:845` : après `await archive.archive(...)`, le focus en attente est posé sans condition sur la voisine. Clic sur
« Archiver » de X sous charge, focus sur Y avant le retour : au retour, le focus part vers la voisine. Applique la même règle que ton
correctif (ne pas reprendre le focus si la personne l'a mis sur une autre carte), avec un essai. Si la règle ne s'applique pas sans
toucher à `focusCardSoon` d'une façon risquée, écris-le dans les limites, avec le chemin, et ne fais rien.

## R4. Note et en-tête

- Révisions : donne le hash complet de chaque passage mesuré (base, premier correctif `42f44416e`, tête). Si une colonne a été mesurée
  sur le premier correctif seul, dis-le ou mesure-la de nouveau sur la tête.
- En-tête de `mandat-kanban-focus.spec.ts:5-10` : il décrit trois essais (geste, cause, panne) ; en réalité l'essai 2 contient la cause
  et la panne (l. 116-131) et l'essai 3 (l. 134-168) joue la voie 2 (retour d'écriture). Mets-le à jour.
- Ligne de la note sur l3-6 : à jour après R1.
- Petite duplication (`closest('.kanban-card')` + `dataset.itemId` écrit deux fois, l. 294-301 et l. 1098-1104) : une aide locale si
  R3 la réemploie, sinon laisse.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
