# Relance 2 de la tranche jalons-suites (relecture de conformité, CH-364)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `c01119878`). Verdict : **conforme avec
réserves**, aucun bloquant. R1, R3 et R4 faits ; R2 partiel. La ligne du § 8 et la phrase du guide 05 sont posées par la coordination
sur l'assemblage : ne les écris pas dans ta branche.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md`, `consignes/jalons-suites.md` et
`consignes/jalons-suites-relance1.md`. Commence par fusionner `origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Un
commit par point au moins. Rejoue ce que chaque point touche, tout le § 5, `npm run lint:boundaries`, tout `tests/unit/`.

## R1. « Rien de journalisé » prouvé pour de vrai (A1)

L'essai du titulaire faux (`roles.test.ts:169-178`) compte `sync_ops` dans un espace individuel, où rien n'est jamais journalisé
(`sync/service.ts:1226`) : l'attente est toujours vraie. Rejoue le cas sur le poste A inscrit de ta chaîne à deux postes
(`deux-postes`) : `CONFLICT`, rien d'écrit, aucune ligne ajoutée à `sync_ops` ; mutation « `staleHolder` toujours faux » : rouge.

## R2. Textes et restes

- Le refus d'un titulaire faux dit « délégataires » (`phases.ts:853`) : nomme le titulaire.
- `profiles.ts:417` : la plage réelle finit à la l. 893.
- Commentaire `phases.ts:739` : accord (« laissée »).

## R3. Note (A2)

- l. 63 et l. 193 : « ajout(s) seul(s) » → élargissement (`holder`, `delegates` facultatifs).
- l. 196 et l. 211-212 : `core.ts` est déjà inscrit au registre.
- l. 239 : citation exacte du § 8.
- Tableau des mutations : comptes à jour (ceux de la l. 184).
- Le `catch` relancé fait remonter une méthode illisible avant le contrôle des droits : dis-le (voulu).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
